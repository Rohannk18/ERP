-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "group" TEXT NOT NULL DEFAULT '',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "CostCentre" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "voucherCode" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "voucherType" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "narration" TEXT NOT NULL DEFAULT '',
    "gstAdjustment" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "journalEntryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "partyType" TEXT,
    "partyId" TEXT,
    "costCentreId" TEXT,
    "debit" REAL NOT NULL DEFAULT 0,
    "credit" REAL NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "JournalLine_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VendorBill" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "billCode" TEXT NOT NULL,
    "vendorInvoiceNumber" TEXT NOT NULL,
    "vendorInvoiceDate" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "vendorName" TEXT,
    "purchaseOrderId" TEXT,
    "poCode" TEXT,
    "billDate" TEXT NOT NULL,
    "dueDate" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "taxTotal" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "paidAmount" REAL NOT NULL DEFAULT 0,
    "balanceAmount" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "matchStatus" TEXT NOT NULL DEFAULT 'MATCHED',
    "matchNotes" TEXT,
    "costCentreId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VendorBillItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendorBillId" TEXT NOT NULL,
    "purchaseOrderItemId" TEXT,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "unitRate" REAL NOT NULL,
    "poRate" REAL,
    "taxRate" REAL NOT NULL,
    "taxAmount" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "VendorBillItem_vendorBillId_fkey" FOREIGN KEY ("vendorBillId") REFERENCES "VendorBill" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VendorPayment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "paymentCode" TEXT NOT NULL,
    "vendorBillId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "paymentDate" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "transactionReference" TEXT NOT NULL DEFAULT '',
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "taxNumber" TEXT NOT NULL DEFAULT '',
    "creditLimit" REAL NOT NULL DEFAULT 0,
    "creditDays" INTEGER NOT NULL DEFAULT 30,
    "creditControl" TEXT NOT NULL DEFAULT 'HARD',
    "billingAddress" TEXT NOT NULL DEFAULT '',
    "shippingAddress" TEXT NOT NULL DEFAULT '',
    "tier" TEXT NOT NULL DEFAULT 'STANDARD',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Customer" ("billingAddress", "companyName", "createdAt", "creditDays", "creditLimit", "email", "id", "name", "phone", "shippingAddress", "taxNumber", "tier", "updatedAt") SELECT "billingAddress", "companyName", "createdAt", "creditDays", "creditLimit", "email", "id", "name", "phone", "shippingAddress", "taxNumber", "tier", "updatedAt" FROM "Customer";
DROP TABLE "Customer";
ALTER TABLE "new_Customer" RENAME TO "Customer";
CREATE TABLE "new_PurchaseOrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "purchaseOrderId" TEXT NOT NULL,
    "purchaseIndentItemId" TEXT,
    "salesOrderId" TEXT,
    "salesOrderItemId" TEXT,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "orderedQty" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL DEFAULT 0,
    "acceptedQty" INTEGER NOT NULL DEFAULT 0,
    "rejectedQty" INTEGER NOT NULL DEFAULT 0,
    "returnedQty" INTEGER NOT NULL DEFAULT 0,
    "billedQty" INTEGER NOT NULL DEFAULT 0,
    "unitRate" REAL NOT NULL,
    "taxRate" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PurchaseOrderItem" ("acceptedQty", "id", "lineTotal", "orderedQty", "productId", "productName", "purchaseIndentItemId", "purchaseOrderId", "receivedQty", "rejectedQty", "returnedQty", "salesOrderId", "salesOrderItemId", "sku", "taxRate", "unitRate") SELECT "acceptedQty", "id", "lineTotal", "orderedQty", "productId", "productName", "purchaseIndentItemId", "purchaseOrderId", "receivedQty", "rejectedQty", "returnedQty", "salesOrderId", "salesOrderItemId", "sku", "taxRate", "unitRate" FROM "PurchaseOrderItem";
DROP TABLE "PurchaseOrderItem";
ALTER TABLE "new_PurchaseOrderItem" RENAME TO "PurchaseOrderItem";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Account_code_key" ON "Account"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CostCentre_code_key" ON "CostCentre"("code");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_voucherCode_key" ON "JournalEntry"("voucherCode");

-- CreateIndex
CREATE INDEX "JournalEntry_referenceId_idx" ON "JournalEntry"("referenceId");

-- CreateIndex
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBill_billCode_key" ON "VendorBill"("billCode");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBill_vendorId_vendorInvoiceNumber_key" ON "VendorBill"("vendorId", "vendorInvoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "VendorPayment_paymentCode_key" ON "VendorPayment"("paymentCode");

-- CreateIndex
CREATE INDEX "VendorPayment_vendorId_idx" ON "VendorPayment"("vendorId");
