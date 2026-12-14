import { as, USERS } from './helpers';

const admin = as(USERS.admin);
const finance = as(USERS.finance);
const sales = as(USERS.sales);

let received: { po: any; it: any } | null = null;
const findPoLine = async () => {
  if (received) return received;
  const [products, whs, vendors] = await Promise.all([admin.get('/api/products'), admin.get('/api/warehouses'), admin.get('/api/vendors')]);
  const ind = await admin.post('/api/procurement/indents', { items: [{ productId: products.body[0].id, quantity: 5, warehouseId: whs.body[0].id }] });
  expect(ind.status).toBe(201);
  let po = (await admin.post('/api/procurement/indents/consolidate', { indentItemIds: [ind.body.items[0].id], vendorId: vendors.body[0].id, receivingWarehouseId: whs.body[0].id })).body;
  if (po.status === 'PENDING_APPROVAL') {
    const inbox = (await admin.get('/api/approvals/inbox')).body;
    const r = inbox.find((x: any) => x.documentId === po.id);
    await as(USERS.approver).post(`/api/approvals/requests/${r.id}/action`, { action: 'APPROVED' });
  }
  const grn = await admin.post('/api/procurement/receipts', { purchaseOrderId: po.id, vendorChallanNumber: 'CH-P3', items: [{ purchaseOrderItemId: po.items[0].id, receivedQty: 5 }] });
  expect(grn.status).toBe(201);
  po = (await admin.get('/api/procurement/orders')).body.find((x: any) => x.id === po.id);
  received = { po, it: po.items[0] };
  return received;
};

describe('chart of accounts and journals', () => {
  it('has system accounts and a balanced trial balance', async () => {
    const accts = (await finance.get('/api/accounting/accounts')).body;
    expect(accts.find((a: any) => a.code === '1200')).toBeTruthy();
    const tb = (await finance.get('/api/accounting/trial-balance')).body;
    expect(tb.totalDebit).toBeCloseTo(tb.totalCredit, 2);
  });

  it('rejects an unbalanced manual voucher and posts a balanced one with a cost centre', async () => {
    const accts = (await finance.get('/api/accounting/accounts')).body;
    const bank = accts.find((a: any) => a.code === '1100');
    const exp = accts.find((a: any) => a.code === '6900');
    const cc = (await finance.get('/api/accounting/cost-centres')).body[0];
    const bad = await finance.post('/api/accounting/journals', { narration: 'x', lines: [{ accountId: exp.id, debit: 100 }, { accountId: bank.id, credit: 90 }] });
    expect(bad.status).toBe(400);
    const ok = await finance.post('/api/accounting/journals', { narration: 'Office rent', lines: [{ accountId: exp.id, debit: 5000, costCentreId: cc.id }, { accountId: bank.id, credit: 5000 }] });
    expect(ok.status).toBe(201);
    const pl = (await finance.get('/api/accounting/profit-loss')).body;
    expect(pl.expenses.find((e: any) => e.code === '6900').amount).toBeGreaterThanOrEqual(5000);
    const bs = (await finance.get('/api/accounting/balance-sheet')).body;
    expect(bs.totalAssets).toBeCloseTo(bs.totalLiabilitiesAndEquity, 2);
  });

  it('blocks sales users from accounting', async () => {
    expect((await sales.get('/api/accounting/trial-balance')).status).toBe(403);
  });
});

describe('vendor bills with 3-way match', () => {
  it('matches a bill to a received PO line, blocks duplicates and pays it', async () => {
    const found = await findPoLine();
    expect(found).toBeTruthy();
    const { po, it } = found!;
    const bill = await finance.post('/api/payables/bills', {
      vendorId: po.vendorId, vendorInvoiceNumber: 'VINV-T1', vendorInvoiceDate: '2026-12-01', purchaseOrderId: po.id,
      items: [{ purchaseOrderItemId: it.id, quantity: 1, unitRate: it.unitRate }],
    });
    expect(bill.status).toBe(201);
    expect(bill.body.matchStatus).toBe('MATCHED');
    expect((await finance.post('/api/payables/bills', { vendorId: po.vendorId, vendorInvoiceNumber: 'VINV-T1', vendorInvoiceDate: '2026-12-01', items: [{ quantity: 1, unitRate: 10 }] })).status).toBe(409);

    const over = await finance.post(`/api/payables/bills/${bill.body.id}/payment`, { amount: bill.body.grandTotal + 1 });
    expect(over.status).toBe(400);
    const pay = await finance.post(`/api/payables/bills/${bill.body.id}/payment`, { amount: bill.body.grandTotal, transactionReference: 'UTR1' });
    expect(pay.status).toBe(201);
    const ledger = (await finance.get(`/api/vendors/${po.vendorId}/ledger`)).body;
    expect(JSON.stringify(ledger)).toContain('VINV-T1');
  });

  it('puts a bill with a price variance on hold until released', async () => {
    const found = await findPoLine();
    const { po, it } = found!;
    const bill = await finance.post('/api/payables/bills', {
      vendorId: po.vendorId, vendorInvoiceNumber: 'VINV-T2', vendorInvoiceDate: '2026-12-02', purchaseOrderId: po.id,
      items: [{ purchaseOrderItemId: it.id, quantity: 1, unitRate: it.unitRate * 1.2 }],
    });
    expect(bill.body.status).toBe('ON_HOLD');
    expect(bill.body.matchStatus).toBe('VARIANCE');
    expect((await finance.post(`/api/payables/bills/${bill.body.id}/payment`, { amount: 1 })).status).toBe(400);
    const rel = await admin.post(`/api/payables/bills/${bill.body.id}/release`, { approve: true, note: 'Price increase agreed' });
    expect(rel.status).toBe(200);
    expect((await finance.post(`/api/payables/bills/${bill.body.id}/payment`, { amount: 1 })).status).toBe(201);
    const ageing = (await finance.get('/api/reports/payables-ageing')).body;
    expect(Array.isArray(ageing)).toBe(true);
  });
});

describe('GST returns', () => {
  it('produces GSTR-1 and GSTR-3B summaries', async () => {
    const g1 = await finance.get('/api/gst/gstr1?from=2020-01-01&to=2030-12-31');
    expect(g1.status).toBe(200);
    const invoices = (await finance.get('/api/finance/invoices')).body;
    expect(g1.body.b2b.length + g1.body.b2c.invoices).toBe(invoices.length);
    const g3 = await finance.get('/api/gst/gstr3b?from=2020-01-01&to=2030-12-31');
    expect(g3.status).toBe(200);
    expect(g3.body['4_eligibleITC'].taxable).toBeGreaterThan(0);
    expect((await finance.get('/api/gst/gstr1')).status).toBe(400);
  });
});
