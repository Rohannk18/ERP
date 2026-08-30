import { db } from '../store/database';
import { SalesInvoice, SalesInvoiceItem, Payment } from '../types';
import { eventBus } from './EventBus';

export class InvoiceEngine {
  /**
   * Generate Sales Invoice automatically from an executed/dispatched Sales Order
   */
  async generateInvoiceForOrder(salesOrderId: string, userId: string = 'system') {
    const order = db.salesOrders.find(so => so.id === salesOrderId);
    if (!order) throw new Error(`Sales Order ${salesOrderId} not found`);

    // Check if invoice already exists for this order
    const existing = db.salesInvoices.find(inv => inv.salesOrderId === order.id);
    if (existing) {
      return existing;
    }

    const customer = db.customers.find(c => c.id === order.customerId);
    const invoiceCode = db.generateCode('INV');

    const invoiceItems: SalesInvoiceItem[] = order.items.map(it => {
      const lineSubtotal = it.orderedQty * it.unitPrice;
      const lineTax = (lineSubtotal * it.taxRate) / 100;
      const lineTotal = lineSubtotal + lineTax;

      it.invoicedQty = it.orderedQty;

      return {
        id: `inv-item-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        salesInvoiceId: '', // set below
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        description: it.productName,
        quantity: it.orderedQty,
        unitPrice: it.unitPrice,
        taxRate: it.taxRate,
        taxAmount: lineTax,
        lineTotal,
      };
    });

    const subtotal = invoiceItems.reduce((s, it) => s + (it.quantity * it.unitPrice), 0);
    const taxTotal = invoiceItems.reduce((s, it) => s + it.taxAmount, 0);
    const grandTotal = subtotal + taxTotal;

    const invoiceDate = new Date().toISOString().split('T')[0];
    const dueDateObj = new Date();
    dueDateObj.setDate(dueDateObj.getDate() + (customer?.creditDays || 30));
    const dueDate = dueDateObj.toISOString().split('T')[0];

    const invoice: SalesInvoice = {
      id: `inv-${Date.now()}`,
      invoiceCode,
      salesOrderId: order.id,
      orderCode: order.orderCode,
      customerId: order.customerId,
      customerName: order.customerName,
      invoiceDate,
      dueDate,
      subtotal,
      taxTotal,
      grandTotal,
      paidAmount: 0,
      balanceAmount: grandTotal,
      status: 'ISSUED',
      paymentTerms: `${customer?.creditDays || 30} Days Net`,
      items: invoiceItems,
      createdAt: new Date().toISOString(),
    };

    invoice.items.forEach(it => (it.salesInvoiceId = invoice.id));
    db.salesInvoices.unshift(invoice);

    order.status = 'INVOICED';
    order.updatedAt = new Date().toISOString();

    await eventBus.emit('INVOICE_GENERATED', { invoiceId: invoice.id, invoiceCode: invoice.invoiceCode, orderId: order.id });

    db.logActivity(
      'INVOICE',
      invoice.id,
      userId,
      'INVOICE_AUTO_GENERATED',
      null,
      { invoiceCode, grandTotal },
      `Sales Invoice ${invoiceCode} automatically generated for ${order.orderCode} (Amount: ₹${grandTotal.toLocaleString()})`
    );

    db.sendNotification(
      'usr-7', // Finance
      `Sales Invoice Issued: ${invoiceCode}`,
      `Invoice generated for ${order.orderCode}. Total amount: ₹${grandTotal.toLocaleString()}`,
      `/finance/invoices`
    );

    return invoice;
  }

  /**
   * Record payment against an invoice
   */
  async recordPayment(params: {
    salesInvoiceId: string;
    amountPaid: number;
    paymentDate: string;
    paymentMode: 'NEFT' | 'RTGS' | 'CHEQUE' | 'UPI' | 'CARD' | 'CASH';
    transactionReference: string;
    bankAccount?: string;
    notes?: string;
    userId: string;
  }) {
    const { salesInvoiceId, amountPaid, paymentDate, paymentMode, transactionReference, bankAccount, notes, userId } = params;

    const invoice = db.salesInvoices.find(inv => inv.id === salesInvoiceId);
    if (!invoice) throw new Error(`Invoice ${salesInvoiceId} not found`);

    if (amountPaid <= 0) throw new Error('Payment amount must be greater than zero.');
    if (amountPaid > invoice.balanceAmount) {
      throw new Error(`Payment amount (₹${amountPaid}) cannot exceed outstanding balance (₹${invoice.balanceAmount}).`);
    }

    const paymentCode = db.generateCode('PAY');
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      paymentCode,
      salesInvoiceId: invoice.id,
      customerId: invoice.customerId,
      amountPaid,
      paymentDate,
      paymentMode,
      transactionReference,
      bankAccount: bankAccount || 'HDFC Bank - 50200012345678',
      notes,
      createdAt: new Date().toISOString(),
    };
    db.payments.unshift(payment);

    invoice.paidAmount += amountPaid;
    invoice.balanceAmount = Math.max(0, invoice.grandTotal - invoice.paidAmount);

    if (invoice.balanceAmount === 0) {
      invoice.status = 'PAID';
    } else {
      invoice.status = 'PARTIALLY_PAID';
    }

    // Update Sales Order payment status
    const order = db.salesOrders.find(so => so.id === invoice.salesOrderId);
    if (order) {
      const allInvoices = db.salesInvoices.filter(inv => inv.salesOrderId === order.id);
      const totalInvoiced = allInvoices.reduce((s, inv) => s + inv.grandTotal, 0);
      const totalPaid = allInvoices.reduce((s, inv) => s + inv.paidAmount, 0);

      if (totalPaid >= totalInvoiced && totalInvoiced > 0) {
        order.paymentStatus = 'PAID';
        order.status = 'COMPLETED'; // Flow completed!
      } else if (totalPaid > 0) {
        order.paymentStatus = 'PARTIAL';
      }
      order.updatedAt = new Date().toISOString();
    }

    await eventBus.emit('PAYMENT_RECEIVED', { paymentId: payment.id, paymentCode, invoiceId: invoice.id, amountPaid });

    db.logActivity(
      'PAYMENT',
      payment.id,
      userId,
      'PAYMENT_RECORDED',
      null,
      { paymentCode, amountPaid, balanceRemaining: invoice.balanceAmount },
      `Payment ${paymentCode} of ₹${amountPaid.toLocaleString()} recorded for Invoice ${invoice.invoiceCode}`
    );

    return {
      payment,
      invoice,
      order,
    };
  }
}

export const invoiceEngine = new InvoiceEngine();
