import React, { useEffect, useState } from 'react';
import { BarChart3, TrendingUp, DollarSign, Clock, Users, Package, Award } from 'lucide-react';
import { api } from '../../services/api';
import { ExportButton } from '../Returns/ReturnsPage';
import { useApp } from '../../context/AppContext';

export const ReportsPage: React.FC = () => {
  const { globalRefreshTrigger } = useApp();
  const [kpis, setKpis] = useState<any>(null);
  const [perf, setPerf] = useState<Awaited<ReturnType<typeof api.getPerformance>> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getDashboardKPIs().then(setKpis), api.getPerformance().then(setPerf)])
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [globalRefreshTrigger]);

  const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toFixed(1)}%`);

  if (loading || !kpis) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-emerald-600" />
          Analytics & Performance Reports
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Real-time metrics on conversion ratios, fulfilment lead times, and financial health.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Sales Pipeline Conversion</span>
            <TrendingUp className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-3xl font-bold text-slate-50 font-mono">{pct(perf?.leadConversionRate)}</div>
          <p className="text-xs text-slate-400">Leads converted to enquiries. Quote win rate: {pct(perf?.quoteWinRate)}.</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Average Order Fulfilment Cycle</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-3xl font-bold text-slate-50 font-mono">{perf?.avgFulfilmentDays == null ? '—' : `${perf.avgFulfilmentDays.toFixed(1)} Days`}</div>
          <p className="text-xs text-slate-400">Average time from sales order to first dispatch ({perf?.sample?.ordersShipped ?? 0} orders).</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Vendor On-Time Delivery</span>
            <Award className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-slate-50 font-mono">{pct(perf?.vendorOnTimeRate)}</div>
          <p className="text-xs text-slate-400">Purchase orders received on or before the promised date ({perf?.sample?.posReceived ?? 0} POs).</p>
        </div>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
        <div className="text-xs font-semibold text-slate-400 uppercase">Excel exports</div>
        <div className="flex flex-wrap gap-2">
          <ExportButton entity="sales-orders" label="Sales orders" />
          <ExportButton entity="invoices" label="Invoices" />
          <ExportButton entity="payments" label="Receipts" />
          <ExportButton entity="receivables-ageing" label="Receivables ageing" />
          <ExportButton entity="purchase-orders" label="Purchase orders" />
          <ExportButton entity="stock" label="Stock by warehouse" />
          <ExportButton entity="stock-movements" label="Stock ledger" />
          <ExportButton entity="customers" label="Customers" />
          <ExportButton entity="vendors" label="Vendors" />
          <ExportButton entity="products" label="Products" />
        </div>
      </div>
    </div>
  );
};
