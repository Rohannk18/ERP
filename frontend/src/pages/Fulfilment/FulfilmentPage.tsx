import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck, CheckCircle2, Search, ArrowRight, Package, Clock, ShieldCheck, MapPin } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Dispatch, OrderExecution, SalesOrder } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const FulfilmentPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [executions, setExecutions] = useState<OrderExecution[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dispatch' | 'execution'>('dispatch');
  const navigate = useNavigate();

  const loadData = async () => {
    try {
      setLoading(true);
      const [dspData, exData, soData] = await Promise.all([
        api.getDispatches(),
        api.getExecutions(),
        api.getSalesOrders(),
      ]);
      setDispatches(dspData);
      setExecutions(exData);
      setSalesOrders(soData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [globalRefreshTrigger]);

  const handleUpdateExecution = async (orderId: string, taskKey: string, val: boolean) => {
    try {
      const payload: any = {};
      payload[taskKey] = val;
      const res = await api.updateExecution(orderId, payload);
      if (res.execution.status === 'COMPLETED') {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        showToast('success', 'Execution Completed!', `Sales Invoice generated automatically.`);
      } else {
        showToast('info', 'Checklist Updated', 'Task progress saved.');
      }
      loadData();
    } catch (err: any) {
      showToast('error', 'Update Failed', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <Truck className="w-6 h-6 text-cyan-600" />
            Dispatch & Order Execution
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage carrier logistics, delivery challans, and post-dispatch commissioning/service checklists.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('dispatch')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'dispatch'
              ? 'bg-slate-900 text-cyan-600 border-cyan-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          1. Dispatches & Logistics ({dispatches.length})
        </button>
        <button
          onClick={() => setActiveTab('execution')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'execution'
              ? 'bg-slate-900 text-teal-600 border-teal-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          2. Order Execution & Commissioning ({executions.length})
        </button>
      </div>

      {/* Tab 1: Dispatches */}
      {activeTab === 'dispatch' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4">Dispatch #</th>
                  <th className="py-3.5 px-4">Sales Order</th>
                  <th className="py-3.5 px-4">Customer Destination</th>
                  <th className="py-3.5 px-4">Carrier & Tracking</th>
                  <th className="py-3.5 px-4">Vehicle #</th>
                  <th className="py-3.5 px-4">Dispatch Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {dispatches.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      No dispatches created yet.
                    </td>
                  </tr>
                ) : (
                  dispatches.map(dsp => (
                    <tr key={dsp.id} className="hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-cyan-600 text-sm">{dsp.dispatchCode}</td>
                      <td className="py-3.5 px-4 font-mono text-emerald-600 font-bold">{dsp.orderCode}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-50">{dsp.customerName}</div>
                        <div className="text-slate-500 text-[11px] truncate max-w-xs">{dsp.shippingAddress}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div>{dsp.transporterName}</div>
                        <div className="text-cyan-600 font-mono text-[11px]">{dsp.trackingNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono">{dsp.vehicleNumber}</td>
                      <td className="py-3.5 px-4 font-mono">{new Date(dsp.dispatchDate).toLocaleString('en-IN')}</td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={dsp.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {dsp.status !== 'DELIVERED' ? (
                          <button
                            onClick={async () => {
                              try {
                                await api.deliverDispatch(dsp.id);
                                confetti({ particleCount: 90, spread: 60, origin: { y: 0.6 } });
                                showToast('success', 'Consignment Marked as Delivered!', `Delivery confirmed for ${dsp.dispatchCode}. Commissioning checklist enabled.`);
                                loadData();
                              } catch (err: any) {
                                showToast('error', 'Delivery Update Failed', err.message);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/30 flex items-center gap-1.5 ml-auto transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Delivered
                          </button>
                        ) : (
                          <span className="text-xs text-teal-600 font-semibold flex items-center justify-end gap-1 font-mono">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Delivered at Site
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Order Execution */}
      {activeTab === 'execution' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" />
                Execution Task Checklists
              </h3>
              <p className="text-xs text-slate-400">Mark delivery confirmation, installation verification, and operational testing.</p>
            </div>
          </div>

          <div className="space-y-4">
            {executions.map(ex => {
              const so = salesOrders.find(s => s.id === ex.salesOrderId);
              return (
                <div key={ex.id} className="p-4 rounded-xl bg-slate-850 border border-teal-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-teal-600 font-mono text-sm">{ex.executionCode}</span>
                      <span className="text-slate-400 text-xs">• Order: <strong className="text-slate-50 font-mono">{so?.orderCode}</strong></span>
                      <StatusBadge status={ex.status} size="sm" />
                    </div>
                    {so && (
                      <button
                        onClick={() => navigate(`/sales/orders/${so.id}`)}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold"
                      >
                        Open 360° Order Hub →
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ex.siteDeliveryConfirmed}
                        onChange={e => handleUpdateExecution(ex.salesOrderId, 'siteDeliveryConfirmed', e.target.checked)}
                        className="w-4 h-4 rounded text-teal-500"
                      />
                      <span className="text-xs text-slate-200">1. Site Delivery Confirmed</span>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ex.installationCompleted}
                        onChange={e => handleUpdateExecution(ex.salesOrderId, 'installationCompleted', e.target.checked)}
                        className="w-4 h-4 rounded text-teal-500"
                      />
                      <span className="text-xs text-slate-200">2. Technical Installation Completed</span>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ex.testingVerified}
                        onChange={e => handleUpdateExecution(ex.salesOrderId, 'testingVerified', e.target.checked)}
                        className="w-4 h-4 rounded text-teal-500"
                      />
                      <span className="text-xs text-slate-200">3. Testing Verified & Signoff</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
