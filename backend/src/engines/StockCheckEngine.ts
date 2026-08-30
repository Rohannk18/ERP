import { db } from '../store/database';
import { SalesOrder, SalesOrderItem, PurchaseIndent, PurchaseIndentItem } from '../types';
import { eventBus } from './EventBus';

export class StockCheckEngine {
  /**
   * Calculate global available stock for a product across all warehouses
   */
  getGlobalProductStock(productId: string) {
    const records = db.inventory.filter(inv => inv.productId === productId);
    let totalPhysical = 0;
    let totalReserved = 0;
    let totalAllocated = 0;

    records.forEach(rec => {
      totalPhysical += rec.physicalStock;
      totalReserved += rec.reservedStock;
      totalAllocated += rec.allocatedStock;
    });

    const totalAvailable = Math.max(0, totalPhysical - totalReserved - totalAllocated);

    return {
      productId,
      totalPhysical,
      totalReserved,
      totalAllocated,
      totalAvailable,
      byWarehouse: records.map(rec => ({
        warehouseId: rec.warehouseId,
        physical: rec.physicalStock,
        reserved: rec.reservedStock,
        allocated: rec.allocatedStock,
        available: Math.max(0, rec.physicalStock - rec.reservedStock - rec.allocatedStock),
      })),
    };
  }

  /**
   * Run comprehensive stock check on an approved Sales Order
   */
  async runStockCheck(salesOrderId: string, userId: string = 'system') {
    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    await eventBus.emit('STOCK_CHECK_STARTED', { orderId: order.id, orderCode: order.orderCode });
    db.logActivity('SALES_ORDER', order.id, userId, 'STOCK_CHECK_STARTED', null, null, `Stock check started for ${order.orderCode}`);

    let totalOrdered = 0;
    let totalAllocated = 0;
    let hasShortage = false;
    const shortageItems: { item: SalesOrderItem; shortageQty: number; availableQty: number }[] = [];

    for (const item of order.items) {
      totalOrdered += item.orderedQty;
      const stock = this.getGlobalProductStock(item.productId);

      // Remaining qty needed beyond what is already allocated to this line item
      const alreadyAllocated = item.allocatedQty || 0;
      const neededQty = item.orderedQty - alreadyAllocated;

      if (neededQty <= 0) {
        item.shortageQty = 0;
        item.itemStatus = 'FULLY_ALLOCATED';
        totalAllocated += item.orderedQty;
        continue;
      }

      // Check available stock
      const availableToAllocate = stock.totalAvailable;

      if (availableToAllocate >= neededQty) {
        // Can allocate fully
        item.shortageQty = 0;
        item.itemStatus = alreadyAllocated > 0 ? 'FULLY_ALLOCATED' : item.itemStatus;
      } else {
        // Shortage detected!
        const shortage = neededQty - availableToAllocate;
        item.shortageQty = shortage;
        item.itemStatus = 'SHORTAGE';
        hasShortage = true;
        shortageItems.push({
          item,
          shortageQty: shortage,
          availableQty: availableToAllocate + alreadyAllocated,
        });
      }
    }

    // If shortage detected and setting enabled, generate purchase indents for the deficit
    if (hasShortage && db.settings.autoIndentOnShortage) {
      await this.generateShortageIndents(order, shortageItems, userId);
      order.status = 'PROCUREMENT_PENDING';
    } else if (!hasShortage && totalAllocated >= totalOrdered) {
      order.status = 'FULLY_ALLOCATED';
    } else if (totalAllocated > 0) {
      order.status = 'PARTIALLY_ALLOCATED';
    }

    // Calculate allocation percentage
    const currentAllocatedSum = order.items.reduce((sum, it) => sum + (it.allocatedQty || 0), 0);
    order.allocationProgress = totalOrdered > 0 ? Math.round((currentAllocatedSum / totalOrdered) * 100) : 0;
    order.updatedAt = new Date().toISOString();

    db.logActivity(
      'SALES_ORDER',
      order.id,
      userId,
      'STOCK_CHECK_COMPLETED',
      null,
      { status: order.status, progress: order.allocationProgress },
      `Stock check completed. Status: ${order.status}`
    );

    return {
      order,
      hasShortage,
      shortageItems,
    };
  }

  /**
   * Auto-generate Purchase Indent strictly for shortage quantities
   */
  private async generateShortageIndents(
    order: SalesOrder,
    shortageItems: { item: SalesOrderItem; shortageQty: number; availableQty: number }[],
    userId: string
  ) {
    const existingIndent = db.purchaseIndents.find(ind => ind.salesOrderId === order.id && ind.status !== 'CANCELLED');
    if (existingIndent) {
      return existingIndent;
    }

    const indentCode = db.generateCode('IND');
    const indentItems: PurchaseIndentItem[] = shortageItems.map(si => {
      const product = db.products.find(p => p.id === si.item.productId);
      const defaultWh = product?.defaultWarehouseId || db.warehouses[0]?.id || 'wh-1';
      const wh = db.warehouses.find(w => w.id === defaultWh);

      return {
        id: `ind-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        purchaseIndentId: '', // set below
        salesOrderId: order.id,
        salesOrderItemId: si.item.id,
        productId: si.item.productId,
        productName: si.item.productName,
        sku: si.item.sku,
        requiredQty: si.item.orderedQty,
        availableQty: si.availableQty,
        shortageQty: si.shortageQty,
        targetWarehouseId: defaultWh,
        targetWarehouseName: wh?.name,
        requiredDate: order.expectedDeliveryDate,
        assignedVendorId: product?.defaultVendorId,
        status: 'PENDING',
      };
    });

    const indent: PurchaseIndent = {
      id: `ind-${Date.now()}`,
      indentCode,
      salesOrderId: order.id,
      status: 'APPROVED',
      createdByUserId: userId,
      items: indentItems,
      createdAt: new Date().toISOString(),
    };

    indent.items.forEach(it => (it.purchaseIndentId = indent.id));
    db.purchaseIndents.unshift(indent);

    await eventBus.emit('STOCK_SHORTAGE_DETECTED', { orderId: order.id, orderCode: order.orderCode, indentCode });
    db.logActivity(
      'PURCHASE_INDENT',
      indent.id,
      userId,
      'INDENT_AUTO_CREATED',
      null,
      { indentCode, orderCode: order.orderCode },
      `Purchase Indent ${indentCode} created for shortage on ${order.orderCode}`
    );

    db.sendNotification(
      'usr-6', // Purchase Manager
      `New Purchase Requirement: ${indentCode}`,
      `Shortage detected on ${order.orderCode}. Purchase Indent ${indentCode} generated.`,
      `/procurement/indents`
    );

    return indent;
  }
}

export const stockCheckEngine = new StockCheckEngine();
