import { Db } from '../lib/prisma';
import { badRequest } from '../lib/errors';

export async function getProductStock(db: Db, productId: string) {
  const records = await db.inventoryRecord.findMany({ where: { productId } });
  let totalPhysical = 0;
  let totalReserved = 0;
  let totalAllocated = 0;
  for (const r of records) {
    totalPhysical += r.physicalStock;
    totalReserved += r.reservedStock;
    totalAllocated += r.allocatedStock;
  }
  return {
    productId,
    totalPhysical,
    totalReserved,
    totalAllocated,
    totalAvailable: Math.max(0, totalPhysical - totalReserved - totalAllocated),
    byWarehouse: records.map(r => ({
      warehouseId: r.warehouseId,
      physical: r.physicalStock,
      reserved: r.reservedStock,
      allocated: r.allocatedStock,
      available: Math.max(0, r.physicalStock - r.reservedStock - r.allocatedStock),
    })),
  };
}

export const available = (r: { physicalStock: number; reservedStock: number; allocatedStock: number }) =>
  r.physicalStock - r.reservedStock - r.allocatedStock;

export async function getOrCreateRecord(db: Db, productId: string, warehouseId: string) {
  return db.inventoryRecord.upsert({
    where: { productId_warehouseId: { productId, warehouseId } },
    create: { productId, warehouseId },
    update: {},
  });
}

export async function recordMovement(
  db: Db,
  m: {
    productId: string;
    warehouseId: string;
    movementType: string;
    quantity: number;
    referenceType: string;
    referenceId: string;
    userId: string;
    notes?: string;
  },
) {
  return db.stockMovement.create({ data: { ...m, notes: m.notes ?? '' } });
}

/** Change stock buckets for a product in a warehouse; refuses to go negative. */
export async function changeStock(
  db: Db,
  productId: string,
  warehouseId: string,
  delta: { physical?: number; reserved?: number; allocated?: number },
) {
  const rec = await getOrCreateRecord(db, productId, warehouseId);
  const next = {
    physicalStock: rec.physicalStock + (delta.physical ?? 0),
    reservedStock: rec.reservedStock + (delta.reserved ?? 0),
    allocatedStock: rec.allocatedStock + (delta.allocated ?? 0),
  };
  if (next.physicalStock < 0 || next.reservedStock < 0 || next.allocatedStock < 0) {
    throw badRequest(`Stock for product ${productId} in warehouse ${warehouseId} would go negative`);
  }
  if ((delta.physical ?? 0) < 0 && next.physicalStock < next.reservedStock + next.allocatedStock) {
    throw badRequest(`Not enough free stock of product ${productId} in warehouse ${warehouseId}: the rest is allocated or reserved`);
  }
  return db.inventoryRecord.update({ where: { id: rec.id }, data: next });
}
