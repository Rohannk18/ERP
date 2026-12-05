import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { badRequest } from '../lib/errors';
import { round2, today } from '../lib/util';
import { splitTax } from '../lib/gst';
import { accountBalances, postJournal } from '../services/ledger';
import { createVendorBill, payVendorBill, releaseVendorBill, vendorLedger } from '../services/payables';
import { date, id, optStr, paymentMode } from './schemas';

export const accountingRouter = Router();
const read = requirePermission('finance:read');
const write = requirePermission('finance:write');
const gl = requirePermission('accounts:read');

const range = (q: any) => ({ from: typeof q.from === 'string' ? q.from : undefined, to: typeof q.to === 'string' ? q.to : undefined });
const inRange = (d: string, r: { from?: string; to?: string }) => (!r.from || d >= r.from) && (!r.to || d <= r.to);

// ─────────────────────────── Chart of accounts ───────────────────────────

accountingRouter.get('/accounting/accounts', gl, ah(async (req, res) => {
  res.json(await accountBalances(prisma as any, range(req.query)));
}));

accountingRouter.post('/accounting/accounts', write, ah(async (req, res) => {
  const b = parseBody(z.object({ code: z.string().trim().regex(/^\d{3,6}$/, 'Use a 3-6 digit code'), name: z.string().trim().min(1), type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']), group: z.string().trim().default('') }), req);
  res.status(201).json(await prisma.account.create({ data: b }));
}));

accountingRouter.get('/accounting/cost-centres', gl, ah(async (_req, res) => {
  res.json(await prisma.costCentre.findMany({ orderBy: { code: 'asc' } }));
}));
accountingRouter.post('/accounting/cost-centres', write, ah(async (req, res) => {
  const b = parseBody(z.object({ code: z.string().trim().toUpperCase().min(1), name: z.string().trim().min(1) }), req);
  res.status(201).json(await prisma.costCentre.create({ data: b }));
}));

// ─────────────────────────────── Journals ────────────────────────────────

accountingRouter.get('/accounting/journals', gl, ah(async (req, res) => {
  const r = range(req.query);
  const [entries, accounts] = await Promise.all([
    prisma.journalEntry.findMany({ where: { date: { gte: r.from ?? '0000', lte: r.to ?? '9999' } }, include: { lines: true }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 500 }),
    prisma.account.findMany(),
  ]);
  const name = new Map(accounts.map(a => [a.id, `${a.code} ${a.name}`]));
  res.json(entries.map(e => ({ ...e, lines: e.lines.map(l => ({ ...l, accountName: name.get(l.accountId) })) })));
}));

accountingRouter.post('/accounting/journals', write, ah(async (req, res) => {
  const b = parseBody(
    z.object({
      date: date.optional(),
      narration: z.string().trim().min(1, 'Narration is required'),
      gstAdjustment: z.enum(['ITC_REVERSAL', 'ITC_RECLAIM', 'RCM_LIABILITY', 'TDS_TCS', 'OTHERS']).optional(),
      lines: z.array(z.object({ accountId: id, debit: z.coerce.number().min(0).default(0), credit: z.coerce.number().min(0).default(0), costCentreId: optStr, description: optStr })).min(2),
    }),
    req,
  );
  const je = await tx(db =>
    postJournal(db, {
      date: b.date ?? today(),
      voucherType: 'MANUAL',
      narration: b.narration,
      gstAdjustment: b.gstAdjustment,
      userId: actor(req),
      lines: b.lines.map(l => ({ account: { id: l.accountId }, debit: l.debit, credit: l.credit, costCentreId: l.costCentreId, description: l.description })),
    }),
  );
  res.status(201).json(je);
}));

// ─────────────────────────── Financial statements ─────────────────────────

accountingRouter.get('/accounting/trial-balance', gl, ah(async (req, res) => {
  const rows = (await accountBalances(prisma as any, range(req.query))).filter(a => a.debit || a.credit);
  res.json({
    rows: rows.map(a => ({ code: a.code, name: a.name, type: a.type, debit: a.balance > 0 ? a.balance : 0, credit: a.balance < 0 ? -a.balance : 0 })),
    totalDebit: round2(rows.reduce((s, a) => s + Math.max(0, a.balance), 0)),
    totalCredit: round2(rows.reduce((s, a) => s + Math.max(0, -a.balance), 0)),
  });
}));

accountingRouter.get('/accounting/profit-loss', gl, ah(async (req, res) => {
  const all = await accountBalances(prisma as any, range(req.query));
  const income = all.filter(a => a.type === 'INCOME' && (a.debit || a.credit)).map(a => ({ code: a.code, name: a.name, amount: round2(-a.balance) }));
  const expenses = all.filter(a => a.type === 'EXPENSE' && (a.debit || a.credit)).map(a => ({ code: a.code, name: a.name, amount: round2(a.balance) }));
  const totalIncome = round2(income.reduce((s, a) => s + a.amount, 0));
  const totalExpenses = round2(expenses.reduce((s, a) => s + a.amount, 0));
  res.json({ income, expenses, totalIncome, totalExpenses, netProfit: round2(totalIncome - totalExpenses) });
}));

accountingRouter.get('/accounting/balance-sheet', gl, ah(async (req, res) => {
  const all = await accountBalances(prisma as any, { to: range(req.query).to });
  const pick = (t: string, sign: 1 | -1) => all.filter(a => a.type === t && (a.debit || a.credit)).map(a => ({ code: a.code, name: a.name, amount: round2(sign * a.balance) }));
  const profit = round2(-all.filter(a => a.type === 'INCOME' || a.type === 'EXPENSE').reduce((s, a) => s + a.balance, 0));
  const assets = pick('ASSET', 1);
  const liabilities = pick('LIABILITY', -1);
  const equity = [...pick('EQUITY', -1), { code: '—', name: 'Current period profit', amount: profit }];
  const sum = (x: { amount: number }[]) => round2(x.reduce((s, a) => s + a.amount, 0));
  res.json({ assets, liabilities, equity, totalAssets: sum(assets), totalLiabilitiesAndEquity: round2(sum(liabilities) + sum(equity)) });
}));

// ─────────────────────────────── Payables ────────────────────────────────

accountingRouter.get('/payables/bills', read, ah(async (_req, res) => {
  res.json(await prisma.vendorBill.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

accountingRouter.post('/payables/bills', write, ah(async (req, res) => {
  const b = parseBody(
    z.object({
      vendorId: id,
      vendorInvoiceNumber: z.string().trim().min(1),
      vendorInvoiceDate: date,
      purchaseOrderId: optStr,
      dueDate: date.optional(),
      costCentreId: optStr,
      items: z.array(z.object({ purchaseOrderItemId: optStr, description: optStr, quantity: z.coerce.number().positive(), unitRate: z.coerce.number().min(0), taxRate: z.coerce.number().min(0).max(28).optional() })).min(1),
    }),
    req,
  );
  res.status(201).json(await tx(db => createVendorBill(db, { ...b, userId: actor(req) })));
}));

accountingRouter.post('/payables/bills/:id/release', write, ah(async (req, res) => {
  const b = parseBody(z.object({ approve: z.boolean().default(true), note: optStr }), req);
  res.json(await tx(db => releaseVendorBill(db, req.params.id, b.approve, actor(req), b.note)));
}));

accountingRouter.post('/payables/bills/:id/payment', write, ah(async (req, res) => {
  const b = parseBody(z.object({ amount: z.coerce.number().positive(), paymentDate: date.optional(), paymentMode: paymentMode.default('NEFT'), transactionReference: z.string().trim().default(''), notes: optStr }), req);
  res.status(201).json(await tx(db => payVendorBill(db, { ...b, paymentDate: b.paymentDate ?? today(), vendorBillId: req.params.id, userId: actor(req) })));
}));

accountingRouter.get('/payables/payments', read, ah(async (_req, res) => {
  res.json(await prisma.vendorPayment.findMany({ orderBy: { createdAt: 'desc' } }));
}));

accountingRouter.get('/vendors/:id/ledger', requirePermission('finance:read', 'procurement:read'), ah(async (req, res) => {
  res.json(await vendorLedger(prisma as any, req.params.id));
}));

// ────────────────────────────── Ageing ───────────────────────────────────

function bucketise<T extends { dueDate: string; balanceAmount: number }>(rows: T[], party: (r: T) => string) {
  const now = Date.now();
  const buckets = ['Not due', '1-30', '31-60', '61-90', '90+'] as const;
  const byParty = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const days = Math.floor((now - new Date(r.dueDate).getTime()) / 86_400_000);
    const b = days <= 0 ? 'Not due' : days <= 30 ? '1-30' : days <= 60 ? '31-60' : days <= 90 ? '61-90' : '90+';
    const key = party(r);
    const rec = byParty.get(key) ?? Object.fromEntries([...buckets, 'total'].map(k => [k, 0]));
    rec[b] = round2(rec[b] + r.balanceAmount);
    rec.total = round2(rec.total + r.balanceAmount);
    byParty.set(key, rec);
  }
  return [...byParty.entries()].map(([party, v]) => ({ party, ...v }));
}

accountingRouter.get('/reports/receivables-ageing', read, ah(async (_req, res) => {
  const open = await prisma.salesInvoice.findMany({ where: { balanceAmount: { gt: 0.01 } } });
  res.json(bucketise(open, r => r.customerName ?? r.customerId));
}));

accountingRouter.get('/reports/payables-ageing', read, ah(async (_req, res) => {
  const open = await prisma.vendorBill.findMany({ where: { balanceAmount: { gt: 0.01 }, status: { notIn: ['REJECTED'] } } });
  res.json(bucketise(open, r => r.vendorName ?? r.vendorId));
}));

// ─────────────────────────────── GST returns ─────────────────────────────

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

accountingRouter.get('/gst/gstr1', gl, ah(async (req, res) => {
  const r = range(req.query);
  if (!r.from || !r.to) throw badRequest('Pass from and to dates (YYYY-MM-DD)');
  const [invoices, creditNotes, customers, products] = await Promise.all([
    prisma.salesInvoice.findMany({ include: { items: true } }),
    prisma.creditNote.findMany(),
    prisma.customer.findMany(),
    prisma.product.findMany(),
  ]);
  const cust = new Map(customers.map(c => [c.id, c]));
  const hsn = new Map(products.map(p => [p.id, p.hsnCode || 'NA']));
  const inv = invoices.filter(i => inRange(i.invoiceDate, r));
  const b2b = [];
  const b2c = { taxable: 0, cgst: 0, sgst: 0, igst: 0, invoices: 0 };
  for (const i of inv) {
    const gstin = (cust.get(i.customerId)?.taxNumber ?? '').toUpperCase();
    const t = splitTax(i.taxTotal, gstin);
    if (GSTIN_RE.test(gstin)) b2b.push({ gstin, customer: i.customerName, invoiceNumber: i.invoiceCode, invoiceDate: i.invoiceDate, invoiceValue: i.grandTotal, placeOfSupply: gstin.slice(0, 2), taxable: i.subtotal, ...t });
    else {
      b2c.taxable = round2(b2c.taxable + i.subtotal);
      b2c.cgst = round2(b2c.cgst + t.cgst);
      b2c.sgst = round2(b2c.sgst + t.sgst);
      b2c.igst = round2(b2c.igst + t.igst);
      b2c.invoices++;
    }
  }
  const cdnr = creditNotes
    .filter(c => inRange(c.noteDate, r))
    .map(c => {
      const gstin = (cust.get(c.customerId)?.taxNumber ?? '').toUpperCase();
      return { gstin, customer: c.customerName, noteNumber: c.creditNoteCode, noteDate: c.noteDate, againstInvoice: c.invoiceCode, reason: c.reason, noteValue: c.grandTotal, taxable: c.subtotal, registered: GSTIN_RE.test(gstin), ...splitTax(c.taxTotal, gstin) };
    });
  const hsnMap = new Map<string, { hsn: string; quantity: number; taxable: number; tax: number }>();
  for (const i of inv) for (const it of i.items) {
    const code = it.productId ? hsn.get(it.productId) ?? 'NA' : it.sku;
    const h = hsnMap.get(`${code}|${it.taxRate}`) ?? { hsn: code, rate: it.taxRate, quantity: 0, taxable: 0, tax: 0 } as any;
    h.quantity += it.quantity;
    h.taxable = round2(h.taxable + it.quantity * it.unitPrice);
    h.tax = round2(h.tax + it.taxAmount);
    hsnMap.set(`${code}|${it.taxRate}`, h);
  }
  res.json({ period: r, b2b, b2c, cdnr, hsnSummary: [...hsnMap.values()] });
}));

accountingRouter.get('/gst/gstr3b', gl, ah(async (req, res) => {
  const r = range(req.query);
  if (!r.from || !r.to) throw badRequest('Pass from and to dates (YYYY-MM-DD)');
  const [invoices, creditNotes, bills, debitNotes, customers, vendors] = await Promise.all([
    prisma.salesInvoice.findMany(),
    prisma.creditNote.findMany(),
    prisma.vendorBill.findMany({ where: { status: { not: 'REJECTED' } } }),
    prisma.debitNote.findMany(),
    prisma.customer.findMany(),
    prisma.vendor.findMany(),
  ]);
  const cg = new Map(customers.map(c => [c.id, c.taxNumber]));
  const vg = new Map(vendors.map(v => [v.id, v.taxNumber]));
  const acc = () => ({ taxable: 0, cgst: 0, sgst: 0, igst: 0 });
  const add = (a: ReturnType<typeof acc>, taxable: number, tax: number, gstin: string | undefined, sign = 1) => {
    const t = splitTax(tax, gstin);
    a.taxable = round2(a.taxable + sign * taxable);
    a.cgst = round2(a.cgst + sign * t.cgst);
    a.sgst = round2(a.sgst + sign * t.sgst);
    a.igst = round2(a.igst + sign * t.igst);
  };
  const outward = acc();
  for (const i of invoices.filter(i => inRange(i.invoiceDate, r))) add(outward, i.subtotal, i.taxTotal, cg.get(i.customerId));
  for (const c of creditNotes.filter(c => inRange(c.noteDate, r))) add(outward, c.subtotal, c.taxTotal, cg.get(c.customerId), -1);
  const itc = acc();
  for (const b of bills.filter(b => inRange(b.vendorInvoiceDate, r))) add(itc, b.subtotal, b.taxTotal, vg.get(b.vendorId));
  for (const d of debitNotes.filter(d => inRange(d.noteDate, r))) add(itc, d.subtotal, d.taxTotal, vg.get(d.vendorId), -1);
  const manualAdj = await prisma.journalEntry.findMany({ where: { gstAdjustment: { not: null }, date: { gte: r.from, lte: r.to } }, select: { voucherCode: true, gstAdjustment: true, narration: true } });
  const payable = { cgst: round2(outward.cgst - itc.cgst), sgst: round2(outward.sgst - itc.sgst), igst: round2(outward.igst - itc.igst) };
  res.json({
    period: r,
    '3.1a_outwardTaxable': outward,
    '4_eligibleITC': itc,
    netTaxPayable: { ...payable, total: round2(payable.cgst + payable.sgst + payable.igst) },
    manualAdjustments: manualAdj,
    note: 'Summary for review. ITC is shown before cross-utilisation (IGST → CGST/SGST); file from the GST portal.',
  });
}));
