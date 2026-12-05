import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { addDays, inr, round2, today } from '../lib/util';
import { loadOrder } from './orders';
import { postJournal } from './ledger';

/**
 * Invoice what has not been invoiced yet. Dispatched quantities are billed first;
 * if nothing has shipped (e.g. invoice-on-order), the ordered quantity is billed.
 * Returns the latest invoice when there is nothing left to bill.
 */
export async function generateInvoiceForOrder(db: Db, orderId: string, userId: string) {
  const order = await loadOrder(db, orderId);
  if (['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'].includes(order.status)) throw badRequest(`Cannot invoice an order in status ${order.status}`);
  const anyDispatched = order.items.some(i => i.dispatchedQty > 0);
  const lines = order.items
    .map(i => ({ item: i, qty: (anyDispatched ? i.dispatchedQty : i.orderedQty) - i.invoicedQty }))
    .filter(l => l.qty > 0);

  if (lines.length === 0) {
    const latest = await db.salesInvoice.findFirst({ where: { salesOrderId: order.id }, orderBy: { createdAt: 'desc' }, include: { items: true } });
    if (latest) return latest;
    throw badRequest('Nothing left to invoice on this order');
  }

  const customer = await db.customer.findUnique({ where: { id: order.customerId } });
  const creditDays = customer?.creditDays ?? 30;
  const invoiceCode = await nextCode(db, 'INV');
  const items = lines.map(({ item, qty }) => {
    const sub = round2(qty * item.unitPrice);
    const tax = round2((sub * item.taxRate) / 100);
    return {
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      description: item.productName,
      quantity: qty,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      taxAmount: tax,
      lineTotal: round2(sub + tax),
    };
  });
  const subtotal = round2(items.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.taxAmount, 0));
  const grandTotal = round2(subtotal + taxTotal);

  const invoice = await db.salesInvoice.create({
    data: {
      invoiceCode,
      salesOrderId: order.id,
      orderCode: order.orderCode,
      customerId: order.customerId,
      customerName: order.customerName,
      invoiceDate: today(),
      dueDate: addDays(creditDays),
      subtotal,
      taxTotal,
      grandTotal,
      paidAmount: 0,
      balanceAmount: grandTotal,
      status: 'ISSUED',
      paymentTerms: `${creditDays} Days Net`,
      items: { create: items },
    },
    include: { items: true },
  });
  for (const { item, qty } of lines) {
    await db.salesOrderItem.update({ where: { id: item.id }, data: { invoicedQty: item.invoicedQty + qty } });
  }
  await postJournal(db, {
    voucherType: 'SALES_INVOICE',
    referenceType: 'INVOICE',
    referenceId: invoice.id,
    narration: `Sales invoice ${invoiceCode} to ${order.customerName ?? ''}`,
    userId,
    lines: [
      { account: 'AR', debit: grandTotal, partyType: 'CUSTOMER', partyId: order.customerId },
      { account: 'SALES', credit: subtotal },
      { account: 'GST_OUTPUT', credit: taxTotal },
    ],
  });
  const fullyInvoiced = (await loadOrder(db, order.id)).items.every(i => i.invoicedQty >= i.orderedQty);
  if (fullyInvoiced) await db.salesOrder.update({ where: { id: order.id }, data: { status: 'INVOICED' } });

  // Apply unapplied advance payments for this order to the new invoice.
  const advances = await db.payment.findMany({ where: { salesOrderId: order.id, salesInvoiceId: null } });
  let applied = 0;
  for (const adv of advances) {
    const room = round2(grandTotal - applied);
    if (room <= 0) break;
    if (adv.amountPaid <= room) {
      await db.payment.update({ where: { id: adv.id }, data: { salesInvoiceId: invoice.id } });
      applied = round2(applied + adv.amountPaid);
    }
  }
  let finalInvoice = invoice;
  if (applied > 0) {
    const balance = round2(grandTotal - applied);
    finalInvoice = await db.salesInvoice.update({
      where: { id: invoice.id },
      data: { paidAmount: applied, balanceAmount: balance, status: balance <= 0 ? 'PAID' : 'PARTIALLY_PAID' },
      include: { items: true },
    });
  }
  await refreshOrderPayment(db, order.id);

  await logActivity(db, {
    entityType: 'INVOICE',
    entityId: invoice.id,
    userId,
    action: 'INVOICE_GENERATED',
    newValues: { invoiceCode, grandTotal },
    notes: `Sales Invoice ${invoiceCode} generated for ${order.orderCode} (Amount: ${inr(grandTotal)})`,
  });
  await notifyRole(db, 'FINANCE', `Sales Invoice Issued: ${invoiceCode}`, `Invoice generated for ${order.orderCode}. Total amount: ${inr(grandTotal)}`, '/finance');
  return finalInvoice;
}

/** Recompute an order's payment status (and completion) from all its receipts. */
export async function refreshOrderPayment(db: Db, orderId: string) {
  const order = await loadOrder(db, orderId);
  const paid = round2((await db.payment.aggregate({ where: { salesOrderId: order.id }, _sum: { amountPaid: true } }))._sum.amountPaid ?? 0);
  const paymentStatus = paid >= order.grandTotal - 0.01 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
  const invoices = await db.salesInvoice.findMany({ where: { salesOrderId: order.id } });
  const fullyInvoiced = order.items.every(i => i.invoicedQty >= i.orderedQty);
  const allInvoicesPaid = invoices.length > 0 && invoices.every(i => i.balanceAmount <= 0.01);
  const status = fullyInvoiced && allInvoicesPaid ? 'COMPLETED' : order.status;
  return db.salesOrder.update({ where: { id: order.id }, data: { paymentStatus, status }, include: { items: true } });
}

export async function recordInvoicePayment(
  db: Db,
  p: { salesInvoiceId: string; amountPaid: number; paymentDate: string; paymentMode: string; transactionReference: string; bankAccount?: string; notes?: string; userId: string },
) {
  const invoice = await db.salesInvoice.findUnique({ where: { id: p.salesInvoiceId } });
  if (!invoice) throw notFound(`Invoice ${p.salesInvoiceId}`);
  if (p.amountPaid <= 0) throw badRequest('Payment amount must be greater than zero.');
  if (p.amountPaid > invoice.balanceAmount + 0.001) {
    throw badRequest(`Payment amount (${inr(p.amountPaid)}) cannot exceed outstanding balance (${inr(invoice.balanceAmount)}).`);
  }
  const paymentCode = await nextCode(db, 'PAY');
  const payment = await db.payment.create({
    data: {
      paymentCode,
      salesInvoiceId: invoice.id,
      salesOrderId: invoice.salesOrderId,
      customerId: invoice.customerId,
      amountPaid: round2(p.amountPaid),
      paymentDate: p.paymentDate,
      paymentMode: p.paymentMode,
      transactionReference: p.transactionReference,
      bankAccount: p.bankAccount,
      notes: p.notes,
    },
  });
  await postJournal(db, {
    date: p.paymentDate,
    voucherType: 'RECEIPT',
    referenceType: 'PAYMENT',
    referenceId: payment.id,
    narration: `Receipt ${paymentCode} against ${invoice.invoiceCode} (${p.paymentMode})`,
    userId: p.userId,
    lines: [
      { account: 'BANK', debit: p.amountPaid },
      { account: 'AR', credit: p.amountPaid, partyType: 'CUSTOMER', partyId: invoice.customerId },
    ],
  });
  const paidAmount = round2(invoice.paidAmount + p.amountPaid);
  const balanceAmount = round2(Math.max(0, invoice.grandTotal - paidAmount));
  const updatedInvoice = await db.salesInvoice.update({
    where: { id: invoice.id },
    data: { paidAmount, balanceAmount, status: balanceAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID' },
    include: { items: true },
  });
  const order = invoice.salesOrderId ? await refreshOrderPayment(db, invoice.salesOrderId) : null;
  await logActivity(db, {
    entityType: 'PAYMENT',
    entityId: payment.id,
    userId: p.userId,
    action: 'PAYMENT_RECORDED',
    newValues: { paymentCode, amountPaid: p.amountPaid, balanceRemaining: balanceAmount },
    notes: `Payment ${paymentCode} of ${inr(p.amountPaid)} recorded for Invoice ${invoice.invoiceCode}`,
  });
  return { payment, invoice: updatedInvoice, order };
}

/** Advance / on-account receipt against a sales order (applied to invoices later). */
export async function recordOrderPayment(
  db: Db,
  p: { salesOrderId: string; amountPaid: number; paymentDate: string; paymentMode: string; transactionReference: string; bankAccount?: string; notes?: string; userId: string },
) {
  const order = await loadOrder(db, p.salesOrderId);
  if (p.amountPaid <= 0) throw badRequest('Amount must be greater than 0');
  const alreadyPaid = (await db.payment.aggregate({ where: { salesOrderId: order.id }, _sum: { amountPaid: true } }))._sum.amountPaid ?? 0;
  if (alreadyPaid + p.amountPaid > order.grandTotal + 0.01) {
    throw badRequest(`Payment would exceed the order total. Outstanding: ${inr(round2(order.grandTotal - alreadyPaid))}`);
  }
  const paymentCode = await nextCode(db, 'PAY');
  const payment = await db.payment.create({
    data: {
      paymentCode,
      salesOrderId: order.id,
      customerId: order.customerId,
      amountPaid: round2(p.amountPaid),
      paymentDate: p.paymentDate,
      paymentMode: p.paymentMode,
      transactionReference: p.transactionReference,
      bankAccount: p.bankAccount,
      notes: p.notes ?? `Advance payment for Sales Order ${order.orderCode}`,
    },
  });
  await postJournal(db, {
    date: p.paymentDate,
    voucherType: 'RECEIPT',
    referenceType: 'PAYMENT',
    referenceId: payment.id,
    narration: `Advance ${paymentCode} against order ${order.orderCode} (${p.paymentMode})`,
    userId: p.userId,
    lines: [
      { account: 'BANK', debit: p.amountPaid },
      { account: 'AR', credit: p.amountPaid, partyType: 'CUSTOMER', partyId: order.customerId },
    ],
  });
  const updated = await refreshOrderPayment(db, order.id);
  await logActivity(db, {
    entityType: 'PAYMENT',
    entityId: payment.id,
    userId: p.userId,
    action: 'ORDER_PAYMENT_RECORDED',
    newValues: { paymentCode, amountPaid: p.amountPaid },
    notes: `Payment of ${inr(p.amountPaid)} received against Order ${order.orderCode}`,
  });
  return { payment, order: updated };
}

export async function customerLedger(db: Db, customerId: string) {
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw notFound('Customer');
  const [invoices, payments, opening, creditNotes] = await Promise.all([
    db.salesInvoice.findMany({ where: { customerId } }),
    db.payment.findMany({ where: { customerId } }),
    db.customerLedgerEntry.findMany({ where: { customerId } }),
    db.creditNote.findMany({ where: { customerId } }),
  ]);
  type Row = { id: string; customerId: string; date: string; type: string; documentCode: string; description: string; debit: number; credit: number; balance: number };
  const rows: Row[] = [
    ...opening.map(o => ({ ...o, balance: 0 })),
    ...invoices.map(inv => ({
      id: `leg-inv-${inv.id}`,
      customerId,
      date: inv.invoiceDate,
      type: 'INVOICE',
      documentCode: inv.invoiceCode,
      description: `Tax Invoice for Sales Order ${inv.orderCode ?? ''}`,
      debit: inv.grandTotal,
      credit: 0,
      balance: 0,
    })),
    ...payments.map(p => ({
      id: `leg-pay-${p.id}`,
      customerId,
      date: p.paymentDate,
      type: 'PAYMENT',
      documentCode: p.paymentCode,
      description: `Payment received via ${p.paymentMode}${p.transactionReference ? ` (Ref: ${p.transactionReference})` : ''}`,
      debit: 0,
      credit: p.amountPaid,
      balance: 0,
    })),
    ...creditNotes.map(cn => ({
      id: `leg-cn-${cn.id}`,
      customerId,
      date: cn.noteDate,
      type: 'CREDIT_NOTE',
      documentCode: cn.creditNoteCode,
      description: `Credit note against ${cn.invoiceCode ?? ''} (${cn.reason.replace(/_/g, ' ').toLowerCase()})`,
      debit: 0,
      credit: cn.grandTotal,
      balance: 0,
    })),
  ];
  rows.sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  for (const r of rows) {
    running = round2(running + r.debit - r.credit);
    r.balance = running;
  }
  const totalBilled = round2(rows.reduce((s, r) => s + r.debit, 0));
  const totalPaid = round2(rows.reduce((s, r) => s + r.credit, 0));
  return { customer, totalBilled, totalPaid, currentBalance: running, entries: rows.reverse() };
}

/** Invoice for services (AMC billing, chargeable service visits): no sales order, income goes to SERVICE_INCOME. */
export async function createServiceInvoice(
  db: Db,
  p: { customerId: string; source: 'AMC' | 'SERVICE_TICKET'; sourceId: string; description: string; amount: number; taxRate: number; sacCode?: string; userId: string },
) {
  const customer = await db.customer.findUnique({ where: { id: p.customerId } });
  if (!customer) throw notFound('Customer');
  if (p.amount <= 0) throw badRequest('Amount must be greater than zero');
  const creditDays = customer.creditDays || 30;
  const subtotal = round2(p.amount);
  const taxTotal = round2((subtotal * p.taxRate) / 100);
  const grandTotal = round2(subtotal + taxTotal);
  const invoiceCode = await nextCode(db, 'INV');
  const invoice = await db.salesInvoice.create({
    data: {
      invoiceCode,
      source: p.source,
      sourceId: p.sourceId,
      customerId: customer.id,
      customerName: customer.companyName,
      invoiceDate: today(),
      dueDate: addDays(creditDays),
      subtotal,
      taxTotal,
      grandTotal,
      balanceAmount: grandTotal,
      paymentTerms: `${creditDays} Days Net`,
      items: { create: [{ productId: '', productName: p.description, sku: p.sacCode ?? '998719', description: p.description, quantity: 1, unitPrice: subtotal, taxRate: p.taxRate, taxAmount: taxTotal, lineTotal: grandTotal }] },
    },
    include: { items: true },
  });
  await postJournal(db, {
    voucherType: 'SALES_INVOICE',
    referenceType: 'INVOICE',
    referenceId: invoice.id,
    narration: `Service invoice ${invoiceCode} to ${customer.companyName}: ${p.description}`,
    userId: p.userId,
    lines: [
      { account: 'AR', debit: grandTotal, partyType: 'CUSTOMER', partyId: customer.id },
      { account: 'SERVICE_INCOME', credit: subtotal },
      { account: 'GST_OUTPUT', credit: taxTotal },
    ],
  });
  await logActivity(db, { entityType: 'INVOICE', entityId: invoice.id, userId: p.userId, action: 'INVOICE_GENERATED', newValues: { invoiceCode, grandTotal, source: p.source }, notes: `Service invoice ${invoiceCode} (${inr(grandTotal)})` });
  await notifyRole(db, 'FINANCE', `Service invoice issued: ${invoiceCode}`, `${customer.companyName}: ${inr(grandTotal)}`, '/finance');
  return invoice;
}
