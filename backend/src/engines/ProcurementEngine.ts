import { db } from '../store/database';
import { PurchaseOrder, PurchaseOrderItem } from '../types';
import { eventBus } from './EventBus';

export class ProcurementEngine {
  /**
   * Consolidate multiple Purchase Indent Items into a single Purchase Order
   */
  async consolidateIndentsToPO(params: {
    indentItemIds: string[];
    vendorId: string;
    receivingWarehouseId: string;
    expectedDeliveryDate: string;
    paymentTerms?: string;
    userId: string;
  }) {
    const { indentItemIds, vendorId, receivingWarehouseId, expectedDeliveryDate, paymentTerms = 'NET_30', userId } = params;

    const vendor = db.vendors.find(v => v.id === vendorId);
    if (!vendor) throw new Error(`Vendor ${vendorId} not found`);

    const warehouse = db.warehouses.find(w => w.id === receivingWarehouseId);
    if (!warehouse) throw new Error(`Warehouse ${receivingWarehouseId} not found`);

    // Collect all indent items
    const selectedIndentItems = [];
    for (const id of indentItemIds) {
      for (const indent of db.purchaseIndents) {
        const item = indent.items.find(it => it.id === id);
        if (item) {
          selectedIndentItems.push(item);
          break;
        }
      }
    }

    if (selectedIndentItems.length === 0) {
      throw new Error('No valid purchase indent items selected for consolidation.');
    }

    const poCode = db.generateCode('PO');
    let subtotal = 0;
    let taxTotal = 0;

    const poItems: PurchaseOrderItem[] = selectedIndentItems.map(indentItem => {
      const product = db.products.find(p => p.id === indentItem.productId);
      const unitRate = product?.costPrice || 1000;
      const taxRate = product?.taxRate || 18;
      const orderedQty = indentItem.shortageQty > 0 ? indentItem.shortageQty : indentItem.requiredQty;
      const itemSubtotal = orderedQty * unitRate;
      const itemTax = (itemSubtotal * taxRate) / 100;
      const lineTotal = itemSubtotal + itemTax;

      subtotal += itemSubtotal;
      taxTotal += itemTax;

      // Update indent item status
      indentItem.status = 'PO_ASSIGNED';
      indentItem.assignedVendorId = vendor.id;

      return {
        id: `po-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        purchaseOrderId: '', // set below
        purchaseIndentItemId: indentItem.id,
        salesOrderId: indentItem.salesOrderId,
        salesOrderItemId: indentItem.salesOrderItemId,
        productId: indentItem.productId,
        productName: indentItem.productName,
        sku: indentItem.sku,
        orderedQty,
        receivedQty: 0,
        acceptedQty: 0,
        rejectedQty: 0,
        unitRate,
        taxRate,
        lineTotal,
      };
    });

    const grandTotal = subtotal + taxTotal;

    const po: PurchaseOrder = {
      id: `po-${Date.now()}`,
      poCode,
      vendorId: vendor.id,
      vendorName: vendor.companyName,
      receivingWarehouseId: warehouse.id,
      receivingWarehouseName: warehouse.name,
      createdByUserId: userId,
      orderDate: new Date().toISOString().split('T')[0],
      expectedDeliveryDate,
      subtotal,
      taxTotal,
      grandTotal,
      status: 'APPROVED', // Default approved for demonstration; triggers approval if threshold rule applies
      paymentTerms,
      items: poItems,
      createdAt: new Date().toISOString(),
    };

    po.items.forEach(it => (it.purchaseOrderId = po.id));
    db.purchaseOrders.unshift(po);

    // Update parent Indents status if all items are assigned
    for (const indent of db.purchaseIndents) {
      if (indent.items.some(it => indentItemIds.includes(it.id))) {
        const allAssigned = indent.items.every(it => it.status === 'PO_ASSIGNED' || it.status === 'RECEIVED');
        if (allAssigned) {
          indent.status = 'PO_CREATED';
        }
      }
    }

    await eventBus.emit('PURCHASE_ORDER_APPROVED', { poId: po.id, poCode: po.poCode });

    db.logActivity(
      'PURCHASE_ORDER',
      po.id,
      userId,
      'PO_CONSOLIDATED_CREATED',
      null,
      { poCode: po.poCode, vendor: vendor.companyName, itemsCount: po.items.length },
      `Consolidated PO ${po.poCode} created with ${po.items.length} items for ${vendor.companyName}`
    );

    db.sendNotification(
      'usr-5', // Warehouse Mgr
      `Purchase Order Created: ${po.poCode}`,
      `Expected delivery on ${po.expectedDeliveryDate} at ${warehouse.name}`,
      `/procurement/orders`
    );

    return po;
  }
}

export const procurementEngine = new ProcurementEngine();
