import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { DollarSign, Search, Plus, CheckCircle2, FileText, CreditCard, ArrowRight, Printer, BookOpen, Building2, User } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SalesInvoice, Payment, Customer, CustomerLedgerResponse } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const FinancePage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerLedger, setCustomerLedger] = useState<CustomerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'ledger'>('invoices');
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<SalesInvoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<any>('NEFT');
  const [txnRef, setTxnRef] = useState('');
  const navigate = useNavigate();

  const loadData = async () => {
    try {
      setLoading(true);
      const [invData, payData, custData] = await Promise.all([
        api.getInvoices(),
        api.getPayments(),
        api.getCustomers(),
      ]);
      setInvoices(invData);
      setPayments(payData);
      setCustomers(custData);

      if (custData.length > 0 && !selectedCustomerId) {
        setSelectedCustomerId(custData[0].id);
        loadLedger(custData[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadLedger = async (customerId: string) => {
    try {
      const ledger = await api.getCustomerLedger(customerId);
      setCustomerLedger(ledger);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, [globalRefreshTrigger]);

  const handleCustomerChange = (id: string) => {
    setSelectedCustomerId(id);
    loadLedger(id);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPayment) return;
    try {
      const res = await api.recordPayment(selectedInvoiceForPayment.id, {
        amountPaid: paymentAmount,
        paymentMode,
        transactionReference: txnRef || `TXN-${Date.now().toString().slice(-6)}`,
        paymentDate: new Date().toISOString().split('T')[0],
      });

      if (res.invoice.status === 'PAID') {
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
        showToast('success', 'Invoice Settled & Paid!', `Order ${res.order?.orderCode} is now completed!`);
      } else {
        showToast('success', 'Payment Recorded', `Payment receipt created.`);
      }

      setSelectedInvoiceForPayment(null);
      loadData();
      if (selectedCustomerId) loadLedger(selectedCustomerId);
    } catch (err: any) {
      showToast('error', 'Payment Failed', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-green-600" />
            Finance, Invoices & Customer Ledgers
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Automated GST Tax Invoices generated upon order execution completion, payment settlements, and real-time customer account ledgers.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'invoices'
              ? 'bg-slate-900 text-green-600 border-green-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Sales Invoices ({invoices.length})
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'payments'
              ? 'bg-slate-900 text-green-600 border-green-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Payment Transactions ({payments.length})
        </button>
        <button
          onClick={() => {
            setActiveTab('ledger');
            if (selectedCustomerId) loadLedger(selectedCustomerId);
          }}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 flex items-center gap-1.5 ${
            activeTab === 'ledger'
              ? 'bg-slate-900 text-emerald-600 border-emerald-500 font-bold'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> Customer Financial Ledger
        </button>
      </div>

      {/* Tab 1: Invoices */}
      {activeTab === 'invoices' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4">Invoice #</th>
                  <th className="py-3.5 px-4">Customer Name</th>
                  <th className="py-3.5 px-4">Linked Sales Order</th>
                  <th className="py-3.5 px-4">Invoice Date</th>
                  <th className="py-3.5 px-4">Total Amount (GST Incl)</th>
                  <th className="py-3.5 px-4">Outstanding Balance</th>
                  <th className="py-3.5 px-4">Payment Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      No invoices issued yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map(inv => (
                    <tr key={inv.id} className="hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-green-600 text-sm">{inv.invoiceCode}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-50">{inv.customerName}</td>
                      <td className="py-3.5 px-4 font-mono text-emerald-600 font-bold">{inv.orderCode}</td>
                      <td className="py-3.5 px-4 font-mono">{inv.invoiceDate}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-50 text-sm">
                        ₹{inv.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-rose-600">
                        ₹{inv.balanceAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => downloadFile(`/finance/invoices/${inv.id}/pdf`, `${inv.invoiceCode}.pdf`, true).catch(e => showToast('error', 'PDF failed', e.message))}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                        >
                          PDF
                        </button>
                        {inv.balanceAmount > 0 && (
                          <button
                            onClick={() => {
                              setSelectedInvoiceForPayment(inv);
                              setPaymentAmount(inv.balanceAmount);
                              setTxnRef(`TXN-${Date.now().toString().slice(-6)}`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-bold text-xs shadow-md shadow-green-600/30 flex items-center gap-1.5 ml-auto"
                          >
                            <DollarSign className="w-3.5 h-3.5" /> Record Payment
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Payments */}
      {activeTab === 'payments' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3.5 px-4">Receipt #</th>
                  <th className="py-3.5 px-4">Amount Paid</th>
                  <th className="py-3.5 px-4">Payment Mode</th>
                  <th className="py-3.5 px-4">Transaction Ref</th>
                  <th className="py-3.5 px-4">Bank Account</th>
                  <th className="py-3.5 px-4">Payment Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300 font-mono">
                {payments.map(pay => (
                  <tr key={pay.id} className="hover:bg-slate-800/50">
                    <td className="py-3.5 px-4 font-bold text-green-600">{pay.paymentCode}</td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600 text-sm">₹{pay.amountPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="py-3.5 px-4 font-sans font-semibold text-slate-50">{pay.paymentMode}</td>
                    <td className="py-3.5 px-4 text-blue-600">{pay.transactionReference}</td>
                    <td className="py-3.5 px-4 font-sans text-slate-400">{pay.bankAccount || 'HDFC Bank - 00921008899'}</td>
                    <td className="py-3.5 px-4 text-slate-400">{pay.paymentDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Customer Financial Ledger */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          {/* Customer Selector Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-emerald-600" />
              <div>
                <label className="text-xs text-slate-400 block font-semibold">Select Customer Account</label>
                <select
                  value={selectedCustomerId}
                  onChange={e => handleCustomerChange(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50 font-bold"
                >
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.companyName} ({c.name} • {c.tier})</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print Statement
            </button>
          </div>

          {customerLedger && (
            <div className="space-y-4">
              {/* Financial KPI Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Total Invoiced (Debit)</span>
                  <div className="text-2xl font-bold text-slate-50 font-mono mt-1">
                    ₹{customerLedger.totalBilled.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Total Payments (Credit)</span>
                  <div className="text-2xl font-bold text-emerald-600 font-mono mt-1">
                    ₹{customerLedger.totalPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Net Outstanding Balance</span>
                  <div className={`text-2xl font-bold font-mono mt-1 ${customerLedger.currentBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    ₹{customerLedger.currentBalance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Ledger Entries Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-50 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    Account Ledger Statement ({customerLedger.customer.companyName})
                  </h3>
                  <span className="text-xs text-slate-400">GSTIN: {customerLedger.customer.taxNumber}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60 font-mono">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Reference #</th>
                        <th className="py-3 px-4">Transaction Details</th>
                        <th className="py-3 px-4 text-right">Debit / Billed (₹)</th>
                        <th className="py-3 px-4 text-right">Credit / Paid (₹)</th>
                        <th className="py-3 px-4 text-right">Running Balance (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300 font-mono">
                      {customerLedger.entries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            No ledger transactions recorded yet for this customer.
                          </td>
                        </tr>
                      ) : (
                        customerLedger.entries.map((entry, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/50">
                            <td className="py-3 px-4 text-slate-400">{entry.date}</td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-sans ${
                                entry.type === 'INVOICE'
                                  ? 'bg-blue-500/20 text-blue-700 border border-blue-500/40'
                                  : 'bg-emerald-500/20 text-emerald-700 border border-emerald-500/40'
                              }`}>
                                {entry.type}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-50">{entry.documentCode}</td>
                            <td className="py-3 px-4 font-sans text-slate-300">{entry.description}</td>
                            <td className="py-3 px-4 text-right font-bold text-slate-50">
                              {entry.debit > 0 ? `₹${entry.debit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-emerald-600">
                              {entry.credit > 0 ? `₹${entry.credit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-amber-600">
                              ₹{entry.balance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Record Payment */}
      <AnimatePresence>
        {selectedInvoiceForPayment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-green-500/50 w-full max-w-md rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-green-600" />
                Record Payment for {selectedInvoiceForPayment.invoiceCode}
              </h3>

              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Amount Received (₹) *</label>
                  <input
                    type="number"
                    required
                    value={paymentAmount}
                    onChange={e => setPaymentAmount(Number(e.target.value))}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-emerald-600 font-bold font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={e => setPaymentMode(e.target.value as any)}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50"
                    >
                      <option value="NEFT">NEFT / RTGS Wire</option>
                      <option value="UPI">UPI / Digital</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="CARD">Corporate Credit Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Transaction Ref #</label>
                    <input
                      type="text"
                      required
                      value={txnRef}
                      onChange={e => setTxnRef(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-50 font-mono"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceForPayment(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-bold shadow-sm"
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
