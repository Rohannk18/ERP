import React, { useState } from 'react';
import { Wrench, Plus } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, TextArea, inr, useLoad } from '../../components/ui/kit';

const prTone = (p: string) => (p === 'CRITICAL' ? 'red' : p === 'HIGH' ? 'amber' : p === 'MEDIUM' ? 'blue' : 'slate');
const stTone = (s: string) => (s === 'CLOSED' ? 'green' : s === 'RESOLVED' ? 'green' : s === 'IN_PROGRESS' ? 'blue' : s === 'ON_HOLD' ? 'amber' : s === 'CANCELLED' ? 'slate' : 'red');
const NEXT: Record<string, string[]> = { OPEN: ['IN_PROGRESS', 'CANCELLED'], ASSIGNED: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'], IN_PROGRESS: ['ON_HOLD', 'RESOLVED'], ON_HOLD: ['IN_PROGRESS', 'RESOLVED', 'CANCELLED'], RESOLVED: ['IN_PROGRESS'] };
const nice = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());

export const ServicePage: React.FC = () => {
  const { showToast, can } = useApp();
  const [tab, setTab] = useState('open');
  const tickets = useLoad(() => http.get<any[]>('/service/tickets'));
  const amcs = useLoad(() => http.get<any[]>('/service/amc'));
  const meta = useLoad(() => http.get<any>('/service/meta'));
  const customers = useLoad(() => http.get<any[]>('/customers'));
  const products = useLoad(() => http.get<any[]>('/products'));
  const canWrite = can('service:write');

  const [newT, setNewT] = useState<any>(null);
  const [cur, setCur] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [newA, setNewA] = useState<any>(null);

  const run = async (fn: () => Promise<any>, ok: string, msg?: (r: any) => string) => {
    try {
      const r = await fn();
      showToast('success', ok, msg ? msg(r) : '');
      tickets.reload();
      amcs.reload();
      return r ?? true;
    } catch (e: any) {
      showToast('error', 'Action failed', e.message);
    }
  };
  const openTicket = async (t: any) => {
    setCur({ ...t, note: '', newStatus: '' });
    setHistory(await http.get<any[]>(`/service/tickets/${t.id}/history`).catch(() => []));
  };

  const all = tickets.data ?? [];
  const openRows = all.filter(t => !['CLOSED', 'CANCELLED'].includes(t.status));
  const custOpts = (customers.data ?? []).map(c => ({ value: c.id, label: c.companyName }));
  const engOpts = (meta.data?.engineers ?? []).map((u: any) => ({ value: u.id, label: u.name }));
  const ticketCols = [
    { header: 'Ticket', render: (r: any) => <span className="font-mono">{r.ticketCode}</span> },
    { header: 'Customer', render: (r: any) => <>{r.customerName}{r.amcCode && <span className="ml-1 text-[10px] text-emerald-400">AMC</span>}</> },
    { header: 'Issue', render: (r: any) => <div><div className="text-slate-200">{nice(r.issueType)}</div><div className="text-[11px] text-slate-500 truncate max-w-[260px]">{r.description}</div></div> },
    { header: 'Priority', render: (r: any) => <Badge value={r.priority} tone={prTone(r.priority)} /> },
    { header: 'Engineer', render: (r: any) => r.assignedToName ?? <span className="text-slate-500">Unassigned</span> },
    { header: 'SLA', render: (r: any) => (r.slaBreached ? <Badge value="BREACHED" tone="red" /> : <span className="text-xs text-slate-400">{new Date(r.slaDueAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span>) },
    { header: 'Status', render: (r: any) => <Badge value={r.status} tone={stTone(r.status)} /> },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Service Desk"
        subtitle="Complaints and service visits with SLA tracking, engineer assignment, chargeable service billing and AMC contracts."
        icon={Wrench}
        actions={canWrite && <><Button icon={Plus} onClick={() => setNewT({ customerId: '', productId: '', serialNumber: '', issueType: 'BREAKDOWN', description: '', priority: 'MEDIUM', channel: 'PHONE', assignedToUserId: '' })}>New ticket</Button><Button variant="secondary" onClick={() => setNewA({ customerId: '', coverage: '', assets: '', startDate: new Date().toISOString().slice(0, 10), endDate: '', contractValue: 0, billingFrequency: 'YEARLY', visitsPerYear: 4 })}>New AMC</Button></>}
      />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat label="Open tickets" value={openRows.length} />
        <Stat label="SLA breached" value={openRows.filter(t => t.slaBreached).length} />
        <Stat label="Unassigned" value={openRows.filter(t => !t.assignedToUserId).length} />
        <Stat label="Active AMCs" value={(amcs.data ?? []).filter(a => a.status === 'ACTIVE').length} />
      </div>
      <ErrorNote error={tickets.error || amcs.error} />
      <Tabs tabs={[{ key: 'open', label: `Open (${openRows.length})` }, { key: 'all', label: 'All tickets' }, { key: 'amc', label: 'AMC contracts' }]} active={tab} onChange={setTab} />
      {tab !== 'amc' && (
        <Card>
          <DataTable<any> rows={tab === 'open' ? openRows : all} onRowClick={openTicket} columns={ticketCols} empty="No tickets." />
        </Card>
      )}
      {tab === 'amc' && (
        <Card>
          <DataTable<any>
            rows={amcs.data ?? []}
            columns={[
              { header: 'AMC', render: r => <span className="font-mono">{r.amcCode}</span> },
              { header: 'Customer', render: r => r.customerName },
              { header: 'Coverage', render: r => r.coverage },
              { header: 'Period', render: r => `${r.startDate} to ${r.endDate}` },
              { header: 'Value', align: 'right', render: r => inr(r.contractValue) },
              { header: 'Billed', align: 'right', render: r => inr(r.billedAmount) },
              { header: 'Next bill', render: r => (r.nextBillingDate ? `${r.nextBillingDate} · ${inr(r.instalment)}` : '—') },
              { header: 'Tickets', align: 'right', render: r => r.ticketCount },
              { header: 'Status', render: r => <Badge value={r.status} tone={r.status === 'ACTIVE' ? 'green' : 'slate'} /> },
              { header: '', render: r => r.status === 'ACTIVE' && r.nextBillingDate && (can('finance:write') || canWrite) ? <Button variant="ghost" onClick={() => run(() => http.post(`/service/amc/${r.id}/bill`), 'AMC invoice raised', x => `${x.invoice.invoiceCode} · ${inr(x.invoice.grandTotal)}`)}>Bill next</Button> : null },
            ]}
            empty="No AMC contracts."
          />
        </Card>
      )}

      <Modal open={!!newT} title="New service ticket" onClose={() => setNewT(null)} wide>
        {newT && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Customer"><Select value={newT.customerId} placeholder="Choose customer" options={custOpts} onChange={e => setNewT({ ...newT, customerId: e.target.value })} /></Field>
              <Field label="Product (optional)"><Select value={newT.productId} placeholder="—" options={(products.data ?? []).map(p => ({ value: p.id, label: p.name }))} onChange={e => setNewT({ ...newT, productId: e.target.value })} /></Field>
              <Field label="Serial number"><Input value={newT.serialNumber} onChange={e => setNewT({ ...newT, serialNumber: e.target.value })} /></Field>
              <Field label="Issue type"><Select value={newT.issueType} options={(meta.data?.issueTypes ?? []).map((v: string) => ({ value: v, label: nice(v) }))} onChange={e => setNewT({ ...newT, issueType: e.target.value })} /></Field>
              <Field label="Priority" hint={meta.data ? `Resolve within ${meta.data.slaHours[newT.priority]} hours` : undefined}><Select value={newT.priority} options={['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map(v => ({ value: v, label: v }))} onChange={e => setNewT({ ...newT, priority: e.target.value })} /></Field>
              <Field label="Received via"><Select value={newT.channel} options={['PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'PORTAL'].map(v => ({ value: v, label: nice(v) }))} onChange={e => setNewT({ ...newT, channel: e.target.value })} /></Field>
              <Field label="Assign engineer"><Select value={newT.assignedToUserId} placeholder="Assign later" options={engOpts} onChange={e => setNewT({ ...newT, assignedToUserId: e.target.value })} /></Field>
            </div>
            <Field label="Problem description"><TextArea rows={3} value={newT.description} onChange={e => setNewT({ ...newT, description: e.target.value })} /></Field>
            <div className="flex justify-end"><Button onClick={() => run(() => http.post('/service/tickets', { ...newT, productId: newT.productId || undefined, assignedToUserId: newT.assignedToUserId || undefined }), 'Ticket logged', r => `${r.ticketCode}${r.amcCode ? ` (covered by ${r.amcCode})` : ''}`).then(r => r && setNewT(null))}>Log ticket</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!cur} title={cur ? `${cur.ticketCode} · ${cur.customerName}` : ''} onClose={() => setCur(null)} wide>
        {cur && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center text-sm">
              <Badge value={cur.status} tone={stTone(cur.status)} /> <Badge value={cur.priority} tone={prTone(cur.priority)} />
              <span className="text-slate-400">{nice(cur.issueType)}{cur.productName ? ` · ${cur.productName}` : ''}{cur.serialNumber ? ` · S/N ${cur.serialNumber}` : ''}{cur.amcCode ? ` · covered by ${cur.amcCode}` : ''}</span>
            </div>
            <p className="text-sm text-slate-200">{cur.description}</p>
            {canWrite && !['CLOSED', 'CANCELLED'].includes(cur.status) && (
              <div className="grid grid-cols-2 gap-4">
                <Field label="Engineer"><Select value={cur.assignedToUserId ?? ''} placeholder="Unassigned" options={engOpts} onChange={e => run(() => http.put(`/service/tickets/${cur.id}`, { assignedToUserId: e.target.value }), 'Engineer assigned').then(r => r && setCur({ ...cur, ...r }))} /></Field>
                <Field label="Move to"><Select value={cur.newStatus} placeholder="Choose status" options={(NEXT[cur.status] ?? []).map(s => ({ value: s, label: nice(s) }))} onChange={e => setCur({ ...cur, newStatus: e.target.value })} /></Field>
                <Field label="Resolution"><TextArea rows={2} value={cur.resolution} onChange={e => setCur({ ...cur, resolution: e.target.value })} /></Field>
                <Field label="Service charge (before GST)" hint={cur.amcContractId ? 'Covered by AMC, will not be billed' : 'Billed when the ticket is closed'}><Input type="number" value={cur.serviceCharge} onChange={e => setCur({ ...cur, serviceCharge: e.target.value })} /></Field>
                <Field label="Note"><Input value={cur.note} onChange={e => setCur({ ...cur, note: e.target.value })} placeholder="Visible in history" /></Field>
              </div>
            )}
            {canWrite && (
              <div className="flex justify-end gap-2">
                {cur.status === 'RESOLVED' && <Button variant="secondary" onClick={() => run(() => http.post(`/service/tickets/${cur.id}/close`), 'Ticket closed', r => (r.invoice ? `Invoice ${r.invoice.invoiceCode} · ${inr(r.invoice.grandTotal)}` : 'No charge')).then(r => r && setCur(null))}>Close ticket</Button>}
                {!['CLOSED', 'CANCELLED'].includes(cur.status) && <Button onClick={() => run(() => http.put(`/service/tickets/${cur.id}`, { status: cur.newStatus || undefined, resolution: cur.resolution, serviceCharge: Number(cur.serviceCharge || 0), note: cur.note || undefined }), 'Ticket updated').then(r => r && setCur(null))}>Save</Button>}
              </div>
            )}
            <div className="border-t border-slate-800 pt-3 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">History</div>
              {history.map(h => <div key={h.id} className="text-xs text-slate-400"><span className="text-slate-500">{new Date(h.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span> {h.notes}</div>)}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!newA} title="New AMC contract" onClose={() => setNewA(null)} wide>
        {newA && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Customer"><Select value={newA.customerId} placeholder="Choose customer" options={custOpts} onChange={e => setNewA({ ...newA, customerId: e.target.value })} /></Field>
              <Field label="Coverage"><Input value={newA.coverage} onChange={e => setNewA({ ...newA, coverage: e.target.value })} placeholder="e.g. Comprehensive, parts + labour" /></Field>
              <Field label="Start date"><Input type="date" value={newA.startDate} onChange={e => setNewA({ ...newA, startDate: e.target.value })} /></Field>
              <Field label="End date"><Input type="date" value={newA.endDate} onChange={e => setNewA({ ...newA, endDate: e.target.value })} /></Field>
              <Field label="Contract value (before GST)"><Input type="number" value={newA.contractValue} onChange={e => setNewA({ ...newA, contractValue: e.target.value })} /></Field>
              <Field label="Billing"><Select value={newA.billingFrequency} options={['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'ONE_TIME'].map(v => ({ value: v, label: nice(v) }))} onChange={e => setNewA({ ...newA, billingFrequency: e.target.value })} /></Field>
              <Field label="Preventive visits per year"><Input type="number" value={newA.visitsPerYear} onChange={e => setNewA({ ...newA, visitsPerYear: e.target.value })} /></Field>
              <Field label="Covered assets / serial numbers"><Input value={newA.assets} onChange={e => setNewA({ ...newA, assets: e.target.value })} /></Field>
            </div>
            <div className="flex justify-end"><Button onClick={() => run(() => http.post('/service/amc', { ...newA, contractValue: Number(newA.contractValue), visitsPerYear: Number(newA.visitsPerYear) }), 'AMC created', r => r.amcCode).then(r => r && setNewA(null))}>Create AMC</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
};
