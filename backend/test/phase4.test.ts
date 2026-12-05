import { as, USERS } from './helpers';
import { computePay } from '../src/services/hr';
import { componentNeed } from '../src/services/production';
import { linearProjection, wma } from '../src/services/forecast';

const admin = as(USERS.admin);
const prod = as(USERS.production);
const svc = as(USERS.service);
const hr = as(USERS.hr);
const finance = as(USERS.finance);
const sales = as(USERS.sales);

const stockAt = async (productId: string, warehouseId: string) => {
  const s = (await admin.get(`/api/inventory/products/${productId}/stock`)).body;
  return s.byWarehouse.find((b: any) => b.warehouseId === warehouseId) ?? { physical: 0, available: 0 };
};

describe('production', () => {
  let fg: any, c1: any, c2: any, wh: any, wo: any;

  it('creates a BOM and versions it', async () => {
    const products = (await admin.get('/api/products')).body;
    wh = (await admin.get('/api/warehouses')).body[0];
    // finished good = a product with no stock pressure; components = two with stock in wh
    const withStock = [];
    for (const p of products) if ((await stockAt(p.id, wh.id)).available >= 10) withStock.push(p);
    [c1, c2] = withStock;
    fg = products.find((p: any) => p.id !== c1.id && p.id !== c2.id);
    expect((await prod.post('/api/production/boms', { productId: fg.id, items: [{ componentProductId: fg.id, quantity: 1 }] })).status).toBe(400);
    const v1 = await prod.post('/api/production/boms', { productId: fg.id, outputQty: 1, items: [{ componentProductId: c1.id, quantity: 2 }] });
    expect(v1.status).toBe(201);
    const v2 = await prod.post('/api/production/boms', { productId: fg.id, outputQty: 1, items: [{ componentProductId: c1.id, quantity: 2 }, { componentProductId: c2.id, quantity: 1, scrapPct: 10 }] });
    expect(v2.body.version).toBe(2);
    const boms = (await prod.get('/api/production/boms')).body.filter((b: any) => b.productId === fg.id);
    expect(boms.filter((b: any) => b.isActive)).toHaveLength(1);
    expect(componentNeed(1, 1, 10, 3)).toBe(4);
  });

  it('runs a work order: release, issue, output, auto-complete with material return', async () => {
    const before = { c1: await stockAt(c1.id, wh.id), c2: await stockAt(c2.id, wh.id), fg: await stockAt(fg.id, wh.id) };
    const r = await prod.post('/api/production/work-orders', { productId: fg.id, quantity: 3, warehouseId: wh.id });
    expect(r.status).toBe(201);
    wo = r.body;
    expect(wo.materials.find((m: any) => m.productId === c1.id).requiredQty).toBe(6);
    expect(wo.materials.find((m: any) => m.productId === c2.id).requiredQty).toBe(4);
    expect((await prod.post(`/api/production/work-orders/${wo.id}/issue`, {})).status).toBe(400);
    await prod.post(`/api/production/work-orders/${wo.id}/release`);
    const issued = await prod.post(`/api/production/work-orders/${wo.id}/issue`, {});
    expect(issued.body.status).toBe('IN_PROGRESS');
    expect((await stockAt(c1.id, wh.id)).physical).toBe(before.c1.physical - 6);
    expect((await prod.post(`/api/production/work-orders/${wo.id}/output`, { goodQty: 4 })).status).toBe(400);
    const part = await prod.post(`/api/production/work-orders/${wo.id}/output`, { goodQty: 2 });
    expect(part.body.status).toBe('IN_PROGRESS');
    const done = await prod.post(`/api/production/work-orders/${wo.id}/output`, { goodQty: 0, rejectedQty: 0, complete: true });
    expect(done.body.status).toBe('COMPLETED');
    // made 2 of 3: c1 used 4 (6 issued → 2 back); c2 needs ceil(2*1.1)=3 (4 issued → 1 back)
    expect((await stockAt(c1.id, wh.id)).physical).toBe(before.c1.physical - 4);
    expect((await stockAt(c2.id, wh.id)).physical).toBe(before.c2.physical - 3);
    expect((await stockAt(fg.id, wh.id)).physical).toBe(before.fg.physical + 2);
  });

  it('raises an indent when components are short, and blocks sales users', async () => {
    const r = await prod.post('/api/production/work-orders', { productId: fg.id, quantity: 100000, warehouseId: wh.id });
    expect(r.status).toBe(201);
    expect(r.body.indentCode).toMatch(/^IND-/);
    expect((await prod.post(`/api/production/work-orders/${r.body.id}/cancel`, { reason: 'test' })).body.status).toBe('CANCELLED');
    expect((await sales.post('/api/production/work-orders', { productId: fg.id, quantity: 1, warehouseId: wh.id })).status).toBe(403);
  });
});

describe('service', () => {
  let customer: any;
  it('bills a chargeable ticket on close, and covers tickets under AMC', async () => {
    customer = (await admin.get('/api/customers')).body[0];
    const t = await svc.post('/api/service/tickets', { customerId: customer.id, issueType: 'BREAKDOWN', description: 'Unit not powering on', priority: 'HIGH' });
    expect(t.status).toBe(201);
    expect(t.body.amcCode).toBeNull();
    expect((await svc.put(`/api/service/tickets/${t.body.id}`, { status: 'CLOSED' })).status).toBe(400);
    expect((await svc.put(`/api/service/tickets/${t.body.id}`, { status: 'IN_PROGRESS' })).status).toBe(200);
    expect((await svc.put(`/api/service/tickets/${t.body.id}`, { status: 'RESOLVED' })).status).toBe(400);
    await svc.put(`/api/service/tickets/${t.body.id}`, { status: 'RESOLVED', resolution: 'Replaced fuse', serviceCharge: 1000 });
    const closed = await svc.post(`/api/service/tickets/${t.body.id}/close`);
    expect(closed.body.invoice.grandTotal).toBe(1180);

    const start = new Date(); start.setMonth(start.getMonth() - 1);
    const end = new Date(start); end.setFullYear(end.getFullYear() + 1); end.setDate(end.getDate() - 1);
    const amc = await svc.post('/api/service/amc', { customerId: customer.id, coverage: 'All installed units', startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10), contractValue: 12000, billingFrequency: 'QUARTERLY' });
    expect(amc.status).toBe(201);
    const bill = await svc.post(`/api/service/amc/${amc.body.id}/bill`);
    expect(bill.status).toBe(201);
    expect(bill.body.invoice.subtotal).toBe(3000);
    expect(bill.body.amc.nextBillingDate).not.toBeNull();

    const t2 = await svc.post('/api/service/tickets', { customerId: customer.id, issueType: 'PREVENTIVE_MAINTENANCE', description: 'Quarterly visit', priority: 'LOW' });
    expect(t2.body.amcCode).toBe(amc.body.amcCode);
    await svc.put(`/api/service/tickets/${t2.body.id}`, { status: 'IN_PROGRESS' });
    await svc.put(`/api/service/tickets/${t2.body.id}`, { status: 'RESOLVED', resolution: 'Serviced', serviceCharge: 500 });
    expect((await svc.post(`/api/service/tickets/${t2.body.id}/close`)).body.invoice).toBeNull();
    const pl = (await finance.get('/api/accounting/profit-loss')).body;
    expect(pl.income.find((i: any) => i.code === '4200').amount).toBeGreaterThanOrEqual(4000);
  });
});

describe('HR and payroll', () => {
  it('computes statutory deductions', () => {
    const p = computePay({ basic: 20000, hra: 8000, allowances: 2000, pfApplicable: true, esiApplicable: true, professionalTax: 200, monthlyTds: 0 }, 30, 0);
    expect(p.gross).toBe(30000);
    expect(p.pfEmployee).toBe(1800); // capped at 15,000 wage
    expect(p.esiEmployee).toBe(0); // above 21,000
    expect(p.netPay).toBe(28000);
    const q = computePay({ basic: 12000, hra: 4000, allowances: 2000, pfApplicable: true, esiApplicable: true, professionalTax: 200, monthlyTds: 0 }, 30, 3);
    expect(q.gross).toBe(16200);
    expect(q.esiEmployee).toBe(Math.ceil(16200 * 0.0075));
  });

  it('handles leave, attendance and a payroll run posted to the books', async () => {
    expect((await sales.get('/api/hr/employees')).status).toBe(403);
    const month = new Date().toISOString().slice(0, 7);
    const prev = new Date(); prev.setDate(1); prev.setMonth(prev.getMonth() - 1);
    const pm = prev.toISOString().slice(0, 7);
    const e1 = await hr.post('/api/hr/employees', { name: 'Test One', dateOfJoining: '2025-01-01', basic: 20000, hra: 8000, allowances: 2000, pan: 'ABCDE1234F' });
    expect(e1.status).toBe(201);
    expect((await hr.post('/api/hr/employees', { name: 'Bad', dateOfJoining: '2025-01-01', basic: 10000, pan: 'X' })).status).toBe(400);
    const e2 = await hr.post('/api/hr/employees', { name: 'Test Two', dateOfJoining: '2025-01-01', basic: 12000, hra: 4000, allowances: 2000 });

    const lv = await hr.post('/api/hr/leaves', { employeeId: e1.body.id, leaveType: 'CL', fromDate: `${pm}-03`, toDate: `${pm}-04` });
    expect(lv.status).toBe(201);
    expect((await hr.post('/api/hr/leaves', { employeeId: e1.body.id, leaveType: 'SL', fromDate: `${pm}-04`, toDate: `${pm}-04` })).status).toBe(409);
    await admin.post(`/api/hr/leaves/${lv.body.id}/action`, { approve: true });
    const bal = (await hr.get(`/api/hr/employees/${e1.body.id}/leave-balance`)).body.find((b: any) => b.leaveType === 'CL');
    expect(bal.used).toBe(2);
    await hr.post('/api/hr/attendance', { date: `${pm}-10`, entries: [{ employeeId: e2.body.id, status: 'ABSENT' }] });

    expect((await hr.post('/api/hr/payroll', { month: '2999-01' })).status).toBe(400);
    const run = await hr.post('/api/hr/payroll', { month: pm });
    expect(run.status).toBe(201);
    const s1 = run.body.payslips.find((p: any) => p.employeeId === e1.body.id);
    const s2 = run.body.payslips.find((p: any) => p.employeeId === e2.body.id);
    expect(s1.lopDays).toBe(0);
    expect(s2.lopDays).toBe(1);
    expect((await hr.post(`/api/hr/payroll/${run.body.id}/approve`)).status).toBe(403);
    const ap = await finance.post(`/api/hr/payroll/${run.body.id}/approve`);
    expect(ap.body.status).toBe('APPROVED');
    expect((await hr.post('/api/hr/payroll', { month: pm })).status).toBe(409);
    expect((await finance.post(`/api/hr/payroll/${run.body.id}/paid`, {})).body.status).toBe('PAID');
    const tb = (await finance.get('/api/accounting/trial-balance')).body;
    expect(tb.totalDebit).toBeCloseTo(tb.totalCredit, 2);
    const pdf = await hr.get(`/api/hr/payslips/${s1.id}/pdf`);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(month >= pm).toBe(true);
  });
});

describe('forecasting', () => {
  it('projects demand and revenue', async () => {
    expect(wma([0, 0, 10])).toBeCloseTo(5, 5);
    expect(linearProjection([1, 2, 3], 2).map(Math.round)).toEqual([4, 5]);
    const d = await admin.get('/api/reports/demand-forecast');
    expect(d.status).toBe(200);
    expect(d.body.rows.length).toBeGreaterThan(0);
    const r = await admin.get('/api/reports/revenue-forecast');
    expect(r.body.forecast).toHaveLength(3);
  });
});

describe('module switches', () => {
  it('lets an admin switch modules off, which blocks their APIs, and back on', async () => {
    const list = (await admin.get('/api/settings/modules')).body;
    expect(list.every((m: any) => m.enabled)).toBe(true);
    const keep = list.map((m: any) => m.key).filter((k: string) => k !== 'hr' && k !== 'production');
    expect((await sales.put('/api/settings/modules', { enabled: keep })).status).toBe(403);
    const r = await admin.put('/api/settings/modules', { enabled: keep });
    expect(r.body.find((m: any) => m.key === 'hr').enabled).toBe(false);
    const blocked = await admin.get('/api/hr/employees');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');
    expect((await admin.get('/api/production/boms')).status).toBe(403);
    expect((await admin.get('/api/customers')).status).toBe(200);
    await admin.put('/api/settings/modules', { enabled: list.map((m: any) => m.key) });
    expect((await admin.get('/api/hr/employees')).status).toBe(200);
  });
});
