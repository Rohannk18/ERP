import React, { useState } from 'react';
import { Factory, Plus, Trash2 } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, useLoad } from '../../components/ui/kit';

const STAGES = ['PLANNING', 'MATERIAL_ISSUE', 'FABRICATION', 'ASSEMBLY', 'QUALITY_CHECK', 'PACKING', 'DONE'];
const tone = (s: string) => (s === 'COMPLETED' ? 'green' : s === 'IN_PROGRESS' ? 'blue' : s === 'CANCELLED' ? 'slate' : s === 'RELEASED' ? 'amber' : 'slate');
const label = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());

export const ProductionPage: React.FC = () => {
  const { showToast, can } = useApp();
  const [tab, setTab] = useState('board');
  const wos = useLoad(() => http.get<any[]>('/production/work-orders'));
  const boms = useLoad(() => http.get<any[]>('/production/boms'));
  const products = useLoad(() => http.get<any[]>('/products'));
  const whs = useLoad(() => http.get<any[]>('/warehouses'));
  const orders = useLoad(() => http.get<any[]>('/sales-orders').catch(() => []));
  const canWrite = can('production:write');

  const [bom, setBom] = useState<any>(null);
  const [wo, setWo] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [output, setOutput] = useState({ goodQty: 0, rejectedQty: 0, complete: false });

  const productOpts = (products.data ?? []).map(p => ({ value: p.id, label: `${p.name} (${p.sku})` }));
  const bomProducts = new Set((boms.data ?? []).filter(b => b.isActive).map(b => b.productId));

  const act = async (fn: () => Promise<any>, ok: string) => {
    try {
      const r = await fn();
      showToast('success', ok, r?.indentCode ? `Material short: purchase indent ${r.indentCode} raised` : r?.materialReturned?.length ? `Unused material returned to stock` : '');
      wos.reload();
      boms.reload();
      if (detail) setDetail(await http.get(`/production/work-orders/${detail.id}`));
      return r;
    } catch (e: any) {
      showToast('error', 'Action failed', e.message);
    }
  };
  const open = async (id: string) => {
    setOutput({ goodQty: 0, rejectedQty: 0, complete: false });
    try { setDetail(await http.get(`/production/work-orders/${id}`)); } catch (e: any) { showToast('error', 'Could not load', e.message); }
  };

  const rows = wos.data ?? [];
  const active = rows.filter(r => ['RELEASED', 'IN_PROGRESS'].includes(r.status));

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Production"
        subtitle="Bills of materials, work orders, material issue to the shop floor and finished-goods receipt."
        icon={Factory}
        actions={canWrite && <><Button icon={Plus} onClick={() => setWo({ productId: '', quantity: 1, warehouseId: whs.data?.[0]?.id ?? '', salesOrderId: '', priority: 'NORMAL', plannedEnd: '' })}>New work order</Button><Button variant="secondary" onClick={() => setBom({ productId: '', outputQty: 1, items: [{ componentProductId: '', quantity: 1, scrapPct: 0 }] })}>New BOM</Button></>}
      />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat label="Planned" value={rows.filter(r => r.status === 'PLANNED').length} />
        <Stat label="On the floor" value={active.length} />
        <Stat label="Completed" value={rows.filter(r => r.status === 'COMPLETED').length} />
        <Stat label="Products with a BOM" value={bomProducts.size} />
      </div>
      <ErrorNote error={wos.error || boms.error} />
      <Tabs tabs={[{ key: 'board', label: 'Shop floor' }, { key: 'list', label: 'All work orders' }, { key: 'bom', label: 'Bills of materials' }]} active={tab} onChange={setTab} />

      {tab === 'board' && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {STAGES.slice(0, 6).map(stage => (
            <div key={stage} className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 min-h-[200px]">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-2">{label(stage)}</div>
              <div className="space-y-2">
                {rows.filter(r => r.stage === stage && !['CANCELLED', 'COMPLETED'].includes(r.status)).map(r => (
                  <button key={r.id} onClick={() => open(r.id)} className="w-full text-left bg-slate-800/70 hover:bg-slate-800 rounded-lg p-2 border border-slate-700/50">
                    <div className="text-xs font-mono text-emerald-400">{r.woCode}</div>
                    <div className="text-xs text-slate-200 truncate">{r.productName}</div>
                    <div className="text-[10px] text-slate-500">{r.producedQty}/{r.quantity} · due {r.plannedEnd}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'list' && (
        <Card>
          <DataTable<any>
            rows={rows}
            onRowClick={r => open(r.id)}
            columns={[
              { header: 'WO', render: r => <span className="font-mono">{r.woCode}</span> },
              { header: 'Product', render: r => r.productName },
              { header: 'Qty', align: 'right', render: r => `${r.producedQty}/${r.quantity}` },
              { header: 'Order', render: r => r.orderCode ?? '—' },
              { header: 'Stage', render: r => label(r.stage) },
              { header: 'Due', render: r => r.plannedEnd },
              { header: 'Priority', render: r => r.priority },
              { header: 'Status', render: r => <Badge value={r.status} tone={tone(r.status)} /> },
            ]}
            empty="No work orders yet. Create a BOM, then a work order."
          />
        </Card>
      )}

      {tab === 'bom' && (
        <Card>
          <DataTable<any>
            rows={boms.data ?? []}
            columns={[
              { header: 'BOM', render: r => <span className="font-mono">{r.bomCode}</span> },
              { header: 'Product', render: r => r.productName },
              { header: 'Version', render: r => <>v{r.version} {r.isActive ? <Badge value="ACTIVE" tone="green" /> : <span className="text-slate-500 text-xs">superseded</span>}</> },
              { header: 'Makes', render: r => r.outputQty },
              { header: 'Components', render: r => <div className="text-xs">{r.items.map((i: any) => <div key={i.id}>{i.quantity} × {i.componentName}{i.scrapPct ? ` (+${i.scrapPct}% scrap)` : ''}</div>)}</div> },
            ]}
            empty="No bills of materials yet."
          />
        </Card>
      )}

      <Modal open={!!bom} title="New bill of materials" onClose={() => setBom(null)} wide>
        {bom && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Finished product" hint={bomProducts.has(bom.productId) ? 'Saving creates a new version and retires the current one' : undefined}><Select value={bom.productId} placeholder="Choose product" options={productOpts} onChange={e => setBom({ ...bom, productId: e.target.value })} /></Field>
              <Field label="Batch size (units made)"><Input type="number" value={bom.outputQty} onChange={e => setBom({ ...bom, outputQty: e.target.value })} /></Field>
            </div>
            {bom.items.map((it: any, i: number) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-7"><Select value={it.componentProductId} placeholder="Component" options={productOpts.filter(o => o.value !== bom.productId)} onChange={e => setBom({ ...bom, items: bom.items.map((x: any, j: number) => (j === i ? { ...x, componentProductId: e.target.value } : x)) })} /></div>
                <Input className="col-span-2" type="number" placeholder="Qty" value={it.quantity} onChange={e => setBom({ ...bom, items: bom.items.map((x: any, j: number) => (j === i ? { ...x, quantity: e.target.value } : x)) })} />
                <Input className="col-span-2" type="number" placeholder="Scrap %" value={it.scrapPct} onChange={e => setBom({ ...bom, items: bom.items.map((x: any, j: number) => (j === i ? { ...x, scrapPct: e.target.value } : x)) })} />
                <button className="col-span-1 text-slate-500 hover:text-red-400" disabled={bom.items.length === 1} onClick={() => setBom({ ...bom, items: bom.items.filter((_: any, j: number) => j !== i) })}><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <div className="flex justify-between">
              <Button variant="ghost" icon={Plus} onClick={() => setBom({ ...bom, items: [...bom.items, { componentProductId: '', quantity: 1, scrapPct: 0 }] })}>Add component</Button>
              <Button onClick={() => act(() => http.post('/production/boms', { ...bom, outputQty: Number(bom.outputQty), items: bom.items.filter((i: any) => i.componentProductId).map((i: any) => ({ ...i, quantity: Number(i.quantity), scrapPct: Number(i.scrapPct) })) }), 'BOM saved').then(r => r && setBom(null))}>Save BOM</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!wo} title="New work order" onClose={() => setWo(null)}>
        {wo && (
          <div className="space-y-4">
            <Field label="Product to make" hint="Only products with an active BOM are listed"><Select value={wo.productId} placeholder="Choose product" options={productOpts.filter(o => bomProducts.has(o.value))} onChange={e => setWo({ ...wo, productId: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Quantity"><Input type="number" value={wo.quantity} onChange={e => setWo({ ...wo, quantity: e.target.value })} /></Field>
              <Field label="Priority"><Select value={wo.priority} options={['LOW', 'NORMAL', 'HIGH', 'URGENT'].map(v => ({ value: v, label: v }))} onChange={e => setWo({ ...wo, priority: e.target.value })} /></Field>
            </div>
            <Field label="Production warehouse" hint="Components are issued from and finished goods received into this warehouse"><Select value={wo.warehouseId} options={(whs.data ?? []).map(w => ({ value: w.id, label: w.name }))} onChange={e => setWo({ ...wo, warehouseId: e.target.value })} /></Field>
            <Field label="For sales order (optional)"><Select value={wo.salesOrderId} placeholder="Make to stock" options={(orders.data ?? []).filter((o: any) => !['CANCELLED', 'COMPLETED', 'INVOICED'].includes(o.status)).map((o: any) => ({ value: o.id, label: `${o.orderCode} · ${o.customerName}` }))} onChange={e => setWo({ ...wo, salesOrderId: e.target.value })} /></Field>
            <Field label="Target completion"><Input type="date" value={wo.plannedEnd} onChange={e => setWo({ ...wo, plannedEnd: e.target.value })} /></Field>
            <div className="flex justify-end"><Button onClick={() => act(() => http.post('/production/work-orders', { ...wo, quantity: Number(wo.quantity), salesOrderId: wo.salesOrderId || undefined, plannedEnd: wo.plannedEnd || undefined }), 'Work order created').then(r => r && setWo(null))}>Create</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!detail} title={detail ? `${detail.woCode}: ${detail.productName}` : ''} onClose={() => setDetail(null)} wide>
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center text-sm text-slate-300">
              <Badge value={detail.status} tone={tone(detail.status)} />
              <span>Made {detail.producedQty} of {detail.quantity}{detail.rejectedQty ? `, ${detail.rejectedQty} rejected` : ''}</span>
              <span className="text-slate-500">· {detail.warehouseName} · BOM {detail.bomCode}{detail.orderCode ? ` · for ${detail.orderCode}` : ''}</span>
            </div>
            <div className="flex gap-1 flex-wrap">
              {STAGES.map(s => (
                <button key={s} disabled={!canWrite || !['RELEASED', 'IN_PROGRESS'].includes(detail.status) || s === 'DONE'} onClick={() => act(() => http.post(`/production/work-orders/${detail.id}/stage`, { stage: s }), `Moved to ${label(s)}`)} className={`px-2 py-1 rounded-md text-[11px] border ${detail.stage === s ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'border-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-50'}`}>{label(s)}</button>
              ))}
            </div>
            <DataTable<any>
              rows={detail.materialStatus}
              columns={[
                { header: 'Component', render: r => r.productName },
                { header: 'Required', align: 'right', render: r => r.requiredQty },
                { header: 'Issued', align: 'right', render: r => r.issuedQty },
                { header: 'Returned', align: 'right', render: r => r.returnedQty },
                { header: 'Free in warehouse', align: 'right', render: r => r.available },
                { header: '', render: r => (r.shortage > 0 ? <Badge value={`Short ${r.shortage}`} tone="red" /> : null) },
              ]}
            />
            {canWrite && (
              <div className="flex flex-wrap gap-2 items-end justify-between border-t border-slate-800 pt-4">
                <div className="flex gap-2">
                  {detail.status === 'PLANNED' && <Button onClick={() => act(() => http.post(`/production/work-orders/${detail.id}/release`), 'Released to shop floor')}>Release</Button>}
                  {['RELEASED', 'IN_PROGRESS'].includes(detail.status) && detail.materials.some((m: any) => m.issuedQty < m.requiredQty) && <Button variant="secondary" onClick={() => act(() => http.post(`/production/work-orders/${detail.id}/issue`, {}), 'Material issued')}>Issue all material</Button>}
                  {!['COMPLETED', 'CANCELLED'].includes(detail.status) && detail.producedQty === 0 && <Button variant="danger" onClick={() => act(() => http.post(`/production/work-orders/${detail.id}/cancel`, {}), 'Work order cancelled')}>Cancel</Button>}
                </div>
                {detail.status === 'IN_PROGRESS' && (
                  <div className="flex gap-2 items-end">
                    <Field label="Good units"><Input type="number" className="w-24" value={output.goodQty} onChange={e => setOutput({ ...output, goodQty: Number(e.target.value) })} /></Field>
                    <Field label="Rejected"><Input type="number" className="w-20" value={output.rejectedQty} onChange={e => setOutput({ ...output, rejectedQty: Number(e.target.value) })} /></Field>
                    <label className="text-xs text-slate-400 flex items-center gap-1 pb-2"><input type="checkbox" checked={output.complete} onChange={e => setOutput({ ...output, complete: e.target.checked })} /> close WO</label>
                    <Button onClick={() => act(() => http.post(`/production/work-orders/${detail.id}/output`, output), 'Output booked into stock')}>Record output</Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
