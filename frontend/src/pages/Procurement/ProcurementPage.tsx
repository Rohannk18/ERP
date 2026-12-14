import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Search,
  Plus,
  PackageCheck,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  X,
  FileText,
  Boxes,
  Truck,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { PurchaseIndent, PurchaseOrder, GoodsReceipt, Vendor, Warehouse } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const ProcurementPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [indents, setIndents] = useState<PurchaseIndent[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceipt[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'indents' | 'orders' | 'receipts'>('indents');

  // Indent Consolidation Wizard State
  const [selectedIndentItemIds, setSelectedIndentItemIds] = useState<string[]>([]);
  const [isConsolidateModalOpen, setConsolidateModalOpen] = useState(false);
  const [consolidateVendorId, setConsolidateVendorId] = useState('');
  const [consolidateWarehouseId, setConsolidateWarehouseId] = useState('');
  const [expectedDate, setExpectedDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);

  // GRN Receipt Modal State (PRD Sec 23, 24, 25)
  const [isGRNModalOpen, setGRNModalOpen] = useState(false);
  const [selectedPOForGRN, setSelectedPOForGRN] = useState<PurchaseOrder | null>(null);
  const [grnForm, setGRNForm] = useState({
    vendorChallanNumber: `CH-${Date.now().toString().slice(-4)}`,
    vendorChallanDate: new Date().toISOString().split('T')[0],
    transporterName: 'VRL Logistics',
    vehicleNumber: 'MH-04-TR-9988',
    remarks: 'Received in good condition and quality verified.',
    items: [] as any[],
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [indData, poData, grnData, venData, whData] = await Promise.all([
        api.getPurchaseIndents(),
        api.getPurchaseOrders(),
        api.getGoodsReceipts(),
        api.getVendors(),
        api.getWarehouses(),
      ]);
      setIndents(indData);
      setPurchaseOrders(poData);
      setGoodsReceipts(grnData);
      setVendors(venData);
      setWarehouses(whData);
      if (venData.length > 0) setConsolidateVendorId(venData[0].id);
      if (whData.length > 0) setConsolidateWarehouseId(whData[0].id);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [globalRefreshTrigger]);

  const handleToggleIndentItem = (itemId: string) => {
    setSelectedIndentItemIds(prev =>
      prev.includes(itemId) ? prev.filter(id => id !== itemId) : [...prev, itemId]
    );
  };

  const handleConsolidateIndents = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const po = await api.consolidateIndents({
        indentItemIds: selectedIndentItemIds,
        vendorId: consolidateVendorId,
        receivingWarehouseId: consolidateWarehouseId,
        expectedDeliveryDate: expectedDate,
      });

      showToast('success', 'Consolidated PO Created!', `Purchase Order ${po.poCode} generated for ${selectedIndentItemIds.length} shortage items.`);
      setConsolidateModalOpen(false);
      setSelectedIndentItemIds([]);
      loadData();
      setActiveTab('orders');
    } catch (err: any) {
      showToast('error', 'Consolidation Failed', err.message);
    }
  };

  const handleOpenGRNModal = (po: PurchaseOrder) => {
    setSelectedPOForGRN(po);
    setGRNForm({
      vendorChallanNumber: `CH-${Date.now().toString().slice(-4)}`,
      vendorChallanDate: new Date().toISOString().split('T')[0],
      transporterName: 'VRL Logistics',
      vehicleNumber: 'MH-04-TR-9988',
      remarks: 'Goods inspected and verified.',
      items: po.items.map(it => ({
        purchaseOrderItemId: it.id,
        productName: it.productName,
        orderedQty: it.orderedQty,
        receivedQty: it.orderedQty - it.receivedQty,
        acceptedQty: it.orderedQty - it.receivedQty,
        rejectedQty: 0,
        batchLotNumber: `LOT-2026-${Date.now().toString().slice(-3)}`,
        storageBin: 'BIN-A1',
      })),
    });
    setGRNModalOpen(true);
  };

  const handleSubmitGRN = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPOForGRN) return;
    try {
      const res = await api.submitGoodsReceipt({
        purchaseOrderId: selectedPOForGRN.id,
        vendorChallanNumber: grnForm.vendorChallanNumber,
        vendorChallanDate: grnForm.vendorChallanDate,
        transporterName: grnForm.transporterName,
        vehicleNumber: grnForm.vehicleNumber,
        remarks: grnForm.remarks,
        items: grnForm.items,
      });

      confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      showToast(
        'success',
        'Goods Receipt Confirmed & Auto-Allocated!',
        `GRN ${res.grn.grnCode} recorded. Incoming stock auto-allocated to waiting Sales Orders!`
      );
      setGRNModalOpen(false);
      loadData();
      setActiveTab('receipts');
    } catch (err: any) {
      showToast('error', 'GRN Submission Failed', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <Layers className="w-6 h-6 text-amber-600" />
            Procurement & Consignment Receiving
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Consolidate shortage indents across sales orders into Purchase Orders, receive consignments via GRN, and auto-allocate stock.
          </p>
        </div>

        {selectedIndentItemIds.length > 0 && activeTab === 'indents' && (
          <button
            onClick={() => setConsolidateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all animate-pulse"
          >
            <Boxes className="w-4 h-4" />
            Consolidate ({selectedIndentItemIds.length}) into Purchase Order
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('indents')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'indents'
              ? 'bg-slate-900 text-amber-600 border-amber-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          1. Shortage Indents Pool ({indents.length})
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'orders'
              ? 'bg-slate-900 text-amber-600 border-amber-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          2. Purchase Orders ({purchaseOrders.length})
        </button>
        <button
          onClick={() => setActiveTab('receipts')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'receipts'
              ? 'bg-slate-900 text-amber-600 border-amber-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          3. Goods Receipts Note / GRN ({goodsReceipts.length})
        </button>
      </div>

      {/* Tab 1: Shortage Indents Pool */}
      {activeTab === 'indents' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-50 flex items-center gap-2">
              <Boxes className="w-4 h-4 text-amber-600" />
              Aggregated Shortage Indents from Sales Orders
            </h3>
            <span className="text-xs text-slate-400">Select checkboxes to consolidate multiple indents for the same vendor into a single PO.</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4 w-10">Select</th>
                  <th className="py-3.5 px-4">Indent #</th>
                  <th className="py-3.5 px-4">Product Name / SKU</th>
                  <th className="py-3.5 px-4">Required Qty</th>
                  <th className="py-3.5 px-4">Shortage Deficit</th>
                  <th className="py-3.5 px-4">Target Warehouse</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {indents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No shortage indents pending.
                    </td>
                  </tr>
                ) : (
                  indents.flatMap(ind =>
                    ind.items.map(item => (
                      <tr key={item.id} className="hover:bg-slate-800/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <input
                            type="checkbox"
                            checked={selectedIndentItemIds.includes(item.id)}
                            onChange={() => handleToggleIndentItem(item.id)}
                            disabled={item.status === 'RECEIVED'}
                            className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-amber-600">{ind.indentCode}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-50">{item.productName}</div>
                          <div className="text-slate-500 font-mono text-[11px]">{item.sku}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono">{item.requiredQty}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-rose-600">{item.shortageQty}</td>
                        <td className="py-3.5 px-4">{item.targetWarehouseName}</td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={item.status} size="sm" />
                        </td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Purchase Orders */}
      {activeTab === 'orders' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4">PO Code</th>
                  <th className="py-3.5 px-4">Vendor</th>
                  <th className="py-3.5 px-4">Receiving WH</th>
                  <th className="py-3.5 px-4">Expected Delivery</th>
                  <th className="py-3.5 px-4">PO Value</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {purchaseOrders.map(po => (
                  <tr key={po.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-600 text-sm">{po.poCode}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-50">{po.vendorName}</td>
                    <td className="py-3.5 px-4 text-slate-300">{po.receivingWarehouseName}</td>
                    <td className="py-3.5 px-4 font-mono">{po.expectedDeliveryDate}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 text-sm">
                      ₹{po.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={po.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {po.status !== 'FULLY_RECEIVED' && (
                        <button
                          onClick={() => handleOpenGRNModal(po)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5 ml-auto"
                        >
                          <PackageCheck className="w-3.5 h-3.5" /> Receive Consignment (GRN)
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Goods Receipts (GRN) */}
      {activeTab === 'receipts' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4">GRN #</th>
                  <th className="py-3.5 px-4">Purchase Order</th>
                  <th className="py-3.5 px-4">Vendor</th>
                  <th className="py-3.5 px-4">Receiving Warehouse</th>
                  <th className="py-3.5 px-4">Receipt Date</th>
                  <th className="py-3.5 px-4">Auto-Allocation Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {goodsReceipts.map(grn => (
                  <tr key={grn.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 text-sm">{grn.grnCode}</td>
                    <td className="py-3.5 px-4 font-mono text-purple-600 font-bold">{grn.poCode}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-50">{grn.vendorName}</td>
                    <td className="py-3.5 px-4">{grn.warehouseName}</td>
                    <td className="py-3.5 px-4 font-mono">{new Date(grn.receiptDate).toLocaleString('en-IN')}</td>
                    <td className="py-3.5 px-4">
                      <span className="bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 px-2 py-1 rounded-full text-xs font-semibold flex items-center gap-1 w-fit">
                        <Sparkles className="w-3 h-3" /> Auto-Allocated to Waiting Orders
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Consolidate Indents into Purchase Order */}
      <AnimatePresence>
        {isConsolidateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-amber-500/50 w-full max-w-xl rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <Boxes className="w-5 h-5 text-amber-600" />
                Purchase Consolidation Wizard
              </h3>
              <p className="text-xs text-slate-400">
                Consolidate {selectedIndentItemIds.length} shortage items into a single vendor Purchase Order while retaining sales order traceability.
              </p>

              <form onSubmit={handleConsolidateIndents} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Select Vendor *</label>
                  <select
                    value={consolidateVendorId}
                    onChange={e => setConsolidateVendorId(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
                  >
                    {vendors.map(v => (
                      <option key={v.id} value={v.id}>{v.companyName} (Rating: {v.performanceRating}★ • Lead: {v.leadTimeDays}d)</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Receiving Warehouse *</label>
                    <select
                      value={consolidateWarehouseId}
                      onChange={e => setConsolidateWarehouseId(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50"
                    >
                      {warehouses.map(w => (
                        <option key={w.id} value={w.id}>{w.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Expected Delivery Date *</label>
                    <input
                      type="date"
                      required
                      value={expectedDate}
                      onChange={e => setExpectedDate(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setConsolidateModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                  >
                    Generate Purchase Order
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Goods Receipt Note (GRN) Receiving Console */}
      <AnimatePresence>
        {isGRNModalOpen && selectedPOForGRN && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-emerald-500/50 w-full max-w-2xl rounded-xl shadow-sm p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center gap-3 text-emerald-600">
                <div className="p-2 rounded-lg bg-emerald-500/20">
                  <PackageCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-50">Receive Consignment & Quality Inspection</h3>
                  <p className="text-xs text-slate-400">PO: {selectedPOForGRN.poCode} from {selectedPOForGRN.vendorName}</p>
                </div>
              </div>

              <form onSubmit={handleSubmitGRN} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Vendor Challan / Invoice #</label>
                    <input
                      type="text"
                      required
                      value={grnForm.vendorChallanNumber}
                      onChange={e => setGRNForm({ ...grnForm, vendorChallanNumber: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Vehicle / Transporter</label>
                    <input
                      type="text"
                      required
                      value={grnForm.vehicleNumber}
                      onChange={e => setGRNForm({ ...grnForm, vehicleNumber: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    />
                  </div>
                </div>

                {/* Items Receiving Table */}
                <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/60 space-y-3">
                  <div className="text-xs font-bold text-slate-50 uppercase tracking-wider">Item Quality Acceptance</div>
                  {grnForm.items.map((it, idx) => (
                    <div key={idx} className="p-3 bg-slate-900 rounded-lg border border-slate-800 space-y-2">
                      <div className="flex justify-between text-xs text-slate-50 font-semibold">
                        <span>{it.productName}</span>
                        <span className="text-slate-400 font-mono">Ordered: {it.orderedQty}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Accepted Qty</label>
                          <input
                            type="number"
                            min="0"
                            value={it.acceptedQty}
                            onChange={e => {
                              const updated = [...grnForm.items];
                              updated[idx].acceptedQty = Number(e.target.value);
                              setGRNForm({ ...grnForm, items: updated });
                            }}
                            className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-emerald-600 font-bold font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Rejected Qty</label>
                          <input
                            type="number"
                            min="0"
                            value={it.rejectedQty}
                            onChange={e => {
                              const updated = [...grnForm.items];
                              updated[idx].rejectedQty = Number(e.target.value);
                              setGRNForm({ ...grnForm, items: updated });
                            }}
                            className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-rose-600 font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Batch / Lot #</label>
                          <input
                            type="text"
                            value={it.batchLotNumber}
                            onChange={e => {
                              const updated = [...grnForm.items];
                              updated[idx].batchLotNumber = e.target.value;
                              setGRNForm({ ...grnForm, items: updated });
                            }}
                            className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50 font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setGRNModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Confirm Receipt & Auto-Allocate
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
