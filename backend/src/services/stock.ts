import { Db } from '../lib/prisma';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { available, changeStock, getOrCreateRecord, recordMovement } from './inventory';

const include = { items: true } as const;

export async function createTransfer(
  db: Db,
  p: { fromWarehouseId: string; toWarehouseId: string; remarks?: string; items: { productId: string; quantity: number }[]; userId: string },
) {
  if (p.fromWarehouseId === p.toWarehouseId) throw badRequest('Source and destination warehouse must be different');
  const [from, to] = await Promise.all([db.warehouse.findUnique({ where: { id: p.fromWarehouseId } }), db.warehouse.findUnique({ where: { id: p.toWarehouseId } })]);
  if (!from) throw notFound('Source warehouse');
  if (!to) throw notFound('Destination warehouse');
  const items = [];
  for (const line of p.items) {
    const product = await db.product.findUnique({ where: { id: line.productId } });
    if (!product) throw badRequest(`Unknown product ${line.productId}`);
    const rec = await getOrCreateRecord(db, product.id, from.id);
    if (line.quantity > available(rec)) throw badRequest(`${product.name}: only ${available(rec)} free units in ${from.name}`);
    items.push({ productId: product.id, productName: product.name, sku: product.sku, quantity: line.quantity });
  }
  const transfer = await db.stockTransfer.create({
    data: {
      transferCode: await nextCode(db, 'TRF'),
      fromWarehouseId: from.id,
      fromWarehouseName: from.name,
      toWarehouseId: to.id,
      toWarehouseName: to.name,
      requestedByUserId: p.userId,
      remarks: p.remarks,
      status: 'PENDING_APPROVAL',
      items: { create: items },
    },
    include,
  });
  // Reserve the stock at source so it cannot be sold while the transfer is pending.
  for (const it of items) await changeStock(db, it.productId, from.id, { reserved: it.quantity });
  await logActivity(db, { entityType: 'STOCK_TRANSFER', entityId: transfer.id, userId: p.userId, action: 'TRANSFER_REQUESTED', notes: `Transfer ${transfer.transferCode} requested: ${from.name} → ${to.name}` });
  await notifyRole(db, 'INVENTORY_MGR', `Stock transfer to approve: ${transfer.transferCode}`, `${from.name} → ${to.name}, ${items.length} item(s)`, '/inventory');
  return transfer;
}

async function load(db: Db, id: string) {
  const t = await db.stockTransfer.findUnique({ where: { id }, include });
  if (!t) throw notFound('Stock transfer');
  return t;
}

export async function approveTransfer(db: Db, id: string, approve: boolean, user: { id: string; role: string }) {
  const t = await load(db, id);
  if (t.status !== 'PENDING_APPROVAL') throw badRequest(`Transfer is ${t.status}`);
  if (t.requestedByUserId === user.id && user.role !== 'SUPER_ADMIN') throw forbidden('You cannot approve your own transfer');
  if (!approve) {
    for (const it of t.items) await changeStock(db, it.productId, t.fromWarehouseId, { reserved: -it.quantity });
  }
  const updated = await db.stockTransfer.update({ where: { id }, data: { status: approve ? 'APPROVED' : 'REJECTED', approvedByUserId: user.id }, include });
  await logActivity(db, { entityType: 'STOCK_TRANSFER', entityId: id, userId: user.id, action: approve ? 'TRANSFER_APPROVED' : 'TRANSFER_REJECTED', notes: `${t.transferCode} ${approve ? 'approved' : 'rejected'}` });
  return updated;
}

export async function dispatchTransfer(db: Db, id: string, p: { transporterName?: string; vehicleNumber?: string; ewayBillNumber?: string; userId: string }) {
  const t = await load(db, id);
  if (t.status !== 'APPROVED') throw badRequest(`Only approved transfers can be dispatched (this one is ${t.status})`);
  for (const it of t.items) {
    await changeStock(db, it.productId, t.fromWarehouseId, { physical: -it.quantity, reserved: -it.quantity });
    await recordMovement(db, {
      productId: it.productId,
      warehouseId: t.fromWarehouseId,
      movementType: 'TRANSFER_OUT',
      quantity: -it.quantity,
      referenceType: 'TRF',
      referenceId: t.transferCode,
      userId: p.userId,
      notes: `Transfer to ${t.toWarehouseName}`,
    });
  }
  const updated = await db.stockTransfer.update({
    where: { id },
    data: { status: 'IN_TRANSIT', dispatchedAt: new Date(), transporterName: p.transporterName, vehicleNumber: p.vehicleNumber, ewayBillNumber: p.ewayBillNumber },
    include,
  });
  await logActivity(db, { entityType: 'STOCK_TRANSFER', entityId: id, userId: p.userId, action: 'TRANSFER_DISPATCHED', notes: `${t.transferCode} left ${t.fromWarehouseName}` });
  return updated;
}

export async function receiveTransfer(db: Db, id: string, p: { items?: { stockTransferItemId: string; receivedQty: number }[]; userId: string }) {
  const t = await load(db, id);
  if (t.status !== 'IN_TRANSIT') throw badRequest(`Only in-transit transfers can be received (this one is ${t.status})`);
  for (const it of t.items) {
    const given = p.items?.find(i => i.stockTransferItemId === it.id);
    const qty = given ? given.receivedQty : it.quantity;
    if (qty < 0 || qty > it.quantity) throw badRequest(`${it.productName}: received quantity must be between 0 and ${it.quantity}`);
    await db.stockTransferItem.update({ where: { id: it.id }, data: { receivedQty: qty } });
    if (qty > 0) {
      await changeStock(db, it.productId, t.toWarehouseId, { physical: qty });
      await recordMovement(db, {
        productId: it.productId,
        warehouseId: t.toWarehouseId,
        movementType: 'TRANSFER_IN',
        quantity: qty,
        referenceType: 'TRF',
        referenceId: t.transferCode,
        userId: p.userId,
        notes: `Transfer from ${t.fromWarehouseName}${qty < it.quantity ? ` (${it.quantity - qty} short)` : ''}`,
      });
    }
  }
  const updated = await db.stockTransfer.update({ where: { id }, data: { status: 'RECEIVED', receivedAt: new Date() }, include });
  await logActivity(db, { entityType: 'STOCK_TRANSFER', entityId: id, userId: p.userId, action: 'TRANSFER_RECEIVED', notes: `${t.transferCode} received at ${t.toWarehouseName}` });
  return updated;
}

export async function cancelTransfer(db: Db, id: string, userId: string) {
  const t = await load(db, id);
  if (!['PENDING_APPROVAL', 'APPROVED'].includes(t.status)) throw badRequest(`Cannot cancel a transfer that is ${t.status}`);
  for (const it of t.items) await changeStock(db, it.productId, t.fromWarehouseId, { reserved: -it.quantity });
  const updated = await db.stockTransfer.update({ where: { id }, data: { status: 'CANCELLED' }, include });
  await logActivity(db, { entityType: 'STOCK_TRANSFER', entityId: id, userId, action: 'TRANSFER_CANCELLED', notes: `${t.transferCode} cancelled` });
  return updated;
}

/** Post a physical count / write-off: sets each product to the counted quantity. */
export async function postAdjustment(
  db: Db,
  p: { warehouseId: string; reason: string; remarks?: string; items: { productId: string; countedQty: number }[]; userId: string },
) {
  const wh = await db.warehouse.findUnique({ where: { id: p.warehouseId } });
  if (!wh) throw notFound('Warehouse');
  const adjustmentCode = await nextCode(db, 'ADJ');
  const items = [];
  for (const line of p.items) {
    const product = await db.product.findUnique({ where: { id: line.productId } });
    if (!product) throw badRequest(`Unknown product ${line.productId}`);
    const rec = await getOrCreateRecord(db, product.id, wh.id);
    const committed = rec.reservedStock + rec.allocatedStock;
    if (line.countedQty < committed) {
      throw badRequest(`${product.name}: counted ${line.countedQty} but ${committed} units are allocated/reserved to orders. Release them first.`);
    }
    const difference = line.countedQty - rec.physicalStock;
    if (difference !== 0) {
      await changeStock(db, product.id, wh.id, { physical: difference });
      await recordMovement(db, {
        productId: product.id,
        warehouseId: wh.id,
        movementType: 'ADJUSTMENT',
        quantity: difference,
        referenceType: 'ADJ',
        referenceId: adjustmentCode,
        userId: p.userId,
        notes: `${p.reason.replace(/_/g, ' ').toLowerCase()}${p.remarks ? `: ${p.remarks}` : ''}`,
      });
    }
    items.push({ productId: product.id, productName: product.name, sku: product.sku, systemQty: rec.physicalStock, countedQty: line.countedQty, difference });
  }
  const adj = await db.stockAdjustment.create({
    data: { adjustmentCode, warehouseId: wh.id, warehouseName: wh.name, reason: p.reason, remarks: p.remarks, createdByUserId: p.userId, items: { create: items } },
    include,
  });
  await logActivity(db, { entityType: 'STOCK_ADJUSTMENT', entityId: adj.id, userId: p.userId, action: 'STOCK_ADJUSTED', notes: `${adjustmentCode} posted at ${wh.name} (${items.length} items)` });
  return adj;
}
