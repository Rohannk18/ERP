-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SystemSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "invoiceTrigger" TEXT NOT NULL DEFAULT 'ON_EXECUTION',
    "allocationStrategy" TEXT NOT NULL DEFAULT 'FIFO',
    "autoStockCheckOnApproval" BOOLEAN NOT NULL DEFAULT true,
    "autoIndentOnShortage" BOOLEAN NOT NULL DEFAULT true,
    "autoAllocateOnGRN" BOOLEAN NOT NULL DEFAULT true,
    "allowPartialDispatch" BOOLEAN NOT NULL DEFAULT true,
    "disabledModules" TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO "new_SystemSettings" ("allocationStrategy", "allowPartialDispatch", "autoAllocateOnGRN", "autoIndentOnShortage", "autoStockCheckOnApproval", "id", "invoiceTrigger") SELECT "allocationStrategy", "allowPartialDispatch", "autoAllocateOnGRN", "autoIndentOnShortage", "autoStockCheckOnApproval", "id", "invoiceTrigger" FROM "SystemSettings";
DROP TABLE "SystemSettings";
ALTER TABLE "new_SystemSettings" RENAME TO "SystemSettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
