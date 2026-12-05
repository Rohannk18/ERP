import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { inr, round2, today } from '../lib/util';
import { changeStock, recordMovement } from './inventory';
import { refreshOrderPayment } from './finance';
import { postJournal } from './ledger';

export const CREDIT_NOTE_REASONS = [
  'SALES_RETURN',
  'POST_SALE_DISCOUNT',
  'DEFICIENCY_IN_SERVICE',
  'CORRECTION_IN_INVOICE',
  'CHANGE_IN_POS',
  'FINALIZATION_OF_PROVISIONAL_ASSESSMENT',
  'OTHERS',
] as const;

export const DEBIT_NOTE_REASONS = ['DAMAGED', 'WRONG_ITEM', 'EXCESS_SUPPLY', 'QUALITY_REJECTED', 'RATE_DIFFERENCE', 'OTHERS'] as const;

/**
 * Credit note against a sales invoice.
 * - Goods lines (`quantity` > 0) return stock to `warehouseId` when `affectsStock` (damaged units are not restocked).
 * - Value-only notes (discounts, corrections) pass `amount` lines with quantity 0 via `valueAdjustment`.
 * The credit is set off against the invoice balance first; any remainder stays as customer credit.
 */
export async function createCreditNote(
  db: Db,
  p: {
    salesInvoiceId: string;
    reason: string;
    affectsStock: boolean;
    warehouseId?: string;
    remarks?: string;
    items: { salesInvoiceItemId: string; quantity: number; damagedQty?: number }[];
    valueAdjustment?: { taxableAmount: number; taxRate: number; description?: string };
    userId: string;
  },
) {
  const invoice = await db.salesInvoice.findUnique({ where: { id: p.salesInvoiceId }, include: { items: true } });
  if (!invoice) throw notFound('Invoice');
  let warehouse = null;
  if (p.affectsStock) {
    if (!p.warehouseId) throw badRequest('Choose the warehouse the goods are returned to');
    warehouse = await db.warehouse.findUnique({ where: { id: p.warehouseId } });
    if (!warehouse) throw notFound('Warehouse');
  }

  const lines = [];
  for (const it of p.items.filter(i => i.quantity > 0)) {
    const invItem = invoice.items.find(i => i.id === it.salesInvoiceItemId);
    if (!invItem) throw badRequest(`Line ${it.salesInvoiceItemId} is not on invoice ${invoice.invoiceCode}`);
    const returnable = invItem.quantity - invItem.returnedQty;
    if (it.quantity > returnable) throw badRequest(`${invItem.productName}: only ${returnable} units can still be returned`);
    const damaged = it.damagedQty ?? 0;
    if (damaged > it.quantity) throw badRequest(`${invItem.productName}: damaged quantity cannot exceed returned quantity`);
    const sub = round2(it.quantity * invItem.unitPrice);
    const tax = round2((sub * invItem.taxRate) / 100);
    lines.push({
      salesInvoiceItemId: invItem.id,
      productId: invItem.productId,
      productName: invItem.productName,
      sku: invItem.sku,
      quantity: it.quantity,
      damagedQty: damaged,
      unitPrice: invItem.unitPrice,
      taxRate: invItem.taxRate,
      taxAmount: tax,
      lineTotal: round2(sub + tax),
    });
  }
  if (p.valueAdjustment && p.valueAdjustment.taxableAmount > 0) {
    const tax = round2((p.valueAdjustment.taxableAmount * p.valueAdjustment.taxRate) / 100);
    lines.push({
      salesInvoiceItemId: null,
      productId: 'VALUE_ADJUSTMENT',
      productName: p.valueAdjustment.description || p.reason.replace(/_/g, ' ').toLowerCase(),
      sku: '-',
      quantity: 0,
      damagedQty: 0,
      unitPrice: p.valueAdjustment.taxableAmount,
      taxRate: p.valueAdjustment.taxRate,
      taxAmount: tax,
      lineTotal: round2(p.valueAdjustment.taxableAmount + tax),
    });
  }
  if (lines.length === 0) throw badRequest('Add at least one returned quantity or a value adjustment');

  const subtotal = round2(lines.reduce((s, l) => s + (l.quantity > 0 ? l.quantity * l.unitPrice : l.unitPrice), 0));
  const taxTotal = round2(lines.reduce((s, l) => s + l.taxAmount, 0));
  const grandTotal = round2(subtotal + taxTotal);
  const alreadyCredited = invoice.creditedAmount;
  if (alreadyCredited + grandTotal > invoice.grandTotal + 0.01) {
    throw badRequest(`Credit notes would exceed the invoice value (${inr(invoice.grandTotal)}; already credited ${inr(alreadyCredited)})`);
  }

  const creditNoteCode = await nextCode(db, 'CN');
  const applied = round2(Math.min(grandTotal, invoice.balanceAmount));
  const note = await db.creditNote.create({
    data: {
      creditNoteCode,
      salesInvoiceId: invoice.id,
      invoiceCode: invoice.invoiceCode,
      salesOrderId: invoice.salesOrderId,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      noteDate: today(),
      reason: p.reason,
      affectsStock: p.affectsStock,
      warehouseId: warehouse?.id,
      warehouseName: warehouse?.name,
      subtotal,
      taxTotal,
      grandTotal,
      appliedAmount: applied,
      remarks: p.remarks,
      createdByUserId: p.userId,
      items: { create: lines },
    },
    include: { items: true },
  });

  for (const l of lines) {
    if (!l.salesInvoiceItemId) continue;
    await db.salesInvoiceItem.update({ where: { id: l.salesInvoiceItemId }, data: { returnedQty: { increment: l.quantity } } });
    const restock = l.quantity - l.damagedQty;
    if (p.affectsStock && warehouse && restock > 0) {
      await changeStock(db, l.productId, warehouse.id, { physical: restock });
      await recordMovement(db, {
        productId: l.productId,
        warehouseId: warehouse.id,
        movementType: 'SALES_RETURN',
        quantity: restock,
        referenceType: 'CN',
        referenceId: creditNoteCode,
        userId: p.userId,
        notes: `Returned against ${invoice.invoiceCode}${l.damagedQty ? ` (${l.damagedQty} damaged, not restocked)` : ''}`,
      });
    }
  }

  await postJournal(db, {
    voucherType: 'CREDIT_NOTE',
    referenceType: 'CREDIT_NOTE',
    referenceId: note.id,
    narration: `Credit note ${creditNoteCode} against ${invoice.invoiceCode}`,
    userId: p.userId,
    lines: [
      { account: 'SALES_RETURNS', debit: subtotal },
      { account: 'GST_OUTPUT', debit: taxTotal },
      { account: 'AR', credit: grandTotal, partyType: 'CUSTOMER', partyId: invoice.customerId },
    ],
  });
  const balanceAmount = round2(invoice.balanceAmount - applied);
  await db.salesInvoice.update({
    where: { id: invoice.id },
    data: {
      creditedAmount: round2(alreadyCredited + grandTotal),
      balanceAmount,
      status: balanceAmount <= 0.01 ? (invoice.paidAmount > 0 ? 'PAID' : 'CREDITED') : invoice.status,
    },
  });
  if (invoice.salesOrderId) await refreshOrderPayment(db, invoice.salesOrderId);

  await logActivity(db, {
    entityType: 'CREDIT_NOTE',
    entityId: note.id,
    userId: p.userId,
    action: 'CREDIT_NOTE_ISSUED',
    newValues: { creditNoteCode, grandTotal, applied },
    notes: `Credit note ${creditNoteCode} (${inr(grandTotal)}) issued against ${invoice.invoiceCode}`,
  });
  await notifyRole(db, 'FINANCE', `Credit note issued: ${creditNoteCode}`, `${inr(grandTotal)} against ${invoice.invoiceCode} (${invoice.customerName})`, '/finance');
  return note;
}

/** Return goods to a vendor against a PO; stock leaves the warehouse. */
export async function createDebitNote(
  db: Db,
  p: { purchaseOrderId: string; reason: string; remarks?: string; items: { purchaseOrderItemId: string; quantity: number }[]; userId: string },
) {
  const po = await db.purchaseOrder.findUnique({ where: { id: p.purchaseOrderId }, include: { items: true } });
  if (!po) throw notFound('Purchase order');
  const lines = [];
  for (const it of p.items.filter(i => i.quantity > 0)) {
    const poItem = po.items.find(i => i.id === it.purchaseOrderItemId);
    if (!poItem) throw badRequest(`Line ${it.purchaseOrderItemId} is not on ${po.poCode}`);
    const returnable = poItem.acceptedQty - poItem.returnedQty;
    if (it.quantity > returnable) throw badRequest(`${poItem.productName}: only ${returnable} received units can be returned`);
    const sub = round2(it.quantity * poItem.unitRate);
    const tax = round2((sub * poItem.taxRate) / 100);
    lines.push({
      purchaseOrderItemId: poItem.id,
      productId: poItem.productId,
      productName: poItem.productName,
      sku: poItem.sku,
      quantity: it.quantity,
      unitRate: poItem.unitRate,
      taxRate: poItem.taxRate,
      taxAmount: tax,
      lineTotal: round2(sub + tax),
    });
  }
  if (lines.length === 0) throw badRequest('Enter a return quantity for at least one line');
  const wh = await db.warehouse.findUnique({ where: { id: po.receivingWarehouseId } });
  const debitNoteCode = await nextCode(db, 'DN');
  for (const l of lines) {
    await changeStock(db, l.productId, po.receivingWarehouseId, { physical: -l.quantity });
    await recordMovement(db, {
      productId: l.productId,
      warehouseId: po.receivingWarehouseId,
      movementType: 'PURCHASE_RETURN',
      quantity: -l.quantity,
      referenceType: 'DN',
      referenceId: debitNoteCode,
      userId: p.userId,
      notes: `Returned to ${po.vendorName} against ${po.poCode}`,
    });
    await db.purchaseOrderItem.update({ where: { id: l.purchaseOrderItemId }, data: { returnedQty: { increment: l.quantity } } });
  }
  const subtotal = round2(lines.reduce((s, l) => s + l.quantity * l.unitRate, 0));
  const taxTotal = round2(lines.reduce((s, l) => s + l.taxAmount, 0));
  const note = await db.debitNote.create({
    data: {
      debitNoteCode,
      purchaseOrderId: po.id,
      poCode: po.poCode,
      vendorId: po.vendorId,
      vendorName: po.vendorName,
      warehouseId: po.receivingWarehouseId,
      warehouseName: wh?.name,
      noteDate: today(),
      reason: p.reason,
      subtotal,
      taxTotal,
      grandTotal: round2(subtotal + taxTotal),
      remarks: p.remarks,
      createdByUserId: p.userId,
      items: { create: lines },
    },
    include: { items: true },
  });
  await postJournal(db, {
    voucherType: 'DEBIT_NOTE',
    referenceType: 'DEBIT_NOTE',
    referenceId: note.id,
    narration: `Debit note ${debitNoteCode} on ${po.vendorName} for ${po.poCode}`,
    userId: p.userId,
    lines: [
      { account: 'AP', debit: note.grandTotal, partyType: 'VENDOR', partyId: po.vendorId },
      { account: 'PURCHASE_RETURNS', credit: subtotal },
      { account: 'GST_INPUT', credit: taxTotal },
    ],
  });
  await logActivity(db, {
    entityType: 'DEBIT_NOTE',
    entityId: note.id,
    userId: p.userId,
    action: 'DEBIT_NOTE_ISSUED',
    notes: `Debit note ${debitNoteCode} (${inr(note.grandTotal)}) raised on ${po.vendorName} for ${po.poCode}`,
  });
  return note;
}
