# Master Screen-by-Screen Product Specification
## Sales, Inventory, Procurement & Order Fulfilment ERP

---

## 1. Global System Shell & Navigation

### 1.1 Global Layout Hierarchy
- **Top Header Bar**:
  - **Company Selector / Workspace Badge**: Displays current active company / subsidiary.
  - **Global Command Search (`Ctrl+K`)**: Instant search across Leads, Enquiries, Quotations, Sales Orders, Products, Purchase Orders, Dispatches, and Invoices with keyboard navigation.
  - **Quick Action Menu (`+`)**: Create Lead, Create Enquiry, Quick Quotation, Direct Order, Stock Adjustment, Create Indent.
  - **Role Persona Switcher (Development & Admin)**: Dropdown to toggle view between `Super Admin`, `Sales Executive`, `Sales Manager`, `Inventory Manager`, `Warehouse Manager`, `Purchase Manager`, `Accounts/Finance`, and `Approver`.
  - **Notification Center Bell**: Real-time counter badge with flyout drawer showing trigger events (e.g. "Quotation Q-2026-004 requires your approval", "Stock shortage detected on SO-2026-012", "Consignment GRN-882 received & auto-allocated").
  - **User Profile Menu**: User Avatar, Name, Role badge, Preferences, Theme Toggle, Logout.

- **Collapsible Sidebar Navigation**:
  - **Dashboard**: Executive Overview, KPI Summary.
  - **Sales**:
    - Leads (`/sales/leads`)
    - Enquiries (`/sales/enquiries`)
    - Quotations (`/sales/quotations`)
    - Sales Orders (`/sales/orders`) - *Core Hub*
    - Customers (`/sales/customers`)
  - **Inventory**:
    - Product Master (`/inventory/products`)
    - Warehouse Stock Matrix (`/inventory/stock`)
    - Stock Allocation Workbench (`/inventory/allocation`)
    - Stock Movements / Audit Ledger (`/inventory/movements`)
    - Warehouses (`/inventory/warehouses`)
  - **Procurement**:
    - Purchase Indents (`/procurement/indents`)
    - Purchase Orders (`/procurement/orders`)
    - Goods Receipt (GRN) (`/procurement/receipts`)
    - Vendors (`/procurement/vendors`)
  - **Fulfilment**:
    - Dispatch Management (`/fulfilment/dispatch`)
    - Order Execution (`/fulfilment/execution`)
  - **Finance**:
    - Sales Invoices (`/finance/invoices`)
    - Payments (`/finance/payments`)
  - **Workflows & Approvals**:
    - Approvals Inbox (`/approvals/inbox`)
    - Workflow Rule Builder (`/approvals/rules`)
  - **Analytics & Reports**:
    - Reports Center (`/reports`)
  - **System Settings**:
    - Company Configuration (`/settings/general`)
    - Users & Roles Matrix (`/settings/roles`)
    - Automation Triggers (`/settings/automation`)

---

## 2. Module 1: Lead Management

### Screen 1.1: Leads Registry (`/sales/leads`)
- **Header**: Title "Leads Management", Filter bar, Kanban/Table view toggle, "Export CSV", "+ New Lead" button.
- **Filters**: Status (`ALL`, `NEW`, `CONTACTED`, `QUALIFIED`, `UNQUALIFIED`), Sales Executive, Lead Source, Date Range, Search Query.
- **Table Columns**:
  1. `Lead ID` (e.g., `LD-2026-0001` - clickable link)
  2. `Company Name` & `Contact Person`
  3. `Contact Info` (Phone & Email with quick click-to-call/email icons)
  4. `Lead Source` (Website, Referral, Trade Show, Inbound Call, Cold Outreach)
  5. `Expected Value` (Formatted currency, e.g. `₹4,50,000`)
  6. `Assigned Salesperson` (Avatar + Name)
  7. `Status Badge` (`NEW` [Blue], `CONTACTED` [Yellow], `QUALIFIED` [Green], `UNQUALIFIED` [Gray], `CONVERTED` [Purple])
  8. `Created Date`
  9. `Actions` (View, Edit, Convert to Enquiry, Delete)

### Modal 1.2: Create / Edit Lead (`MOD-01`)
- **Fields**:
  - `Company Name` (Text, Required)
  - `Contact Person` (Text, Required)
  - `Email` (Email format, Required)
  - `Phone Number` (Tel format, Required)
  - `Address` (Billing & Shipping Address lines, City, State, Pincode)
  - `Lead Source` (Dropdown: Direct, Website, Referral, Trade Show, Partner)
  - `Assigned Executive` (User Selector dropdown, defaults to current logged-in sales rep)
  - `Requirement Summary` (Textarea, Required)
  - `Expected Value` (Numeric, Currency ₹)
  - `Initial Notes` (Textarea)
  - `Attachments` (Multi-file drag-and-drop: PDF, Images, Specs)
- **Validation**: Email validation regex, Phone 10+ digits, Company & Contact non-empty.
- **Footer Buttons**: `Cancel`, `Save as Draft`, `Save Lead`.

### Screen 1.3: Lead Detail View (`/sales/leads/:id`)
- **Top Card**: Lead ID, Company, Status, Expected Value, Assigned Rep.
- **Action Buttons**:
  - `Edit Lead`
  - `Mark Contacted`
  - `Qualify Lead` (opens Convert to Enquiry flow)
  - `Mark Unqualified` (with reason dropdown)
- **Tabs**:
  - **Overview**: Full contact details, requirement summary, source attribution.
  - **Activity & Timeline**: Chronological trail of phone calls, meetings, status changes.
  - **Notes & Files**: Collaborative comments and uploaded tender/spec files.
  - **Linked Documents**: Shows converted Enquiry ID if converted.

### Modal 1.4: Convert Lead to Enquiry (`MOD-02`)
- **Trigger**: Click "Convert to Enquiry" on Qualified Lead.
- **Behavior**:
  - Checks if customer profile exists; if not, option to auto-create customer master entry.
  - Copies Company, Contact, Email, Phone, Address, and Requirement Summary automatically.
  - Prompts for `Required Delivery Date` and initial item requirements.
  - Updates Lead status to `CONVERTED` and redirects directly to the newly created Enquiry.

---

## 3. Module 2: Enquiry Management

### Screen 2.1: Enquiry Registry (`/sales/enquiries`)
- **Table Columns**:
  1. `Enquiry Number` (e.g. `ENQ-2026-0042`)
  2. `Customer Name`
  3. `Linked Lead` (if converted, pill link)
  4. `Enquiry Date`
  5. `Required Delivery Date` (with urgency flag if < 7 days)
  6. `Assigned Salesperson`
  7. `Item Count` & `Total Qty`
  8. `Status` (`DRAFT`, `SUBMITTED`, `IN_REVIEW`, `QUOTATION_CREATED`, `CONVERTED`)
  9. `Actions` (View, Edit, + Create Quotation)

### Screen 2.2: Create / Edit Enquiry Form (`/sales/enquiries/new` or `edit/:id`)
- **Customer Section**:
  - Customer Selector (Typeahead search with "+ Quick Add Customer" modal).
  - Contact Person & Phone/Email (auto-filled from Customer Master).
  - Linked Lead (Optional selector).
  - Assigned Salesperson (Dropdown).
  - Enquiry Date (Datepicker, default Today).
  - Required Delivery Date (Datepicker, Required).
- **Requirement Line Items Table**:
  - Dynamic rows with:
    - `#` Index
    - `Product / Service` (Typeahead from Product Master or Custom description)
    - `Specifications / Client Requirements` (Textarea)
    - `Quantity` (Numeric input > 0)
    - `Unit` (UOM dropdown: PCS, NOS, KG, MTR, SET, BOX)
    - `Target Warehouse` (Preferred warehouse selector)
    - `Row Actions` (Duplicate Row, Delete Row)
  - `+ Add Line Item` Button.
- **Footer**:
  - `Remarks / Delivery Terms Note` (Textarea).
  - `File Attachments` (Upload RFQ docs, drawings).
  - Buttons: `Save as Draft`, `Submit Enquiry`.

### Screen 2.3: Enquiry Detail View (`/sales/enquiries/:id`)
- **Overview Card**: Customer details, Delivery timeline, Salesperson.
- **Line Items Grid**: Clean tabular view of requested specifications and quantities.
- **Linked Quotations Panel**: Displays all generated Quotations (V1, V2, etc.) linked to this enquiry.
- **Primary CTA**: `Create Quotation` (pre-populates Quotation Builder with all enquiry line items).

---

## 4. Module 3: Quotation Management & Version Revisions

### Screen 3.1: Quotation Registry (`/sales/quotations`)
- **Table Columns**:
  1. `Quotation Number` (e.g. `QT-2026-0018-V1`, `QT-2026-0018-V2`)
  2. `Version Tag` (e.g. `V1 (Archived)`, `V2 (Active)`)
  3. `Customer Name`
  4. `Linked Enquiry` (Link to ENQ)
  5. `Quotation Date` & `Validity Date`
  6. `Net Amount` & `Gross Amount` (Currency formatted)
  7. `Approval Status` (`NOT_REQUIRED`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`)
  8. `Commercial Status` (`DRAFT`, `SUBMITTED`, `SENT_TO_CUSTOMER`, `ACCEPTED`, `REJECTED`, `EXPIRED`)
  9. `Actions` (View, Edit Draft, Create Revision, Convert to Sales Order)

### Screen 3.2: Quotation Builder (`/sales/quotations/new` or `edit/:id`)
- **Header Section**:
  - Quotation Number (Auto-generated), Revision Number (`V1`).
  - Customer selection (auto-pulls billing/shipping address).
  - Linked Enquiry (selector or pre-filled).
  - Salesperson, Date, Validity Date (default 30 days from creation).
  - Currency & Price List selector.
- **Interactive Line Items Grid**:
  - Columns:
    - `Item / SKU` (Product search with SKU, Name, Standard Price, Cost Price)
    - `Description` (Editable text)
    - `Quantity` (Number > 0)
    - `Unit Price` (Currency)
    - `Discount %` (Calculates discount amount)
    - `Tax Rate %` (GST/VAT dropdown: 0%, 5%, 12%, 18%, 28%)
    - `Tax Amount` (Calculated)
    - `Line Total` (Calculated: `(Qty * Price - Discount) + Tax`)
    - `Estimated Margin %` (Live indicator for salesperson/manager: `((Price - Cost)/Price) * 100`)
- **Commercial & Payment Terms**:
  - Payment Terms (Dropdown: 100% Advance, 30 Days Net, 50% Advance / 50% on Dispatch, PDC).
  - Delivery Terms (Ex-Works, FOR Destination, CIF).
  - Warranty Terms (1 Year standard, 2 Years extended, No warranty).
  - Freight & Packaging charges (Numeric inputs).
- **Summary Calculations Card**:
  - Subtotal: `₹...`
  - Total Discount: `₹...`
  - Total Tax (CGST + SGST or IGST): `₹...`
  - Total Commercial Value: `₹...`
- **Actions**:
  - `Save Draft`
  - `Submit for Approval` (Triggers Approval Engine if value or discount exceeds thresholds)
  - `Preview PDF`

### Screen 3.3: Quotation Detail & Interactive Preview (`/sales/quotations/:id`)
- **Visual Status Tracker**: `Draft` → `Pending Approval` → `Approved` → `Sent to Customer` → `Accepted` → `Sales Order Created`.
- **Top Actions**:
  - `Submit for Approval` (if Draft)
  - `Approve / Reject` (Visible only if current user is the assigned approver)
  - `Send to Customer` (Generates official PDF, allows direct email dispatch)
  - `Mark Accepted` (Prompts conversion to Sales Order)
  - `Mark Rejected` (Prompts for rejection reason)
  - `Create Revision (V2/V3...)` (Clones document for re-negotiation)
  - `Download Official PDF`
- **Tab 1: Commercial Quotation Document**: Formal branded quotation preview.
- **Tab 2: Version History Drawer**: Lists all versions (`V1`, `V2`, `V3`) with author, date, price diffs, and audit comments.
- **Tab 3: Approval Log**: Approver history, timestamps, comments.

### Modal 3.4: Create Quotation Revision Modal (`MOD-03`)
- **Trigger**: Click "Create Revision" on a submitted or sent quotation.
- **Logic**:
  - Clones the entire document into a new version (e.g. `QT-2026-0018-V2`).
  - Sets previous version (`V1`) to status `SUPERSEDED_REVISED` (locked from further edits, preserved for historical audit).
  - Sets new version (`V2`) to status `DRAFT`.
  - Prompts user to input a "Revision Note" (e.g. "5% bulk discount offered after negotiation").
  - Redirects to Quotation Builder for `V2`.

---

## 5. Module 4: Sales Order Management (The Central Operational Hub)

### Screen 4.1: Sales Orders Registry (`/sales/orders`)
- **Header**: Summary KPI widgets (Total Active Orders, Awaiting Stock Allocation, Procurement Pending, Ready for Dispatch, Dispatched, Total Value).
- **Filters**: Status dropdown, Customer search, Warehouse filter, Date range, Payment status.
- **Table Columns**:
  1. `Order Number` (e.g. `SO-2026-0089`)
  2. `Customer Name`
  3. `Linked Quotation` (Pill tag linking to QT)
  4. `Order Date` & `Expected Delivery Date`
  5. `Order Total` (Currency)
  6. `Stock Fulfilment Progress` (Visual mini progress bar: e.g. `60% Allocated`, `40% Shortage`)
  7. `Order Stage Badge`:
     - `DRAFT` (Gray)
     - `PENDING_APPROVAL` (Yellow)
     - `APPROVED` (Blue)
     - `STOCK_CHECKING` (Purple)
     - `PARTIALLY_ALLOCATED` (Orange)
     - `PROCUREMENT_PENDING` (Red/Amber)
     - `FULLY_ALLOCATED` (Emerald)
     - `READY_FOR_DISPATCH` (Cyan)
     - `PARTIALLY_DISPATCHED` (Indigo)
     - `DISPATCHED` (Blue)
     - `IN_EXECUTION` (Teal)
     - `EXECUTED` (Violet)
     - `INVOICED` (Green)
     - `COMPLETED` (Slate)
  8. `Invoice & Payment Status` (`UNINVOICED`, `PARTIAL`, `PAID`)
  9. `Actions` (View 360° Hub, Edit, Print Order Confirmation)

---

### Screen 4.2: Master Sales Order 360° Hub (`/sales/orders/:id`)
*This is the core operational cockpit of the ERP.*

#### Hub Header
- **Order Identification**: `SO-2026-0089` | Customer: `Acme Industrial Ltd` | Value: `₹12,50,000`.
- **Live Stage Badge & Next Step Indicator**:
  - E.g.: `Status: PROCUREMENT PENDING (Shortage: 40 units of Item B)`
  - Next Action Prompt: `Waiting for Goods Receipt (PO-2026-0012) - Expected: Tomorrow`.
- **Global Actions Toolbar**:
  - `Approve Order` (if pending approval)
  - `Run Stock Check` (triggers stock check engine)
  - `Allocate Stock` (opens Allocation Drawer)
  - `Generate Dispatch` (active when `Allocated Qty > 0`)
  - `Execute Order Tasks`
  - `Generate Sales Invoice`
  - `Cancel Order` (safely releases reserved/allocated stock)
  - `Print / Export PDF`

#### Progress Pipeline Stepper (Visual Widget)
Interactive clickable timeline with completion badges:
`[1. Quotation Accepted]` → `[2. Order Approved]` → `[3. Stock Checked]` → `[4. Allocation: 100%]` → `[5. Dispatched]` → `[6. Executed]` → `[7. Invoiced]` → `[8. Paid/Closed]`.

---

#### 10 Dynamic Tabs within the Master Sales Order Hub

##### Tab 1: Overview
- **Key Metrics Cards**:
  - Total Order Value | Total Items | Allocated % | Dispatched % | Invoiced % | Outstanding Balance.
- **Customer & Shipping Information**:
  - Billing Address & Shipping Address (with map/distance indicator).
  - Contact Person, Phone, Email.
  - Payment Terms, Delivery Terms, Special Instructions.
- **Milestone Timeline**: Chronological progress highlights.

##### Tab 2: Line Items & Fulfilment Grid
- Detailed table with column breakdown:
  1. `Item SKU & Description`
  2. `Ordered Qty`
  3. `Physical Stock (Global)`
  4. `Reserved Qty`
  5. `Allocated Qty` (Across warehouses)
  6. `Shortage Qty` (Deficit requiring procurement)
  7. `Procurement Status` (`N/A`, `INDENT_CREATED`, `PO_ISSUED`, `GOODS_RECEIVED`)
  8. `Dispatched Qty`
  9. `Unit Price & Total Amount`
  10. `Item Fulfilment Status Badge` (`FULLY_ALLOCATED`, `PARTIAL`, `SHORTAGE`, `SHIPPED`)

##### Tab 3: Stock Allocation Engine & Warehouse Breakdown
- Displays stock availability per warehouse for every item on the order:
  - Warehouse 1 (Main Central): `Available: 60` | `Allocated: 60`
  - Warehouse 2 (Regional North): `Available: 0` | `Allocated: 0`
  - Warehouse 3 (West Hub): `Available: 15` | `Allocated: 0`
- **Actions**:
  - `Trigger Auto-Allocation`: Runs allocation algorithm (FIFO / Nearest Warehouse / Customer Priority).
  - `Manual Allocation`: Opens interactive slider/input per warehouse.
  - `Release Allocation`: Frees allocated stock back to available pool.

##### Tab 4: Procurement & Purchase Indents
- Shows all purchase indents and purchase orders linked to this sales order's shortage items.
- Columns: `Indent #`, `Product`, `Shortage Qty`, `PO #`, `Vendor Name`, `PO Status`, `Expected Delivery Date`, `GRN Status`.
- Direct action: `+ Create Purchase Indent` (if not auto-created).

##### Tab 5: Dispatch & Shipping
- Displays all dispatches generated against this order:
  - `Dispatch #` (e.g. `DSP-2026-0031`)
  - `Dispatch Date`
  - `Warehouse Dispatched From`
  - `Dispatched Items & Qty` (supports partial shipments, e.g. 60 of 100 units)
  - `Transporter Name` & `Tracking / LR Number`
  - `Vehicle Number`
  - `Status` (`PICKING`, `PACKED`, `IN_TRANSIT`, `DELIVERED`)
  - `Actions`: `View Dispatch Note`, `Download Gate Pass / Delivery Challan`.
- CTA: `+ Create Dispatch Note` (only active when allocated stock > 0).

##### Tab 6: Order Execution
- Tracks operational work performed after dispatch:
  - Execution Type: Installation, Commissioning, Service, Delivery Confirmation, Project Execution.
  - Checklist of Execution Tasks:
    - [x] Item Delivered at Site
    - [x] Unboxing & Physical Inspection
    - [x] Technical Installation Completed
    - [x] Operational Testing Verified
    - [ ] Customer Acceptance Sign-off Uploaded
  - `Upload Proof of Execution / Customer Sign-off` (PDF / Photo).
  - Status: `NOT_STARTED` → `IN_PROGRESS` → `PARTIALLY_COMPLETED` → `COMPLETED`.
  - Button: `Mark Execution Complete` (Triggers automatic Sales Invoice creation).

##### Tab 7: Invoices & Payments
- Invoices generated for this order:
  - `Invoice #` (e.g. `INV-2026-0055`)
  - `Invoice Date` & `Due Date`
  - `Invoiced Amount` & `Tax Amount`
  - `Status` (`DRAFT`, `ISSUED`, `PAID`, `OVERDUE`)
  - `Outstanding Balance`
- Payment Records table:
  - `Receipt #`, `Date`, `Amount Paid`, `Payment Mode` (NEFT, UPI, Cheque), `Transaction Reference`.
- Action: `+ Record Payment`.

##### Tab 8: Dynamic Approvals History
- Shows the multi-level approval journey for this order:
  - Level 1: Sales Manager Approval -> `Approved by John Doe at 10:30 AM`
  - Level 2: Credit / Finance Approval -> `Approved by Sarah Smith at 11:15 AM`
- Rejection notes, audit stamps, and pending approvers with contact badges.

##### Tab 9: Document Relationship Graph (Interactive Visual Tree)
- Dynamic interactive SVG/Canvas tree visualizing the entire document lineage:
  ```
  Lead (LD-001)
    └── Enquiry (ENQ-042)
          └── Quotation (QT-018-V2)
                └── Sales Order (SO-089) [CURRENT]
                      ├── Stock Allocation (WH-Main: 60 units)
                      │     └── Dispatch Note (DSP-031)
                      │           └── Order Execution (EX-012)
                      │                 └── Sales Invoice (INV-055)
                      │
                      └── Purchase Indent (IND-022: 40 units)
                            └── Purchase Order (PO-012: Vendor XYZ)
                                  └── Goods Receipt (GRN-008)
                                        └── Auto Stock Allocation (40 units)
  ```
- Clicking any node navigates directly to that document.

##### Tab 10: Audit Trail & Activity Log
- Complete immutable chronological record:
  - `10:00 AM`: Lead created by Sales Exec.
  - `10:15 AM`: Converted to Enquiry.
  - `11:00 AM`: Quotation V1 created.
  - `11:30 AM`: Revision V2 created with 5% discount.
  - `02:00 PM`: Quotation Approved by Sales Manager.
  - `02:30 PM`: Sales Order SO-089 created.
  - `02:31 PM`: Stock Check Engine ran: 60 units allocated, 40 units shortage identified.
  - `02:32 PM`: Purchase Indent IND-022 auto-generated for 40 units.
  - Records user ID, IP address, previous value, new value.

---

## 6. Module 5 & 6: Inventory, Warehouses & Stock Allocation Engine

### Screen 5.1: Product Master Catalog (`/inventory/products`)
- **Table Columns**:
  - `SKU / Product Code` (e.g. `PRD-IND-5001`)
  - `Product Name` & `Category`
  - `Unit of Measure (UOM)`
  - `Physical Stock` (Global sum across all warehouses)
  - `Reserved Stock` (Blocked for approved quotes/orders)
  - `Allocated Stock` (Assigned to active sales orders)
  - `Available Stock` (`Physical - Reserved - Allocated`)
  - `Reorder Level` (Color-coded: Red if Available < Reorder Level)
  - `Min / Max Stock Limits`
  - `Default Vendor` & `Default Warehouse`
  - `Actions` (View 360° Stock Matrix, Edit Product, Stock Adjustment)

### Screen 5.2: Multi-Warehouse Stock Matrix (`/inventory/stock`)
- Pivot table showing SKU vs. Warehouses:
  - Columns: `SKU`, `Name`, `Warehouse A (Phys/Res/Alloc/Avail)`, `Warehouse B (...)`, `Warehouse C (...)`, `Global Available`.
- Quick Filters: "Show Low Stock Items Only", "Show Items with Waiting Orders".

### Screen 5.3: Stock Allocation Workbench (`/inventory/allocation`)
- Interactive workbench for the Inventory Manager.
- **Top Queue**: "Sales Orders Awaiting Allocation" (Sorted by Priority / Delivery Date).
- **Detail Panel for Selected Order**:
  - Item List with Required Qty vs Available Stock in each Warehouse.
  - Buttons:
    - `Execute Automatic Allocation` (Applies configured priority rule).
    - `Manual Allocation Drawer` (Allows granular warehouse item assignment).

### Modal 5.4: Manual Stock Allocation Modal (`MOD-04`)
- For a specific Sales Order Item:
  - `Product`: Industrial Pump 5HP (Required: 100 units)
  - Warehouse 1 (Mumbai Central): Available = 40 | Input Allocation: `[ 40 ]`
  - Warehouse 2 (Delhi Hub): Available = 20 | Input Allocation: `[ 20 ]`
  - Warehouse 3 (Bangalore Depot): Available = 50 | Input Allocation: `[ 40 ]`
  - Total Allocated: `100 / 100` (Validation passes: green checkmark).
  - Validation: Cannot enter a number greater than available warehouse stock.
  - Buttons: `Cancel`, `Confirm Allocation`.

### Modal 5.5: Automatic Allocation Rule Configurator (`MOD-05`)
- Settings dialog to define business rules for auto-allocation:
  - Rule Strategy:
    - Option A: `FIFO` (First-In, First-Out by batch arrival date)
    - Option B: `Nearest Warehouse` (Match customer shipping state/zone)
    - Option C: `Customer Priority Tier` (Enterprise > Gold > Silver > Standard)
    - Option D: `Earliest Promised Delivery Date`
  - Secondary fallback rules.
  - Button: `Save Allocation Policy`.

### Screen 5.6: Stock Movement Ledger (`/inventory/movements`)
- Immutable transaction ledger:
  - Columns: `Timestamp`, `SKU`, `Warehouse`, `Movement Type` (`GOODS_RECEIPT`, `STOCK_RESERVED`, `STOCK_ALLOCATED`, `ALLOCATION_RELEASED`, `DISPATCHED`, `ADJUSTMENT`), `Quantity (+/-)`, `Reference Document` (PO-012, SO-089, DSP-031), `User`, `Remarks`.

---

## 7. Module 7, 8, 9 & 10: Procurement, Indents, PO & Consignment Receiving

### Screen 6.1: Purchase Indent Workbench (`/procurement/indents`)
- Lists all internal shortage requirements generated from Sales Orders.
- **Filters**: Status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PO_CREATED`, `CANCELLED`), Product Category, Linked Sales Order, Urgency.
- **Table Columns**:
  - `Indent Number` (e.g. `IND-2026-0034`)
  - `Linked Sales Order` (Link to SO-089)
  - `Product SKU & Name`
  - `Shortage / Required Qty`
  - `Target Receiving Warehouse`
  - `Required by Date`
  - `Status Badge`
  - `Assigned Vendor` (Dropdown or quick select)
  - `Checkbox for Consolidation`
- **Top Actions**:
  - `Consolidate Selected Indents into Purchase Order` (Multi-select consolidation tool).

### Modal 6.2: Indent Consolidation & PO Creation Wizard (`MOD-06`)
- **Step 1: Selected Indents Review**:
  - Indent 1: Order SO-089 -> Product A (Qty: 20)
  - Indent 2: Order SO-091 -> Product A (Qty: 30)
  - Indent 3: Order SO-095 -> Product A (Qty: 50)
  - Total Consolidated Qty: `100 units` of Product A.
- **Step 2: Vendor & Commercial Terms**:
  - Select Vendor: `Apex Technologies Pvt Ltd` (Shows Vendor Rating: 4.8/5, Standard Lead Time: 3 Days).
  - Select Receiving Warehouse: `Warehouse 1 (Mumbai Central)`.
  - Unit Purchase Rate: `₹...` (Auto-filled from Vendor Master).
  - Tax Rate & Payment Terms (e.g., Net 45 Days).
- **Step 3: Confirm & Generate PO**:
  - Creates Single Purchase Order `PO-2026-0044` with line item total of 100 units, while storing explicit metadata links to SO-089 (20), SO-091 (30), and SO-095 (50).

### Screen 6.3: Vendor Master Directory (`/procurement/vendors`)
- Vendor Profiles: Name, GSTIN/Tax ID, Contact Person, Phone, Email, Categories Supplied, Payment Terms, Performance Rating, On-time Delivery %, Quality Pass %.

### Screen 6.4: Purchase Orders Registry & Builder (`/procurement/orders`)
- PO List with Status: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SENT_TO_VENDOR`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CLOSED`.
- PO Detail View: Items, rates, taxes, receiving warehouse, linked sales orders, approval stamp, print/email PO to vendor.

### Screen 6.5: Goods Receipt Note (GRN) / Receive Consignment (`/procurement/receipts/new`)
- **Header**: Select Purchase Order (e.g. `PO-2026-0044` from Apex Tech).
- **Consignment Details**:
  - Vendor Delivery Challan / Invoice Number & Date.
  - Transporter & Vehicle Number.
  - Receiving Warehouse (Pre-filled from PO).
  - Receipt Date (Defaults to current date/time).
- **Item Receiving & Quality Inspection Table**:
  - Columns:
    1. `Product SKU & Name`
    2. `Ordered Qty` (e.g. 100)
    3. `Previously Received` (e.g. 0)
    4. `Current Received Qty` (Input: e.g. 100)
    5. `Accepted Qty` (Input: e.g. 98)
    6. `Rejected Qty` (Input: e.g. 2 - prompts for rejection reason: Damaged / Spec Mismatch)
    7. `Batch / Lot Number` (Input text)
    8. `Warehouse Bin / Location` (Dropdown)
- **Footer Actions**:
  - `Confirm Goods Receipt & Update Inventory`.

### Automation 6.6: Post-GRN Real-Time Auto-Allocation Engine
- **Trigger**: When GRN is submitted with `Accepted Qty > 0`:
  1. Increases `Physical Stock` and `Available Stock` in the receiving warehouse.
  2. Scans for waiting Sales Orders linked to this PO's indents (e.g. SO-089, SO-091, SO-095).
  3. Automatically allocates the incoming accepted stock to those waiting orders in exact proportion.
  4. Updates Sales Order status from `PROCUREMENT_PENDING` to `FULLY_ALLOCATED` or `PARTIALLY_ALLOCATED`.
  5. Sends immediate notification: "Stock received for SO-089 - Order is now Ready for Dispatch!".
  6. Displays confirmation summary modal to Warehouse Manager.

---

## 8. Module 11 & 12: Dispatch Management & Order Execution

### Screen 7.1: Dispatch Queue & Dashboard (`/fulfilment/dispatch`)
- **Tabs**: `Ready for Dispatch`, `Pick & Pack in Progress`, `Dispatched / In Transit`, `Delivered`.
- Displays all orders with `Allocated Stock > 0`.
- Quick action: `+ Create Dispatch Note`.

### Screen 7.2: Dispatch Note Creator / Packing Slip (`/fulfilment/dispatch/new`)
- **Header**: Select Sales Order (e.g. `SO-2026-0089`).
- **Warehouse Origin**: Select warehouse holding the allocated stock.
- **Dispatch Item Selector (Partial Dispatch Support)**:
  - Item A: Allocated = 60 | Dispatched Before = 0 | Ship Now = `[ 60 ]`
  - Item B: Allocated = 40 | Dispatched Before = 0 | Ship Now = `[ 40 ]`
  - Total Shipping Qty: 100 units.
- **Logistics & Carrier Details**:
  - Transporter / Courier Name (e.g. BlueDart / VRL Logistics / Own Fleet).
  - Docket / Tracking / LR Number.
  - Driver Name & Contact Phone.
  - Vehicle Registration Number.
  - Estimated Delivery Date.
  - Shipping Label & Delivery Challan Generator.
- **Actions**:
  - `Mark Packed & Generate Delivery Challan`.
  - `Confirm Dispatch (Decrements Allocated & Physical Stock, logs DISPATCHED movement)`.

### Screen 7.3: Order Execution Console (`/fulfilment/execution`)
- Lists orders that have been dispatched and require post-dispatch execution (Installation, Service, Client Acceptance).
- **Execution Checklist View**:
  - Task 1: Site Delivery Confirmation (Date & Signatory).
  - Task 2: Installation & Commissioning (Engineer assignment & completion checklist).
  - Task 3: Quality Acceptance Testing.
  - Task 4: Upload Signed Customer Acceptance Certificate (Mandatory for completion).
- **CTA**: `Complete Order Execution`.
- **System Trigger**: Automatically triggers the **Sales Invoice Generation Engine**.

---

## 9. Module 13: Sales Invoice & Accounts

### Screen 8.1: Sales Invoices Registry (`/finance/invoices`)
- **Table Columns**:
  1. `Invoice Number` (e.g. `INV-2026-0102`)
  2. `Customer Name`
  3. `Linked Sales Order` (Link to SO-089)
  4. `Linked Dispatch` (Link to DSP-031)
  5. `Invoice Date` & `Due Date`
  6. `Subtotal`, `Tax Amount (CGST/SGST/IGST)`, `Total Value`
  7. `Payment Status Badge`:
     - `UNPAID` (Red)
     - `PARTIALLY_PAID` (Amber)
     - `PAID` (Green)
     - `OVERDUE` (Dark Red with days overdue counter)
  8. `Approval Status` (`DRAFT`, `APPROVED`, `ISSUED`)
  9. `Actions` (View, Print PDF, Record Payment, Send Invoice Email)

### Screen 8.2: Sales Invoice Detail & Generator (`/finance/invoices/:id`)
- Formal Tax Invoice layout with company header, GSTIN, Customer Tax ID, HSN/SAC codes, Tax breakup, bank account details for wire transfer, QR code.
- Actions:
  - `Record Payment`
  - `Download Official Tax Invoice PDF`
  - `Send Invoice to Customer Email`

### Modal 8.3: Record Payment Modal (`MOD-07`)
- **Fields**:
  - `Invoice`: `INV-2026-0102` (Total: `₹12,50,000` | Outstanding: `₹12,50,000`)
  - `Payment Date`: Datepicker (default today)
  - `Amount Received`: Numeric input (default full outstanding, editable for partial payments)
  - `Payment Mode`: Dropdown (Bank Transfer / NEFT / RTGS, Cheque, UPI, Credit Card, Cash)
  - `Transaction Reference / Cheque Number`: Text (Required)
  - `Deposited Bank Account`: Dropdown (Company HDFC / ICICI Account)
  - `Payment Remarks`: Textarea
- **Logic**:
  - Updates Invoice status: If `Amount Received == Balance` -> `PAID`; If `Amount Received < Balance` -> `PARTIALLY_PAID`.
  - When all invoices for a Sales Order are paid, updates Sales Order to `COMPLETED`.

---

## 10. Dynamic Approval Engine & Workflow Rules

### Screen 9.1: Universal Approvals Inbox (`/approvals/inbox`)
- Unified pending queue for managers:
  - Filter by Document Type: `All`, `Quotations`, `Sales Orders`, `Purchase Orders`, `Consignments`, `Invoices`.
  - Table: `Doc #`, `Type`, `Requester`, `Customer / Vendor`, `Amount`, `Discount %`, `Triggered Rule Reason`, `Submission Date`, `Quick Actions (Approve / Reject)`.

### Screen 9.2: Approval Workflow Rule Builder (`/approvals/rules`)
- Visual rule builder allowing Super Admin to configure criteria:
  - **Rule Criteria**:
    - Document Type: `QUOTATION` / `SALES_ORDER` / `PURCHASE_ORDER` / `INVOICE`
    - Condition 1: `Total Amount > ₹2,00,000`
    - Condition 2: `Discount % > 10%`
    - Condition 3: `Gross Margin < 15%`
  - **Approver Sequence**:
    - Step 1: `Sales Manager` (Must approve first)
    - Step 2: `Finance Director` (Triggered only if value > ₹5,00,000)
  - Actions: `Enable / Disable Rule`, `Add Step`, `Save Workflow`.

---

## 11. Reports & Analytics Center

### Screen 10.1: Executive Analytics Dashboard (`/reports/dashboard`)
- **Sales Conversion Funnel**: Lead -> Enquiry -> Quotation -> Order conversion rates and cycle time.
- **Inventory Health Widget**: Stock Valuation, Fast vs. Slow-moving items, Stockouts prevented.
- **Procurement Performance**: Vendor on-time delivery rate, price variance, open PO backlog.
- **Fulfilment Velocity**: Average time from Order Approval to Allocation, Dispatch, Execution, and Invoicing.

---

## 12. Complete User Journey Scenarios

### Journey A: Standard Order with Immediate Stock Available
1. Sales Exec creates **Lead** `LD-001` -> Qualifies lead -> Converts to **Enquiry** `ENQ-001`.
2. Sales Exec builds **Quotation** `QT-001-V1` (100 units of Product A) -> Value ₹50,000 (below approval threshold, auto-approved) -> Sends to Customer.
3. Customer accepts -> System converts to **Sales Order** `SO-001`.
4. Order approved -> **Stock Check Engine** finds 100 units available in Mumbai Warehouse.
5. System **Allocates** 100 units -> Status changes to `FULLY_ALLOCATED` / `READY_FOR_DISPATCH`.
6. Warehouse team generates **Dispatch Note** `DSP-001` -> Picks, packs, and ships with carrier tracking.
7. Post-shipment, technician marks **Execution** complete.
8. **Invoice Engine** auto-generates **Sales Invoice** `INV-001`.
9. Finance records **Payment** -> Order marked `COMPLETED`.

### Journey B: Order with Stock Shortage & Auto-Fulfilment
1. Sales Order `SO-002` created for 100 units of Product B.
2. **Stock Check Engine** analyzes warehouses:
   - Available Stock: 60 units.
   - Shortage Deficit: 40 units.
3. System allocates 60 units (`PARTIALLY_ALLOCATED`) and auto-generates **Purchase Indent** `IND-002` for 40 units (`PROCUREMENT_PENDING`).
4. Purchase Manager consolidates `IND-002` with other indents into **Purchase Order** `PO-005` to Vendor ABC.
5. Goods arrive -> Warehouse receives consignment via **GRN-003** for 40 units.
6. **Auto-Allocation Engine** triggers immediately upon GRN submission:
   - Detects waiting order `SO-002`.
   - Allocates remaining 40 units.
   - Updates `SO-002` to `FULLY_ALLOCATED` and notifies Dispatch team.
7. Order proceeds to **Dispatch**, **Execution**, **Invoicing**, and **Payment**.
