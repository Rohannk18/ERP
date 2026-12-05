import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { addDays, today } from '../lib/util';
import { getProductStock } from '../services/inventory';
import { consolidateIndentsToPO } from '../services/procurement';
import { createDispatch, deliverDispatch, processGoodsReceipt, updateExecution } from '../services/fulfilment';
import { generateInvoiceForOrder, recordInvoicePayment } from '../services/finance';
import { paymentSchema } from './sales';
import { date, id, optStr, posQty, qty } from './schemas';
import { nextCode } from '../lib/codes';
import { notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';

export const operationsRouter = Router();

// ───────────────────────────── Inventory ─────────────────────────────

operationsRouter.get('/inventory/matrix', requirePermission('inventory:read'), ah(async (_req, res) => {
  const [products, records] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }),
    prisma.inventoryRecord.findMany(),
  ]);
  const byProduct = new Map<string, typeof records>();
  for (const r of records) byProduct.set(r.productId, [...(byProduct.get(r.productId) ?? []), r]);
  res.json(
    products.map(product => {
      const recs = byProduct.get(product.id) ?? [];
      const totalPhysical = recs.reduce((s, r) => s + r.physicalStock, 0);
      const totalReserved = recs.reduce((s, r) => s + r.reservedStock, 0);
      const totalAllocated = recs.reduce((s, r) => s + r.allocatedStock, 0);
      return {
        product,
        stockInfo: {
          productId: product.id,
          totalPhysical,
          totalReserved,
          totalAllocated,
          totalAvailable: Math.max(0, totalPhysical - totalReserved - totalAllocated),
          byWarehouse: recs.map(r => ({
            warehouseId: r.warehouseId,
            physical: r.physicalStock,
            reserved: r.reservedStock,
            allocated: r.allocatedStock,
            available: Math.max(0, r.physicalStock - r.reservedStock - r.allocatedStock),
          })),
        },
      };
    }),
  );
}));

operationsRouter.get('/inventory/products/:id/stock', requirePermission('inventory:read'), ah(async (req, res) => {
  res.json(await getProductStock(prisma as any, req.params.id));
}));

operationsRouter.get('/inventory/movements', requirePermission('inventory:read'), ah(async (_req, res) => {
  res.json(await prisma.stockMovement.findMany({ orderBy: { timestamp: 'desc' }, take: 1000 }));
}));

operationsRouter.get('/inventory/allocations', requirePermission('inventory:read'), ah(async (_req, res) => {
  res.json(await prisma.stockAllocation.findMany({ orderBy: { allocatedAt: 'desc' } }));
}));

// ───────────────────────────── Procurement ───────────────────────────

const procRead = requirePermission('procurement:read');
const procWrite = requirePermission('procurement:write');

operationsRouter.get('/procurement/indents', procRead, ah(async (_req, res) => {
  res.json(await prisma.purchaseIndent.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

// Manual purchase requisition (stock replenishment, consumables, production material)
operationsRouter.post('/procurement/indents', requirePermission('procurement:write', 'inventory:write'), ah(async (req, res) => {
  const body = parseBody(
    z.object({ requiredDate: date.optional(), items: z.array(z.object({ productId: id, quantity: posQty, warehouseId: id })).min(1) }),
    req,
  );
  const indent = await tx(async db => {
    const items = [];
    for (const it of body.items) {
      const [p, w] = await Promise.all([db.product.findUnique({ where: { id: it.productId } }), db.warehouse.findUnique({ where: { id: it.warehouseId } })]);
      if (!p) throw notFound('Product');
      if (!w) throw notFound('Warehouse');
      items.push({ productId: p.id, productName: p.name, sku: p.sku, requiredQty: it.quantity, shortageQty: it.quantity, targetWarehouseId: w.id, targetWarehouseName: w.name, requiredDate: body.requiredDate ?? addDays(7), assignedVendorId: p.defaultVendorId ?? undefined });
    }
    const indentCode = await nextCode(db, 'IND');
    const created = await db.purchaseIndent.create({ data: { indentCode, status: 'APPROVED', createdByUserId: actor(req), items: { create: items } }, include: { items: true } });
    await logActivity(db, { entityType: 'PURCHASE_INDENT', entityId: created.id, userId: actor(req), action: 'INDENT_CREATED', newValues: { indentCode }, notes: `Manual purchase indent ${indentCode} raised` });
    await notifyRole(db, 'PURCHASE_MGR', `New Purchase Requirement: ${indentCode}`, `${items.length} line(s) requested.`, '/procurement');
    return created;
  });
  res.status(201).json(indent);
}));

operationsRouter.post('/procurement/indents/consolidate', procWrite, ah(async (req, res) => {
  const body = parseBody(
    z.object({
      indentItemIds: z.array(id).min(1, 'Select at least one indent line'),
      vendorId: id,
      receivingWarehouseId: id,
      expectedDeliveryDate: date.optional(),
      paymentTerms: optStr,
    }),
    req,
  );
  const po = await tx(db => consolidateIndentsToPO(db, { ...body, expectedDeliveryDate: body.expectedDeliveryDate ?? addDays(7), userId: actor(req) }));
  res.status(201).json(po);
}));

operationsRouter.get('/procurement/orders', procRead, ah(async (_req, res) => {
  res.json(await prisma.purchaseOrder.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

operationsRouter.get('/procurement/receipts', procRead, ah(async (_req, res) => {
  res.json(await prisma.goodsReceipt.findMany({ include: { items: true }, orderBy: { receiptDate: 'desc' } }));
}));

const grnSchema = z.object({
  purchaseOrderId: id,
  vendorChallanNumber: z.string().trim().min(1, 'Vendor challan number is required'),
  vendorChallanDate: date.optional(),
  transporterName: optStr,
  vehicleNumber: optStr,
  remarks: optStr,
  items: z
    .array(
      z.object({
        purchaseOrderItemId: id,
        receivedQty: qty,
        acceptedQty: qty.optional(),
        rejectedQty: qty.default(0),
        rejectionReason: optStr,
        batchLotNumber: optStr,
        storageBin: optStr,
      }),
    )
    .min(1),
});

operationsRouter.post('/procurement/receipts', requirePermission('procurement:write', 'inventory:write'), ah(async (req, res) => {
  const body = parseBody(grnSchema, req);
  const result = await tx(db =>
    processGoodsReceipt(db, {
      ...body,
      vendorChallanDate: body.vendorChallanDate ?? today(),
      items: body.items.map(i => ({ ...i, acceptedQty: i.acceptedQty ?? i.receivedQty - i.rejectedQty })),
      userId: actor(req),
    }),
  );
  res.status(201).json(result);
}));

// ───────────────────────────── Fulfilment ────────────────────────────

const fulRead = requirePermission('fulfilment:read');
const fulWrite = requirePermission('fulfilment:write');

operationsRouter.get('/fulfilment/dispatches', fulRead, ah(async (_req, res) => {
  res.json(await prisma.dispatch.findMany({ include: { items: true }, orderBy: { dispatchDate: 'desc' } }));
}));

operationsRouter.post('/fulfilment/dispatches', fulWrite, ah(async (req, res) => {
  const body = parseBody(
    z.object({
      salesOrderId: id,
      warehouseId: id,
      shippingAddress: optStr,
      transporterName: z.string().trim().min(1, 'Transporter is required'),
      trackingNumber: z.string().trim().default(''),
      vehicleNumber: z.string().trim().default(''),
      driverPhone: optStr,
      items: z.array(z.object({ salesOrderItemId: id, dispatchedQty: qty })).min(1),
    }),
    req,
  );
  const dispatch = await tx(db => createDispatch(db, { ...body, userId: actor(req) }));
  res.status(201).json(dispatch);
}));

operationsRouter.post('/fulfilment/dispatches/:id/deliver', fulWrite, ah(async (req, res) => {
  res.json(await tx(db => deliverDispatch(db, req.params.id, actor(req))));
}));

operationsRouter.get('/fulfilment/executions', fulRead, ah(async (_req, res) => {
  res.json(await prisma.orderExecution.findMany({ orderBy: { createdAt: 'desc' } }));
}));

operationsRouter.post('/fulfilment/executions/:orderId/update', fulWrite, ah(async (req, res) => {
  const body = parseBody(
    z.object({
      siteDeliveryConfirmed: z.boolean().optional(),
      installationCompleted: z.boolean().optional(),
      testingVerified: z.boolean().optional(),
      customerSignoffDocUrl: optStr,
      executionNotes: optStr,
    }),
    req,
  );
  res.json(await tx(db => updateExecution(db, { ...body, salesOrderId: req.params.orderId, userId: actor(req) })));
}));

// ───────────────────────────── Finance ───────────────────────────────

const finRead = requirePermission('finance:read');
const finWrite = requirePermission('finance:write');

operationsRouter.get('/finance/invoices', finRead, ah(async (_req, res) => {
  res.json(await prisma.salesInvoice.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

operationsRouter.post('/finance/invoices/generate/:orderId', finWrite, ah(async (req, res) => {
  res.status(201).json(await tx(db => generateInvoiceForOrder(db, req.params.orderId, actor(req))));
}));

operationsRouter.post('/finance/invoices/:id/payment', finWrite, ah(async (req, res) => {
  const body = parseBody(paymentSchema, req);
  const result = await tx(db =>
    recordInvoicePayment(db, {
      ...body,
      paymentDate: body.paymentDate ?? today(),
      transactionReference: body.transactionReference || `TXN-${Date.now()}`,
      salesInvoiceId: req.params.id,
      userId: actor(req),
    }),
  );
  res.status(201).json(result);
}));

operationsRouter.get('/finance/payments', finRead, ah(async (_req, res) => {
  res.json(await prisma.payment.findMany({ orderBy: { createdAt: 'desc' } }));
}));
