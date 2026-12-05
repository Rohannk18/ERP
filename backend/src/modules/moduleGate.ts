import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { logActivity } from '../lib/audit';

/** Optional modules an admin can switch off. Core (dashboard, masters, approvals, users, settings, reports) is always on. */
export const MODULES = [
  { key: 'sales', label: 'Sales & CRM', description: 'Leads, enquiries, quotations and sales orders', prefixes: ['/leads', '/enquiries', '/quotations', '/sales-orders'] },
  { key: 'inventory', label: 'Inventory', description: 'Stock by warehouse, allocation, transfers and stock counts', prefixes: ['/inventory'] },
  { key: 'procurement', label: 'Purchasing', description: 'Purchase indents, purchase orders, goods receipts and debit notes', prefixes: ['/procurement'] },
  { key: 'fulfilment', label: 'Dispatch & Delivery', description: 'Dispatch, delivery and order execution tracking', prefixes: ['/fulfilment'] },
  { key: 'production', label: 'Production', description: 'Bills of materials and work orders', prefixes: ['/production'] },
  { key: 'service', label: 'Service Desk & AMC', description: 'Service tickets and maintenance contracts', prefixes: ['/service'] },
  { key: 'finance', label: 'Invoicing & Receivables', description: 'Sales invoices, receipts, credit notes and customer ledgers', prefixes: ['/finance'] },
  { key: 'payables', label: 'Payables', description: 'Vendor bills with 3-way match and vendor payments', prefixes: ['/payables'] },
  { key: 'accounting', label: 'Accounting & GST', description: 'Books, P&L, balance sheet, GSTR-1 and GSTR-3B', prefixes: ['/accounting', '/gst'] },
  { key: 'hr', label: 'HR & Payroll', description: 'Employees, attendance, leave and payroll', prefixes: ['/hr'] },
  { key: 'forecast', label: 'Forecasting', description: 'Demand and revenue forecasts', prefixes: ['/reports/demand-forecast', '/reports/revenue-forecast'] },
] as const;
export type ModuleKey = (typeof MODULES)[number]['key'];
const KEYS = MODULES.map(m => m.key) as [ModuleKey, ...ModuleKey[]];

let cache: { at: number; disabled: string[] } | null = null;
export async function disabledModules(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 3000) return cache.disabled;
  const s = await prisma.systemSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  let disabled: string[] = [];
  try {
    const v = JSON.parse(s.disabledModules || '[]');
    if (Array.isArray(v)) disabled = v;
  } catch {
    /* treat unreadable value as all modules on */
  }
  cache = { at: Date.now(), disabled };
  return disabled;
}

/** Blocks API calls into modules the admin has switched off. */
export async function moduleGate(req: Request, res: Response, next: NextFunction) {
  try {
    const off = await disabledModules();
    if (off.length) {
      const m = MODULES.find(m => off.includes(m.key) && m.prefixes.some(p => req.path === p || req.path.startsWith(p + '/') || req.path.startsWith(p + '?')));
      if (m) return res.status(403).json({ error: `The ${m.label} module is switched off. An admin can turn it on in Settings → Modules.`, code: 'MODULE_DISABLED' });
    }
    next();
  } catch (e) {
    next(e);
  }
}

export const modulesRouter = Router();

modulesRouter.get('/settings/modules', ah(async (_req, res) => {
  const off = await disabledModules();
  res.json(MODULES.map(({ prefixes: _p, ...m }) => ({ ...m, enabled: !off.includes(m.key) })));
}));

modulesRouter.put('/settings/modules', requirePermission('settings:write'), ah(async (req, res) => {
  const b = parseBody(z.object({ enabled: z.array(z.enum(KEYS)) }), req);
  const disabled = KEYS.filter(k => !b.enabled.includes(k));
  await prisma.systemSettings.upsert({ where: { id: 1 }, create: { id: 1, disabledModules: JSON.stringify(disabled) }, update: { disabledModules: JSON.stringify(disabled) } });
  cache = null;
  await logActivity(prisma as any, { entityType: 'SETTINGS', entityId: '1', userId: actor(req), action: 'MODULES_UPDATED', newValues: { enabled: b.enabled, disabled }, notes: `Modules switched off: ${disabled.length ? disabled.join(', ') : 'none'}` });
  res.json(MODULES.map(({ prefixes: _p, ...m }) => ({ ...m, enabled: !disabled.includes(m.key) })));
}));
