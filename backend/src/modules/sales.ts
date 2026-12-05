import { Router } from 'express';
import { z } from 'zod';
import { prisma, tx, Db } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { actor, requirePermission } from '../auth/auth';
import { logActivity } from '../lib/audit';
import { nextCode } from '../lib/codes';
import { badRequest, notFound } from '../lib/errors';
import { addDays, inr, round2, today } from '../lib/util';
import { evaluateDocument } from '../services/approvals';
import { autoAllocate, loadOrder, manualAllocate, orderInclude, releaseAllocation, runStockCheck } from '../services/orders';
import { recordOrderPayment } from '../services/finance';
import { getSettings } from '../services/settings';
import { date, id, lineItem, money, optStr, paymentMode, posQty } from './schemas';

export const salesRouter = Router();
const read = requirePermission('sales:read');
const write = requirePermission('sales:write');

// ─────────────────────────────── Leads ───────────────────────────────

const leadSchema = z.object({
  companyName: z.string().trim().min(1),
  contactPerson: z.string().trim().default(''),
  phone: z.string().trim().default(''),
  email: z.string().trim().email().or(z.literal('')).default(''),
  address: z.string().trim().default(''),
  leadSource: z.string().trim().default(''),
  assignedUserId: z.string().trim().optional(),
  requirementSummary: z.string().trim().default(''),
  expectedValue: money.default(0),
  status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED']).default('NEW'),
  notes: optStr,
});

salesRouter.get('/leads', read, ah(async (_req, res) => {
  res.json(await prisma.lead.findMany({ orderBy: { createdAt: 'desc' } }));
}));

salesRouter.post('/leads', write, ah(async (req, res) => {
  const data = parseBody(leadSchema, req);
  const lead = await tx(async db => {
    const leadCode = await nextCode(db, 'LD');
    const lead = await db.lead.create({ data: { ...data, leadCode, assignedUserId: data.assignedUserId || actor(req) } });
    await logActivity(db, { entityType: 'LEAD', entityId: lead.id, userId: actor(req), action: 'LEAD_CREATED', newValues: lead, notes: `Lead ${leadCode} created` });
    return lead;
  });
  res.status(201).json(lead);
}));

salesRouter.put('/leads/:id', write, ah(async (req, res) => {
  const data = parseBody(leadSchema.partial(), req);
  const lead = await tx(async db => {
    const before = await db.lead.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Lead');
    if (before.status === 'CONVERTED') throw badRequest('A converted lead cannot be edited');
    const lead = await db.lead.update({ where: { id: before.id }, data });
    await logActivity(db, { entityType: 'LEAD', entityId: lead.id, userId: actor(req), action: 'LEAD_UPDATED', oldValues: before, newValues: data, notes: `Lead ${lead.leadCode} updated` });
    return lead;
  });
  res.json(lead);
}));

const enquiryItemSchema = z.object({
  productId: optStr,
  productName: optStr,
  customDescription: z.string().default(''),
  specifications: z.string().default(''),
  quantity: z.coerce.number().positive(),
  unit: z.string().default('NOS'),
  targetWarehouseId: optStr,
});

const convertSchema = z.object({
  requiredDeliveryDate: date.optional(),
  items: z.array(enquiryItemSchema).optional(),
  taxNumber: optStr,
});

salesRouter.post('/leads/:id/convert', write, ah(async (req, res) => {
  const body = parseBody(convertSchema, req);
  const result = await tx(async db => {
    const lead = await db.lead.findUnique({ where: { id: req.params.id } });
    if (!lead) throw notFound('Lead');
    if (lead.status === 'CONVERTED') throw badRequest(`Lead ${lead.leadCode} is already converted`);

    let customer = (await db.customer.findMany()).find(c => c.companyName.toLowerCase() === lead.companyName.toLowerCase()) ?? null;
    if (!customer) {
      customer = await db.customer.create({
        data: {
          name: lead.contactPerson || lead.companyName,
          companyName: lead.companyName,
          email: lead.email,
          phone: lead.phone,
          taxNumber: body.taxNumber ?? '',
          creditLimit: 0,
          creditDays: 30,
          billingAddress: lead.address,
          shippingAddress: lead.address,
          tier: 'STANDARD',
        },
      });
    }
    const enquiryCode = await nextCode(db, 'ENQ');
    let items = body.items;
    if (!items || items.length === 0) {
      items = [{ customDescription: lead.requirementSummary || 'Requirement from lead', specifications: '', quantity: 1, unit: 'NOS' }];
    }
    const enquiry = await db.enquiry.create({
      data: {
        enquiryCode,
        customerId: customer.id,
        customerName: customer.companyName,
        leadId: lead.id,
        assignedUserId: lead.assignedUserId || actor(req),
        enquiryDate: today(),
        requiredDeliveryDate: body.requiredDeliveryDate ?? addDays(30),
        status: 'SUBMITTED',
        remarks: `Converted from Lead ${lead.leadCode}. Summary: ${lead.requirementSummary}`,
        items: { create: items },
      },
      include: { items: true },
    });
    const updatedLead = await db.lead.update({ where: { id: lead.id }, data: { status: 'CONVERTED', convertedEnquiryId: enquiry.id } });
    await logActivity(db, { entityType: 'LEAD', entityId: lead.id, userId: actor(req), action: 'LEAD_CONVERTED', newValues: { enquiryCode }, notes: `Converted lead ${lead.leadCode} to enquiry ${enquiryCode}` });
    return { lead: updatedLead, enquiry, customer };
  });
  res.json(result);
}));

// ───────────────────────────── Enquiries ─────────────────────────────

const enquirySchema = z.object({
  customerId: id,
  leadId: optStr,
  assignedUserId: optStr,
  enquiryDate: date.optional(),
  requiredDeliveryDate: date.optional(),
  remarks: z.string().default(''),
  items: z.array(enquiryItemSchema).min(1, 'Add at least one item'),
});

salesRouter.get('/enquiries', read, ah(async (_req, res) => {
  res.json(await prisma.enquiry.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

salesRouter.post('/enquiries', write, ah(async (req, res) => {
  const data = parseBody(enquirySchema, req);
  const enquiry = await tx(async db => {
    const customer = await db.customer.findUnique({ where: { id: data.customerId } });
    if (!customer) throw notFound('Customer');
    const enquiryCode = await nextCode(db, 'ENQ');
    const enquiry = await db.enquiry.create({
      data: {
        ...data,
        enquiryCode,
        customerName: customer.companyName,
        assignedUserId: data.assignedUserId || actor(req),
        enquiryDate: data.enquiryDate ?? today(),
        requiredDeliveryDate: data.requiredDeliveryDate ?? addDays(30),
        status: 'SUBMITTED',
        items: { create: data.items },
      },
      include: { items: true },
    });
    await logActivity(db, { entityType: 'ENQUIRY', entityId: enquiry.id, userId: actor(req), action: 'ENQUIRY_CREATED', notes: `Enquiry ${enquiryCode} created` });
    return enquiry;
  });
  res.status(201).json(enquiry);
}));

// ───────────────────────────── Quotations ────────────────────────────

async function priceLines(db: Db, items: z.infer<typeof lineItem>[]) {
  const out = [];
  for (const it of items) {
    const product = await db.product.findUnique({ where: { id: it.productId } });
    if (!product) throw badRequest(`Unknown product ${it.productId}`);
    const taxRate = it.taxRate ?? product.taxRate;
    const gross = round2(it.quantity * it.unitPrice);
    const discountAmount = round2((gross * it.discountPercentage) / 100);
    const taxable = round2(gross - discountAmount);
    const taxAmount = round2((taxable * taxRate) / 100);
    out.push({
      productId: product.id,
      productName: it.productName || product.name,
      sku: product.sku,
      description: it.description || product.description || product.name,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discountPercentage: it.discountPercentage,
      discountAmount,
      taxRate,
      taxAmount,
      lineTotal: round2(taxable + taxAmount),
    });
  }
  const subtotal = round2(out.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
  const discountTotal = round2(out.reduce((s, i) => s + i.discountAmount, 0));
  const taxTotal = round2(out.reduce((s, i) => s + i.taxAmount, 0));
  return { items: out, subtotal, discountTotal, taxTotal, grandTotal: round2(subtotal - discountTotal + taxTotal) };
}

const quotationSchema = z.object({
  customerId: optStr,
  // Used to create the customer on the fly when quoting a new prospect.
  customerName: optStr,
  customerEmail: z.string().trim().email().or(z.literal('')).optional(),
  customerPhone: optStr,
  customerAddress: optStr,
  enquiryId: optStr,
  leadId: optStr,
  quotationDate: date.optional(),
  validityDate: date.optional(),
  paymentTerms: z.string().default('30_DAYS_NET'),
  deliveryTerms: z.string().default('FOR_DESTINATION'),
  warrantyTerms: z.string().default('1 Year Standard Comprehensive Warranty'),
  items: z.array(lineItem).min(1, 'Add at least one line item'),
});

salesRouter.get('/quotations', read, ah(async (_req, res) => {
  res.json(await prisma.quotation.findMany({ include: { items: true }, orderBy: { createdAt: 'desc' } }));
}));

salesRouter.post('/quotations', write, ah(async (req, res) => {
  const data = parseBody(quotationSchema, req);
  const quote = await tx(async db => {
    const customer = await resolveCustomer(db, data);
    const priced = await priceLines(db, data.items);
    const quotationCode = await nextCode(db, 'QT');
    const quote = await db.quotation.create({
      data: {
        quotationCode,
        versionNumber: 1,
        isActiveVersion: true,
        customerId: customer.id,
        customerName: customer.companyName,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        customerAddress: customer.billingAddress,
        enquiryId: data.enquiryId,
        leadId: data.leadId,
        createdByUserId: actor(req),
        quotationDate: data.quotationDate ?? today(),
        validityDate: data.validityDate ?? addDays(30),
        subtotal: priced.subtotal,
        discountTotal: priced.discountTotal,
        taxTotal: priced.taxTotal,
        grandTotal: priced.grandTotal,
        paymentTerms: data.paymentTerms,
        deliveryTerms: data.deliveryTerms,
        warrantyTerms: data.warrantyTerms,
        commercialStatus: 'DRAFT',
        approvalStatus: 'NOT_REQUIRED',
        items: { create: priced.items },
      },
      include: { items: true },
    });
    if (quote.enquiryId) await db.enquiry.updateMany({ where: { id: quote.enquiryId }, data: { status: 'QUOTATION_CREATED' } });
    await logActivity(db, { entityType: 'QUOTATION', entityId: quote.id, userId: actor(req), action: 'QUOTATION_CREATED', notes: `Quotation ${quotationCode}-V1 created for ${quote.customerName}` });
    return quote;
  });
  res.status(201).json(quote);
}));

async function resolveCustomer(
  db: Db,
  d: { customerId?: string; customerName?: string; customerEmail?: string; customerPhone?: string; customerAddress?: string },
) {
  if (d.customerId) {
    const c = await db.customer.findUnique({ where: { id: d.customerId } });
    if (c) return c;
  }
  if (!d.customerName) throw badRequest('Select a customer or enter the customer company name');
  const existing = (await db.customer.findMany()).find(c => c.companyName.toLowerCase() === d.customerName!.toLowerCase());
  if (existing) return existing;
  return db.customer.create({
    data: {
      name: d.customerName,
      companyName: d.customerName,
      email: d.customerEmail ?? '',
      phone: d.customerPhone ?? '',
      billingAddress: d.customerAddress ?? '',
      shippingAddress: d.customerAddress ?? '',
    },
  });
}

async function loadQuote(db: Db, id: string) {
  const q = await db.quotation.findUnique({ where: { id }, include: { items: true } });
  if (!q) throw notFound('Quotation');
  return q;
}

salesRouter.post('/quotations/:id/revise', write, ah(async (req, res) => {
  const body = parseBody(z.object({ revisionNote: z.string().default(''), items: z.array(lineItem).min(1).optional() }), req);
  const revised = await tx(async db => {
    const cur = await loadQuote(db, req.params.id);
    if (!cur.isActiveVersion) throw badRequest('Only the latest version can be revised');
    if (cur.commercialStatus === 'ACCEPTED') throw badRequest('An accepted quotation cannot be revised');
    await db.quotation.update({ where: { id: cur.id }, data: { isActiveVersion: false, commercialStatus: 'SUPERSEDED_REVISED' } });
    const priced = body.items
      ? await priceLines(db, body.items)
      : { items: cur.items.map(({ id: _i, quotationId: _q, ...rest }) => rest), subtotal: cur.subtotal, discountTotal: cur.discountTotal, taxTotal: cur.taxTotal, grandTotal: cur.grandTotal };
    const v = cur.versionNumber + 1;
    const { id: _id, items: _items, createdAt: _c, ...header } = cur;
    const revised = await db.quotation.create({
      data: {
        ...header,
        versionNumber: v,
        isActiveVersion: true,
        commercialStatus: 'DRAFT',
        approvalStatus: 'NOT_REQUIRED',
        revisionNote: body.revisionNote || `Revised version V${v}`,
        createdByUserId: actor(req),
        subtotal: priced.subtotal,
        discountTotal: priced.discountTotal,
        taxTotal: priced.taxTotal,
        grandTotal: priced.grandTotal,
        items: { create: priced.items },
      },
      include: { items: true },
    });
    await logActivity(db, {
      entityType: 'QUOTATION',
      entityId: revised.id,
      userId: actor(req),
      action: 'QUOTATION_REVISION_CREATED',
      oldValues: { oldVersion: cur.versionNumber },
      newValues: { newVersion: v, note: revised.revisionNote },
      notes: `Created Revision V${v} for Quotation ${cur.quotationCode}`,
    });
    return revised;
  });
  res.status(201).json(revised);
}));

salesRouter.post('/quotations/:id/submit-approval', write, ah(async (req, res) => {
  const result = await tx(async db => {
    const q = await loadQuote(db, req.params.id);
    if (!q.isActiveVersion) throw badRequest('Only the latest version can be submitted');
    if (!['DRAFT', 'SUBMITTED'].includes(q.commercialStatus) && q.approvalStatus !== 'REJECTED') {
      throw badRequest(`Quotation is already ${q.commercialStatus}`);
    }
    const maxDiscount = Math.max(0, ...q.items.map(i => i.discountPercentage));
    const ev = await evaluateDocument(db, {
      documentType: 'QUOTATION',
      documentId: q.id,
      documentCode: `${q.quotationCode}-V${q.versionNumber}`,
      amount: q.grandTotal,
      discountPercentage: maxDiscount,
      userId: actor(req),
    });
    const quote = await db.quotation.update({
      where: { id: q.id },
      data: ev.required ? { approvalStatus: 'PENDING', commercialStatus: 'SUBMITTED' } : { approvalStatus: 'APPROVED', commercialStatus: 'SENT_TO_CUSTOMER' },
      include: { items: true },
    });
    return { quote, approvalRequired: ev.required, request: ev.required ? ev.request : undefined };
  });
  res.json(result);
}));

salesRouter.post('/quotations/:id/send-email', write, ah(async (req, res) => {
  const quote = await tx(async db => {
    const q = await loadQuote(db, req.params.id);
    if (q.approvalStatus === 'PENDING') throw badRequest('This quotation is waiting for approval');
    if (q.approvalStatus === 'REJECTED') throw badRequest('This quotation was rejected; revise it first');
    // TODO(phase 2): send a real email with the PDF attached.
    const quote = await db.quotation.update({ where: { id: q.id }, data: { commercialStatus: 'SENT_TO_CUSTOMER' }, include: { items: true } });
    await logActivity(db, {
      entityType: 'QUOTATION',
      entityId: q.id,
      userId: actor(req),
      action: 'QUOTATION_SENT_TO_CUSTOMER',
      newValues: { email: q.customerEmail },
      notes: `Quotation ${q.quotationCode}-V${q.versionNumber} marked as sent to ${q.customerEmail || q.customerName}`,
    });
    return quote;
  });
  res.json({ success: true, quote });
}));

const acceptSchema = z.object({
  advancePaymentAmount: money.default(0),
  paymentDate: date.optional(),
  paymentMode: paymentMode.default('NEFT'),
  transactionReference: optStr,
  bankAccount: optStr,
  expectedDeliveryDate: date.optional(),
});

salesRouter.post('/quotations/:id/accept', write, ah(async (req, res) => {
  const body = parseBody(acceptSchema, req);
  const result = await tx(async db => {
    const q = await loadQuote(db, req.params.id);
    if (!q.isActiveVersion) throw badRequest('Only the latest version can be accepted');
    if (q.approvalStatus === 'PENDING') throw badRequest('This quotation is waiting for approval');
    if (q.approvalStatus === 'REJECTED') throw badRequest('This quotation was rejected; revise it first');

    const existing = await db.salesOrder.findFirst({ where: { quotationId: q.id }, include: orderInclude });
    if (existing) return { quote: q, order: existing };

    const customer = await db.customer.findUnique({ where: { id: q.customerId } });
    if (!customer) throw notFound('Customer');

    // Credit control: outstanding receivables + this order must stay within the limit.
    if (customer.creditLimit > 0) {
      const outstanding = (await db.salesInvoice.aggregate({ where: { customerId: customer.id }, _sum: { balanceAmount: true } }))._sum.balanceAmount ?? 0;
      const exposure = outstanding + q.grandTotal - body.advancePaymentAmount;
      if (exposure > customer.creditLimit) {
        throw badRequest(`Credit limit exceeded for ${customer.companyName}: exposure ${inr(round2(exposure))} vs limit ${inr(customer.creditLimit)}. Collect an advance or raise the limit.`);
      }
    }

    const quote = await db.quotation.update({ where: { id: q.id }, data: { commercialStatus: 'ACCEPTED' }, include: { items: true } });
    if (q.enquiryId) await db.enquiry.updateMany({ where: { id: q.enquiryId }, data: { status: 'CONVERTED' } });
    const orderCode = await nextCode(db, 'SO');
    let order = await db.salesOrder.create({
      data: {
        orderCode,
        customerId: customer.id,
        customerName: customer.companyName,
        quotationId: q.id,
        createdByUserId: actor(req),
        orderDate: today(),
        expectedDeliveryDate: body.expectedDeliveryDate ?? addDays(20),
        billingAddress: customer.billingAddress,
        shippingAddress: customer.shippingAddress || customer.billingAddress,
        subtotal: round2(q.subtotal - q.discountTotal),
        taxTotal: q.taxTotal,
        grandTotal: q.grandTotal,
        status: 'APPROVED',
        items: {
          create: q.items.map(i => {
            const orderedQty = Math.round(i.quantity);
            // Unit price net of line discount so invoices match the quotation.
            const netUnit = orderedQty > 0 ? round2((i.lineTotal - i.taxAmount) / orderedQty) : i.unitPrice;
            return {
              productId: i.productId,
              productName: i.productName,
              sku: i.sku,
              orderedQty,
              shortageQty: orderedQty,
              unitPrice: netUnit,
              taxRate: i.taxRate,
              taxAmount: i.taxAmount,
              lineTotal: i.lineTotal,
            };
          }),
        },
      },
      include: orderInclude,
    });
    await logActivity(db, { entityType: 'SALES_ORDER', entityId: order.id, userId: actor(req), action: 'SALES_ORDER_CREATED', notes: `Sales Order ${orderCode} generated from Quotation ${q.quotationCode}` });

    if (body.advancePaymentAmount > 0) {
      const r = await recordOrderPayment(db, {
        salesOrderId: order.id,
        amountPaid: body.advancePaymentAmount,
        paymentDate: body.paymentDate ?? today(),
        paymentMode: body.paymentMode,
        transactionReference: body.transactionReference ?? '',
        bankAccount: body.bankAccount,
        userId: actor(req),
      });
      order = r.order as typeof order;
    }
    if ((await getSettings(db)).autoStockCheckOnApproval) {
      order = (await runStockCheck(db, order.id, actor(req))).order;
    }
    return { quote, order };
  });
  res.json(result);
}));

// ───────────────────────────── Sales orders ──────────────────────────

salesRouter.get('/sales-orders', read, ah(async (_req, res) => {
  res.json(await prisma.salesOrder.findMany({ include: orderInclude, orderBy: { createdAt: 'desc' } }));
}));

salesRouter.get('/sales-orders/:id', read, ah(async (req, res) => {
  const order = await loadOrder(prisma as unknown as Db, req.params.id);
  const [customer, quotation] = await Promise.all([
    prisma.customer.findUnique({ where: { id: order.customerId } }),
    order.quotationId ? prisma.quotation.findUnique({ where: { id: order.quotationId }, include: { items: true } }) : null,
  ]);
  const enquiry = quotation?.enquiryId ? await prisma.enquiry.findUnique({ where: { id: quotation.enquiryId }, include: { items: true } }) : null;
  const lead = enquiry?.leadId ? await prisma.lead.findUnique({ where: { id: enquiry.leadId } }) : null;
  const purchaseOrders = await prisma.purchaseOrder.findMany({ where: { items: { some: { salesOrderId: order.id } } }, include: { items: true } });
  const invoices = await prisma.salesInvoice.findMany({ where: { salesOrderId: order.id }, include: { items: true } });
  const relatedIds = [order.id, quotation?.id, lead?.id, enquiry?.id].filter(Boolean) as string[];
  const [allocations, indents, goodsReceipts, dispatches, execution, payments, approvals, activity] = await Promise.all([
    prisma.stockAllocation.findMany({ where: { salesOrderId: order.id } }),
    prisma.purchaseIndent.findMany({ where: { salesOrderId: order.id }, include: { items: true } }),
    prisma.goodsReceipt.findMany({ where: { purchaseOrderId: { in: purchaseOrders.map(p => p.id) } }, include: { items: true } }),
    prisma.dispatch.findMany({ where: { salesOrderId: order.id }, include: { items: true } }),
    prisma.orderExecution.findUnique({ where: { salesOrderId: order.id } }),
    prisma.payment.findMany({ where: { salesOrderId: order.id } }),
    prisma.approvalRequest.findMany({ where: { documentId: { in: relatedIds } } }),
    prisma.activityLog.findMany({ where: { entityId: { in: relatedIds } }, orderBy: { timestamp: 'desc' } }),
  ]);
  res.json({
    order,
    customer,
    lineage: { lead, enquiry, quotation, order },
    allocations,
    indents,
    purchaseOrders,
    goodsReceipts,
    dispatches,
    execution,
    invoices,
    payments,
    approvals,
    activity,
  });
}));

salesRouter.post('/sales-orders/:id/approve', requirePermission('sales:approve'), ah(async (req, res) => {
  const result = await tx(async db => {
    const order = await loadOrder(db, req.params.id);
    if (!['DRAFT', 'PENDING_APPROVAL'].includes(order.status)) {
      // Already approved: just re-run the stock check.
      const check = await runStockCheck(db, order.id, actor(req));
      return { order: check.order, checkResult: check };
    }
    await db.salesOrder.update({ where: { id: order.id }, data: { status: 'APPROVED' } });
    const check = await runStockCheck(db, order.id, actor(req));
    return { order: check.order, checkResult: check };
  });
  res.json(result);
}));

const allocWrite = requirePermission('inventory:write', 'sales:approve');

salesRouter.post('/sales-orders/:id/check-stock', allocWrite, ah(async (req, res) => {
  res.json(await tx(db => runStockCheck(db, req.params.id, actor(req))));
}));

salesRouter.post('/sales-orders/:id/manual-allocate', allocWrite, ah(async (req, res) => {
  const body = parseBody(
    z.object({ salesOrderItemId: id, allocations: z.array(z.object({ warehouseId: id, quantity: z.coerce.number().int().min(0) })).min(1) }),
    req,
  );
  res.json(await tx(db => manualAllocate(db, req.params.id, body.salesOrderItemId, body.allocations, actor(req))));
}));

salesRouter.post('/sales-orders/:id/auto-allocate', allocWrite, ah(async (req, res) => {
  res.json(await tx(db => autoAllocate(db, req.params.id, actor(req))));
}));

salesRouter.post('/sales-orders/:id/release-allocation', allocWrite, ah(async (req, res) => {
  res.json(await tx(db => releaseAllocation(db, req.params.id, actor(req))));
}));

salesRouter.post('/sales-orders/:id/cancel', requirePermission('sales:approve'), ah(async (req, res) => {
  const body = parseBody(z.object({ reason: z.string().trim().min(3, 'Give a reason') }), req);
  const order = await tx(async db => {
    const o = await loadOrder(db, req.params.id);
    if (o.items.some(i => i.dispatchedQty > 0)) throw badRequest('Goods have already been dispatched; raise a sales return instead');
    if (['CANCELLED', 'COMPLETED', 'INVOICED'].includes(o.status)) throw badRequest(`Cannot cancel an order in status ${o.status}`);
    await releaseAllocation(db, o.id, actor(req));
    await db.purchaseIndent.updateMany({ where: { salesOrderId: o.id, status: { in: ['DRAFT', 'APPROVED'] } }, data: { status: 'CANCELLED' } });
    const order = await db.salesOrder.update({ where: { id: o.id }, data: { status: 'CANCELLED' }, include: orderInclude });
    await logActivity(db, { entityType: 'SALES_ORDER', entityId: o.id, userId: actor(req), action: 'SALES_ORDER_CANCELLED', notes: `Cancelled ${o.orderCode}: ${body.reason}` });
    return order;
  });
  res.json(order);
}));

const paymentSchema = z.object({
  amountPaid: z.coerce.number().positive(),
  paymentDate: date.optional(),
  paymentMode: paymentMode.default('NEFT'),
  transactionReference: z.string().trim().default(''),
  bankAccount: optStr,
  notes: optStr,
});

salesRouter.post('/sales-orders/:id/advance-payment', requirePermission('finance:write', 'sales:write'), ah(async (req, res) => {
  const body = parseBody(paymentSchema, req);
  const result = await tx(db => recordOrderPayment(db, { ...body, paymentDate: body.paymentDate ?? today(), salesOrderId: req.params.id, userId: actor(req) }));
  res.status(201).json(result);
}));

export { paymentSchema, posQty };
