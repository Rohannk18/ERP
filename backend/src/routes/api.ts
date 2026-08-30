import { Router, Request, Response } from 'express';
import { db } from '../store/database';
import { stockCheckEngine } from '../engines/StockCheckEngine';
import { allocationEngine } from '../engines/AllocationEngine';
import { procurementEngine } from '../engines/ProcurementEngine';
import { fulfilmentEngine } from '../engines/FulfilmentEngine';
import { orderExecutionEngine } from '../engines/OrderExecutionEngine';
import { invoiceEngine } from '../engines/InvoiceEngine';
import { approvalEngine } from '../engines/ApprovalEngine';
import { Lead, Enquiry, Quotation, SalesOrder, QuotationItem, Product } from '../types';

export const apiRouter = Router();

// Auto-save database to disk on any modifying request
apiRouter.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        db.save();
      }
    });
  }
  next();
});

// ==========================================
// 1. Auth & Master Data
// ==========================================
apiRouter.get('/users', (req: Request, res: Response) => {
  res.json(db.users);
});

apiRouter.get('/customers', (req: Request, res: Response) => {
  res.json(db.customers);
});

apiRouter.post('/customers', (req: Request, res: Response) => {
  const customer = {
    id: `cust-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...req.body,
  };
  db.customers.unshift(customer);
  res.status(201).json(customer);
});

apiRouter.get('/customers/:id/ledger', (req: Request, res: Response) => {
  const customer = db.customers.find(c => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const invoices = db.salesInvoices.filter(inv => inv.customerId === customer.id);
  const payments = db.payments.filter(pay => pay.customerId === customer.id);

  // Generate real-time ledger entries from invoices and payments
  let runningBalance = 0;
  const ledgerEntries = [];

  // Invoices (Debit)
  for (const inv of invoices) {
    runningBalance += inv.grandTotal;
    ledgerEntries.push({
      id: `leg-inv-${inv.id}`,
      customerId: customer.id,
      date: inv.invoiceDate,
      type: 'INVOICE',
      documentCode: inv.invoiceCode,
      description: `Tax Invoice for Sales Order ${inv.orderCode || ''}`,
      debit: inv.grandTotal,
      credit: 0,
      balance: runningBalance,
    });
  }

  // Payments (Credit)
  for (const pay of payments) {
    runningBalance -= pay.amountPaid;
    ledgerEntries.push({
      id: `leg-pay-${pay.id}`,
      customerId: customer.id,
      date: pay.paymentDate,
      type: 'PAYMENT',
      documentCode: pay.paymentCode,
      description: `Payment received via ${pay.paymentMode} (Ref: ${pay.transactionReference})`,
      debit: 0,
      credit: pay.amountPaid,
      balance: runningBalance,
    });
  }

  // Add historical seed entries if present
  const seedEntries = db.customerLedgers.filter(c => c.customerId === customer.id);

  res.json({
    customer,
    totalBilled: invoices.reduce((s, inv) => s + inv.grandTotal, 0),
    totalPaid: payments.reduce((s, p) => s + p.amountPaid, 0),
    currentBalance: runningBalance,
    entries: [...seedEntries, ...ledgerEntries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
  });
});

apiRouter.get('/vendors', (req: Request, res: Response) => {
  res.json(db.vendors);
});

apiRouter.post('/vendors', (req: Request, res: Response) => {
  const vendor = {
    id: `ven-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...req.body,
  };
  db.vendors.unshift(vendor);
  res.status(201).json(vendor);
});

apiRouter.get('/warehouses', (req: Request, res: Response) => {
  res.json(db.warehouses);
});

apiRouter.get('/products', (req: Request, res: Response) => {
  res.json(db.products);
});

// Admin Add Product Endpoint
apiRouter.post('/products', (req: Request, res: Response) => {
  const { name, sku, category, uom = 'NOS', description, standardPrice, costPrice, taxRate = 18, reorderLevel = 10, initialStock = 20 } = req.body;

  const product: Product = {
    id: `prd-${Date.now()}`,
    sku: sku || `PRD-${category?.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`,
    name,
    category: category || 'Electronics',
    uom,
    description: description || name,
    standardPrice: Number(standardPrice) || 1000,
    costPrice: Number(costPrice) || Math.round(Number(standardPrice) * 0.8),
    taxRate: Number(taxRate) || 18,
    reorderLevel: Number(reorderLevel) || 10,
    minStock: 2,
    maxStock: 500,
    defaultWarehouseId: 'wh-1',
    createdAt: new Date().toISOString(),
  };

  db.products.unshift(product);

  // Initialize stock across warehouses
  const numStock = Number(initialStock) || 10;
  db.warehouses.forEach((wh, idx) => {
    db.inventory.push({
      id: `inv-${product.id}-${wh.id}`,
      productId: product.id,
      warehouseId: wh.id,
      physicalStock: idx === 0 ? numStock : Math.floor(numStock / 2),
      reservedStock: 0,
      allocatedStock: 0,
      updatedAt: new Date().toISOString(),
    });
  });

  db.logActivity('PRODUCT' as any, product.id, req.body.userId || 'usr-1', 'PRODUCT_CREATED', null, product, `Admin added product ${product.name} (${product.sku}) with ${numStock} initial units.`);

  res.status(201).json(product);
});

// ==========================================
// 2. Module 1: Leads Management
// ==========================================
apiRouter.get('/leads', (req: Request, res: Response) => {
  res.json(db.leads);
});

apiRouter.post('/leads', (req: Request, res: Response) => {
  const leadCode = db.generateCode('LD');
  const newLead: Lead = {
    id: `ld-${Date.now()}`,
    leadCode,
    status: 'NEW',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...req.body,
  };
  db.leads.unshift(newLead);
  db.logActivity('LEAD', newLead.id, req.body.assignedUserId || 'usr-2', 'LEAD_CREATED', null, newLead, `Lead ${leadCode} created`);
  res.status(201).json(newLead);
});

apiRouter.put('/leads/:id', (req: Request, res: Response) => {
  const lead = db.leads.find(l => l.id === req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });

  Object.assign(lead, req.body, { updatedAt: new Date().toISOString() });
  db.logActivity('LEAD', lead.id, 'usr-2', 'LEAD_UPDATED', null, lead, `Lead ${lead.leadCode} updated`);
  res.json(lead);
});

apiRouter.post('/leads/:id/convert', (req: Request, res: Response) => {
  const lead = db.leads.find(l => l.id === req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });

  // 1. Create or link customer
  let customer = db.customers.find(c => c.companyName.toLowerCase() === lead.companyName.toLowerCase());
  if (!customer) {
    customer = {
      id: `cust-${Date.now()}`,
      name: lead.contactPerson,
      companyName: lead.companyName,
      email: lead.email,
      phone: lead.phone,
      taxNumber: '27AABC9999Z1Z0',
      creditLimit: 2000000,
      creditDays: 30,
      billingAddress: lead.address || 'Address provided on lead',
      shippingAddress: lead.address || 'Address provided on lead',
      tier: 'STANDARD',
      createdAt: new Date().toISOString(),
    };
    db.customers.unshift(customer);
  }

  // 2. Create Enquiry
  const enquiryCode = db.generateCode('ENQ');
  const enquiry: Enquiry = {
    id: `enq-${Date.now()}`,
    enquiryCode,
    customerId: customer.id,
    customerName: customer.companyName,
    leadId: lead.id,
    assignedUserId: lead.assignedUserId || 'usr-2',
    enquiryDate: new Date().toISOString().split('T')[0],
    requiredDeliveryDate: req.body.requiredDeliveryDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    status: 'SUBMITTED',
    remarks: `Converted from Lead ${lead.leadCode}. Summary: ${lead.requirementSummary}`,
    items: req.body.items || [
      {
        id: `enq-item-${Date.now()}`,
        productId: db.products[0]?.id,
        productName: db.products[0]?.name,
        customDescription: lead.requirementSummary,
        specifications: 'Standard specifications',
        quantity: 5,
        unit: 'NOS',
        targetWarehouseId: db.warehouses[0]?.id,
      }
    ],
    createdAt: new Date().toISOString(),
  };
  db.enquiries.unshift(enquiry);

  lead.status = 'CONVERTED';
  lead.convertedEnquiryId = enquiry.id;
  lead.updatedAt = new Date().toISOString();

  db.logActivity('LEAD', lead.id, 'usr-2', 'LEAD_CONVERTED', null, { enquiryCode }, `Converted lead ${lead.leadCode} to enquiry ${enquiryCode}`);

  res.json({ lead, enquiry, customer });
});

// ==========================================
// 3. Module 2: Enquiry Management
// ==========================================
apiRouter.get('/enquiries', (req: Request, res: Response) => {
  res.json(db.enquiries);
});

apiRouter.post('/enquiries', (req: Request, res: Response) => {
  const enquiryCode = db.generateCode('ENQ');
  const customer = db.customers.find(c => c.id === req.body.customerId);

  const newEnquiry: Enquiry = {
    id: `enq-${Date.now()}`,
    enquiryCode,
    customerName: customer?.companyName,
    status: 'SUBMITTED',
    createdAt: new Date().toISOString(),
    ...req.body,
  };
  db.enquiries.unshift(newEnquiry);
  db.logActivity('ENQUIRY', newEnquiry.id, req.body.assignedUserId || 'usr-2', 'ENQUIRY_CREATED', null, newEnquiry, `Enquiry ${enquiryCode} created`);
  res.status(201).json(newEnquiry);
});

// ==========================================
// 4. Module 3: Quotation Management & Version Revisions
// ==========================================
apiRouter.get('/quotations', (req: Request, res: Response) => {
  res.json(db.quotations);
});

apiRouter.post('/quotations', (req: Request, res: Response) => {
  const quotationCode = db.generateCode('QT');
  const customer = db.customers.find(c => c.id === req.body.customerId);

  const items: QuotationItem[] = (req.body.items || []).map((it: any) => {
    const qty = Number(it.quantity) || 1;
    const price = Number(it.unitPrice) || 0;
    const discountPct = Number(it.discountPercentage) || 0;
    const taxRate = Number(it.taxRate) || 18;
    const discountAmt = (qty * price * discountPct) / 100;
    const subtotal = qty * price - discountAmt;
    const taxAmt = (subtotal * taxRate) / 100;
    const lineTotal = subtotal + taxAmt;

    return {
      id: `qt-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      productId: it.productId,
      productName: it.productName,
      sku: it.sku || 'SKU-GEN',
      description: it.description || it.productName,
      quantity: qty,
      unitPrice: price,
      discountPercentage: discountPct,
      discountAmount: discountAmt,
      taxRate,
      taxAmount: taxAmt,
      lineTotal,
    };
  });

  const subtotal = items.reduce((s, it) => s + (it.quantity * it.unitPrice), 0);
  const discountTotal = items.reduce((s, it) => s + it.discountAmount, 0);
  const taxTotal = items.reduce((s, it) => s + it.taxAmount, 0);
  const grandTotal = subtotal - discountTotal + taxTotal;

  const quote: Quotation = {
    id: `qt-${Date.now()}`,
    quotationCode,
    versionNumber: 1,
    isActiveVersion: true,
    customerId: req.body.customerId,
    customerName: customer?.companyName || req.body.customerName,
    customerEmail: customer?.email || req.body.customerEmail,
    customerPhone: customer?.phone || req.body.customerPhone,
    customerAddress: customer?.billingAddress || req.body.customerAddress,
    enquiryId: req.body.enquiryId,
    leadId: req.body.leadId,
    createdByUserId: req.body.createdByUserId || 'usr-2',
    quotationDate: req.body.quotationDate || new Date().toISOString().split('T')[0],
    validityDate: req.body.validityDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    subtotal,
    discountTotal,
    taxTotal,
    grandTotal,
    paymentTerms: req.body.paymentTerms || '30_DAYS_NET',
    deliveryTerms: req.body.deliveryTerms || 'FOR_DESTINATION',
    warrantyTerms: req.body.warrantyTerms || '1 Year Standard Comprehensive Warranty',
    commercialStatus: 'DRAFT',
    approvalStatus: 'NOT_REQUIRED',
    items,
    createdAt: new Date().toISOString(),
  };

  db.quotations.unshift(quote);

  if (quote.enquiryId) {
    const enq = db.enquiries.find(e => e.id === quote.enquiryId);
    if (enq) enq.status = 'QUOTATION_CREATED';
  }

  db.logActivity('QUOTATION', quote.id, quote.createdByUserId, 'QUOTATION_CREATED', null, quote, `Quotation ${quotationCode}-V1 created for ${quote.customerName}`);
  res.status(201).json(quote);
});

// Send Quotation to Customer (Email & PDF Dispatch)
apiRouter.post('/quotations/:id/send-email', (req: Request, res: Response) => {
  const quote = db.quotations.find(q => q.id === req.params.id);
  if (!quote) return res.status(404).json({ error: 'Quotation not found' });

  quote.commercialStatus = 'SENT_TO_CUSTOMER';

  db.logActivity('QUOTATION', quote.id, req.body.userId || 'usr-2', 'QUOTATION_SENT_TO_CUSTOMER', null, { email: quote.customerEmail }, `Formal Quotation ${quote.quotationCode}-V${quote.versionNumber} sent via email to ${quote.customerEmail || quote.customerName}`);

  db.sendNotification(
    'usr-3', // Sales Manager
    `Quotation Dispatched: ${quote.quotationCode}`,
    `PDF Quotation sent to ${quote.customerName} (Total: ₹${quote.grandTotal.toLocaleString()}).`,
    `/sales/quotations`
  );

  res.json({ success: true, quote });
});

// Quotation Revision Endpoint (PRD Sec 10)
apiRouter.post('/quotations/:id/revise', (req: Request, res: Response) => {
  const currentQuote = db.quotations.find(q => q.id === req.params.id);
  if (!currentQuote) return res.status(404).json({ error: 'Quotation not found' });

  currentQuote.isActiveVersion = false;
  currentQuote.commercialStatus = 'SUPERSEDED_REVISED';

  const newVersionNum = currentQuote.versionNumber + 1;
  const revisedQuote: Quotation = {
    ...currentQuote,
    id: `qt-${Date.now()}`,
    versionNumber: newVersionNum,
    isActiveVersion: true,
    commercialStatus: 'DRAFT',
    approvalStatus: 'NOT_REQUIRED',
    revisionNote: req.body.revisionNote || `Revised version V${newVersionNum}`,
    createdAt: new Date().toISOString(),
  };

  if (req.body.items) {
    revisedQuote.items = req.body.items.map((it: any) => {
      const qty = Number(it.quantity) || 1;
      const price = Number(it.unitPrice) || 0;
      const discountPct = Number(it.discountPercentage) || 0;
      const taxRate = Number(it.taxRate) || 18;
      const discountAmt = (qty * price * discountPct) / 100;
      const subtotal = qty * price - discountAmt;
      const taxAmt = (subtotal * taxRate) / 100;
      const lineTotal = subtotal + taxAmt;
      return { ...it, discountAmount: discountAmt, taxAmount: taxAmt, lineTotal };
    });
    revisedQuote.subtotal = revisedQuote.items.reduce((s, it) => s + (it.quantity * it.unitPrice), 0);
    revisedQuote.discountTotal = revisedQuote.items.reduce((s, it) => s + it.discountAmount, 0);
    revisedQuote.taxTotal = revisedQuote.items.reduce((s, it) => s + it.taxAmount, 0);
    revisedQuote.grandTotal = revisedQuote.subtotal - revisedQuote.discountTotal + revisedQuote.taxTotal;
  }

  db.quotations.unshift(revisedQuote);

  db.logActivity(
    'QUOTATION',
    revisedQuote.id,
    req.body.userId || 'usr-2',
    'QUOTATION_REVISION_CREATED',
    { oldVersion: currentQuote.versionNumber },
    { newVersion: newVersionNum, note: revisedQuote.revisionNote },
    `Created Revision V${newVersionNum} for Quotation ${currentQuote.quotationCode}`
  );

  res.status(201).json(revisedQuote);
});

// Quotation Submission / Approval
apiRouter.post('/quotations/:id/submit-approval', (req: Request, res: Response) => {
  const quote = db.quotations.find(q => q.id === req.params.id);
  if (!quote) return res.status(404).json({ error: 'Quotation not found' });

  const maxDiscount = Math.max(...quote.items.map(it => it.discountPercentage || 0));
  const evalResult = approvalEngine.evaluateDocument({
    documentType: 'QUOTATION',
    documentId: quote.id,
    documentCode: `${quote.quotationCode}-V${quote.versionNumber}`,
    amount: quote.grandTotal,
    discountPercentage: maxDiscount,
    userId: quote.createdByUserId,
  });

  if (evalResult.required) {
    quote.approvalStatus = 'PENDING';
    quote.commercialStatus = 'SUBMITTED';
  } else {
    quote.approvalStatus = 'APPROVED';
    quote.commercialStatus = 'SENT_TO_CUSTOMER';
  }

  res.json({ quote, approvalRequired: evalResult.required, request: evalResult.request });
});

// Quotation Customer Acceptance & Auto Sales Order Creation (PRD Sec 9)
apiRouter.post('/quotations/:id/accept', async (req: Request, res: Response) => {
  const quote = db.quotations.find(q => q.id === req.params.id);
  if (!quote) return res.status(404).json({ error: 'Quotation not found' });

  quote.commercialStatus = 'ACCEPTED';

  let order = db.salesOrders.find(so => so.quotationId === quote.id);
  if (!order) {
    const orderCode = db.generateCode('SO');
    let customer = db.customers.find(c => c.id === quote.customerId);
    if (!customer) {
      customer = {
        id: quote.customerId || `cust-${Date.now()}`,
        name: quote.customerName || 'Customer Contact',
        companyName: quote.customerName || 'Customer Company',
        email: quote.customerEmail || 'client@enterprise.com',
        phone: quote.customerPhone || '+91 98000 00000',
        taxNumber: '27AABC9999Z1Z0',
        creditLimit: 2000000,
        creditDays: 30,
        billingAddress: quote.customerAddress || 'Billing Address',
        shippingAddress: quote.customerAddress || 'Shipping Address',
        tier: 'STANDARD',
        createdAt: new Date().toISOString(),
      };
      db.customers.unshift(customer);
    }

    const orderItems = quote.items.map(it => ({
      id: `so-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      salesOrderId: '',
      productId: it.productId,
      productName: it.productName,
      sku: it.sku,
      orderedQty: it.quantity,
      reservedQty: 0,
      allocatedQty: 0,
      shortageQty: it.quantity,
      dispatchedQty: 0,
      invoicedQty: 0,
      unitPrice: it.unitPrice,
      taxRate: it.taxRate,
      taxAmount: it.taxAmount,
      lineTotal: it.lineTotal,
      itemStatus: 'PENDING' as const,
    }));

    const advanceAmount = Number(req.body.advancePaymentAmount) || 0;
    const paymentStatus = advanceAmount >= quote.grandTotal ? 'PAID' : advanceAmount > 0 ? 'PARTIAL' : 'UNPAID';

    order = {
      id: `so-${Date.now()}`,
      orderCode,
      customerId: customer.id,
      customerName: customer.companyName,
      quotationId: quote.id,
      createdByUserId: quote.createdByUserId,
      orderDate: new Date().toISOString().split('T')[0],
      expectedDeliveryDate: new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0],
      billingAddress: customer.billingAddress,
      shippingAddress: customer.shippingAddress,
      subtotal: quote.subtotal - quote.discountTotal,
      taxTotal: quote.taxTotal,
      grandTotal: quote.grandTotal,
      status: 'APPROVED',
      allocationProgress: 0,
      dispatchProgress: 0,
      paymentStatus,
      items: orderItems,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    order.items.forEach(it => (it.salesOrderId = order!.id));
    db.salesOrders.unshift(order);

    // If Advance Payment was provided on order creation, record in Accounts & Ledger
    if (advanceAmount > 0) {
      const paymentCode = db.generateCode('PAY');
      const payment: any = {
        id: `pay-${Date.now()}`,
        paymentCode,
        salesInvoiceId: `adv-order-${order.id}`,
        customerId: customer.id,
        amountPaid: advanceAmount,
        paymentDate: req.body.paymentDate || new Date().toISOString().split('T')[0],
        paymentMode: req.body.paymentMode || 'NEFT',
        transactionReference: req.body.transactionReference || `TXN-ADV-${Date.now().toString().slice(-6)}`,
        bankAccount: req.body.bankAccount || 'HDFC Bank - 00921008899',
        notes: `Advance payment for Sales Order ${orderCode}`,
        createdAt: new Date().toISOString(),
      };
      db.payments.unshift(payment);

      db.customerLedgers.unshift({
        id: `cleg-${Date.now()}`,
        customerId: customer.id,
        date: payment.paymentDate,
        type: 'PAYMENT',
        documentCode: paymentCode,
        description: `Advance Payment received for Sales Order ${orderCode} via ${payment.paymentMode} (Ref: ${payment.transactionReference})`,
        debit: 0,
        credit: advanceAmount,
        balance: -advanceAmount,
      });

      db.logActivity('PAYMENT', payment.id, quote.createdByUserId, 'ADVANCE_PAYMENT_RECORDED', null, payment, `Advance payment of ₹${advanceAmount.toLocaleString()} recorded for Order ${orderCode}`);
    }

    db.logActivity('SALES_ORDER', order.id, quote.createdByUserId, 'SALES_ORDER_CREATED', null, order, `Sales Order ${orderCode} generated from Quotation ${quote.quotationCode}`);

    if (db.settings.autoStockCheckOnApproval) {
      await stockCheckEngine.runStockCheck(order.id, quote.createdByUserId);
    }
  }

  res.json({ quote, order });
});

// Record Advance / Direct Payment for Sales Order (Accounts integration)
apiRouter.post('/sales-orders/:id/advance-payment', async (req: Request, res: Response) => {
  try {
    const order = db.salesOrders.find(so => so.id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const amountPaid = Number(req.body.amountPaid) || 0;
    if (amountPaid <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });

    const paymentCode = db.generateCode('PAY');
    const paymentMode = req.body.paymentMode || 'NEFT';
    const txnRef = req.body.transactionReference || `TXN-ORD-${Date.now().toString().slice(-6)}`;
    const payDate = req.body.paymentDate || new Date().toISOString().split('T')[0];

    const payment: any = {
      id: `pay-${Date.now()}`,
      paymentCode,
      salesInvoiceId: `ord-${order.id}`,
      customerId: order.customerId,
      amountPaid,
      paymentDate: payDate,
      paymentMode,
      transactionReference: txnRef,
      bankAccount: req.body.bankAccount || 'HDFC Bank - 00921008899',
      notes: req.body.notes || `Payment received for Sales Order ${order.orderCode}`,
      createdAt: new Date().toISOString(),
    };
    db.payments.unshift(payment);

    // Record in Customer Financial Ledger immediately
    db.customerLedgers.unshift({
      id: `cleg-${Date.now()}`,
      customerId: order.customerId,
      date: payDate,
      type: 'PAYMENT',
      documentCode: paymentCode,
      description: `Payment received for Order ${order.orderCode} via ${paymentMode} (Ref: ${txnRef})`,
      debit: 0,
      credit: amountPaid,
      balance: 0,
    });

    const totalPaid = db.payments
      .filter(p => p.salesInvoiceId === `ord-${order.id}` || p.salesInvoiceId === `adv-order-${order.id}`)
      .reduce((sum, p) => sum + p.amountPaid, 0);

    if (totalPaid >= order.grandTotal) order.paymentStatus = 'PAID';
    else if (totalPaid > 0) order.paymentStatus = 'PARTIAL';

    order.updatedAt = new Date().toISOString();

    db.logActivity('PAYMENT', payment.id, req.body.userId || 'usr-7', 'ORDER_PAYMENT_RECORDED', null, payment, `Payment of ₹${amountPaid.toLocaleString()} credited to Customer Account for Order ${order.orderCode}`);

    res.status(201).json({ payment, order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 5. Module 4: Sales Order Management (The Hub)
// ==========================================
apiRouter.get('/sales-orders', (req: Request, res: Response) => {
  res.json(db.salesOrders);
});

apiRouter.get('/sales-orders/:id', (req: Request, res: Response) => {
  const order = db.salesOrders.find(so => so.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Sales Order not found' });

  const customer = db.customers.find(c => c.id === order.customerId);
  const quotation = db.quotations.find(q => q.id === order.quotationId);
  const enquiry = quotation?.enquiryId ? db.enquiries.find(e => e.id === quotation.enquiryId) : null;
  const lead = enquiry?.leadId ? db.leads.find(l => l.id === enquiry.leadId) : null;

  const allocations = db.stockAllocations.filter(sa => sa.salesOrderId === order.id);
  const indents = db.purchaseIndents.filter(ind => ind.salesOrderId === order.id);
  const poIds = new Set(indents.flatMap(ind => ind.items.map(it => it.id)));
  const purchaseOrders = db.purchaseOrders.filter(po => po.items.some(pi => pi.salesOrderId === order.id || (pi.purchaseIndentItemId && poIds.has(pi.purchaseIndentItemId))));
  const grns = db.goodsReceipts.filter(grn => purchaseOrders.some(po => po.id === grn.purchaseOrderId));
  const dispatches = db.dispatches.filter(dsp => dsp.salesOrderId === order.id);
  const execution = db.orderExecutions.find(ex => ex.salesOrderId === order.id);
  const invoices = db.salesInvoices.filter(inv => inv.salesOrderId === order.id);
  const payments = db.payments.filter(pay => invoices.some(inv => inv.id === pay.salesInvoiceId));
  const approvals = db.approvalRequests.filter(req => req.documentId === order.id || req.documentId === quotation?.id);
  const activity = db.activityLogs.filter(act => act.entityId === order.id || act.entityId === quotation?.id || act.entityId === lead?.id);

  res.json({
    order,
    customer,
    lineage: {
      lead,
      enquiry,
      quotation,
      order,
    },
    allocations,
    indents,
    purchaseOrders,
    goodsReceipts: grns,
    dispatches,
    execution,
    invoices,
    payments,
    approvals,
    activity,
  });
});

apiRouter.post('/sales-orders/:id/approve', async (req: Request, res: Response) => {
  const order = db.salesOrders.find(so => so.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  order.status = 'APPROVED';
  order.updatedAt = new Date().toISOString();

  const checkResult = await stockCheckEngine.runStockCheck(order.id, req.body.userId || 'usr-3');
  res.json({ order, checkResult });
});

apiRouter.post('/sales-orders/:id/check-stock', async (req: Request, res: Response) => {
  try {
    const result = await stockCheckEngine.runStockCheck(req.params.id, req.body.userId || 'usr-4');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/sales-orders/:id/manual-allocate', async (req: Request, res: Response) => {
  try {
    const { salesOrderItemId, allocations, userId } = req.body;
    const order = await allocationEngine.manualAllocate(req.params.id, salesOrderItemId, allocations, userId);
    res.json(order);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/sales-orders/:id/auto-allocate', async (req: Request, res: Response) => {
  try {
    const order = await allocationEngine.autoAllocateOrder(req.params.id, req.body.userId || 'system');
    res.json(order);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/sales-orders/:id/release-allocation', async (req: Request, res: Response) => {
  await allocationEngine.releaseOrderAllocation(req.params.id, req.body.userId || 'usr-4');
  const order = db.salesOrders.find(so => so.id === req.params.id);
  res.json(order);
});

// ==========================================
// 6. Module 5 & 6: Inventory & Allocation Matrix
// ==========================================
apiRouter.get('/inventory/matrix', (req: Request, res: Response) => {
  const matrix = db.products.map(product => {
    const stockInfo = stockCheckEngine.getGlobalProductStock(product.id);
    return {
      product,
      stockInfo,
    };
  });
  res.json(matrix);
});

apiRouter.get('/inventory/movements', (req: Request, res: Response) => {
  res.json(db.stockMovements);
});

apiRouter.get('/inventory/allocations', (req: Request, res: Response) => {
  res.json(db.stockAllocations);
});

// ==========================================
// 7. Module 7, 8, 9 & 10: Procurement & Consignment Receiving
// ==========================================
apiRouter.get('/procurement/indents', (req: Request, res: Response) => {
  res.json(db.purchaseIndents);
});

apiRouter.post('/procurement/indents/consolidate', async (req: Request, res: Response) => {
  try {
    const po = await procurementEngine.consolidateIndentsToPO({
      indentItemIds: req.body.indentItemIds,
      vendorId: req.body.vendorId,
      receivingWarehouseId: req.body.receivingWarehouseId,
      expectedDeliveryDate: req.body.expectedDeliveryDate,
      paymentTerms: req.body.paymentTerms,
      userId: req.body.userId || 'usr-6',
    });
    res.status(201).json(po);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/procurement/orders', (req: Request, res: Response) => {
  res.json(db.purchaseOrders);
});

apiRouter.get('/procurement/receipts', (req: Request, res: Response) => {
  res.json(db.goodsReceipts);
});

apiRouter.post('/procurement/receipts', async (req: Request, res: Response) => {
  try {
    const result = await fulfilmentEngine.processGoodsReceipt({
      purchaseOrderId: req.body.purchaseOrderId,
      vendorChallanNumber: req.body.vendorChallanNumber || `CH-${Date.now().toString().slice(-4)}`,
      vendorChallanDate: req.body.vendorChallanDate || new Date().toISOString().split('T')[0],
      transporterName: req.body.transporterName,
      vehicleNumber: req.body.vehicleNumber,
      remarks: req.body.remarks,
      items: req.body.items,
      userId: req.body.userId || 'usr-5',
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 8. Module 11 & 12: Fulfilment (Dispatch & Execution)
// ==========================================
apiRouter.get('/fulfilment/dispatches', (req: Request, res: Response) => {
  res.json(db.dispatches);
});

apiRouter.post('/fulfilment/dispatches', async (req: Request, res: Response) => {
  try {
    const dispatch = await fulfilmentEngine.createDispatch({
      salesOrderId: req.body.salesOrderId,
      warehouseId: req.body.warehouseId,
      shippingAddress: req.body.shippingAddress,
      transporterName: req.body.transporterName || 'Express Logistics Ltd',
      trackingNumber: req.body.trackingNumber || `TRK-${Date.now().toString().slice(-6)}`,
      vehicleNumber: req.body.vehicleNumber || 'MH-04-AB-1234',
      driverPhone: req.body.driverPhone,
      items: req.body.items,
      userId: req.body.userId || 'usr-5',
    });
    res.status(201).json(dispatch);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/fulfilment/dispatches/:id/deliver', async (req: Request, res: Response) => {
  try {
    const dispatch = db.dispatches.find(d => d.id === req.params.id);
    if (!dispatch) return res.status(404).json({ error: 'Dispatch not found' });

    dispatch.status = 'DELIVERED';
    
    // Update linked order execution
    let execution = db.orderExecutions.find(ex => ex.salesOrderId === dispatch.salesOrderId);
    if (!execution) {
      execution = {
        id: `ex-${Date.now()}`,
        executionCode: db.generateCode('EX'),
        salesOrderId: dispatch.salesOrderId,
        executionType: 'ONSITE_COMMISSIONING',
        status: 'IN_PROGRESS',
        siteDeliveryConfirmed: true,
        installationCompleted: false,
        testingVerified: false,
        createdAt: new Date().toISOString(),
      };
      db.orderExecutions.unshift(execution);
    } else {
      execution.siteDeliveryConfirmed = true;
      if (execution.status === 'NOT_STARTED') execution.status = 'IN_PROGRESS';
    }

    const order = db.salesOrders.find(so => so.id === dispatch.salesOrderId);
    if (order && order.status === 'DISPATCHED') {
      order.status = 'IN_EXECUTION';
      order.updatedAt = new Date().toISOString();
    }

    db.logActivity('DISPATCH', dispatch.id, req.body.userId || 'usr-5', 'DISPATCH_DELIVERED', null, { status: 'DELIVERED', deliveryDate: new Date().toISOString() }, `Dispatch ${dispatch.dispatchCode} marked as DELIVERED to ${dispatch.customerName}`);

    db.sendNotification(
      'usr-3', // Sales Manager
      `Consignment Delivered: ${dispatch.dispatchCode}`,
      `Goods delivered to ${dispatch.customerName} for Order ${dispatch.orderCode}. Ready for commissioning checklist.`,
      `/sales/orders/${dispatch.salesOrderId}`
    );

    res.json({ dispatch, execution, order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/fulfilment/executions', (req: Request, res: Response) => {
  res.json(db.orderExecutions);
});

apiRouter.post('/fulfilment/executions/:orderId/update', async (req: Request, res: Response) => {
  try {
    const result = await orderExecutionEngine.updateExecution({
      salesOrderId: req.params.orderId,
      siteDeliveryConfirmed: req.body.siteDeliveryConfirmed,
      installationCompleted: req.body.installationCompleted,
      testingVerified: req.body.testingVerified,
      customerSignoffDocUrl: req.body.customerSignoffDocUrl,
      executionNotes: req.body.executionNotes,
      userId: req.body.userId || 'usr-5',
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 9. Module 13: Finance (Invoices & Payments)
// ==========================================
apiRouter.get('/finance/invoices', (req: Request, res: Response) => {
  res.json(db.salesInvoices);
});

apiRouter.post('/finance/invoices/generate/:orderId', async (req: Request, res: Response) => {
  try {
    const invoice = await invoiceEngine.generateInvoiceForOrder(req.params.orderId, req.body.userId || 'usr-7');
    res.status(201).json(invoice);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/finance/invoices/:id/payment', async (req: Request, res: Response) => {
  try {
    const result = await invoiceEngine.recordPayment({
      salesInvoiceId: req.params.id,
      amountPaid: Number(req.body.amountPaid),
      paymentDate: req.body.paymentDate || new Date().toISOString().split('T')[0],
      paymentMode: req.body.paymentMode || 'NEFT',
      transactionReference: req.body.transactionReference || `TXN-${Date.now()}`,
      bankAccount: req.body.bankAccount,
      notes: req.body.notes,
      userId: req.body.userId || 'usr-7',
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/finance/payments', (req: Request, res: Response) => {
  res.json(db.payments);
});

// ==========================================
// 10. Approvals & System Logs
// ==========================================
apiRouter.get('/approvals/inbox', (req: Request, res: Response) => {
  res.json(db.approvalRequests);
});

apiRouter.post('/approvals/requests/:id/action', async (req: Request, res: Response) => {
  try {
    const request = await approvalEngine.actionApproval(
      req.params.id,
      req.body.action,
      req.body.comments,
      req.body.userId || 'usr-8'
    );
    res.json(request);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/approvals/rules', (req: Request, res: Response) => {
  res.json(db.approvalRules);
});

apiRouter.get('/activity-logs', (req: Request, res: Response) => {
  res.json(db.activityLogs);
});

apiRouter.get('/notifications', (req: Request, res: Response) => {
  res.json(db.notifications);
});

apiRouter.put('/notifications/:id/read', (req: Request, res: Response) => {
  const notif = db.notifications.find(n => n.id === req.params.id);
  if (notif) notif.isRead = true;
  res.json(notif);
});

apiRouter.get('/settings', (req: Request, res: Response) => {
  res.json(db.settings);
});

apiRouter.put('/settings', (req: Request, res: Response) => {
  Object.assign(db.settings, req.body);
  res.json(db.settings);
});

apiRouter.get('/reports/dashboard-kpis', (req: Request, res: Response) => {
  const totalLeads = db.leads.length;
  const activeEnquiries = db.enquiries.filter(e => e.status !== 'CONVERTED').length;
  const pendingQuotations = db.quotations.filter(q => q.isActiveVersion && q.commercialStatus !== 'ACCEPTED' && q.commercialStatus !== 'REJECTED').length;
  const ordersAwaitingStock = db.salesOrders.filter(so => so.status === 'STOCK_CHECKING' || so.status === 'PARTIALLY_ALLOCATED').length;
  const ordersProcurementPending = db.salesOrders.filter(so => so.status === 'PROCUREMENT_PENDING').length;
  const ordersReadyDispatch = db.salesOrders.filter(so => so.status === 'FULLY_ALLOCATED' || so.status === 'READY_FOR_DISPATCH').length;
  const ordersInExecution = db.salesOrders.filter(so => so.status === 'DISPATCHED' || so.status === 'IN_EXECUTION').length;
  const totalInvoicedValue = db.salesInvoices.reduce((s, inv) => s + inv.grandTotal, 0);
  const totalReceivedValue = db.payments.reduce((s, pay) => s + pay.amountPaid, 0);

  res.json({
    totalLeads,
    activeEnquiries,
    pendingQuotations,
    ordersAwaitingStock,
    ordersProcurementPending,
    ordersReadyDispatch,
    ordersInExecution,
    totalInvoicedValue,
    totalReceivedValue,
    salesOrdersCount: db.salesOrders.length,
    activeProductsCount: db.products.length,
  });
});
