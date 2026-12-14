import { Db } from '../lib/prisma';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { logActivity, notifyRole } from '../lib/audit';
import { runStockCheck } from './orders';
import { getSettings } from './settings';

export type ApprovalDocType = 'QUOTATION' | 'SALES_ORDER' | 'PURCHASE_ORDER' | 'INVOICE';

/** Create an approval request if any active rule matches the document. */
export async function evaluateDocument(
  db: Db,
  p: { documentType: ApprovalDocType; documentId: string; documentCode: string; amount: number; discountPercentage?: number; userId: string },
) {
  const discount = p.discountPercentage ?? 0;
  const rules = (await db.approvalRule.findMany({ where: { isActive: true, documentType: p.documentType }, orderBy: { stepOrder: 'asc' } })).filter(
    r => (r.minAmount > 0 && p.amount >= r.minAmount) || discount > r.maxDiscountPercentage,
  );
  if (rules.length === 0) return { required: false as const, rules: [] };

  // One open request per document.
  const open = await db.approvalRequest.findFirst({ where: { documentId: p.documentId, status: 'PENDING' } });
  if (open) return { required: true as const, rules, request: open };

  const first = rules[0];
  const request = await db.approvalRequest.create({
    data: {
      documentType: p.documentType,
      documentId: p.documentId,
      documentCode: p.documentCode,
      requestedByUserId: p.userId,
      assignedRole: first.requiredRole,
      status: 'PENDING',
    },
  });
  await notifyRole(
    db,
    first.requiredRole,
    `Approval Required: ${p.documentCode}`,
    `${p.documentType} ${p.documentCode} (₹${p.amount.toLocaleString('en-IN')}) triggered approval rule '${first.name}'.`,
    '/approvals',
  );
  return { required: true as const, rules, request };
}

export async function actionApproval(
  db: Db,
  requestId: string,
  action: 'APPROVED' | 'REJECTED',
  comments: string,
  user: { id: string; role: string },
) {
  const request = await db.approvalRequest.findUnique({ where: { id: requestId } });
  if (!request) throw notFound(`Approval request ${requestId}`);
  if (request.status !== 'PENDING') throw badRequest(`This request was already ${request.status.toLowerCase()}`);
  if (user.role !== 'SUPER_ADMIN' && user.role !== request.assignedRole) {
    throw forbidden(`This request must be actioned by ${request.assignedRole}`);
  }
  if (request.requestedByUserId === user.id && user.role !== 'SUPER_ADMIN') {
    throw forbidden('You cannot approve your own request');
  }

  const updated = await db.approvalRequest.update({
    where: { id: request.id },
    data: { status: action, comments, assignedUserId: user.id, actionedAt: new Date() },
  });

  if (request.documentType === 'QUOTATION') {
    await db.quotation.updateMany({
      where: { id: request.documentId },
      data: action === 'APPROVED' ? { approvalStatus: 'APPROVED', commercialStatus: 'SENT_TO_CUSTOMER' } : { approvalStatus: 'REJECTED', commercialStatus: 'DRAFT' },
    });
  } else if (request.documentType === 'SALES_ORDER') {
    await db.salesOrder.updateMany({ where: { id: request.documentId }, data: { status: action === 'APPROVED' ? 'APPROVED' : 'DRAFT' } });
    if (action === 'APPROVED' && (await getSettings(db)).autoStockCheckOnApproval) {
      await runStockCheck(db, request.documentId, user.id);
    }
  } else if (request.documentType === 'PURCHASE_ORDER') {
    await db.purchaseOrder.updateMany({ where: { id: request.documentId }, data: { status: action === 'APPROVED' ? 'APPROVED' : 'DRAFT' } });
  }

  await logActivity(db, {
    entityType: request.documentType,
    entityId: request.documentId,
    userId: user.id,
    action: `APPROVAL_${action}`,
    newValues: { comments, status: action },
    notes: `Approval request for ${request.documentCode} was ${action}. Comments: ${comments || 'None'}`,
  });
  return updated;
}
