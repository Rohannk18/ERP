import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  ArrowLeft,
  RefreshCw,
  Play,
  Layers,
  Box,
  Truck,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Clock,
  ShieldCheck,
  Package,
  Plus,
  Send,
  Sparkles,
  CreditCard
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { OrderHubResponse } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ProgressStepper } from '../../components/common/ProgressStepper';
import { DocumentRelationshipTree } from '../../components/common/DocumentRelationshipTree';
import { AuditTimeline } from '../../components/common/AuditTimeline';

export const SalesOrderDetailHub: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { globalRefreshTrigger, showToast } = useApp();
  const [hubData, setHubData] = useState<OrderHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'items' | 'stock' | 'procurement' | 'dispatch' | 'execution' | 'invoices' | 'approvals' | 'tree' | 'activity'>('overview');
  const navigate = useNavigate();

  // Modals state
  const [isManualAllocOpen, setManualAllocOpen] = useState(false);
  const [selectedItemForAlloc, setSelectedItemForAlloc] = useState<any>(null);
  const [manualAllocQuantities, setManualAllocQuantities] = useState<Record<string, number>>({});
  const [warehousesList, setWarehousesList] = useState<any[]>([]);

  const [isDispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    warehouseId: '',
    transporterName: 'BlueDart Express',
    trackingNumber: 'TRK-998822',
    vehicleNumber: 'MH-04-AZ-8812',
    driverPhone: '+91 98200 44556',
    items: [] as any[],
  });

  const [isPaymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<any>(null);
  const [paymentForm, setPaymentForm] = useState({
    amountPaid: 0,
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMode: 'NEFT' as const,
    transactionReference: `TXN-${Date.now().toString().slice(-6)}`,
    bankAccount: 'HDFC Bank - 50200012345678',
    notes: 'Full order settlement',
  });

  // Stock can only leave from the warehouse it is allocated in.
  const openAllocations = () => (hubData?.allocations || []).filter((a: any) => a.status === 'ALLOCATED');
  const defaultDispatchWarehouse = () => {
    const totals: Record<string, number> = {};
    for (const a of openAllocations()) totals[a.warehouseId] = (totals[a.warehouseId] || 0) + a.allocatedQty;
    const best = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];
    return best?.[0] || warehousesList[0]?.id || '';
  };
  const dispatchItemsFor = (warehouseId: string) => {
    const order = hubData?.order;
    if (!order) return [];
    return order.items
      .map(it => ({
        salesOrderItemId: it.id,
        productName: it.productName,
        dispatchedQty: openAllocations()
          .filter((a: any) => a.salesOrderItemId === it.id && a.warehouseId === warehouseId)
          .reduce((s: number, a: any) => s + a.allocatedQty, 0),
      }))
      .filter(it => it.dispatchedQty > 0);
  };

  const loadHub = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [data, whData] = await Promise.all([
        api.getOrderHub(id),
        api.getWarehouses(),
      ]);
      setHubData(data);
      setWarehousesList(whData);
    } catch (e: any) {
      showToast('error', 'Failed to load Order Hub', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHub();
  }, [id, globalRefreshTrigger]);

  if (loading || !hubData) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500" />
      </div>
    );
  }

  const { order, customer, lineage, allocations, indents, purchaseOrders, goodsReceipts, dispatches, execution, invoices, payments, approvals, activity } = hubData;

  // Actions
  const handleRunStockCheck = async () => {
    try {
      await api.checkOrderStock(order.id);
      showToast('success', 'Stock Check Completed', `Stock availability evaluated across all regional warehouses.`);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Stock Check Failed', err.message);
    }
  };

  const handleAutoAllocate = async () => {
    try {
      await api.autoAllocate(order.id);
      showToast('success', 'Auto-Allocation Executed', `Stock automatically allocated based on priority policy.`);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Allocation Failed', err.message);
    }
  };

  const handleReleaseAllocation = async () => {
    try {
      await api.releaseAllocation(order.id);
      showToast('info', 'Stock Allocation Released', `Allocated stock returned to general available inventory pool.`);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Release Failed', err.message);
    }
  };

  const handleSaveManualAlloc = async () => {
    if (!selectedItemForAlloc) return;
    try {
      const formatted = Object.entries(manualAllocQuantities).map(([whId, qty]) => ({
        warehouseId: whId,
        quantity: Number(qty) || 0,
      }));

      await api.manualAllocate(order.id, {
        salesOrderItemId: selectedItemForAlloc.id,
        allocations: formatted,
      });

      showToast('success', 'Manual Allocation Saved', `Allocated items for ${selectedItemForAlloc.productName}.`);
      setManualAllocOpen(false);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Allocation Error', err.message);
    }
  };

  const handleCreateDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createDispatch({
        salesOrderId: order.id,
        warehouseId: dispatchForm.warehouseId || warehousesList[0]?.id,
        shippingAddress: order.shippingAddress,
        transporterName: dispatchForm.transporterName,
        trackingNumber: dispatchForm.trackingNumber,
        vehicleNumber: dispatchForm.vehicleNumber,
        driverPhone: dispatchForm.driverPhone,
        items: dispatchForm.items,
      });

      showToast('success', 'Dispatch Created & Shipped!', `Delivery Challan generated and inventory decremented.`);
      setDispatchModalOpen(false);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Dispatch Creation Failed', err.message);
    }
  };

  const handleUpdateExecutionTask = async (taskKey: string, value: boolean) => {
    try {
      const payload: any = {};
      payload[taskKey] = value;
      const res = await api.updateExecution(order.id, payload);

      if (res.execution.status === 'COMPLETED') {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        showToast('success', 'Execution Completed & Sales Invoice Generated!', `Order verified. Tax invoice created automatically.`);
      } else {
        showToast('info', 'Execution Task Updated', `Progress recorded.`);
      }
      loadHub();
    } catch (err: any) {
      showToast('error', 'Execution Update Failed', err.message);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPayment) return;
    try {
      const res = await api.recordPayment(selectedInvoiceForPayment.id, paymentForm);
      if (res.invoice.status === 'PAID') {
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
        showToast('success', 'Invoice Settled & Order Completed!', `Full payment received. Order marked completed.`);
      } else {
        showToast('success', 'Partial Payment Recorded', `Payment receipt created.`);
      }
      setPaymentModalOpen(false);
      loadHub();
    } catch (err: any) {
      showToast('error', 'Payment Failed', err.message);
    }
  };

  const tabs = [
    { id: 'overview', label: '1. Overview & Next Step' },
    { id: 'items', label: `2. Line Items (${order.items.length})` },
    { id: 'stock', label: `3. Stock Allocation (${order.allocationProgress}%)` },
    { id: 'procurement', label: `4. Procurement (${indents.length})` },
    { id: 'dispatch', label: `5. Dispatch & Shipping (${dispatches.length})` },
    { id: 'execution', label: '6. Order Execution' },
    { id: 'invoices', label: `7. Invoices & Payments (${invoices.length})` },
    { id: 'approvals', label: '8. Approvals' },
    { id: 'tree', label: '9. Lineage Graph' },
    { id: 'activity', label: '10. Audit Trail' },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/sales/orders')}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-50 font-mono">{order.orderCode}</h1>
              <StatusBadge status={order.status} size="lg" />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Customer: <strong className="text-slate-200">{order.customerName}</strong> • Value: <strong className="text-emerald-600 font-mono">₹{order.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={loadHub}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Reload Hub"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={handleRunStockCheck}
            className="px-3.5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-700 border border-purple-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <Play className="w-3.5 h-3.5" /> Re-Check Stock
          </button>

          <button
            onClick={handleAutoAllocate}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Allocate Stock
          </button>

          {order.allocationProgress > 0 && order.status !== 'COMPLETED' && (
            <button
              onClick={() => {
                setDispatchForm({
                  ...dispatchForm,
                  warehouseId: defaultDispatchWarehouse(),
                  items: dispatchItemsFor(defaultDispatchWarehouse()),
                });
                setDispatchModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Truck className="w-3.5 h-3.5" /> Create Dispatch Note
            </button>
          )}
        </div>
      </div>

      {/* Progress Stepper Banner */}
      <ProgressStepper
        status={order.status}
        allocationProgress={order.allocationProgress}
        dispatchProgress={order.dispatchProgress}
      />

      {/* Dynamic 10-Tab Navigation */}
      <div className="border-b border-slate-800 flex gap-1 overflow-x-auto scrollbar-none pb-1">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap transition-all border-b-2 ${
              activeTab === tab.id
                ? 'bg-slate-900 text-emerald-600 border-emerald-500'
                : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Live Order Intelligence Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
              <h3 className="text-sm font-bold text-slate-50 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Live Order Engine Intelligence
              </h3>

              <div className="p-4 rounded-xl bg-slate-850 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Order Fulfilment Status</span>
                  <StatusBadge status={order.status} size="md" />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Stock Allocation Progress:</span>
                    <span className="font-mono text-emerald-600 font-bold">{order.allocationProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
                    <div className="bg-emerald-500 h-full transition-all duration-500" style={{ width: `${order.allocationProgress}%` }} />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Dispatch & Shipping Progress:</span>
                    <span className="font-mono text-cyan-600 font-bold">{order.dispatchProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
                    <div className="bg-cyan-500 h-full transition-all duration-500" style={{ width: `${order.dispatchProgress}%` }} />
                  </div>
                </div>

                <div className="mt-3 p-3 rounded-lg bg-slate-900 border border-emerald-200 text-xs text-slate-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-50">Next Recommended Action: </strong>
                    {order.status === 'PROCUREMENT_PENDING' && 'Waiting for goods receipt against Purchase Order PO-2026-0001. Once received, system will auto-allocate incoming units.'}
                    {order.status === 'FULLY_ALLOCATED' && 'Stock is 100% allocated in warehouse. Click "Create Dispatch Note" to generate packing slips.'}
                    {order.status === 'DISPATCHED' && 'Consignment shipped. Complete post-dispatch tasks in the Order Execution tab.'}
                    {order.status === 'IN_EXECUTION' && 'Complete installation checklist and verification to auto-trigger Sales Invoice.'}
                    {order.status === 'INVOICED' && 'Tax Invoice generated. Record customer payment in the Invoices tab to close the order.'}
                    {order.status === 'COMPLETED' && 'All processes completed. Order is fully fulfilled, invoiced, and paid.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Line Items Summary */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
              <h3 className="text-sm font-bold text-slate-50 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Box className="w-4 h-4 text-purple-600" />
                Ordered Products Breakdown
              </h3>
              <div className="space-y-3">
                {order.items.map(it => (
                  <div key={it.id} className="p-3.5 rounded-xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm text-slate-50">{it.productName}</div>
                      <div className="text-xs text-slate-400 font-mono">
                        Ordered: <strong>{it.orderedQty}</strong> • Allocated: <strong className="text-emerald-600">{it.allocatedQty}</strong> • Shortage: <strong className="text-rose-600">{it.shortageQty}</strong>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-emerald-600 font-mono">₹{it.lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                      <StatusBadge status={it.itemStatus} size="sm" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Customer & Shipping */}
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-600" />
                Customer & Commercial Terms
              </h3>

              <div className="text-xs space-y-3">
                <div>
                  <span className="text-slate-500 block">Company Name</span>
                  <span className="font-bold text-slate-50 text-sm">{customer?.companyName || order.customerName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">GSTIN / Tax ID</span>
                  <span className="font-mono text-slate-300">{customer?.taxNumber || '27AABCA1234F1Z8'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Billing Address</span>
                  <span className="text-slate-300 leading-relaxed">{order.billingAddress}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Shipping Destination</span>
                  <span className="text-slate-300 leading-relaxed">{order.shippingAddress}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Promised Delivery Date</span>
                  <span className="font-mono text-emerald-600 font-semibold">{order.expectedDeliveryDate}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Line Items Grid */}
      {activeTab === 'items' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
            <Box className="w-5 h-5 text-purple-600" />
            Detailed Order Line Items & Fulfilment Status
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3 px-3">Product / SKU</th>
                  <th className="py-3 px-3">Ordered</th>
                  <th className="py-3 px-3">Allocated</th>
                  <th className="py-3 px-3">Shortage</th>
                  <th className="py-3 px-3">Dispatched</th>
                  <th className="py-3 px-3">Unit Price</th>
                  <th className="py-3 px-3">Line Total</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {order.items.map(item => (
                  <tr key={item.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-50">{item.productName}</div>
                      <div className="text-slate-500 font-mono text-[11px]">{item.sku}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-50">{item.orderedQty}</td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-600">{item.allocatedQty || 0}</td>
                    <td className="py-3 px-3 font-mono font-bold text-rose-600">{item.shortageQty || 0}</td>
                    <td className="py-3 px-3 font-mono text-cyan-600">{item.dispatchedQty || 0}</td>
                    <td className="py-3 px-3 font-mono">₹{item.unitPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-600">₹{item.lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="py-3 px-3">
                      <StatusBadge status={item.itemStatus} size="sm" />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => {
                          setSelectedItemForAlloc(item);
                          setManualAllocQuantities({});
                          setManualAllocOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 font-semibold text-xs transition-colors"
                      >
                        Allocate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Stock Allocation Engine */}
      {activeTab === 'stock' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                  <Package className="w-5 h-5 text-emerald-600" />
                  Multi-Warehouse Stock Allocations
                </h3>
                <p className="text-xs text-slate-400">Committed inventory assigned to this sales order across warehouses.</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleAutoAllocate}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Auto-Allocate All
                </button>
                <button
                  onClick={handleReleaseAllocation}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-700 text-xs font-semibold"
                >
                  Release All Allocations
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {allocations.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs">
                  No warehouse stock allocated yet. Click "Auto-Allocate All" or allocate manually per line item.
                </div>
              ) : (
                allocations.map(al => (
                  <div key={al.id} className="p-4 rounded-xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-50 text-sm">{al.warehouseName}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        Allocated at: {new Date(al.allocatedAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-emerald-600 font-mono">+{al.allocatedQty} units</div>
                      <StatusBadge status={al.status} size="sm" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Procurement & Indents */}
      {activeTab === 'procurement' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-50 flex items-center gap-2 mb-4">
              <Layers className="w-5 h-5 text-amber-600" />
              Purchase Indents & Purchase Orders for Shortages
            </h3>

            <div className="space-y-4">
              {indents.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs">
                  No shortages detected. Entire order fulfilled from existing warehouse stock.
                </div>
              ) : (
                indents.map(ind => (
                  <div key={ind.id} className="p-4 rounded-xl bg-slate-850 border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-amber-600 font-mono text-sm">{ind.indentCode}</span>
                        <StatusBadge status={ind.status} size="sm" />
                      </div>
                      <button
                        onClick={() => navigate('/procurement')}
                        className="text-xs text-amber-600 hover:text-amber-700 font-semibold"
                      >
                        Open Procurement Hub →
                      </button>
                    </div>

                    <div className="space-y-2">
                      {ind.items.map(item => (
                        <div key={item.id} className="p-2.5 rounded-lg bg-slate-900 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-semibold text-slate-50">{item.productName}</span>
                            <span className="text-slate-500 text-[11px] block">Target Warehouse: {item.targetWarehouseName}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-rose-600 font-bold font-mono">Shortage: {item.shortageQty} units</span>
                            <div className="text-slate-400 text-[10px]">Req: {item.requiredDate}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Dispatch & Shipping */}
      {activeTab === 'dispatch' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                  <Truck className="w-5 h-5 text-cyan-600" />
                  Dispatches & Delivery Challans
                </h3>
                <p className="text-xs text-slate-400">Track shipments, carriers, and partial delivery notes.</p>
              </div>

              {order.allocationProgress > 0 && (
                <button
                  onClick={() => {
                    setDispatchForm({
                      ...dispatchForm,
                      warehouseId: defaultDispatchWarehouse(),
                      items: dispatchItemsFor(defaultDispatchWarehouse()),
                    });
                    setDispatchModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Create Dispatch Note
                </button>
              )}
            </div>

            <div className="space-y-3">
              {dispatches.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs">
                  No dispatches generated yet. Allocate stock first to enable dispatch generation.
                </div>
              ) : (
                dispatches.map(dsp => (
                  <div key={dsp.id} className="p-4 rounded-xl bg-slate-850 border border-cyan-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-cyan-700 font-mono text-sm">{dsp.dispatchCode}</span>
                        <StatusBadge status={dsp.status} size="sm" />
                      </div>
                      <span className="text-xs text-slate-400 font-mono">{new Date(dsp.dispatchDate).toLocaleString('en-IN')}</span>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
                      <div>
                        <span className="text-slate-500 block">Carrier</span>
                        <span className="font-semibold">{dsp.transporterName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Tracking / LR #</span>
                        <span className="font-mono text-cyan-600">{dsp.trackingNumber}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Vehicle</span>
                        <span className="font-mono">{dsp.vehicleNumber}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Origin Warehouse</span>
                        <span>{dsp.warehouseName}</span>
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      {dsp.status !== 'DELIVERED' ? (
                        <button
                          onClick={async () => {
                            try {
                              await api.deliverDispatch(dsp.id);
                              confetti({ particleCount: 90, spread: 60, origin: { y: 0.6 } });
                              showToast('success', 'Consignment Delivered!', `Delivery confirmed. Execution checklist enabled.`);
                              loadHub();
                            } catch (err: any) {
                              showToast('error', 'Delivery Failed', err.message);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/30 flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark as Delivered to Customer
                        </button>
                      ) : (
                        <span className="text-xs text-teal-600 font-semibold flex items-center gap-1 font-mono">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Delivered at Destination
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Order Execution */}
      {activeTab === 'execution' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              Post-Dispatch Order Execution Console
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Verify installation, service verification, and client sign-off. Marking all tasks complete automatically triggers Sales Invoice generation!
            </p>
          </div>

          <div className="p-5 rounded-xl bg-slate-850 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-50">Execution Code: <strong className="font-mono text-teal-600">{execution?.executionCode || 'EX-2026-0001'}</strong></span>
              <StatusBadge status={execution?.status || 'NOT_STARTED'} />
            </div>

            {/* Checklist */}
            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-3 p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={execution?.siteDeliveryConfirmed || false}
                  onChange={e => handleUpdateExecutionTask('siteDeliveryConfirmed', e.target.checked)}
                  className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500"
                />
                <span className="text-xs text-slate-200 font-medium">1. Physical Goods Delivered & Inspected at Customer Site</span>
              </label>

              <label className="flex items-center gap-3 p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={execution?.installationCompleted || false}
                  onChange={e => handleUpdateExecutionTask('installationCompleted', e.target.checked)}
                  className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500"
                />
                <span className="text-xs text-slate-200 font-medium">2. Technical Installation & Electrical Hookup Completed</span>
              </label>

              <label className="flex items-center gap-3 p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={execution?.testingVerified || false}
                  onChange={e => handleUpdateExecutionTask('testingVerified', e.target.checked)}
                  className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500"
                />
                <span className="text-xs text-slate-200 font-medium">3. Operational Load Testing & Safety Verification Passed</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Tab 7: Invoices & Payments */}
      {activeTab === 'invoices' && (
        <div className="space-y-6">
          {/* Section 1: Invoices */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-green-600" />
                  Tax Invoices & Billing
                </h3>
                <p className="text-xs text-slate-400">Official GST Sales Invoices generated for this order.</p>
              </div>

              <button
                onClick={() => setPaymentModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" /> + Record Customer / Lead Payment
              </button>
            </div>

            <div className="space-y-3">
              {invoices.length === 0 ? (
                <div className="py-6 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-xl">
                  No sales invoice generated yet. Completing order execution will automatically generate the final GST invoice.
                </div>
              ) : (
                invoices.map(inv => (
                  <div key={inv.id} className="p-4 rounded-xl bg-slate-850 border border-green-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-green-600 font-mono text-sm">{inv.invoiceCode}</span>
                        <StatusBadge status={inv.status} size="sm" />
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-emerald-600 font-mono">₹{inv.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                        <div className="text-[11px] text-slate-400">Balance: <strong className="text-rose-600 font-mono">₹{inv.balanceAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong></div>
                      </div>
                    </div>

                    {inv.balanceAmount > 0 && (
                      <button
                        onClick={() => {
                          setSelectedInvoiceForPayment(inv);
                          setPaymentForm({ ...paymentForm, amountPaid: inv.balanceAmount });
                          setPaymentModalOpen(true);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5"
                      >
                        <DollarSign className="w-3.5 h-3.5" /> Record Payment Settlement
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Section 2: Payments Collected (Advance & Invoiced) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-600" />
                  Payments Received & Credited to Accounts ({payments.length})
                </h3>
                <p className="text-xs text-slate-400">All advance booking payments and invoice receipts for this order.</p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400">Total Collected:</span>
                <span className="font-mono font-bold text-emerald-600 text-sm ml-2">
                  ₹{payments.reduce((sum, p) => sum + p.amountPaid, 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {payments.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-xl">
                No payments recorded yet. Click "+ Record Customer / Lead Payment" above to register an advance or settlement payment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60 font-sans">
                    <tr>
                      <th className="py-2.5 px-3">Receipt #</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Mode</th>
                      <th className="py-2.5 px-3">Transaction Ref</th>
                      <th className="py-2.5 px-3">Bank Account</th>
                      <th className="py-2.5 px-3 text-right">Amount Credited</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {payments.map(pay => (
                      <tr key={pay.id} className="hover:bg-slate-800/50">
                        <td className="py-2.5 px-3 font-bold text-emerald-600">{pay.paymentCode}</td>
                        <td className="py-2.5 px-3 text-slate-400">{pay.paymentDate}</td>
                        <td className="py-2.5 px-3 font-sans font-semibold text-slate-50">{pay.paymentMode}</td>
                        <td className="py-2.5 px-3 text-blue-600">{pay.transactionReference}</td>
                        <td className="py-2.5 px-3 font-sans text-slate-400">{pay.bankAccount || 'HDFC Bank'}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-600 text-sm">
                          ₹{pay.amountPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 8: Approvals */}
      {activeTab === 'approvals' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600" />
            Dynamic Approval History & Hierarchy
          </h3>

          <div className="space-y-3">
            {approvals.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs">
                No special approval rules were triggered for this order.
              </div>
            ) : (
              approvals.map(req => (
                <div key={req.id} className="p-4 rounded-xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-50 text-xs">{req.documentType} ({req.documentCode})</div>
                    <div className="text-xs text-slate-400">Required Role: {req.assignedRole}</div>
                  </div>
                  <StatusBadge status={req.status} size="sm" />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 9: Lineage Graph */}
      {activeTab === 'tree' && (
        <DocumentRelationshipTree hubData={hubData} />
      )}

      {/* Tab 10: Activity Logs */}
      {activeTab === 'activity' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-50 flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-blue-600" />
            Chronological Audit Ledger
          </h3>
          <AuditTimeline logs={activity} />
        </div>
      )}

      {/* Modal: Manual Stock Allocation */}
      <AnimatePresence>
        {isManualAllocOpen && selectedItemForAlloc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-emerald-500/50 w-full max-w-lg rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50">Manual Warehouse Stock Allocation</h3>
              <p className="text-xs text-slate-400">{selectedItemForAlloc.productName} (Required: {selectedItemForAlloc.orderedQty} units)</p>

              <div className="space-y-3">
                {warehousesList.map(wh => (
                  <div key={wh.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-850 border border-slate-800">
                    <div>
                      <span className="font-semibold text-xs text-slate-50">{wh.name}</span>
                      <span className="text-[11px] text-slate-400 block">{wh.location}</span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      placeholder="Qty"
                      value={manualAllocQuantities[wh.id] || ''}
                      onChange={e => setManualAllocQuantities({ ...manualAllocQuantities, [wh.id]: Number(e.target.value) })}
                      className="w-20 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50 font-mono text-center"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setManualAllocOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveManualAlloc}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Confirm Allocation
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Dispatch Note Creator */}
      <AnimatePresence>
        {isDispatchModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-cyan-500/50 w-full max-w-xl rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <Truck className="w-5 h-5 text-cyan-600" />
                Generate Dispatch Note & Shipping Challan
              </h3>

              <form onSubmit={handleCreateDispatch} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Transporter / Carrier</label>
                    <input
                      type="text"
                      required
                      value={dispatchForm.transporterName}
                      onChange={e => setDispatchForm({ ...dispatchForm, transporterName: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Tracking / LR #</label>
                    <input
                      type="text"
                      required
                      value={dispatchForm.trackingNumber}
                      onChange={e => setDispatchForm({ ...dispatchForm, trackingNumber: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Vehicle Registration #</label>
                    <input
                      type="text"
                      required
                      value={dispatchForm.vehicleNumber}
                      onChange={e => setDispatchForm({ ...dispatchForm, vehicleNumber: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Origin Warehouse</label>
                    <select
                      value={dispatchForm.warehouseId}
                      onChange={e => setDispatchForm({ ...dispatchForm, warehouseId: e.target.value, items: dispatchItemsFor(e.target.value) })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    >
                      {warehousesList.map(wh => (
                        <option key={wh.id} value={wh.id}>{wh.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="border border-slate-800 rounded-xl p-3 bg-slate-950/60 space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">Items to Ship</div>
                  {dispatchForm.items.map((it, i) => (
                    <div key={i} className="flex justify-between items-center text-xs text-slate-300">
                      <span>{it.productName}</span>
                      <span className="font-bold text-cyan-600 font-mono">{it.dispatchedQty} units</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setDispatchModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
                  >
                    Confirm Dispatch
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Record Payment */}
      <AnimatePresence>
        {isPaymentModalOpen && selectedInvoiceForPayment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-green-500/50 w-full max-w-md rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-green-600" />
                Record Customer Payment Receipt
              </h3>

              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Amount Received (₹) *</label>
                  <input
                    type="number"
                    required
                    value={paymentForm.amountPaid}
                    onChange={e => setPaymentForm({ ...paymentForm, amountPaid: Number(e.target.value) })}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-emerald-600 font-bold font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Payment Mode</label>
                    <select
                      value={paymentForm.paymentMode}
                      onChange={e => setPaymentForm({ ...paymentForm, paymentMode: e.target.value as any })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    >
                      <option value="NEFT">NEFT / RTGS</option>
                      <option value="UPI">UPI / Digital</option>
                      <option value="CHEQUE">Cheque / DD</option>
                      <option value="CARD">Credit Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Transaction Ref #</label>
                    <input
                      type="text"
                      required
                      value={paymentForm.transactionReference}
                      onChange={e => setPaymentForm({ ...paymentForm, transactionReference: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50 font-mono"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-bold"
                  >
                    Confirm Settlement
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
