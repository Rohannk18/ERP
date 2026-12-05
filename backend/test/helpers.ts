import request from 'supertest';
import { createApp } from '../src/app';

export const app = createApp();
export const PASSWORD = 'Welcome@123';

const tokens = new Map<string, string>();
export async function login(email: string) {
  if (tokens.has(email)) return tokens.get(email)!;
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  tokens.set(email, res.body.token);
  return res.body.token as string;
}

export const USERS = {
  admin: 'alex.admin@erp.local',
  sales: 'rohan.sales@erp.local',
  salesMgr: 'priya.mgr@erp.local',
  inventory: 'vikram.inventory@erp.local',
  warehouse: 'sanjay.wh@erp.local',
  purchase: 'neha.purchase@erp.local',
  finance: 'ananya.finance@erp.local',
  approver: 'david.approver@erp.local',
  production: 'kiran.production@erp.local',
  service: 'meera.service@erp.local',
  hr: 'arjun.hr@erp.local',
};

export function as(email: string) {
  const call = async (method: 'get' | 'post' | 'put', url: string, body?: unknown) => {
    const token = await login(email);
    const r = request(app)[method](url).set('Authorization', `Bearer ${token}`);
    return body === undefined ? r : r.send(body as object);
  };
  return {
    get: (url: string) => call('get', url),
    post: (url: string, body: unknown = {}) => call('post', url, body),
    put: (url: string, body: unknown = {}) => call('put', url, body),
  };
}
