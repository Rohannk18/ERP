import {
  User, Customer, Vendor, Warehouse, Product, ProductMatrixItem, InventoryStockInfo,
  StockMovement, Lead, Enquiry, Quotation, SalesOrder, StockAllocation,
  PurchaseIndent, PurchaseOrder, GoodsReceipt, Dispatch, OrderExecution,
  SalesInvoice, SalesInvoiceItem, Payment, ApprovalRequest, ApprovalWorkflowRule,
  ActivityLog, NotificationItem, SystemSettings, OrderHubResponse, CustomerLedgerResponse, CustomerLedgerEntry
} from '../types';

const STORAGE_KEY = 'quantum_erp_database_v2';

export class ClientDatabase {
  users: User[] = [];
  customers: Customer[] = [];
  vendors: Vendor[] = [];
  warehouses: Warehouse[] = [];
  products: Product[] = [];
  inventory: any[] = [];
  stockMovements: StockMovement[] = [];
  stockAllocations: StockAllocation[] = [];
  leads: Lead[] = [];
  enquiries: Enquiry[] = [];
  quotations: Quotation[] = [];
  salesOrders: SalesOrder[] = [];
  purchaseIndents: PurchaseIndent[] = [];
  purchaseOrders: PurchaseOrder[] = [];
  goodsReceipts: GoodsReceipt[] = [];
  dispatches: Dispatch[] = [];
  orderExecutions: OrderExecution[] = [];
  salesInvoices: SalesInvoice[] = [];
  payments: Payment[] = [];
  customerLedgers: CustomerLedgerEntry[] = [];
  approvalRules: ApprovalWorkflowRule[] = [];
  approvalRequests: ApprovalRequest[] = [];
  activityLogs: ActivityLog[] = [];
  notifications: NotificationItem[] = [];
  settings: SystemSettings = {
    invoiceTrigger: 'ON_EXECUTION',
    allocationStrategy: 'FIFO',
    autoStockCheckOnApproval: true,
    autoIndentOnShortage: true,
    autoAllocateOnGRN: true,
    allowPartialDispatch: true,
  };

  private counters: Record<string, number> = {
    LD: 100,
    ENQ: 200,
    QT: 300,
    SO: 400,
    IND: 500,
    PO: 600,
    GRN: 700,
    DSP: 800,
    EX: 900,
    INV: 1000,
    PAY: 1100,
  };

  constructor() {
    this.loadFromStorage();
  }

  loadFromStorage() {
    try {
      const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (stored) {
        const data = JSON.parse(stored);
        Object.assign(this, data);
        return;
      }
    } catch (e) {
      console.warn('Failed to load from localStorage, initializing fresh seed', e);
    }
    this.seedInitialData();
    this.save();
  }

  save() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          users: this.users,
          customers: this.customers,
          vendors: this.vendors,
          warehouses: this.warehouses,
          products: this.products,
          inventory: this.inventory,
          stockMovements: this.stockMovements,
          stockAllocations: this.stockAllocations,
          leads: this.leads,
          enquiries: this.enquiries,
          quotations: this.quotations,
          salesOrders: this.salesOrders,
          purchaseIndents: this.purchaseIndents,
          purchaseOrders: this.purchaseOrders,
          goodsReceipts: this.goodsReceipts,
          dispatches: this.dispatches,
          orderExecutions: this.orderExecutions,
          salesInvoices: this.salesInvoices,
          payments: this.payments,
          customerLedgers: this.customerLedgers,
          approvalRules: this.approvalRules,
          approvalRequests: this.approvalRequests,
          activityLogs: this.activityLogs,
          notifications: this.notifications,
          settings: this.settings,
          counters: this.counters,
        }));
      }
    } catch (e) {
      console.warn('Failed to save to localStorage', e);
    }
  }

  generateCode(prefix: keyof typeof this.counters): string {
    this.counters[prefix] = (this.counters[prefix] || 100) + 1;
    const year = new Date().getFullYear();
    const num = String(this.counters[prefix]).padStart(4, '0');
    this.save();
    return `${prefix}-${year}-${num}`;
  }

  logActivity(entityType: ActivityLog['entityType'], entityId: string, userId: string, action: string, oldValues?: any, newValues?: any, notes?: string) {
    const log: ActivityLog = {
      id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      timestamp: new Date().toISOString(),
      entityType,
      entityId,
      userId,
      action,
      oldValues,
      newValues,
      notes,
    };
    this.activityLogs.unshift(log);
    this.save();
    return log;
  }

  sendNotification(userId: string, title: string, message: string, linkUrl?: string) {
    const notif: NotificationItem = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      userId,
      title,
      message,
      linkUrl,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.notifications.unshift(notif);
    this.save();
    return notif;
  }

  // Master Data Methods
  getUsers() { return this.users; }
  getCustomers() { return this.customers; }
  createCustomer(data: Partial<Customer>): Customer {
    const customer: Customer = {
      id: `cust-${Date.now()}`,
      name: data.name || 'Customer Contact',
      companyName: data.companyName || 'Company Name',
      email: data.email || 'contact@client.com',
      phone: data.phone || '+91 98000 00000',
      taxNumber: data.taxNumber || '27AABC9999Z1Z0',
      creditLimit: data.creditLimit || 2000000,
      creditDays: data.creditDays || 30,
      billingAddress: data.billingAddress || 'Billing Address',
      shippingAddress: data.shippingAddress || 'Shipping Address',
      tier: data.tier || 'STANDARD',
      createdAt: new Date().toISOString(),
    };
    this.customers.unshift(customer);
    this.save();
    return customer;
  }

  getCustomerLedger(id: string): CustomerLedgerResponse {
    const customer = this.customers.find(c => c.id === id) || this.customers[0];
    const invoices = this.salesInvoices.filter(inv => inv.customerId === customer?.id);
    const payments = this.payments.filter(pay => pay.customerId === customer?.id);
    const entries = this.customerLedgers.filter(e => e.customerId === customer?.id);

    const totalBilled = invoices.reduce((s, i) => s + i.grandTotal, 0);
    const totalPaid = payments.reduce((s, p) => s + p.amountPaid, 0);
    const currentBalance = totalBilled - totalPaid;

    return { customer, totalBilled, totalPaid, currentBalance, entries };
  }

  getVendors() { return this.vendors; }
  createVendor(data: Partial<Vendor>): Vendor {
    const vendor: Vendor = {
      id: `ven-${Date.now()}`,
      name: data.name || 'Vendor Contact',
      companyName: data.companyName || 'Vendor Company',
      email: data.email || 'orders@vendor.com',
      phone: data.phone || '+91 98000 11111',
      taxNumber: data.taxNumber || '27AABCV1234Z1',
      paymentTerms: data.paymentTerms || 'NET_30',
      leadTimeDays: data.leadTimeDays || 4,
      performanceRating: 4.8,
      address: data.address || 'Vendor Warehouse',
      categories: data.categories || ['Mobiles'],
      createdAt: new Date().toISOString(),
    };
    this.vendors.unshift(vendor);
    this.save();
    return vendor;
  }

  getWarehouses() { return this.warehouses; }
  getProducts() { return this.products; }
  createProduct(data: any): Product {
    const prod: Product = {
      id: `prd-${Date.now()}`,
      sku: data.sku || `SKU-${Date.now().toString().slice(-6)}`,
      name: data.name,
      category: data.category || 'Mobiles',
      description: data.description || '',
      standardPrice: Number(data.standardPrice) || 10000,
      costPrice: Number(data.costPrice) || 8000,
      taxRate: Number(data.taxRate) || 18,
      reorderLevel: Number(data.reorderLevel) || 10,
      minStock: Number(data.reorderLevel) || 10,
      maxStock: 500,
      uom: data.uom || 'NOS',
      createdAt: new Date().toISOString(),
    };
    this.products.unshift(prod);
    const initStock = Number(data.initialStock) || 20;
    this.warehouses.forEach(wh => {
      this.inventory.push({
        id: `inv-${prod.id}-${wh.id}`,
        productId: prod.id,
        warehouseId: wh.id,
        quantityOnHand: initStock,
        quantityAllocated: 0,
        quantityAvailable: initStock,
        reorderLevel: prod.reorderLevel,
      });
    });
    this.save();
    return prod;
  }

  // Leads
  getLeads() { return this.leads; }
  createLead(data: Partial<Lead>): Lead {
    const leadCode = this.generateCode('LD');
    const newLead: Lead = {
      id: `ld-${Date.now()}`,
      leadCode,
      companyName: data.companyName || 'New Company',
      contactPerson: data.contactPerson || 'Contact Person',
      phone: data.phone || '',
      email: data.email || '',
      address: data.address || '',
      leadSource: data.leadSource || 'Web Portal',
      expectedValue: Number(data.expectedValue) || 100000,
      status: 'NEW',
      requirementSummary: data.requirementSummary || '',
      assignedUserId: data.assignedUserId || 'usr-2',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.leads.unshift(newLead);
    this.logActivity('LEAD', newLead.id, 'usr-2', 'LEAD_CREATED', null, newLead, `Lead ${leadCode} created`);
    this.save();
    return newLead;
  }

  updateLead(id: string, data: Partial<Lead>): Lead {
    const lead = this.leads.find(l => l.id === id);
    if (!lead) throw new Error('Lead not found');
    Object.assign(lead, data, { updatedAt: new Date().toISOString() });
    this.logActivity('LEAD', lead.id, 'usr-2', 'LEAD_UPDATED', null, lead, `Lead ${lead.leadCode} updated`);
    this.save();
    return lead;
  }

  convertLead(id: string, data: any): { lead: Lead; enquiry: Enquiry; customer: Customer } {
    const lead = this.leads.find(l => l.id === id);
    if (!lead) throw new Error('Lead not found');

    let customer = this.customers.find(c => c.companyName.toLowerCase() === lead.companyName.toLowerCase());
    if (!customer) {
      customer = this.createCustomer({
        name: lead.contactPerson,
        companyName: lead.companyName,
        email: lead.email,
        phone: lead.phone,
        billingAddress: lead.address,
        shippingAddress: lead.address,
      });
    }

    const enquiryCode = this.generateCode('ENQ');
    const enquiry: Enquiry = {
      id: `enq-${Date.now()}`,
      enquiryCode,
      customerId: customer.id,
      customerName: customer.companyName,
      leadId: lead.id,
      assignedUserId: 'usr-2',
      enquiryDate: new Date().toISOString().split('T')[0],
      requiredDeliveryDate: data.requiredDeliveryDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      status: 'SUBMITTED',
      remarks: `Converted from Lead ${lead.leadCode}. Summary: ${lead.requirementSummary}`,
      items: [
        {
          id: `enq-item-${Date.now()}`,
          productId: this.products[0]?.id,
          productName: this.products[0]?.name,
          customDescription: lead.requirementSummary,
          specifications: 'Standard specifications',
          quantity: 5,
          unit: 'NOS',
          targetWarehouseId: this.warehouses[0]?.id,
        }
      ],
      createdAt: new Date().toISOString(),
    };
    this.enquiries.unshift(enquiry);

    lead.status = 'CONVERTED';
    lead.convertedEnquiryId = enquiry.id;
    lead.updatedAt = new Date().toISOString();

    this.logActivity('LEAD', lead.id, 'usr-2', 'LEAD_CONVERTED', null, { enquiryCode }, `Converted lead ${lead.leadCode} to enquiry ${enquiryCode}`);
    this.save();
    return { lead, enquiry, customer };
  }

  // Enquiries
  getEnquiries() { return this.enquiries; }
  createEnquiry(data: Partial<Enquiry>): Enquiry {
    const enquiryCode = this.generateCode('ENQ');
    const enq: Enquiry = {
      id: `enq-${Date.now()}`,
      enquiryCode,
      customerId: data.customerId || this.customers[0]?.id,
      customerName: data.customerName || this.customers[0]?.companyName,
      leadId: data.leadId,
      assignedUserId: data.assignedUserId || 'usr-2',
      enquiryDate: data.enquiryDate || new Date().toISOString().split('T')[0],
      requiredDeliveryDate: data.requiredDeliveryDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      status: 'SUBMITTED',
      remarks: data.remarks || 'Standard sales enquiry',
      items: data.items || [],
      createdAt: new Date().toISOString(),
    };
    this.enquiries.unshift(enq);
    this.save();
    return enq;
  }

  // Quotations
  getQuotations() { return this.quotations; }
  createQuotation(data: any): Quotation {
    const quotationCode = this.generateCode('QT');
    let customer = this.customers.find(c => c.id === data.customerId);
    if (!customer) {
      customer = this.createCustomer({
        name: data.contactPerson || data.customerName,
        companyName: data.customerName,
        email: data.customerEmail,
        phone: data.customerPhone,
        billingAddress: data.customerAddress,
        shippingAddress: data.customerAddress,
      });
    }

    const items = (data.items || []).map((it: any) => {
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

    const subtotal = items.reduce((s: number, it: any) => s + (it.quantity * it.unitPrice), 0);
    const discountTotal = items.reduce((s: number, it: any) => s + (it.discountAmount || 0), 0);
    const taxTotal = items.reduce((s: number, it: any) => s + (it.taxAmount || 0), 0);
    const grandTotal = subtotal - discountTotal + taxTotal;

    const quote: Quotation = {
      id: `qt-${Date.now()}`,
      quotationCode,
      versionNumber: 1,
      isActiveVersion: true,
      customerId: customer.id,
      customerName: customer.companyName,
      customerEmail: data.customerEmail || customer.email,
      customerPhone: data.customerPhone || customer.phone,
      customerAddress: data.customerAddress || customer.billingAddress,
      enquiryId: data.enquiryId,
      createdByUserId: data.createdByUserId || 'usr-2',
      quotationDate: new Date().toISOString().split('T')[0],
      validityDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      subtotal,
      discountTotal,
      taxTotal,
      grandTotal,
      commercialStatus: 'DRAFT',
      approvalStatus: 'NOT_REQUIRED',
      paymentTerms: data.paymentTerms || '30_DAYS_NET',
      deliveryTerms: data.deliveryTerms || 'FOR_DESTINATION',
      warrantyTerms: data.warrantyTerms || '1 Year Standard Warranty',
      revisionNote: 'Initial Proposal V1',
      items,
      createdAt: new Date().toISOString(),
    };

    this.quotations.unshift(quote);
    this.logActivity('QUOTATION', quote.id, quote.createdByUserId, 'QUOTATION_CREATED', null, quote, `Quotation ${quotationCode}-V1 created`);
    this.save();
    return quote;
  }

  reviseQuotation(id: string, data: { revisionNote: string; items?: any[]; userId?: string }): Quotation {
    const current = this.quotations.find(q => q.id === id);
    if (!current) throw new Error('Quotation not found');
    current.isActiveVersion = false;
    current.commercialStatus = 'SUPERSEDED_REVISED';

    const newVer = current.versionNumber + 1;
    const revised: Quotation = {
      ...current,
      id: `qt-${Date.now()}`,
      versionNumber: newVer,
      isActiveVersion: true,
      commercialStatus: 'DRAFT',
      approvalStatus: 'NOT_REQUIRED',
      revisionNote: data.revisionNote || `Revised V${newVer}`,
      createdAt: new Date().toISOString(),
    };
    this.quotations.unshift(revised);
    this.save();
    return revised;
  }

  submitQuotationApproval(id: string): { quote: Quotation; approvalRequired: boolean; request?: ApprovalRequest } {
    const quote = this.quotations.find(q => q.id === id);
    if (!quote) throw new Error('Quotation not found');
    quote.approvalStatus = 'APPROVED';
    quote.commercialStatus = 'SENT_TO_CUSTOMER';
    this.save();
    return { quote, approvalRequired: false };
  }

  acceptQuotation(id: string, data?: any): { quote: Quotation; order: SalesOrder } {
    const quote = this.quotations.find(q => q.id === id);
    if (!quote) throw new Error('Quotation not found');
    quote.commercialStatus = 'ACCEPTED';

    let order = this.salesOrders.find(so => so.quotationId === quote.id);
    if (!order) {
      const orderCode = this.generateCode('SO');
      const customer = this.customers.find(c => c.id === quote.customerId) || this.customers[0];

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

      const advanceAmount = Number(data?.advancePaymentAmount) || 0;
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
      this.salesOrders.unshift(order);

      if (advanceAmount > 0) {
        const paymentCode = this.generateCode('PAY');
        const payment: Payment = {
          id: `pay-${Date.now()}`,
          paymentCode,
          salesInvoiceId: `adv-order-${order.id}`,
          customerId: customer.id,
          amountPaid: advanceAmount,
          paymentDate: new Date().toISOString().split('T')[0],
          paymentMode: data?.paymentMode || 'NEFT',
          transactionReference: data?.transactionReference || `TXN-ADV-${Date.now().toString().slice(-6)}`,
          bankAccount: 'HDFC Bank - 00921008899',
          notes: `Advance payment for Sales Order ${orderCode}`,
          createdAt: new Date().toISOString(),
        };
        this.payments.unshift(payment);

        this.customerLedgers.unshift({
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
      }

      this.logActivity('SALES_ORDER', order.id, quote.createdByUserId, 'SALES_ORDER_CREATED', null, order, `Sales Order ${orderCode} created`);
      this.autoAllocate(order.id);
    }

    this.save();
    return { quote, order };
  }

  sendQuotationEmail(id: string, userId?: string): { success: boolean; quote: Quotation } {
    const quote = this.quotations.find(q => q.id === id);
    if (!quote) throw new Error('Quotation not found');
    quote.commercialStatus = 'SENT_TO_CUSTOMER';
    this.logActivity('QUOTATION', quote.id, userId || 'usr-2', 'QUOTATION_DISPATCHED_EMAIL', null, null, `PDF Quotation sent to ${quote.customerEmail || quote.customerName}`);
    this.save();
    return { success: true, quote };
  }

  // Sales Orders & Stock Allocation
  getSalesOrders() { return this.salesOrders; }
  getOrderHub(id: string): OrderHubResponse {
    const order = this.salesOrders.find(so => so.id === id) || this.salesOrders[0];
    const customer = this.customers.find(c => c.id === order.customerId);
    const quotation = this.quotations.find(q => q.id === order.quotationId);
    const lead = this.leads.find(l => l.id === quotation?.enquiryId);
    const enquiry = this.enquiries.find(e => e.id === quotation?.enquiryId);
    const allocations = this.stockAllocations.filter(a => a.salesOrderId === order.id);
    const indents = this.purchaseIndents.filter(ind => ind.salesOrderId === order.id);
    const purchaseOrders = this.purchaseOrders;
    const goodsReceipts = this.goodsReceipts;
    const dispatches = this.dispatches.filter(d => d.salesOrderId === order.id);
    const execution = this.orderExecutions.find(ex => ex.salesOrderId === order.id);
    const invoices = this.salesInvoices.filter(inv => inv.salesOrderId === order.id);
    const payments = this.payments.filter(p => invoices.some(i => i.id === p.salesInvoiceId) || p.salesInvoiceId === `ord-${order.id}` || p.salesInvoiceId === `adv-order-${order.id}`);
    const approvals = this.approvalRequests.filter(req => req.documentId === order.id);
    const activity = this.activityLogs.filter(log => log.entityId === order.id || log.entityId === quotation?.id);

    return {
      order,
      customer,
      lineage: {
        lead: lead || null,
        enquiry: enquiry || null,
        quotation: quotation || null,
        order,
      },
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
    };
  }

  autoAllocate(id: string): SalesOrder {
    const order = this.salesOrders.find(so => so.id === id);
    if (!order) throw new Error('Order not found');

    let totalOrdered = 0;
    let totalAllocated = 0;

    order.items.forEach(it => {
      totalOrdered += it.orderedQty;
      let remainingToAlloc = it.orderedQty - (it.allocatedQty || 0);

      if (remainingToAlloc > 0) {
        for (const wh of this.warehouses) {
          const inv = this.inventory.find(i => i.productId === it.productId && i.warehouseId === wh.id);
          if (inv && inv.quantityAvailable > 0) {
            const allocQty = Math.min(remainingToAlloc, inv.quantityAvailable);
            inv.quantityAvailable -= allocQty;
            inv.quantityAllocated += allocQty;
            it.allocatedQty = (it.allocatedQty || 0) + allocQty;
            it.shortageQty = it.orderedQty - it.allocatedQty;
            remainingToAlloc -= allocQty;

            this.stockAllocations.unshift({
              id: `alloc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
              salesOrderId: order.id,
              salesOrderItemId: it.id,
              productId: it.productId,
              warehouseId: wh.id,
              warehouseName: wh.name,
              allocatedQty: allocQty,
              status: 'ALLOCATED',
              allocatedAt: new Date().toISOString(),
            });
            if (remainingToAlloc <= 0) break;
          }
        }
      }

      totalAllocated += it.allocatedQty || 0;
      if (it.allocatedQty >= it.orderedQty) it.itemStatus = 'FULLY_ALLOCATED';
      else if (it.allocatedQty > 0) it.itemStatus = 'PARTIALLY_ALLOCATED';
      else it.itemStatus = 'PENDING';
    });

    order.allocationProgress = totalOrdered > 0 ? Math.round((totalAllocated / totalOrdered) * 100) : 0;
    if (order.allocationProgress === 100) order.status = 'FULLY_ALLOCATED';
    else if (order.allocationProgress > 0) order.status = 'PARTIALLY_ALLOCATED';

    this.save();
    return order;
  }

  // Fulfilment
  getDispatches() { return this.dispatches; }
  createDispatch(data: any): Dispatch {
    const dispatchCode = this.generateCode('DSP');
    const order = this.salesOrders.find(so => so.id === data.salesOrderId);
    const wh = this.warehouses.find(w => w.id === data.warehouseId) || this.warehouses[0];

    const dispatch: Dispatch = {
      id: `dsp-${Date.now()}`,
      dispatchCode,
      salesOrderId: data.salesOrderId,
      orderCode: order?.orderCode || 'SO-2026-0001',
      customerId: order?.customerId || 'cust-1',
      customerName: order?.customerName || 'Customer',
      warehouseId: wh.id,
      warehouseName: wh.name,
      dispatchedByUserId: 'usr-5',
      transporterName: data.transporterName || 'Express Logistics',
      trackingNumber: data.trackingNumber || `TRK-${Date.now().toString().slice(-6)}`,
      vehicleNumber: data.vehicleNumber || 'MH-04-AB-1234',
      shippingAddress: data.shippingAddress || order?.shippingAddress || '',
      dispatchDate: new Date().toISOString(),
      status: 'DISPATCHED',
      items: data.items || [],
    };

    this.dispatches.unshift(dispatch);
    if (order) {
      order.status = 'DISPATCHED';
      order.dispatchProgress = 100;
    }

    let execution = this.orderExecutions.find(ex => ex.salesOrderId === data.salesOrderId);
    if (!execution) {
      execution = {
        id: `ex-${Date.now()}`,
        executionCode: this.generateCode('EX'),
        salesOrderId: data.salesOrderId,
        executionType: 'ONSITE_COMMISSIONING',
        status: 'IN_PROGRESS',
        siteDeliveryConfirmed: false,
        installationCompleted: false,
        testingVerified: false,
        createdAt: new Date().toISOString(),
      };
      this.orderExecutions.unshift(execution);
    }

    this.save();
    return dispatch;
  }

  deliverDispatch(id: string): { dispatch: Dispatch; execution: OrderExecution; order: SalesOrder } {
    const dispatch = this.dispatches.find(d => d.id === id);
    if (!dispatch) throw new Error('Dispatch not found');
    dispatch.status = 'DELIVERED';

    let execution = this.orderExecutions.find(ex => ex.salesOrderId === dispatch.salesOrderId);
    if (!execution) {
      execution = {
        id: `ex-${Date.now()}`,
        executionCode: this.generateCode('EX'),
        salesOrderId: dispatch.salesOrderId,
        executionType: 'ONSITE_COMMISSIONING',
        status: 'IN_PROGRESS',
        siteDeliveryConfirmed: true,
        installationCompleted: false,
        testingVerified: false,
        createdAt: new Date().toISOString(),
      };
      this.orderExecutions.unshift(execution);
    } else {
      execution.siteDeliveryConfirmed = true;
      execution.status = 'IN_PROGRESS';
    }

    const order = this.salesOrders.find(so => so.id === dispatch.salesOrderId)!;
    if (order && order.status === 'DISPATCHED') {
      order.status = 'IN_EXECUTION';
    }

    this.save();
    return { dispatch, execution, order };
  }

  getExecutions() { return this.orderExecutions; }
  updateExecution(orderId: string, data: any): { execution: OrderExecution; order: SalesOrder } {
    let execution = this.orderExecutions.find(ex => ex.salesOrderId === orderId);
    const order = this.salesOrders.find(so => so.id === orderId)!;

    if (!execution) {
      execution = {
        id: `ex-${Date.now()}`,
        executionCode: this.generateCode('EX'),
        salesOrderId: orderId,
        executionType: 'ONSITE_COMMISSIONING',
        status: 'IN_PROGRESS',
        siteDeliveryConfirmed: Boolean(data.siteDeliveryConfirmed),
        installationCompleted: Boolean(data.installationCompleted),
        testingVerified: Boolean(data.testingVerified),
        createdAt: new Date().toISOString(),
      };
      this.orderExecutions.unshift(execution);
    } else {
      Object.assign(execution, data);
    }

    if (execution.siteDeliveryConfirmed && execution.installationCompleted && execution.testingVerified) {
      execution.status = 'COMPLETED';
      order.status = 'EXECUTED';
      this.generateInvoice(orderId);
    }

    this.save();
    return { execution, order };
  }

  // Finance
  getInvoices() { return this.salesInvoices; }
  generateInvoice(orderId: string): SalesInvoice {
    let existing = this.salesInvoices.find(inv => inv.salesOrderId === orderId);
    if (existing) return existing;

    const order = this.salesOrders.find(so => so.id === orderId);
    if (!order) throw new Error('Order not found');

    const invoiceCode = this.generateCode('INV');
    const items: SalesInvoiceItem[] = order.items.map(it => ({
      id: `inv-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      salesInvoiceId: '',
      productId: it.productId,
      productName: it.productName,
      sku: it.sku,
      description: it.productName,
      quantity: it.orderedQty,
      unitPrice: it.unitPrice,
      taxRate: it.taxRate,
      taxAmount: it.taxAmount,
      lineTotal: it.lineTotal,
    }));

    const invoice: SalesInvoice = {
      id: `inv-${Date.now()}`,
      invoiceCode,
      salesOrderId: order.id,
      orderCode: order.orderCode,
      customerId: order.customerId,
      customerName: order.customerName,
      invoiceDate: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      subtotal: order.subtotal,
      taxTotal: order.taxTotal,
      grandTotal: order.grandTotal,
      paidAmount: 0,
      balanceAmount: order.grandTotal,
      status: 'ISSUED',
      paymentTerms: 'NET_30',
      items,
      createdAt: new Date().toISOString(),
    };

    invoice.items.forEach(it => (it.salesInvoiceId = invoice.id));
    this.salesInvoices.unshift(invoice);
    order.status = 'INVOICED';

    this.customerLedgers.unshift({
      id: `cleg-${Date.now()}`,
      customerId: order.customerId,
      date: invoice.invoiceDate,
      type: 'INVOICE',
      documentCode: invoiceCode,
      description: `Tax Invoice for Order ${order.orderCode}`,
      debit: invoice.grandTotal,
      credit: 0,
      balance: invoice.grandTotal,
    });

    this.save();
    return invoice;
  }

  recordPayment(invoiceId: string, data: any): { payment: Payment; invoice: SalesInvoice; order?: SalesOrder } {
    const invoice = this.salesInvoices.find(i => i.id === invoiceId);
    if (!invoice) throw new Error('Invoice not found');

    const paymentCode = this.generateCode('PAY');
    const amt = Number(data.amountPaid) || invoice.balanceAmount;

    const payment: Payment = {
      id: `pay-${Date.now()}`,
      paymentCode,
      salesInvoiceId: invoice.id,
      customerId: invoice.customerId,
      amountPaid: amt,
      paymentDate: data.paymentDate || new Date().toISOString().split('T')[0],
      paymentMode: data.paymentMode || 'NEFT',
      transactionReference: data.transactionReference || `TXN-${Date.now().toString().slice(-6)}`,
      bankAccount: data.bankAccount || 'HDFC Bank',
      notes: data.notes || 'Payment settlement',
      createdAt: new Date().toISOString(),
    };

    this.payments.unshift(payment);
    invoice.paidAmount += amt;
    invoice.balanceAmount = Math.max(0, invoice.grandTotal - invoice.paidAmount);
    if (invoice.balanceAmount === 0) invoice.status = 'PAID';
    else invoice.status = 'PARTIALLY_PAID';

    const order = this.salesOrders.find(so => so.id === invoice.salesOrderId);
    if (order && invoice.status === 'PAID') {
      order.status = 'COMPLETED';
      order.paymentStatus = 'PAID';
    }

    this.customerLedgers.unshift({
      id: `cleg-${Date.now()}`,
      customerId: invoice.customerId,
      date: payment.paymentDate,
      type: 'PAYMENT',
      documentCode: paymentCode,
      description: `Payment received for Invoice ${invoice.invoiceCode} via ${payment.paymentMode}`,
      debit: 0,
      credit: amt,
      balance: 0,
    });

    this.save();
    return { payment, invoice, order };
  }

  recordOrderPayment(orderId: string, data: any): { payment: Payment; order: SalesOrder } {
    const order = this.salesOrders.find(so => so.id === orderId);
    if (!order) throw new Error('Order not found');

    const amt = Number(data.amountPaid) || 0;
    const paymentCode = this.generateCode('PAY');
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      paymentCode,
      salesInvoiceId: `ord-${order.id}`,
      customerId: order.customerId,
      amountPaid: amt,
      paymentDate: data.paymentDate || new Date().toISOString().split('T')[0],
      paymentMode: data.paymentMode || 'NEFT',
      transactionReference: data.transactionReference || `TXN-ORD-${Date.now().toString().slice(-6)}`,
      bankAccount: 'HDFC Bank - 00921008899',
      notes: data.notes || `Advance payment for Order ${order.orderCode}`,
      createdAt: new Date().toISOString(),
    };

    this.payments.unshift(payment);
    order.paymentStatus = 'PARTIAL';

    this.customerLedgers.unshift({
      id: `cleg-${Date.now()}`,
      customerId: order.customerId,
      date: payment.paymentDate,
      type: 'PAYMENT',
      documentCode: paymentCode,
      description: `Payment received for Order ${order.orderCode} via ${payment.paymentMode}`,
      debit: 0,
      credit: amt,
      balance: 0,
    });

    this.save();
    return { payment, order };
  }

  getPayments() { return this.payments; }

  // Inventory Matrix
  getInventoryMatrix(): ProductMatrixItem[] {
    return this.products.map(product => {
      const records = this.inventory.filter(i => i.productId === product.id);
      const totalPhysical = records.reduce((s, r) => s + (r.quantityOnHand || 0), 0);
      const totalAllocated = records.reduce((s, r) => s + (r.quantityAllocated || 0), 0);
      const totalAvailable = records.reduce((s, r) => s + (r.quantityAvailable || 0), 0);

      const byWarehouse = this.warehouses.map(wh => {
        const rec = records.find(r => r.warehouseId === wh.id);
        return {
          warehouseId: wh.id,
          physical: rec?.quantityOnHand || 0,
          reserved: 0,
          allocated: rec?.quantityAllocated || 0,
          available: rec?.quantityAvailable || 0,
        };
      });

      const stockInfo: InventoryStockInfo = {
        productId: product.id,
        totalPhysical,
        totalReserved: 0,
        totalAllocated,
        totalAvailable,
        byWarehouse,
      };

      return {
        product,
        stockInfo,
      };
    });
  }

  getStockMovements() { return this.stockMovements; }
  getPurchaseIndents() { return this.purchaseIndents; }
  getPurchaseOrders() { return this.purchaseOrders; }
  getGoodsReceipts() { return this.goodsReceipts; }

  getApprovalInbox() { return this.approvalRequests; }
  getApprovalRules() { return this.approvalRules; }
  getActivityLogs() { return this.activityLogs; }
  getNotifications() { return this.notifications; }
  getSettings() { return this.settings; }
  updateSettings(data: Partial<SystemSettings>): SystemSettings {
    Object.assign(this.settings, data);
    this.save();
    return this.settings;
  }

  getDashboardKPIs() {
    return {
      totalLeads: this.leads.length,
      activeEnquiries: this.enquiries.length,
      pendingQuotations: this.quotations.filter(q => q.commercialStatus === 'DRAFT').length,
      ordersAwaitingStock: this.salesOrders.filter(so => so.status === 'APPROVED' && so.allocationProgress < 100).length,
      ordersProcurementPending: this.purchaseIndents.filter(ind => ind.status === 'DRAFT').length,
      ordersReadyDispatch: this.salesOrders.filter(so => so.status === 'FULLY_ALLOCATED').length,
      ordersInExecution: this.salesOrders.filter(so => so.status === 'IN_EXECUTION' || so.status === 'DISPATCHED').length,
      totalInvoicedValue: this.salesInvoices.reduce((s, i) => s + i.grandTotal, 0),
      totalReceivedValue: this.payments.reduce((s, p) => s + p.amountPaid, 0),
      salesOrdersCount: this.salesOrders.length,
      activeProductsCount: this.products.length,
    };
  }

  seedInitialData() {
    this.users = [
      { id: 'usr-1', name: 'Alex Harrison', email: 'alex.admin@erp.local', role: 'SUPER_ADMIN', department: 'Executive' },
      { id: 'usr-2', name: 'Rohan Sharma', email: 'rohan.sales@erp.local', role: 'SALES_EXEC', department: 'Sales' },
      { id: 'usr-3', name: 'Priya Mehta', email: 'priya.mgr@erp.local', role: 'SALES_MGR', department: 'Sales Management' },
      { id: 'usr-4', name: 'Vikram Joshi', email: 'vikram.inventory@erp.local', role: 'INVENTORY_MGR', department: 'Inventory Control' },
      { id: 'usr-5', name: 'Sanjay Rao', email: 'sanjay.wh@erp.local', role: 'WAREHOUSE_MGR', department: 'Warehouse Operations' },
      { id: 'usr-6', name: 'Neha Gupta', email: 'neha.purchase@erp.local', role: 'PURCHASE_MGR', department: 'Procurement' },
      { id: 'usr-7', name: 'Ananya Verma', email: 'ananya.finance@erp.local', role: 'FINANCE', department: 'Finance & Accounts' },
      { id: 'usr-8', name: 'David Miller', email: 'david.approver@erp.local', role: 'APPROVER', department: 'Operations Committee' },
    ];

    this.customers = [
      {
        id: 'cust-1',
        name: 'Rajesh Nair',
        companyName: 'Apex Tech Enterprises Ltd',
        email: 'rajesh@apextech.com',
        phone: '+91 98201 12345',
        taxNumber: '27AABCA1234F1Z8',
        creditLimit: 5000000,
        creditDays: 45,
        billingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        shippingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        tier: 'ENTERPRISE',
        createdAt: '2026-01-15T09:00:00Z',
      },
      {
        id: 'cust-2',
        name: 'Sunil Kapoor',
        companyName: 'Nova ElectroTech Pvt Ltd',
        email: 'sunil@novaelectro.in',
        phone: '+91 98110 56789',
        taxNumber: '07AABCN9876C1Z2',
        creditLimit: 2500000,
        creditDays: 30,
        billingAddress: 'B-14, Okhla Industrial Area Phase II, New Delhi 110020',
        shippingAddress: 'B-14, Okhla Industrial Area Phase II, New Delhi 110020',
        tier: 'GOLD',
        createdAt: '2026-02-01T10:30:00Z',
      }
    ];

    this.vendors = [
      {
        id: 'ven-1',
        name: 'Kavita Menon',
        companyName: 'Apple & Premium Tech Distributors',
        email: 'sales@applepremium.in',
        phone: '+91 98450 11223',
        taxNumber: '33AABCP8899K1Z4',
        paymentTerms: 'NET_30',
        leadTimeDays: 3,
        performanceRating: 4.9,
        address: 'Bandra Kurla Complex, Mumbai 400051',
        categories: ['Mobiles', 'Laptops', 'Headphones'],
        createdAt: '2026-01-10T08:00:00Z',
      },
      {
        id: 'ven-2',
        name: 'Amit Agarwal',
        companyName: 'Galaxy Electronics Supply Corp',
        email: 'orders@galaxysupply.com',
        phone: '+91 98100 44556',
        taxNumber: '27AABCG5544H1Z1',
        paymentTerms: 'NET_15',
        leadTimeDays: 5,
        performanceRating: 4.7,
        address: 'Nariman Point, Mumbai 400021',
        categories: ['Mobiles', 'Power Banks'],
        createdAt: '2026-01-12T09:30:00Z',
      }
    ];

    this.warehouses = [
      { id: 'wh-1', code: 'WH-MUM-01', name: 'Western Hub Warehouse', location: 'Bhiwandi, Mumbai', address: 'Bhiwandi Logistic Park, Mumbai 421302', managerId: 'usr-5', status: 'ACTIVE' },
      { id: 'wh-2', code: 'WH-DEL-02', name: 'Northern Hub Warehouse', location: 'Gurugram, Delhi NCR', address: 'Pataudi Road, Gurugram 122503', managerId: 'usr-5', status: 'ACTIVE' },
      { id: 'wh-3', code: 'WH-BLR-03', name: 'Southern Hub Warehouse', location: 'Electronic City, Bengaluru', address: 'Hosur Road, Bengaluru 560100', managerId: 'usr-5', status: 'ACTIVE' },
    ];

    this.products = [
      // 5 Mobiles
      { id: 'prd-mob-1', sku: 'PRD-MOB-IP16PM', name: 'Apple iPhone 16 Pro Max 256GB Titanium', category: 'Mobiles', description: 'Flagship A18 Pro chip, 48MP fusion camera, Super Retina XDR display', standardPrice: 144900, costPrice: 125000, taxRate: 18, reorderLevel: 10, minStock: 10, maxStock: 500, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-mob-2', sku: 'PRD-MOB-S24U', name: 'Samsung Galaxy S24 Ultra 512GB Titanium Gray', category: 'Mobiles', description: 'Galaxy AI, Snapdragon 8 Gen 3, 200MP Quad Telephoto Camera, S-Pen included', standardPrice: 139999, costPrice: 118000, taxRate: 18, reorderLevel: 8, minStock: 8, maxStock: 400, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-mob-3', sku: 'PRD-MOB-PIX9P', name: 'Google Pixel 9 Pro XL 256GB Obsidian', category: 'Mobiles', description: 'Google Tensor G4, Gemini Live built-in, Pro triple rear camera system', standardPrice: 124999, costPrice: 105000, taxRate: 18, reorderLevel: 8, minStock: 8, maxStock: 400, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-mob-4', sku: 'PRD-MOB-OP12', name: 'OnePlus 12 5G 16GB/512GB Silky Black', category: 'Mobiles', description: 'Snapdragon 8 Gen 3, 4th Gen Hasselblad Camera, 100W SUPERVOOC charging', standardPrice: 69999, costPrice: 58000, taxRate: 18, reorderLevel: 15, minStock: 15, maxStock: 500, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-mob-5', sku: 'PRD-MOB-XI14U', name: 'Xiaomi 14 Ultra 512GB Leica Quad Camera', category: 'Mobiles', description: '1-inch LYT-900 sensor, Leica Summilux optical lenses, WQHD+ AMOLED', standardPrice: 99999, costPrice: 84000, taxRate: 18, reorderLevel: 6, minStock: 6, maxStock: 300, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },

      // 5 Laptops
      { id: 'prd-lap-1', sku: 'PRD-LAP-MBP16M3', name: 'Apple MacBook Pro 16" M3 Max (36GB/1TB SSD)', category: 'Laptops', description: '16-core CPU, 40-core GPU, Liquid Retina XDR screen, 22-hr battery life', standardPrice: 349900, costPrice: 298000, taxRate: 18, reorderLevel: 5, minStock: 5, maxStock: 200, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-lap-2', sku: 'PRD-LAP-XPS15', name: 'Dell XPS 15 9530 (Intel i9 13th Gen, RTX 4070, 32GB/1TB OLED)', category: 'Laptops', description: '3.5K OLED InfinityEdge touch, CNC aluminum chassis, Studio sound', standardPrice: 269990, costPrice: 228000, taxRate: 18, reorderLevel: 4, minStock: 4, maxStock: 200, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-lap-3', sku: 'PRD-LAP-X1CARB', name: 'Lenovo ThinkPad X1 Carbon Gen 12 (Core Ultra 7, 32GB/1TB)', category: 'Laptops', description: 'Ultralight carbon-fiber business laptop, AI-assisted productivity, 2.8K OLED', standardPrice: 215000, costPrice: 182000, taxRate: 18, reorderLevel: 6, minStock: 6, maxStock: 250, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-lap-4', sku: 'PRD-LAP-ROG16', name: 'ASUS ROG Zephyrus G16 OLED (Intel Ultra 9, RTX 4080, 32GB/2TB)', category: 'Laptops', description: '2.5K 240Hz ROG Nebula OLED, Slash Lighting, CNC unibody gaming ultrabook', standardPrice: 289990, costPrice: 245000, taxRate: 18, reorderLevel: 4, minStock: 4, maxStock: 150, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-lap-5', sku: 'PRD-LAP-HPSPEC', name: 'HP Spectre x360 14 2-in-1 (Intel Core Ultra 7, 16GB/1TB OLED)', category: 'Laptops', description: '9MP AI camera with night mode, 2.8K OLED HDR touch, rechargeable tilt pen', standardPrice: 164999, costPrice: 139000, taxRate: 18, reorderLevel: 5, minStock: 5, maxStock: 200, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },

      // 5 Headphones
      { id: 'prd-aud-1', sku: 'PRD-AUD-WH1000XM5', name: 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones', category: 'Headphones', description: 'Industry leading noise cancellation with two processors and 8 microphones, 30hr battery', standardPrice: 29990, costPrice: 23500, taxRate: 18, reorderLevel: 15, minStock: 15, maxStock: 600, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-aud-2', sku: 'PRD-AUD-BOSEQC', name: 'Bose QuietComfort Ultra Wireless Noise Cancelling Headphones', category: 'Headphones', description: 'Spatial audio immersion, custom sound calibration, plush acoustic cushions', standardPrice: 35900, costPrice: 28500, taxRate: 18, reorderLevel: 12, minStock: 12, maxStock: 500, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-aud-3', sku: 'PRD-AUD-APMAX', name: 'Apple AirPods Max (USB-C) - Space Gray', category: 'Headphones', description: 'Computational audio with Apple H1 chip, spatial audio with dynamic head tracking', standardPrice: 59900, costPrice: 51000, taxRate: 18, reorderLevel: 8, minStock: 8, maxStock: 300, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-aud-4', sku: 'PRD-AUD-SENN4', name: 'Sennheiser Momentum 4 Wireless Audiophile Headphones', category: 'Headphones', description: '60-hour battery life, 42mm transducer system, adaptive noise cancellation', standardPrice: 27990, costPrice: 21800, taxRate: 18, reorderLevel: 10, minStock: 10, maxStock: 400, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-aud-5', sku: 'PRD-AUD-JBLT2', name: 'JBL Tour One M2 Adaptive Noise Cancelling Over-Ear', category: 'Headphones', description: 'True adaptive noise cancelling with smart ambient, 4-mic crystal clear calls, 50h playtime', standardPrice: 19999, costPrice: 14800, taxRate: 18, reorderLevel: 15, minStock: 15, maxStock: 500, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },

      // 5 Power Banks
      { id: 'prd-pwr-1', sku: 'PRD-PWR-ANK737', name: 'Anker 737 Power Bank (PowerCore 24K 140W Fast Charge)', category: 'Power Banks', description: 'Ultra-powerful 140W two-way fast charging, smart digital display, 24,000mAh capacity', standardPrice: 14999, costPrice: 10800, taxRate: 18, reorderLevel: 20, minStock: 20, maxStock: 800, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-pwr-2', sku: 'PRD-PWR-XI50W', name: 'Xiaomi 50W HyperCharge 20000mAh Power Bank 3 Pro', category: 'Power Banks', description: '50W max flash charging for laptops & phones, triple port output, low current charging', standardPrice: 3999, costPrice: 2800, taxRate: 18, reorderLevel: 30, minStock: 30, maxStock: 1000, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-pwr-3', sku: 'PRD-PWR-BELK20K', name: 'Belkin BoostCharge Pro 20,000mAh 65W Fast Charge PD', category: 'Power Banks', description: 'Power Delivery PPS 65W, charges MacBook & smartphone simultaneously, airline approved', standardPrice: 7999, costPrice: 5900, taxRate: 18, reorderLevel: 15, minStock: 15, maxStock: 600, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-pwr-4', sku: 'PRD-PWR-UGR100W', name: 'UGREEN Nexode 100W 20000mAh Laptop Power Bank', category: 'Power Banks', description: '100W PD 3.0 ultra high speed laptop charger, TFT smart display, 13 layers safety protection', standardPrice: 8999, costPrice: 6500, taxRate: 18, reorderLevel: 18, minStock: 18, maxStock: 700, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'prd-pwr-5', sku: 'PRD-PWR-AMB20K', name: 'Ambrane PowerLit Ultra 20000mAh 100W Metal Body', category: 'Power Banks', description: 'Type-C PD fast charge for MacBooks & iPads, multi-device fast output, metallic finish', standardPrice: 4999, costPrice: 3400, taxRate: 18, reorderLevel: 25, minStock: 25, maxStock: 800, uom: 'NOS', createdAt: '2026-01-01T00:00:00Z' },
    ];

    // Seed stock inventory across warehouses
    this.inventory = [];
    const stockQuantities: Record<string, [number, number, number]> = {
      'prd-mob-1': [45, 30, 25],
      'prd-mob-2': [35, 25, 20],
      'prd-mob-3': [25, 15, 10],
      'prd-mob-4': [50, 40, 30],
      'prd-mob-5': [20, 15, 10],
      'prd-lap-1': [18, 12, 10],
      'prd-lap-2': [15, 10, 8],
      'prd-lap-3': [22, 15, 12],
      'prd-lap-4': [12, 8, 6],
      'prd-lap-5': [20, 14, 10],
      'prd-aud-1': [60, 40, 35],
      'prd-aud-2': [40, 25, 20],
      'prd-aud-3': [30, 20, 15],
      'prd-aud-4': [35, 25, 18],
      'prd-aud-5': [55, 35, 30],
      'prd-pwr-1': [75, 50, 40],
      'prd-pwr-2': [120, 80, 60],
      'prd-pwr-3': [50, 35, 25],
      'prd-pwr-4': [65, 45, 30],
      'prd-pwr-5': [90, 60, 50],
    };

    this.products.forEach(p => {
      const [q1, q2, q3] = stockQuantities[p.id] || [20, 15, 10];
      this.inventory.push({ id: `inv-${p.id}-wh-1`, productId: p.id, warehouseId: 'wh-1', quantityOnHand: q1, quantityAllocated: 0, quantityAvailable: q1, reorderLevel: p.reorderLevel });
      this.inventory.push({ id: `inv-${p.id}-wh-2`, productId: p.id, warehouseId: 'wh-2', quantityOnHand: q2, quantityAllocated: 0, quantityAvailable: q2, reorderLevel: p.reorderLevel });
      this.inventory.push({ id: `inv-${p.id}-wh-3`, productId: p.id, warehouseId: 'wh-3', quantityOnHand: q3, quantityAllocated: 0, quantityAvailable: q3, reorderLevel: p.reorderLevel });
    });

    this.leads = [
      {
        id: 'ld-1',
        leadCode: 'LD-2026-0001',
        companyName: 'Titan Enterprise Tech Ltd',
        contactPerson: 'Arun Varma',
        email: 'arun.varma@titanenterprise.in',
        phone: '+91 98200 99887',
        address: 'Express Towers, Nariman Point, Mumbai 400021',
        leadSource: 'Executive Referral',
        expectedValue: 11000000,
        status: 'QUALIFIED',
        assignedUserId: 'usr-2',
        requirementSummary: 'Requires 20 units MacBook Pro 16" and 30 units iPhone 16 Pro Max for executive rollout. Needs fast delivery at Mumbai HQ.',
        createdAt: '2026-02-18T10:00:00Z',
        updatedAt: '2026-02-19T14:30:00Z',
      },
      {
        id: 'ld-2',
        leadCode: 'LD-2026-0002',
        companyName: 'Zenith Innovations Pvt Ltd',
        contactPerson: 'Karan Mehra',
        email: 'karan@zenithinno.com',
        phone: '+91 98112 33445',
        address: 'Cyber City Phase III, Gurugram 122002',
        leadSource: 'Web Portal Inquiry',
        expectedValue: 4200000,
        status: 'NEW',
        assignedUserId: 'usr-2',
        requirementSummary: 'Looking for 15 units Dell XPS 15 laptops and 25 units Sony WH-1000XM5 headphones for developer workstations.',
        createdAt: '2026-02-22T11:15:00Z',
        updatedAt: '2026-02-22T11:15:00Z',
      }
    ];

    this.customerLedgers = [
      {
        id: 'cleg-1',
        customerId: 'cust-1',
        date: '2026-01-16',
        type: 'INVOICE',
        documentCode: 'INV-2026-0012',
        description: 'Tax Invoice for Order SO-2026-0001',
        debit: 1325000,
        credit: 0,
        balance: 1325000,
      },
      {
        id: 'cleg-2',
        customerId: 'cust-1',
        date: '2026-01-20',
        type: 'PAYMENT',
        documentCode: 'PAY-2026-0054',
        description: 'Payment received via HDFC Bank Wire (Ref: TXN-887711)',
        debit: 0,
        credit: 1325000,
        balance: 0,
      }
    ];
  }
}

export const clientDb = new ClientDatabase();
