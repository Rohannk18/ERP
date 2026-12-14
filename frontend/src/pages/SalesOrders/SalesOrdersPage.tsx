import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag, Search, Filter, Plus, ArrowRight, CheckCircle2, AlertTriangle, Truck, DollarSign } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SalesOrder } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const SalesOrdersPage: React.FC = () => {
  const { globalRefreshTrigger } = useApp();
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const navigate = useNavigate();

  const loadOrders = async () => {
    try {
      setLoading(true);
      const data = await api.getSalesOrders();
      setOrders(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [globalRefreshTrigger]);

  const filteredOrders = orders.filter(order => {
    const matchesSearch =
      order.orderCode.toLowerCase().includes(search.toLowerCase()) ||
      order.customerName?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-emerald-600" />
            Sales Orders Hub
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Central operational hub for managing stock checks, multi-warehouse allocations, shortage procurement, and execution.
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Order # or Customer..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            'ALL',
            'APPROVED',
            'STOCK_CHECKING',
            'PARTIALLY_ALLOCATED',
            'PROCUREMENT_PENDING',
            'FULLY_ALLOCATED',
            'READY_FOR_DISPATCH',
            'DISPATCHED',
            'IN_EXECUTION',
            'EXECUTED',
            'INVOICED',
            'COMPLETED',
          ].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-emerald-500/20 text-emerald-600 border border-emerald-500/50'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3.5 px-4">Sales Order #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Delivery Due</th>
                <th className="py-3.5 px-4">Order Value</th>
                <th className="py-3.5 px-4">Stock Allocation</th>
                <th className="py-3.5 px-4">Shipping Progress</th>
                <th className="py-3.5 px-4">Current Stage</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No sales orders found matching filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map(order => (
                  <tr key={order.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 text-sm">
                      {order.orderCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-50">{order.customerName}</div>
                      <div className="text-slate-500 text-[11px] font-mono">Date: {order.orderDate}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-300">
                      {order.expectedDeliveryDate}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 text-sm">
                      ₹{order.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
                          <div
                            className={`h-full transition-all duration-500 ${
                              order.allocationProgress >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${order.allocationProgress}%` }}
                          />
                        </div>
                        <span className="font-mono text-slate-300 text-[11px]">{order.allocationProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
                          <div
                            className="h-full bg-cyan-500 transition-all duration-500"
                            style={{ width: `${order.dispatchProgress}%` }}
                          />
                        </div>
                        <span className="font-mono text-slate-300 text-[11px]">{order.dispatchProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => navigate(`/sales/orders/${order.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-all shadow-md shadow-emerald-600/30 flex items-center gap-1.5 ml-auto"
                      >
                        Open 360° Hub <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
