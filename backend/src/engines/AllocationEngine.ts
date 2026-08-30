import { db } from '../store/database';
import { SalesOrder, StockAllocation, StockMovement } from '../types';
import { eventBus } from './EventBus';

export class AllocationEngine {
  /**
   * Manual Stock Allocation for a single order line item across selected warehouses
   */
  async manualAllocate(
    salesOrderId: string,
    salesOrderItemId: string,
    allocations: { warehouseId: string; quantity: number }[],
    userId: string = 'usr-4'
  ) {
    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    const item = order.items.find(it => it.id === salesOrderItemId);
    if (!item) throw new Error(`Sales Order Item ${salesOrderItemId} not found`);

    // Validate warehouse availability
    for (const alloc of allocations) {
      if (alloc.quantity <= 0) continue;
      const inv = db.inventory.find(i => i.productId === item.productId && i.warehouseId === alloc.warehouseId);
      if (!inv) throw new Error(`No inventory record found for product ${item.productName} in warehouse ${alloc.warehouseId}`);

      const available = inv.physicalStock - inv.reservedStock - inv.allocatedStock;
      if (alloc.quantity > available) {
        throw new Error(`Cannot allocate ${alloc.quantity} units from warehouse. Only ${available} units available.`);
      }
    }

    // Apply allocations
    let newlyAllocatedTotal = 0;
    for (const alloc of allocations) {
      if (alloc.quantity <= 0) continue;

      const inv = db.inventory.find(i => i.productId === item.productId && i.warehouseId === alloc.warehouseId)!;
      inv.allocatedStock += alloc.quantity;
      inv.updatedAt = new Date().toISOString();

      const wh = db.warehouses.find(w => w.id === alloc.warehouseId);

      const allocationRecord: StockAllocation = {
        id: `alloc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        salesOrderId: order.id,
        salesOrderItemId: item.id,
        productId: item.productId,
        warehouseId: alloc.warehouseId,
        warehouseName: wh?.name,
        allocatedQty: alloc.quantity,
        status: 'ALLOCATED',
        allocatedAt: new Date().toISOString(),
      };
      db.stockAllocations.push(allocationRecord);

      // Record Stock Movement
      const movement: StockMovement = {
        id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        timestamp: new Date().toISOString(),
        productId: item.productId,
        warehouseId: alloc.warehouseId,
        movementType: 'STOCK_ALLOCATED',
        quantity: -alloc.quantity,
        referenceType: 'SO',
        referenceId: order.id,
        userId,
        notes: `Allocated ${alloc.quantity} units for ${order.orderCode} from ${wh?.name || alloc.warehouseId}`,
      };
      db.stockMovements.unshift(movement);

      newlyAllocatedTotal += alloc.quantity;
    }

    // Update item allocated total
    item.allocatedQty = (item.allocatedQty || 0) + newlyAllocatedTotal;
    item.shortageQty = Math.max(0, item.orderedQty - item.allocatedQty);
    item.itemStatus = item.allocatedQty >= item.orderedQty ? 'FULLY_ALLOCATED' : (item.allocatedQty > 0 ? 'PARTIALLY_ALLOCATED' : 'PENDING');

    this.recalculateOrderStatus(order);

    await eventBus.emit('STOCK_ALLOCATED', {
      orderId: order.id,
      orderCode: order.orderCode,
      itemId: item.id,
      allocatedQty: item.allocatedQty,
    });

    db.logActivity(
      'SALES_ORDER',
      order.id,
      userId,
      'STOCK_MANUAL_ALLOCATION',
      null,
      { item: item.productName, allocated: newlyAllocatedTotal, totalAllocated: item.allocatedQty },
      `Allocated ${newlyAllocatedTotal} units of ${item.productName} for ${order.orderCode}`
    );

    return order;
  }

  /**
   * Automatic Stock Allocation for the entire order based on configured strategies
   */
  async autoAllocateOrder(salesOrderId: string, userId: string = 'system') {
    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    let totalNewlyAllocated = 0;

    for (const item of order.items) {
      const needed = item.orderedQty - (item.allocatedQty || 0);
      if (needed <= 0) continue;

      // Find all warehouses with available stock for this product
      const availableInventories = db.inventory
        .filter(inv => inv.productId === item.productId)
        .map(inv => ({
          inv,
          available: inv.physicalStock - inv.reservedStock - inv.allocatedStock,
        }))
        .filter(entry => entry.available > 0);

      // Sort according to strategy (default: highest stock or warehouse priority)
      availableInventories.sort((a, b) => b.available - a.available);

      let remainingToAllocate = needed;

      for (const entry of availableInventories) {
        if (remainingToAllocate <= 0) break;

        const allocQty = Math.min(entry.available, remainingToAllocate);
        if (allocQty <= 0) continue;

        entry.inv.allocatedStock += allocQty;
        entry.inv.updatedAt = new Date().toISOString();

        const wh = db.warehouses.find(w => w.id === entry.inv.warehouseId);

        const allocationRecord: StockAllocation = {
          id: `alloc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          salesOrderId: order.id,
          salesOrderItemId: item.id,
          productId: item.productId,
          warehouseId: entry.inv.warehouseId,
          warehouseName: wh?.name,
          allocatedQty: allocQty,
          status: 'ALLOCATED',
          allocatedAt: new Date().toISOString(),
        };
        db.stockAllocations.push(allocationRecord);

        // Record movement
        db.stockMovements.unshift({
          id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          timestamp: new Date().toISOString(),
          productId: item.productId,
          warehouseId: entry.inv.warehouseId,
          movementType: 'STOCK_ALLOCATED',
          quantity: -allocQty,
          referenceType: 'SO',
          referenceId: order.id,
          userId,
          notes: `Auto-allocated ${allocQty} units for ${order.orderCode} from ${wh?.name}`,
        });

        item.allocatedQty = (item.allocatedQty || 0) + allocQty;
        remainingToAllocate -= allocQty;
        totalNewlyAllocated += allocQty;
      }

      item.shortageQty = Math.max(0, item.orderedQty - item.allocatedQty);
      item.itemStatus = item.allocatedQty >= item.orderedQty ? 'FULLY_ALLOCATED' : (item.allocatedQty > 0 ? 'PARTIALLY_ALLOCATED' : 'SHORTAGE');
    }

    this.recalculateOrderStatus(order);

    db.logActivity(
      'SALES_ORDER',
      order.id,
      userId,
      'STOCK_AUTO_ALLOCATED',
      null,
      { totalNewlyAllocated, status: order.status },
      `Auto-allocation executed. Allocated ${totalNewlyAllocated} items. Status: ${order.status}`
    );

    return order;
  }

  /**
   * Release all stock allocated to an order
   */
  async releaseOrderAllocation(salesOrderId: string, userId: string = 'system') {
    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) return;

    const allocations = db.stockAllocations.filter(sa => sa.salesOrderId === order.id && sa.status === 'ALLOCATED');

    for (const alloc of allocations) {
      const inv = db.inventory.find(i => i.productId === alloc.productId && i.warehouseId === alloc.warehouseId);
      if (inv) {
        inv.allocatedStock = Math.max(0, inv.allocatedStock - alloc.allocatedQty);
        inv.updatedAt = new Date().toISOString();
      }
      alloc.status = 'RELEASED';

      db.stockMovements.unshift({
        id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        timestamp: new Date().toISOString(),
        productId: alloc.productId,
        warehouseId: alloc.warehouseId,
        movementType: 'ALLOCATION_RELEASED',
        quantity: alloc.allocatedQty,
        referenceType: 'SO',
        referenceId: order.id,
        userId,
        notes: `Released ${alloc.allocatedQty} allocated units for ${order.orderCode}`,
      });
    }

    order.items.forEach(it => {
      it.allocatedQty = 0;
      it.shortageQty = it.orderedQty;
      it.itemStatus = 'PENDING';
    });

    order.allocationProgress = 0;
    order.status = 'STOCK_CHECKING';
    order.updatedAt = new Date().toISOString();

    db.logActivity('SALES_ORDER', order.id, userId, 'STOCK_ALLOCATION_RELEASED', null, null, `Released all allocated stock for ${order.orderCode}`);
  }

  private recalculateOrderStatus(order: SalesOrder) {
    const totalOrdered = order.items.reduce((s, it) => s + it.orderedQty, 0);
    const totalAllocated = order.items.reduce((s, it) => s + (it.allocatedQty || 0), 0);
    const totalShortage = order.items.reduce((s, it) => s + (it.shortageQty || 0), 0);

    order.allocationProgress = totalOrdered > 0 ? Math.round((totalAllocated / totalOrdered) * 100) : 0;

    if (totalAllocated >= totalOrdered) {
      order.status = 'FULLY_ALLOCATED';
    } else if (totalShortage > 0) {
      order.status = 'PROCUREMENT_PENDING';
    } else if (totalAllocated > 0) {
      order.status = 'PARTIALLY_ALLOCATED';
    }
    order.updatedAt = new Date().toISOString();
  }
}

export const allocationEngine = new AllocationEngine();
