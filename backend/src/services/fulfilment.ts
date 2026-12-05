import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { changeStock, recordMovement } from './inventory';
import { generateInvoiceForOrder } from './finance';
import { loadOrder, orderInclude, recalculateOrder } from './orders';
import { getSettings } from './settings';

const RECEIVABLE_PO_STATUSES = ['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'];

export async function processGoodsReceipt(
  db: Db,
  p: {
    purchaseOrderId: string;
    vendorChallanNumber: string;
    vendorChallanDate: string;
    transporterName?: string;
    vehicleNumber?: string;
    remarks?: string;
    items: { purchaseOrderItemId: string; receivedQty: number; acceptedQty: number; rejectedQty: number; rejectionReason?: string; batchLotNumber?: string; storageBin?: string }[];
    userId: string;
  },
) {
  const po = await db.purchaseOrder.findUnique({ where: { id: p.purchaseOrderId }, include: { items: true } });
  if (!po) throw notFound(`Purchase Order ${p.purchaseOrderId}`);
  if (!RECEIVABLE_PO_STATUSES.includes(po.status)) throw badRequest(`Cannot receive goods against a PO in status ${po.status}`);
  const warehouse = await db.warehouse.findUnique({ where: { id: po.receivingWarehouseId } });
  if (!warehouse) throw notFound(`Warehouse ${po.receivingWarehouseId}`);

  const grnCode = await nextCode(db, 'GRN');
  const grnItems = [];
  for (const input of p.items) {
    const poItem = po.items.find(i => i.id === input.purchaseOrderItemId);
    if (!poItem) throw badRequest(`PO line ${input.purchaseOrderItemId} is not on ${po.poCode}`);
    if (input.receivedQty <= 0) continue;
    if (input.acceptedQty + input.rejectedQty !== input.receivedQty) {
      throw badRequest(`${poItem.productName}: accepted + rejected must equal received`);
    }
    const openQty = poItem.orderedQty - poItem.acceptedQty;
    if (input.acceptedQty > openQty) throw badRequest(`${poItem.productName}: only ${openQty} units are still open on the PO`);

    await db.purchaseOrderItem.update({
      where: { id: poItem.id },
      data: {
        receivedQty: { increment: input.receivedQty },
        acceptedQty: { increment: input.acceptedQty },
        rejectedQty: { increment: input.rejectedQty },
      },
    });
    if (input.acceptedQty > 0) {
      await changeStock(db, poItem.productId, warehouse.id, { physical: input.acceptedQty });
      await recordMovement(db, {
        productId: poItem.productId,
        warehouseId: warehouse.id,
        movementType: 'GOODS_RECEIPT',
        quantity: input.acceptedQty,
        referenceType: 'GRN',
        referenceId: grnCode,
        userId: p.userId,
        notes: `Goods received against PO ${po.poCode} (Batch: ${input.batchLotNumber || 'N/A'})`,
      });
    }
    grnItems.push({
      purchaseOrderItemId: poItem.id,
      productId: poItem.productId,
      productName: poItem.productName,
      sku: poItem.sku,
      receivedQty: input.receivedQty,
      acceptedQty: input.acceptedQty,
      rejectedQty: input.rejectedQty,
      rejectionReason: input.rejectionReason,
      batchLotNumber: input.batchLotNumber,
      storageBin: input.storageBin,
    });
  }
  if (grnItems.length === 0) throw badRequest('Enter a received quantity for at least one line');

  const poAfter = await db.purchaseOrder.findUniqueOrThrow({ where: { id: po.id }, include: { items: true } });
  const ordered = poAfter.items.reduce((s, i) => s + i.orderedQty, 0);
  const accepted = poAfter.items.reduce((s, i) => s + i.acceptedQty, 0);
  await db.purchaseOrder.update({ where: { id: po.id }, data: { status: accepted >= ordered ? 'FULLY_RECEIVED' : 'PARTIALLY_RECEIVED' } });
  for (const gi of grnItems) {
    const poItem = poAfter.items.find(i => i.id === gi.purchaseOrderItemId)!;
    if (poItem.purchaseIndentItemId && poItem.acceptedQty >= poItem.orderedQty) {
      await db.purchaseIndentItem.updateMany({ where: { id: poItem.purchaseIndentItemId }, data: { status: 'RECEIVED' } });
    }
  }

  const grn = await db.goodsReceipt.create({
    data: {
      grnCode,
      purchaseOrderId: po.id,
      poCode: po.poCode,
      vendorId: po.vendorId,
      vendorName: po.vendorName,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      receivedByUserId: p.userId,
      vendorChallanNumber: p.vendorChallanNumber,
      vendorChallanDate: p.vendorChallanDate,
      transporterName: p.transporterName,
      vehicleNumber: p.vehicleNumber,
      remarks: p.remarks,
      items: { create: grnItems },
    },
    include: { items: true },
  });
  await logActivity(db, {
    entityType: 'GOODS_RECEIPT',
    entityId: grn.id,
    userId: p.userId,
    action: 'GOODS_RECEIPT_CONFIRMED',
    newValues: { grnCode, poCode: po.poCode, lines: grnItems.length },
    notes: `GRN ${grnCode} recorded for PO ${po.poCode}`,
  });

  // Allocate newly received stock to the sales orders that were waiting for it.
  const autoAllocationsTriggered: { orderCode: string; productName: string; allocatedQty: number }[] = [];
  if ((await getSettings(db)).autoAllocateOnGRN) {
    for (const gi of grnItems) {
      if (gi.acceptedQty <= 0) continue;
      const poItem = poAfter.items.find(i => i.id === gi.purchaseOrderItemId)!;
      if (!poItem.salesOrderId || !poItem.salesOrderItemId) continue;
      const order = await db.salesOrder.findUnique({ where: { id: poItem.salesOrderId }, include: orderInclude });
      const soItem = order?.items.find(i => i.id === poItem.salesOrderItemId);
      if (!order || !soItem || ['CANCELLED', 'COMPLETED'].includes(order.status)) continue;
      const qty = Math.min(soItem.orderedQty - soItem.allocatedQty, gi.acceptedQty);
      if (qty <= 0) continue;

      await changeStock(db, soItem.productId, warehouse.id, { allocated: qty });
      await db.stockAllocation.create({
        data: { salesOrderId: order.id, salesOrderItemId: soItem.id, productId: soItem.productId, warehouseId: warehouse.id, warehouseName: warehouse.name, allocatedQty: qty },
      });
      await recordMovement(db, {
        productId: soItem.productId,
        warehouseId: warehouse.id,
        movementType: 'STOCK_ALLOCATED',
        quantity: -qty,
        referenceType: 'SO',
        referenceId: order.id,
        userId: 'system',
        notes: `Auto-allocated ${qty} units from GRN ${grnCode} to ${order.orderCode}`,
      });
      const allocatedQty = soItem.allocatedQty + qty;
      await db.salesOrderItem.update({
        where: { id: soItem.id },
        data: { allocatedQty, shortageQty: Math.max(0, soItem.orderedQty - allocatedQty), itemStatus: allocatedQty >= soItem.orderedQty ? 'FULLY_ALLOCATED' : 'PARTIALLY_ALLOCATED' },
      });
      const updated = await recalculateOrder(db, order.id);
      autoAllocationsTriggered.push({ orderCode: order.orderCode, productName: soItem.productName, allocatedQty: qty });
      await logActivity(db, {
        entityType: 'SALES_ORDER',
        entityId: order.id,
        userId: 'system',
        action: 'POST_GRN_AUTO_ALLOCATED',
        newValues: { grnCode, allocatedQty: qty, status: updated.status },
        notes: `Auto-allocated ${qty} incoming units from GRN ${grnCode} to ${order.orderCode}. Order status: ${updated.status}`,
      });
      await notifyRole(db, 'WAREHOUSE_MGR', `Stock arrived for ${order.orderCode}`, `GRN ${grnCode} auto-allocated ${qty} units. Status: ${updated.status}`, `/sales/orders/${order.id}`);
    }
  }
  return { grn, autoAllocationsTriggered };
}

async function ensureExecution(db: Db, salesOrderId: string, type: string, initial: { siteDeliveryConfirmed?: boolean } = {}) {
  const existing = await db.orderExecution.findUnique({ where: { salesOrderId } });
  if (existing) return existing;
  return db.orderExecution.create({
    data: {
      executionCode: await nextCode(db, 'EX'),
      salesOrderId,
      executionType: type,
      status: 'IN_PROGRESS',
      siteDeliveryConfirmed: initial.siteDeliveryConfirmed ?? false,
    },
  });
}

export async function createDispatch(
  db: Db,
  p: {
    salesOrderId: string;
    warehouseId: string;
    shippingAddress?: string;
    transporterName: string;
    trackingNumber: string;
    vehicleNumber: string;
    driverPhone?: string;
    items: { salesOrderItemId: string; dispatchedQty: number }[];
    userId: string;
  },
) {
  const order = await loadOrder(db, p.salesOrderId);
  if (['DRAFT', 'PENDING_APPROVAL', 'CANCELLED', 'COMPLETED'].includes(order.status)) throw badRequest(`Cannot dispatch an order in status ${order.status}`);
  const warehouse = await db.warehouse.findUnique({ where: { id: p.warehouseId } });
  if (!warehouse) throw notFound(`Warehouse ${p.warehouseId}`);
  const settings = await getSettings(db);

  const lines = p.items.filter(i => i.dispatchedQty > 0);
  if (lines.length === 0) throw badRequest('Enter a dispatch quantity for at least one line');

  const dispatchCode = await nextCode(db, 'DSP');
  const dispatchItems = [];
  for (const line of lines) {
    const item = order.items.find(i => i.id === line.salesOrderItemId);
    if (!item) throw badRequest(`Line ${line.salesOrderItemId} is not on ${order.orderCode}`);

    // Only stock allocated to this line in this warehouse can leave.
    const allocs = await db.stockAllocation.findMany({
      where: { salesOrderItemId: item.id, warehouseId: warehouse.id, status: 'ALLOCATED' },
      orderBy: { allocatedAt: 'asc' },
    });
    const allocatedHere = allocs.reduce((s, a) => s + a.allocatedQty, 0);
    if (line.dispatchedQty > allocatedHere) {
      throw badRequest(`Cannot dispatch ${line.dispatchedQty} of ${item.productName} from ${warehouse.name}. Only ${allocatedHere} allocated there and pending dispatch.`);
    }
    let remaining = line.dispatchedQty;
    for (const a of allocs) {
      if (remaining <= 0) break;
      const take = Math.min(a.allocatedQty, remaining);
      if (take === a.allocatedQty) {
        await db.stockAllocation.update({ where: { id: a.id }, data: { status: 'DISPATCHED' } });
      } else {
        await db.stockAllocation.update({ where: { id: a.id }, data: { allocatedQty: a.allocatedQty - take } });
        await db.stockAllocation.create({
          data: { salesOrderId: a.salesOrderId, salesOrderItemId: a.salesOrderItemId, productId: a.productId, warehouseId: a.warehouseId, warehouseName: a.warehouseName, allocatedQty: take, status: 'DISPATCHED' },
        });
      }
      remaining -= take;
    }

    await changeStock(db, item.productId, warehouse.id, { physical: -line.dispatchedQty, allocated: -line.dispatchedQty });
    await recordMovement(db, {
      productId: item.productId,
      warehouseId: warehouse.id,
      movementType: 'DISPATCHED',
      quantity: -line.dispatchedQty,
      referenceType: 'DSP',
      referenceId: dispatchCode,
      userId: p.userId,
      notes: `Dispatched ${line.dispatchedQty} units for ${order.orderCode} via ${p.transporterName} (${p.trackingNumber})`,
    });
    const dispatchedQty = item.dispatchedQty + line.dispatchedQty;
    await db.salesOrderItem.update({ where: { id: item.id }, data: { dispatchedQty, ...(dispatchedQty >= item.orderedQty ? { itemStatus: 'DISPATCHED' } : {}) } });
    dispatchItems.push({ salesOrderItemId: item.id, productId: item.productId, productName: item.productName, sku: item.sku, dispatchedQty: line.dispatchedQty });
  }

  const after = await loadOrder(db, order.id);
  const totalOrdered = after.items.reduce((s, i) => s + i.orderedQty, 0);
  const totalDispatched = after.items.reduce((s, i) => s + i.dispatchedQty, 0);
  if (totalDispatched < totalOrdered && !settings.allowPartialDispatch) throw badRequest('Partial dispatch is disabled in settings');

  const dispatch = await db.dispatch.create({
    data: {
      dispatchCode,
      salesOrderId: order.id,
      orderCode: order.orderCode,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      customerId: order.customerId,
      customerName: order.customerName,
      dispatchedByUserId: p.userId,
      shippingAddress: p.shippingAddress || order.shippingAddress,
      transporterName: p.transporterName,
      trackingNumber: p.trackingNumber,
      vehicleNumber: p.vehicleNumber,
      driverPhone: p.driverPhone,
      status: 'DISPATCHED',
      items: { create: dispatchItems },
    },
    include: { items: true },
  });

  await ensureExecution(db, order.id, 'DELIVERY_INSTALLATION');
  await db.salesOrder.update({
    where: { id: order.id },
    data: {
      dispatchProgress: totalOrdered ? Math.round((totalDispatched / totalOrdered) * 100) : 0,
      status: totalDispatched >= totalOrdered ? 'DISPATCHED' : 'PARTIALLY_DISPATCHED',
    },
  });

  await logActivity(db, {
    entityType: 'DISPATCH',
    entityId: dispatch.id,
    userId: p.userId,
    action: 'DISPATCH_CONFIRMED',
    newValues: { dispatchCode, units: dispatchItems.reduce((s, i) => s + i.dispatchedQty, 0) },
    notes: `Dispatch Note ${dispatchCode} created for ${order.orderCode}.`,
  });

  if (settings.invoiceTrigger === 'ON_DISPATCH' && totalDispatched >= totalOrdered) {
    await generateInvoiceForOrder(db, order.id, p.userId);
  }
  return dispatch;
}

export async function deliverDispatch(db: Db, dispatchId: string, userId: string) {
  const dispatch = await db.dispatch.findUnique({ where: { id: dispatchId }, include: { items: true } });
  if (!dispatch) throw notFound('Dispatch');
  if (dispatch.status === 'DELIVERED') throw badRequest('Dispatch is already delivered');

  const updatedDispatch = await db.dispatch.update({ where: { id: dispatch.id }, data: { status: 'DELIVERED' }, include: { items: true } });
  let execution = await ensureExecution(db, dispatch.salesOrderId, 'ONSITE_COMMISSIONING', { siteDeliveryConfirmed: true });
  execution = await db.orderExecution.update({
    where: { id: execution.id },
    data: { siteDeliveryConfirmed: true, status: execution.status === 'NOT_STARTED' ? 'IN_PROGRESS' : execution.status },
  });

  let order = await loadOrder(db, dispatch.salesOrderId);
  if (order.status === 'DISPATCHED') {
    order = await db.salesOrder.update({ where: { id: order.id }, data: { status: 'IN_EXECUTION' }, include: orderInclude });
  }
  await logActivity(db, {
    entityType: 'DISPATCH',
    entityId: dispatch.id,
    userId,
    action: 'DISPATCH_DELIVERED',
    newValues: { status: 'DELIVERED' },
    notes: `Dispatch ${dispatch.dispatchCode} marked as DELIVERED to ${dispatch.customerName}`,
  });
  await notifyRole(db, 'SALES_MGR', `Consignment Delivered: ${dispatch.dispatchCode}`, `Goods delivered to ${dispatch.customerName} for Order ${dispatch.orderCode}.`, `/sales/orders/${dispatch.salesOrderId}`);

  if ((await getSettings(db)).invoiceTrigger === 'ON_DELIVERY') {
    const undelivered = await db.dispatch.count({ where: { salesOrderId: order.id, status: { not: 'DELIVERED' } } });
    if (undelivered === 0 && order.items.every(i => i.dispatchedQty >= i.orderedQty)) {
      await generateInvoiceForOrder(db, order.id, userId);
      order = await loadOrder(db, order.id);
    }
  }
  return { dispatch: updatedDispatch, execution, order };
}

export async function updateExecution(
  db: Db,
  p: {
    salesOrderId: string;
    siteDeliveryConfirmed?: boolean;
    installationCompleted?: boolean;
    testingVerified?: boolean;
    customerSignoffDocUrl?: string;
    executionNotes?: string;
    userId: string;
  },
) {
  const order = await loadOrder(db, p.salesOrderId);
  let execution = await ensureExecution(db, order.id, 'DELIVERY_INSTALLATION');
  execution = await db.orderExecution.update({
    where: { id: execution.id },
    data: {
      siteDeliveryConfirmed: p.siteDeliveryConfirmed,
      installationCompleted: p.installationCompleted,
      testingVerified: p.testingVerified,
      customerSignoffDocUrl: p.customerSignoffDocUrl,
      executionNotes: p.executionNotes,
    },
  });
  const complete = execution.siteDeliveryConfirmed && execution.installationCompleted && execution.testingVerified;
  const lateStatuses = ['INVOICED', 'COMPLETED'];
  if (complete && execution.status !== 'COMPLETED') {
    execution = await db.orderExecution.update({ where: { id: execution.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    if (!lateStatuses.includes(order.status)) await db.salesOrder.update({ where: { id: order.id }, data: { status: 'EXECUTED' } });
    await logActivity(db, {
      entityType: 'EXECUTION',
      entityId: execution.id,
      userId: p.userId,
      action: 'EXECUTION_COMPLETED',
      newValues: { executionCode: execution.executionCode, orderCode: order.orderCode },
      notes: `Order Execution ${execution.executionCode} completed for ${order.orderCode}`,
    });
    if ((await getSettings(db)).invoiceTrigger === 'ON_EXECUTION') await generateInvoiceForOrder(db, order.id, p.userId);
  } else if (!complete) {
    execution = await db.orderExecution.update({ where: { id: execution.id }, data: { status: 'IN_PROGRESS', completedAt: null } });
    if (!lateStatuses.includes(order.status)) await db.salesOrder.update({ where: { id: order.id }, data: { status: 'IN_EXECUTION' } });
  }
  return { execution, order: await loadOrder(db, order.id) };
}
