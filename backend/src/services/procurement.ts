import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { round2, today } from '../lib/util';
import { evaluateDocument } from './approvals';

export async function consolidateIndentsToPO(
  db: Db,
  p: { indentItemIds: string[]; vendorId: string; receivingWarehouseId: string; expectedDeliveryDate: string; paymentTerms?: string; userId: string },
) {
  const vendor = await db.vendor.findUnique({ where: { id: p.vendorId } });
  if (!vendor) throw notFound(`Vendor ${p.vendorId}`);
  const warehouse = await db.warehouse.findUnique({ where: { id: p.receivingWarehouseId } });
  if (!warehouse) throw notFound(`Warehouse ${p.receivingWarehouseId}`);

  const indentItems = await db.purchaseIndentItem.findMany({ where: { id: { in: p.indentItemIds } } });
  if (indentItems.length === 0) throw badRequest('No valid purchase indent items selected for consolidation.');
  const already = indentItems.filter(i => i.status !== 'PENDING');
  if (already.length) throw badRequest(`${already.map(i => i.productName).join(', ')} already has a purchase order`);

  const poCode = await nextCode(db, 'PO');
  let subtotal = 0;
  let taxTotal = 0;
  const items = [];
  for (const ii of indentItems) {
    const product = await db.product.findUnique({ where: { id: ii.productId } });
    const unitRate = product?.costPrice ?? 0;
    const taxRate = product?.taxRate ?? 18;
    const orderedQty = ii.shortageQty > 0 ? ii.shortageQty : ii.requiredQty;
    const lineSub = round2(orderedQty * unitRate);
    const lineTax = round2((lineSub * taxRate) / 100);
    subtotal += lineSub;
    taxTotal += lineTax;
    items.push({
      purchaseIndentItemId: ii.id,
      salesOrderId: ii.salesOrderId,
      salesOrderItemId: ii.salesOrderItemId,
      productId: ii.productId,
      productName: ii.productName,
      sku: ii.sku,
      orderedQty,
      unitRate,
      taxRate,
      lineTotal: round2(lineSub + lineTax),
    });
  }
  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  const grandTotal = round2(subtotal + taxTotal);

  let po = await db.purchaseOrder.create({
    data: {
      poCode,
      vendorId: vendor.id,
      vendorName: vendor.companyName,
      receivingWarehouseId: warehouse.id,
      receivingWarehouseName: warehouse.name,
      createdByUserId: p.userId,
      orderDate: today(),
      expectedDeliveryDate: p.expectedDeliveryDate,
      subtotal,
      taxTotal,
      grandTotal,
      status: 'APPROVED',
      paymentTerms: p.paymentTerms ?? vendor.paymentTerms ?? 'NET_30',
      items: { create: items },
    },
    include: { items: true },
  });

  await db.purchaseIndentItem.updateMany({ where: { id: { in: indentItems.map(i => i.id) } }, data: { status: 'PO_ASSIGNED', assignedVendorId: vendor.id } });
  const indentIds = [...new Set(indentItems.map(i => i.purchaseIndentId))];
  for (const indentId of indentIds) {
    const pending = await db.purchaseIndentItem.count({ where: { purchaseIndentId: indentId, status: 'PENDING' } });
    if (pending === 0) await db.purchaseIndent.update({ where: { id: indentId }, data: { status: 'PO_CREATED' } });
  }

  // Large POs go through approval before they can be received against.
  const approval = await evaluateDocument(db, { documentType: 'PURCHASE_ORDER', documentId: po.id, documentCode: po.poCode, amount: grandTotal, userId: p.userId });
  if (approval.required) {
    po = await db.purchaseOrder.update({ where: { id: po.id }, data: { status: 'PENDING_APPROVAL' }, include: { items: true } });
  }

  await logActivity(db, {
    entityType: 'PURCHASE_ORDER',
    entityId: po.id,
    userId: p.userId,
    action: 'PO_CONSOLIDATED_CREATED',
    newValues: { poCode, vendor: vendor.companyName, itemsCount: items.length },
    notes: `Consolidated PO ${poCode} created with ${items.length} items for ${vendor.companyName}`,
  });
  await notifyRole(db, 'WAREHOUSE_MGR', `Purchase Order Created: ${poCode}`, `Expected delivery on ${p.expectedDeliveryDate} at ${warehouse.name}`, '/procurement');
  return po;
}
