import React, { useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, TextArea, inr, useLoad } from '../../components/ui/kit';
import { ExportButton } from '../Returns/ReturnsPage';

const statusTone = (s: string) => (s === 'PAID' ? 'green' : s === 'ON_HOLD' ? 'red' : s === 'PARTIALLY_PAID' ? 'amber' : s === 'REJECTED' ? 'slate' : 'blue');
const matchTone = (s: string) => (s === 'MATCHED' ? 'green' : s === 'VARIANCE' ? 'red' : 'slate');

export const PayablesPage: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState('bills');
  const bills = useLoad(() => http.get<any[]>('/payables/bills'));
  const payments = useLoad(() => http.get<any[]>('/payables/payments'));
  const ageing = useLoad(() => http.get<any[]>('/reports/payables-ageing'));
  const vendors = useLoad(() => http.get<any[]>('/vendors'));
  const pos = useLoad(() => http.get<any[]>('/procurement/orders'));
  const ccs = useLoad(() => http.get<any[]>('/accounting/cost-centres').catch(() => []));

  const blank = { vendorId: '', purchaseOrderId: '', vendorInvoiceNumber: '', vendorInvoiceDate: new Date().toISOString().slice(0, 10), costCentreId: '', lines: {} as Record<string, { quantity: number; unitRate: number }>, freeDesc: '', freeAmount: 0, freeTax: 18 };
  const [form, setForm] = useState<any>(blank);
  const [billOpen, setBillOpen] = useState(false);
  const [pay, setPay] = useState<any>(null);
  const [hold, setHold] = useState<any>(null);
  const [vendorLedger, setVendorLedger] = useState<any>(null);

  const vendorPos = (pos.data ?? []).filter(p => p.vendorId === form.vendorId && ['APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED'].includes(p.status));
  const po = vendorPos.find(p => p.id === form.purchaseOrderId);

  const totals = useMemo(() => {
    const rows = bills.data ?? [];
    return {
      outstanding: rows.filter(b => b.status !== 'REJECTED').reduce((s, b) => s + b.balanceAmount, 0),
      onHold: rows.filter(b => b.status === 'ON_HOLD').length,
      overdue: rows.filter(b => b.balanceAmount > 0.01 && b.dueDate < new Date().toISOString().slice(0, 10) && b.status !== 'REJECTED').reduce((s, b) => s + b.balanceAmount, 0),
    };
  }, [bills.data]);

  const reloadAll = () => { bills.reload(); payments.reload(); ageing.reload(); pos.reload(); };

  const submitBill = async () => {
    try {
      const items = po
        ? Object.entries(form.lines).filter(([, v]: any) => v.quantity > 0).map(([purchaseOrderItemId, v]: any) => ({ purchaseOrderItemId, quantity: Number(v.quantity), unitRate: Number(v.unitRate) }))
        : [{ description: form.freeDesc || 'Expense', quantity: 1, unitRate: Number(form.freeAmount), taxRate: Number(form.freeTax) }];
      const r = await http.post<any>('/payables/bills', { vendorId: form.vendorId, purchaseOrderId: form.purchaseOrderId || undefined, vendorInvoiceNumber: form.vendorInvoiceNumber, vendorInvoiceDate: form.vendorInvoiceDate, costCentreId: form.costCentreId || undefined, items });
      showToast(r.status === 'ON_HOLD' ? 'warning' : 'success', `Bill ${r.billCode} recorded`, r.status === 'ON_HOLD' ? `On hold: ${r.matchNotes}` : `${inr(r.grandTotal)}, ${r.matchStatus.replace('_', ' ').toLowerCase()}`);
      setBillOpen(false);
      setForm(blank);
      reloadAll();
    } catch (e: any) {
      showToast('error', 'Could not record bill', e.message);
    }
  };

  const submitPay = async () => {
    try {
      const r = await http.post<any>(`/payables/bills/${pay.bill.id}/payment`, { amount: Number(pay.amount), paymentMode: pay.mode, transactionReference: pay.ref });
      showToast('success', `Payment ${r.paymentCode ?? ''} recorded`, inr(r.amount));
      setPay(null);
      reloadAll();
    } catch (e: any) {
      showToast('error', 'Payment failed', e.message);
    }
  };

  const release = async (approve: boolean) => {
    try {
      await http.post(`/payables/bills/${hold.id}/release`, { approve, note: hold.note });
      showToast('success', approve ? 'Bill released for payment' : 'Bill rejected and reversed', hold.billCode);
      setHold(null);
      reloadAll();
    } catch (e: any) {
      showToast('error', 'Action failed', e.message);
    }
  };

  const openLedger = async (vendorId: string) => {
    try { setVendorLedger(await http.get<any>(`/vendors/${vendorId}/ledger`)); } catch (e: any) { showToast('error', 'Ledger failed', e.message); }
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Payables"
        subtitle="Vendor bills checked against purchase order and goods receipt (3-way match), vendor payments and ageing."
        icon={Receipt}
        actions={<><Button onClick={() => setBillOpen(true)}>Record vendor bill</Button><ExportButton entity="vendor-bills" label="Excel" /></>}
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Stat label="Outstanding to vendors" value={inr(totals.outstanding)} />
        <Stat label="Overdue" value={inr(totals.overdue)} />
        <Stat label="Bills on hold (mismatch)" value={totals.onHold} />
      </div>
      <ErrorNote error={bills.error || payments.error} />
      <Tabs tabs={[{ key: 'bills', label: 'Vendor bills' }, { key: 'payments', label: 'Payments made' }, { key: 'ageing', label: 'Payables ageing' }]} active={tab} onChange={setTab} />
      {tab === 'bills' && (
        <Card>
          <DataTable<any>
            rows={bills.data ?? []}
            columns={[
              { header: 'Bill', render: r => <span className="font-mono">{r.billCode}</span> },
              { header: 'Vendor', render: r => <button className="text-emerald-600 hover:underline" onClick={() => openLedger(r.vendorId)}>{r.vendorName}</button> },
              { header: 'Vendor inv.', render: r => `${r.vendorInvoiceNumber} · ${r.vendorInvoiceDate}` },
              { header: 'PO', render: r => r.poCode ?? '—' },
              { header: 'Match', render: r => <span title={r.matchNotes}><Badge value={r.matchStatus} tone={matchTone(r.matchStatus)} /></span> },
              { header: 'Due', render: r => r.dueDate },
              { header: 'Total', align: 'right', render: r => inr(r.grandTotal) },
              { header: 'Balance', align: 'right', render: r => inr(r.balanceAmount) },
              { header: 'Status', render: r => <Badge value={r.status} tone={statusTone(r.status)} /> },
              {
                header: '',
                render: r =>
                  r.status === 'ON_HOLD' ? <Button variant="secondary" onClick={() => setHold({ ...r, note: '' })}>Review</Button>
                  : r.balanceAmount > 0.01 && r.status !== 'REJECTED' ? <Button variant="ghost" onClick={() => setPay({ bill: r, amount: r.balanceAmount, mode: 'NEFT', ref: '' })}>Pay</Button>
                  : null,
              },
            ]}
            empty="No vendor bills yet. Record one when a supplier's invoice arrives."
          />
        </Card>
      )}
      {tab === 'payments' && (
        <Card>
          <DataTable<any> rows={payments.data ?? []} columns={[
            { header: 'Payment', render: r => <span className="font-mono">{r.paymentCode}</span> },
            { header: 'Date', render: r => r.paymentDate },
            { header: 'Vendor', render: r => r.vendorName },
            { header: 'Bill', render: r => r.billCode },
            { header: 'Mode', render: r => r.paymentMode },
            { header: 'Reference', render: r => r.transactionReference },
            { header: 'Amount', align: 'right', render: r => inr(r.amount) },
          ]} />
        </Card>
      )}
      {tab === 'ageing' && (
        <Card>
          <DataTable<any> rows={(ageing.data ?? []).map(a => ({ ...a, id: a.party }))} columns={[
            { header: 'Vendor', render: r => r.party },
            ...['Not due', '1-30', '31-60', '61-90', '90+'].map(k => ({ header: k === 'Not due' ? k : `${k} days`, align: 'right' as const, render: (r: any) => inr(r[k]) })),
            { header: 'Total', align: 'right', render: r => <b>{inr(r.total)}</b> },
          ]} empty="Nothing owed to vendors." />
        </Card>
      )}

      <Modal open={billOpen} title="Record vendor bill" onClose={() => setBillOpen(false)} wide>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Vendor"><Select value={form.vendorId} placeholder="Choose vendor" options={(vendors.data ?? []).map(v => ({ value: v.id, label: v.companyName ?? v.name }))} onChange={e => setForm({ ...blank, vendorId: e.target.value })} /></Field>
          <Field label="Against purchase order" hint="Leave empty for expenses without a PO"><Select value={form.purchaseOrderId} placeholder="No PO (expense bill)" options={vendorPos.map(p => ({ value: p.id, label: `${p.poCode} · ${inr(p.grandTotal)} · ${p.status}` }))} onChange={e => {
            const p = vendorPos.find(x => x.id === e.target.value);
            const lines: any = {};
            p?.items.forEach((i: any) => { const q = i.acceptedQty - (i.returnedQty ?? 0) - (i.billedQty ?? 0); if (q > 0) lines[i.id] = { quantity: q, unitRate: i.unitRate }; });
            setForm({ ...form, purchaseOrderId: e.target.value, lines });
          }} /></Field>
          <Field label="Vendor invoice number"><Input value={form.vendorInvoiceNumber} onChange={e => setForm({ ...form, vendorInvoiceNumber: e.target.value })} /></Field>
          <Field label="Vendor invoice date"><Input type="date" value={form.vendorInvoiceDate} onChange={e => setForm({ ...form, vendorInvoiceDate: e.target.value })} /></Field>
          <Field label="Cost centre"><Select value={form.costCentreId} placeholder="None" options={(ccs.data ?? []).map((c: any) => ({ value: c.id, label: `${c.code} · ${c.name}` }))} onChange={e => setForm({ ...form, costCentreId: e.target.value })} /></Field>
        </div>
        {po ? (
          <div className="mt-4 space-y-2">
            <p className="text-xs text-slate-400">Quantities are pre-filled with what was received and not yet billed. Change them to match the vendor's invoice; any difference puts the bill on hold.</p>
            {po.items.map((i: any) => (
              <div key={i.id} className="grid grid-cols-12 gap-2 items-center text-sm">
                <span className="col-span-6 text-slate-200">{i.productName} <span className="text-slate-500">(ordered {i.orderedQty}, received {i.acceptedQty}, billed {i.billedQty ?? 0} @ {inr(i.unitRate)})</span></span>
                <Input className="col-span-3" type="number" placeholder="Qty" value={form.lines[i.id]?.quantity ?? 0} onChange={e => setForm({ ...form, lines: { ...form.lines, [i.id]: { unitRate: i.unitRate, ...form.lines[i.id], quantity: Number(e.target.value) } } })} />
                <Input className="col-span-3" type="number" placeholder="Rate" value={form.lines[i.id]?.unitRate ?? i.unitRate} onChange={e => setForm({ ...form, lines: { ...form.lines, [i.id]: { quantity: 0, ...form.lines[i.id], unitRate: Number(e.target.value) } } })} />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-4 mt-4">
            <Field label="Description"><Input value={form.freeDesc} onChange={e => setForm({ ...form, freeDesc: e.target.value })} placeholder="e.g. Freight, Rent" /></Field>
            <Field label="Taxable amount"><Input type="number" value={form.freeAmount} onChange={e => setForm({ ...form, freeAmount: e.target.value })} /></Field>
            <Field label="GST %"><Select value={String(form.freeTax)} options={['0', '5', '12', '18', '28'].map(v => ({ value: v, label: `${v}%` }))} onChange={e => setForm({ ...form, freeTax: e.target.value })} /></Field>
          </div>
        )}
        <div className="flex justify-end gap-2 mt-6"><Button variant="secondary" onClick={() => setBillOpen(false)}>Cancel</Button><Button onClick={submitBill} disabled={!form.vendorId || !form.vendorInvoiceNumber}>Save bill</Button></div>
      </Modal>

      <Modal open={!!pay} title={`Pay ${pay?.bill.billCode ?? ''}`} onClose={() => setPay(null)}>
        {pay && <div className="space-y-4">
          <Field label="Amount" hint={`Balance ${inr(pay.bill.balanceAmount)}`}><Input type="number" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label="Mode"><Select value={pay.mode} options={['NEFT', 'RTGS', 'UPI', 'CHEQUE', 'CASH'].map(v => ({ value: v, label: v }))} onChange={e => setPay({ ...pay, mode: e.target.value })} /></Field>
          <Field label="UTR / cheque number"><Input value={pay.ref} onChange={e => setPay({ ...pay, ref: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPay(null)}>Cancel</Button><Button onClick={submitPay}>Record payment</Button></div>
        </div>}
      </Modal>

      <Modal open={!!hold} title={`Review ${hold?.billCode ?? ''}`} onClose={() => setHold(null)}>
        {hold && <div className="space-y-4">
          <p className="text-sm text-amber-700">{hold.matchNotes}</p>
          <Field label="Note"><TextArea value={hold.note} onChange={e => setHold({ ...hold, note: e.target.value })} placeholder="e.g. Price increase agreed with vendor" /></Field>
          <div className="flex justify-end gap-2"><Button variant="danger" onClick={() => release(false)}>Reject bill</Button><Button onClick={() => release(true)}>Accept and release</Button></div>
        </div>}
      </Modal>

      <Modal open={!!vendorLedger} title="Vendor ledger" onClose={() => setVendorLedger(null)} wide>
        {vendorLedger && <><p className="text-sm text-slate-300 mb-3">{vendorLedger.vendor.companyName ?? vendorLedger.vendor.name}: billed {inr(vendorLedger.totalBilled)}, paid {inr(vendorLedger.totalPaid)}, owed {inr(vendorLedger.currentBalance)}</p><DataTable<any> rows={vendorLedger.entries} columns={[
          { header: 'Date', render: r => r.date },
          { header: 'Type', render: r => r.type },
          { header: 'Document', render: r => r.documentCode },
          { header: 'Details', render: r => r.description },
          { header: 'Debit', align: 'right', render: r => (r.debit ? inr(r.debit) : '') },
          { header: 'Credit', align: 'right', render: r => (r.credit ? inr(r.credit) : '') },
          { header: 'Balance', align: 'right', render: r => inr(r.balance) },
        ]} /></>}
      </Modal>
    </div>
  );
};
