import React from 'react';
import { motion } from 'framer-motion';
import { FileText, ArrowDownRight, Layers, Package, Truck, CheckCircle, DollarSign, ShieldAlert, ShoppingBag } from 'lucide-react';
import { OrderHubResponse } from '../../types';
import { StatusBadge } from './StatusBadge';

interface Props {
  hubData: OrderHubResponse;
}

export const DocumentRelationshipTree: React.FC<Props> = ({ hubData }) => {
  const { lineage, allocations, indents, purchaseOrders, goodsReceipts, dispatches, execution, invoices, payments } = hubData;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-200">
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-lg font-semibold text-slate-50 flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600" />
            End-to-End Document Lineage Graph
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Complete traceability from top-of-funnel customer lead down to fulfilled order execution and tax invoice settlement.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {/* Level 1: Lead */}
        {lineage.lead ? (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-4 bg-slate-800/60 border border-slate-700/60 rounded-lg p-3 max-w-xl hover:border-emerald-500/50 transition-colors"
          >
            <div className="p-2 rounded-md bg-blue-500/10 text-blue-600">
              <FileText className="w-4 h-4" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-50">{lineage.lead.leadCode}</span>
                <StatusBadge status={lineage.lead.status} size="sm" />
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{lineage.lead.companyName} • Source: {lineage.lead.leadSource}</p>
            </div>
            <span className="text-xs text-emerald-600 font-medium">₹{lineage.lead.expectedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
          </motion.div>
        ) : (
          <div className="text-xs text-slate-500 italic">No origin lead linked (Direct Entry)</div>
        )}

        <div className="pl-6 border-l-2 border-slate-700/80 ml-5 space-y-6">
          {/* Level 2: Enquiry */}
          {lineage.enquiry && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-4 bg-slate-800/60 border border-slate-700/60 rounded-lg p-3 max-w-xl hover:border-emerald-500/50 transition-colors"
            >
              <div className="p-2 rounded-md bg-purple-500/10 text-purple-600">
                <FileText className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-50">{lineage.enquiry.enquiryCode}</span>
                  <StatusBadge status={lineage.enquiry.status} size="sm" />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{lineage.enquiry.items.length} Line Items Requested</p>
              </div>
              <span className="text-xs text-slate-400">Req: {lineage.enquiry.requiredDeliveryDate}</span>
            </motion.div>
          )}

          <div className="pl-6 border-l-2 border-slate-700/80 ml-5 space-y-6">
            {/* Level 3: Quotation */}
            {lineage.quotation && (
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-4 bg-slate-800/60 border border-slate-700/60 rounded-lg p-3 max-w-xl hover:border-emerald-500/50 transition-colors"
              >
                <div className="p-2 rounded-md bg-amber-500/10 text-amber-600">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-50">{lineage.quotation.quotationCode}</span>
                    <span className="text-[11px] bg-slate-700 px-1.5 py-0.5 rounded text-amber-700 font-mono">V{lineage.quotation.versionNumber}</span>
                    <StatusBadge status={lineage.quotation.commercialStatus} size="sm" />
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{lineage.quotation.paymentTerms}</p>
                </div>
                <span className="text-xs text-emerald-600 font-medium">₹{lineage.quotation.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
              </motion.div>
            )}

            <div className="pl-6 border-l-2 border-slate-700/80 ml-5 space-y-6">
              {/* Level 4: Central Sales Order Node */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-emerald-50 border-2 border-emerald-500/80 rounded-xl p-4 max-w-2xl shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-600">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-slate-50">{lineage.order.orderCode}</span>
                        <span className="text-[10px] uppercase font-bold bg-emerald-500 text-slate-950 px-2 py-0.5 rounded">Core Document</span>
                        <StatusBadge status={lineage.order.status} size="sm" />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{lineage.order.customerName}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-emerald-600">₹{lineage.order.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                    <div className="text-[10px] text-slate-400">{lineage.order.allocationProgress}% Allocated • {lineage.order.dispatchProgress}% Dispatched</div>
                  </div>
                </div>

                {/* Split Branches: Fulfilment Branch vs Procurement Branch */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-emerald-200">
                  {/* Branch A: Stock & Fulfilment */}
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" /> Fulfilment Stream
                    </div>

                    {/* Stock Allocations */}
                    <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 text-xs space-y-1">
                      <div className="font-medium text-slate-300">Stock Allocations ({allocations.length})</div>
                      {allocations.map(al => (
                        <div key={al.id} className="text-slate-400 text-[11px] flex justify-between">
                          <span>{al.warehouseName || al.warehouseId}</span>
                          <span className="text-emerald-600 font-mono">+{al.allocatedQty} units</span>
                        </div>
                      ))}
                    </div>

                    {/* Dispatches */}
                    {dispatches.map(dsp => (
                      <div key={dsp.id} className="bg-slate-900/90 border border-cyan-200 rounded-lg p-2.5 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-cyan-700 flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5" /> {dsp.dispatchCode}
                          </span>
                          <StatusBadge status={dsp.status} size="sm" />
                        </div>
                        <p className="text-[11px] text-slate-400">{dsp.transporterName} ({dsp.trackingNumber})</p>
                      </div>
                    ))}

                    {/* Order Execution */}
                    {execution && (
                      <div className="bg-slate-900/90 border border-teal-200 rounded-lg p-2.5 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-teal-700 flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5" /> {execution.executionCode}
                          </span>
                          <StatusBadge status={execution.status} size="sm" />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Delivery: {execution.siteDeliveryConfirmed ? '✓' : '○'} | Install: {execution.installationCompleted ? '✓' : '○'} | Test: {execution.testingVerified ? '✓' : '○'}
                        </p>
                      </div>
                    )}

                    {/* Sales Invoice */}
                    {invoices.map(inv => (
                      <div key={inv.id} className="bg-slate-900/90 border border-green-200 rounded-lg p-2.5 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-green-700 flex items-center gap-1">
                            <DollarSign className="w-3.5 h-3.5" /> {inv.invoiceCode}
                          </span>
                          <StatusBadge status={inv.status} size="sm" />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>Bal: ₹{inv.balanceAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                          <span className="text-green-600 font-bold">₹{inv.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Branch B: Shortage & Procurement */}
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" /> Procurement Stream
                    </div>

                    {/* Purchase Indents */}
                    {indents.length > 0 ? (
                      indents.map(ind => (
                        <div key={ind.id} className="bg-slate-900/90 border border-amber-200 rounded-lg p-2.5 text-xs space-y-1">
                          <div className="flex justify-between items-center">
                            <span className="font-semibold text-amber-700">{ind.indentCode}</span>
                            <StatusBadge status={ind.status} size="sm" />
                          </div>
                          <p className="text-[11px] text-slate-400">Shortage: {ind.items.map(it => `${it.productName} (${it.shortageQty})`).join(', ')}</p>
                        </div>
                      ))
                    ) : (
                      <div className="text-[11px] text-slate-500 italic bg-slate-900/50 p-2 rounded">No procurement shortage detected. Stock fulfilled from inventory.</div>
                    )}

                    {/* Purchase Orders */}
                    {purchaseOrders.map(po => (
                      <div key={po.id} className="bg-slate-900/90 border border-purple-200 rounded-lg p-2.5 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-purple-700">{po.poCode}</span>
                          <StatusBadge status={po.status} size="sm" />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>{po.vendorName}</span>
                          <span className="text-purple-700">₹{po.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    ))}

                    {/* Goods Receipts */}
                    {goodsReceipts.map(grn => (
                      <div key={grn.id} className="bg-slate-900/90 border border-emerald-200 rounded-lg p-2.5 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-emerald-700">{grn.grnCode}</span>
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-700 px-1.5 py-0.5 rounded">Auto-Allocated</span>
                        </div>
                        <p className="text-[11px] text-slate-400">Recv: {grn.items.reduce((s, it) => s + it.acceptedQty, 0)} units at {grn.warehouseName}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
