import request from 'supertest';
import { app, as, login, USERS } from './helpers';

const admin = as(USERS.admin);
const inv = as(USERS.inventory);
const wh = as(USERS.warehouse);
const finance = as(USERS.finance);
const sales = as(USERS.sales);
const purchase = as(USERS.purchase);

const stock = async (productId: string) => (await admin.get(`/api/inventory/products/${productId}/stock`)).body;
const at = (s: any, w: string) => s.byWarehouse.find((b: any) => b.warehouseId === w) ?? { physical: 0, available: 0, reserved: 0 };

describe('stock transfers', () => {
  it('moves stock between warehouses with approval, reserving it meanwhile', async () => {
    const whs = (await admin.get('/api/warehouses')).body;
    const products = (await admin.get('/api/products')).body;
    let pick: any = null;
    for (const p of products) {
      const s = await stock(p.id);
      const src = s.byWarehouse.find((b: any) => b.available >= 2);
      if (src) { pick = { p, s, src }; break; }
    }
    const to = whs.find((w: any) => w.id !== pick.src.warehouseId);
    const t = await inv.post('/api/inventory/transfers', { fromWarehouseId: pick.src.warehouseId, toWarehouseId: to.id, items: [{ productId: pick.p.id, quantity: 2 }] });
    expect(t.status).toBe(201);
    expect(t.body.status).toBe('PENDING_APPROVAL');
    expect(at(await stock(pick.p.id), pick.src.warehouseId).available).toBe(pick.src.available - 2);

    const self = await inv.post(`/api/inventory/transfers/${t.body.id}/approve`, { approve: true });
    expect(self.status).toBe(403);
    expect((await wh.post(`/api/inventory/transfers/${t.body.id}/dispatch`)).status).toBe(400);
    expect((await admin.post(`/api/inventory/transfers/${t.body.id}/approve`, { approve: true })).body.status).toBe('APPROVED');
    expect((await wh.post(`/api/inventory/transfers/${t.body.id}/dispatch`, { ewayBillNumber: 'EWB123' })).body.status).toBe('IN_TRANSIT');
    const r = await wh.post(`/api/inventory/transfers/${t.body.id}/receive`);
    expect(r.body.status).toBe('RECEIVED');
    const after = await stock(pick.p.id);
    expect(at(after, pick.src.warehouseId).physical).toBe(pick.src.physical - 2);
    expect(at(after, to.id).physical).toBe(at(pick.s, to.id).physical + 2);
    expect(after.totalPhysical).toBe(pick.s.totalPhysical);
  });

  it('refuses to transfer more than is free', async () => {
    const whs = (await admin.get('/api/warehouses')).body;
    const p = (await admin.get('/api/products')).body[0];
    const r = await inv.post('/api/inventory/transfers', { fromWarehouseId: whs[0].id, toWarehouseId: whs[1].id, items: [{ productId: p.id, quantity: 99999 }] });
    expect(r.status).toBe(400);
  });
});

describe('stock adjustment', () => {
  it('sets stock to the counted quantity and logs the difference', async () => {
    const whs = (await admin.get('/api/warehouses')).body;
    const p = (await admin.get('/api/products')).body[3];
    const before = at(await stock(p.id), whs[0].id);
    const target = before.physical + 5;
    const r = await inv.post('/api/inventory/adjustments', { warehouseId: whs[0].id, reason: 'PHYSICAL_COUNT', items: [{ productId: p.id, countedQty: target }] });
    expect(r.status).toBe(201);
    expect(r.body.items[0].difference).toBe(5);
    expect(at(await stock(p.id), whs[0].id).physical).toBe(target);
  });
});

describe('returns, PDFs and exports', () => {
  let invoice: any;

  it('builds a small paid-for order to work with', async () => {
    const c = await as(USERS.salesMgr).post('/api/customers', { name: 'Ret', companyName: 'Returns Test Co', email: 'r@t.in', taxNumber: '29ABCDE1234F1Z5', billingAddress: 'Blr' });
    const products = (await admin.get('/api/products')).body;
    let p: any = null;
    for (const x of products) if ((await stock(x.id)).totalAvailable >= 2) { p = x; break; }
    const q = await sales.post('/api/quotations', { customerId: c.body.id, items: [{ productId: p.id, quantity: 2, unitPrice: 1000 }] });
    await sales.post(`/api/quotations/${q.body.id}/submit-approval`);
    const acc = await sales.post(`/api/quotations/${q.body.id}/accept`, {});
    const orderId = acc.body.order.id;
    await inv.post(`/api/sales-orders/${orderId}/auto-allocate`);
    const hub = (await admin.get(`/api/sales-orders/${orderId}`)).body;
    const byWh: Record<string, number> = {};
    for (const a of hub.allocations.filter((a: any) => a.status === 'ALLOCATED')) byWh[a.warehouseId] = (byWh[a.warehouseId] ?? 0) + a.allocatedQty;
    for (const [w, n] of Object.entries(byWh)) {
      const d = await wh.post('/api/fulfilment/dispatches', { salesOrderId: orderId, warehouseId: w, transporterName: 'X', items: [{ salesOrderItemId: hub.order.items[0].id, dispatchedQty: n }] });
      expect(d.status).toBe(201);
    }
    const gen = await finance.post(`/api/finance/invoices/generate/${orderId}`);
    expect(gen.status).toBe(201);
    invoice = gen.body;
    expect(invoice.grandTotal).toBe(2360);
  });

  it('issues a credit note for a return, restocks good units and reduces the balance', async () => {
    const whs = (await admin.get('/api/warehouses')).body;
    const pid = invoice.items[0].productId;
    const before = at(await stock(pid), whs[0].id).physical;
    const tooMany = await finance.post('/api/finance/credit-notes', { salesInvoiceId: invoice.id, reason: 'SALES_RETURN', warehouseId: whs[0].id, items: [{ salesInvoiceItemId: invoice.items[0].id, quantity: 3 }] });
    expect(tooMany.status).toBe(400);
    const cn = await finance.post('/api/finance/credit-notes', {
      salesInvoiceId: invoice.id, reason: 'SALES_RETURN', affectsStock: true, warehouseId: whs[0].id,
      items: [{ salesInvoiceItemId: invoice.items[0].id, quantity: 1, damagedQty: 0 }],
    });
    expect(cn.status).toBe(201);
    expect(cn.body.grandTotal).toBe(1180);
    expect(at(await stock(pid), whs[0].id).physical).toBe(before + 1);
    const invAfter = (await finance.get('/api/finance/invoices')).body.find((i: any) => i.id === invoice.id);
    expect(invAfter.balanceAmount).toBe(1180);

    const disc = await finance.post('/api/finance/credit-notes', { salesInvoiceId: invoice.id, reason: 'POST_SALE_DISCOUNT', affectsStock: false, valueAdjustment: { taxableAmount: 100, taxRate: 18 } });
    expect(disc.status).toBe(201);
    expect(disc.body.grandTotal).toBe(118);

    const ledger = (await finance.get(`/api/customers/${invoice.customerId}/ledger`)).body;
    expect(ledger.currentBalance).toBeCloseTo(2360 - 1180 - 118, 2);
  });

  it('renders PDFs', async () => {
    const token = await login(USERS.finance);
    const r = await request(app).get(`/api/finance/invoices/${invoice.id}/pdf`).set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.body.slice(0, 4).toString()).toBe('%PDF');
    const qs = (await admin.get('/api/quotations')).body;
    const q = await request(app).get(`/api/quotations/${qs[0].id}/pdf`).set('Authorization', `Bearer ${token}`);
    expect(q.status).toBe(200);
  });

  it('marks a quotation as sent when email is not configured, and says so', async () => {
    const qs = (await admin.get('/api/quotations')).body;
    const q = qs.find((x: any) => x.approvalStatus !== 'PENDING' && x.approvalStatus !== 'REJECTED');
    const r = await sales.post(`/api/quotations/${q.id}/send-email`);
    expect(r.status).toBe(200);
    expect(r.body.emailed).toBe(false);
  });

  it('exports Excel files, respecting permissions', async () => {
    const token = await login(USERS.finance);
    const ok = await request(app).get('/api/export/invoices.xlsx').set('Authorization', `Bearer ${token}`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(ok.status).toBe(200);
    expect((ok.body as Buffer).slice(0, 2).toString()).toBe('PK');
    const salesToken = await login(USERS.sales);
    const ageing = await request(app).get('/api/export/receivables-ageing.xlsx').set('Authorization', `Bearer ${salesToken}`);
    expect(ageing.status).toBe(200);
  });

  it('returns goods to a vendor with a debit note', async () => {
    const pos = (await purchase.get('/api/procurement/orders')).body;
    const po = pos.find((p: any) => p.items.some((i: any) => i.acceptedQty - (i.returnedQty ?? 0) > 0));
    const item = po.items.find((i: any) => i.acceptedQty - (i.returnedQty ?? 0) > 0);
    const before = at(await stock(item.productId), po.receivingWarehouseId).physical;
    const dn = await purchase.post('/api/procurement/debit-notes', { purchaseOrderId: po.id, reason: 'DAMAGED', items: [{ purchaseOrderItemId: item.id, quantity: 1 }] });
    if (before - at(await stock(item.productId), po.receivingWarehouseId).physical === 0) {
      // Stock at the warehouse was already committed elsewhere; the note must then be refused.
      expect(dn.status).toBe(400);
    } else {
      expect(dn.status).toBe(201);
      expect(at(await stock(item.productId), po.receivingWarehouseId).physical).toBe(before - 1);
    }
  });
});
