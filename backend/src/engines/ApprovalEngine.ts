import { db } from '../store/database';
import { ApprovalRequest, ApprovalWorkflowRule } from '../types';
import { eventBus } from './EventBus';
import { stockCheckEngine } from './StockCheckEngine';

export class ApprovalEngine {
  /**
   * Evaluate whether a document requires approval based on configured rules
   */
  evaluateDocument(params: {
    documentType: 'QUOTATION' | 'SALES_ORDER' | 'PURCHASE_ORDER' | 'INVOICE';
    documentId: string;
    documentCode: string;
    amount: number;
    discountPercentage?: number;
    userId: string;
  }) {
    const { documentType, documentId, documentCode, amount, discountPercentage = 0, userId } = params;

    const matchingRules = db.approvalRules.filter(
      r => r.isActive && r.documentType === documentType && (amount >= r.minAmount || discountPercentage > r.maxDiscountPercentage)
    );

    if (matchingRules.length === 0) {
      return { required: false, rules: [] };
    }

    // Sort by stepOrder
    matchingRules.sort((a, b) => a.stepOrder - b.stepOrder);
    const firstRule = matchingRules[0];

    const request: ApprovalRequest = {
      id: `appr-${Date.now()}`,
      documentType,
      documentId,
      documentCode,
      requestedByUserId: userId,
      assignedRole: firstRule.requiredRole,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    db.approvalRequests.unshift(request);

    db.sendNotification(
      'usr-8', // Approver
      `Approval Required: ${documentCode}`,
      `${documentType} ${documentCode} (₹${amount.toLocaleString()}) triggered approval rule '${firstRule.name}'.`,
      `/approvals/inbox`
    );

    return {
      required: true,
      rules: matchingRules,
      request,
    };
  }

  /**
   * Action an approval request (Approve or Reject)
   */
  async actionApproval(requestId: string, action: 'APPROVED' | 'REJECTED', comments: string, userId: string = 'usr-8') {
    const request = db.approvalRequests.find(r => r.id === requestId);
    if (!request) throw new Error(`Approval request ${requestId} not found`);

    request.status = action;
    request.comments = comments;
    request.assignedUserId = userId;
    request.actionedAt = new Date().toISOString();

    // Update the underlying document
    if (request.documentType === 'QUOTATION') {
      const quote = db.quotations.find(q => q.id === request.documentId);
      if (quote) {
        quote.approvalStatus = action;
        if (action === 'APPROVED') {
          quote.commercialStatus = 'SENT_TO_CUSTOMER';
          await eventBus.emit('QUOTATION_APPROVED', { quotationId: quote.id, quotationCode: quote.quotationCode });
        }
      }
    } else if (request.documentType === 'SALES_ORDER') {
      const order = db.salesOrders.find(so => so.id === request.documentId);
      if (order) {
        if (action === 'APPROVED') {
          order.status = 'APPROVED';
          await eventBus.emit('SALES_ORDER_APPROVED', { orderId: order.id, orderCode: order.orderCode });
          if (db.settings.autoStockCheckOnApproval) {
            await stockCheckEngine.runStockCheck(order.id, userId);
          }
        } else {
          order.status = 'DRAFT';
        }
      }
    } else if (request.documentType === 'PURCHASE_ORDER') {
      const po = db.purchaseOrders.find(p => p.id === request.documentId);
      if (po) {
        po.status = action === 'APPROVED' ? 'APPROVED' : 'DRAFT';
      }
    }

    db.logActivity(
      request.documentType as any,
      request.documentId,
      userId,
      `APPROVAL_${action}`,
      null,
      { comments, status: action },
      `Approval request for ${request.documentCode} was ${action}. Comments: ${comments || 'None'}`
    );

    return request;
  }
}

export const approvalEngine = new ApprovalEngine();
