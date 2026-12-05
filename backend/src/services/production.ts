import { Db } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { nextCode } from '../lib/codes';
import { logActivity, notifyRole } from '../lib/audit';
import { addDays, today } from '../lib/util';
import { changeStock, recordMovement } from './inventory';

export const WO_STAGES = ['PLANNING', 'MATERIAL_ISSUE', 'FABRICATION', 'ASSEMBLY', 'QUALITY_CHECK', 'PACKING', 'DONE'] as const;

/** Units of a component needed to make `qty` finished units, including scrap allowance. */
export const componentNeed = (perBatch: number, outputQty: number, scrapPct: number, qty: number) =>
  Math.ceil(((perBatch * qty) / Math.max(1, outputQty)) * (1 + scrapPct / 100) - 1e-9);

export async function createBom(
  db: Db,
  p: { productId: string; outputQty: number; notes?: string; items: { componentProductId: string; quantity: number; scrapPct?: number }[]; userId: string },
) {
  const product = await db.product.findUnique({ where: { id: p.productId } });
  if (!product) throw notFound('Product');
  if (p.items.some(i => i.componentProductId === p.productId)) throw badRequest('A product cannot be a component of itself');
  const items = [];
  for (const i of p.items) {
    const c = await db.product.findUnique({ where: { id: i.componentProductId } });
    if (!c) throw notFound(`Component ${i.componentProductId}`);
    items.push({ componentProductId: c.id, componentName: c.name, sku: c.sku, quantity: i.quantity, scrapPct: i.scrapPct ?? 0 });
  }
  const prev = await db.billOfMaterials.findFirst({ where: { productId: product.id }, orderBy: { version: 'desc' } });
  await db.billOfMaterials.updateMany({ where: { productId: product.id }, data: { isActive: false } });
  const bomCode = await nextCode(db, 'BOM');
  const bom = await db.billOfMaterials.create({
    data: { bomCode, productId: product.id, productName: product.name, version: (prev?.version ?? 0) + 1, outputQty: p.outputQty, notes: p.notes ?? '', items: { create: items } },
    include: { items: true },
  });
  await logActivity(db, { entityType: 'BOM', entityId: bom.id, userId: p.userId, action: 'BOM_CREATED', newValues: { bomCode, version: bom.version }, notes: `BOM ${bomCode} v${bom.version} for ${product.name}` });
  return bom;
}

async function materialAvailability<M extends { productId: string; requiredQty: number; issuedQty: number }>(db: Db, warehouseId: string, materials: M[]) {
  const out = [];
  for (const m of materials) {
    const rec = await db.inventoryRecord.findUnique({ where: { productId_warehouseId: { productId: m.productId, warehouseId } } });
    const free = rec ? rec.physicalStock - rec.reservedStock - rec.allocatedStock : 0;
    out.push({ ...m, available: free, shortage: Math.max(0, m.requiredQty - m.issuedQty - free) });
  }
  return out;
}

export async function createWorkOrder(
  db: Db,
  p: { productId: string; quantity: number; warehouseId: string; salesOrderId?: string; plannedStart?: string; plannedEnd?: string; priority?: string; notes?: string; raiseIndentForShortage?: boolean; userId: string },
) {
  const bom = await db.billOfMaterials.findFirst({ where: { productId: p.productId, isActive: true }, include: { items: true } });
  if (!bom) throw badRequest('This product has no active bill of materials. Create a BOM first.');
  const wh = await db.warehouse.findUnique({ where: { id: p.warehouseId } });
  if (!wh) throw notFound('Warehouse');
  const order = p.salesOrderId ? await db.salesOrder.findUnique({ where: { id: p.salesOrderId } }) : null;
  if (p.salesOrderId && !order) throw notFound('Sales order');

  const materials = bom.items.map(i => ({ productId: i.componentProductId, productName: i.componentName, sku: i.sku, requiredQty: componentNeed(i.quantity, bom.outputQty, i.scrapPct, p.quantity) }));
  const woCode = await nextCode(db, 'WO');
  const wo = await db.workOrder.create({
    data: {
      woCode,
      productId: bom.productId,
      productName: bom.productName,
      bomId: bom.id,
      bomCode: `${bom.bomCode} v${bom.version}`,
      quantity: p.quantity,
      warehouseId: wh.id,
      warehouseName: wh.name,
      salesOrderId: order?.id,
      orderCode: order?.orderCode,
      priority: p.priority ?? 'NORMAL',
      plannedStart: p.plannedStart ?? today(),
      plannedEnd: p.plannedEnd ?? addDays(7),
      notes: p.notes ?? '',
      createdByUserId: p.userId,
      materials: { create: materials },
    },
    include: { materials: true },
  });

  const avail = await materialAvailability(db, wh.id, wo.materials);
  const short = avail.filter(a => a.shortage > 0);
  let indent = null;
  if (short.length && p.raiseIndentForShortage !== false) {
    const indentCode = await nextCode(db, 'IND');
    indent = await db.purchaseIndent.create({
      data: {
        indentCode,
        salesOrderId: order?.id,
        status: 'APPROVED',
        createdByUserId: p.userId,
        items: {
          create: await Promise.all(
            short.map(async s => {
              const prod = await db.product.findUnique({ where: { id: s.productId } });
              return { productId: s.productId, productName: s.productName, sku: s.sku, requiredQty: s.requiredQty, availableQty: Math.max(0, s.available), shortageQty: s.shortage, targetWarehouseId: wh.id, targetWarehouseName: wh.name, requiredDate: wo.plannedStart, assignedVendorId: prod?.defaultVendorId ?? undefined };
            }),
          ),
        },
      },
    });
    await notifyRole(db, 'PURCHASE_MGR', `Material shortage for ${woCode}`, `Indent ${indentCode} raised for ${short.length} component(s).`, '/procurement');
  }
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: wo.id, userId: p.userId, action: 'WO_CREATED', newValues: { woCode, quantity: p.quantity, indent: indent?.indentCode }, notes: `Work order ${woCode}: make ${p.quantity} × ${bom.productName}` });
  return { ...wo, materialStatus: avail, indentCode: indent?.indentCode ?? null };
}

const loadWo = async (db: Db, id: string) => {
  const wo = await db.workOrder.findUnique({ where: { id }, include: { materials: true } });
  if (!wo) throw notFound('Work order');
  return wo;
};

export async function releaseWorkOrder(db: Db, id: string, userId: string) {
  const wo = await loadWo(db, id);
  if (wo.status !== 'PLANNED') throw badRequest(`Work order is ${wo.status}`);
  const updated = await db.workOrder.update({ where: { id }, data: { status: 'RELEASED', stage: 'MATERIAL_ISSUE' }, include: { materials: true } });
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: id, userId, action: 'WO_RELEASED', notes: `${wo.woCode} released to the shop floor` });
  return updated;
}

/** Issue components from the work order's warehouse (all outstanding, or the given quantities). */
export async function issueMaterials(db: Db, id: string, lines: { materialId: string; quantity: number }[] | undefined, userId: string) {
  const wo = await loadWo(db, id);
  if (!['RELEASED', 'IN_PROGRESS'].includes(wo.status)) throw badRequest('Release the work order before issuing material');
  const plan = lines ?? wo.materials.map(m => ({ materialId: m.id, quantity: m.requiredQty - m.issuedQty })).filter(l => l.quantity > 0);
  if (!plan.length) throw badRequest('All material has already been issued');
  for (const l of plan) {
    const m = wo.materials.find(x => x.id === l.materialId);
    if (!m) throw badRequest('Material line not on this work order');
    if (l.quantity <= 0) continue;
    await changeStock(db, m.productId, wo.warehouseId, { physical: -l.quantity });
    await recordMovement(db, { productId: m.productId, warehouseId: wo.warehouseId, movementType: 'PRODUCTION_ISSUE', quantity: -l.quantity, referenceType: 'WORK_ORDER', referenceId: wo.id, userId, notes: `Issued to ${wo.woCode}` });
    await db.workOrderMaterial.update({ where: { id: m.id }, data: { issuedQty: { increment: l.quantity } } });
  }
  const updated = await db.workOrder.update({
    where: { id },
    data: { status: 'IN_PROGRESS', actualStart: wo.actualStart ?? today(), stage: wo.stage === 'MATERIAL_ISSUE' || wo.stage === 'PLANNING' ? 'FABRICATION' : wo.stage },
    include: { materials: true },
  });
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: id, userId, action: 'WO_MATERIAL_ISSUED', notes: `Material issued for ${wo.woCode}` });
  return updated;
}

export async function setStage(db: Db, id: string, stage: string, userId: string) {
  const wo = await loadWo(db, id);
  if (!WO_STAGES.includes(stage as any)) throw badRequest('Unknown stage');
  if (!['RELEASED', 'IN_PROGRESS'].includes(wo.status)) throw badRequest(`Work order is ${wo.status}`);
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: id, userId, action: 'WO_STAGE', oldValues: { stage: wo.stage }, newValues: { stage }, notes: `${wo.woCode} moved to ${stage}` });
  return db.workOrder.update({ where: { id }, data: { stage }, include: { materials: true } });
}

/** Book finished goods into stock. Production is limited by the material issued so far. */
export async function recordOutput(db: Db, id: string, p: { goodQty: number; rejectedQty?: number; complete?: boolean; userId: string }) {
  const wo = await loadWo(db, id);
  if (wo.status !== 'IN_PROGRESS') throw badRequest('Issue material before recording output');
  const rejected = p.rejectedQty ?? 0;
  const made = wo.producedQty + wo.rejectedQty + p.goodQty + rejected;
  if (made > wo.quantity) throw badRequest(`Only ${wo.quantity - wo.producedQty - wo.rejectedQty} unit(s) left on ${wo.woCode}`);
  const bom = await db.billOfMaterials.findUnique({ where: { id: wo.bomId }, include: { items: true } });
  for (const m of wo.materials) {
    const per = bom?.items.find(i => i.componentProductId === m.productId);
    const needed = per ? Math.ceil(((per.quantity * made) / Math.max(1, bom!.outputQty)) - 1e-9) : 0;
    if (needed > m.issuedQty) throw badRequest(`Not enough ${m.productName} issued: ${made} unit(s) need ${needed}, issued ${m.issuedQty}`);
  }
  if (p.goodQty > 0) {
    await changeStock(db, wo.productId, wo.warehouseId, { physical: p.goodQty });
    await recordMovement(db, { productId: wo.productId, warehouseId: wo.warehouseId, movementType: 'PRODUCTION_RECEIPT', quantity: p.goodQty, referenceType: 'WORK_ORDER', referenceId: wo.id, userId: p.userId, notes: `Output of ${wo.woCode}` });
  }
  const producedQty = wo.producedQty + p.goodQty;
  const rejectedQty = wo.rejectedQty + rejected;
  const done = p.complete || producedQty + rejectedQty >= wo.quantity;
  let returned: { productName: string; qty: number }[] = [];
  if (done) returned = await returnUnused(db, wo, p.userId);
  const updated = await db.workOrder.update({
    where: { id },
    data: { producedQty, rejectedQty, ...(done ? { status: 'COMPLETED', stage: 'DONE', actualEnd: today() } : { stage: wo.stage === 'FABRICATION' ? 'ASSEMBLY' : wo.stage }) },
    include: { materials: true },
  });
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: id, userId: p.userId, action: done ? 'WO_COMPLETED' : 'WO_OUTPUT', newValues: { goodQty: p.goodQty, rejected, returned }, notes: `${wo.woCode}: ${p.goodQty} good, ${rejected} rejected${done ? ' — completed' : ''}` });
  if (done && wo.salesOrderId) await notifyRole(db, 'SALES_MGR', `${wo.woCode} completed`, `${producedQty} × ${wo.productName} ready for ${wo.orderCode}. Run a stock check on the order to allocate.`, `/sales/orders/${wo.salesOrderId}`);
  return { ...updated, materialReturned: returned };
}

async function returnUnused(db: Db, wo: Awaited<ReturnType<typeof loadWo>>, userId: string) {
  const bom = await db.billOfMaterials.findUnique({ where: { id: wo.bomId }, include: { items: true } });
  const made = await db.workOrder.findUnique({ where: { id: wo.id } });
  const total = (made?.producedQty ?? 0) + (made?.rejectedQty ?? 0);
  const out = [];
  for (const m of wo.materials) {
    const per = bom?.items.find(i => i.componentProductId === m.productId);
    const consumed = per ? componentNeed(per.quantity, bom!.outputQty, per.scrapPct, total) : m.issuedQty;
    const back = m.issuedQty - m.returnedQty - Math.min(consumed, m.issuedQty);
    if (back > 0) {
      await changeStock(db, m.productId, wo.warehouseId, { physical: back });
      await recordMovement(db, { productId: m.productId, warehouseId: wo.warehouseId, movementType: 'PRODUCTION_RETURN', quantity: back, referenceType: 'WORK_ORDER', referenceId: wo.id, userId, notes: `Unused material returned from ${wo.woCode}` });
      await db.workOrderMaterial.update({ where: { id: m.id }, data: { returnedQty: { increment: back } } });
      out.push({ productName: m.productName, qty: back });
    }
  }
  return out;
}

export async function cancelWorkOrder(db: Db, id: string, userId: string, reason?: string) {
  const wo = await loadWo(db, id);
  if (['COMPLETED', 'CANCELLED'].includes(wo.status)) throw badRequest(`Work order is already ${wo.status}`);
  if (wo.producedQty > 0) throw badRequest('Output already recorded. Complete the work order instead of cancelling it.');
  const returned = await returnUnused(db, wo, userId);
  await logActivity(db, { entityType: 'WORK_ORDER', entityId: id, userId, action: 'WO_CANCELLED', newValues: { returned }, notes: `${wo.woCode} cancelled${reason ? `: ${reason}` : ''}` });
  return db.workOrder.update({ where: { id }, data: { status: 'CANCELLED' }, include: { materials: true } });
}

export async function workOrderDetail(db: Db, id: string) {
  const wo = await loadWo(db, id);
  return { ...wo, materialStatus: await materialAvailability(db, wo.warehouseId, wo.materials) };
}
