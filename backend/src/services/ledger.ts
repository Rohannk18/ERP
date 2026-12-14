import { Db } from '../lib/prisma';
import { badRequest } from '../lib/errors';
import { nextCode } from '../lib/codes';
import { round2, today } from '../lib/util';

/** System accounts the automatic postings use. Users can add their own accounts too. */
export const SYS = {
  BANK: { code: '1100', name: 'Bank & Cash', type: 'ASSET', group: 'Current Assets' },
  AR: { code: '1200', name: 'Accounts Receivable (Debtors)', type: 'ASSET', group: 'Current Assets' },
  INVENTORY: { code: '1300', name: 'Inventory', type: 'ASSET', group: 'Current Assets' },
  GST_INPUT: { code: '1400', name: 'GST Input Credit (ITC)', type: 'ASSET', group: 'Current Assets' },
  AP: { code: '2100', name: 'Accounts Payable (Creditors)', type: 'LIABILITY', group: 'Current Liabilities' },
  GST_OUTPUT: { code: '2200', name: 'GST Output Payable', type: 'LIABILITY', group: 'Duties & Taxes' },
  SALARY_PAYABLE: { code: '2300', name: 'Salaries Payable', type: 'LIABILITY', group: 'Current Liabilities' },
  STAT_PAYABLE: { code: '2310', name: 'PF / ESI / TDS Payable', type: 'LIABILITY', group: 'Duties & Taxes' },
  CAPITAL: { code: '3000', name: "Owner's Capital", type: 'EQUITY', group: 'Capital' },
  SALES: { code: '4000', name: 'Sales', type: 'INCOME', group: 'Revenue' },
  SALES_RETURNS: { code: '4100', name: 'Sales Returns & Allowances', type: 'INCOME', group: 'Revenue' },
  SERVICE_INCOME: { code: '4200', name: 'Service & AMC Income', type: 'INCOME', group: 'Revenue' },
  PURCHASES: { code: '5000', name: 'Purchases', type: 'EXPENSE', group: 'Direct Expenses' },
  PURCHASE_RETURNS: { code: '5100', name: 'Purchase Returns', type: 'EXPENSE', group: 'Direct Expenses' },
  SALARIES: { code: '6100', name: 'Salaries & Wages', type: 'EXPENSE', group: 'Indirect Expenses' },
  GENERAL_EXPENSE: { code: '6900', name: 'General Expenses', type: 'EXPENSE', group: 'Indirect Expenses' },
} as const;
export type SysKey = keyof typeof SYS;

const cache = new Map<string, string>();

export async function ensureSystemAccounts(db: Db) {
  for (const a of Object.values(SYS)) {
    await db.account.upsert({ where: { code: a.code }, create: { ...a, isSystem: true }, update: {} });
  }
}

async function accountId(db: Db, key: SysKey) {
  const code = SYS[key].code;
  if (cache.has(code)) {
    const still = await db.account.findUnique({ where: { code }, select: { id: true } });
    if (still) return still.id;
  }
  const acc = await db.account.upsert({ where: { code }, create: { ...SYS[key], isSystem: true }, update: {} });
  cache.set(code, acc.id);
  return acc.id;
}

export interface PostLine {
  account: SysKey | { id: string };
  debit?: number;
  credit?: number;
  partyType?: 'CUSTOMER' | 'VENDOR' | 'EMPLOYEE';
  partyId?: string;
  costCentreId?: string;
  description?: string;
}

/** Create a balanced journal voucher. Zero lines are dropped. */
export async function postJournal(
  db: Db,
  p: { date?: string; voucherType: string; referenceType?: string; referenceId?: string; narration: string; gstAdjustment?: string; userId: string; lines: PostLine[] },
) {
  const lines = [];
  for (const l of p.lines) {
    const debit = round2(l.debit ?? 0);
    const credit = round2(l.credit ?? 0);
    if (debit === 0 && credit === 0) continue;
    if (debit < 0 || credit < 0) throw badRequest('Journal amounts cannot be negative');
    lines.push({
      accountId: typeof l.account === 'string' ? await accountId(db, l.account) : l.account.id,
      debit,
      credit,
      partyType: l.partyType,
      partyId: l.partyId,
      costCentreId: l.costCentreId,
      description: l.description ?? '',
    });
  }
  const dr = round2(lines.reduce((s, l) => s + l.debit, 0));
  const cr = round2(lines.reduce((s, l) => s + l.credit, 0));
  if (lines.length < 2 || Math.abs(dr - cr) > 0.01) throw badRequest(`Journal is not balanced (debit ${dr}, credit ${cr})`);
  return db.journalEntry.create({
    data: {
      voucherCode: await nextCode(db, 'JV'),
      date: p.date ?? today(),
      voucherType: p.voucherType,
      referenceType: p.referenceType,
      referenceId: p.referenceId,
      narration: p.narration,
      gstAdjustment: p.gstAdjustment,
      createdByUserId: p.userId,
      lines: { create: lines },
    },
    include: { lines: true },
  });
}

/** Balance per account (debit - credit), optionally up to a date. */
export async function accountBalances(db: Db, opts: { from?: string; to?: string } = {}) {
  const accounts = await db.account.findMany({ orderBy: { code: 'asc' } });
  const lines = await db.journalLine.findMany({
    where: { journalEntry: { date: { gte: opts.from ?? '0000-01-01', lte: opts.to ?? '9999-12-31' } } },
    select: { accountId: true, debit: true, credit: true },
  });
  const sums = new Map<string, { debit: number; credit: number }>();
  for (const l of lines) {
    const s = sums.get(l.accountId) ?? { debit: 0, credit: 0 };
    s.debit += l.debit;
    s.credit += l.credit;
    sums.set(l.accountId, s);
  }
  return accounts.map(a => {
    const s = sums.get(a.id) ?? { debit: 0, credit: 0 };
    return { ...a, debit: round2(s.debit), credit: round2(s.credit), balance: round2(s.debit - s.credit) };
  });
}
