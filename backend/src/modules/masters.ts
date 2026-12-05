import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { logActivity } from '../lib/audit';
import { notFound } from '../lib/errors';
import { id, money, optStr, pct } from './schemas';

export const mastersRouter = Router();
const read = requirePermission('masters:read');
const write = requirePermission('masters:write');

const customerSchema = z.object({
  name: z.string().trim().min(1),
  companyName: z.string().trim().min(1),
  email: z.string().trim().email().or(z.literal('')).default(''),
  phone: z.string().trim().default(''),
  taxNumber: z.string().trim().toUpperCase().regex(/^$|^[0-9A-Z]{15}$/, 'GSTIN must be 15 characters').default(''),
  creditLimit: money.default(0),
  creditDays: z.coerce.number().int().min(0).max(365).default(30),
  creditControl: z.enum(['HARD', 'SOFT', 'NONE']).default('HARD'),
  billingAddress: z.string().trim().default(''),
  shippingAddress: z.string().trim().default(''),
  tier: z.enum(['ENTERPRISE', 'GOLD', 'SILVER', 'STANDARD']).default('STANDARD'),
});

mastersRouter.get('/customers', read, ah(async (_req, res) => {
  res.json(await prisma.customer.findMany({ orderBy: { createdAt: 'desc' } }));
}));
mastersRouter.get('/customers/:id', read, ah(async (req, res) => {
  const c = await prisma.customer.findUnique({ where: { id: req.params.id } });
  if (!c) throw notFound('Customer');
  res.json(c);
}));
mastersRouter.post('/customers', write, ah(async (req, res) => {
  const data = parseBody(customerSchema, req);
  const c = await tx(async db => {
    const c = await db.customer.create({ data: { ...data, shippingAddress: data.shippingAddress || data.billingAddress } });
    await logActivity(db, { entityType: 'CUSTOMER', entityId: c.id, userId: actor(req), action: 'CUSTOMER_CREATED', newValues: c });
    return c;
  });
  res.status(201).json(c);
}));
mastersRouter.put('/customers/:id', write, ah(async (req, res) => {
  const data = parseBody(customerSchema.partial(), req);
  const c = await tx(async db => {
    const before = await db.customer.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Customer');
    const c = await db.customer.update({ where: { id: before.id }, data });
    await logActivity(db, { entityType: 'CUSTOMER', entityId: c.id, userId: actor(req), action: 'CUSTOMER_UPDATED', oldValues: before, newValues: data });
    return c;
  });
  res.json(c);
}));

const vendorSchema = z.object({
  name: z.string().trim().min(1),
  companyName: z.string().trim().min(1),
  email: z.string().trim().email().or(z.literal('')).default(''),
  phone: z.string().trim().default(''),
  taxNumber: z.string().trim().toUpperCase().default(''),
  paymentTerms: z.string().trim().default('NET_30'),
  leadTimeDays: z.coerce.number().int().min(0).default(7),
  performanceRating: z.coerce.number().min(0).max(5).default(3),
  address: z.string().trim().default(''),
  categories: z.array(z.string()).default([]),
});

mastersRouter.get('/vendors', read, ah(async (_req, res) => {
  res.json(await prisma.vendor.findMany({ orderBy: { createdAt: 'desc' } }));
}));
mastersRouter.post('/vendors', write, ah(async (req, res) => {
  const data = parseBody(vendorSchema, req);
  const v = await tx(async db => {
    const v = await db.vendor.create({ data });
    await logActivity(db, { entityType: 'VENDOR', entityId: v.id, userId: actor(req), action: 'VENDOR_CREATED', newValues: v });
    return v;
  });
  res.status(201).json(v);
}));
mastersRouter.put('/vendors/:id', write, ah(async (req, res) => {
  const data = parseBody(vendorSchema.partial(), req);
  res.json(await prisma.vendor.update({ where: { id: req.params.id }, data }));
}));

mastersRouter.get('/warehouses', read, ah(async (_req, res) => {
  res.json(await prisma.warehouse.findMany({ orderBy: { code: 'asc' } }));
}));
const warehouseSchema = z.object({
  code: z.string().trim().toUpperCase().min(2),
  name: z.string().trim().min(1),
  location: z.string().trim().default(''),
  address: z.string().trim().default(''),
  managerId: optStr,
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});
mastersRouter.post('/warehouses', requirePermission('inventory:write', 'masters:write'), ah(async (req, res) => {
  res.status(201).json(await prisma.warehouse.create({ data: parseBody(warehouseSchema, req) }));
}));
mastersRouter.put('/warehouses/:id', requirePermission('inventory:write', 'masters:write'), ah(async (req, res) => {
  res.json(await prisma.warehouse.update({ where: { id: req.params.id }, data: parseBody(warehouseSchema.partial(), req) }));
}));

mastersRouter.get('/products', read, ah(async (_req, res) => {
  res.json(await prisma.product.findMany({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }));
}));

const productSchema = z.object({
  name: z.string().trim().min(1),
  sku: z.string().trim().toUpperCase().optional(),
  category: z.string().trim().min(1).default('General'),
  uom: z.string().trim().default('NOS'),
  hsnCode: z.string().trim().regex(/^$|^\d{4,8}$/, 'HSN/SAC must be 4-8 digits').default(''),
  description: z.string().trim().optional(),
  standardPrice: money,
  costPrice: money.optional(),
  taxRate: pct.default(18),
  reorderLevel: z.coerce.number().int().min(0).default(10),
  minStock: z.coerce.number().int().min(0).default(0),
  maxStock: z.coerce.number().int().min(0).default(0),
  defaultVendorId: optStr,
  defaultWarehouseId: optStr,
  initialStock: z.coerce.number().int().min(0).default(0),
  initialWarehouseId: optStr,
});

mastersRouter.post('/products', requirePermission('masters:write', 'inventory:write'), ah(async (req, res) => {
  const { initialStock, initialWarehouseId, ...data } = parseBody(productSchema, req);
  const product = await tx(async db => {
    const warehouses = await db.warehouse.findMany({ where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } });
    const homeWh = data.defaultWarehouseId ?? initialWarehouseId ?? warehouses[0]?.id;
    const sku = data.sku || `PRD-${data.category.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-5)}`;
    const product = await db.product.create({
      data: {
        ...data,
        sku,
        description: data.description || data.name,
        costPrice: data.costPrice ?? Math.round(data.standardPrice * 0.8),
        defaultWarehouseId: homeWh,
      },
    });
    for (const wh of warehouses) {
      const opening = wh.id === (initialWarehouseId ?? homeWh) ? initialStock : 0;
      await db.inventoryRecord.create({ data: { productId: product.id, warehouseId: wh.id, physicalStock: opening } });
      if (opening > 0) {
        await db.stockMovement.create({
          data: { productId: product.id, warehouseId: wh.id, movementType: 'ADJUSTMENT', quantity: opening, referenceType: 'ADJ', referenceId: product.sku, userId: actor(req), notes: 'Opening stock' },
        });
      }
    }
    await logActivity(db, { entityType: 'PRODUCT', entityId: product.id, userId: actor(req), action: 'PRODUCT_CREATED', newValues: product, notes: `Product ${product.name} (${product.sku}) added with ${initialStock} opening units.` });
    return product;
  });
  res.status(201).json(product);
}));

mastersRouter.put('/products/:id', requirePermission('masters:write', 'inventory:write'), ah(async (req, res) => {
  const { initialStock: _a, initialWarehouseId: _b, ...data } = parseBody(productSchema.partial(), req);
  res.json(await prisma.product.update({ where: { id: req.params.id }, data }));
}));

export { id };
