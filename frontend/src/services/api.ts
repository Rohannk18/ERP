import {
  User, Customer, Vendor, Warehouse, Product, ProductMatrixItem,
  StockMovement, Lead, Enquiry, Quotation, SalesOrder,
  PurchaseIndent, PurchaseOrder, GoodsReceipt, Dispatch, OrderExecution,
  SalesInvoice, Payment, ApprovalRequest, ApprovalWorkflowRule,
  ActivityLog, NotificationItem, SystemSettings, OrderHubResponse, CustomerLedgerResponse
} from '../types';
import { clientDb } from './clientDatabase';

const API_BASE = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000/api' : '/api');

/**
 * Offline demo mode (e.g. a static Netlify preview with no backend).
 * Only when VITE_DEMO_MODE=true does the app use the in-browser sample database.
 * In normal mode every call goes to the API and real errors are shown to the user,
 * so a failed save is never reported as a success.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

const TOKEN_KEY = 'quantum_erp_token';
export const authToken = {
  get: () => (typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

async function fetchJson<T>(url: string, options?: RequestInit, demoFn?: () => T | Promise<T>): Promise<T> {
  if (DEMO_MODE) {
    if (demoFn) return await demoFn();
    throw new ApiError(501, 'This action is not available in demo mode');
  }
  const token = authToken.get();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the ERP server. Check that the backend is running.');
  }

  if (res.ok) return (await res.json()) as T;

  let message = `HTTP ${res.status}: ${res.statusText}`;
  let code: string | undefined;
  try {
    const body = await res.json();
    if (body.error) message = body.error;
    code = body.code;
  } catch {
    /* non-JSON error body */
  }
  if (res.status === 401 && !url.startsWith('/auth/')) {
    authToken.clear();
    window.dispatchEvent(new Event('erp:unauthorized'));
  }
  throw new ApiError(res.status, message, code);
}

/** Generic JSON call for the newer modules. */
export const http = {
  get: <T,>(url: string) => fetchJson<T>(url),
  post: <T,>(url: string, body: unknown = {}) => fetchJson<T>(url, { method: 'POST', body: JSON.stringify(body) }),
  put: <T,>(url: string, body: unknown = {}) => fetchJson<T>(url, { method: 'PUT', body: JSON.stringify(body) }),
};

/** Download (or open in a new tab) a PDF / Excel file from the API using the signed-in session. */
export async function downloadFile(url: string, filename: string, openInTab = false) {
  const token = authToken.get();
  const res = await fetch(`${API_BASE}${url}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      msg = (await res.json()).error ?? msg;
    } catch {
      /* binary */
    }
    throw new ApiError(res.status, msg);
  }
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  if (openInTab) {
    window.open(href, '_blank');
  } else {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

export interface AuthResponse {
  token: string;
  user: User;
  permissions: string[];
}

export const api = {
  // Authentication
  login: (email: string, password: string) =>
    fetchJson<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (data: { name: string; email: string; password: string; company?: string }) =>
    fetchJson<{ pending: boolean; message?: string } & Partial<AuthResponse>>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  me: () => fetchJson<{ user: User; permissions: string[] }>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchJson<{ success: boolean }>('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
  getPerformance: () => fetchJson<{ leadConversionRate: number | null; quoteWinRate: number | null; avgFulfilmentDays: number | null; vendorOnTimeRate: number | null; sample: Record<string, number> }>('/reports/performance', undefined, () => ({ leadConversionRate: null, quoteWinRate: null, avgFulfilmentDays: null, vendorOnTimeRate: null, sample: {} })),
  cancelSalesOrder: (id: string, reason: string) => fetchJson<SalesOrder>(`/sales-orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),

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
