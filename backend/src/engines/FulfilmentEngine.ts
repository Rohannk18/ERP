import { db } from '../store/database';
import { GoodsReceipt, GoodsReceiptItem, Dispatch, DispatchItem, StockAllocation, StockMovement, OrderExecution } from '../types';
import { eventBus } from './EventBus';

export class FulfilmentEngine {
  /**
   * Process Goods Receipt Note (GRN) with Quality Acceptance and Post-GRN Real-Time Auto-Allocation
   */
  async processGoodsReceipt(params: {
    purchaseOrderId: string;
    vendorChallanNumber: string;
    vendorChallanDate: string;
    transporterName?: string;
    vehicleNumber?: string;
    remarks?: string;
    items: {
      purchaseOrderItemId: string;
      receivedQty: number;
      acceptedQty: number;
      rejectedQty: number;
      rejectionReason?: string;
      batchLotNumber?: string;
      storageBin?: string;
    }[];
    userId: string;
  }) {
    const { purchaseOrderId, vendorChallanNumber, vendorChallanDate, transporterName, vehicleNumber, remarks, items, userId } = params;

    const po = db.purchaseOrders.find(p => p.id === purchaseOrderId);
    if (!po) throw new Error(`Purchase Order ${purchaseOrderId} not found`);

    const warehouse = db.warehouses.find(w => w.id === po.receivingWarehouseId);
    if (!warehouse) throw new Error(`Receiving Warehouse ${po.receivingWarehouseId} not found`);

    const grnCode = db.generateCode('GRN');
    const grnItems: GoodsReceiptItem[] = [];

    // Process each item
    for (const itemInput of items) {
      const poItem = po.items.find(pi => pi.id === itemInput.purchaseOrderItemId);
      if (!poItem) continue;

      poItem.receivedQty += itemInput.receivedQty;
      poItem.acceptedQty += itemInput.acceptedQty;
      poItem.rejectedQty += itemInput.rejectedQty;

      // Update warehouse physical stock for accepted quantity
      if (itemInput.acceptedQty > 0) {
        let inv = db.inventory.find(i => i.productId === poItem.productId && i.warehouseId === warehouse.id);
        if (!inv) {
          inv = {
            id: `inv-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
            productId: poItem.productId,
            warehouseId: warehouse.id,
            physicalStock: 0,
            reservedStock: 0,
            allocatedStock: 0,
            updatedAt: new Date().toISOString(),
          };
          db.inventory.push(inv);
        }

        inv.physicalStock += itemInput.acceptedQty;
        inv.updatedAt = new Date().toISOString();

        // Record stock movement
        const movement: StockMovement = {
          id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          timestamp: new Date().toISOString(),
          productId: poItem.productId,
          warehouseId: warehouse.id,
          movementType: 'GOODS_RECEIPT',
          quantity: itemInput.acceptedQty,
          referenceType: 'GRN',
          referenceId: grnCode,
          userId,
          notes: `Goods received against PO ${po.poCode} (Batch: ${itemInput.batchLotNumber || 'N/A'})`,
        };
        db.stockMovements.unshift(movement);
      }

      grnItems.push({
        id: `grn-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        goodsReceiptId: '', // set below
        purchaseOrderItemId: poItem.id,
        productId: poItem.productId,
        productName: poItem.productName,
        sku: poItem.sku,
        receivedQty: itemInput.receivedQty,
        acceptedQty: itemInput.acceptedQty,
        rejectedQty: itemInput.rejectedQty,
        rejectionReason: itemInput.rejectionReason,
        batchLotNumber: itemInput.batchLotNumber,
        storageBin: itemInput.storageBin,
      });
    }

    // Update PO Status
    const totalOrdered = po.items.reduce((s, it) => s + it.orderedQty, 0);
    const totalAccepted = po.items.reduce((s, it) => s + it.acceptedQty, 0);
    if (totalAccepted >= totalOrdered) {
      po.status = 'FULLY_RECEIVED';
    } else if (totalAccepted > 0) {
      po.status = 'PARTIALLY_RECEIVED';
    }

    const grn: GoodsReceipt = {
      id: `grn-${Date.now()}`,
      grnCode,
      purchaseOrderId: po.id,
      poCode: po.poCode,
      vendorId: po.vendorId,
      vendorName: po.vendorName,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      receivedByUserId: userId,
      vendorChallanNumber,
      vendorChallanDate,
      transporterName,
      vehicleNumber,
      receiptDate: new Date().toISOString(),
      status: 'CONFIRMED',
      remarks,
      items: grnItems,
    };

    grn.items.forEach(it => (it.goodsReceiptId = grn.id));
    db.goodsReceipts.unshift(grn);

    await eventBus.emit('GOODS_RECEIVED', { grnId: grn.id, grnCode: grn.grnCode, poId: po.id });

    db.logActivity(
      'GOODS_RECEIPT',
      grn.id,
      userId,
      'GOODS_RECEIPT_CONFIRMED',
      null,
      { grnCode, poCode: po.poCode, acceptedItems: items.length },
      `GRN ${grnCode} recorded for PO ${po.poCode}`
    );

    // =========================================================================
    // AUTOMATION: Immediate Real-Time Auto-Allocation to Waiting Sales Orders
    // =========================================================================
    const autoAllocationsTriggered: { orderCode: string; productName: string; allocatedQty: number }[] = [];

    if (db.settings.autoAllocateOnGRN) {
      for (const poItem of po.items) {
        if (poItem.acceptedQty <= 0) continue;

        // If PO item was explicitly linked to a sales order
        if (poItem.salesOrderId && poItem.salesOrderItemId) {
          const waitingOrder = db.salesOrders.find(so => so.id === poItem.salesOrderId);
          if (waitingOrder) {
            const waitingItem = waitingOrder.items.find(it => it.id === poItem.salesOrderItemId);
            if (waitingItem) {
              const needed = waitingItem.orderedQty - (waitingItem.allocatedQty || 0);
              const allocQty = Math.min(needed, poItem.acceptedQty);

              if (allocQty > 0) {
                // Update warehouse inventory allocated stock
                const inv = db.inventory.find(i => i.productId === poItem.productId && i.warehouseId === warehouse.id);
                if (inv) {
                  inv.allocatedStock += allocQty;
                }

                // Add allocation record
                const allocRecord: StockAllocation = {
                  id: `alloc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                  salesOrderId: waitingOrder.id,
                  salesOrderItemId: waitingItem.id,
                  productId: waitingItem.productId,
                  warehouseId: warehouse.id,
                  warehouseName: warehouse.name,
                  allocatedQty: allocQty,
                  status: 'ALLOCATED',
                  allocatedAt: new Date().toISOString(),
                };
                db.stockAllocations.push(allocRecord);

                waitingItem.allocatedQty = (waitingItem.allocatedQty || 0) + allocQty;
                waitingItem.shortageQty = Math.max(0, waitingItem.orderedQty - waitingItem.allocatedQty);
                waitingItem.itemStatus = waitingItem.allocatedQty >= waitingItem.orderedQty ? 'FULLY_ALLOCATED' : 'PARTIALLY_ALLOCATED';

                // Recalculate waiting order status
                const orderTotalOrdered = waitingOrder.items.reduce((s, it) => s + it.orderedQty, 0);
                const orderTotalAllocated = waitingOrder.items.reduce((s, it) => s + (it.allocatedQty || 0), 0);
                waitingOrder.allocationProgress = Math.round((orderTotalAllocated / orderTotalOrdered) * 100);

                if (orderTotalAllocated >= orderTotalOrdered) {
                  waitingOrder.status = 'FULLY_ALLOCATED';
                } else {
                  waitingOrder.status = 'PARTIALLY_ALLOCATED';
                }
                waitingOrder.updatedAt = new Date().toISOString();

                autoAllocationsTriggered.push({
                  orderCode: waitingOrder.orderCode,
                  productName: waitingItem.productName,
                  allocatedQty: allocQty,
                });

                db.logActivity(
                  'SALES_ORDER',
                  waitingOrder.id,
                  'system',
                  'POST_GRN_AUTO_ALLOCATED',
                  null,
                  { grnCode, allocatedQty: allocQty, status: waitingOrder.status },
                  `Auto-allocated ${allocQty} incoming units from GRN ${grnCode} to ${waitingOrder.orderCode}. Order status: ${waitingOrder.status}`
                );

                db.sendNotification(
                  'usr-5', // Warehouse / Dispatch
                  `Order ${waitingOrder.orderCode} Ready for Dispatch`,
                  `Stock arrived via GRN ${grnCode} and auto-allocated. Status: ${waitingOrder.status}`,
                  `/sales/orders/${waitingOrder.id}`
                );
              }
            }
          }
        }
      }
    }

    return {
      grn,
      autoAllocationsTriggered,
    };
  }

  /**
   * Create Dispatch Note / Packing Slip with Partial Shipment support
   */
  async createDispatch(params: {
    salesOrderId: string;
    warehouseId: string;
    shippingAddress: string;
    transporterName: string;
    trackingNumber: string;
    vehicleNumber: string;
    driverPhone?: string;
    items: {
      salesOrderItemId: string;
      dispatchedQty: number;
    }[];
    userId: string;
  }) {
    const { salesOrderId, warehouseId, shippingAddress, transporterName, trackingNumber, vehicleNumber, driverPhone, items, userId } = params;

    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    const warehouse = db.warehouses.find(w => w.id === warehouseId);
    if (!warehouse) throw new Error(`Warehouse ${warehouseId} not found`);

    const dispatchCode = db.generateCode('DSP');
    const dispatchItems: DispatchItem[] = [];

    let totalDispatchedInBatch = 0;

    for (const itemInput of items) {
      if (itemInput.dispatchedQty <= 0) continue;

      const orderItem = order.items.find(it => it.id === itemInput.salesOrderItemId);
      if (!orderItem) continue;

      // Ensure we do not dispatch more than allocated
      const availableToShip = (orderItem.allocatedQty || 0) - (orderItem.dispatchedQty || 0);
      if (itemInput.dispatchedQty > availableToShip) {
        throw new Error(`Cannot dispatch ${itemInput.dispatchedQty} of ${orderItem.productName}. Only ${availableToShip} allocated and pending dispatch.`);
      }

      // Decrement warehouse physical & allocated stock
      const inv = db.inventory.find(i => i.productId === orderItem.productId && i.warehouseId === warehouse.id);
      if (inv) {
        inv.physicalStock = Math.max(0, inv.physicalStock - itemInput.dispatchedQty);
        inv.allocatedStock = Math.max(0, inv.allocatedStock - itemInput.dispatchedQty);
        inv.updatedAt = new Date().toISOString();
      }

      // Record Stock Movement
      db.stockMovements.unshift({
        id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        timestamp: new Date().toISOString(),
        productId: orderItem.productId,
        warehouseId: warehouse.id,
        movementType: 'DISPATCHED',
        quantity: -itemInput.dispatchedQty,
        referenceType: 'DSP',
        referenceId: dispatchCode,
        userId,
        notes: `Dispatched ${itemInput.dispatchedQty} units for ${order.orderCode} via ${transporterName} (${trackingNumber})`,
      });

      orderItem.dispatchedQty = (orderItem.dispatchedQty || 0) + itemInput.dispatchedQty;
      if (orderItem.dispatchedQty >= orderItem.orderedQty) {
        orderItem.itemStatus = 'DISPATCHED';
      }

      dispatchItems.push({
        id: `dsp-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        dispatchId: '', // set below
        salesOrderItemId: orderItem.id,
        productId: orderItem.productId,
        productName: orderItem.productName,
        sku: orderItem.sku,
        dispatchedQty: itemInput.dispatchedQty,
      });

      totalDispatchedInBatch += itemInput.dispatchedQty;
    }

    const totalOrdered = order.items.reduce((s, it) => s + it.orderedQty, 0);
    const totalDispatched = order.items.reduce((s, it) => s + (it.dispatchedQty || 0), 0);
    order.dispatchProgress = Math.round((totalDispatched / totalOrdered) * 100);

    if (totalDispatched >= totalOrdered) {
      order.status = 'DISPATCHED';
    } else if (totalDispatched > 0) {
      order.status = 'PARTIALLY_DISPATCHED';
    }
    order.updatedAt = new Date().toISOString();

    const dispatch: Dispatch = {
      id: `dsp-${Date.now()}`,
      dispatchCode,
      salesOrderId: order.id,
      orderCode: order.orderCode,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      customerId: order.customerId,
      customerName: order.customerName,
      dispatchedByUserId: userId,
      dispatchDate: new Date().toISOString(),
      shippingAddress,
      transporterName,
      trackingNumber,
      vehicleNumber,
      driverPhone,
      status: 'DISPATCHED',
      items: dispatchItems,
    };

    dispatch.items.forEach(it => (it.dispatchId = dispatch.id));
    db.dispatches.unshift(dispatch);

    // Initialize Order Execution tracking record if not existing
    if (!db.orderExecutions.some(ex => ex.salesOrderId === order.id)) {
      const execution: OrderExecution = {
        id: `ex-${Date.now()}`,
        executionCode: db.generateCode('EX'),
        salesOrderId: order.id,
        executionType: 'DELIVERY_INSTALLATION',
        status: 'IN_PROGRESS',
        siteDeliveryConfirmed: false,
        installationCompleted: false,
        testingVerified: false,
        createdAt: new Date().toISOString(),
      };
      db.orderExecutions.unshift(execution);
      order.status = 'IN_EXECUTION';
    }

    await eventBus.emit('ORDER_DISPATCHED', { dispatchId: dispatch.id, dispatchCode, orderId: order.id });

    db.logActivity(
      'DISPATCH',
      dispatch.id,
      userId,
      'DISPATCH_CONFIRMED',
      null,
      { dispatchCode, itemsCount: totalDispatchedInBatch },
      `Dispatch Note ${dispatchCode} created for ${order.orderCode}. Dispatched ${totalDispatchedInBatch} items.`
    );

    return dispatch;
  }
}

export const fulfilmentEngine = new FulfilmentEngine();
