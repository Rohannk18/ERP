import { Db } from '../lib/prisma';
import { round2, today } from '../lib/util';

const monthKey = (d: string) => d.slice(0, 7);
function lastMonths(n: number, from = today()) {
  const out: string[] = [];
  const d = new Date(from.slice(0, 7) + '-01T00:00:00Z');
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setUTCMonth(x.getUTCMonth() - i);
    out.push(x.toISOString().slice(0, 7));
  }
  return out;
}
const nextMonths = (n: number) => {
  const d = new Date(today().slice(0, 7) + '-01T00:00:00Z');
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(d);
    x.setUTCMonth(x.getUTCMonth() + i + 1);
    return x.toISOString().slice(0, 7);
  });
};

/** Weighted moving average: recent months count more (weights 1..n). */
export function wma(series: number[]) {
  if (!series.length) return 0;
  const w = series.map((_, i) => i + 1);
  return series.reduce((s, v, i) => s + v * w[i], 0) / w.reduce((a, b) => a + b, 0);
}

/** Least-squares line through the series, projected `ahead` steps. */
export function linearProjection(series: number[], ahead: number) {
  const n = series.length;
  if (n < 2) return Array(ahead).fill(series[0] ?? 0);
  const xs = series.map((_, i) => i);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = series.reduce((a, b) => a + b, 0) / n;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (series[i] - my), 0) / (xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1);
  return Array.from({ length: ahead }, (_, k) => Math.max(0, my + slope * (n + k - mx)));
}

export async function demandForecast(db: Db, opts: { history?: number; leadTimeMonths?: number } = {}) {
  const history = opts.history ?? 6;
  const lead = opts.leadTimeMonths ?? 1;
  const months = lastMonths(history);
  const [orders, products, inventory, poItems] = await Promise.all([
    db.salesOrder.findMany({ where: { status: { not: 'CANCELLED' }, orderDate: { gte: `${months[0]}-01` } }, include: { items: true } }),
    db.product.findMany({ where: { isActive: true } }),
    db.inventoryRecord.findMany(),
    db.purchaseOrderItem.findMany({ where: { purchaseOrder: { status: { notIn: ['CANCELLED', 'CLOSED', 'RECEIVED', 'REJECTED'] } } } }),
  ]);
  const demand = new Map<string, number[]>();
  for (const o of orders) {
    const idx = months.indexOf(monthKey(o.orderDate));
    if (idx < 0) continue;
    for (const it of o.items) {
      const arr = demand.get(it.productId) ?? Array(history).fill(0);
      arr[idx] += it.orderedQty;
      demand.set(it.productId, arr);
    }
  }
  const rows = products.map(p => {
    const series = demand.get(p.id) ?? Array(history).fill(0);
    const forecast = Math.ceil(wma(series));
    const recs = inventory.filter(r => r.productId === p.id);
    const available = recs.reduce((s, r) => s + r.physicalStock - r.reservedStock - r.allocatedStock, 0);
    const onOrder = poItems.filter(i => i.productId === p.id).reduce((s, i) => s + Math.max(0, i.orderedQty - i.receivedQty), 0);
    const need = forecast * lead + p.reorderLevel;
    const suggestedOrderQty = Math.max(0, need - available - onOrder);
    const monthsOfCover = forecast > 0 ? round2(available / forecast) : null;
    return { productId: p.id, sku: p.sku, name: p.name, history: months.map((m, i) => ({ month: m, qty: series[i] })), forecastNextMonth: forecast, available, onOrder, reorderLevel: p.reorderLevel, monthsOfCover, suggestedOrderQty, estimatedCost: round2(suggestedOrderQty * p.costPrice), risk: forecast > 0 && available + onOrder < forecast ? 'STOCKOUT' : suggestedOrderQty > 0 ? 'REORDER' : 'OK' };
  });
  rows.sort((a, b) => (a.risk === b.risk ? b.forecastNextMonth - a.forecastNextMonth : a.risk === 'STOCKOUT' ? -1 : b.risk === 'STOCKOUT' ? 1 : a.risk === 'REORDER' ? -1 : 1));
  return { months, method: `Weighted moving average over ${history} months; reorder to cover ${lead} month(s) of demand plus reorder level`, rows };
}

export async function revenueForecast(db: Db, history = 12, ahead = 3) {
  const months = lastMonths(history);
  const [invoices, quotes] = await Promise.all([
    db.salesInvoice.findMany({ where: { invoiceDate: { gte: `${months[0]}-01` } } }),
    db.quotation.findMany({ where: { isActiveVersion: true, commercialStatus: { in: ['DRAFT', 'SUBMITTED', 'SENT'] } } }),
  ]);
  const actual = months.map(m => round2(invoices.filter(i => monthKey(i.invoiceDate) === m).reduce((s, i) => s + i.subtotal, 0)));
  const projected = linearProjection(actual, ahead).map(round2);
  const pipeline = round2(quotes.reduce((s, q) => s + (q.subtotal - q.discountTotal), 0));
  return { actual: months.map((m, i) => ({ month: m, revenue: actual[i] })), forecast: nextMonths(ahead).map((m, i) => ({ month: m, revenue: projected[i] })), openPipeline: pipeline, weightedPipeline: round2(pipeline * 0.3), method: 'Linear trend on monthly invoiced revenue (before tax); pipeline weighted at 30% win rate' };
}
