import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { approveTransfer, cancelTransfer, createTransfer, dispatchTransfer, postAdjustment, receiveTransfer } from '../services/stock';
import { createCreditNote, createDebitNote, CREDIT_NOTE_REASONS, DEBIT_NOTE_REASONS } from '../services/returns';
import { id, optStr, posQty, qty } from './schemas';

export const stockOpsRouter = Router();
const invRead = requirePermission('inventory:read');
const invWrite = requirePermission('inventory:write');

stockOpsRouter.get('/inventory/transfers', invRead, ah(async (_req, res) => {
  res.json(await prisma.stockTransfer.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));
stockOpsRouter.post('/inventory/transfers', invWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ fromWarehouseId: id, toWarehouseId: id, remarks: optStr, items: z.array(z.object({ productId: id, quantity: posQty })).min(1) }), req);
  res.status(201).json(await tx(db => createTransfer(db, { ...b, userId: actor(req) })));
}));
stockOpsRouter.post('/inventory/transfers/:id/approve', requirePermission('inventory:write'), ah(async (req, res) => {
  const b = parseBody(z.object({ approve: z.boolean().default(true) }), req);
  res.json(await tx(db => approveTransfer(db, req.params.id, b.approve, req.user!)));
}));
stockOpsRouter.post('/inventory/transfers/:id/dispatch', invWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ transporterName: optStr, vehicleNumber: optStr, ewayBillNumber: optStr }), req);
  res.json(await tx(db => dispatchTransfer(db, req.params.id, { ...b, userId: actor(req) })));
}));
stockOpsRouter.post('/inventory/transfers/:id/receive', invWrite, ah(async (req, res) => {
  const b = parseBody(z.object({ items: z.array(z.object({ stockTransferItemId: id, receivedQty: qty })).optional() }), req);
  res.json(await tx(db => receiveTransfer(db, req.params.id, { ...b, userId: actor(req) })));
}));
stockOpsRouter.post('/inventory/transfers/:id/cancel', invWrite, ah(async (req, res) => {
  res.json(await tx(db => cancelTransfer(db, req.params.id, actor(req))));
}));

stockOpsRouter.get('/inventory/adjustments', invRead, ah(async (_req, res) => {
  res.json(await prisma.stockAdjustment.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));
stockOpsRouter.post('/inventory/adjustments', invWrite, ah(async (req, res) => {
  const b = parseBody(
    z.object({
      warehouseId: id,
      reason: z.enum(['PHYSICAL_COUNT', 'DAMAGE', 'EXPIRY', 'THEFT_LOSS', 'FOUND', 'OPENING_BALANCE', 'OTHER']),
      remarks: optStr,
      items: z.array(z.object({ productId: id, countedQty: qty })).min(1),
    }),
    req,
  );
  res.status(201).json(await tx(db => postAdjustment(db, { ...b, userId: actor(req) })));
}));

stockOpsRouter.get('/finance/credit-notes', requirePermission('finance:read'), ah(async (_req, res) => {
  res.json(await prisma.creditNote.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));
stockOpsRouter.post('/finance/credit-notes', requirePermission('finance:write'), ah(async (req, res) => {
  const b = parseBody(
    z.object({
      salesInvoiceId: id,
      reason: z.enum(CREDIT_NOTE_REASONS),
      affectsStock: z.boolean().default(true),
      warehouseId: optStr,
      remarks: optStr,
      items: z.array(z.object({ salesInvoiceItemId: id, quantity: qty, damagedQty: qty.default(0) })).default([]),
      valueAdjustment: z.object({ taxableAmount: z.coerce.number().positive(), taxRate: z.coerce.number().min(0).max(28), description: optStr }).optional(),
    }),
    req,
  );
  res.status(201).json(await tx(db => createCreditNote(db, { ...b, userId: actor(req) })));
}));

stockOpsRouter.get('/procurement/debit-notes', requirePermission('procurement:read'), ah(async (_req, res) => {
  res.json(await prisma.debitNote.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));
stockOpsRouter.post('/procurement/debit-notes', requirePermission('procurement:write'), ah(async (req, res) => {
  const b = parseBody(
    z.object({ purchaseOrderId: id, reason: z.enum(DEBIT_NOTE_REASONS), remarks: optStr, items: z.array(z.object({ purchaseOrderItemId: id, quantity: qty })).min(1) }),
    req,
  );
  res.status(201).json(await tx(db => createDebitNote(db, { ...b, userId: actor(req) })));
}));
