import React, { useEffect, useState } from 'react';
import { BarChart3, TrendingUp, DollarSign, Clock, Users, Package, Award } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const ReportsPage: React.FC = () => {
  const { globalRefreshTrigger } = useApp();
  const [kpis, setKpis] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDashboardKPIs().then(setKpis).finally(() => setLoading(false));
  }, [globalRefreshTrigger]);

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
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-emerald-400" />
          Analytics & Performance Reports
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Real-time metrics on conversion ratios, fulfilment lead times, and financial health.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Sales Pipeline Conversion</span>
            <TrendingUp className="w-5 h-5 text-blue-400" />
          </div>
          <div className="text-3xl font-bold text-white font-mono">78.4%</div>
          <p className="text-xs text-slate-400">Lead → Enquiry → Quotation → Accepted Order conversion rate.</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Average Order Fulfilment Cycle</span>
            <Clock className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl font-bold text-white font-mono">3.2 Days</div>
          <p className="text-xs text-slate-400">Time from Sales Order approval to warehouse dispatch.</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase">Vendor On-Time Delivery</span>
            <Award className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-white font-mono">94.8%</div>
          <p className="text-xs text-slate-400">Goods receipts matching promise date across top suppliers.</p>
        </div>
      </div>
    </div>
  );
};
