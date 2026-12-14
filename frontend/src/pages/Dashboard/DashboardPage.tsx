import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  MessageSquareQuote,
  FileSpreadsheet,
  ShoppingBag,
  Package,
  Truck,
  DollarSign,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  Activity,
  CheckCircle2,
  Clock,
  Layers
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SalesOrder, Quotation, Lead } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const DashboardPage: React.FC = () => {
  const { globalRefreshTrigger } = useApp();
  const [kpis, setKpis] = useState<any>(null);
  const [recentOrders, setRecentOrders] = useState<SalesOrder[]>([]);
  const [recentQuotes, setRecentQuotes] = useState<Quotation[]>([]);
  const [recentLeads, setRecentLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);
        const [kpiData, ordersData, quotesData, leadsData] = await Promise.all([
          api.getDashboardKPIs(),
          api.getSalesOrders(),
          api.getQuotations(),
          api.getLeads(),
        ]);
        setKpis(kpiData);
        setRecentOrders(ordersData.slice(0, 5));
        setRecentQuotes(quotesData.slice(0, 4));
        setRecentLeads(leadsData.slice(0, 4));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadDashboard();
  }, [globalRefreshTrigger]);

  if (loading || !kpis) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500" />
      </div>
    );
  }

  const statCards = [
    {
      title: 'Active Pipeline Value',
      value: `₹${(kpis.totalInvoicedValue + 3800000).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
      sub: `${kpis.totalLeads} Leads • ${kpis.pendingQuotations} Pending Quotes`,
      icon: TrendingUp,
      color: 'from-blue-600 to-blue-400',
      textColor: 'text-blue-600',
    },
    {
      title: 'Orders Waiting Stock',
      value: kpis.ordersAwaitingStock,
      sub: `${kpis.ordersProcurementPending} awaiting procurement arrival`,
      icon: AlertTriangle,
      color: 'from-emerald-600 to-emerald-500',
      textColor: 'text-amber-600',
    },
    {
      title: 'Ready for Dispatch',
      value: kpis.ordersReadyDispatch,
      sub: 'Allocated & packed at warehouses',
      icon: Truck,
      color: 'from-emerald-600 to-emerald-400',
      textColor: 'text-emerald-600',
    },
    {
      title: 'Total Invoiced Value',
      value: `₹${kpis.totalInvoicedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
      sub: `₹${kpis.totalReceivedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })} settled payments`,
      icon: DollarSign,
      color: 'from-purple-600 to-purple-400',
      textColor: 'text-purple-600',
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight">Executive Command Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time end-to-end overview of sales pipeline, inventory health, procurement indents, and order fulfilment.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/sales/orders')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-sm transition-all"
          >
            <ShoppingBag className="w-4 h-4" />
            Open Sales Order Hub
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{card.title}</span>
                <div className={`p-2.5 rounded-xl bg-gradient-to-tr ${card.color} text-white shadow-md`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-slate-50 mt-3">{card.value}</div>
              <div className="text-xs text-slate-400 mt-1">{card.sub}</div>
            </motion.div>
          );
        })}
      </div>

      {/* Flowchart Visual Engine Progression Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-50 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600" />
          End-to-End Fulfilment Process Flow Status
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-center">
          {[
            { label: 'Lead', count: kpis.totalLeads, link: '/sales/leads', color: 'border-blue-500/50 bg-blue-500/10 text-blue-600' },
            { label: 'Enquiry', count: kpis.activeEnquiries, link: '/sales/enquiries', color: 'border-purple-500/50 bg-purple-500/10 text-purple-600' },
            { label: 'Quotation', count: kpis.pendingQuotations, link: '/sales/quotations', color: 'border-amber-500/50 bg-amber-500/10 text-amber-600' },
            { label: 'Sales Order', count: kpis.salesOrdersCount, link: '/sales/orders', color: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600' },
            { label: 'Procurement', count: kpis.ordersProcurementPending, link: '/procurement', color: 'border-rose-500/50 bg-rose-500/10 text-rose-600' },
            { label: 'Dispatch', count: kpis.ordersReadyDispatch, link: '/fulfilment', color: 'border-cyan-500/50 bg-cyan-500/10 text-cyan-600' },
            { label: 'Execution', count: kpis.ordersInExecution, link: '/fulfilment', color: 'border-teal-500/50 bg-teal-500/10 text-teal-600' },
            { label: 'Invoiced', count: `₹${(kpis.totalInvoicedValue / 100000).toFixed(1)}L`, link: '/finance', color: 'border-green-500/50 bg-green-500/10 text-green-600' },
          ].map((step, idx) => (
            <button
              key={idx}
              onClick={() => navigate(step.link)}
              className={`p-3 rounded-xl border ${step.color} hover:scale-105 transition-transform text-left flex flex-col justify-between`}
            >
              <span className="text-[11px] font-semibold opacity-90">{step.label}</span>
              <span className="text-base font-bold mt-1 text-slate-50">{step.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Active Sales Orders (2 Cols) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-emerald-600" />
                Active Sales Orders in Pipeline
              </h3>
              <p className="text-xs text-slate-400">Live operational progress across allocation and dispatch.</p>
            </div>
            <button
              onClick={() => navigate('/sales/orders')}
              className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1"
            >
              View All <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/40">
                <tr>
                  <th className="py-3 px-3">Order Code</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Value</th>
                  <th className="py-3 px-3">Allocation %</th>
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {recentOrders.map(order => (
                  <tr key={order.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-3 font-semibold text-slate-50 font-mono">{order.orderCode}</td>
                    <td className="py-3 px-3 font-medium text-slate-200">{order.customerName}</td>
                    <td className="py-3 px-3 font-mono text-emerald-600 font-semibold">₹{order.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-slate-800 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full transition-all duration-500"
                            style={{ width: `${order.allocationProgress}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">{order.allocationProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={order.status} size="sm" />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => navigate(`/sales/orders/${order.id}`)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 font-semibold text-[11px] transition-colors"
                      >
                        Open 360° Hub
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Recent Quotations & Leads */}
        <div className="space-y-6">
          {/* Recent Quotations */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-50 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                Active Quotations
              </h4>
              <button
                onClick={() => navigate('/sales/quotations')}
                className="text-xs text-amber-600 hover:text-amber-700 font-medium"
              >
                View
              </button>
            </div>

            <div className="space-y-2.5">
              {recentQuotes.map(quote => (
                <div
                  key={quote.id}
                  onClick={() => navigate('/sales/quotations')}
                  className="p-2.5 rounded-xl bg-slate-850 border border-slate-800 hover:border-amber-500/40 cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-50 font-mono">{quote.quotationCode}</span>
                      <span className="text-[10px] bg-slate-800 text-amber-700 px-1 rounded font-mono">V{quote.versionNumber}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[140px]">{quote.customerName}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-emerald-600">₹{quote.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                    <StatusBadge status={quote.commercialStatus} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Lead Stream */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-50 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Latest Inbound Leads
              </h4>
              <button
                onClick={() => navigate('/sales/leads')}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium"
              >
                View
              </button>
            </div>

            <div className="space-y-2.5">
              {recentLeads.map(lead => (
                <div
                  key={lead.id}
                  onClick={() => navigate('/sales/leads')}
                  className="p-2.5 rounded-xl bg-slate-850 border border-slate-800 hover:border-blue-500/40 cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold text-xs text-slate-50">{lead.companyName}</div>
                    <div className="text-[11px] text-slate-400">{lead.contactPerson} • {lead.leadSource}</div>
                  </div>
                  <StatusBadge status={lead.status} size="sm" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
