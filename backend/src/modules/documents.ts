import { Router, Response } from 'express';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { can, Permission } from '../auth/permissions';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { logActivity } from '../lib/audit';
import { renderPdf } from '../lib/pdf';
import { emailConfigured, sendMail } from '../lib/mailer';

export const documentsRouter = Router();

const sendPdf = (res: Response, filename: string, buf: Buffer, inline: boolean) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${filename}"`);
  res.send(buf);
};

async function quotationPdf(id: string) {
  const q = await prisma.quotation.findUnique({ where: { id }, include: { items: true } });
  if (!q) throw notFound('Quotation');
  const customer = await prisma.customer.findUnique({ where: { id: q.customerId } });
  const number = `${q.quotationCode}-V${q.versionNumber}`;
  const buf = await renderPdf({
    title: 'QUOTATION',
    number,
    date: q.quotationDate,
    extraHeader: [['Valid until', q.validityDate]],
    party: { label: 'Quotation for', name: q.customerName ?? '', address: q.customerAddress ?? undefined, gstin: customer?.taxNumber, email: q.customerEmail ?? undefined, phone: q.customerPhone ?? undefined },
    lines: q.items.map(i => ({ description: i.description || i.productName, sku: i.sku, quantity: i.quantity, unitPrice: i.unitPrice, discountPercentage: i.discountPercentage, taxRate: i.taxRate, taxAmount: i.taxAmount, lineTotal: i.lineTotal })),
    subtotal: q.subtotal,
    discountTotal: q.discountTotal,
    taxTotal: q.taxTotal,
    grandTotal: q.grandTotal,
    terms: [['Payment', q.paymentTerms.replace(/_/g, ' ')], ['Delivery', q.deliveryTerms.replace(/_/g, ' ')], ['Warranty', q.warrantyTerms]],
  });
  return { buf, number, q };
}

async function invoicePdf(id: string) {
  const inv = await prisma.salesInvoice.findUnique({ where: { id }, include: { items: true } });
  if (!inv) throw notFound('Invoice');
  const customer = await prisma.customer.findUnique({ where: { id: inv.customerId } });
  const buf = await renderPdf({
    title: 'TAX INVOICE',
    number: inv.invoiceCode,
    date: inv.invoiceDate,
    extraHeader: [['Due date', inv.dueDate], ['Order', inv.orderCode ?? '']],
    party: { label: 'Bill to', name: inv.customerName ?? '', address: customer?.billingAddress, gstin: customer?.taxNumber, email: customer?.email, phone: customer?.phone },
    lines: inv.items.map(i => ({ description: i.description || i.productName, sku: i.sku, quantity: i.quantity, unitPrice: i.unitPrice, taxRate: i.taxRate, taxAmount: i.taxAmount, lineTotal: i.lineTotal })),
    subtotal: inv.subtotal,
    taxTotal: inv.taxTotal,
    grandTotal: inv.grandTotal,
    terms: [['Payment terms', inv.paymentTerms]],
    notes: inv.paidAmount > 0 || inv.creditedAmount > 0 ? `Received: Rs. ${inv.paidAmount.toLocaleString('en-IN')}   Credited: Rs. ${inv.creditedAmount.toLocaleString('en-IN')}   Balance due: Rs. ${inv.balanceAmount.toLocaleString('en-IN')}` : undefined,
  });
  return { buf, inv, customer };
}

documentsRouter.get('/quotations/:id/pdf', requirePermission('sales:read'), ah(async (req, res) => {
  const { buf, number } = await quotationPdf(req.params.id);
  sendPdf(res, `${number}.pdf`, buf, req.query.download !== '1');
}));

documentsRouter.get('/finance/invoices/:id/pdf', requirePermission('finance:read', 'sales:read'), ah(async (req, res) => {
  const { buf, inv } = await invoicePdf(req.params.id);
  sendPdf(res, `${inv.invoiceCode}.pdf`, buf, req.query.download !== '1');
}));

documentsRouter.get('/finance/credit-notes/:id/pdf', requirePermission('finance:read'), ah(async (req, res) => {
  const cn = await prisma.creditNote.findUnique({ where: { id: req.params.id }, include: { items: true } });
  if (!cn) throw notFound('Credit note');
  const customer = await prisma.customer.findUnique({ where: { id: cn.customerId } });
  const buf = await renderPdf({
    title: 'CREDIT NOTE',
    number: cn.creditNoteCode,
    date: cn.noteDate,
    extraHeader: [['Against invoice', cn.invoiceCode ?? ''], ['Reason', cn.reason.replace(/_/g, ' ')]],
    party: { label: 'Issued to', name: cn.customerName ?? '', address: customer?.billingAddress, gstin: customer?.taxNumber },
    lines: cn.items.map(i => ({ description: i.productName, sku: i.sku, quantity: i.quantity, unitPrice: i.unitPrice, taxRate: i.taxRate, taxAmount: i.taxAmount, lineTotal: i.lineTotal })),
    subtotal: cn.subtotal,
    taxTotal: cn.taxTotal,
    grandTotal: cn.grandTotal,
    notes: cn.remarks ?? undefined,
  });
  sendPdf(res, `${cn.creditNoteCode}.pdf`, buf, req.query.download !== '1');
}));

const emailSchema = z.object({ to: z.string().trim().email().optional(), message: z.string().optional() });

/** Email the quotation PDF. Without SMTP set up, the quote is only marked as sent and the reply says so. */
documentsRouter.post('/quotations/:id/send-email', requirePermission('sales:write'), ah(async (req, res) => {
  const body = parseBody(emailSchema, req);
  const { buf, number, q } = await quotationPdf(req.params.id);
  if (q.approvalStatus === 'PENDING') throw badRequest('This quotation is waiting for approval');
  if (q.approvalStatus === 'REJECTED') throw badRequest('This quotation was rejected; revise it first');
  const to = body.to || q.customerEmail || '';
  let emailed = false;
  if (emailConfigured()) {
    if (!to) throw badRequest('The customer has no email address');
    await sendMail({
      to,
      subject: `Quotation ${number}`,
      text: body.message || `Dear ${q.customerName},\n\nPlease find attached our quotation ${number}.\n\nRegards`,
      attachments: [{ filename: `${number}.pdf`, content: buf }],
    });
    emailed = true;
  }
  const quote = await tx(async db => {
    const quote = await db.quotation.update({ where: { id: q.id }, data: { commercialStatus: 'SENT_TO_CUSTOMER' }, include: { items: true } });
    await logActivity(db, {
      entityType: 'QUOTATION',
      entityId: q.id,
      userId: actor(req),
      action: 'QUOTATION_SENT_TO_CUSTOMER',
      newValues: { email: to, emailed },
      notes: emailed ? `Quotation ${number} emailed to ${to}` : `Quotation ${number} marked as sent (email not configured)`,
    });
    return quote;
  });
  res.json({ success: true, emailed, quote, message: emailed ? `Emailed to ${to}` : 'Email is not set up on the server, so the quotation was only marked as sent. Add SMTP settings to backend/.env to send real emails.' });
}));

documentsRouter.post('/finance/invoices/:id/send-email', requirePermission('finance:write', 'sales:write'), ah(async (req, res) => {
  const body = parseBody(emailSchema, req);
  if (!emailConfigured()) throw badRequest('Email is not set up. Add SMTP settings to backend/.env.');
  const { buf, inv, customer } = await invoicePdf(req.params.id);
  const to = body.to || customer?.email;
  if (!to) throw badRequest('The customer has no email address');
  await sendMail({ to, subject: `Invoice ${inv.invoiceCode}`, text: body.message || `Dear ${inv.customerName},\n\nPlease find attached invoice ${inv.invoiceCode}, due on ${inv.dueDate}.\n\nRegards`, attachments: [{ filename: `${inv.invoiceCode}.pdf`, content: buf }] });
  await logActivity(prisma as any, { entityType: 'INVOICE', entityId: inv.id, userId: actor(req), action: 'INVOICE_EMAILED', notes: `Invoice ${inv.invoiceCode} emailed to ${to}` });
  res.json({ success: true, emailed: true });
}));

// ───────────────────────────── Excel export ──────────────────────────

type Col = { header: string; key: string; width?: number };
const EXPORTS: Record<string, { perm: Permission; cols: Col[]; rows: () => Promise<Record<string, unknown>[]> }> = {
  customers: {
    perm: 'masters:read',
    cols: [{ header: 'Company', key: 'companyName', width: 32 }, { header: 'Contact', key: 'name', width: 20 }, { header: 'Email', key: 'email', width: 26 }, { header: 'Phone', key: 'phone', width: 16 }, { header: 'GSTIN', key: 'taxNumber', width: 18 }, { header: 'Credit limit', key: 'creditLimit', width: 14 }, { header: 'Credit days', key: 'creditDays' }, { header: 'Tier', key: 'tier' }],
    rows: () => prisma.customer.findMany({ orderBy: { companyName: 'asc' } }),
  },
  vendors: {
    perm: 'masters:read',
    cols: [{ header: 'Company', key: 'companyName', width: 32 }, { header: 'Contact', key: 'name', width: 20 }, { header: 'Email', key: 'email', width: 26 }, { header: 'Phone', key: 'phone', width: 16 }, { header: 'GSTIN', key: 'taxNumber', width: 18 }, { header: 'Payment terms', key: 'paymentTerms' }, { header: 'Lead time (days)', key: 'leadTimeDays' }, { header: 'Rating', key: 'performanceRating' }],
    rows: () => prisma.vendor.findMany({ orderBy: { companyName: 'asc' } }),
  },
  products: {
    perm: 'masters:read',
    cols: [{ header: 'SKU', key: 'sku', width: 18 }, { header: 'Name', key: 'name', width: 40 }, { header: 'Category', key: 'category', width: 16 }, { header: 'UoM', key: 'uom' }, { header: 'Price', key: 'standardPrice', width: 12 }, { header: 'Cost', key: 'costPrice', width: 12 }, { header: 'GST %', key: 'taxRate' }, { header: 'Reorder level', key: 'reorderLevel' }],
    rows: () => prisma.product.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
  },
  stock: {
    perm: 'inventory:read',
    cols: [{ header: 'SKU', key: 'sku', width: 18 }, { header: 'Product', key: 'product', width: 40 }, { header: 'Warehouse', key: 'warehouse', width: 30 }, { header: 'Physical', key: 'physicalStock' }, { header: 'Reserved', key: 'reservedStock' }, { header: 'Allocated', key: 'allocatedStock' }, { header: 'Available', key: 'available' }, { header: 'Reorder level', key: 'reorderLevel' }, { header: 'Below reorder', key: 'low' }],
    rows: async () => {
      const [recs, products, whs] = await Promise.all([prisma.inventoryRecord.findMany(), prisma.product.findMany(), prisma.warehouse.findMany()]);
      return recs.map(r => {
        const p = products.find(x => x.id === r.productId);
        const available = r.physicalStock - r.reservedStock - r.allocatedStock;
        return { ...r, sku: p?.sku, product: p?.name, reorderLevel: p?.reorderLevel, warehouse: whs.find(w => w.id === r.warehouseId)?.name, available, low: p && available < p.reorderLevel ? 'YES' : '' };
      });
    },
  },
  'stock-movements': {
    perm: 'inventory:read',
    cols: [{ header: 'Date', key: 'timestamp', width: 22 }, { header: 'Product', key: 'productId', width: 20 }, { header: 'Warehouse', key: 'warehouseId', width: 14 }, { header: 'Type', key: 'movementType', width: 20 }, { header: 'Qty', key: 'quantity' }, { header: 'Reference', key: 'referenceId', width: 20 }, { header: 'Notes', key: 'notes', width: 50 }],
    rows: () => prisma.stockMovement.findMany({ orderBy: { timestamp: 'desc' } }),
  },
  'sales-orders': {
    perm: 'sales:read',
    cols: [{ header: 'Order', key: 'orderCode', width: 16 }, { header: 'Date', key: 'orderDate', width: 12 }, { header: 'Customer', key: 'customerName', width: 32 }, { header: 'Status', key: 'status', width: 20 }, { header: 'Payment', key: 'paymentStatus' }, { header: 'Taxable', key: 'subtotal', width: 14 }, { header: 'Tax', key: 'taxTotal', width: 12 }, { header: 'Total', key: 'grandTotal', width: 14 }, { header: 'Allocated %', key: 'allocationProgress' }, { header: 'Dispatched %', key: 'dispatchProgress' }],
    rows: () => prisma.salesOrder.findMany({ orderBy: { createdAt: 'desc' } }),
  },
  invoices: {
    perm: 'finance:read',
    cols: [{ header: 'Invoice', key: 'invoiceCode', width: 16 }, { header: 'Date', key: 'invoiceDate', width: 12 }, { header: 'Due', key: 'dueDate', width: 12 }, { header: 'Customer', key: 'customerName', width: 32 }, { header: 'Order', key: 'orderCode', width: 16 }, { header: 'Taxable', key: 'subtotal', width: 14 }, { header: 'Tax', key: 'taxTotal', width: 12 }, { header: 'Total', key: 'grandTotal', width: 14 }, { header: 'Paid', key: 'paidAmount', width: 14 }, { header: 'Credited', key: 'creditedAmount', width: 12 }, { header: 'Balance', key: 'balanceAmount', width: 14 }, { header: 'Status', key: 'status' }],
    rows: () => prisma.salesInvoice.findMany({ orderBy: { invoiceDate: 'desc' } }),
  },
  payments: {
    perm: 'finance:read',
    cols: [{ header: 'Receipt', key: 'paymentCode', width: 16 }, { header: 'Date', key: 'paymentDate', width: 12 }, { header: 'Customer', key: 'customerId', width: 16 }, { header: 'Invoice', key: 'salesInvoiceId', width: 16 }, { header: 'Amount', key: 'amountPaid', width: 14 }, { header: 'Mode', key: 'paymentMode' }, { header: 'Reference', key: 'transactionReference', width: 22 }],
    rows: () => prisma.payment.findMany({ orderBy: { paymentDate: 'desc' } }),
  },
  'purchase-orders': {
    perm: 'procurement:read',
    cols: [{ header: 'PO', key: 'poCode', width: 16 }, { header: 'Date', key: 'orderDate', width: 12 }, { header: 'Vendor', key: 'vendorName', width: 32 }, { header: 'Warehouse', key: 'receivingWarehouseName', width: 28 }, { header: 'Expected', key: 'expectedDeliveryDate', width: 12 }, { header: 'Total', key: 'grandTotal', width: 14 }, { header: 'Status', key: 'status', width: 18 }],
    rows: () => prisma.purchaseOrder.findMany({ orderBy: { createdAt: 'desc' } }),
  },
  'vendor-bills': {
    perm: 'finance:read',
    cols: [{ header: 'Bill', key: 'billCode', width: 16 }, { header: 'Vendor', key: 'vendorName', width: 30 }, { header: 'Vendor invoice', key: 'vendorInvoiceNumber', width: 18 }, { header: 'Invoice date', key: 'vendorInvoiceDate', width: 12 }, { header: 'PO', key: 'poCode', width: 16 }, { header: 'Due', key: 'dueDate', width: 12 }, { header: 'Taxable', key: 'subtotal', width: 14 }, { header: 'GST', key: 'taxTotal', width: 12 }, { header: 'Total', key: 'grandTotal', width: 14 }, { header: 'Balance', key: 'balanceAmount', width: 14 }, { header: 'Match', key: 'matchStatus', width: 12 }, { header: 'Status', key: 'status', width: 14 }],
    rows: () => prisma.vendorBill.findMany({ orderBy: { createdAt: 'desc' } }),
  },
  journals: {
    perm: 'accounts:read',
    cols: [{ header: 'Voucher', key: 'voucherCode', width: 16 }, { header: 'Date', key: 'date', width: 12 }, { header: 'Type', key: 'voucherType', width: 16 }, { header: 'Account', key: 'account', width: 30 }, { header: 'Debit', key: 'debit', width: 14 }, { header: 'Credit', key: 'credit', width: 14 }, { header: 'Narration', key: 'narration', width: 40 }],
    rows: async () => {
      const [entries, accounts] = await Promise.all([prisma.journalEntry.findMany({ include: { lines: true }, orderBy: { date: 'desc' } }), prisma.account.findMany()]);
      const name = new Map(accounts.map(a => [a.id, `${a.code} ${a.name}`]));
      return entries.flatMap(e => e.lines.map(l => ({ voucherCode: e.voucherCode, date: e.date, voucherType: e.voucherType, account: name.get(l.accountId), debit: l.debit, credit: l.credit, narration: e.narration })));
    },
  },
  'receivables-ageing': {
    perm: 'finance:read',
    cols: [{ header: 'Customer', key: 'customerName', width: 32 }, { header: 'Invoice', key: 'invoiceCode', width: 16 }, { header: 'Due date', key: 'dueDate', width: 12 }, { header: 'Days overdue', key: 'daysOverdue' }, { header: 'Bucket', key: 'bucket', width: 12 }, { header: 'Balance', key: 'balanceAmount', width: 14 }],
    rows: async () => {
      const open = await prisma.salesInvoice.findMany({ where: { balanceAmount: { gt: 0.01 } }, orderBy: { dueDate: 'asc' } });
      const now = Date.now();
      return open.map(i => {
        const days = Math.floor((now - new Date(i.dueDate).getTime()) / 86_400_000);
        const bucket = days <= 0 ? 'Not due' : days <= 30 ? '1-30' : days <= 60 ? '31-60' : days <= 90 ? '61-90' : '90+';
        return { ...i, daysOverdue: Math.max(0, days), bucket };
      });
    },
  },
};

documentsRouter.get('/export/:entity.xlsx', ah(async (req, res) => {
  const def = EXPORTS[req.params.entity];
  if (!def) throw notFound(`Export ${req.params.entity}`);
  if (!can(req.user!.role, def.perm)) throw forbidden();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Quantum ERP';
  const ws = wb.addWorksheet(req.params.entity);
  ws.columns = def.cols.map(c => ({ ...c, width: c.width ?? 12 }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const r of await def.rows()) ws.addRow(Object.fromEntries(def.cols.map(c => [c.key, r[c.key] instanceof Date ? (r[c.key] as Date).toISOString().slice(0, 19).replace('T', ' ') : r[c.key]])));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: def.cols.length } };
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.entity}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}));

export const EXPORT_NAMES = Object.keys(EXPORTS);
