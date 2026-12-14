import React, { useState } from 'react';
import { ArrowLeftRight, ClipboardCheck, Plus, Trash2, FileDown } from 'lucide-react';
import { http, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Tabs, TextArea, useLoad } from '../../components/ui/kit';

type Line = { productId: string; quantity: number };

export const StockOperationsPage: React.FC = () => {
  const { showToast, currentUser, can } = useApp();
  const [tab, setTab] = useState('transfers');
  const masters = useLoad(() => Promise.all([http.get<any[]>('/warehouses'), http.get<any[]>('/products')]));
  const transfers = useLoad(() => http.get<any[]>('/inventory/transfers'));
  const adjustments = useLoad(() => http.get<any[]>('/inventory/adjustments'));
  const [warehouses, products] = masters.data ?? [[], []];
  const whOpts = warehouses.map(w => ({ value: w.id, label: w.name }));
  const prodOpts = products.map(p => ({ value: p.id, label: `${p.sku} — ${p.name}` }));

  const [trOpen, setTrOpen] = useState(false);
  const [tr, setTr] = useState({ fromWarehouseId: '', toWarehouseId: '', remarks: '', items: [{ productId: '', quantity: 1 }] as Line[] });
  const [adjOpen, setAdjOpen] = useState(false);
  const [adj, setAdj] = useState({ warehouseId: '', reason: 'PHYSICAL_COUNT', remarks: '', items: [{ productId: '', countedQty: 0 }] });

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      showToast('success', ok, '');
      transfers.reload();
      adjustments.reload();
    } catch (e: any) {
      showToast('error', 'Action failed', e.message);
    }
  };

  const transferActions = (t: any) => {
    const mine = t.requestedByUserId === currentUser.id;
    return (
      <div className="flex gap-1 flex-wrap">
        {t.status === 'PENDING_APPROVAL' && can('inventory:write') && (!mine || currentUser.role === 'SUPER_ADMIN') && (
          <>
            <Button onClick={() => act(() => http.post(`/inventory/transfers/${t.id}/approve`, { approve: true }), 'Transfer approved')}>Approve</Button>
            <Button variant="secondary" onClick={() => act(() => http.post(`/inventory/transfers/${t.id}/approve`, { approve: false }), 'Transfer rejected')}>Reject</Button>
          </>
        )}
        {t.status === 'APPROVED' && (
          <Button
            onClick={() => {
              const eway = window.prompt('E-way bill number (optional)') ?? undefined;
              act(() => http.post(`/inventory/transfers/${t.id}/dispatch`, { ewayBillNumber: eway || undefined }), 'Transfer dispatched');
            }}
          >
            Dispatch
          </Button>
        )}
        {t.status === 'IN_TRANSIT' && <Button onClick={() => act(() => http.post(`/inventory/transfers/${t.id}/receive`), 'Transfer received')}>Receive all</Button>}
        {['PENDING_APPROVAL', 'APPROVED'].includes(t.status) && (
          <Button variant="ghost" onClick={() => act(() => http.post(`/inventory/transfers/${t.id}/cancel`), 'Transfer cancelled')}>Cancel</Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Stock Operations"
        subtitle="Move stock between warehouses and post physical counts or write-offs."
        icon={ArrowLeftRight}
        actions={
          <>
            <Button variant="secondary" icon={FileDown} onClick={() => downloadFile('/export/stock.xlsx', 'stock.xlsx').catch(e => showToast('error', 'Export failed', e.message))}>Stock Excel</Button>
            <Button icon={Plus} onClick={() => setTrOpen(true)}>New transfer</Button>
            <Button icon={ClipboardCheck} variant="secondary" onClick={() => setAdjOpen(true)}>Stock count / adjustment</Button>
          </>
        }
      />
      <ErrorNote error={masters.error || transfers.error || adjustments.error} />
      <Tabs tabs={[{ key: 'transfers', label: 'Transfers' }, { key: 'adjustments', label: 'Adjustments & counts' }]} active={tab} onChange={setTab} />

      {tab === 'transfers' ? (
        <Card>
          <DataTable
            rows={transfers.data ?? []}
            columns={[
              { header: 'Transfer', render: t => <span className="font-mono">{t.transferCode}</span> },
              { header: 'From → To', render: t => `${t.fromWarehouseName} → ${t.toWarehouseName}` },
              { header: 'Items', render: t => t.items.map((i: any) => `${i.productName} × ${i.quantity}`).join(', ') },
              { header: 'E-way bill', render: t => t.ewayBillNumber || '—' },
              { header: 'Status', render: t => <Badge value={t.status} /> },
              { header: 'Actions', render: transferActions },
            ]}
          />
        </Card>
      ) : (
        <Card>
          <DataTable
            rows={adjustments.data ?? []}
            columns={[
              { header: 'Adjustment', render: a => <span className="font-mono">{a.adjustmentCode}</span> },
              { header: 'Date', render: a => a.createdAt.slice(0, 10) },
              { header: 'Warehouse', render: a => a.warehouseName },
              { header: 'Reason', render: a => <Badge value={a.reason} tone="slate" /> },
              { header: 'Changes', render: a => a.items.map((i: any) => `${i.productName}: ${i.systemQty} → ${i.countedQty} (${i.difference >= 0 ? '+' : ''}${i.difference})`).join('; ') },
            ]}
          />
        </Card>
      )}

      <Modal open={trOpen} title="New stock transfer" onClose={() => setTrOpen(false)} wide>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From warehouse"><Select value={tr.fromWarehouseId} onChange={e => setTr({ ...tr, fromWarehouseId: e.target.value })} options={whOpts} placeholder="Select" /></Field>
          <Field label="To warehouse"><Select value={tr.toWarehouseId} onChange={e => setTr({ ...tr, toWarehouseId: e.target.value })} options={whOpts} placeholder="Select" /></Field>
        </div>
        {tr.items.map((l, i) => (
          <div key={i} className="flex gap-2 items-end">
            <div className="flex-1"><Field label="Product"><Select value={l.productId} onChange={e => setTr({ ...tr, items: tr.items.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)) })} options={prodOpts} placeholder="Select" /></Field></div>
            <div className="w-28"><Field label="Qty"><Input type="number" min={1} value={l.quantity} onChange={e => setTr({ ...tr, items: tr.items.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) } : x)) })} /></Field></div>
            <Button variant="ghost" icon={Trash2} onClick={() => setTr({ ...tr, items: tr.items.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Button variant="secondary" icon={Plus} onClick={() => setTr({ ...tr, items: [...tr.items, { productId: '', quantity: 1 }] })}>Add line</Button>
        <Field label="Remarks"><TextArea value={tr.remarks} onChange={e => setTr({ ...tr, remarks: e.target.value })} /></Field>
        <Button onClick={() => act(() => http.post('/inventory/transfers', tr), 'Transfer requested').then(() => setTrOpen(false))}>Request transfer</Button>
      </Modal>

      <Modal open={adjOpen} title="Stock count / adjustment" onClose={() => setAdjOpen(false)} wide>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Warehouse"><Select value={adj.warehouseId} onChange={e => setAdj({ ...adj, warehouseId: e.target.value })} options={whOpts} placeholder="Select" /></Field>
          <Field label="Reason">
            <Select value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })} options={['PHYSICAL_COUNT', 'DAMAGE', 'EXPIRY', 'THEFT_LOSS', 'FOUND', 'OPENING_BALANCE', 'OTHER'].map(v => ({ value: v, label: v.replace(/_/g, ' ') }))} />
          </Field>
        </div>
        {adj.items.map((l, i) => (
          <div key={i} className="flex gap-2 items-end">
            <div className="flex-1"><Field label="Product"><Select value={l.productId} onChange={e => setAdj({ ...adj, items: adj.items.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)) })} options={prodOpts} placeholder="Select" /></Field></div>
            <div className="w-32"><Field label="Counted qty"><Input type="number" min={0} value={l.countedQty} onChange={e => setAdj({ ...adj, items: adj.items.map((x, j) => (j === i ? { ...x, countedQty: Number(e.target.value) } : x)) })} /></Field></div>
            <Button variant="ghost" icon={Trash2} onClick={() => setAdj({ ...adj, items: adj.items.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Button variant="secondary" icon={Plus} onClick={() => setAdj({ ...adj, items: [...adj.items, { productId: '', countedQty: 0 }] })}>Add line</Button>
        <Field label="Remarks"><TextArea value={adj.remarks} onChange={e => setAdj({ ...adj, remarks: e.target.value })} /></Field>
        <p className="text-[11px] text-slate-400">Each product is set to the counted quantity in this warehouse; the difference is posted to the stock ledger.</p>
        <Button onClick={() => act(() => http.post('/inventory/adjustments', adj), 'Adjustment posted').then(() => setAdjOpen(false))}>Post adjustment</Button>
      </Modal>
    </div>
  );
};
