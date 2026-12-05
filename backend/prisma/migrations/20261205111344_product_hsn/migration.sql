-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'NOS',
    "hsnCode" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "standardPrice" REAL NOT NULL,
    "costPrice" REAL NOT NULL,
    "taxRate" REAL NOT NULL DEFAULT 18,
    "reorderLevel" INTEGER NOT NULL DEFAULT 0,
    "minStock" INTEGER NOT NULL DEFAULT 0,
    "maxStock" INTEGER NOT NULL DEFAULT 0,
    "defaultVendorId" TEXT,
    "defaultWarehouseId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Product" ("category", "costPrice", "createdAt", "defaultVendorId", "defaultWarehouseId", "description", "id", "isActive", "maxStock", "minStock", "name", "reorderLevel", "sku", "standardPrice", "taxRate", "uom", "updatedAt") SELECT "category", "costPrice", "createdAt", "defaultVendorId", "defaultWarehouseId", "description", "id", "isActive", "maxStock", "minStock", "name", "reorderLevel", "sku", "standardPrice", "taxRate", "uom", "updatedAt" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
