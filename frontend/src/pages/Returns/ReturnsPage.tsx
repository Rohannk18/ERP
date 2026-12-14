import React, { useState } from 'react';
import { Undo2, FileDown, FileText } from 'lucide-react';
import { http, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Tabs, TextArea, inr, useLoad } from '../../components/ui/kit';

const CN_REASONS = ['SALES_RETURN', 'POST_SALE_DISCOUNT', 'DEFICIENCY_IN_SERVICE', 'CORRECTION_IN_INVOICE', 'CHANGE_IN_POS', 'FINALIZATION_OF_PROVISIONAL_ASSESSMENT', 'OTHERS'];
const DN_REASONS = ['DAMAGED', 'WRONG_ITEM', 'EXCESS_SUPPLY', 'QUALITY_REJECTED', 'RATE_DIFFERENCE', 'OTHERS'];
const opts = (a: string[]) => a.map(v => ({ value: v, label: v.replace(/_/g, ' ') }));

export const ReturnsPage: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState('credit');
  const cns = useLoad(() => http.get<any[]>('/finance/credit-notes'));
  const dns = useLoad(() => http.get<any[]>('/procurement/debit-notes'));
  const invoices = useLoad(() => http.get<any[]>('/finance/invoices'));
  const pos = useLoad(() => http.get<any[]>('/procurement/orders'));
  const whs = useLoad(() => http.get<any[]>('/warehouses'));

  const [cnOpen, setCnOpen] = useState(false);
  const [cn, setCn] = useState<any>({ salesInvoiceId: '', reason: 'SALES_RETURN', affectsStock: true, warehouseId: '', remarks: '', qty: {} as Record<string, { quantity: number; damagedQty: number }>, value: 0, taxRate: 18 });
  const [dnOpen, setDnOpen] = useState(false);
  const [dn, setDn] = useState<any>({ purchaseOrderId: '', reason: 'DAMAGED', remarks: '', qty: {} as Record<string, number> });

  const inv = invoices.data?.find(i => i.id === cn.salesInvoiceId);
  const po = pos.data?.find(p => p.id === dn.purchaseOrderId);
  const isGoods = cn.reason === 'SALES_RETURN';

  const submitCn = async () => {
    try {
      const body: any = { salesInvoiceId: cn.salesInvoiceId, reason: cn.reason, affectsStock: isGoods && cn.affectsStock, warehouseId: cn.warehouseId || undefined, remarks: cn.remarks };
      if (isGoods) body.items = Object.entries(cn.qty).map(([salesInvoiceItemId, v]: any) => ({ salesInvoiceItemId, ...v }));
      else body.valueAdjustment = { taxableAmount: Number(cn.value), taxRate: Number(cn.taxRate) };
      const r = await http.post<any>('/finance/credit-notes', body);
      showToast('success', `Credit note ${r.creditNoteCode} issued`, inr(r.grandTotal));
      setCnOpen(false);
      cns.reload();
      invoices.reload();
    } catch (e: any) {
      showToast('error', 'Credit note failed', e.message);
    }
  };
  const submitDn = async () => {
    try {
      const r = await http.post<any>('/procurement/debit-notes', { purchaseOrderId: dn.purchaseOrderId, reason: dn.reason, remarks: dn.remarks, items: Object.entries(dn.qty).map(([purchaseOrderItemId, quantity]) => ({ purchaseOrderItemId, quantity })) });
      showToast('success', `Debit note ${r.debitNoteCode} raised`, inr(r.grandTotal));
      setDnOpen(false);
      dns.reload();
    } catch (e: any) {
      showToast('error', 'Debit note failed', e.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Returns, Credit & Debit Notes"
        subtitle="Sales returns and price corrections (credit notes) and returns to vendors (debit notes)."
        icon={Undo2}
        actions={
          <>
            <Button onClick={() => setCnOpen(true)}>New credit note</Button>
            <Button variant="secondary" onClick={() => setDnOpen(true)}>New debit note</Button>
          </>
        }
      />
      <ErrorNote error={cns.error || dns.error} />
      <Tabs tabs={[{ key: 'credit', label: 'Credit notes (customers)' }, { key: 'debit', label: 'Debit notes (vendors)' }]} active={tab} onChange={setTab} />
      {tab === 'credit' ? (
        <Card>
          <DataTable
            rows={cns.data ?? []}
            columns={[
              { header: 'Note', render: r => <span className="font-mono">{r.creditNoteCode}</span> },
              { header: 'Date', render: r => r.noteDate },
              { header: 'Customer', render: r => r.customerName },
              { header: 'Invoice', render: r => r.invoiceCode },
              { header: 'Reason', render: r => <Badge value={r.reason} tone="slate" /> },
              { header: 'Amount', align: 'right', render: r => inr(r.grandTotal) },
              { header: '', render: r => <Button variant="ghost" icon={FileText} onClick={() => downloadFile(`/finance/credit-notes/${r.id}/pdf`, `${r.creditNoteCode}.pdf`, true)}>PDF</Button> },
            ]}
          />
        </Card>
      ) : (
        <Card>
          <DataTable
            rows={dns.data ?? []}
            columns={[
              { header: 'Note', render: r => <span className="font-mono">{r.debitNoteCode}</span> },
              { header: 'Date', render: r => r.noteDate },
              { header: 'Vendor', render: r => r.vendorName },
              { header: 'PO', render: r => r.poCode },
              { header: 'Reason', render: r => <Badge value={r.reason} tone="slate" /> },
              { header: 'Items', render: r => r.items.map((i: any) => `${i.productName} × ${i.quantity}`).join(', ') },
              { header: 'Amount', align: 'right', render: r => inr(r.grandTotal) },
            ]}
          />
        </Card>
      )}

      <Modal open={cnOpen} title="New credit note" onClose={() => setCnOpen(false)} wide>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Invoice">
            <Select value={cn.salesInvoiceId} onChange={e => setCn({ ...cn, salesInvoiceId: e.target.value, qty: {} })} placeholder="Select" options={(invoices.data ?? []).map(i => ({ value: i.id, label: `${i.invoiceCode} — ${i.customerName} (${inr(i.grandTotal)})` }))} />
          </Field>
          <Field label="GST reason"><Select value={cn.reason} onChange={e => setCn({ ...cn, reason: e.target.value })} options={opts(CN_REASONS)} /></Field>
        </div>
        {inv && isGoods && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Return goods to stock?">
                <Select value={cn.affectsStock ? 'yes' : 'no'} onChange={e => setCn({ ...cn, affectsStock: e.target.value === 'yes' })} options={[{ value: 'yes', label: 'Yes, put good units back into stock' }, { value: 'no', label: 'No (value only)' }]} />
              </Field>
              {cn.affectsStock && <Field label="Warehouse"><Select value={cn.warehouseId} onChange={e => setCn({ ...cn, warehouseId: e.target.value })} placeholder="Select" options={(whs.data ?? []).map(w => ({ value: w.id, label: w.name }))} /></Field>}
            </div>
            <DataTable
              rows={inv.items}
              columns={[
                { header: 'Item', render: (i: any) => i.productName },
                { header: 'Invoiced', align: 'right', render: (i: any) => i.quantity },
                { header: 'Already returned', align: 'right', render: (i: any) => i.returnedQty ?? 0 },
                { header: 'Return qty', render: (i: any) => <Input type="number" min={0} value={cn.qty[i.id]?.quantity ?? 0} onChange={e => setCn({ ...cn, qty: { ...cn.qty, [i.id]: { quantity: Number(e.target.value), damagedQty: cn.qty[i.id]?.damagedQty ?? 0 } } })} /> },
                { header: 'Of which damaged', render: (i: any) => <Input type="number" min={0} value={cn.qty[i.id]?.damagedQty ?? 0} onChange={e => setCn({ ...cn, qty: { ...cn.qty, [i.id]: { quantity: cn.qty[i.id]?.quantity ?? 0, damagedQty: Number(e.target.value) } } })} /> },
              ]}
            />
          </>
        )}
        {inv && !isGoods && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Taxable amount (₹)"><Input type="number" min={0} value={cn.value} onChange={e => setCn({ ...cn, value: e.target.value })} /></Field>
            <Field label="GST rate %"><Input type="number" min={0} max={28} value={cn.taxRate} onChange={e => setCn({ ...cn, taxRate: e.target.value })} /></Field>
          </div>
        )}
        <Field label="Remarks"><TextArea value={cn.remarks} onChange={e => setCn({ ...cn, remarks: e.target.value })} /></Field>
        <Button onClick={submitCn} disabled={!inv}>Issue credit note</Button>
      </Modal>

      <Modal open={dnOpen} title="New debit note (return to vendor)" onClose={() => setDnOpen(false)} wide>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Purchase order">
            <Select value={dn.purchaseOrderId} onChange={e => setDn({ ...dn, purchaseOrderId: e.target.value, qty: {} })} placeholder="Select" options={(pos.data ?? []).filter(p => p.items.some((i: any) => i.acceptedQty > 0)).map(p => ({ value: p.id, label: `${p.poCode} — ${p.vendorName}` }))} />
          </Field>
          <Field label="Reason"><Select value={dn.reason} onChange={e => setDn({ ...dn, reason: e.target.value })} options={opts(DN_REASONS)} /></Field>
        </div>
        {po && (
          <DataTable
            rows={po.items}
            columns={[
              { header: 'Item', render: (i: any) => i.productName },
              { header: 'Accepted', align: 'right', render: (i: any) => i.acceptedQty },
              { header: 'Returned', align: 'right', render: (i: any) => i.returnedQty ?? 0 },
              { header: 'Return qty', render: (i: any) => <Input type="number" min={0} value={dn.qty[i.id] ?? 0} onChange={e => setDn({ ...dn, qty: { ...dn.qty, [i.id]: Number(e.target.value) } })} /> },
            ]}
          />
        )}
        <Field label="Remarks"><TextArea value={dn.remarks} onChange={e => setDn({ ...dn, remarks: e.target.value })} /></Field>
        <Button onClick={submitDn} disabled={!po}>Raise debit note</Button>
      </Modal>
    </div>
  );
};

export const ExportButton: React.FC<{ entity: string; label: string }> = ({ entity, label }) => {
  const { showToast } = useApp();
  return (
    <Button variant="secondary" icon={FileDown} onClick={() => downloadFile(`/export/${entity}.xlsx`, `${entity}.xlsx`).catch(e => showToast('error', 'Export failed', e.message))}>
      {label}
    </Button>
  );
};
