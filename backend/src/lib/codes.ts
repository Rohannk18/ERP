import { Db } from './prisma';

export type DocPrefix = 'LD' | 'ENQ' | 'QT' | 'SO' | 'IND' | 'PO' | 'GRN' | 'DSP' | 'EX' | 'INV' | 'PAY' | 'TRF' | 'ADJ' | 'CN' | 'DN' | 'JV' | 'VB' | 'VP' | 'WO' | 'TKT' | 'AMC' | 'PR' | 'BOM' | 'EMP' | 'LV';

/**
 * Next document number for a prefix, e.g. SO-2026-0401.
 * Must be called inside a transaction so numbers are never reused.
 */
export async function nextCode(db: Db, prefix: DocPrefix, date = new Date()): Promise<string> {
  const year = date.getFullYear();
  const row = await db.documentCounter.upsert({
    where: { prefix_year: { prefix, year } },
    create: { prefix, year, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${year}-${String(row.value).padStart(4, '0')}`;
}
