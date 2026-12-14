import { Db } from '../lib/prisma';
import { badRequest, conflict, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { addDays, inr, round2, today } from '../lib/util';
import { postJournal } from './ledger';

const RATE_TOLERANCE = 0.01; // 1 %

/**
 * Record a vendor's invoice. Lines linked to a PO go through a 3-way match:
 * billed qty ≤ received (accepted, net of returns) − already billed, and rate within 1 % of the PO rate.
 * Any variance puts the bill ON_HOLD until Finance releases it.
 */
export async function createVendorBill(
  db: Db,
  p: {
    vendorId: string;
    vendorInvoiceNumber: string;
    vendorInvoiceDate: string;
    purchaseOrderId?: string;
    dueDate?: string;
    costCentreId?: string;
    items: { purchaseOrderItemId?: string; description?: string; quantity: number; unitRate: number; taxRate?: number }[];
    userId: string;
  },
) {
  const vendor = await db.vendor.findUnique({ where: { id: p.vendorId } });
  if (!vendor) throw notFound('Vendor');
  const dup = await db.vendorBill.findUnique({ where: { vendorId_vendorInvoiceNumber: { vendorId: vendor.id, vendorInvoiceNumber: p.vendorInvoiceNumber } } });
  if (dup) throw conflict(`Vendor invoice ${p.vendorInvoiceNumber} is already recorded as ${dup.billCode}`);

  const po = p.purchaseOrderId ? await db.purchaseOrder.findUnique({ where: { id: p.purchaseOrderId }, include: { items: true } }) : null;
  if (p.purchaseOrderId && !po) throw notFound('Purchase order');
  if (po && po.vendorId !== vendor.id) throw badRequest(`${po.poCode} belongs to a different vendor`);

  const variances: string[] = [];
  const items = [];
  for (const it of p.items) {
    const poItem = it.purchaseOrderItemId ? po?.items.find(i => i.id === it.purchaseOrderItemId) : undefined;
    if (it.purchaseOrderItemId && !poItem) throw badRequest(`Line ${it.purchaseOrderItemId} is not on the purchase order`);
    const taxRate = it.taxRate ?? poItem?.taxRate ?? 18;
    if (poItem) {
      const billable = poItem.acceptedQty - poItem.returnedQty - poItem.billedQty;
      if (it.quantity > billable) variances.push(`${poItem.productName}: billed ${it.quantity} but only ${billable} received and not yet billed`);
      if (Math.abs(it.unitRate - poItem.unitRate) > poItem.unitRate * RATE_TOLERANCE) {
        variances.push(`${poItem.productName}: rate ${inr(it.unitRate)} vs PO ${inr(poItem.unitRate)}`);
      }
    }
    const sub = round2(it.quantity * it.unitRate);
    const tax = round2((sub * taxRate) / 100);
    items.push({
      purchaseOrderItemId: poItem?.id,
      productId: poItem?.productId,
      description: it.description || poItem?.productName || 'Service / expense',
      quantity: it.quantity,
      unitRate: it.unitRate,
      poRate: poItem?.unitRate,
      taxRate,
      taxAmount: tax,
      lineTotal: round2(sub + tax),
    });
  }
  if (items.length === 0) throw badRequest('Add at least one line');

  const subtotal = round2(items.reduce((s, i) => s + i.quantity * i.unitRate, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.taxAmount, 0));
  const grandTotal = round2(subtotal + taxTotal);
  const matchStatus = !po ? 'NO_PO' : variances.length ? 'VARIANCE' : 'MATCHED';
  const termsDays = Number(/(\d+)/.exec(vendor.paymentTerms)?.[1] ?? 30);

  const bill = await db.vendorBill.create({
    data: {
      billCode: await nextCode(db, 'VB'),
      vendorInvoiceNumber: p.vendorInvoiceNumber,
      vendorInvoiceDate: p.vendorInvoiceDate,
      vendorId: vendor.id,
      vendorName: vendor.companyName,
      purchaseOrderId: po?.id,
      poCode: po?.poCode,
      billDate: today(),
      dueDate: p.dueDate ?? addDays(termsDays, new Date(p.vendorInvoiceDate)),
      subtotal,
      taxTotal,
      grandTotal,
      balanceAmount: grandTotal,
      status: matchStatus === 'VARIANCE' ? 'ON_HOLD' : 'APPROVED',
      matchStatus,
      matchNotes: variances.join('; ') || null,
      costCentreId: p.costCentreId,
      createdByUserId: p.userId,
      items: { create: items },
    },
    include: { items: true },
  });
  for (const i of items) {
    if (i.purchaseOrderItemId) await db.purchaseOrderItem.update({ where: { id: i.purchaseOrderItemId }, data: { billedQty: { increment: Math.round(i.quantity) } } });
  }
  await postJournal(db, {
    date: p.vendorInvoiceDate,
    voucherType: 'VENDOR_BILL',
    referenceType: 'VENDOR_BILL',
    referenceId: bill.id,
    narration: `Vendor bill ${bill.billCode} (${vendor.companyName} inv ${p.vendorInvoiceNumber})`,
    userId: p.userId,
    lines: [
      { account: 'PURCHASES', debit: subtotal, costCentreId: p.costCentreId },
      { account: 'GST_INPUT', debit: taxTotal },
      { account: 'AP', credit: grandTotal, partyType: 'VENDOR', partyId: vendor.id },
    ],
  });
  await logActivity(db, {
    entityType: 'VENDOR_BILL',
    entityId: bill.id,
    userId: p.userId,
    action: 'VENDOR_BILL_RECORDED',
    newValues: { billCode: bill.billCode, grandTotal, matchStatus },
    notes: `Vendor bill ${bill.billCode} for ${inr(grandTotal)} recorded (${matchStatus})`,
  });
  if (matchStatus === 'VARIANCE') {
    await notifyRole(db, 'FINANCE', `Bill on hold: ${bill.billCode}`, `3-way match variance: ${variances.join('; ')}`, '/payables');
  }
  return bill;
}

export async function releaseVendorBill(db: Db, id: string, approve: boolean, userId: string, note?: string) {
  const bill = await db.vendorBill.findUnique({ where: { id } });
  if (!bill) throw notFound('Vendor bill');
  if (bill.status !== 'ON_HOLD') throw badRequest(`Bill is ${bill.status}`);
  const updated = await db.vendorBill.update({
    where: { id },
    data: { status: approve ? 'APPROVED' : 'REJECTED', matchNotes: [bill.matchNotes, note && `${approve ? 'Released' : 'Rejected'}: ${note}`].filter(Boolean).join(' | ') },
    include: { items: true },
  });
  if (!approve) {
    // Reverse the posting and the billed quantities.
    const items = await db.vendorBillItem.findMany({ where: { vendorBillId: id } });
    for (const i of items) if (i.purchaseOrderItemId) await db.purchaseOrderItem.update({ where: { id: i.purchaseOrderItemId }, data: { billedQty: { decrement: Math.round(i.quantity) } } });
    await postJournal(db, {
      voucherType: 'VENDOR_BILL',
      referenceType: 'VENDOR_BILL',
      referenceId: id,
      narration: `Reversal of rejected bill ${bill.billCode}`,
      userId,
      lines: [
        { account: 'AP', debit: bill.grandTotal, partyType: 'VENDOR', partyId: bill.vendorId },
        { account: 'PURCHASES', credit: bill.subtotal },
        { account: 'GST_INPUT', credit: bill.taxTotal },
      ],
    });
    await db.vendorBill.update({ where: { id }, data: { balanceAmount: 0 } });
  }
  await logActivity(db, { entityType: 'VENDOR_BILL', entityId: id, userId, action: approve ? 'VENDOR_BILL_RELEASED' : 'VENDOR_BILL_REJECTED', notes: note });
  return updated;
}

export async function payVendorBill(
  db: Db,
  p: { vendorBillId: string; amount: number; paymentDate: string; paymentMode: string; transactionReference: string; notes?: string; userId: string },
) {
  const bill = await db.vendorBill.findUnique({ where: { id: p.vendorBillId } });
  if (!bill) throw notFound('Vendor bill');
  if (bill.status === 'ON_HOLD') throw badRequest('This bill is on hold for a 3-way match variance. Release it first.');
  if (bill.status === 'REJECTED') throw badRequest('This bill was rejected');
  if (p.amount <= 0) throw badRequest('Amount must be greater than zero');
  if (p.amount > bill.balanceAmount + 0.001) throw badRequest(`Payment (${inr(p.amount)}) exceeds the balance (${inr(bill.balanceAmount)})`);
  const payment = await db.vendorPayment.create({
    data: {
      paymentCode: await nextCode(db, 'VP'),
      vendorBillId: bill.id,
      vendorId: bill.vendorId,
      amount: round2(p.amount),
      paymentDate: p.paymentDate,
      paymentMode: p.paymentMode,
      transactionReference: p.transactionReference,
      notes: p.notes,
      createdByUserId: p.userId,
    },
  });
  const paidAmount = round2(bill.paidAmount + p.amount);
  const balanceAmount = round2(bill.grandTotal - paidAmount);
  const updated = await db.vendorBill.update({ where: { id: bill.id }, data: { paidAmount, balanceAmount, status: balanceAmount <= 0.01 ? 'PAID' : 'PARTIALLY_PAID' }, include: { items: true } });
  await postJournal(db, {
    date: p.paymentDate,
    voucherType: 'VENDOR_PAYMENT',
    referenceType: 'VENDOR_PAYMENT',
    referenceId: payment.id,
    narration: `Payment ${payment.paymentCode} to ${bill.vendorName} for ${bill.billCode}`,
    userId: p.userId,
    lines: [
      { account: 'AP', debit: p.amount, partyType: 'VENDOR', partyId: bill.vendorId },
      { account: 'BANK', credit: p.amount },
    ],
  });
  await logActivity(db, { entityType: 'VENDOR_PAYMENT', entityId: payment.id, userId: p.userId, action: 'VENDOR_PAID', notes: `${payment.paymentCode}: ${inr(p.amount)} to ${bill.vendorName}` });
  return { payment, bill: updated };
}

export async function vendorLedger(db: Db, vendorId: string) {
  const vendor = await db.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor) throw notFound('Vendor');
  const [bills, payments, debitNotes] = await Promise.all([
    db.vendorBill.findMany({ where: { vendorId, status: { not: 'REJECTED' } } }),
    db.vendorPayment.findMany({ where: { vendorId } }),
    db.debitNote.findMany({ where: { vendorId } }),
  ]);
  const rows = [
    ...bills.map(b => ({ id: `b-${b.id}`, date: b.vendorInvoiceDate, type: 'BILL', documentCode: b.billCode, description: `Vendor invoice ${b.vendorInvoiceNumber}`, debit: 0, credit: b.grandTotal, balance: 0 })),
    ...payments.map(p => ({ id: `p-${p.id}`, date: p.paymentDate, type: 'PAYMENT', documentCode: p.paymentCode, description: `Paid via ${p.paymentMode}`, debit: p.amount, credit: 0, balance: 0 })),
    ...debitNotes.map(d => ({ id: `d-${d.id}`, date: d.noteDate, type: 'DEBIT_NOTE', documentCode: d.debitNoteCode, description: `Return against ${d.poCode}`, debit: d.grandTotal, credit: 0, balance: 0 })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  let bal = 0;
  for (const r of rows) {
    bal = round2(bal + r.credit - r.debit);
    r.balance = bal;
  }
  return { vendor, totalBilled: round2(rows.reduce((s, r) => s + r.credit, 0)), totalPaid: round2(payments.reduce((s, p) => s + p.amount, 0)), currentBalance: bal, entries: rows.reverse() };
}
