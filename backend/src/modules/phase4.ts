import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { notFound } from '../lib/errors';
import { nextCode } from '../lib/codes';
import { logActivity } from '../lib/audit';
import { today } from '../lib/util';
import { renderPayslip } from '../lib/pdf';
import { date, id, optStr, posQty } from './schemas';
import { WO_STAGES, cancelWorkOrder, createBom, createWorkOrder, issueMaterials, recordOutput, releaseWorkOrder, setStage, workOrderDetail } from '../services/production';
import { ISSUE_TYPES, SLA_HOURS, amcInstalment, billAmc, closeTicket, createAmc, createTicket, expireAmcs, updateTicket } from '../services/service';
import { LEAVE_POLICY, STATUTORY, actionLeave, applyLeave, approvePayroll, leaveBalances, markPayrollPaid, runPayroll } from '../services/hr';
import { demandForecast, revenueForecast } from '../services/forecast';

export const phase4Router = Router();

// ─────────────────────────────── Production ───────────────────────────────

const prodRead = requirePermission('production:read');
const prodWrite = requirePermission('production:write');

phase4Router.get('/production/boms', prodRead, ah(async (_req, res) => {
  res.json(await prisma.billOfMaterials.findMany({ include: { items: true }, orderBy: [{ productName: 'asc' }, { version: 'desc' }] }));
}));

phase4Router.post('/production/boms', prodWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({
      productId: id,
      outputQty: posQty.default(1),
      notes: optStr,
      items: z.array(z.object({ componentProductId: id, quantity: z.coerce.number().positive(), scrapPct: z.coerce.number().min(0).max(50).default(0) })).min(1, 'Add at least one component'),
    }),
    req,
  );
  res.status(201).json(await tx(db => createBom(db, { ...b, userId: actor(req) })));
}));

phase4Router.get('/production/work-orders', prodRead, ah(async (_req, res) => {
  res.json(await prisma.workOrder.findMany({ include: { materials: true }, orderBy: { createdAt: 'desc' } }));
}));

phase4Router.get('/production/work-orders/:id', prodRead, ah(async (req, res) => {
  res.json(await workOrderDetail(prisma as any, req.params.id));
}));

phase4Router.post('/production/work-orders', prodWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({ productId: id, quantity: posQty, warehouseId: id, salesOrderId: optStr, plannedStart: date.optional(), plannedEnd: date.optional(), priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'), notes: optStr, raiseIndentForShortage: z.boolean().default(true) }),
    req,
  );
  res.status(201).json(await tx(db => createWorkOrder(db, { ...b, userId: actor(req) })));
}));

phase4Router.post('/production/work-orders/:id/release', prodWrite, ah(async (req, res) => {
  res.json(await tx(db => releaseWorkOrder(db, req.params.id, actor(req))));
}));
phase4Router.post('/production/work-orders/:id/issue', prodWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ lines: z.array(z.object({ materialId: id, quantity: z.coerce.number().int().min(0) })).optional() }), req);
  res.json(await tx(db => issueMaterials(db, req.params.id, b.lines, actor(req))));
}));
phase4Router.post('/production/work-orders/:id/stage', prodWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ stage: z.enum(WO_STAGES) }), req);
  res.json(await tx(db => setStage(db, req.params.id, b.stage, actor(req))));
}));
phase4Router.post('/production/work-orders/:id/output', prodWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ goodQty: z.coerce.number().int().min(0), rejectedQty: z.coerce.number().int().min(0).default(0), complete: z.boolean().default(false) }), req);
  res.json(await tx(db => recordOutput(db, req.params.id, { ...b, userId: actor(req) })));
}));
phase4Router.post('/production/work-orders/:id/cancel', prodWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ reason: optStr }), req);
  res.json(await tx(db => cancelWorkOrder(db, req.params.id, actor(req), b.reason)));
}));

// ─────────────────────────────── Service ───────────────────────────────

const svcRead = requirePermission('service:read');
const svcWrite = requirePermission('service:write');

phase4Router.get('/service/meta', svcRead, ah(async (_req, res) => {
  const engineers = await prisma.user.findMany({ where: { isActive: true, role: { in: ['SERVICE_MGR', 'SALES_EXEC', 'SALES_MGR', 'WAREHOUSE_MGR', 'SUPER_ADMIN'] } }, select: { id: true, name: true, role: true } });
  res.json({ issueTypes: ISSUE_TYPES, slaHours: SLA_HOURS, engineers });
}));

phase4Router.get('/service/tickets', svcRead, ah(async (_req, res) => {
  const rows = await prisma.serviceTicket.findMany({ orderBy: { createdAt: 'desc' } });
  const now = Date.now();
  res.json(rows.map(t => ({ ...t, slaBreached: !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status) ? t.slaDueAt.getTime() < now : (t.resolvedAt ?? t.closedAt ?? new Date()).getTime() > t.slaDueAt.getTime() })));
}));

phase4Router.post('/service/tickets', svcWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({ customerId: id, productId: optStr, serialNumber: optStr, issueType: z.enum(ISSUE_TYPES as [string, ...string[]]), description: z.string().trim().min(3), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'), channel: z.enum(['PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'PORTAL']).default('PHONE'), assignedToUserId: optStr }),
    req,
  );
  res.status(201).json(await tx(db => createTicket(db, { ...b, userId: actor(req) })));
}));

phase4Router.put('/service/tickets/:id', svcWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ status: z.enum(['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CANCELLED']).optional(), assignedToUserId: optStr, resolution: optStr, serviceCharge: z.coerce.number().min(0).optional(), note: optStr }), req);
  res.json(await tx(db => updateTicket(db, req.params.id, { ...b, userId: actor(req) })));
}));

phase4Router.post('/service/tickets/:id/close', svcWrite, ah(async (req, res) => {
  res.json(await tx(db => closeTicket(db, req.params.id, actor(req))));
}));

phase4Router.get('/service/tickets/:id/history', svcRead, ah(async (req, res) => {
  res.json(await prisma.activityLog.findMany({ where: { entityId: req.params.id }, orderBy: { timestamp: 'asc' } }));
}));

phase4Router.get('/service/amc', svcRead, ah(async (_req, res) => {
  await expireAmcs(prisma as any);
  const rows = await prisma.amcContract.findMany({ orderBy: { createdAt: 'desc' } });
  const tickets = await prisma.serviceTicket.groupBy({ by: ['amcContractId'], _count: { _all: true }, where: { amcContractId: { not: null } } });
  res.json(rows.map(a => ({ ...a, instalment: amcInstalment(a), ticketCount: tickets.find(t => t.amcContractId === a.id)?._count._all ?? 0 })));
}));

phase4Router.post('/service/amc', svcWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({ customerId: id, coverage: z.string().trim().min(2), assets: optStr, startDate: date, endDate: date, contractValue: z.coerce.number().positive(), taxRate: z.coerce.number().min(0).max(28).default(18), billingFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'ONE_TIME']).default('YEARLY'), visitsPerYear: z.coerce.number().int().min(0).default(4) }),
    req,
  );
  res.status(201).json(await tx(db => createAmc(db, { ...b, userId: actor(req) })));
}));

phase4Router.post('/service/amc/:id/bill', requirePermission('finance:write', 'service:write'), ah(async (req, res) => {
  res.status(201).json(await tx(db => billAmc(db, req.params.id, actor(req))));
}));

phase4Router.post('/service/amc/:id/cancel', svcWrite, ah(async (req, res) => {
  const a = await prisma.amcContract.update({ where: { id: req.params.id }, data: { status: 'CANCELLED', nextBillingDate: null } });
  await logActivity(prisma as any, { entityType: 'AMC', entityId: a.id, userId: actor(req), action: 'AMC_CANCELLED', notes: `${a.amcCode} cancelled` });
  res.json(a);
}));

// ─────────────────────────────── HR & Payroll ───────────────────────────────

const hrRead = requirePermission('hr:read');
const hrWrite = requirePermission('hr:write');

const employeeSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email().or(z.literal('')).default(''),
  phone: z.string().trim().default(''),
  department: z.string().trim().default(''),
  designation: z.string().trim().default(''),
  dateOfJoining: date,
  dateOfLeaving: date.optional().nullable(),
  status: z.enum(['ACTIVE', 'ON_NOTICE', 'EXITED']).default('ACTIVE'),
  pan: z.string().trim().toUpperCase().regex(/^$|^[A-Z]{5}\d{4}[A-Z]$/, 'PAN format is ABCDE1234F').default(''),
  uan: z.string().trim().default(''),
  esiNumber: z.string().trim().default(''),
  bankAccount: z.string().trim().default(''),
  ifsc: z.string().trim().toUpperCase().regex(/^$|^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC format is ABCD0123456').default(''),
  basic: z.coerce.number().positive('Basic salary is required'),
  hra: z.coerce.number().min(0).default(0),
  allowances: z.coerce.number().min(0).default(0),
  pfApplicable: z.boolean().default(true),
  esiApplicable: z.boolean().default(true),
  professionalTax: z.coerce.number().min(0).max(2500).default(200),
  monthlyTds: z.coerce.number().min(0).default(0),
  userId: optStr,
});

phase4Router.get('/hr/employees', hrRead, ah(async (_req, res) => {
  res.json(await prisma.employee.findMany({ orderBy: { employeeCode: 'asc' } }));
}));
phase4Router.post('/hr/employees', hrWrite, ah(async (req, res) => {
  const b = parseBody(employeeSchema, req);
  const e = await tx(async db => {
    const employeeCode = await nextCode(db, 'EMP');
    const created = await db.employee.create({ data: { ...b, dateOfLeaving: b.dateOfLeaving ?? null, employeeCode } });
    await logActivity(db, { entityType: 'EMPLOYEE', entityId: created.id, userId: actor(req), action: 'EMPLOYEE_CREATED', notes: `${employeeCode} ${b.name} joined` });
    return created;
  });
  res.status(201).json(e);
}));
phase4Router.put('/hr/employees/:id', hrWrite, ah(async (req, res) => {
  const b = parseBody(employeeSchema.partial(), req);
  const e = await prisma.employee.update({ where: { id: req.params.id }, data: b });
  await logActivity(prisma as any, { entityType: 'EMPLOYEE', entityId: e.id, userId: actor(req), action: 'EMPLOYEE_UPDATED', newValues: Object.keys(b), notes: `${e.employeeCode} updated` });
  res.json(e);
}));

phase4Router.get('/hr/attendance', hrRead, ah(async (req, res) => {
  const month = typeof req.query.month === 'string' ? req.query.month : today().slice(0, 7);
  res.json(await prisma.attendance.findMany({ where: { date: { gte: `${month}-01`, lte: `${month}-31` } } }));
}));
phase4Router.post('/hr/attendance', hrWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({ date, entries: z.array(z.object({ employeeId: id, status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF']), checkIn: optStr, checkOut: optStr })).min(1) }),
    req,
  );
  const n = await tx(async db => {
    for (const e of b.entries) {
      await db.attendance.upsert({
        where: { employeeId_date: { employeeId: e.employeeId, date: b.date } },
        create: { employeeId: e.employeeId, date: b.date, status: e.status, checkIn: e.checkIn, checkOut: e.checkOut },
        update: { status: e.status, checkIn: e.checkIn, checkOut: e.checkOut },
      });
    }
    return b.entries.length;
  });
  res.json({ saved: n });
}));

phase4Router.get('/hr/leave-policy', hrRead, ah(async (_req, res) => res.json({ policy: LEAVE_POLICY, statutory: STATUTORY })));
phase4Router.get('/hr/leaves', hrRead, ah(async (_req, res) => {
  res.json(await prisma.leaveRequest.findMany({ orderBy: { createdAt: 'desc' } }));
}));
phase4Router.get('/hr/employees/:id/leave-balance', hrRead, ah(async (req, res) => {
  res.json(await leaveBalances(prisma as any, req.params.id));
}));
phase4Router.post('/hr/leaves', hrWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ employeeId: id, leaveType: z.enum(['CL', 'SL', 'EL', 'LOP']), fromDate: date, toDate: date, halfDay: z.boolean().default(false), reason: optStr }), req);
  res.status(201).json(await tx(db => applyLeave(db, { ...b, userId: actor(req) })));
}));
phase4Router.post('/hr/leaves/:id/action', hrWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ approve: z.boolean(), note: optStr }), req);
  res.json(await tx(db => actionLeave(db, req.params.id, b.approve, actor(req), b.note)));
}));

phase4Router.get('/hr/payroll', hrRead, ah(async (_req, res) => {
  res.json(await prisma.payrollRun.findMany({ include: { payslips: true }, orderBy: { month: 'desc' } }));
}));
phase4Router.post('/hr/payroll', hrWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), req);
  res.status(201).json(await tx(db => runPayroll(db, b.month, actor(req))));
}));
phase4Router.post('/hr/payroll/:id/approve', requirePermission('hr:write', 'finance:write'), ah(async (req, res) => {
  res.json(await tx(db => approvePayroll(db, req.params.id, actor(req))));
}));
phase4Router.post('/hr/payroll/:id/paid', requirePermission('finance:write'), ah(async (req, res) => {
  const b = parseBody(z.object({ paidOn: date.optional() }), req);
  res.json(await tx(db => markPayrollPaid(db, req.params.id, b.paidOn ?? today(), actor(req))));
}));
phase4Router.get('/hr/payslips/:id/pdf', hrRead, ah(async (req, res) => {
  const slip = await prisma.payslip.findUnique({ where: { id: req.params.id }, include: { payrollRun: true } });
  if (!slip) throw notFound('Payslip');
  const e = await prisma.employee.findUnique({ where: { id: slip.employeeId } });
  const buf = await renderPayslip({
    month: slip.payrollRun.month,
    employee: { code: slip.employeeCode, name: slip.employeeName, designation: e?.designation ?? '', department: e?.department ?? '', pan: e?.pan ?? '', uan: e?.uan ?? '', bankAccount: e?.bankAccount ?? '', dateOfJoining: e?.dateOfJoining ?? '' },
    daysInMonth: slip.daysInMonth,
    paidDays: slip.paidDays,
    lopDays: slip.lopDays,
    earnings: [['Basic', slip.basic], ['HRA', slip.hra], ['Other allowances', slip.allowances]],
    deductions: ([['Provident fund', slip.pfEmployee], ['ESI', slip.esiEmployee], ['Professional tax', slip.professionalTax], ['Income tax (TDS)', slip.tds]] as [string, number][]).filter(d => d[1] > 0),
    netPay: slip.netPay,
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Payslip-${slip.employeeCode}-${slip.payrollRun.month}.pdf"`);
  res.send(buf);
}));

// ─────────────────────────────── Forecasting ───────────────────────────────

phase4Router.get('/reports/demand-forecast', requirePermission('reports:read'), ah(async (req, res) => {
  const history = Math.min(24, Math.max(3, Number(req.query.history) || 6));
  const lead = Math.min(6, Math.max(0.25, Number(req.query.leadTimeMonths) || 1));
  res.json(await demandForecast(prisma as any, { history, leadTimeMonths: lead }));
}));
phase4Router.get('/reports/revenue-forecast', requirePermission('reports:read'), ah(async (_req, res) => {
  res.json(await revenueForecast(prisma as any));
}));
