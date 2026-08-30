# REST API & Event Specification
## Sales, Inventory, Procurement & Fulfilment ERP

---

## 1. Authentication & System Access

| Endpoint | Method | Description | Access |
| :--- | :--- | :--- | :--- |
| `/api/auth/login` | `POST` | Authenticate user, return JWT + permissions | Public |
| `/api/auth/me` | `GET` | Get current user profile and assigned roles | Authenticated |
| `/api/users` | `GET`, `POST` | List and create user accounts | Super Admin |
| `/api/roles` | `GET` | List available roles & permission matrices | Super Admin |

---

## 2. Master Data APIs

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/customers` | `GET`, `POST` | List customers, create customer profile |
| `/api/customers/:id` | `GET`, `PUT`, `DELETE` | Customer 360° profile, credit limits & order history |
| `/api/vendors` | `GET`, `POST` | List vendors, add vendor with lead times |
| `/api/vendors/:id` | `GET`, `PUT` | Vendor details, ratings, supplied categories |
| `/api/products` | `GET`, `POST` | Product catalog with reorder thresholds & prices |
| `/api/products/:id` | `GET`, `PUT` | Product detail with multi-warehouse stock breakdown |
| `/api/warehouses` | `GET`, `POST` | Warehouse master with locations and managers |

---

## 3. Module 1: Lead Management

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/leads` | `GET`, `POST` | List leads (filtered by status/rep), create lead |
| `/api/leads/:id` | `GET`, `PUT` | Lead detail, update status (`NEW` -> `CONTACTED` -> `QUALIFIED`) |
| `/api/leads/:id/convert` | `POST` | Convert qualified lead to Enquiry & auto-create customer |

---

## 4. Module 2: Enquiry Management

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/enquiries` | `GET`, `POST` | List enquiries, create new multi-item enquiry |
| `/api/enquiries/:id` | `GET`, `PUT` | Enquiry details, update requested items & specs |
| `/api/enquiries/:id/create-quotation` | `POST` | Pre-fill and generate quotation from enquiry |

---

## 5. Module 3: Quotation Management & Versioning

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/quotations` | `GET`, `POST` | List quotations (with version tags), create quote |
| `/api/quotations/:id` | `GET`, `PUT` | Quotation details, pricing calculation |
| `/api/quotations/:id/submit-approval` | `POST` | Submit quotation for manager approval if triggered |
| `/api/quotations/:id/send` | `POST` | Mark sent to customer, generate formal PDF |
| `/api/quotations/:id/accept` | `POST` | Mark accepted & trigger Sales Order creation |
| `/api/quotations/:id/revise` | `POST` | Create revision (locks V1 as audit, increments to V2) |

---

## 6. Module 4: Sales Order Management (The Hub)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/sales-orders` | `GET`, `POST` | List sales orders with live fulfilment % |
| `/api/sales-orders/:id` | `GET`, `PUT` | Complete 360° order hub (items, stock, POs, dispatch, invoice, docs) |
| `/api/sales-orders/:id/approve` | `POST` | Approve order & automatically trigger Stock Check Engine |
| `/api/sales-orders/:id/check-stock` | `POST` | Manually/Programmatically re-evaluate stock availability |
| `/api/sales-orders/:id/allocate` | `POST` | Manual warehouse stock allocation for order items |
| `/api/sales-orders/:id/auto-allocate` | `POST` | Trigger rule-based auto-allocation across warehouses |
| `/api/sales-orders/:id/cancel` | `POST` | Cancel order & safely release reserved/allocated stock |

---

## 7. Module 5 & 6: Inventory & Stock Engines

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/inventory/stock-matrix` | `GET` | SKU vs Warehouse real-time matrix (`Phys - Res - Alloc = Avail`) |
| `/api/inventory/allocation-queue` | `GET` | Orders awaiting allocation sorted by priority/date |
| `/api/inventory/movements` | `GET` | Immutable stock transaction log |
| `/api/inventory/adjust` | `POST` | Manual inventory count adjustment with audit reason |

---

## 8. Module 7, 8, 9 & 10: Procurement & Consignment Receiving

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/procurement/indents` | `GET` | List shortage indents aggregated from sales orders |
| `/api/procurement/indents/consolidate` | `POST` | Consolidate selected indents into a single Purchase Order |
| `/api/procurement/orders` | `GET`, `POST` | List & create Purchase Orders |
| `/api/procurement/orders/:id` | `GET`, `PUT` | PO details, approval status, expected delivery date |
| `/api/procurement/receipts` | `GET`, `POST` | List GRNs; Submit Goods Receipt Note (GRN) |
| `/api/procurement/receipts/inspect` | `POST` | Confirm accepted/rejected qty, lot number & storage bin |
| *System Event: `GOODS_RECEIVED`* | `INTERNAL` | Automatically updates inventory & auto-allocates to waiting SOs |

---

## 9. Module 11 & 12: Fulfilment (Dispatch & Execution)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/fulfilment/dispatch-queue` | `GET` | Orders with allocated stock ready for shipment |
| `/api/fulfilment/dispatches` | `GET`, `POST` | List dispatches; Create Dispatch Note / Packing Slip |
| `/api/fulfilment/dispatches/:id/ship` | `POST` | Confirm carrier dispatch (decrements stock, logs movement) |
| `/api/fulfilment/executions` | `GET` | List orders in post-dispatch execution |
| `/api/fulfilment/executions/:orderId/update` | `PUT` | Update execution checklist & upload customer sign-off |
| `/api/fulfilment/executions/:orderId/complete` | `POST` | Complete execution -> Auto-triggers Sales Invoice Engine |

---

## 10. Module 13: Finance (Invoices & Payments)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/finance/invoices` | `GET`, `POST` | List invoices with status & days overdue |
| `/api/finance/invoices/:id` | `GET` | Tax invoice details with GST breakdown & QR code |
| `/api/finance/invoices/:id/payments` | `POST` | Record payment against invoice (NEFT, UPI, Cheque) |

---

## 11. Approvals, Notifications & System Config

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/approvals/inbox` | `GET` | Pending approval items for logged-in user role |
| `/api/approvals/:id/action` | `POST` | Approve or Reject with comments |
| `/api/approvals/rules` | `GET`, `POST` | Dynamic workflow approval rules builder |
| `/api/notifications` | `GET`, `PUT` | User notifications list & mark read |
| `/api/reports/dashboard-kpis` | `GET` | Real-time analytics, pipeline, fulfilment velocity |
| `/api/settings` | `GET`, `PUT` | Automation triggers, invoicing rules, allocation priorities |
