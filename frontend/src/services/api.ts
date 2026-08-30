import {
  User, Customer, Vendor, Warehouse, Product, ProductMatrixItem,
  StockMovement, Lead, Enquiry, Quotation, SalesOrder,
  PurchaseIndent, PurchaseOrder, GoodsReceipt, Dispatch, OrderExecution,
  SalesInvoice, Payment, ApprovalRequest, ApprovalWorkflowRule,
  ActivityLog, NotificationItem, SystemSettings, OrderHubResponse, CustomerLedgerResponse
} from '../types';
import { clientDb } from './clientDatabase';

const API_BASE = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000/api' : '/api');

async function fetchJson<T>(url: string, options?: RequestInit, fallbackFn?: () => T | Promise<T>): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (res.ok) {
      return await res.json();
    }
    // If backend returns 404 or 500 in standalone static Netlify mode, use fallback
    if (fallbackFn) {
      return await fallbackFn();
    }
    let errorMsg = `HTTP ${res.status}: ${res.statusText}`;
    try {
      const errData = await res.json();
      if (errData.error) errorMsg = errData.error;
    } catch {}
    throw new Error(errorMsg);
  } catch (err: any) {
    if (fallbackFn) {
      return await fallbackFn();
    }
    throw err;
  }
}

export const api = {
  // Master Data
  getUsers: () => fetchJson<User[]>('/users', undefined, () => clientDb.getUsers()),
  getCustomers: () => fetchJson<Customer[]>('/customers', undefined, () => clientDb.getCustomers()),
  createCustomer: (data: Partial<Customer>) => fetchJson<Customer>('/customers', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createCustomer(data)),
  getCustomerLedger: (id: string) => fetchJson<CustomerLedgerResponse>(`/customers/${id}/ledger`, undefined, () => clientDb.getCustomerLedger(id)),
  getVendors: () => fetchJson<Vendor[]>('/vendors', undefined, () => clientDb.getVendors()),
  createVendor: (data: Partial<Vendor>) => fetchJson<Vendor>('/vendors', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createVendor(data)),
  getWarehouses: () => fetchJson<Warehouse[]>('/warehouses', undefined, () => clientDb.getWarehouses()),
  getProducts: () => fetchJson<Product[]>('/products', undefined, () => clientDb.getProducts()),
  createProduct: (data: any) => fetchJson<Product>('/products', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createProduct(data)),

  // Leads
  getLeads: () => fetchJson<Lead[]>('/leads', undefined, () => clientDb.getLeads()),
  createLead: (data: Partial<Lead>) => fetchJson<Lead>('/leads', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createLead(data)),
  updateLead: (id: string, data: Partial<Lead>) => fetchJson<Lead>(`/leads/${id}`, { method: 'PUT', body: JSON.stringify(data) }, () => clientDb.updateLead(id, data)),
  convertLead: (id: string, data: any) => fetchJson<{ lead: Lead; enquiry: Enquiry; customer: Customer }>(`/leads/${id}/convert`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.convertLead(id, data)),

  // Enquiries
  getEnquiries: () => fetchJson<Enquiry[]>('/enquiries', undefined, () => clientDb.getEnquiries()),
  createEnquiry: (data: Partial<Enquiry>) => fetchJson<Enquiry>('/enquiries', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createEnquiry(data)),

  // Quotations
  getQuotations: () => fetchJson<Quotation[]>('/quotations', undefined, () => clientDb.getQuotations()),
  createQuotation: (data: any) => fetchJson<Quotation>('/quotations', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createQuotation(data)),
  reviseQuotation: (id: string, data: { revisionNote: string; items?: any[]; userId?: string }) =>
    fetchJson<Quotation>(`/quotations/${id}/revise`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.reviseQuotation(id, data)),
  submitQuotationApproval: (id: string) =>
    fetchJson<{ quote: Quotation; approvalRequired: boolean; request?: ApprovalRequest }>(`/quotations/${id}/submit-approval`, { method: 'POST' }, () => clientDb.submitQuotationApproval(id)),
  acceptQuotation: (id: string, data?: any) =>
    fetchJson<{ quote: Quotation; order: SalesOrder }>(`/quotations/${id}/accept`, { method: 'POST', body: JSON.stringify(data || {}) }, () => clientDb.acceptQuotation(id, data)),
  sendQuotationEmail: (id: string, userId?: string) =>
    fetchJson<{ success: boolean; quote: Quotation }>(`/quotations/${id}/send-email`, { method: 'POST', body: JSON.stringify({ userId }) }, () => clientDb.sendQuotationEmail(id, userId)),

  // Sales Orders & 360 Hub
  getSalesOrders: () => fetchJson<SalesOrder[]>('/sales-orders', undefined, () => clientDb.getSalesOrders()),
  getOrderHub: (id: string) => fetchJson<OrderHubResponse>(`/sales-orders/${id}`, undefined, () => clientDb.getOrderHub(id)),
  approveSalesOrder: (id: string, userId?: string) =>
    fetchJson<{ order: SalesOrder; checkResult: any }>(`/sales-orders/${id}/approve`, { method: 'POST', body: JSON.stringify({ userId }) }, () => ({ order: clientDb.salesOrders.find(s => s.id === id) || clientDb.salesOrders[0], checkResult: { canFulfill: true } })),
  checkOrderStock: (id: string, userId?: string) =>
    fetchJson<any>(`/sales-orders/${id}/check-stock`, { method: 'POST', body: JSON.stringify({ userId }) }, () => ({ canFulfill: true, shortages: [] })),
  manualAllocate: (id: string, data: { salesOrderItemId: string; allocations: { warehouseId: string; quantity: number }[]; userId?: string }) =>
    fetchJson<SalesOrder>(`/sales-orders/${id}/manual-allocate`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.autoAllocate(id)),
  autoAllocate: (id: string, userId?: string) =>
    fetchJson<SalesOrder>(`/sales-orders/${id}/auto-allocate`, { method: 'POST', body: JSON.stringify({ userId }) }, () => clientDb.autoAllocate(id)),
  releaseAllocation: (id: string, userId?: string) =>
    fetchJson<SalesOrder>(`/sales-orders/${id}/release-allocation`, { method: 'POST', body: JSON.stringify({ userId }) }, () => clientDb.salesOrders.find(s => s.id === id) || clientDb.salesOrders[0]),

  // Inventory
  getInventoryMatrix: () => fetchJson<ProductMatrixItem[]>('/inventory/matrix', undefined, () => clientDb.getInventoryMatrix()),
  getStockMovements: () => fetchJson<StockMovement[]>('/inventory/movements', undefined, () => clientDb.getStockMovements()),

  // Procurement
  getPurchaseIndents: () => fetchJson<PurchaseIndent[]>('/procurement/indents', undefined, () => clientDb.getPurchaseIndents()),
  consolidateIndents: (data: { indentItemIds: string[]; vendorId: string; receivingWarehouseId: string; expectedDeliveryDate: string; paymentTerms?: string; userId?: string }) =>
    fetchJson<PurchaseOrder>('/procurement/indents/consolidate', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.purchaseOrders[0]),
  getPurchaseOrders: () => fetchJson<PurchaseOrder[]>('/procurement/orders', undefined, () => clientDb.getPurchaseOrders()),
  getGoodsReceipts: () => fetchJson<GoodsReceipt[]>('/procurement/receipts', undefined, () => clientDb.getGoodsReceipts()),
  submitGoodsReceipt: (data: any) =>
    fetchJson<{ grn: GoodsReceipt; autoAllocationsTriggered: any[] }>('/procurement/receipts', { method: 'POST', body: JSON.stringify(data) }, () => ({ grn: clientDb.goodsReceipts[0] || ({} as any), autoAllocationsTriggered: [] })),

  // Fulfilment
  getDispatches: () => fetchJson<Dispatch[]>('/fulfilment/dispatches', undefined, () => clientDb.getDispatches()),
  createDispatch: (data: any) => fetchJson<Dispatch>('/fulfilment/dispatches', { method: 'POST', body: JSON.stringify(data) }, () => clientDb.createDispatch(data)),
  deliverDispatch: (id: string, userId?: string) => fetchJson<{ dispatch: Dispatch; execution: OrderExecution; order: SalesOrder }>(`/fulfilment/dispatches/${id}/deliver`, { method: 'POST', body: JSON.stringify({ userId }) }, () => clientDb.deliverDispatch(id)),
  getExecutions: () => fetchJson<OrderExecution[]>('/fulfilment/executions', undefined, () => clientDb.getExecutions()),
  updateExecution: (orderId: string, data: any) => fetchJson<{ execution: OrderExecution; order: SalesOrder }>(`/fulfilment/executions/${orderId}/update`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.updateExecution(orderId, data)),

  // Finance & Payments
  getInvoices: () => fetchJson<SalesInvoice[]>('/finance/invoices', undefined, () => clientDb.getInvoices()),
  generateInvoice: (orderId: string, userId?: string) => fetchJson<SalesInvoice>(`/finance/invoices/generate/${orderId}`, { method: 'POST', body: JSON.stringify({ userId }) }, () => clientDb.generateInvoice(orderId)),
  recordPayment: (invoiceId: string, data: any) => fetchJson<{ payment: Payment; invoice: SalesInvoice; order?: SalesOrder }>(`/finance/invoices/${invoiceId}/payment`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.recordPayment(invoiceId, data)),
  recordOrderPayment: (orderId: string, data: any) => fetchJson<{ payment: Payment; order: SalesOrder }>(`/sales-orders/${orderId}/advance-payment`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.recordOrderPayment(orderId, data)),
  getPayments: () => fetchJson<Payment[]>('/finance/payments', undefined, () => clientDb.getPayments()),

  // Approvals & System
  getApprovalInbox: () => fetchJson<ApprovalRequest[]>('/approvals/inbox', undefined, () => clientDb.getApprovalInbox()),
  actionApproval: (id: string, data: { action: 'APPROVED' | 'REJECTED'; comments: string; userId?: string }) =>
    fetchJson<ApprovalRequest>(`/approvals/requests/${id}/action`, { method: 'POST', body: JSON.stringify(data) }, () => clientDb.approvalRequests[0]),
  getApprovalRules: () => fetchJson<ApprovalWorkflowRule[]>('/approvals/rules', undefined, () => clientDb.getApprovalRules()),
  getActivityLogs: () => fetchJson<ActivityLog[]>('/activity-logs', undefined, () => clientDb.getActivityLogs()),
  getNotifications: () => fetchJson<NotificationItem[]>('/notifications', undefined, () => clientDb.getNotifications()),
  markNotificationRead: (id: string) => fetchJson<NotificationItem>(`/notifications/${id}/read`, { method: 'PUT' }, () => ({ id, isRead: true } as any)),
  getSettings: () => fetchJson<SystemSettings>('/settings', undefined, () => clientDb.getSettings()),
  updateSettings: (data: Partial<SystemSettings>) => fetchJson<SystemSettings>('/settings', { method: 'PUT', body: JSON.stringify(data) }, () => clientDb.updateSettings(data)),
  getDashboardKPIs: () => fetchJson<any>('/reports/dashboard-kpis', undefined, () => clientDb.getDashboardKPIs()),
};
