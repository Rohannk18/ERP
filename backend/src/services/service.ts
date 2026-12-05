import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { nextCode } from '../lib/codes';
import { logActivity, notifyRole, notifyUser } from '../lib/audit';
import { round2, today } from '../lib/util';
import { createServiceInvoice } from './finance';

/** Hours to resolve, by priority. */
export const SLA_HOURS: Record<string, number> = { CRITICAL: 4, HIGH: 24, MEDIUM: 48, LOW: 96 };
export const ISSUE_TYPES = ['INSTALLATION', 'BREAKDOWN', 'PREVENTIVE_MAINTENANCE', 'WARRANTY_CLAIM', 'DEMO', 'COMPLAINT', 'OTHER'];
const TICKET_FLOW: Record<string, string[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  IN_PROGRESS: ['ON_HOLD', 'RESOLVED'],
  ON_HOLD: ['IN_PROGRESS', 'RESOLVED', 'CANCELLED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
};

const amcCovers = (amc: { status: string; startDate: string; endDate: string }, on = today()) => amc.status === 'ACTIVE' && amc.startDate <= on && amc.endDate >= on;

export async function createTicket(
  db: Db,
  p: { customerId: string; productId?: string; serialNumber?: string; issueType: string; description: string; priority: string; channel?: string; assignedToUserId?: string; userId: string },
) {
  const customer = await db.customer.findUnique({ where: { id: p.customerId } });
  if (!customer) throw notFound('Customer');
  const product = p.productId ? await db.product.findUnique({ where: { id: p.productId } }) : null;
  const assignee = p.assignedToUserId ? await db.user.findUnique({ where: { id: p.assignedToUserId } }) : null;
  if (p.assignedToUserId && !assignee) throw notFound('Engineer');
  const amcs = await db.amcContract.findMany({ where: { customerId: customer.id, status: 'ACTIVE' } });
  const amc = amcs.find(a => amcCovers(a));
  const ticketCode = await nextCode(db, 'TKT');
  const t = await db.serviceTicket.create({
    data: {
      ticketCode,
      customerId: customer.id,
      customerName: customer.companyName,
      productId: product?.id,
      productName: product?.name,
      serialNumber: p.serialNumber ?? '',
      issueType: p.issueType,
      description: p.description,
      priority: p.priority,
      channel: p.channel ?? 'PHONE',
      status: assignee ? 'ASSIGNED' : 'OPEN',
      assignedToUserId: assignee?.id,
      assignedToName: assignee?.name,
      amcContractId: amc?.id,
      amcCode: amc?.amcCode,
      slaDueAt: new Date(Date.now() + (SLA_HOURS[p.priority] ?? 48) * 3_600_000),
      createdByUserId: p.userId,
    },
  });
  await logActivity(db, { entityType: 'SERVICE_TICKET', entityId: t.id, userId: p.userId, action: 'TICKET_CREATED', newValues: { ticketCode, priority: p.priority, amc: amc?.amcCode }, notes: `${ticketCode}: ${p.issueType} for ${customer.companyName}${amc ? ` (covered by ${amc.amcCode})` : ''}` });
  if (assignee) await notifyUser(db, assignee.id, `Ticket assigned: ${ticketCode}`, `${customer.companyName}: ${p.description.slice(0, 80)}`, '/service');
  else await notifyRole(db, 'SERVICE_MGR', `New service ticket ${ticketCode}`, `${p.priority} · ${customer.companyName}`, '/service');
  return t;
}

export async function updateTicket(
  db: Db,
  id: string,
  p: { status?: string; assignedToUserId?: string; resolution?: string; serviceCharge?: number; note?: string; userId: string },
) {
  const t = await db.serviceTicket.findUnique({ where: { id } });
  if (!t) throw notFound('Ticket');
  const data: Record<string, unknown> = {};
  if (p.assignedToUserId) {
    const u = await db.user.findUnique({ where: { id: p.assignedToUserId } });
    if (!u) throw notFound('Engineer');
    Object.assign(data, { assignedToUserId: u.id, assignedToName: u.name });
    if (t.status === 'OPEN' && !p.status) data.status = 'ASSIGNED';
    await notifyUser(db, u.id, `Ticket assigned: ${t.ticketCode}`, `${t.customerName}: ${t.description.slice(0, 80)}`, '/service');
  }
  if (p.status && p.status !== t.status) {
    if (!(TICKET_FLOW[t.status] ?? []).includes(p.status)) throw badRequest(`A ${t.status} ticket cannot move to ${p.status}`);
    if (p.status === 'RESOLVED' && !(p.resolution ?? t.resolution).trim()) throw badRequest('Describe the resolution before resolving');
    data.status = p.status;
    if (p.status === 'RESOLVED') data.resolvedAt = new Date();
    if (p.status === 'IN_PROGRESS') data.resolvedAt = null;
  }
  if (p.resolution !== undefined) data.resolution = p.resolution;
  if (p.serviceCharge !== undefined) {
    if (t.salesInvoiceId) throw badRequest('This ticket has already been invoiced');
    data.serviceCharge = round2(p.serviceCharge);
  }
  const updated = await db.serviceTicket.update({ where: { id }, data });
  await logActivity(db, { entityType: 'SERVICE_TICKET', entityId: id, userId: p.userId, action: 'TICKET_UPDATED', oldValues: { status: t.status }, newValues: data, notes: p.note ? `${t.ticketCode}: ${p.note}` : `${t.ticketCode} updated${p.status ? ` to ${p.status}` : ''}` });
  return updated;
}

/** Close a resolved ticket; bills the service charge unless an active AMC covers it. */
export async function closeTicket(db: Db, id: string, userId: string) {
  const t = await db.serviceTicket.findUnique({ where: { id } });
  if (!t) throw notFound('Ticket');
  if (t.status !== 'RESOLVED') throw badRequest('Only resolved tickets can be closed');
  let invoice = null;
  if (t.serviceCharge > 0 && !t.amcContractId && !t.salesInvoiceId) {
    invoice = await createServiceInvoice(db, { customerId: t.customerId, source: 'SERVICE_TICKET', sourceId: t.id, description: `Service charges: ${t.ticketCode} (${t.issueType.replace(/_/g, ' ').toLowerCase()})`, amount: t.serviceCharge, taxRate: 18, userId });
  }
  const updated = await db.serviceTicket.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date(), salesInvoiceId: invoice?.id ?? t.salesInvoiceId } });
  await logActivity(db, { entityType: 'SERVICE_TICKET', entityId: id, userId, action: 'TICKET_CLOSED', newValues: { invoice: invoice?.invoiceCode }, notes: `${t.ticketCode} closed${invoice ? `, invoiced ${invoice.invoiceCode}` : t.amcContractId ? ' (covered by AMC)' : ''}` });
  return { ticket: updated, invoice };
}

// ─────────────────────────────── AMC ───────────────────────────────

const PERIOD_MONTHS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, HALF_YEARLY: 6, YEARLY: 12, ONE_TIME: 0 };
const addMonths = (d: string, m: number) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCMonth(x.getUTCMonth() + m);
  return x.toISOString().slice(0, 10);
};
const monthsBetween = (a: string, b: string) => {
  const x = new Date(a + 'T00:00:00Z');
  const y = new Date(b + 'T00:00:00Z');
  return Math.max(1, Math.round((y.getUTCFullYear() - x.getUTCFullYear()) * 12 + (y.getUTCMonth() - x.getUTCMonth()) + (y.getUTCDate() - x.getUTCDate() + 1) / 30));
};

export function amcInstalment(amc: { contractValue: number; billingFrequency: string; startDate: string; endDate: string }) {
  const per = PERIOD_MONTHS[amc.billingFrequency] ?? 12;
  if (!per) return round2(amc.contractValue);
  const periods = Math.max(1, Math.ceil(monthsBetween(amc.startDate, amc.endDate) / per));
  return round2(amc.contractValue / periods);
}

export async function createAmc(
  db: Db,
  p: { customerId: string; coverage: string; assets?: string; startDate: string; endDate: string; contractValue: number; taxRate?: number; billingFrequency: string; visitsPerYear?: number; userId: string },
) {
  const customer = await db.customer.findUnique({ where: { id: p.customerId } });
  if (!customer) throw notFound('Customer');
  if (p.endDate <= p.startDate) throw badRequest('End date must be after start date');
  const amcCode = await nextCode(db, 'AMC');
  const amc = await db.amcContract.create({
    data: { amcCode, customerId: customer.id, customerName: customer.companyName, coverage: p.coverage, assets: p.assets ?? '', startDate: p.startDate, endDate: p.endDate, contractValue: round2(p.contractValue), taxRate: p.taxRate ?? 18, billingFrequency: p.billingFrequency, visitsPerYear: p.visitsPerYear ?? 4, nextBillingDate: p.startDate, createdByUserId: p.userId },
  });
  await logActivity(db, { entityType: 'AMC', entityId: amc.id, userId: p.userId, action: 'AMC_CREATED', newValues: { amcCode }, notes: `AMC ${amcCode} for ${customer.companyName}, ${p.startDate} to ${p.endDate}` });
  return amc;
}

/** Raise the next instalment invoice for an AMC. */
export async function billAmc(db: Db, id: string, userId: string) {
  const amc = await db.amcContract.findUnique({ where: { id } });
  if (!amc) throw notFound('AMC');
  if (amc.status !== 'ACTIVE') throw badRequest(`AMC is ${amc.status}`);
  if (!amc.nextBillingDate) throw badRequest('This AMC is fully billed');
  const remaining = round2(amc.contractValue - amc.billedAmount);
  if (remaining <= 0.01) throw badRequest('This AMC is fully billed');
  const amount = Math.min(amcInstalment(amc), remaining);
  const per = PERIOD_MONTHS[amc.billingFrequency] ?? 12;
  const periodEnd = per ? addMonths(amc.nextBillingDate, per) : amc.endDate;
  const invoice = await createServiceInvoice(db, {
    customerId: amc.customerId,
    source: 'AMC',
    sourceId: amc.id,
    description: `AMC ${amc.amcCode} (${amc.coverage}) for ${amc.nextBillingDate} to ${periodEnd > amc.endDate ? amc.endDate : periodEnd}`,
    amount,
    taxRate: amc.taxRate,
    userId,
  });
  const billedAmount = round2(amc.billedAmount + amount);
  const next = per && periodEnd <= amc.endDate && billedAmount < amc.contractValue - 0.01 ? periodEnd : null;
  const updated = await db.amcContract.update({ where: { id }, data: { billedAmount, nextBillingDate: next } });
  return { amc: updated, invoice };
}

/** Mark lapsed contracts as expired. Called on list. */
export async function expireAmcs(db: Db) {
  await db.amcContract.updateMany({ where: { status: 'ACTIVE', endDate: { lt: today() } }, data: { status: 'EXPIRED' } });
}
