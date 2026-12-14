import { PrismaClient, Prisma } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.PRISMA_LOG === '1' ? ['query', 'warn', 'error'] : ['warn', 'error'],
});

/** A Prisma client usable both inside and outside an interactive transaction. */
export type Db = Prisma.TransactionClient;

/** Run `fn` inside a single database transaction. */
export function tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { timeout: 20_000, maxWait: 10_000 });
}
