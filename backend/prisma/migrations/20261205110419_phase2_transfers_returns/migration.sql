-- CreateTable
CREATE TABLE "StockTransfer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "transferCode" TEXT NOT NULL,
    "fromWarehouseId" TEXT NOT NULL,
    "fromWarehouseName" TEXT,
    "toWarehouseId" TEXT NOT NULL,
    "toWarehouseName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "requestedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "transporterName" TEXT,
    "vehicleNumber" TEXT,
    "ewayBillNumber" TEXT,
    "remarks" TEXT,
    "dispatchedAt" DATETIME,
    "receivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "StockTransferItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stockTransferId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StockTransferItem_stockTransferId_fkey" FOREIGN KEY ("stockTransferId") REFERENCES "StockTransfer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StockAdjustment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adjustmentCode" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "warehouseName" TEXT,
    "reason" TEXT NOT NULL,
    "remarks" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "StockAdjustmentItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stockAdjustmentId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "systemQty" INTEGER NOT NULL,
    "countedQty" INTEGER NOT NULL,
    "difference" INTEGER NOT NULL,
    CONSTRAINT "StockAdjustmentItem_stockAdjustmentId_fkey" FOREIGN KEY ("stockAdjustmentId") REFERENCES "StockAdjustment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CreditNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "creditNoteCode" TEXT NOT NULL,
    "salesInvoiceId" TEXT NOT NULL,
    "invoiceCode" TEXT,
    "salesOrderId" TEXT,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT,
    "noteDate" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "affectsStock" BOOLEAN NOT NULL DEFAULT true,
    "warehouseId" TEXT,
    "warehouseName" TEXT,
    "subtotal" REAL NOT NULL,
    "taxTotal" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "appliedAmount" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "remarks" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "CreditNoteItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "creditNoteId" TEXT NOT NULL,
    "salesInvoiceItemId" TEXT,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "damagedQty" INTEGER NOT NULL DEFAULT 0,
    "unitPrice" REAL NOT NULL,
    "taxRate" REAL NOT NULL,
    "taxAmount" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "CreditNoteItem_creditNoteId_fkey" FOREIGN KEY ("creditNoteId") REFERENCES "CreditNote" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DebitNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "debitNoteCode" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "poCode" TEXT,
    "vendorId" TEXT NOT NULL,
    "vendorName" TEXT,
    "warehouseId" TEXT NOT NULL,
    "warehouseName" TEXT,
    "noteDate" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "taxTotal" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "remarks" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DebitNoteItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "debitNoteId" TEXT NOT NULL,
    "purchaseOrderItemId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitRate" REAL NOT NULL,
    "taxRate" REAL NOT NULL,
    "taxAmount" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "DebitNoteItem_debitNoteId_fkey" FOREIGN KEY ("debitNoteId") REFERENCES "DebitNote" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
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
    "unitRate" REAL NOT NULL,
    "taxRate" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PurchaseOrderItem" ("acceptedQty", "id", "lineTotal", "orderedQty", "productId", "productName", "purchaseIndentItemId", "purchaseOrderId", "receivedQty", "rejectedQty", "salesOrderId", "salesOrderItemId", "sku", "taxRate", "unitRate") SELECT "acceptedQty", "id", "lineTotal", "orderedQty", "productId", "productName", "purchaseIndentItemId", "purchaseOrderId", "receivedQty", "rejectedQty", "salesOrderId", "salesOrderItemId", "sku", "taxRate", "unitRate" FROM "PurchaseOrderItem";
DROP TABLE "PurchaseOrderItem";
ALTER TABLE "new_PurchaseOrderItem" RENAME TO "PurchaseOrderItem";
CREATE TABLE "new_SalesInvoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "invoiceCode" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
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
INSERT INTO "new_SalesInvoice" ("balanceAmount", "createdAt", "customerId", "customerName", "dispatchId", "dueDate", "grandTotal", "id", "invoiceCode", "invoiceDate", "orderCode", "paidAmount", "paymentTerms", "salesOrderId", "status", "subtotal", "taxTotal") SELECT "balanceAmount", "createdAt", "customerId", "customerName", "dispatchId", "dueDate", "grandTotal", "id", "invoiceCode", "invoiceDate", "orderCode", "paidAmount", "paymentTerms", "salesOrderId", "status", "subtotal", "taxTotal" FROM "SalesInvoice";
DROP TABLE "SalesInvoice";
ALTER TABLE "new_SalesInvoice" RENAME TO "SalesInvoice";
CREATE UNIQUE INDEX "SalesInvoice_invoiceCode_key" ON "SalesInvoice"("invoiceCode");
CREATE TABLE "new_SalesInvoiceItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "salesInvoiceId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL,
    "returnedQty" INTEGER NOT NULL DEFAULT 0,
    "unitPrice" REAL NOT NULL,
    "taxRate" REAL NOT NULL,
    "taxAmount" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    CONSTRAINT "SalesInvoiceItem_salesInvoiceId_fkey" FOREIGN KEY ("salesInvoiceId") REFERENCES "SalesInvoice" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SalesInvoiceItem" ("description", "id", "lineTotal", "productId", "productName", "quantity", "salesInvoiceId", "sku", "taxAmount", "taxRate", "unitPrice") SELECT "description", "id", "lineTotal", "productId", "productName", "quantity", "salesInvoiceId", "sku", "taxAmount", "taxRate", "unitPrice" FROM "SalesInvoiceItem";
DROP TABLE "SalesInvoiceItem";
ALTER TABLE "new_SalesInvoiceItem" RENAME TO "SalesInvoiceItem";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "StockTransfer_transferCode_key" ON "StockTransfer"("transferCode");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_adjustmentCode_key" ON "StockAdjustment"("adjustmentCode");

-- CreateIndex
CREATE UNIQUE INDEX "CreditNote_creditNoteCode_key" ON "CreditNote"("creditNoteCode");

-- CreateIndex
CREATE UNIQUE INDEX "DebitNote_debitNoteCode_key" ON "DebitNote"("debitNoteCode");
