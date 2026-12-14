import React, { useState } from 'react';
import { Landmark } from 'lucide-react';
import { http } from '../../services/api';
import { Badge, Card, DataTable, ErrorNote, Field, Input, PageHeader, Stat, Tabs, inr, useLoad } from '../../components/ui/kit';

const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
const todayStr = () => new Date().toISOString().slice(0, 10);

const TaxRow: React.FC<{ label: string; t: any }> = ({ label, t }) => (
  <tr className="border-b border-slate-800/60">
    <td className="py-2 text-slate-200">{label}</td>
    {['taxable', 'igst', 'cgst', 'sgst'].map(k => <td key={k} className="py-2 text-right text-slate-200">{t[k] === undefined ? '' : inr(t[k])}</td>)}
  </tr>
);

export const GstPage: React.FC = () => {
  const [tab, setTab] = useState('3b');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const q = `?from=${from}&to=${to}`;
  const g1 = useLoad(() => http.get<any>(`/gst/gstr1${q}`), [q]);
  const g3 = useLoad(() => http.get<any>(`/gst/gstr3b${q}`), [q]);
  const d3 = g3.data;

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="GST Returns" subtitle="GSTR-1 (outward supplies) and GSTR-3B (tax payable after input credit), built from your invoices, credit notes, vendor bills and debit notes." icon={Landmark} />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From"><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      <ErrorNote error={g1.error || g3.error} />
      <Tabs tabs={[{ key: '3b', label: 'GSTR-3B summary' }, { key: 'b2b', label: 'GSTR-1 B2B' }, { key: 'b2c', label: 'GSTR-1 B2C' }, { key: 'cdnr', label: 'Credit / debit notes' }, { key: 'hsn', label: 'HSN summary' }]} active={tab} onChange={setTab} />

      {tab === '3b' && d3 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Stat label="Output tax" value={inr(d3['3.1a_outwardTaxable'].igst + d3['3.1a_outwardTaxable'].cgst + d3['3.1a_outwardTaxable'].sgst)} />
            <Stat label="Input tax credit" value={inr(d3['4_eligibleITC'].igst + d3['4_eligibleITC'].cgst + d3['4_eligibleITC'].sgst)} />
            <Stat label="Net GST payable" value={inr(d3.netTaxPayable.total)} hint={d3.netTaxPayable.total < 0 ? 'Credit carried forward' : undefined} />
            <Stat label="Manual GST adjustments" value={d3.manualAdjustments.length} />
          </div>
          <Card title="GSTR-3B">
            <table className="w-full text-sm">
              <thead><tr className="text-slate-400 text-xs uppercase"><th className="text-left py-2">Section</th><th className="text-right">Taxable value</th><th className="text-right">IGST</th><th className="text-right">CGST</th><th className="text-right">SGST</th></tr></thead>
              <tbody>
                <TaxRow label="3.1(a) Outward taxable supplies (net of credit notes)" t={d3['3.1a_outwardTaxable']} />
                <TaxRow label="4(A)(5) Eligible ITC, all other (net of debit notes)" t={d3['4_eligibleITC']} />
                <TaxRow label="Net tax payable" t={{ ...d3.netTaxPayable, taxable: undefined }} />
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-3">{d3.note}</p>
          </Card>
        </>
      )}

      {tab === 'b2b' && (
        <Card>
          <DataTable<any> rows={(g1.data?.b2b ?? []).map((r: any) => ({ ...r, id: r.invoiceNumber }))} columns={[
            { header: 'GSTIN', render: r => <span className="font-mono">{r.gstin}</span> },
            { header: 'Customer', render: r => r.customer },
            { header: 'Invoice', render: r => `${r.invoiceNumber} · ${r.invoiceDate}` },
            { header: 'POS', render: r => r.placeOfSupply },
            { header: 'Taxable', align: 'right', render: r => inr(r.taxable) },
            { header: 'IGST', align: 'right', render: r => inr(r.igst) },
            { header: 'CGST', align: 'right', render: r => inr(r.cgst) },
            { header: 'SGST', align: 'right', render: r => inr(r.sgst) },
            { header: 'Invoice value', align: 'right', render: r => inr(r.invoiceValue) },
          ]} empty="No invoices to registered customers in this period." />
        </Card>
      )}

      {tab === 'b2c' && g1.data && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Stat label="B2C invoices" value={g1.data.b2c.invoices} />
          <Stat label="Taxable" value={inr(g1.data.b2c.taxable)} />
          <Stat label="IGST" value={inr(g1.data.b2c.igst)} />
          <Stat label="CGST" value={inr(g1.data.b2c.cgst)} />
          <Stat label="SGST" value={inr(g1.data.b2c.sgst)} />
        </div>
      )}

      {tab === 'cdnr' && (
        <Card>
          <DataTable<any> rows={(g1.data?.cdnr ?? []).map((r: any) => ({ ...r, id: r.noteNumber }))} columns={[
            { header: 'Note', render: r => `${r.noteNumber} · ${r.noteDate}` },
            { header: 'Customer', render: r => <>{r.customer} {!r.registered && <Badge value="Unregistered" tone="slate" />}</> },
            { header: 'Against', render: r => r.againstInvoice },
            { header: 'Reason', render: r => r.reason.replace(/_/g, ' ') },
            { header: 'Taxable', align: 'right', render: r => inr(r.taxable) },
            { header: 'Tax', align: 'right', render: r => inr(r.igst + r.cgst + r.sgst) },
            { header: 'Value', align: 'right', render: r => inr(r.noteValue) },
          ]} empty="No credit notes in this period." />
        </Card>
      )}

      {tab === 'hsn' && (
        <Card>
          <DataTable<any> rows={(g1.data?.hsnSummary ?? []).map((r: any) => ({ ...r, id: `${r.hsn}-${r.rate}` }))} columns={[
            { header: 'HSN / SAC', render: r => <span className="font-mono">{r.hsn}</span> },
            { header: 'Rate', render: r => `${r.rate}%` },
            { header: 'Quantity', align: 'right', render: r => r.quantity },
            { header: 'Taxable', align: 'right', render: r => inr(r.taxable) },
            { header: 'Tax', align: 'right', render: r => inr(r.tax) },
          ]} empty="No sales in this period. Add HSN codes on products so this summary is complete." />
        </Card>
      )}
    </div>
  );
};
