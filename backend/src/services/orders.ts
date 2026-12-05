import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { available, changeStock, getProductStock, recordMovement } from './inventory';
import { getSettings } from './settings';

export const orderInclude = { items: true } as const;

export async function loadOrder(db: Db, id: string) {
  const order = await db.salesOrder.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw notFound(`Sales Order ${id}`);
  return order;
}

/** Recompute item statuses, progress and order status from item quantities. */
export async function recalculateOrder(db: Db, orderId: string) {
  const order = await loadOrder(db, orderId);
  const totalOrdered = order.items.reduce((s, it) => s + it.orderedQty, 0);
  const totalAllocated = order.items.reduce((s, it) => s + it.allocatedQty, 0);
  const totalShortage = order.items.reduce((s, it) => s + it.shortageQty, 0);
  const allocationProgress = totalOrdered > 0 ? Math.round((totalAllocated / totalOrdered) * 100) : 0;

  let status = order.status;
  // Only move allocation statuses while the order is in its allocation phase.
  const allocationPhase = ['APPROVED', 'STOCK_CHECKING', 'PARTIALLY_ALLOCATED', 'PROCUREMENT_PENDING', 'FULLY_ALLOCATED', 'READY_FOR_DISPATCH'];
  if (allocationPhase.includes(order.status)) {
    if (totalOrdered > 0 && totalAllocated >= totalOrdered) status = 'FULLY_ALLOCATED';
    else if (totalShortage > 0) status = 'PROCUREMENT_PENDING';
    else if (totalAllocated > 0) status = 'PARTIALLY_ALLOCATED';
  }
  return db.salesOrder.update({
    where: { id: order.id },
    data: { allocationProgress, status },
    include: orderInclude,
  });
}

function itemStatusFor(allocated: number, ordered: number, fallback: string) {
  if (allocated >= ordered) return 'FULLY_ALLOCATED';
  if (allocated > 0) return 'PARTIALLY_ALLOCATED';
  return fallback;
}

/** Check stock for every unallocated line; raise a purchase indent for shortages. */
export async function runStockCheck(db: Db, orderId: string, userId: string) {
  const order = await loadOrder(db, orderId);
  const settings = await getSettings(db);
  await logActivity(db, { entityType: 'SALES_ORDER', entityId: order.id, userId, action: 'STOCK_CHECK_STARTED', notes: `Stock check started for ${order.orderCode}` });

  const shortageItems: { itemId: string; productId: string; productName: string; sku: string; orderedQty: number; shortageQty: number; availableQty: number }[] = [];
  for (const item of order.items) {
    const needed = item.orderedQty - item.allocatedQty;
    if (needed <= 0) {
      await db.salesOrderItem.update({ where: { id: item.id }, data: { shortageQty: 0, itemStatus: 'FULLY_ALLOCATED' } });
      continue;
    }
    const stock = await getProductStock(db, item.productId);
    if (stock.totalAvailable >= needed) {
      await db.salesOrderItem.update({ where: { id: item.id }, data: { shortageQty: 0 } });
    } else {
      const shortage = needed - stock.totalAvailable;
      await db.salesOrderItem.update({ where: { id: item.id }, data: { shortageQty: shortage, itemStatus: 'SHORTAGE' } });
      shortageItems.push({
        itemId: item.id,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        orderedQty: item.orderedQty,
        shortageQty: shortage,
        availableQty: stock.totalAvailable + item.allocatedQty,
      });
    }
  }

  const hasShortage = shortageItems.length > 0;
  let indent = null;
  if (hasShortage && settings.autoIndentOnShortage) {
    indent = await createShortageIndent(db, order, shortageItems, userId);
  }

  let updated = await recalculateOrder(db, order.id);
  if (hasShortage && settings.autoIndentOnShortage && updated.status !== 'PROCUREMENT_PENDING') {
    updated = await db.salesOrder.update({ where: { id: order.id }, data: { status: 'PROCUREMENT_PENDING' }, include: orderInclude });
  } else if (!hasShortage && ['APPROVED', 'STOCK_CHECKING'].includes(updated.status)) {
    // Stock is available but not yet allocated.
    updated = await db.salesOrder.update({ where: { id: order.id }, data: { status: 'STOCK_CHECKING' }, include: orderInclude });
  }

  await logActivity(db, {
    entityType: 'SALES_ORDER',
    entityId: order.id,
    userId,
    action: 'STOCK_CHECK_COMPLETED',
    newValues: { status: updated.status, progress: updated.allocationProgress },
    notes: `Stock check completed. Status: ${updated.status}`,
  });

  return {
    order: updated,
    canFulfill: !hasShortage,
    hasShortage,
    shortages: shortageItems,
    shortageItems: shortageItems.map(s => ({ item: updated.items.find(i => i.id === s.itemId), shortageQty: s.shortageQty, availableQty: s.availableQty })),
    indent,
  };
}

async function createShortageIndent(
  db: Db,
  order: Awaited<ReturnType<typeof loadOrder>>,
  shortages: { itemId: string; productId: string; productName: string; sku: string; orderedQty: number; shortageQty: number; availableQty: number }[],
  userId: string,
) {
  const existing = await db.purchaseIndent.findFirst({ where: { salesOrderId: order.id, status: { not: 'CANCELLED' } }, include: { items: true } });
  if (existing) return existing;

  const fallbackWh = await db.warehouse.findFirst({ where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } });
  const indentCode = await nextCode(db, 'IND');
  const items = [];
  for (const s of shortages) {
    const product = await db.product.findUnique({ where: { id: s.productId } });
    const whId = product?.defaultWarehouseId ?? fallbackWh?.id;
    if (!whId) throw badRequest('No active warehouse configured');
    const wh = await db.warehouse.findUnique({ where: { id: whId } });
    items.push({
      salesOrderId: order.id,
      salesOrderItemId: s.itemId,
      productId: s.productId,
      productName: s.productName,
      sku: s.sku,
      requiredQty: s.orderedQty,
      availableQty: s.availableQty,
      shortageQty: s.shortageQty,
      targetWarehouseId: whId,
      targetWarehouseName: wh?.name,
      requiredDate: order.expectedDeliveryDate,
      assignedVendorId: product?.defaultVendorId ?? undefined,
      status: 'PENDING',
    });
  }
  const indent = await db.purchaseIndent.create({
    data: { indentCode, salesOrderId: order.id, status: 'APPROVED', createdByUserId: userId, items: { create: items } },
    include: { items: true },
  });
  await logActivity(db, {
    entityType: 'PURCHASE_INDENT',
    entityId: indent.id,
    userId,
    action: 'INDENT_AUTO_CREATED',
    newValues: { indentCode, orderCode: order.orderCode },
    notes: `Purchase Indent ${indentCode} created for shortage on ${order.orderCode}`,
  });
  await notifyRole(db, 'PURCHASE_MGR', `New Purchase Requirement: ${indentCode}`, `Shortage detected on ${order.orderCode}. Purchase Indent ${indentCode} generated.`, '/procurement');
  return indent;
}

async function allocateFromWarehouse(
  db: Db,
  order: { id: string; orderCode: string },
  item: { id: string; productId: string; productName: string },
  warehouseId: string,
  qty: number,
  userId: string,
  how: 'Allocated' | 'Auto-allocated',
) {
  await changeStock(db, item.productId, warehouseId, { allocated: qty });
  const wh = await db.warehouse.findUnique({ where: { id: warehouseId } });
  await db.stockAllocation.create({
    data: {
      salesOrderId: order.id,
      salesOrderItemId: item.id,
      productId: item.productId,
      warehouseId,
      warehouseName: wh?.name,
      allocatedQty: qty,
      status: 'ALLOCATED',
    },
  });
  await recordMovement(db, {
    productId: item.productId,
    warehouseId,
    movementType: 'STOCK_ALLOCATED',
    quantity: -qty,
    referenceType: 'SO',
    referenceId: order.id,
    userId,
    notes: `${how} ${qty} units for ${order.orderCode} from ${wh?.name ?? warehouseId}`,
  });
}

export async function manualAllocate(
  db: Db,
  orderId: string,
  salesOrderItemId: string,
  allocations: { warehouseId: string; quantity: number }[],
  userId: string,
) {
  const order = await loadOrder(db, orderId);
  const item = order.items.find(i => i.id === salesOrderItemId);
  if (!item) throw notFound(`Sales Order Item ${salesOrderItemId}`);

  const requested = allocations.filter(a => a.quantity > 0);
  const total = requested.reduce((s, a) => s + a.quantity, 0);
  if (total > item.orderedQty - item.allocatedQty) {
    throw badRequest(`Cannot allocate ${total} units; only ${item.orderedQty - item.allocatedQty} still needed for ${item.productName}.`);
  }
  for (const a of requested) {
    const rec = await db.inventoryRecord.findUnique({ where: { productId_warehouseId: { productId: item.productId, warehouseId: a.warehouseId } } });
    if (!rec) throw badRequest(`No stock of ${item.productName} in warehouse ${a.warehouseId}`);
    if (a.quantity > available(rec)) throw badRequest(`Cannot allocate ${a.quantity} units from warehouse. Only ${available(rec)} units available.`);
  }
  for (const a of requested) await allocateFromWarehouse(db, order, item, a.warehouseId, a.quantity, userId, 'Allocated');

  const allocatedQty = item.allocatedQty + total;
  await db.salesOrderItem.update({
    where: { id: item.id },
    data: { allocatedQty, shortageQty: Math.max(0, item.orderedQty - allocatedQty), itemStatus: itemStatusFor(allocatedQty, item.orderedQty, 'PENDING') },
  });
  const updated = await recalculateOrder(db, order.id);
  await logActivity(db, {
    entityType: 'SALES_ORDER',
    entityId: order.id,
    userId,
    action: 'STOCK_MANUAL_ALLOCATION',
    newValues: { item: item.productName, allocated: total, totalAllocated: allocatedQty },
    notes: `Allocated ${total} units of ${item.productName} for ${order.orderCode}`,
  });
  return updated;
}

/** Allocate as much as possible for every line, following the configured strategy. */
export async function autoAllocate(db: Db, orderId: string, userId: string) {
  const order = await loadOrder(db, orderId);
  const settings = await getSettings(db);
  let totalNew = 0;

  for (const item of order.items) {
    const needed = item.orderedQty - item.allocatedQty;
    if (needed <= 0) continue;
    const product = await db.product.findUnique({ where: { id: item.productId } });
    const records = (await db.inventoryRecord.findMany({ where: { productId: item.productId }, orderBy: { warehouseId: 'asc' } }))
      .map(r => ({ r, avail: available(r) }))
      .filter(x => x.avail > 0);

    if (settings.allocationStrategy === 'NEAREST_WAREHOUSE' && product?.defaultWarehouseId) {
      // Prefer the product's home warehouse, then the biggest stock.
      records.sort((a, b) => (a.r.warehouseId === product.defaultWarehouseId ? -1 : b.r.warehouseId === product.defaultWarehouseId ? 1 : b.avail - a.avail));
    } else {
      // Fewest split shipments: take from the warehouse holding the most first.
      records.sort((a, b) => b.avail - a.avail);
    }

    let remaining = needed;
    let allocatedForItem = 0;
    for (const { r, avail } of records) {
      if (remaining <= 0) break;
      const qty = Math.min(avail, remaining);
      await allocateFromWarehouse(db, order, item, r.warehouseId, qty, userId, 'Auto-allocated');
      remaining -= qty;
      allocatedForItem += qty;
    }
    const allocatedQty = item.allocatedQty + allocatedForItem;
    totalNew += allocatedForItem;
    await db.salesOrderItem.update({
      where: { id: item.id },
      data: { allocatedQty, shortageQty: Math.max(0, item.orderedQty - allocatedQty), itemStatus: itemStatusFor(allocatedQty, item.orderedQty, 'SHORTAGE') },
    });
  }

  const updated = await recalculateOrder(db, order.id);
  await logActivity(db, {
    entityType: 'SALES_ORDER',
    entityId: order.id,
    userId,
    action: 'STOCK_AUTO_ALLOCATED',
    newValues: { totalNewlyAllocated: totalNew, status: updated.status },
    notes: `Auto-allocation executed. Allocated ${totalNew} units. Status: ${updated.status}`,
  });
  return updated;
}

/** Release all not-yet-dispatched allocations of an order back to free stock. */
export async function releaseAllocation(db: Db, orderId: string, userId: string) {
  const order = await loadOrder(db, orderId);
  const allocations = await db.stockAllocation.findMany({ where: { salesOrderId: order.id, status: 'ALLOCATED' } });
  for (const a of allocations) {
    await changeStock(db, a.productId, a.warehouseId, { allocated: -a.allocatedQty });
    await db.stockAllocation.update({ where: { id: a.id }, data: { status: 'RELEASED' } });
    await recordMovement(db, {
      productId: a.productId,
      warehouseId: a.warehouseId,
      movementType: 'ALLOCATION_RELEASED',
      quantity: a.allocatedQty,
      referenceType: 'SO',
      referenceId: order.id,
      userId,
      notes: `Released ${a.allocatedQty} allocated units for ${order.orderCode}`,
    });
  }
  for (const it of order.items) {
    // Dispatched quantities stay allocated to the line.
    const stillAllocated = it.dispatchedQty;
    await db.salesOrderItem.update({
      where: { id: it.id },
      data: { allocatedQty: stillAllocated, shortageQty: it.orderedQty - stillAllocated, itemStatus: stillAllocated > 0 ? 'PARTIALLY_ALLOCATED' : 'PENDING' },
    });
  }
  const totalOrdered = order.items.reduce((s, it) => s + it.orderedQty, 0);
  const totalKept = order.items.reduce((s, it) => s + it.dispatchedQty, 0);
  const final = await db.salesOrder.update({
    where: { id: order.id },
    data: { status: 'STOCK_CHECKING', allocationProgress: totalOrdered ? Math.round((totalKept / totalOrdered) * 100) : 0 },
    include: orderInclude,
  });
  await logActivity(db, { entityType: 'SALES_ORDER', entityId: order.id, userId, action: 'STOCK_ALLOCATION_RELEASED', notes: `Released all allocated stock for ${order.orderCode}` });
  return final;
}
