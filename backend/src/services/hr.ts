import { Db } from '../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { nextCode } from '../lib/codes';
import { logActivity, notifyRole } from '../lib/audit';
import { round2, today } from '../lib/util';
import { postJournal } from './ledger';

export const LEAVE_POLICY: Record<string, { label: string; perYear: number; paid: boolean }> = {
  CL: { label: 'Casual leave', perYear: 12, paid: true },
  SL: { label: 'Sick leave', perYear: 12, paid: true },
  EL: { label: 'Earned leave', perYear: 15, paid: true },
  LOP: { label: 'Loss of pay', perYear: 365, paid: false },
};

/** Statutory parameters (India). PF on basic capped at the wage ceiling; ESI only up to the gross limit. */
export const STATUTORY = { pfRate: 0.12, pfWageCeiling: 15000, esiEmployeeRate: 0.0075, esiEmployerRate: 0.0325, esiGrossLimit: 21000 };

const days = (from: string, to: string) => Math.round((new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime()) / 86_400_000) + 1;
const daysInMonth = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const monthDates = (month: string) => Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

export async function leaveBalances(db: Db, employeeId: string, year = today().slice(0, 4)) {
  const taken = await db.leaveRequest.findMany({ where: { employeeId, status: { in: ['APPROVED', 'PENDING'] }, fromDate: { gte: `${year}-01-01`, lte: `${year}-12-31` } } });
  return Object.entries(LEAVE_POLICY)
    .filter(([k]) => k !== 'LOP')
    .map(([type, p]) => {
      const used = taken.filter(t => t.leaveType === type && t.status === 'APPROVED').reduce((s, t) => s + t.days, 0);
      const pending = taken.filter(t => t.leaveType === type && t.status === 'PENDING').reduce((s, t) => s + t.days, 0);
      return { leaveType: type, label: p.label, entitled: p.perYear, used, pending, balance: p.perYear - used - pending };
    });
}

export async function applyLeave(db: Db, p: { employeeId: string; leaveType: string; fromDate: string; toDate: string; halfDay?: boolean; reason?: string; userId: string }) {
  const emp = await db.employee.findUnique({ where: { id: p.employeeId } });
  if (!emp) throw notFound('Employee');
  if (!LEAVE_POLICY[p.leaveType]) throw badRequest('Unknown leave type');
  if (p.toDate < p.fromDate) throw badRequest('To date is before from date');
  const n = p.halfDay ? 0.5 : days(p.fromDate, p.toDate);
  const overlap = await db.leaveRequest.findFirst({ where: { employeeId: emp.id, status: { in: ['PENDING', 'APPROVED'] }, fromDate: { lte: p.toDate }, toDate: { gte: p.fromDate } } });
  if (overlap) throw conflict(`Overlaps leave from ${overlap.fromDate} to ${overlap.toDate}`);
  if (p.leaveType !== 'LOP') {
    const bal = (await leaveBalances(db, emp.id, p.fromDate.slice(0, 4))).find(b => b.leaveType === p.leaveType)!;
    if (n > bal.balance) throw badRequest(`Only ${bal.balance} day(s) of ${bal.label.toLowerCase()} left`);
  }
  const lr = await db.leaveRequest.create({ data: { employeeId: emp.id, employeeName: emp.name, leaveType: p.leaveType, fromDate: p.fromDate, toDate: p.toDate, days: n, reason: p.reason ?? '' } });
  await notifyRole(db, 'HR_MGR', `Leave request: ${emp.name}`, `${n} day(s) ${p.leaveType} from ${p.fromDate}`, '/hr');
  return lr;
}

export async function actionLeave(db: Db, id: string, approve: boolean, userId: string, note?: string) {
  const lr = await db.leaveRequest.findUnique({ where: { id } });
  if (!lr) throw notFound('Leave request');
  if (lr.status !== 'PENDING') throw badRequest(`Leave is already ${lr.status}`);
  const emp = await db.employee.findUnique({ where: { id: lr.employeeId } });
  if (emp?.userId && emp.userId === userId) throw forbidden('You cannot approve your own leave');
  const updated = await db.leaveRequest.update({ where: { id }, data: { status: approve ? 'APPROVED' : 'REJECTED', actionedByUserId: userId, actionNote: note ?? '' } });
  if (approve) {
    const dates: string[] = [];
    for (let d = lr.fromDate; d <= lr.toDate; d = new Date(new Date(d + 'T00:00:00Z').getTime() + 86_400_000).toISOString().slice(0, 10)) dates.push(d);
    for (const d of dates) {
      const status = lr.days === 0.5 ? 'HALF_DAY' : 'LEAVE';
      await db.attendance.upsert({ where: { employeeId_date: { employeeId: lr.employeeId, date: d } }, create: { employeeId: lr.employeeId, date: d, status, notes: lr.leaveType }, update: { status, notes: lr.leaveType } });
    }
  }
  await logActivity(db, { entityType: 'LEAVE', entityId: id, userId, action: approve ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED', notes: `${lr.employeeName}: ${lr.days} day(s) ${lr.leaveType} ${approve ? 'approved' : 'rejected'}` });
  return updated;
}

/** Days without pay in a month: absences, LOP leave, half of half-days not covered by paid leave. Unmarked days count as present. */
async function lopDays(db: Db, employeeId: string, month: string, joinDate: string) {
  const att = await db.attendance.findMany({ where: { employeeId, date: { gte: `${month}-01`, lte: `${month}-31` } } });
  const leaves = await db.leaveRequest.findMany({ where: { employeeId, status: 'APPROVED', fromDate: { lte: `${month}-31` }, toDate: { gte: `${month}-01` } } });
  const leaveOn = (d: string) => leaves.find(l => l.fromDate <= d && l.toDate >= d);
  let lop = 0;
  for (const d of monthDates(month)) {
    if (d < joinDate) { lop += 1; continue; }
    const a = att.find(x => x.date === d);
    const l = leaveOn(d);
    if (a?.status === 'ABSENT') lop += 1;
    else if (a?.status === 'HALF_DAY' && !(l && LEAVE_POLICY[l.leaveType]?.paid)) lop += 0.5;
    else if (a?.status === 'LEAVE' && l && !LEAVE_POLICY[l.leaveType]?.paid) lop += 1;
  }
  return lop;
}

export function computePay(e: { basic: number; hra: number; allowances: number; pfApplicable: boolean; esiApplicable: boolean; professionalTax: number; monthlyTds: number }, dim: number, lop: number) {
  const f = Math.max(0, (dim - lop) / dim);
  const basic = round2(e.basic * f);
  const hra = round2(e.hra * f);
  const allowances = round2(e.allowances * f);
  const gross = round2(basic + hra + allowances);
  const pfWage = Math.min(basic, STATUTORY.pfWageCeiling);
  const pfEmployee = e.pfApplicable ? Math.round(pfWage * STATUTORY.pfRate) : 0;
  const pfEmployer = pfEmployee;
  const esiOn = e.esiApplicable && e.basic + e.hra + e.allowances <= STATUTORY.esiGrossLimit;
  const esiEmployee = esiOn ? Math.ceil(gross * STATUTORY.esiEmployeeRate) : 0;
  const esiEmployer = esiOn ? Math.ceil(gross * STATUTORY.esiEmployerRate) : 0;
  const professionalTax = gross > 0 ? e.professionalTax : 0;
  const tds = gross > 0 ? e.monthlyTds : 0;
  const totalDeductions = round2(pfEmployee + esiEmployee + professionalTax + tds);
  return { paidDays: dim - lop, lopDays: lop, basic, hra, allowances, gross, pfEmployee, esiEmployee, professionalTax, tds, totalDeductions, netPay: round2(gross - totalDeductions), pfEmployer, esiEmployer };
}

export async function runPayroll(db: Db, month: string, userId: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw badRequest('Month must be YYYY-MM');
  if (month > today().slice(0, 7)) throw badRequest('Cannot run payroll for a future month');
  const existing = await db.payrollRun.findUnique({ where: { month } });
  if (existing && existing.status !== 'DRAFT') throw conflict(`Payroll for ${month} is already ${existing.status}`);
  if (existing) await db.payrollRun.delete({ where: { id: existing.id } });
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const emps = await db.employee.findMany({ where: { dateOfJoining: { lte: monthEnd }, OR: [{ dateOfLeaving: null }, { dateOfLeaving: { gte: `${month}-01` } }] }, orderBy: { employeeCode: 'asc' } });
  if (!emps.length) throw badRequest('No employees on the rolls for this month');
  const dim = daysInMonth(month);
  type Slip = { employeeId: string; employeeCode: string; employeeName: string; daysInMonth: number } & ReturnType<typeof computePay>;
  const slips: Slip[] = [];
  for (const e of emps) {
    let lop = await lopDays(db, e.id, month, e.dateOfJoining);
    if (e.dateOfLeaving && e.dateOfLeaving < monthEnd) lop += days(e.dateOfLeaving, monthEnd) - 1;
    slips.push({ employeeId: e.id, employeeCode: e.employeeCode, employeeName: e.name, daysInMonth: dim, ...computePay(e, dim, Math.min(dim, lop)) });
  }
  const sum = (k: keyof ReturnType<typeof computePay>) => round2(slips.reduce((s, x) => s + (x[k] as number), 0));
  const runCode = existing?.runCode ?? (await nextCode(db, 'PR'));
  const run = await db.payrollRun.create({
    data: { runCode, month, totalGross: sum('gross'), totalDeductions: sum('totalDeductions'), totalNet: sum('netPay'), employerCost: round2(sum('gross') + sum('pfEmployer') + sum('esiEmployer')), createdByUserId: userId, payslips: { create: slips } },
    include: { payslips: true },
  });
  await logActivity(db, { entityType: 'PAYROLL', entityId: run.id, userId, action: 'PAYROLL_PROCESSED', notes: `Payroll ${runCode} for ${month}: ${slips.length} employees, net ${run.totalNet}` });
  return run;
}

/** Approve a draft run and post it to the books. */
export async function approvePayroll(db: Db, id: string, userId: string) {
  const run = await db.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
  if (!run) throw notFound('Payroll run');
  if (run.status !== 'DRAFT') throw badRequest(`Payroll is already ${run.status}`);
  if (run.createdByUserId === userId) throw forbidden('Payroll must be approved by someone other than the person who processed it');
  const s = (k: 'pfEmployee' | 'pfEmployer' | 'esiEmployee' | 'esiEmployer' | 'professionalTax' | 'tds') => round2(run.payslips.reduce((a, p) => a + p[k], 0));
  const statutory = round2(s('pfEmployee') + s('pfEmployer') + s('esiEmployee') + s('esiEmployer') + s('professionalTax') + s('tds'));
  const monthEnd = `${run.month}-${String(daysInMonth(run.month)).padStart(2, '0')}`;
  const je = await postJournal(db, {
    date: monthEnd > today() ? today() : monthEnd,
    voucherType: 'PAYROLL',
    referenceType: 'PAYROLL',
    referenceId: run.id,
    narration: `Salaries for ${run.month} (${run.runCode})`,
    userId,
    lines: [
      { account: 'SALARIES', debit: run.employerCost },
      { account: 'SALARY_PAYABLE', credit: run.totalNet },
      { account: 'STAT_PAYABLE', credit: statutory },
    ],
  });
  await logActivity(db, { entityType: 'PAYROLL', entityId: id, userId, action: 'PAYROLL_APPROVED', notes: `${run.runCode} approved and posted (${je.voucherCode})` });
  return db.payrollRun.update({ where: { id }, data: { status: 'APPROVED', approvedByUserId: userId, journalEntryId: je.id }, include: { payslips: true } });
}

export async function markPayrollPaid(db: Db, id: string, paidOn: string, userId: string) {
  const run = await db.payrollRun.findUnique({ where: { id } });
  if (!run) throw notFound('Payroll run');
  if (run.status !== 'APPROVED') throw badRequest('Approve the payroll before paying it');
  await postJournal(db, {
    date: paidOn,
    voucherType: 'PAYMENT',
    referenceType: 'PAYROLL',
    referenceId: run.id,
    narration: `Salary transfer for ${run.month} (${run.runCode})`,
    userId,
    lines: [
      { account: 'SALARY_PAYABLE', debit: run.totalNet },
      { account: 'BANK', credit: run.totalNet },
    ],
  });
  await logActivity(db, { entityType: 'PAYROLL', entityId: id, userId, action: 'PAYROLL_PAID', notes: `${run.runCode} salaries paid on ${paidOn}` });
  return db.payrollRun.update({ where: { id }, data: { status: 'PAID', paidOn }, include: { payslips: true } });
}
