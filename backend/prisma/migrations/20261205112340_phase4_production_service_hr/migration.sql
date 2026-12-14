-- CreateTable
CREATE TABLE "BillOfMaterials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bomCode" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "outputQty" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "BomItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bomId" TEXT NOT NULL,
    "componentProductId" TEXT NOT NULL,
    "componentName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "scrapPct" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "BomItem_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BillOfMaterials" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "woCode" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "bomCode" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "producedQty" INTEGER NOT NULL DEFAULT 0,
    "rejectedQty" INTEGER NOT NULL DEFAULT 0,
    "warehouseId" TEXT NOT NULL,
    "warehouseName" TEXT,
    "salesOrderId" TEXT,
    "orderCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "stage" TEXT NOT NULL DEFAULT 'PLANNING',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "plannedStart" TEXT NOT NULL,
    "plannedEnd" TEXT NOT NULL,
    "actualStart" TEXT,
    "actualEnd" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "WorkOrderMaterial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "requiredQty" INTEGER NOT NULL,
    "issuedQty" INTEGER NOT NULL DEFAULT 0,
    "returnedQty" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "WorkOrderMaterial_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ServiceTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketCode" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT,
    "productId" TEXT,
    "productName" TEXT,
    "serialNumber" TEXT NOT NULL DEFAULT '',
    "issueType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "channel" TEXT NOT NULL DEFAULT 'PHONE',
    "assignedToUserId" TEXT,
    "assignedToName" TEXT,
    "amcContractId" TEXT,
    "amcCode" TEXT,
    "slaDueAt" DATETIME NOT NULL,
    "resolution" TEXT NOT NULL DEFAULT '',
    "serviceCharge" REAL NOT NULL DEFAULT 0,
    "salesInvoiceId" TEXT,
    "resolvedAt" DATETIME,
    "closedAt" DATETIME,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "AmcContract" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "amcCode" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT,
    "coverage" TEXT NOT NULL,
    "assets" TEXT NOT NULL DEFAULT '',
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "contractValue" REAL NOT NULL,
    "taxRate" REAL NOT NULL DEFAULT 18,
    "billingFrequency" TEXT NOT NULL DEFAULT 'YEARLY',
    "visitsPerYear" INTEGER NOT NULL DEFAULT 4,
    "nextBillingDate" TEXT,
    "billedAmount" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "designation" TEXT NOT NULL DEFAULT '',
    "dateOfJoining" TEXT NOT NULL,
    "dateOfLeaving" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "pan" TEXT NOT NULL DEFAULT '',
    "uan" TEXT NOT NULL DEFAULT '',
    "esiNumber" TEXT NOT NULL DEFAULT '',
    "bankAccount" TEXT NOT NULL DEFAULT '',
    "ifsc" TEXT NOT NULL DEFAULT '',
    "basic" REAL NOT NULL,
    "hra" REAL NOT NULL DEFAULT 0,
    "allowances" REAL NOT NULL DEFAULT 0,
    "pfApplicable" BOOLEAN NOT NULL DEFAULT true,
    "esiApplicable" BOOLEAN NOT NULL DEFAULT true,
    "professionalTax" REAL NOT NULL DEFAULT 200,
    "monthlyTds" REAL NOT NULL DEFAULT 0,
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "checkIn" TEXT,
    "checkOut" TEXT,
    "notes" TEXT NOT NULL DEFAULT ''
);

-- CreateTable
CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT,
    "leaveType" TEXT NOT NULL,
    "fromDate" TEXT NOT NULL,
    "toDate" TEXT NOT NULL,
    "days" REAL NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "actionedByUserId" TEXT,
    "actionNote" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PayrollRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runCode" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "totalGross" REAL NOT NULL DEFAULT 0,
    "totalDeductions" REAL NOT NULL DEFAULT 0,
    "totalNet" REAL NOT NULL DEFAULT 0,
    "employerCost" REAL NOT NULL DEFAULT 0,
    "journalEntryId" TEXT,
    "paidOn" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Payslip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "payrollRunId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "daysInMonth" INTEGER NOT NULL,
    "paidDays" REAL NOT NULL,
    "lopDays" REAL NOT NULL,
    "basic" REAL NOT NULL,
    "hra" REAL NOT NULL,
    "allowances" REAL NOT NULL,
    "gross" REAL NOT NULL,
    "pfEmployee" REAL NOT NULL,
    "esiEmployee" REAL NOT NULL,
    "professionalTax" REAL NOT NULL,
    "tds" REAL NOT NULL,
    "totalDeductions" REAL NOT NULL,
    "netPay" REAL NOT NULL,
    "pfEmployer" REAL NOT NULL,
    "esiEmployer" REAL NOT NULL,
    CONSTRAINT "Payslip_payrollRunId_fkey" FOREIGN KEY ("payrollRunId") REFERENCES "PayrollRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SalesInvoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "invoiceCode" TEXT NOT NULL,
    "salesOrderId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'ORDER',
    "sourceId" TEXT,
    "orderCode" TEXT,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT,
    "dispatchId" TEXT,
    "invoiceDate" TEXT NOT NULL,
    "dueDate" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "taxTotal" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "paidAmount" REAL NOT NULL DEFAULT 0,
    "creditedAmount" REAL NOT NULL DEFAULT 0,
    "balanceAmount" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "paymentTerms" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_SalesInvoice" ("balanceAmount", "createdAt", "creditedAmount", "customerId", "customerName", "dispatchId", "dueDate", "grandTotal", "id", "invoiceCode", "invoiceDate", "orderCode", "paidAmount", "paymentTerms", "salesOrderId", "status", "subtotal", "taxTotal") SELECT "balanceAmount", "createdAt", "creditedAmount", "customerId", "customerName", "dispatchId", "dueDate", "grandTotal", "id", "invoiceCode", "invoiceDate", "orderCode", "paidAmount", "paymentTerms", "salesOrderId", "status", "subtotal", "taxTotal" FROM "SalesInvoice";
DROP TABLE "SalesInvoice";
ALTER TABLE "new_SalesInvoice" RENAME TO "SalesInvoice";
CREATE UNIQUE INDEX "SalesInvoice_invoiceCode_key" ON "SalesInvoice"("invoiceCode");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "BillOfMaterials_bomCode_key" ON "BillOfMaterials"("bomCode");

-- CreateIndex
CREATE INDEX "BillOfMaterials_productId_idx" ON "BillOfMaterials"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_woCode_key" ON "WorkOrder"("woCode");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceTicket_ticketCode_key" ON "ServiceTicket"("ticketCode");

-- CreateIndex
CREATE UNIQUE INDEX "AmcContract_amcCode_key" ON "AmcContract"("amcCode");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeCode_key" ON "Employee"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_employeeId_date_key" ON "Attendance"("employeeId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRun_runCode_key" ON "PayrollRun"("runCode");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRun_month_key" ON "PayrollRun"("month");
