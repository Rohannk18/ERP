import React, { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { http } from '../../services/api';
import { Badge, Card, DataTable, ErrorNote, Field, PageHeader, Select, Stat, inr, useLoad } from '../../components/ui/kit';

const Bars: React.FC<{ actual: { month: string; revenue: number }[]; forecast: { month: string; revenue: number }[] }> = ({ actual, forecast }) => {
  const all = [...actual.map(a => ({ ...a, f: false })), ...forecast.map(f => ({ ...f, f: true }))];
  const max = Math.max(1, ...all.map(a => a.revenue));
  return (
    <div className="flex items-end gap-2 h-48 pt-4">
      {all.map(a => (
        <div key={a.month} className="flex-1 flex flex-col items-center gap-1 min-w-0" title={`${a.month}: ${inr(a.revenue)}${a.f ? ' (forecast)' : ''}`}>
          <div className={`w-full rounded-t ${a.f ? 'bg-emerald-500/30 border border-dashed border-emerald-400' : 'bg-emerald-500/80'}`} style={{ height: `${Math.max(2, (a.revenue / max) * 160)}px` }} />
          <span className="text-[9px] text-slate-500">{a.month.slice(2)}</span>
        </div>
      ))}
    </div>
  );
};

export const ForecastPage: React.FC = () => {
  const [history, setHistory] = useState('6');
  const [lead, setLead] = useState('1');
  const demand = useLoad(() => http.get<any>(`/reports/demand-forecast?history=${history}&leadTimeMonths=${lead}`), [history, lead]);
  const revenue = useLoad(() => http.get<any>('/reports/revenue-forecast'));
  const rows = demand.data?.rows ?? [];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Demand & Revenue Forecast" subtitle="Next month's demand per product from order history, reorder suggestions, and a revenue trend." icon={TrendingUp} />
      <ErrorNote error={demand.error || revenue.error} />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat label="Stock-out risk" value={rows.filter((r: any) => r.risk === 'STOCKOUT').length} hint="products" />
        <Stat label="To reorder" value={rows.filter((r: any) => r.risk === 'REORDER').length} hint="products" />
        <Stat label="Suggested purchase value" value={inr(rows.reduce((s: number, r: any) => s + r.estimatedCost, 0))} />
        <Stat label="Next month revenue (trend)" value={inr(revenue.data?.forecast?.[0]?.revenue ?? 0)} hint={revenue.data ? `Weighted pipeline ${inr(revenue.data.weightedPipeline)}` : undefined} />
      </div>
      {revenue.data && (
        <Card title="Monthly revenue: actual and next 3 months">
          <Bars actual={revenue.data.actual} forecast={revenue.data.forecast} />
          <p className="text-xs text-slate-500 mt-2">{revenue.data.method}</p>
        </Card>
      )}
      <Card
        title="Product demand"
        actions={
          <div className="flex gap-3">
            <Field label="History"><Select value={history} options={['3', '6', '12'].map(v => ({ value: v, label: `${v} months` }))} onChange={e => setHistory(e.target.value)} /></Field>
            <Field label="Supplier lead time"><Select value={lead} options={[['0.5', '2 weeks'], ['1', '1 month'], ['2', '2 months'], ['3', '3 months']].map(([v, l]) => ({ value: v, label: l }))} onChange={e => setLead(e.target.value)} /></Field>
          </div>
        }
      >
        <DataTable<any>
          rows={rows.map((r: any) => ({ ...r, id: r.productId }))}
          columns={[
            { header: 'Product', render: r => <div><div className="text-slate-200">{r.name}</div><div className="text-[10px] text-slate-500 font-mono">{r.sku}</div></div> },
            { header: 'Last months', render: r => <span className="font-mono text-xs text-slate-400">{r.history.map((h: any) => h.qty).join(' · ')}</span> },
            { header: 'Forecast next month', align: 'right', render: r => <b>{r.forecastNextMonth}</b> },
            { header: 'Available', align: 'right', render: r => r.available },
            { header: 'On order', align: 'right', render: r => r.onOrder },
            { header: 'Months of cover', align: 'right', render: r => (r.monthsOfCover === null ? '—' : r.monthsOfCover) },
            { header: 'Suggested order', align: 'right', render: r => (r.suggestedOrderQty ? `${r.suggestedOrderQty} (${inr(r.estimatedCost)})` : '—') },
            { header: '', render: r => <Badge value={r.risk} tone={r.risk === 'STOCKOUT' ? 'red' : r.risk === 'REORDER' ? 'amber' : 'green'} /> },
          ]}
        />
        {demand.data && <p className="text-xs text-slate-500 mt-2">{demand.data.method}</p>}
      </Card>
    </div>
  );
};
