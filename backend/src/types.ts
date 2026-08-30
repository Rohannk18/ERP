// Comprehensive Type Definitions for Sales, Inventory, Procurement & Fulfilment ERP

export type UserRole = 
  | 'SUPER_ADMIN' 
  | 'SALES_EXEC' 
  | 'SALES_MGR' 
  | 'INVENTORY_MGR' 
  | 'WAREHOUSE_MGR' 
  | 'PURCHASE_MGR' 
  | 'FINANCE' 
  | 'APPROVER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  department: string;
}

export type CustomerTier = 'ENTERPRISE' | 'GOLD' | 'SILVER' | 'STANDARD';

export interface Customer {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  taxNumber: string; // GSTIN
  creditLimit: number;
  creditDays: number;
  billingAddress: string;
  shippingAddress: string;
  tier: CustomerTier;
  createdAt: string;
}

export interface Vendor {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  taxNumber: string;
  paymentTerms: string;
  leadTimeDays: number;
  performanceRating: number; // 1-5
  address: string;
  categories: string[];
  createdAt: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location: string;
  address: string;
  managerId: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: 'Mobiles' | 'Laptops' | 'Headphones' | 'Power Banks' | 'Motors' | 'Pumps' | 'Valves' | 'Automation' | 'Drives' | string;
  uom: string; // PCS, NOS, BOX, SET
  description: string;
  standardPrice: number;
  costPrice: number;
  taxRate: number; // e.g. 18 for 18% GST
  reorderLevel: number;
  minStock: number;
  maxStock: number;
  defaultVendorId?: string;
  defaultWarehouseId?: string;
  createdAt: string;
}

export interface InventoryRecord {
  id: string;
  productId: string;
  warehouseId: string;
  physicalStock: number;
  reservedStock: number;
  allocatedStock: number;
  updatedAt: string;
}

export type MovementType = 
  | 'GOODS_RECEIPT' 
  | 'STOCK_RESERVED' 
  | 'STOCK_ALLOCATED' 
  | 'ALLOCATION_RELEASED' 
  | 'DISPATCHED' 
  | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  timestamp: string;
  productId: string;
  warehouseId: string;
  movementType: MovementType;
  quantity: number;
  referenceType: 'PO' | 'GRN' | 'SO' | 'DSP' | 'ADJ';
  referenceId: string;
  userId: string;
  notes: string;
}

// Module 1: Leads
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'UNQUALIFIED' | 'CONVERTED';

export interface Lead {
  id: string;
  leadCode: string; // LD-2026-0001
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  leadSource: string;
  assignedUserId: string;
  requirementSummary: string;
  expectedValue: number;
  status: LeadStatus;
  convertedEnquiryId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// Module 2: Enquiries
export type EnquiryStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'QUOTATION_CREATED' | 'CONVERTED';

export interface EnquiryItem {
  id: string;
  productId?: string;
  productName?: string;
  customDescription: string;
  specifications: string;
  quantity: number;
  unit: string;
  targetWarehouseId?: string;
}

export interface Enquiry {
  id: string;
  enquiryCode: string;
  customerId: string;
  customerName?: string;
  leadId?: string;
  assignedUserId: string;
  enquiryDate: string;
  requiredDeliveryDate: string;
  status: EnquiryStatus;
  remarks: string;
  items: EnquiryItem[];
  createdAt: string;
}

// Module 3: Quotations
export type QuotationStatus = 'DRAFT' | 'SUBMITTED' | 'SENT_TO_CUSTOMER' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED_REVISED';
export type ApprovalStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface QuotationItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Quotation {
  id: string;
  quotationCode: string;
  versionNumber: number;
  isActiveVersion: boolean;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  enquiryId?: string;
  leadId?: string;
  createdByUserId: string;
  quotationDate: string;
  validityDate: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paymentTerms: string;
  deliveryTerms: string;
  warrantyTerms: string;
  commercialStatus: QuotationStatus;
  approvalStatus: ApprovalStatus;
  revisionNote?: string;
  items: QuotationItem[];
  createdAt: string;
}

// Module 4: Sales Orders
export type SalesOrderStatus = 
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'STOCK_CHECKING'
  | 'PARTIALLY_ALLOCATED'
  | 'PROCUREMENT_PENDING'
  | 'FULLY_ALLOCATED'
  | 'READY_FOR_DISPATCH'
  | 'PARTIALLY_DISPATCHED'
  | 'DISPATCHED'
  | 'IN_EXECUTION'
  | 'EXECUTED'
  | 'INVOICED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface SalesOrderItem {
  id: string;
  salesOrderId: string;
  productId: string;
  productName: string;
  sku: string;
  orderedQty: number;
  reservedQty: number;
  allocatedQty: number;
  shortageQty: number;
  dispatchedQty: number;
  invoicedQty: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  itemStatus: 'PENDING' | 'PARTIALLY_ALLOCATED' | 'FULLY_ALLOCATED' | 'SHORTAGE' | 'DISPATCHED';
}

export interface StockAllocation {
  id: string;
  salesOrderId: string;
  salesOrderItemId: string;
  productId: string;
  warehouseId: string;
  warehouseName?: string;
  allocatedQty: number;
  status: 'ALLOCATED' | 'DISPATCHED' | 'RELEASED';
  allocatedAt: string;
}

export interface SalesOrder {
  id: string;
  orderCode: string;
  customerId: string;
  customerName?: string;
  quotationId?: string;
  createdByUserId: string;
  orderDate: string;
  expectedDeliveryDate: string;
  billingAddress: string;
  shippingAddress: string;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  status: SalesOrderStatus;
  allocationProgress: number;
  dispatchProgress: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  items: SalesOrderItem[];
  createdAt: string;
  updatedAt: string;
}

// Module 7: Purchase Indents
export type PurchaseIndentStatus = 'DRAFT' | 'APPROVED' | 'PO_CREATED' | 'CANCELLED';

export interface PurchaseIndentItem {
  id: string;
  purchaseIndentId: string;
  salesOrderId?: string;
  salesOrderItemId?: string;
  productId: string;
  productName: string;
  sku: string;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
  targetWarehouseId: string;
  targetWarehouseName?: string;
  requiredDate: string;
  assignedVendorId?: string;
  status: 'PENDING' | 'PO_ASSIGNED' | 'RECEIVED';
}

export interface PurchaseIndent {
  id: string;
  indentCode: string;
  salesOrderId?: string;
  status: PurchaseIndentStatus;
  createdByUserId: string;
  items: PurchaseIndentItem[];
  createdAt: string;
}

// Module 9: Purchase Orders
export type PurchaseOrderStatus = 
  | 'DRAFT' 
  | 'PENDING_APPROVAL' 
  | 'APPROVED' 
  | 'SENT_TO_VENDOR' 
  | 'PARTIALLY_RECEIVED' 
  | 'FULLY_RECEIVED' 
  | 'CLOSED';

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  purchaseIndentItemId?: string;
  salesOrderId?: string;
  salesOrderItemId?: string;
  productId: string;
  productName: string;
  sku: string;
  orderedQty: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  unitRate: number;
  taxRate: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  poCode: string;
  vendorId: string;
  vendorName?: string;
  receivingWarehouseId: string;
  receivingWarehouseName?: string;
  createdByUserId: string;
  orderDate: string;
  expectedDeliveryDate: string;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  status: PurchaseOrderStatus;
  paymentTerms: string;
  items: PurchaseOrderItem[];
  createdAt: string;
}

// Module 10: Goods Receipts (GRN)
export interface GoodsReceiptItem {
  id: string;
  goodsReceiptId: string;
  purchaseOrderItemId: string;
  productId: string;
  productName: string;
  sku: string;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  rejectionReason?: string;
  batchLotNumber?: string;
  storageBin?: string;
}

export interface GoodsReceipt {
  id: string;
  grnCode: string;
  purchaseOrderId: string;
  poCode?: string;
  vendorId: string;
  vendorName?: string;
  warehouseId: string;
  warehouseName?: string;
  receivedByUserId: string;
  vendorChallanNumber: string;
  vendorChallanDate: string;
  transporterName?: string;
  vehicleNumber?: string;
  receiptDate: string;
  status: 'CONFIRMED';
  remarks?: string;
  items: GoodsReceiptItem[];
}

// Module 11: Dispatches
export interface DispatchItem {
  id: string;
  dispatchId: string;
  salesOrderItemId: string;
  productId: string;
  productName: string;
  sku: string;
  dispatchedQty: number;
}

export interface Dispatch {
  id: string;
  dispatchCode: string;
  salesOrderId: string;
  orderCode?: string;
  warehouseId: string;
  warehouseName?: string;
  customerId: string;
  customerName?: string;
  dispatchedByUserId: string;
  dispatchDate: string;
  shippingAddress: string;
  transporterName: string;
  trackingNumber: string;
  vehicleNumber: string;
  driverPhone?: string;
  status: 'PACKING' | 'READY_TO_SHIP' | 'DISPATCHED' | 'DELIVERED';
  items: DispatchItem[];
}

// Module 12: Order Execution
export interface OrderExecution {
  id: string;
  executionCode: string;
  salesOrderId: string;
  executionType: string;
  assignedTechnicianId?: string;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'PARTIALLY_COMPLETED' | 'COMPLETED';
  siteDeliveryConfirmed: boolean;
  installationCompleted: boolean;
  testingVerified: boolean;
  customerSignoffDocUrl?: string;
  executionNotes?: string;
  completedAt?: string;
  createdAt: string;
}

// Module 13: Sales Invoices & Customer Ledger
export type InvoiceStatus = 
  | 'DRAFT' 
  | 'PENDING_APPROVAL' 
  | 'APPROVED' 
  | 'ISSUED' 
  | 'PARTIALLY_PAID' 
  | 'PAID' 
  | 'OVERDUE';

export interface SalesInvoiceItem {
  id: string;
  salesInvoiceId: string;
  productId: string;
  productName: string;
  sku: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface SalesInvoice {
  id: string;
  invoiceCode: string;
  salesOrderId: string;
  orderCode?: string;
  customerId: string;
  customerName?: string;
  dispatchId?: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  status: InvoiceStatus;
  paymentTerms: string;
  items: SalesInvoiceItem[];
  createdAt: string;
}

export interface Payment {
  id: string;
  paymentCode: string;
  salesInvoiceId: string;
  customerId: string;
  amountPaid: number;
  paymentDate: string;
  paymentMode: 'NEFT' | 'RTGS' | 'CHEQUE' | 'UPI' | 'CARD' | 'CASH';
  transactionReference: string;
  bankAccount?: string;
  notes?: string;
  createdAt: string;
}

// Customer Financial Ledger
export interface CustomerLedgerEntry {
  id: string;
  customerId: string;
  date: string;
  type: 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE';
  documentCode: string;
  description: string;
  debit: number;  // Amount billed
  credit: number; // Amount received
  balance: number; // Running balance
}

// Approvals & Workflows
export interface ApprovalWorkflowRule {
  id: string;
  documentType: 'QUOTATION' | 'SALES_ORDER' | 'PURCHASE_ORDER' | 'INVOICE';
  name: string;
  minAmount: number;
  maxDiscountPercentage: number;
  requiredRole: UserRole;
  stepOrder: number;
  isActive: boolean;
}

export interface ApprovalRequest {
  id: string;
  documentType: 'QUOTATION' | 'SALES_ORDER' | 'PURCHASE_ORDER' | 'INVOICE';
  documentId: string;
  documentCode: string;
  requestedByUserId: string;
  assignedRole: UserRole;
  assignedUserId?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  comments?: string;
  actionedAt?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  entityType: 'LEAD' | 'ENQUIRY' | 'QUOTATION' | 'SALES_ORDER' | 'INVENTORY' | 'PURCHASE_INDENT' | 'PURCHASE_ORDER' | 'GOODS_RECEIPT' | 'DISPATCH' | 'EXECUTION' | 'INVOICE' | 'PAYMENT' | 'PRODUCT';
  entityId: string;
  userId: string;
  action: string;
  oldValues?: any;
  newValues?: any;
  notes?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  linkUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export interface SystemSettings {
  invoiceTrigger: 'ON_SALES_ORDER' | 'ON_DISPATCH' | 'ON_DELIVERY' | 'ON_EXECUTION' | 'MANUAL';
  allocationStrategy: 'FIFO' | 'NEAREST_WAREHOUSE' | 'CUSTOMER_TIER' | 'DELIVERY_DATE';
  autoStockCheckOnApproval: boolean;
  autoIndentOnShortage: boolean;
  autoAllocateOnGRN: boolean;
  allowPartialDispatch: boolean;
}
