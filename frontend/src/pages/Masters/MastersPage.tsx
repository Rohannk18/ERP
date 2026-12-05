import React, { useMemo, useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Tabs, TextArea, inr, useLoad } from '../../components/ui/kit';
import { ExportButton } from '../Returns/ReturnsPage';

const blankCustomer = { companyName: '', name: '', email: '', phone: '', taxNumber: '', creditLimit: 0, creditDays: 30, creditControl: 'HARD', billingAddress: '', shippingAddress: '', tier: 'STANDARD' };
const blankVendor = { companyName: '', name: '', email: '', phone: '', taxNumber: '', paymentTerms: 'NET_30', leadTimeDays: 7, performanceRating: 3, address: '' };
const blankWarehouse = { code: '', name: '', location: '', address: '' };

export const MastersPage: React.FC = () => {
  const { showToast, can } = useApp();
  const [tab, setTab] = useState('customers');
  const customers = useLoad(() => http.get<any[]>('/customers'));
  const vendors = useLoad(() => http.get<any[]>('/vendors'));
  const whs = useLoad(() => http.get<any[]>('/warehouses'));
  const [q, setQ] = useState('');
  const [cust, setCust] = useState<any>(null);
  const [vend, setVend] = useState<any>(null);
  const [wh, setWh] = useState<any>(null);
  const canWrite = can('masters:write');

  const match = (r: any) => !q || JSON.stringify([r.companyName, r.name, r.email, r.phone, r.taxNumber, r.code]).toLowerCase().includes(q.toLowerCase());
  const custRows = useMemo(() => (customers.data ?? []).filter(match), [customers.data, q]);
  const vendRows = useMemo(() => (vendors.data ?? []).filter(match), [vendors.data, q]);

  const save = async (url: string, body: any, id: string | undefined, label: string, done: () => void, reload: () => void) => {
    try {
      const { id: _i, createdAt, updatedAt, ...clean } = body;
      for (const k of ['creditLimit', 'creditDays', 'leadTimeDays', 'performanceRating']) if (k in clean) clean[k] = Number(clean[k]);
      await (id ? http.put(`${url}/${id}`, clean) : http.post(url, clean));
      showToast('success', `${label} ${id ? 'updated' : 'created'}`, body.companyName ?? body.name);
      done();
      reload();
    } catch (e: any) {
      showToast('error', `Could not save ${label.toLowerCase()}`, e.message);
    }
  };

  const add = () => (tab === 'customers' ? setCust({ ...blankCustomer }) : tab === 'vendors' ? setVend({ ...blankVendor }) : setWh({ ...blankWarehouse }));

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Customers, Vendors & Warehouses"
        subtitle="Master records used across quotations, orders, purchasing, invoices and GST returns."
        icon={Building2}
        actions={canWrite && <Button icon={Plus} onClick={add}>{tab === 'customers' ? 'New customer' : tab === 'vendors' ? 'New vendor' : 'New warehouse'}</Button>}
      />
      <ErrorNote error={customers.error || vendors.error} />
      <Tabs tabs={[{ key: 'customers', label: `Customers (${customers.data?.length ?? 0})` }, { key: 'vendors', label: `Vendors (${vendors.data?.length ?? 0})` }, { key: 'warehouses', label: `Warehouses (${whs.data?.length ?? 0})` }]} active={tab} onChange={setTab} />
      {tab !== 'warehouses' && (
        <div className="flex justify-between gap-3">
          <Input placeholder="Search by name, GSTIN, email or phone" value={q} onChange={e => setQ(e.target.value)} className="max-w-sm" />
          <ExportButton entity={tab} label="Export to Excel" />
        </div>
      )}
      {tab === 'customers' && (
        <Card>
          <DataTable<any>
            rows={custRows}
            onRowClick={canWrite ? r => setCust({ ...r }) : undefined}
            columns={[
              { header: 'Company', render: r => <div><div className="font-medium text-slate-100">{r.companyName}</div><div className="text-[12px] text-slate-400">{r.name}</div></div> },
              { header: 'Contact', render: r => <div className="text-[12.5px]"><div>{r.email || '—'}</div><div className="text-slate-400">{r.phone}</div></div> },
              { header: 'GSTIN', render: r => r.taxNumber || <span className="text-slate-500">Unregistered</span> },
              { header: 'Credit limit', align: 'right', render: r => inr(r.creditLimit) },
              { header: 'Terms', render: r => `${r.creditDays} days` },
              { header: 'Credit check', render: r => <Badge value={r.creditControl} tone={r.creditControl === 'HARD' ? 'red' : r.creditControl === 'SOFT' ? 'amber' : 'slate'} /> },
              { header: 'Tier', render: r => <Badge value={r.tier} tone="blue" /> },
            ]}
            empty="No customers yet."
          />
        </Card>
      )}
      {tab === 'vendors' && (
        <Card>
          <DataTable<any>
            rows={vendRows}
            onRowClick={canWrite ? r => setVend({ ...r }) : undefined}
            columns={[
              { header: 'Company', render: r => <div><div className="font-medium text-slate-100">{r.companyName}</div><div className="text-[12px] text-slate-400">{r.name}</div></div> },
              { header: 'Contact', render: r => <div className="text-[12.5px]"><div>{r.email || '—'}</div><div className="text-slate-400">{r.phone}</div></div> },
              { header: 'GSTIN', render: r => r.taxNumber || '—' },
              { header: 'Payment terms', render: r => r.paymentTerms.replace(/_/g, ' ') },
              { header: 'Lead time', align: 'right', render: r => `${r.leadTimeDays} days` },
              { header: 'Rating', align: 'right', render: r => `${Number(r.performanceRating).toFixed(1)} / 5` },
            ]}
            empty="No vendors yet."
          />
        </Card>
      )}
      {tab === 'warehouses' && (
        <Card>
          <DataTable<any>
            rows={whs.data ?? []}
            onRowClick={canWrite ? r => setWh({ ...r }) : undefined}
            columns={[
              { header: 'Code', render: r => <span className="font-medium text-slate-100">{r.code}</span> },
              { header: 'Name', render: r => r.name },
              { header: 'Location', render: r => r.location },
              { header: 'Status', render: r => <Badge value={r.status ?? 'ACTIVE'} /> },
            ]}
          />
        </Card>
      )}

      <Modal open={!!cust} title={cust?.id ? `Edit ${cust.companyName}` : 'New customer'} onClose={() => setCust(null)} wide>
        {cust && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Company name"><Input value={cust.companyName} onChange={e => setCust({ ...cust, companyName: e.target.value })} /></Field>
              <Field label="Contact person"><Input value={cust.name} onChange={e => setCust({ ...cust, name: e.target.value })} /></Field>
              <Field label="Email"><Input type="email" value={cust.email} onChange={e => setCust({ ...cust, email: e.target.value })} /></Field>
              <Field label="Phone"><Input value={cust.phone} onChange={e => setCust({ ...cust, phone: e.target.value })} /></Field>
              <Field label="GSTIN" hint="15 characters. Leave empty for unregistered (B2C) customers."><Input value={cust.taxNumber} onChange={e => setCust({ ...cust, taxNumber: e.target.value.toUpperCase() })} maxLength={15} /></Field>
              <Field label="Tier"><Select value={cust.tier} options={['ENTERPRISE', 'GOLD', 'SILVER', 'STANDARD'].map(v => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase() }))} onChange={e => setCust({ ...cust, tier: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Field label="Credit limit (₹)"><Input type="number" value={cust.creditLimit} onChange={e => setCust({ ...cust, creditLimit: e.target.value })} /></Field>
              <Field label="Credit days"><Input type="number" value={cust.creditDays} onChange={e => setCust({ ...cust, creditDays: e.target.value })} /></Field>
              <Field label="When over the limit"><Select value={cust.creditControl} options={[{ value: 'HARD', label: 'Block the order' }, { value: 'SOFT', label: 'Warn only' }, { value: 'NONE', label: 'No check' }]} onChange={e => setCust({ ...cust, creditControl: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Billing address"><TextArea rows={3} value={cust.billingAddress} onChange={e => setCust({ ...cust, billingAddress: e.target.value })} /></Field>
              <Field label="Shipping address"><TextArea rows={3} value={cust.shippingAddress} onChange={e => setCust({ ...cust, shippingAddress: e.target.value })} /></Field>
            </div>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCust(null)}>Cancel</Button><Button disabled={!cust.companyName || !cust.name} onClick={() => save('/customers', cust, cust.id, 'Customer', () => setCust(null), customers.reload)}>{cust.id ? 'Save changes' : 'Create customer'}</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!vend} title={vend?.id ? `Edit ${vend.companyName}` : 'New vendor'} onClose={() => setVend(null)} wide>
        {vend && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Company name"><Input value={vend.companyName} onChange={e => setVend({ ...vend, companyName: e.target.value })} /></Field>
              <Field label="Contact person"><Input value={vend.name} onChange={e => setVend({ ...vend, name: e.target.value })} /></Field>
              <Field label="Email"><Input type="email" value={vend.email} onChange={e => setVend({ ...vend, email: e.target.value })} /></Field>
              <Field label="Phone"><Input value={vend.phone} onChange={e => setVend({ ...vend, phone: e.target.value })} /></Field>
              <Field label="GSTIN"><Input value={vend.taxNumber} onChange={e => setVend({ ...vend, taxNumber: e.target.value.toUpperCase() })} maxLength={15} /></Field>
              <Field label="Payment terms"><Select value={vend.paymentTerms} options={['ADVANCE', 'NET_15', 'NET_30', 'NET_45', 'NET_60', 'NET_90'].map(v => ({ value: v, label: v.replace('_', ' ') }))} onChange={e => setVend({ ...vend, paymentTerms: e.target.value })} /></Field>
              <Field label="Lead time (days)"><Input type="number" value={vend.leadTimeDays} onChange={e => setVend({ ...vend, leadTimeDays: e.target.value })} /></Field>
              <Field label="Rating (0-5)"><Input type="number" step="0.5" min={0} max={5} value={vend.performanceRating} onChange={e => setVend({ ...vend, performanceRating: e.target.value })} /></Field>
            </div>
            <Field label="Address"><TextArea rows={2} value={vend.address} onChange={e => setVend({ ...vend, address: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setVend(null)}>Cancel</Button><Button disabled={!vend.companyName || !vend.name} onClick={() => save('/vendors', { ...vend, categories: Array.isArray(vend.categories) ? vend.categories : [] }, vend.id, 'Vendor', () => setVend(null), vendors.reload)}>{vend.id ? 'Save changes' : 'Create vendor'}</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!wh} title={wh?.id ? `Edit ${wh.name}` : 'New warehouse'} onClose={() => setWh(null)}>
        {wh && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Code"><Input value={wh.code} onChange={e => setWh({ ...wh, code: e.target.value.toUpperCase() })} /></Field>
              <Field label="Name"><Input value={wh.name} onChange={e => setWh({ ...wh, name: e.target.value })} /></Field>
            </div>
            <Field label="City / location"><Input value={wh.location} onChange={e => setWh({ ...wh, location: e.target.value })} /></Field>
            <Field label="Address"><TextArea rows={2} value={wh.address} onChange={e => setWh({ ...wh, address: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setWh(null)}>Cancel</Button><Button disabled={!wh.code || !wh.name} onClick={() => save('/warehouses', { code: wh.code, name: wh.name, location: wh.location, address: wh.address }, wh.id, 'Warehouse', () => setWh(null), whs.reload)}>{wh.id ? 'Save changes' : 'Create warehouse'}</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
};
