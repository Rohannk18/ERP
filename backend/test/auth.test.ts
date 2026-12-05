import request from 'supertest';
import { app, as, PASSWORD, USERS } from './helpers';

describe('authentication & permissions', () => {
  it('rejects API calls without a token', async () => {
    const res = await request(app).get('/api/sales-orders');
    expect(res.status).toBe(401);
  });

  it('rejects a wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: USERS.admin, password: 'nope' });
    expect(res.status).toBe(401);
  });

  it('logs in and returns the user with permissions', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: USERS.sales, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('SALES_EXEC');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.permissions).toContain('sales:write');
  });

  it('rejects a forged token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('blocks a sales executive from finance and settings writes', async () => {
    const pay = await as(USERS.sales).post('/api/finance/invoices/x/payment', { amountPaid: 10 });
    expect(pay.status).toBe(403);
    const settings = await as(USERS.sales).put('/api/settings', { allowPartialDispatch: false });
    expect(settings.status).toBe(403);
  });

  it('validates input', async () => {
    const res = await as(USERS.sales).post('/api/leads', { companyName: '' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('only shows a user their own notifications', async () => {
    const res = await as(USERS.finance).get('/api/notifications');
    expect(res.status).toBe(200);
    const me = await as(USERS.finance).get('/api/auth/me');
    for (const n of res.body) expect(n.userId).toBe(me.body.user.id);
  });
});

describe('user management', () => {
  it('lets an admin create, deactivate and reset users, but not lock themselves out', async () => {
    const { as, USERS, app } = await import('./helpers');
    const request = (await import('supertest')).default;
    const admin = as(USERS.admin);
    const c = await admin.post('/api/users', { name: 'New Person', email: 'new.person@erp.local', role: 'SALES_EXEC', password: 'Password@1' });
    expect(c.status).toBe(201);
    expect((await admin.post('/api/users', { name: 'Dup', email: 'new.person@erp.local', role: 'SALES_EXEC', password: 'Password@1' })).status).toBe(409);
    expect((await as(USERS.sales).post('/api/users', { name: 'X', email: 'x@erp.local', role: 'SALES_EXEC', password: 'Password@1' })).status).toBe(403);
    const me = (await admin.get('/api/auth/me')).body.user ?? (await admin.get('/api/auth/me')).body;
    expect((await admin.put(`/api/users/${me.id}`, { isActive: false })).status).toBe(400);
    await admin.put(`/api/users/${c.body.id}`, { isActive: false });
    const all = (await admin.get('/api/users?all=1')).body;
    expect(all.find((u: any) => u.id === c.body.id).isActive).toBe(false);
    expect((await request(app).post('/api/auth/login').send({ email: 'new.person@erp.local', password: 'Password@1' })).status).toBe(401);
  });
});

describe('self sign-up', () => {
  it('creates a pending account that an admin must approve before it can sign in', async () => {
    const { as, USERS, app } = await import('./helpers');
    const request = (await import('supertest')).default;
    const email = 'signup.person@example.com';
    const reg = await request(app).post('/api/auth/register').send({ name: 'Signup Person', email, password: 'Password@1', company: 'Acme' });
    expect(reg.status).toBe(201);
    expect(reg.body.pending).toBe(true);
    expect(reg.body.token).toBeUndefined();
    expect((await request(app).post('/api/auth/register').send({ name: 'Again', email, password: 'Password@1' })).status).toBe(409);
    expect((await request(app).post('/api/auth/register').send({ name: 'Short', email: 'short@example.com', password: 'abc' })).status).toBe(400);

    const blocked = await request(app).post('/api/auth/login').send({ email, password: 'Password@1' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PENDING_APPROVAL');
    // A wrong password must not reveal that the account is pending.
    expect((await request(app).post('/api/auth/login').send({ email, password: 'wrong-pass' })).status).toBe(401);

    const admin = as(USERS.admin);
    const pending = (await admin.get('/api/users?all=1')).body.find((u: any) => u.email === email);
    expect(pending.pendingApproval).toBe(true);
    expect(pending.isActive).toBe(false);
    expect(pending.role).toBe('SALES_EXEC');
    await admin.put(`/api/users/${pending.id}`, { isActive: true, role: 'FINANCE' });
    const ok = await request(app).post('/api/auth/login').send({ email, password: 'Password@1' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.role).toBe('FINANCE');
    expect(ok.body.user.pendingApproval).toBe(false);
  });
});
