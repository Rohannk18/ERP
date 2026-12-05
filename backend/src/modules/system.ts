import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, hashPassword, publicUser, requirePermission } from '../auth/auth';
import { ROLES, ROLE_PERMISSIONS, can } from '../auth/permissions';
import { badRequest, conflict, notFound } from '../lib/errors';
import { logActivity } from '../lib/audit';
import { round2 } from '../lib/util';
import { actionApproval } from '../services/approvals';
import { customerLedger } from '../services/finance';
import { getSettings } from '../services/settings';

export const systemRouter = Router();

// ─────────────────────────────── Users ───────────────────────────────

systemRouter.get('/users', ah(async (req, res) => {
  const all = req.query.all === '1' && can(req.user!.role, 'users:manage');
  const users = await prisma.user.findMany({ where: all ? {} : { isActive: true }, orderBy: { createdAt: 'asc' } });
  res.json(users.map(publicUser));
}));

const userSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ROLES),
  department: z.string().trim().default(''),
  password: z.string().min(8, 'Use at least 8 characters'),
});

systemRouter.post('/users', requirePermission('users:manage'), ah(async (req, res) => {
  const { password, ...data } = parseBody(userSchema, req);
  if (await prisma.user.findUnique({ where: { email: data.email } })) throw conflict(`A user with ${data.email} already exists`);
  const user = await prisma.user.create({ data: { ...data, passwordHash: await hashPassword(password) } });
  await logActivity(prisma as any, { entityType: 'USER', entityId: user.id, userId: actor(req), action: 'USER_CREATED', newValues: { email: user.email, role: user.role }, notes: `User ${user.email} created as ${user.role}` });
  res.status(201).json(publicUser(user));
}));

systemRouter.put('/users/:id', requirePermission('users:manage'), ah(async (req, res) => {
  const body = parseBody(userSchema.partial().extend({ isActive: z.boolean().optional() }), req);
  const { password, ...data } = body;
  if (req.params.id === actor(req) && (body.isActive === false || (body.role && body.role !== req.user!.role))) {
    throw badRequest('You cannot deactivate yourself or change your own role');
  }
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { ...data, ...(data.isActive !== undefined ? { pendingApproval: false } : {}), ...(password ? { passwordHash: await hashPassword(password) } : {}) },
  });
  await logActivity(prisma as any, { entityType: 'USER', entityId: user.id, userId: actor(req), action: 'USER_UPDATED', newValues: { ...data, passwordReset: !!password }, notes: `User ${user.email} updated${password ? ' (password reset)' : ''}${data.isActive === false ? ' (deactivated)' : ''}` });
  res.json(publicUser(user));
}));

systemRouter.get('/roles', ah(async (_req, res) => {
  res.json(ROLES.map(role => ({ role, permissions: ROLE_PERMISSIONS[role] })));
}));

// ─────────────────────────── Customer ledger ─────────────────────────

systemRouter.get('/customers/:id/ledger', requirePermission('finance:read', 'sales:read'), ah(async (req, res) => {
  res.json(await customerLedger(prisma as any, req.params.id));
}));

// ───────────────────────────── Approvals ─────────────────────────────

systemRouter.get('/approvals/inbox', ah(async (_req, res) => {
  res.json(await prisma.approvalRequest.findMany({ orderBy: { createdAt: 'desc' } }));
}));

systemRouter.post('/approvals/requests/:id/action', requirePermission('approvals:action', 'sales:approve'), ah(async (req, res) => {
  const body = parseBody(z.object({ action: z.enum(['APPROVED', 'REJECTED']), comments: z.string().trim().default('') }), req);
  res.json(await tx(db => actionApproval(db, req.params.id, body.action, body.comments, req.user!)));
}));

systemRouter.get('/approvals/rules', ah(async (_req, res) => {
  res.json(await prisma.approvalRule.findMany({ orderBy: [{ documentType: 'asc' }, { stepOrder: 'asc' }] }));
}));

const ruleSchema = z.object({
  documentType: z.enum(['QUOTATION', 'SALES_ORDER', 'PURCHASE_ORDER', 'INVOICE']),
  name: z.string().trim().min(1),
  minAmount: z.coerce.number().min(0).default(0),
  maxDiscountPercentage: z.coerce.number().min(0).max(100).default(100),
  requiredRole: z.enum(ROLES),
  stepOrder: z.coerce.number().int().min(1).default(1),
  isActive: z.boolean().default(true),
});
systemRouter.post('/approvals/rules', requirePermission('settings:write'), ah(async (req, res) => {
  res.status(201).json(await prisma.approvalRule.create({ data: parseBody(ruleSchema, req) }));
}));
systemRouter.put('/approvals/rules/:id', requirePermission('settings:write'), ah(async (req, res) => {
  res.json(await prisma.approvalRule.update({ where: { id: req.params.id }, data: parseBody(ruleSchema.partial(), req) }));
}));

// ─────────────────────── Activity & notifications ───────────────────

systemRouter.get('/activity-logs', ah(async (req, res) => {
  const where = typeof req.query.entityId === 'string' ? { entityId: req.query.entityId } : {};
  res.json(await prisma.activityLog.findMany({ where, orderBy: { timestamp: 'desc' }, take: 500 }));
}));

systemRouter.get('/notifications', ah(async (req, res) => {
  res.json(await prisma.notification.findMany({ where: { userId: actor(req) }, orderBy: { createdAt: 'desc' }, take: 100 }));
}));

systemRouter.put('/notifications/:id/read', ah(async (req, res) => {
  const n = await prisma.notification.findFirst({ where: { id: req.params.id, userId: actor(req) } });
  if (!n) throw notFound('Notification');
  res.json(await prisma.notification.update({ where: { id: n.id }, data: { isRead: true } }));
}));

// ───────────────────────────── Settings ──────────────────────────────

systemRouter.get('/settings', ah(async (_req, res) => {
  res.json(await getSettings(prisma as any));
}));

const settingsSchema = z
  .object({
    invoiceTrigger: z.enum(['ON_SALES_ORDER', 'ON_DISPATCH', 'ON_DELIVERY', 'ON_EXECUTION', 'MANUAL']),
    allocationStrategy: z.enum(['FIFO', 'NEAREST_WAREHOUSE', 'CUSTOMER_TIER', 'DELIVERY_DATE']),
    autoStockCheckOnApproval: z.boolean(),
    autoIndentOnShortage: z.boolean(),
    autoAllocateOnGRN: z.boolean(),
    allowPartialDispatch: z.boolean(),
  })
  .partial();

systemRouter.put('/settings', requirePermission('settings:write'), ah(async (req, res) => {
  const data = parseBody(settingsSchema, req);
  const s = await tx(async db => {
    const before = await getSettings(db);
    await db.systemSettings.update({ where: { id: 1 }, data });
    await logActivity(db, { entityType: 'SETTINGS', entityId: 'system', userId: actor(req), action: 'SETTINGS_UPDATED', oldValues: before, newValues: data });
    return getSettings(db);
  });
  res.json(s);
}));

// ───────────────────────────── Reports ───────────────────────────────

systemRouter.get('/reports/dashboard-kpis', requirePermission('reports:read'), ah(async (_req, res) => {
  const [totalLeads, activeEnquiries, pendingQuotations, orders, invoiced, received, activeProductsCount] = await Promise.all([
    prisma.lead.count(),
    prisma.enquiry.count({ where: { status: { not: 'CONVERTED' } } }),
    prisma.quotation.count({ where: { isActiveVersion: true, commercialStatus: { notIn: ['ACCEPTED', 'REJECTED'] } } }),
    prisma.salesOrder.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.salesInvoice.aggregate({ _sum: { grandTotal: true, balanceAmount: true } }),
    prisma.payment.aggregate({ _sum: { amountPaid: true } }),
    prisma.product.count({ where: { isActive: true } }),
  ]);
  const count = (...statuses: string[]) => orders.filter(o => statuses.includes(o.status)).reduce((s, o) => s + o._count._all, 0);
  res.json({
    totalLeads,
    activeEnquiries,
    pendingQuotations,
    ordersAwaitingStock: count('STOCK_CHECKING', 'PARTIALLY_ALLOCATED'),
    ordersProcurementPending: count('PROCUREMENT_PENDING'),
    ordersReadyDispatch: count('FULLY_ALLOCATED', 'READY_FOR_DISPATCH'),
    ordersInExecution: count('DISPATCHED', 'PARTIALLY_DISPATCHED', 'IN_EXECUTION'),
    totalInvoicedValue: round2(invoiced._sum.grandTotal ?? 0),
    totalOutstanding: round2(invoiced._sum.balanceAmount ?? 0),
    totalReceivedValue: round2(received._sum.amountPaid ?? 0),
    salesOrdersCount: orders.reduce((s, o) => s + o._count._all, 0),
    activeProductsCount,
  });
}));

/** Real pipeline / fulfilment / vendor metrics (replaces the hard-coded report tiles). */
systemRouter.get('/reports/performance', requirePermission('reports:read'), ah(async (_req, res) => {
  const [leads, convertedLeads, quotes, acceptedQuotes, orders, dispatches, pos, grns] = await Promise.all([
    prisma.lead.count(),
    prisma.lead.count({ where: { status: 'CONVERTED' } }),
    prisma.quotation.count({ where: { isActiveVersion: true } }),
    prisma.quotation.count({ where: { commercialStatus: 'ACCEPTED' } }),
    prisma.salesOrder.findMany({ select: { id: true, createdAt: true } }),
    prisma.dispatch.findMany({ select: { salesOrderId: true, dispatchDate: true }, orderBy: { dispatchDate: 'asc' } }),
    prisma.purchaseOrder.findMany({ select: { id: true, expectedDeliveryDate: true } }),
    prisma.goodsReceipt.findMany({ select: { purchaseOrderId: true, receiptDate: true }, orderBy: { receiptDate: 'asc' } }),
  ]);
  const firstDispatch = new Map<string, Date>();
  for (const d of dispatches) if (!firstDispatch.has(d.salesOrderId)) firstDispatch.set(d.salesOrderId, d.dispatchDate);
  const cycleDays = orders
    .filter(o => firstDispatch.has(o.id))
    .map(o => (firstDispatch.get(o.id)!.getTime() - o.createdAt.getTime()) / 86_400_000);
  const firstGrn = new Map<string, Date>();
  for (const g of grns) if (!firstGrn.has(g.purchaseOrderId)) firstGrn.set(g.purchaseOrderId, g.receiptDate);
  const received = pos.filter(p => firstGrn.has(p.id));
  const onTime = received.filter(p => firstGrn.get(p.id)!.toISOString().slice(0, 10) <= p.expectedDeliveryDate).length;
  res.json({
    leadConversionRate: leads ? round2((convertedLeads / leads) * 100) : null,
    quoteWinRate: quotes ? round2((acceptedQuotes / quotes) * 100) : null,
    avgFulfilmentDays: cycleDays.length ? round2(cycleDays.reduce((s, d) => s + d, 0) / cycleDays.length) : null,
    vendorOnTimeRate: received.length ? round2((onTime / received.length) * 100) : null,
    sample: { leads, quotes, ordersShipped: cycleDays.length, posReceived: received.length },
  });
}));
