import { db } from '../store/database';
import { OrderExecution } from '../types';
import { invoiceEngine } from './InvoiceEngine';
import { eventBus } from './EventBus';

export class OrderExecutionEngine {
  /**
   * Update order execution checklist and trigger automatic sales invoice upon completion
   */
  async updateExecution(params: {
    salesOrderId: string;
    siteDeliveryConfirmed?: boolean;
    installationCompleted?: boolean;
    testingVerified?: boolean;
    customerSignoffDocUrl?: string;
    executionNotes?: string;
    userId: string;
  }) {
    const { salesOrderId, siteDeliveryConfirmed, installationCompleted, testingVerified, customerSignoffDocUrl, executionNotes, userId } = params;

    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    let execution = db.orderExecutions.find(ex => ex.salesOrderId === order.id);
    if (!execution) {
      execution = {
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
    }

    if (siteDeliveryConfirmed !== undefined) execution.siteDeliveryConfirmed = siteDeliveryConfirmed;
    if (installationCompleted !== undefined) execution.installationCompleted = installationCompleted;
    if (testingVerified !== undefined) execution.testingVerified = testingVerified;
    if (customerSignoffDocUrl !== undefined) execution.customerSignoffDocUrl = customerSignoffDocUrl;
    if (executionNotes !== undefined) execution.executionNotes = executionNotes;

    // Check if fully completed
    const isCompleted = execution.siteDeliveryConfirmed && execution.installationCompleted && execution.testingVerified;

    if (isCompleted) {
      execution.status = 'COMPLETED';
      execution.completedAt = new Date().toISOString();
      order.status = 'EXECUTED';
      order.updatedAt = new Date().toISOString();

      await eventBus.emit('ORDER_EXECUTION_COMPLETED', { executionId: execution.id, orderId: order.id });

      db.logActivity(
        'EXECUTION',
        execution.id,
        userId,
        'EXECUTION_COMPLETED',
        null,
        { executionCode: execution.executionCode, orderCode: order.orderCode },
        `Order Execution ${execution.executionCode} completed for ${order.orderCode}`
      );

      // AUTOMATION: Automatically generate Sales Invoice if trigger matches
      if (db.settings.invoiceTrigger === 'ON_EXECUTION') {
        await invoiceEngine.generateInvoiceForOrder(order.id, userId);
      }
    } else {
      execution.status = 'IN_PROGRESS';
      order.status = 'IN_EXECUTION';
    }

    return {
      execution,
      order,
    };
  }
}

export const orderExecutionEngine = new OrderExecutionEngine();
