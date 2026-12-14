import { Db } from '../lib/prisma';

export async function getSettings(db: Db) {
  const s = await db.systemSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  const { id: _id, ...rest } = s;
  return rest;
}
