import { as, USERS } from './helpers';

const admin = as(USERS.admin);
const sales = as(USERS.sales);
const mgr = as(USERS.salesMgr);
const purchase = as(USERS.purchase);
const warehouse = as(USERS.warehouse);
const finance = as(USERS.finance);
const approver = as(USERS.approver);

async function stockOf(productId: string) {
  const res = await admin.get(`/api/inventory/products/${productId}/stock`);
  return res.body as { totalPhysical: number; totalAllocated: number; totalAvailable: number };
}

describe('order to cash, end to end', () => {
  let customerId: string;
  let productId: string;
  let unitPrice: number;
  let orderQty: number;
  let quoteId: string;
  let orderId: string;
  let startPhysical: number;

  it('creates a customer and picks a product', async () => {
    const c = await mgr.post('/api/customers', {
      name: 'Test Buyer',
      companyName: 'Flow Test Industries',
      email: 'buyer@flowtest.in',
      taxNumber: '27ABCDE1234F1Z5',
      creditLimit: 0,
      creditDays: 15,
      billingAddress: 'Pune',
    });
    expect(c.status).toBe(201);
    customerId = c.body.id;

    const products = await admin.get('/api/products');
    const cheap = products.body.filter((p: any) => p.standardPrice < 20000);
    productId = cheap[0].id;
    unitPrice = cheap[0].standardPrice;
    const s = await stockOf(productId);
    startPhysical = s.totalPhysical;
    orderQty = s.totalAvailable + 3; // force a 3-unit shortage
  });

  it('quotes with a high discount, which needs manager approval', async () => {
    const q = await sales.post('/api/quotations', {
      customerId,
      items: [{ productId, quantity: orderQty, unitPrice, discountPercentage: 12 }],
    });
    expect(q.status).toBe(201);
    quoteId = q.body.id;
    expect(q.body.quotationCode).toMatch(/^QT-\d{4}-\d{4}$/);
    const gross = orderQty * unitPrice;
    expect(q.body.discountTotal).toBeCloseTo(gross * 0.12, 1);

    const acceptEarly = await sales.post(`/api/quotations/${quoteId}/submit-approval`);
    expect(acceptEarly.body.approvalRequired).toBe(true);
    const blocked = await sales.post(`/api/quotations/${quoteId}/accept`, {});
    expect(blocked.status).toBe(400);

    // The sales exec cannot action it; the assigned role can.
    const reqId = acceptEarly.body.request.id;
    const wrongRole = await finance.post(`/api/approvals/requests/${reqId}/action`, { action: 'APPROVED' });
    expect(wrongRole.status).toBe(403);
    const assigned = acceptEarly.body.request.assignedRole === 'SALES_MGR' ? mgr : approver;
    const ok = await assigned.post(`/api/approvals/requests/${reqId}/action`, { action: 'APPROVED', comments: 'fine' });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('APPROVED');
  });

  it('accepts the quote into a sales order and raises an indent for the shortage', async () => {
    const r = await sales.post(`/api/quotations/${quoteId}/accept`, { advancePaymentAmount: 1000, paymentMode: 'UPI' });
    expect(r.status).toBe(200);
    orderId = r.body.order.id;
    expect(r.body.order.status).toBe('PROCUREMENT_PENDING');
    expect(r.body.order.paymentStatus).toBe('PARTIAL');

    const hub = await admin.get(`/api/sales-orders/${orderId}`);
    expect(hub.body.indents).toHaveLength(1);
    expect(hub.body.indents[0].items[0].shortageQty).toBe(3);
    expect(hub.body.lineage.quotation.id).toBe(quoteId);
  });

  it('allocates available stock across warehouses', async () => {
    const r = await as(USERS.inventory).post(`/api/sales-orders/${orderId}/auto-allocate`);
    expect(r.status).toBe(200);
    expect(r.body.items[0].allocatedQty).toBe(orderQty - 3);
    expect(r.body.status).toBe('PROCUREMENT_PENDING');
    const s = await stockOf(productId);
    expect(s.totalAvailable).toBe(0);
  });

  it('buys the shortage, receives it and auto-allocates it to the order', async () => {
    const hub = await admin.get(`/api/sales-orders/${orderId}`);
    const indentItem = hub.body.indents[0].items[0];
    const vendors = await admin.get('/api/vendors');
    const po = await purchase.post('/api/procurement/indents/consolidate', {
      indentItemIds: [indentItem.id],
      vendorId: vendors.body[0].id,
      receivingWarehouseId: indentItem.targetWarehouseId,
    });
    expect(po.status).toBe(201);
    expect(po.body.items[0].orderedQty).toBe(3);

    const dup = await purchase.post('/api/procurement/indents/consolidate', {
      indentItemIds: [indentItem.id],
      vendorId: vendors.body[0].id,
      receivingWarehouseId: indentItem.targetWarehouseId,
    });
    expect(dup.status).toBe(400);

    if (po.body.status === 'PENDING_APPROVAL') {
      const inbox = await approver.get('/api/approvals/inbox');
      const req = inbox.body.find((r: any) => r.documentId === po.body.id);
      await approver.post(`/api/approvals/requests/${req.id}/action`, { action: 'APPROVED' });
    }

    const over = await warehouse.post('/api/procurement/receipts', {
      purchaseOrderId: po.body.id,
      vendorChallanNumber: 'CH-1',
      items: [{ purchaseOrderItemId: po.body.items[0].id, receivedQty: 5, rejectedQty: 0 }],
    });
    expect(over.status).toBe(400);

    const grn = await warehouse.post('/api/procurement/receipts', {
      purchaseOrderId: po.body.id,
      vendorChallanNumber: 'CH-1',
      items: [{ purchaseOrderItemId: po.body.items[0].id, receivedQty: 4, acceptedQty: 3, rejectedQty: 1, rejectionReason: 'damaged' }],
    });
    expect(grn.status).toBe(201);
    expect(grn.body.autoAllocationsTriggered[0].allocatedQty).toBe(3);

    const order = await admin.get(`/api/sales-orders/${orderId}`);
    expect(order.body.order.status).toBe('FULLY_ALLOCATED');
    expect(order.body.order.allocationProgress).toBe(100);
  });

  it('dispatches from each warehouse, delivers and completes execution', async () => {
    const hub = await admin.get(`/api/sales-orders/${orderId}`);
    const item = hub.body.order.items[0];
    const byWh = new Map<string, number>();
    for (const a of hub.body.allocations.filter((a: any) => a.status === 'ALLOCATED')) {
      byWh.set(a.warehouseId, (byWh.get(a.warehouseId) ?? 0) + a.allocatedQty);
    }
    const [firstWh] = [...byWh.keys()];
    const tooMuch = await warehouse.post('/api/fulfilment/dispatches', {
      salesOrderId: orderId,
      warehouseId: firstWh,
      transporterName: 'Blue Dart',
      items: [{ salesOrderItemId: item.id, dispatchedQty: byWh.get(firstWh)! + 1 }],
    });
    expect(tooMuch.status).toBe(400);

    const dispatchIds: string[] = [];
    for (const [wh, q] of byWh) {
      const d = await warehouse.post('/api/fulfilment/dispatches', {
        salesOrderId: orderId,
        warehouseId: wh,
        transporterName: 'Blue Dart',
        trackingNumber: 'BD1',
        items: [{ salesOrderItemId: item.id, dispatchedQty: q }],
      });
      expect(d.status).toBe(201);
      dispatchIds.push(d.body.id);
    }
    const after = await admin.get(`/api/sales-orders/${orderId}`);
    expect(after.body.order.status).toBe('DISPATCHED');
    expect(after.body.order.dispatchProgress).toBe(100);

    for (const id of dispatchIds) {
      const del = await warehouse.post(`/api/fulfilment/dispatches/${id}/deliver`);
      expect(del.status).toBe(200);
    }
    const ex = await warehouse.post(`/api/fulfilment/executions/${orderId}/update`, { installationCompleted: true, testingVerified: true });
    expect(ex.status).toBe(200);
    expect(ex.body.execution.status).toBe('COMPLETED');

    // Stock: everything that came in (3) went out with the rest of the order.
    const s = await stockOf(productId);
    expect(s.totalPhysical).toBe(startPhysical + 3 - orderQty);
  });

  it('invoices automatically, applies the advance and closes the order on payment', async () => {
    const invoices = await finance.get('/api/finance/invoices');
    const inv = invoices.body.find((i: any) => i.salesOrderId === orderId);
    expect(inv).toBeTruthy();
    expect(inv.items[0].quantity).toBe(orderQty);
    expect(inv.paidAmount).toBe(1000);
    // Invoice total matches the discounted quotation.
    const q = (await admin.get('/api/quotations')).body.find((x: any) => x.id === quoteId);
    expect(inv.grandTotal).toBeCloseTo(q.grandTotal, 0);

    const overpay = await finance.post(`/api/finance/invoices/${inv.id}/payment`, { amountPaid: inv.balanceAmount + 100 });
    expect(overpay.status).toBe(400);
    const pay = await finance.post(`/api/finance/invoices/${inv.id}/payment`, { amountPaid: inv.balanceAmount, paymentMode: 'NEFT', transactionReference: 'UTR123' });
    expect(pay.status).toBe(201);
    expect(pay.body.invoice.status).toBe('PAID');
    expect(pay.body.order.status).toBe('COMPLETED');
    expect(pay.body.order.paymentStatus).toBe('PAID');

    const ledger = await finance.get(`/api/customers/${customerId}/ledger`);
    expect(ledger.body.currentBalance).toBeCloseTo(0, 2);
  });

  it('keeps an audit trail and real KPIs', async () => {
    const logs = await admin.get(`/api/activity-logs?entityId=${orderId}`);
    const actions = logs.body.map((l: any) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['SALES_ORDER_CREATED', 'STOCK_AUTO_ALLOCATED', 'POST_GRN_AUTO_ALLOCATED']));
    const kpis = await admin.get('/api/reports/dashboard-kpis');
    expect(kpis.body.totalInvoicedValue).toBeGreaterThan(0);
    const perf = await admin.get('/api/reports/performance');
    expect(perf.status).toBe(200);
  });
});

describe('credit control', () => {
  it('blocks an order that would exceed the customer credit limit', async () => {
    const c = await mgr.post('/api/customers', { name: 'Tight', companyName: 'Tight Credit Co', creditLimit: 1000, billingAddress: 'x' });
    const products = await admin.get('/api/products');
    const p = products.body[0];
    const q = await sales.post('/api/quotations', { customerId: c.body.id, items: [{ productId: p.id, quantity: 1, unitPrice: 50000 }] });
    await sales.post(`/api/quotations/${q.body.id}/submit-approval`);
    const r = await sales.post(`/api/quotations/${q.body.id}/accept`, {});
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/Credit limit exceeded/);
  });
});
