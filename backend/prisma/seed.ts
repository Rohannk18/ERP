/**
 * Seeds the database.
 *
 * - If a legacy JSON database exists (the old data/erp_database.json), every record in it
 *   is imported with its original ids, so links between documents keep working.
 * - Every user gets the password from SEED_PASSWORD (default: Welcome@123).
 *
 * Usage:  npm run db:seed                 (imports ./data/erp_database.json if present)
 *         npm run db:seed -- path/to.json (imports a specific file)
 * The seed refuses to run on a database that already has users unless FORCE_SEED=1.
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { ensureSystemAccounts } from '../src/services/ledger';

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD || 'Welcome@123';

type Legacy = Record<string, any>;

const s = (v: unknown, d = '') => (v === undefined || v === null ? d : String(v));
const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const dt = (v: unknown) => (v ? new Date(String(v)) : new Date());

function pick<T extends object>(obj: any, keys: (keyof T)[]): Partial<T> {
  const out: any = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/** Idempotent additions for newer modules; safe to run on an existing database. */
async function upgradeExisting() {
  await ensureSystemAccounts(prisma as any);
  if (!(await prisma.costCentre.count())) {
    await prisma.costCentre.createMany({ data: [{ code: 'HO', name: 'Head Office' }, { code: 'SALES', name: 'Sales & Marketing' }, { code: 'OPS', name: 'Operations' }] });
  }
  const hash = await bcrypt.hash(PASSWORD, 10);
  const extra = [
    { name: 'Kiran Patil', email: 'kiran.production@erp.local', role: 'PRODUCTION_MGR', department: 'Production' },
    { name: 'Meera Iyer', email: 'meera.service@erp.local', role: 'SERVICE_MGR', department: 'Service' },
    { name: 'Arjun Mehta', email: 'arjun.hr@erp.local', role: 'HR_MGR', department: 'Human Resources' },
  ];
  for (const u of extra) {
    if (!(await prisma.user.findUnique({ where: { email: u.email } }))) {
      await prisma.user.create({ data: { ...u, passwordHash: hash } });
      console.log(`   added ${u.role} user ${u.email}`);
    }
  }
}

async function main() {
  const existing = await prisma.user.count();
  if (existing > 0 && process.env.FORCE_SEED !== '1') {
    console.log(`Database already has ${existing} users; skipping the data import (set FORCE_SEED=1 to override).`);
    await upgradeExisting();
    return;
  }

  const candidates = [process.argv[2], path.resolve(__dirname, '../data/erp_database.json'), path.resolve(__dirname, 'legacy-seed.json')].filter(Boolean) as string[];
  const file = candidates.find(f => fs.existsSync(f));
  if (!file) throw new Error('No legacy JSON found to import. Pass a path: npm run db:seed -- <file>');
  const d: Legacy = JSON.parse(fs.readFileSync(file, 'utf-8'));
  console.log(`Importing legacy data from ${file}`);

  const hash = await bcrypt.hash(PASSWORD, 10);

  await prisma.$transaction(async db => {
    for (const u of d.users ?? []) {
      await db.user.create({ data: { id: u.id, name: s(u.name), email: s(u.email).toLowerCase(), role: s(u.role), department: s(u.department), avatarUrl: u.avatarUrl, passwordHash: hash } });
    }
    for (const c of d.customers ?? []) {
      await db.customer.create({
        data: {
          id: c.id, name: s(c.name), companyName: s(c.companyName), email: s(c.email), phone: s(c.phone), taxNumber: s(c.taxNumber),
          creditLimit: n(c.creditLimit), creditDays: n(c.creditDays, 30), billingAddress: s(c.billingAddress), shippingAddress: s(c.shippingAddress),
          tier: s(c.tier, 'STANDARD'), createdAt: dt(c.createdAt),
        },
      });
    }
    for (const v of d.vendors ?? []) {
      await db.vendor.create({
        data: {
          id: v.id, name: s(v.name), companyName: s(v.companyName), email: s(v.email), phone: s(v.phone), taxNumber: s(v.taxNumber),
          paymentTerms: s(v.paymentTerms, 'NET_30'), leadTimeDays: n(v.leadTimeDays, 7), performanceRating: n(v.performanceRating, 3),
          address: s(v.address), categories: v.categories ?? [], createdAt: dt(v.createdAt),
        },
      });
    }
    for (const w of d.warehouses ?? []) {
      await db.warehouse.create({ data: { id: w.id, code: s(w.code, w.id), name: s(w.name), location: s(w.location), address: s(w.address), managerId: w.managerId, status: s(w.status, 'ACTIVE') } });
    }
    for (const p of d.products ?? []) {
      await db.product.create({
        data: {
          id: p.id, sku: s(p.sku, p.id), name: s(p.name), category: s(p.category, 'General'), uom: s(p.uom, 'NOS'), description: s(p.description),
          standardPrice: n(p.standardPrice), costPrice: n(p.costPrice), taxRate: n(p.taxRate, 18), reorderLevel: n(p.reorderLevel),
          minStock: n(p.minStock), maxStock: n(p.maxStock), defaultVendorId: p.defaultVendorId, defaultWarehouseId: p.defaultWarehouseId, createdAt: dt(p.createdAt),
        },
      });
    }
    for (const r of d.inventory ?? []) {
      await db.inventoryRecord.create({ data: { id: r.id, productId: r.productId, warehouseId: r.warehouseId, physicalStock: n(r.physicalStock), reservedStock: n(r.reservedStock), allocatedStock: n(r.allocatedStock) } });
    }
    for (const m of d.stockMovements ?? []) {
      await db.stockMovement.create({
        data: { id: m.id, timestamp: dt(m.timestamp), productId: m.productId, warehouseId: m.warehouseId, movementType: s(m.movementType), quantity: n(m.quantity), referenceType: s(m.referenceType), referenceId: s(m.referenceId), userId: s(m.userId, 'system'), notes: s(m.notes) },
      });
    }
    for (const a of d.stockAllocations ?? []) {
      await db.stockAllocation.create({
        data: { id: a.id, salesOrderId: a.salesOrderId, salesOrderItemId: a.salesOrderItemId, productId: a.productId, warehouseId: a.warehouseId, warehouseName: a.warehouseName, allocatedQty: n(a.allocatedQty), status: s(a.status, 'ALLOCATED'), allocatedAt: dt(a.allocatedAt) },
      });
    }
    for (const l of d.leads ?? []) {
      await db.lead.create({
        data: {
          id: l.id, leadCode: s(l.leadCode), companyName: s(l.companyName), contactPerson: s(l.contactPerson), phone: s(l.phone), email: s(l.email), address: s(l.address),
          leadSource: s(l.leadSource), assignedUserId: s(l.assignedUserId), requirementSummary: s(l.requirementSummary), expectedValue: n(l.expectedValue),
          status: s(l.status, 'NEW'), convertedEnquiryId: l.convertedEnquiryId, notes: l.notes, createdAt: dt(l.createdAt),
        },
      });
    }
    for (const e of d.enquiries ?? []) {
      await db.enquiry.create({
        data: {
          id: e.id, enquiryCode: s(e.enquiryCode), customerId: s(e.customerId), customerName: e.customerName, leadId: e.leadId, assignedUserId: s(e.assignedUserId),
          enquiryDate: s(e.enquiryDate), requiredDeliveryDate: s(e.requiredDeliveryDate), status: s(e.status, 'SUBMITTED'), remarks: s(e.remarks), createdAt: dt(e.createdAt),
          items: { create: (e.items ?? []).map((i: any) => ({ id: i.id, productId: i.productId, productName: i.productName, customDescription: s(i.customDescription), specifications: s(i.specifications), quantity: n(i.quantity, 1), unit: s(i.unit, 'NOS'), targetWarehouseId: i.targetWarehouseId })) },
        },
      });
    }
    for (const q of d.quotations ?? []) {
      await db.quotation.create({
        data: {
          ...pick<any>(q, ['id', 'quotationCode', 'versionNumber', 'isActiveVersion', 'customerId', 'customerName', 'customerEmail', 'customerPhone', 'customerAddress', 'enquiryId', 'leadId', 'quotationDate', 'validityDate', 'paymentTerms', 'deliveryTerms', 'warrantyTerms', 'commercialStatus', 'approvalStatus', 'revisionNote']),
          createdByUserId: s(q.createdByUserId, 'system'),
          subtotal: n(q.subtotal), discountTotal: n(q.discountTotal), taxTotal: n(q.taxTotal), grandTotal: n(q.grandTotal), createdAt: dt(q.createdAt),
          items: {
            create: (q.items ?? []).map((i: any) => ({
              id: i.id, productId: s(i.productId), productName: s(i.productName), sku: s(i.sku), description: s(i.description), quantity: n(i.quantity, 1), unitPrice: n(i.unitPrice),
              discountPercentage: n(i.discountPercentage), discountAmount: n(i.discountAmount), taxRate: n(i.taxRate, 18), taxAmount: n(i.taxAmount), lineTotal: n(i.lineTotal),
            })),
          },
        } as any,
      });
    }
    for (const o of d.salesOrders ?? []) {
      await db.salesOrder.create({
        data: {
          id: o.id, orderCode: s(o.orderCode), customerId: s(o.customerId), customerName: o.customerName, quotationId: o.quotationId, createdByUserId: s(o.createdByUserId, 'system'),
          orderDate: s(o.orderDate), expectedDeliveryDate: s(o.expectedDeliveryDate), billingAddress: s(o.billingAddress), shippingAddress: s(o.shippingAddress),
          subtotal: n(o.subtotal), taxTotal: n(o.taxTotal), grandTotal: n(o.grandTotal), status: s(o.status, 'DRAFT'), allocationProgress: n(o.allocationProgress),
          dispatchProgress: n(o.dispatchProgress), paymentStatus: s(o.paymentStatus, 'UNPAID'), createdAt: dt(o.createdAt),
          items: {
            create: (o.items ?? []).map((i: any) => ({
              id: i.id, productId: s(i.productId), productName: s(i.productName), sku: s(i.sku), orderedQty: n(i.orderedQty), reservedQty: n(i.reservedQty), allocatedQty: n(i.allocatedQty),
              shortageQty: n(i.shortageQty), dispatchedQty: n(i.dispatchedQty), invoicedQty: n(i.invoicedQty), unitPrice: n(i.unitPrice), taxRate: n(i.taxRate, 18),
              taxAmount: n(i.taxAmount), lineTotal: n(i.lineTotal), itemStatus: s(i.itemStatus, 'PENDING'),
            })),
          },
        },
      });
    }
    for (const ind of d.purchaseIndents ?? []) {
      await db.purchaseIndent.create({
        data: {
          id: ind.id, indentCode: s(ind.indentCode), salesOrderId: ind.salesOrderId, status: s(ind.status, 'DRAFT'), createdByUserId: s(ind.createdByUserId, 'system'), createdAt: dt(ind.createdAt),
          items: {
            create: (ind.items ?? []).map((i: any) => ({
              id: i.id, salesOrderId: i.salesOrderId, salesOrderItemId: i.salesOrderItemId, productId: s(i.productId), productName: s(i.productName), sku: s(i.sku),
              requiredQty: n(i.requiredQty), availableQty: n(i.availableQty), shortageQty: n(i.shortageQty), targetWarehouseId: s(i.targetWarehouseId),
              targetWarehouseName: i.targetWarehouseName, requiredDate: s(i.requiredDate), assignedVendorId: i.assignedVendorId, status: s(i.status, 'PENDING'),
            })),
          },
        },
      });
    }
    for (const po of d.purchaseOrders ?? []) {
      await db.purchaseOrder.create({
        data: {
          id: po.id, poCode: s(po.poCode), vendorId: s(po.vendorId), vendorName: po.vendorName, receivingWarehouseId: s(po.receivingWarehouseId), receivingWarehouseName: po.receivingWarehouseName,
          createdByUserId: s(po.createdByUserId, 'system'), orderDate: s(po.orderDate), expectedDeliveryDate: s(po.expectedDeliveryDate), subtotal: n(po.subtotal), taxTotal: n(po.taxTotal),
          grandTotal: n(po.grandTotal), status: s(po.status, 'DRAFT'), paymentTerms: s(po.paymentTerms, 'NET_30'), createdAt: dt(po.createdAt),
          items: {
            create: (po.items ?? []).map((i: any) => ({
              id: i.id, purchaseIndentItemId: i.purchaseIndentItemId, salesOrderId: i.salesOrderId, salesOrderItemId: i.salesOrderItemId, productId: s(i.productId),
              productName: s(i.productName), sku: s(i.sku), orderedQty: n(i.orderedQty), receivedQty: n(i.receivedQty), acceptedQty: n(i.acceptedQty), rejectedQty: n(i.rejectedQty),
              unitRate: n(i.unitRate), taxRate: n(i.taxRate, 18), lineTotal: n(i.lineTotal),
            })),
          },
        },
      });
    }
    for (const g of d.goodsReceipts ?? []) {
      await db.goodsReceipt.create({
        data: {
          id: g.id, grnCode: s(g.grnCode), purchaseOrderId: s(g.purchaseOrderId), poCode: g.poCode, vendorId: s(g.vendorId), vendorName: g.vendorName, warehouseId: s(g.warehouseId),
          warehouseName: g.warehouseName, receivedByUserId: s(g.receivedByUserId, 'system'), vendorChallanNumber: s(g.vendorChallanNumber), vendorChallanDate: s(g.vendorChallanDate),
          transporterName: g.transporterName, vehicleNumber: g.vehicleNumber, receiptDate: dt(g.receiptDate), status: s(g.status, 'CONFIRMED'), remarks: g.remarks,
          items: {
            create: (g.items ?? []).map((i: any) => ({
              id: i.id, purchaseOrderItemId: s(i.purchaseOrderItemId), productId: s(i.productId), productName: s(i.productName), sku: s(i.sku), receivedQty: n(i.receivedQty),
              acceptedQty: n(i.acceptedQty), rejectedQty: n(i.rejectedQty), rejectionReason: i.rejectionReason, batchLotNumber: i.batchLotNumber, storageBin: i.storageBin,
            })),
          },
        },
      });
    }
    for (const x of d.dispatches ?? []) {
      await db.dispatch.create({
        data: {
          id: x.id, dispatchCode: s(x.dispatchCode), salesOrderId: s(x.salesOrderId), orderCode: x.orderCode, warehouseId: s(x.warehouseId), warehouseName: x.warehouseName,
          customerId: s(x.customerId), customerName: x.customerName, dispatchedByUserId: s(x.dispatchedByUserId, 'system'), dispatchDate: dt(x.dispatchDate),
          shippingAddress: s(x.shippingAddress), transporterName: s(x.transporterName), trackingNumber: s(x.trackingNumber), vehicleNumber: s(x.vehicleNumber), driverPhone: x.driverPhone,
          status: s(x.status, 'DISPATCHED'),
          items: { create: (x.items ?? []).map((i: any) => ({ id: i.id, salesOrderItemId: s(i.salesOrderItemId), productId: s(i.productId), productName: s(i.productName), sku: s(i.sku), dispatchedQty: n(i.dispatchedQty) })) },
        },
      });
    }
    for (const e of d.orderExecutions ?? []) {
      await db.orderExecution.create({
        data: {
          id: e.id, executionCode: s(e.executionCode), salesOrderId: s(e.salesOrderId), executionType: s(e.executionType, 'DELIVERY_INSTALLATION'), assignedTechnicianId: e.assignedTechnicianId,
          status: s(e.status, 'NOT_STARTED'), siteDeliveryConfirmed: !!e.siteDeliveryConfirmed, installationCompleted: !!e.installationCompleted, testingVerified: !!e.testingVerified,
          customerSignoffDocUrl: e.customerSignoffDocUrl, executionNotes: e.executionNotes, completedAt: e.completedAt ? dt(e.completedAt) : null, createdAt: dt(e.createdAt),
        },
      });
    }
    for (const inv of d.salesInvoices ?? []) {
      await db.salesInvoice.create({
        data: {
          id: inv.id, invoiceCode: s(inv.invoiceCode), salesOrderId: s(inv.salesOrderId), orderCode: inv.orderCode, customerId: s(inv.customerId), customerName: inv.customerName,
          dispatchId: inv.dispatchId, invoiceDate: s(inv.invoiceDate), dueDate: s(inv.dueDate), subtotal: n(inv.subtotal), taxTotal: n(inv.taxTotal), grandTotal: n(inv.grandTotal),
          paidAmount: n(inv.paidAmount), balanceAmount: n(inv.balanceAmount), status: s(inv.status, 'ISSUED'), paymentTerms: s(inv.paymentTerms), createdAt: dt(inv.createdAt),
          items: {
            create: (inv.items ?? []).map((i: any) => ({
              id: i.id, productId: s(i.productId), productName: s(i.productName), sku: s(i.sku), description: s(i.description), quantity: n(i.quantity), unitPrice: n(i.unitPrice),
              taxRate: n(i.taxRate, 18), taxAmount: n(i.taxAmount), lineTotal: n(i.lineTotal),
            })),
          },
        },
      });
    }
    const invoiceIds = new Set((d.salesInvoices ?? []).map((i: any) => i.id));
    const invoiceOrder = new Map((d.salesInvoices ?? []).map((i: any) => [i.id, i.salesOrderId]));
    for (const p of d.payments ?? []) {
      const ref = s(p.salesInvoiceId);
      const isInvoice = invoiceIds.has(ref);
      const orderId = isInvoice ? invoiceOrder.get(ref) : ref.replace(/^adv-order-/, '').replace(/^ord-/, '') || undefined;
      await db.payment.create({
        data: {
          id: p.id, paymentCode: s(p.paymentCode), salesInvoiceId: isInvoice ? ref : null, salesOrderId: orderId as string | undefined, customerId: s(p.customerId),
          amountPaid: n(p.amountPaid), paymentDate: s(p.paymentDate), paymentMode: s(p.paymentMode, 'NEFT'), transactionReference: s(p.transactionReference),
          bankAccount: p.bankAccount, notes: p.notes, createdAt: dt(p.createdAt),
        },
      });
    }
    // Only historical/opening ledger lines; live lines are derived from invoices and payments.
    const paymentCodes = new Set((d.payments ?? []).map((p: any) => p.paymentCode));
    const invoiceCodes = new Set((d.salesInvoices ?? []).map((i: any) => i.invoiceCode));
    for (const l of d.customerLedgers ?? []) {
      if (paymentCodes.has(l.documentCode) || invoiceCodes.has(l.documentCode)) continue;
      await db.customerLedgerEntry.create({
        data: { id: l.id, customerId: s(l.customerId), date: s(l.date), type: s(l.type), documentCode: s(l.documentCode), description: s(l.description), debit: n(l.debit), credit: n(l.credit), balance: n(l.balance) },
      });
    }
    for (const r of d.approvalRules ?? []) {
      await db.approvalRule.create({
        data: { id: r.id, documentType: s(r.documentType), name: s(r.name), minAmount: n(r.minAmount), maxDiscountPercentage: n(r.maxDiscountPercentage, 100), requiredRole: s(r.requiredRole), stepOrder: n(r.stepOrder, 1), isActive: r.isActive !== false },
      });
    }
    for (const r of d.approvalRequests ?? []) {
      await db.approvalRequest.create({
        data: {
          id: r.id, documentType: s(r.documentType), documentId: s(r.documentId), documentCode: s(r.documentCode), requestedByUserId: s(r.requestedByUserId, 'system'),
          assignedRole: s(r.assignedRole), assignedUserId: r.assignedUserId, status: s(r.status, 'PENDING'), comments: r.comments, actionedAt: r.actionedAt ? dt(r.actionedAt) : null, createdAt: dt(r.createdAt),
        },
      });
    }
    for (const a of d.activityLogs ?? []) {
      await db.activityLog.create({
        data: { id: a.id, timestamp: dt(a.timestamp), entityType: s(a.entityType), entityId: s(a.entityId), userId: s(a.userId, 'system'), action: s(a.action), oldValues: a.oldValues ?? undefined, newValues: a.newValues ?? undefined, notes: a.notes },
      });
    }
    for (const x of d.notifications ?? []) {
      await db.notification.create({ data: { id: x.id, userId: s(x.userId), title: s(x.title), message: s(x.message), linkUrl: x.linkUrl, isRead: !!x.isRead, createdAt: dt(x.createdAt) } });
    }
    const st = d.settings ?? {};
    await db.systemSettings.create({
      data: {
        id: 1,
        ...pick<any>(st, ['invoiceTrigger', 'allocationStrategy', 'autoStockCheckOnApproval', 'autoIndentOnShortage', 'autoAllocateOnGRN', 'allowPartialDispatch']),
      },
    });

    // Document numbering continues from the highest number already used.
    const codes: string[] = [
      ...(d.leads ?? []).map((x: any) => x.leadCode), ...(d.enquiries ?? []).map((x: any) => x.enquiryCode), ...(d.quotations ?? []).map((x: any) => x.quotationCode),
      ...(d.salesOrders ?? []).map((x: any) => x.orderCode), ...(d.purchaseIndents ?? []).map((x: any) => x.indentCode), ...(d.purchaseOrders ?? []).map((x: any) => x.poCode),
      ...(d.goodsReceipts ?? []).map((x: any) => x.grnCode), ...(d.dispatches ?? []).map((x: any) => x.dispatchCode), ...(d.orderExecutions ?? []).map((x: any) => x.executionCode),
      ...(d.salesInvoices ?? []).map((x: any) => x.invoiceCode), ...(d.payments ?? []).map((x: any) => x.paymentCode),
    ];
    const max = new Map<string, number>();
    for (const c of codes) {
      const m = /^([A-Z]+)-(\d{4})-(\d+)$/.exec(String(c));
      if (!m) continue;
      const key = `${m[1]}|${m[2]}`;
      max.set(key, Math.max(max.get(key) ?? 0, Number(m[3])));
    }
    const year = new Date().getFullYear();
    for (const [prefix, value] of Object.entries<number>(d.counters ?? {})) {
      const key = `${prefix}|${year}`;
      max.set(key, Math.max(max.get(key) ?? 0, value));
    }
    for (const [key, value] of max) {
      const [prefix, y] = key.split('|');
      await db.documentCounter.create({ data: { prefix, year: Number(y), value } });
    }
  }, { timeout: 120_000 });

  await upgradeExisting();

  const users = await prisma.user.findMany({ select: { email: true, role: true } });
  console.log(`✅ Imported. Sign in with any of these users and the password "${PASSWORD}":`);
  for (const u of users) console.log(`   ${u.role.padEnd(14)} ${u.email}`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
