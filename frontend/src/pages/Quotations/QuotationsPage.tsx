import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileSpreadsheet,
  Plus,
  Search,
  CheckCircle2,
  Copy,
  ArrowRight,
  X,
  FileText,
  Percent,
  TrendingUp,
  Clock,
  ShieldCheck,
  Send,
  Printer,
  Mail,
  Trash2,
  Building2,
  ShoppingBag,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Quotation, Customer, Product } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const QuotationsPage: React.FC = () => {
  const { globalRefreshTrigger, showToast, currentUser } = useApp();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modals state
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [isRevisionModalOpen, setRevisionModalOpen] = useState(false);
  const [isPDFModalOpen, setPDFModalOpen] = useState(false);
  const [selectedQuoteForAction, setSelectedQuoteForAction] = useState<Quotation | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const navigate = useNavigate();

  // Manual Quotation Builder Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [customCustomerEmail, setCustomCustomerEmail] = useState('');
  const [customCustomerPhone, setCustomCustomerPhone] = useState('');
  const [customCustomerAddress, setCustomCustomerAddress] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('30_DAYS_NET');
  const [deliveryTerms, setDeliveryTerms] = useState('FOR_DESTINATION');
  const [warrantyTerms, setWarrantyTerms] = useState('1 Year Standard Manufacturer Warranty with Onsite Support');
  const [builderItems, setBuilderItems] = useState<any[]>([
    {
      productId: '',
      productName: '',
      sku: '',
      quantity: 5,
      unitPrice: 144900,
      discountPercentage: 0,
      taxRate: 18,
    }
  ]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [quotesData, custData, prodData] = await Promise.all([
        api.getQuotations(),
        api.getCustomers(),
        api.getProducts(),
      ]);
      setQuotations(quotesData);
      setCustomers(custData);
      setProducts(prodData);

      if (custData.length > 0 && !selectedCustomerId) {
        setSelectedCustomerId(custData[0].id);
      }
      if (prodData.length > 0 && (!builderItems[0] || !builderItems[0].productId)) {
        setBuilderItems([
          {
            productId: prodData[0].id,
            productName: prodData[0].name,
            sku: prodData[0].sku,
            quantity: 5,
            unitPrice: prodData[0].standardPrice,
            discountPercentage: 0,
            taxRate: prodData[0].taxRate || 18,
          }
        ]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [globalRefreshTrigger]);

  // Quotation Builder calculations
  const handleAddItemRow = () => {
    const defaultProd = products[0] || { id: 'prd-1', name: 'Product', sku: 'SKU-01', standardPrice: 10000, taxRate: 18 };
    setBuilderItems([
      ...builderItems,
      {
        productId: defaultProd.id,
        productName: defaultProd.name,
        sku: defaultProd.sku,
        quantity: 1,
        unitPrice: defaultProd.standardPrice,
        discountPercentage: 0,
        taxRate: defaultProd.taxRate || 18,
      }
    ]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (builderItems.length <= 1) return;
    setBuilderItems(builderItems.filter((_, i) => i !== index));
  };

  const handleProductSelect = (index: number, productId: string) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;
    const updated = [...builderItems];
    updated[index] = {
      ...updated[index],
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      unitPrice: prod.standardPrice,
      taxRate: prod.taxRate || 18,
    };
    setBuilderItems(updated);
  };

  const calculateSubtotal = () => {
    return builderItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  };

  const calculateDiscountTotal = () => {
    return builderItems.reduce((sum, item) => {
      const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
      return sum + discount;
    }, 0);
  };

  const calculateTaxTotal = () => {
    return builderItems.reduce((sum, item) => {
      const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
      const net = gross - discount;
      return sum + (net * (Number(item.taxRate) || 18)) / 100;
    }, 0);
  };

  const calculateGrandTotal = () => {
    return calculateSubtotal() - calculateDiscountTotal() + calculateTaxTotal();
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedCustomer = customers.find(c => c.id === selectedCustomerId);
      const created = await api.createQuotation({
        customerId: selectedCustomerId,
        customerName: selectedCustomer?.companyName || customCustomerName || 'Corporate Client',
        customerEmail: selectedCustomer?.email || customCustomerEmail || 'client@enterprise.com',
        customerPhone: selectedCustomer?.phone || customCustomerPhone || '+91 98000 00000',
        customerAddress: selectedCustomer?.billingAddress || customCustomerAddress || 'Mumbai, India',
        paymentTerms,
        deliveryTerms,
        warrantyTerms,
        createdByUserId: currentUser.id,
        items: builderItems,
      });

      showToast('success', 'Quotation Drafted!', `Quotation ${created.quotationCode}-V1 generated successfully.`);
      setCreateModalOpen(false);
      loadData();

      // Open PDF preview automatically
      setSelectedQuoteForAction(created);
      setPDFModalOpen(true);
    } catch (err: any) {
      showToast('error', 'Quotation Creation Failed', err.message);
    }
  };

  const handleCreateRevision = async () => {
    if (!selectedQuoteForAction) return;
    try {
      const revised = await api.reviseQuotation(selectedQuoteForAction.id, {
        revisionNote: revisionNote || 'Commercial price renegotiated with client.',
        userId: currentUser.id,
      });
      showToast('success', 'Revision Created!', `Quotation ${revised.quotationCode}-V${revised.versionNumber} generated.`);
      setRevisionModalOpen(false);
      setRevisionNote('');
      loadData();
    } catch (err: any) {
      showToast('error', 'Revision Failed', err.message);
    }
  };

  const handleSendEmail = async (quote: Quotation) => {
    try {
      const r: any = await api.sendQuotationEmail(quote.id, currentUser.id);
      if (r.emailed) showToast('success', 'Quotation Emailed!', `PDF quotation emailed to ${quote.customerEmail || quote.customerName}.`);
      else showToast('warning', 'Marked as sent', r.message || 'Email is not set up on the server.');
      loadData();
    } catch (err: any) {
      showToast('error', 'Email Dispatch Failed', err.message);
    }
  };

  const handleAcceptAndConvert = async (quote: Quotation) => {
    try {
      const result = await api.acceptQuotation(quote.id);
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      showToast('success', 'Quotation Accepted & Order Generated!', `Sales Order ${result.order.orderCode} created with live stock check.`);
      loadData();
      navigate(`/sales/orders/${result.order.id}`);
    } catch (err: any) {
      showToast('error', 'Conversion Failed', err.message);
    }
  };

  const handleSubmitApproval = async (quote: Quotation) => {
    try {
      const res = await api.submitQuotationApproval(quote.id);
      if (res.approvalRequired) {
        showToast('warning', 'Approval Required', `Quotation submitted for Manager review.`);
      } else {
        showToast('success', 'Quotation Approved', `Quotation approved and ready for dispatch.`);
      }
      loadData();
    } catch (err: any) {
      showToast('error', 'Approval Failed', err.message);
    }
  };

  const filteredQuotations = quotations.filter(q =>
    q.quotationCode.toLowerCase().includes(search.toLowerCase()) ||
    q.customerName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-amber-600" />
            Quotations & Dynamic Revisions
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Build custom quotations with multi-product selection, discounts, GST calculation, branded PDF generation, and revision audit history (V1 → V2).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/sales/quotations/create')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all"
          >
            <Sparkles className="w-4 h-4" />
            Open Quotation Maker Studio
          </button>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-all"
          >
            <Plus className="w-4 h-4 text-amber-600" />
            Quick Draft Modal
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search Quotation # or Customer..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Quotations List */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3.5 px-4">Quotation # & Version</th>
                <th className="py-3.5 px-4">Customer Name</th>
                <th className="py-3.5 px-4">Items Summary</th>
                <th className="py-3.5 px-4">Total Amount (GST Incl)</th>
                <th className="py-3.5 px-4">Approval</th>
                <th className="py-3.5 px-4">Commercial Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filteredQuotations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No quotations found. Click "Draft New Quotation" to create one.
                  </td>
                </tr>
              ) : (
                filteredQuotations.map(quote => (
                  <tr key={quote.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-50 text-sm">{quote.quotationCode}</span>
                        <span className="text-[11px] font-mono bg-amber-500/20 text-amber-700 px-1.5 py-0.5 rounded border border-amber-500/40 font-bold">
                          V{quote.versionNumber}
                        </span>
                        {!quote.isActiveVersion && (
                          <span className="text-[10px] text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded uppercase font-medium">Archived</span>
                        )}
                      </div>
                      <div className="text-slate-500 text-[11px] mt-0.5 font-mono">Date: {quote.quotationDate}</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-200">
                      <div className="font-semibold text-slate-50">{quote.customerName}</div>
                      <div className="text-slate-400 text-[11px]">{quote.customerEmail || 'client@enterprise.com'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-300">
                        {quote.items.length} Products Quoted ({quote.items.map(it => it.productName.split(' ')[0]).slice(0, 2).join(', ')}...)
                      </div>
                      {quote.discountTotal > 0 && (
                        <div className="text-emerald-600 font-mono text-[11px]">Disc: -₹{quote.discountTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 text-sm">
                      ₹{quote.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={quote.approvalStatus} size="sm" />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={quote.commercialStatus} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        {/* View Branded PDF */}
                        <button
                          onClick={() => {
                            setSelectedQuoteForAction(quote);
                            setPDFModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                          title="Preview Official PDF Quote"
                        >
                          <FileText className="w-3.5 h-3.5 text-amber-600" /> PDF View
                        </button>

                        {/* Send Email */}
                        {quote.isActiveVersion && (
                          <button
                            onClick={() => handleSendEmail(quote)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-700 text-xs font-semibold flex items-center gap-1"
                            title="Send PDF to Lead / Customer via Email"
                          >
                            <Send className="w-3.5 h-3.5" /> Send
                          </button>
                        )}

                        {/* Convert to Sales Order */}
                        {quote.isActiveVersion && quote.commercialStatus !== 'ACCEPTED' && (
                          <button
                            onClick={() => handleAcceptAndConvert(quote)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow-md shadow-emerald-600/30 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Convert to Order
                          </button>
                        )}

                        {/* Create Revision V2 */}
                        {quote.isActiveVersion && quote.commercialStatus !== 'ACCEPTED' && (
                          <button
                            onClick={() => {
                              setSelectedQuoteForAction(quote);
                              setRevisionModalOpen(true);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-50 text-xs"
                            title="Revise & Clone to V2"
                          >
                            <Copy className="w-3.5 h-3.5" />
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

      {/* Modal 1: Interactive Manual Quotation Builder */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-amber-500/50 w-full max-w-4xl rounded-xl shadow-sm overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-850">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-50">Manual Quotation Builder</h3>
                    <p className="text-xs text-slate-400">Select customer, pick products from catalog, configure prices & discounts.</p>
                  </div>
                </div>
                <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-50 p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateQuotation} className="p-6 space-y-5 overflow-y-auto flex-1">
                {/* Customer Section */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Select Customer / Lead *</label>
                    <select
                      value={selectedCustomerId}
                      onChange={e => setSelectedCustomerId(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
                    >
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>{c.companyName} ({c.name} • {c.tier})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Payment Terms</label>
                    <select
                      value={paymentTerms}
                      onChange={e => setPaymentTerms(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
                    >
                      <option value="30_DAYS_NET">30 Days Net</option>
                      <option value="100_PERCENT_ADVANCE">100% Advance Wire Transfer</option>
                      <option value="50_ADVANCE_50_ON_DISPATCH">50% Advance / 50% On Dispatch</option>
                      <option value="45_DAYS_NET">45 Days Net</option>
                    </select>
                  </div>
                </div>

                {/* Product Line Items Grid */}
                <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-amber-600" />
                        Quotation Line Items ({builderItems.length})
                      </span>
                      <span className="text-[11px] text-slate-500">Pick from 20+ Mobiles, Laptops, Headphones, or Power Banks.</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddItemRow}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-700 hover:bg-emerald-700/30 text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Product Row
                    </button>
                  </div>

                  <div className="space-y-2">
                    {builderItems.map((item, idx) => {
                      const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                      const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
                      const tax = ((gross - discount) * (Number(item.taxRate) || 18)) / 100;
                      const lineTotal = gross - discount + tax;

                      return (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-900 p-3 rounded-xl border border-slate-800">
                          <div className="col-span-4">
                            <label className="text-[10px] text-slate-400 block mb-0.5">Product SKU & Name</label>
                            <select
                              value={item.productId}
                              onChange={e => handleProductSelect(idx, e.target.value)}
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-50 font-medium"
                            >
                              {products.map(p => (
                                <option key={p.id} value={p.id}>[{p.category}] {p.name}</option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-2">
                            <label className="text-[10px] text-slate-400 block mb-0.5">Unit Price (₹)</label>
                            <input
                              type="number"
                              value={item.unitPrice}
                              onChange={e => {
                                const updated = [...builderItems];
                                updated[idx].unitPrice = Number(e.target.value);
                                setBuilderItems(updated);
                              }}
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-50 font-mono"
                            />
                          </div>

                          <div className="col-span-1">
                            <label className="text-[10px] text-slate-400 block mb-0.5">Qty</label>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={e => {
                                const updated = [...builderItems];
                                updated[idx].quantity = Number(e.target.value);
                                setBuilderItems(updated);
                              }}
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-50 font-mono text-center"
                            />
                          </div>

                          <div className="col-span-2">
                            <label className="text-[10px] text-slate-400 block mb-0.5">Discount %</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={item.discountPercentage}
                              onChange={e => {
                                const updated = [...builderItems];
                                updated[idx].discountPercentage = Number(e.target.value);
                                setBuilderItems(updated);
                              }}
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-amber-700 font-mono text-center"
                            />
                          </div>

                          <div className="col-span-2 text-right">
                            <label className="text-[10px] text-slate-400 block mb-0.5">Line Total (Tax Incl)</label>
                            <span className="font-mono font-bold text-emerald-600 text-xs block py-1.5">
                              ₹{lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                          </div>

                          <div className="col-span-1 text-right mt-3">
                            <button
                              type="button"
                              onClick={() => handleRemoveItemRow(idx)}
                              disabled={builderItems.length <= 1}
                              className="text-slate-500 hover:text-rose-600 p-1 disabled:opacity-20"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Summary & Calculations Footer */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Warranty & Service Terms</label>
                    <textarea
                      rows={2}
                      value={warrantyTerms}
                      onChange={e => setWarrantyTerms(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-slate-50"
                    />
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Gross Subtotal:</span>
                      <span className="font-mono text-slate-50 font-bold">₹{calculateSubtotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-amber-600">
                      <span>Total Corporate Discount:</span>
                      <span className="font-mono font-bold">-₹{calculateDiscountTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>GST Tax (18%):</span>
                      <span className="font-mono font-bold text-slate-50">₹{calculateTaxTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-800 text-sm font-bold text-emerald-600">
                      <span>Final Quotation Value:</span>
                      <span className="font-mono">₹{calculateGrandTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4" /> Save & Generate Quotation
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal 2: Official Branded Printable PDF Quotation View */}
      <AnimatePresence>
        {isPDFModalOpen && selectedQuoteForAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white text-slate-900 w-full max-w-3xl rounded-xl shadow-sm overflow-hidden my-8"
            >
              {/* Header Action Bar */}
              <div className="bg-slate-900 text-slate-50 px-6 py-3.5 flex items-center justify-between no-print">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-600" />
                  <span className="font-bold text-sm">Official Commercial Quotation ({selectedQuoteForAction.quotationCode}-V{selectedQuoteForAction.versionNumber})</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => selectedQuoteForAction && downloadFile(`/quotations/${selectedQuoteForAction.id}/pdf`, `${selectedQuoteForAction.quotationCode}.pdf`, true).catch(e => showToast('error', 'PDF failed', e.message))}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                  </button>
                  <button
                    onClick={() => {
                      handleSendEmail(selectedQuoteForAction);
                      setPDFModalOpen(false);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
                  >
                    <Mail className="w-3.5 h-3.5" /> Send PDF to Customer Email
                  </button>
                  <button onClick={() => setPDFModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-50">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Printable Formal Document Content */}
              <div className="p-8 space-y-6 print:p-0">
                {/* Company Header */}
                <div className="flex justify-between items-start border-b pb-6">
                  <div>
                    <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">QUANTUM ERP TECH SOLUTIONS</h2>
                    <p className="text-xs text-slate-600 mt-1">Enterprise Hardware & IT Infrastructure Provider</p>
                    <p className="text-xs text-slate-600">Plot 108, Andheri East, Mumbai, Maharashtra 400093 • GSTIN: 27AABCA9999Z1Z5</p>
                    <p className="text-xs text-slate-600">Email: sales@quantumerp.com • Tel: +91 (22) 6700-1122</p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold uppercase text-amber-700 bg-amber-50 px-3 py-1 rounded border border-amber-200 inline-block">
                      Commercial Quotation
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-2 font-mono">{selectedQuoteForAction.quotationCode}</div>
                    <div className="text-xs text-slate-600">Version: <strong>V{selectedQuoteForAction.versionNumber}</strong></div>
                    <div className="text-xs text-slate-600">Date: {selectedQuoteForAction.quotationDate}</div>
                    <div className="text-xs text-slate-600">Valid Until: {selectedQuoteForAction.validityDate}</div>
                  </div>
                </div>

                {/* Customer Bill-To Information */}
                <div className="grid grid-cols-2 gap-6 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-500 uppercase block mb-1">Quotation Prepared For:</span>
                    <div className="font-bold text-sm text-slate-900">{selectedQuoteForAction.customerName}</div>
                    <div className="text-slate-700 mt-0.5">{selectedQuoteForAction.customerAddress || 'Enterprise Headquarters'}</div>
                    <div className="text-slate-700">Email: {selectedQuoteForAction.customerEmail || 'procurement@client.com'}</div>
                    <div className="text-slate-700">Phone: {selectedQuoteForAction.customerPhone || '+91 98200 00000'}</div>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500 uppercase block mb-1">Commercial Parameters:</span>
                    <div className="text-slate-800">Payment Terms: <strong>{selectedQuoteForAction.paymentTerms}</strong></div>
                    <div className="text-slate-800">Delivery Terms: <strong>{selectedQuoteForAction.deliveryTerms}</strong></div>
                    <div className="text-slate-800">Warranty: <strong>{selectedQuoteForAction.warrantyTerms}</strong></div>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-slate-100 text-slate-800 font-bold">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Product Description & SKU</th>
                      <th className="py-2.5 px-3 text-center">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                      <th className="py-2.5 px-3 text-right">Disc %</th>
                      <th className="py-2.5 px-3 text-right">Tax (18%)</th>
                      <th className="py-2.5 px-3 text-right">Line Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedQuoteForAction.items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{it.productName}</div>
                          <div className="text-slate-500 text-[11px] font-mono">{it.sku}</div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold font-mono">{it.quantity}</td>
                        <td className="py-3 px-3 text-right font-mono">₹{it.unitPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                        <td className="py-3 px-3 text-right font-mono text-amber-700">{it.discountPercentage}%</td>
                        <td className="py-3 px-3 text-right font-mono">₹{it.taxAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">₹{it.lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Total Summary Breakdown */}
                <div className="flex justify-end pt-2">
                  <div className="w-72 space-y-2 text-xs border-t-2 border-slate-900 pt-3">
                    <div className="flex justify-between text-slate-700">
                      <span>Gross Amount:</span>
                      <span className="font-mono">₹{selectedQuoteForAction.subtotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    {selectedQuoteForAction.discountTotal > 0 && (
                      <div className="flex justify-between text-amber-700 font-semibold">
                        <span>Enterprise Discount:</span>
                        <span className="font-mono">-₹{selectedQuoteForAction.discountTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-700">
                      <span>CGST (9%) + SGST (9%):</span>
                      <span className="font-mono">₹{selectedQuoteForAction.taxTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-base font-semibold border-t pt-2 text-slate-900">
                      <span>Total Amount (INR):</span>
                      <span className="font-mono text-emerald-700">₹{selectedQuoteForAction.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>

                {/* Signatures & Terms */}
                <div className="pt-8 border-t text-[11px] text-slate-600 grid grid-cols-2 gap-8">
                  <div>
                    <span className="font-bold text-slate-900 block mb-1">Terms & Conditions:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Prices valid for 30 days from quotation issue date.</li>
                      <li>Delivery within 5-7 business days from formal purchase order receipt.</li>
                      <li>Subject to Mumbai Jurisdiction.</li>
                    </ul>
                  </div>
                  <div className="text-right">
                    <div className="h-12 flex items-end justify-end">
                      <span className="font-signature font-bold text-sm text-slate-800">[Authorized Signature]</span>
                    </div>
                    <span className="font-bold text-slate-900 block mt-1">For QUANTUM ERP TECH SOLUTIONS</span>
                    <span className="text-slate-500">Commercial Operations Manager</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal 3: Revision Modal */}
      <AnimatePresence>
        {isRevisionModalOpen && selectedQuoteForAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-amber-500/50 w-full max-w-lg rounded-xl shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                <Copy className="w-5 h-5 text-amber-600" />
                Create Quotation Revision V{selectedQuoteForAction.versionNumber + 1}
              </h3>
              <p className="text-xs text-slate-400">Locks version V{selectedQuoteForAction.versionNumber} in audit history and increments active version.</p>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Revision Note *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Additional 5% discount applied after client pricing meeting..."
                  value={revisionNote}
                  onChange={e => setRevisionNote(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRevisionModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateRevision}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  Confirm Revision
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
