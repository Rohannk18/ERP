import { z } from 'zod';

export const id = z.string().trim().min(1);
export const money = z.coerce.number().finite().min(0);
export const qty = z.coerce.number().int().min(0);
export const posQty = z.coerce.number().int().positive();
export const pct = z.coerce.number().min(0).max(100);
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD');
export const optStr = z.string().trim().optional();
export const paymentMode = z.enum(['NEFT', 'RTGS', 'CHEQUE', 'UPI', 'CARD', 'CASH']);

export const lineItem = z.object({
  productId: id,
  productName: z.string().optional(),
  sku: z.string().optional(),
  description: z.string().optional(),
  quantity: z.coerce.number().positive(),
  unitPrice: money,
  discountPercentage: pct.default(0),
  taxRate: pct.optional(),
});
