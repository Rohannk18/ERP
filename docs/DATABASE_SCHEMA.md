# Relational Database Schema Architecture
## Sales, Inventory, Procurement & Fulfilment ERP

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    CUSTOMERS ||--o{ LEADS : has
    CUSTOMERS ||--o{ ENQUIRIES : places
    LEADS ||--o| ENQUIRIES : converts_to
    ENQUIRIES ||--o{ QUOTATIONS : generates
    QUOTATIONS ||--o{ QUOTATION_ITEMS : contains
    QUOTATIONS ||--o| SALES_ORDERS : converts_to
    SALES_ORDERS ||--o{ SALES_ORDER_ITEMS : contains
    PRODUCTS ||--o{ INVENTORY : tracks
    WAREHOUSES ||--o{ INVENTORY : stores
    SALES_ORDER_ITEMS ||--o{ STOCK_ALLOCATIONS : allocates
    SALES_ORDER_ITEMS ||--o{ PURCHASE_INDENT_ITEMS : generates_shortage
    PURCHASE_INDENTS ||--o{ PURCHASE_INDENT_ITEMS : contains
    VENDORS ||--o{ PURCHASE_ORDERS : supplies
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : contains
    PURCHASE_ORDER_ITEMS ||--o{ GOODS_RECEIPT_ITEMS : receives
    GOODS_RECEIPTS ||--o{ GOODS_RECEIPT_ITEMS : contains
    SALES_ORDERS ||--o{ DISPATCHES : ships
    DISPATCHES ||--o{ DISPATCH_ITEMS : contains
    SALES_ORDERS ||--o{ ORDER_EXECUTIONS : executes
    SALES_ORDERS ||--o{ SALES_INVOICES : bills
    SALES_INVOICES ||--o{ PAYMENTS : settles
    APPROVAL_WORKFLOWS ||--o{ APPROVAL_REQUESTS : enforces
```

---

## 2. Core Tables Specification

### 2.1 Users, Roles & Permissions
```sql
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    department TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE roles (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL, -- SUPER_ADMIN, SALES_EXEC, SALES_MGR, INVENTORY_MGR, WAREHOUSE_MGR, PURCHASE_MGR, FINANCE, APPROVER
    description TEXT
);

CREATE TABLE user_roles (
    user_id TEXT REFERENCES users(id),
    role_id TEXT REFERENCES roles(id),
    PRIMARY KEY (user_id, role_id)
);
```

### 2.2 Master Data: Customers, Vendors, Products & Warehouses
```sql
CREATE TABLE customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    company_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    tax_number TEXT,
    credit_limit REAL DEFAULT 0,
    credit_days INTEGER DEFAULT 30,
    billing_address TEXT,
    shipping_address TEXT,
    tier TEXT DEFAULT 'STANDARD', -- ENTERPRISE, GOLD, SILVER, STANDARD
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vendors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    company_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    tax_number TEXT,
    payment_terms TEXT DEFAULT '30_DAYS_NET',
    lead_time_days INTEGER DEFAULT 7,
    performance_rating REAL DEFAULT 5.0,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE warehouses (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL, -- WH-MUM, WH-DEL, WH-BLR
    name TEXT NOT NULL,
    location TEXT,
    address TEXT,
    manager_id TEXT REFERENCES users(id),
    status TEXT DEFAULT 'ACTIVE'
);

CREATE TABLE products (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    uom TEXT NOT NULL DEFAULT 'PCS',
    description TEXT,
    standard_price REAL NOT NULL,
    cost_price REAL NOT NULL,
    tax_rate REAL DEFAULT 18.0, -- GST %
    reorder_level INTEGER DEFAULT 10,
    min_stock INTEGER DEFAULT 5,
    max_stock INTEGER DEFAULT 1000,
    default_vendor_id TEXT REFERENCES vendors(id),
    default_warehouse_id TEXT REFERENCES warehouses(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.3 Inventory, Stock Allocations & Movements
```sql
-- Live Stock Balance per Product per Warehouse
CREATE TABLE inventory (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    physical_stock REAL DEFAULT 0,
    reserved_stock REAL DEFAULT 0,
    allocated_stock REAL DEFAULT 0,
    -- available_stock is always computed as: physical_stock - reserved_stock - allocated_stock
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_id, warehouse_id)
);

CREATE TABLE stock_allocations (
    id TEXT PRIMARY KEY,
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id),
    sales_order_item_id TEXT NOT NULL REFERENCES sales_order_items(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    allocated_qty REAL NOT NULL,
    status TEXT DEFAULT 'ALLOCATED', -- ALLOCATED, DISPATCHED, RELEASED
    allocated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stock_movements (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    movement_type TEXT NOT NULL, -- GOODS_RECEIPT, STOCK_RESERVED, STOCK_ALLOCATED, ALLOCATION_RELEASED, DISPATCHED, ADJUSTMENT
    quantity REAL NOT NULL, -- positive or negative
    reference_type TEXT, -- PO, GRN, SO, DSP, ADJ
    reference_id TEXT,
    user_id TEXT REFERENCES users(id),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.4 Sales: Leads, Enquiries, Quotations & Sales Orders
```sql
CREATE TABLE leads (
    id TEXT PRIMARY KEY,
    lead_code TEXT UNIQUE NOT NULL, -- LD-2026-0001
    company_name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    lead_source TEXT,
    assigned_user_id TEXT REFERENCES users(id),
    requirement_summary TEXT,
    expected_value REAL,
    status TEXT DEFAULT 'NEW', -- NEW, CONTACTED, QUALIFIED, UNQUALIFIED, CONVERTED
    converted_enquiry_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE enquiries (
    id TEXT PRIMARY KEY,
    enquiry_code TEXT UNIQUE NOT NULL, -- ENQ-2026-0001
    customer_id TEXT NOT NULL REFERENCES customers(id),
    lead_id TEXT REFERENCES leads(id),
    assigned_user_id TEXT REFERENCES users(id),
    enquiry_date DATE NOT NULL,
    required_delivery_date DATE NOT NULL,
    status TEXT DEFAULT 'DRAFT', -- DRAFT, SUBMITTED, IN_REVIEW, QUOTATION_CREATED, CONVERTED
    remarks TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE enquiry_items (
    id TEXT PRIMARY KEY,
    enquiry_id TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id),
    custom_description TEXT,
    specifications TEXT,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL,
    target_warehouse_id TEXT REFERENCES warehouses(id)
);

CREATE TABLE quotations (
    id TEXT PRIMARY KEY,
    quotation_code TEXT NOT NULL, -- QT-2026-0001
    version_number INTEGER NOT NULL DEFAULT 1, -- 1, 2, 3
    is_active_version BOOLEAN DEFAULT TRUE,
    customer_id TEXT NOT NULL REFERENCES customers(id),
    enquiry_id TEXT REFERENCES enquiries(id),
    created_by_user_id TEXT REFERENCES users(id),
    quotation_date DATE NOT NULL,
    validity_date DATE NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    discount_total REAL NOT NULL DEFAULT 0,
    tax_total REAL NOT NULL DEFAULT 0,
    grand_total REAL NOT NULL DEFAULT 0,
    payment_terms TEXT,
    delivery_terms TEXT,
    warranty_terms TEXT,
    commercial_status TEXT DEFAULT 'DRAFT', -- DRAFT, SUBMITTED, SENT_TO_CUSTOMER, ACCEPTED, REJECTED, SUPERSEDED
    approval_status TEXT DEFAULT 'NOT_REQUIRED', -- NOT_REQUIRED, PENDING, APPROVED, REJECTED
    revision_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(quotation_code, version_number)
);

CREATE TABLE quotation_items (
    id TEXT PRIMARY KEY,
    quotation_id TEXT NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    description TEXT,
    quantity REAL NOT NULL,
    unit_price REAL NOT NULL,
    discount_percentage REAL DEFAULT 0,
    discount_amount REAL DEFAULT 0,
    tax_rate REAL DEFAULT 18.0,
    tax_amount REAL DEFAULT 0,
    line_total REAL NOT NULL
);

CREATE TABLE sales_orders (
    id TEXT PRIMARY KEY,
    order_code TEXT UNIQUE NOT NULL, -- SO-2026-0001
    customer_id TEXT NOT NULL REFERENCES customers(id),
    quotation_id TEXT REFERENCES quotations(id),
    created_by_user_id TEXT REFERENCES users(id),
    order_date DATE NOT NULL,
    expected_delivery_date DATE NOT NULL,
    billing_address TEXT,
    shipping_address TEXT,
    subtotal REAL NOT NULL DEFAULT 0,
    tax_total REAL NOT NULL DEFAULT 0,
    grand_total REAL NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'DRAFT', 
    -- DRAFT, PENDING_APPROVAL, APPROVED, STOCK_CHECKING, PARTIALLY_ALLOCATED, PROCUREMENT_PENDING, 
    -- FULLY_ALLOCATED, READY_FOR_DISPATCH, PARTIALLY_DISPATCHED, DISPATCHED, IN_EXECUTION, EXECUTED, INVOICED, COMPLETED, CANCELLED
    allocation_progress REAL DEFAULT 0, -- percentage 0 - 100
    dispatch_progress REAL DEFAULT 0,   -- percentage 0 - 100
    payment_status TEXT DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sales_order_items (
    id TEXT PRIMARY KEY,
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    ordered_qty REAL NOT NULL,
    reserved_qty REAL DEFAULT 0,
    allocated_qty REAL DEFAULT 0,
    shortage_qty REAL DEFAULT 0,
    dispatched_qty REAL DEFAULT 0,
    invoiced_qty REAL DEFAULT 0,
    unit_price REAL NOT NULL,
    tax_rate REAL DEFAULT 18.0,
    tax_amount REAL DEFAULT 0,
    line_total REAL NOT NULL,
    item_status TEXT DEFAULT 'PENDING' -- PENDING, PARTIALLY_ALLOCATED, FULLY_ALLOCATED, SHORTAGE, DISPATCHED
);
```

### 2.5 Procurement: Indents, Purchase Orders & Consignment Receipts (GRN)
```sql
CREATE TABLE purchase_indents (
    id TEXT PRIMARY KEY,
    indent_code TEXT UNIQUE NOT NULL, -- IND-2026-0001
    sales_order_id TEXT REFERENCES sales_orders(id),
    status TEXT DEFAULT 'DRAFT', -- DRAFT, APPROVED, PO_CREATED, CANCELLED
    created_by_user_id TEXT REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE purchase_indent_items (
    id TEXT PRIMARY KEY,
    purchase_indent_id TEXT NOT NULL REFERENCES purchase_indents(id) ON DELETE CASCADE,
    sales_order_item_id TEXT REFERENCES sales_order_items(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    required_qty REAL NOT NULL,
    available_qty REAL NOT NULL,
    shortage_qty REAL NOT NULL,
    target_warehouse_id TEXT REFERENCES warehouses(id),
    required_date DATE NOT NULL,
    assigned_vendor_id TEXT REFERENCES vendors(id),
    status TEXT DEFAULT 'PENDING' -- PENDING, PO_ASSIGNED, RECEIVED
);

CREATE TABLE purchase_orders (
    id TEXT PRIMARY KEY,
    po_code TEXT UNIQUE NOT NULL, -- PO-2026-0001
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    receiving_warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    created_by_user_id TEXT REFERENCES users(id),
    order_date DATE NOT NULL,
    expected_delivery_date DATE NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    tax_total REAL NOT NULL DEFAULT 0,
    grand_total REAL NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'DRAFT', -- DRAFT, PENDING_APPROVAL, APPROVED, SENT_TO_VENDOR, PARTIALLY_RECEIVED, FULLY_RECEIVED, CLOSED
    payment_terms TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE purchase_order_items (
    id TEXT PRIMARY KEY,
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    purchase_indent_item_id TEXT REFERENCES purchase_indent_items(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    ordered_qty REAL NOT NULL,
    received_qty REAL DEFAULT 0,
    accepted_qty REAL DEFAULT 0,
    rejected_qty REAL DEFAULT 0,
    unit_rate REAL NOT NULL,
    tax_rate REAL DEFAULT 18.0,
    line_total REAL NOT NULL
);

CREATE TABLE goods_receipts (
    id TEXT PRIMARY KEY,
    grn_code TEXT UNIQUE NOT NULL, -- GRN-2026-0001
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id),
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    received_by_user_id TEXT REFERENCES users(id),
    vendor_challan_number TEXT,
    vendor_challan_date DATE,
    transporter_name TEXT,
    vehicle_number TEXT,
    receipt_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'CONFIRMED',
    remarks TEXT
);

CREATE TABLE goods_receipt_items (
    id TEXT PRIMARY KEY,
    goods_receipt_id TEXT NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
    purchase_order_item_id TEXT NOT NULL REFERENCES purchase_order_items(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    received_qty REAL NOT NULL,
    accepted_qty REAL NOT NULL,
    rejected_qty REAL DEFAULT 0,
    rejection_reason TEXT,
    batch_lot_number TEXT,
    storage_bin TEXT
);
```

### 2.6 Fulfilment: Dispatches & Order Execution
```sql
CREATE TABLE dispatches (
    id TEXT PRIMARY KEY,
    dispatch_code TEXT UNIQUE NOT NULL, -- DSP-2026-0001
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
    customer_id TEXT NOT NULL REFERENCES customers(id),
    dispatched_by_user_id TEXT REFERENCES users(id),
    dispatch_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    shipping_address TEXT NOT NULL,
    transporter_name TEXT,
    tracking_number TEXT,
    vehicle_number TEXT,
    driver_phone TEXT,
    status TEXT DEFAULT 'DISPATCHED' -- PACKING, READY_TO_SHIP, DISPATCHED, DELIVERED
);

CREATE TABLE dispatch_items (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
    sales_order_item_id TEXT NOT NULL REFERENCES sales_order_items(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    dispatched_qty REAL NOT NULL
);

CREATE TABLE order_executions (
    id TEXT PRIMARY KEY,
    execution_code TEXT UNIQUE NOT NULL, -- EX-2026-0001
    sales_order_id TEXT UNIQUE NOT NULL REFERENCES sales_orders(id),
    execution_type TEXT DEFAULT 'DELIVERY_INSTALLATION',
    assigned_technician_id TEXT REFERENCES users(id),
    status TEXT DEFAULT 'NOT_STARTED', -- NOT_STARTED, IN_PROGRESS, PARTIALLY_COMPLETED, COMPLETED
    site_delivery_confirmed BOOLEAN DEFAULT FALSE,
    installation_completed BOOLEAN DEFAULT FALSE,
    testing_verified BOOLEAN DEFAULT FALSE,
    customer_signoff_doc_url TEXT,
    execution_notes TEXT,
    completed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.7 Finance: Invoices & Payments
```sql
CREATE TABLE sales_invoices (
    id TEXT PRIMARY KEY,
    invoice_code TEXT UNIQUE NOT NULL, -- INV-2026-0001
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id),
    customer_id TEXT NOT NULL REFERENCES customers(id),
    dispatch_id TEXT REFERENCES dispatches(id),
    invoice_date DATE NOT NULL,
    due_date DATE NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    tax_total REAL NOT NULL DEFAULT 0,
    grand_total REAL NOT NULL DEFAULT 0,
    paid_amount REAL DEFAULT 0,
    balance_amount REAL NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'ISSUED', -- DRAFT, PENDING_APPROVAL, APPROVED, ISSUED, PARTIALLY_PAID, PAID, OVERDUE
    payment_terms TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sales_invoice_items (
    id TEXT PRIMARY KEY,
    sales_invoice_id TEXT NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    description TEXT,
    quantity REAL NOT NULL,
    unit_price REAL NOT NULL,
    tax_rate REAL DEFAULT 18.0,
    tax_amount REAL DEFAULT 0,
    line_total REAL NOT NULL
);

CREATE TABLE payments (
    id TEXT PRIMARY KEY,
    payment_code TEXT UNIQUE NOT NULL, -- PAY-2026-0001
    sales_invoice_id TEXT NOT NULL REFERENCES sales_invoices(id),
    customer_id TEXT NOT NULL REFERENCES customers(id),
    amount_paid REAL NOT NULL,
    payment_date DATE NOT NULL,
    payment_mode TEXT NOT NULL, -- NEFT, RTGS, CHEQUE, UPI, CARD, CASH
    transaction_reference TEXT NOT NULL,
    bank_account TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.8 System: Dynamic Approvals, Activity Logs & Notifications
```sql
CREATE TABLE approval_workflows (
    id TEXT PRIMARY KEY,
    document_type TEXT NOT NULL, -- QUOTATION, SALES_ORDER, PURCHASE_ORDER, INVOICE
    name TEXT NOT NULL,
    min_amount REAL DEFAULT 0,
    max_discount_percentage REAL DEFAULT 100,
    required_role_id TEXT NOT NULL REFERENCES roles(id),
    step_order INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE approval_requests (
    id TEXT PRIMARY KEY,
    document_type TEXT NOT NULL,
    document_id TEXT NOT NULL,
    document_code TEXT NOT NULL,
    requested_by_user_id TEXT REFERENCES users(id),
    assigned_role_id TEXT REFERENCES roles(id),
    assigned_user_id TEXT REFERENCES users(id),
    status TEXT DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED
    comments TEXT,
    actioned_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE activity_logs (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL, -- LEAD, ENQUIRY, QUOTATION, ORDER, INVENTORY, PO, GRN, DISPATCH, INVOICE
    entity_id TEXT NOT NULL,
    user_id TEXT REFERENCES users(id),
    action TEXT NOT NULL,
    old_values TEXT, -- JSON
    new_values TEXT, -- JSON
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link_url TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```
