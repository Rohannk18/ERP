import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquareQuote, Plus, Search, Calendar, FileText, ArrowRight, X, Trash2, Box } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Enquiry, Customer, Product, Warehouse } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const EnquiriesPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const navigate = useNavigate();

  // New Enquiry Form State
  const [customerId, setCustomerId] = useState('');
  const [requiredDeliveryDate, setRequiredDeliveryDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [items, setItems] = useState<any[]>([
    { productId: '', productName: '', customDescription: '', specifications: '', quantity: 10, unit: 'NOS', targetWarehouseId: '' }
  ]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [enqData, custData, prodData, whData] = await Promise.all([
        api.getEnquiries(),
        api.getCustomers(),
        api.getProducts(),
        api.getWarehouses(),
      ]);
      setEnquiries(enqData);
      setCustomers(custData);
      setProducts(prodData);
      setWarehouses(whData);
      if (custData.length > 0) setCustomerId(custData[0].id);
      if (whData.length > 0 && items[0]) {
        items[0].targetWarehouseId = whData[0].id;
      }
      if (prodData.length > 0 && items[0]) {
        items[0].productId = prodData[0].id;
        items[0].productName = prodData[0].name;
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

  const handleAddItemRow = () => {
    setItems([
      ...items,
      {
        productId: products[0]?.id || '',
        productName: products[0]?.name || '',
        customDescription: '',
        specifications: '',
        quantity: 5,
        unit: 'NOS',
        targetWarehouseId: warehouses[0]?.id || '',
      }
    ]);
  };

  const handleRemoveItemRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleProductSelect = (idx: number, pId: string) => {
    const selectedProd = products.find(p => p.id === pId);
    const updated = [...items];
    updated[idx].productId = pId;
    updated[idx].productName = selectedProd?.name || '';
    updated[idx].unit = selectedProd?.uom || 'NOS';
    setItems(updated);
  };

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createEnquiry({
        customerId,
        assignedUserId: 'usr-2',
        enquiryDate: new Date().toISOString().split('T')[0],
        requiredDeliveryDate: requiredDeliveryDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        remarks,
        items,
      });

      showToast('success', 'Enquiry Created', `Enquiry ${created.enquiryCode} registered.`);
      setCreateModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast('error', 'Failed to create enquiry', err.message);
    }
  };

  const handleCreateQuotationFromEnquiry = (enquiry: Enquiry) => {
    // Generate quotation directly
    api.createQuotation({
      customerId: enquiry.customerId,
      enquiryId: enquiry.id,
      createdByUserId: 'usr-2',
      items: enquiry.items.map((it, idx) => {
        const prod = products.find(p => p.id === it.productId);
        return {
          id: `qt-item-gen-${idx}`,
          productId: it.productId || products[0].id,
          productName: it.productName || prod?.name || 'Standard Product',
          sku: prod?.sku || 'SKU-001',
          description: it.customDescription || prod?.description || '',
          quantity: it.quantity,
          unitPrice: prod?.standardPrice || 25000,
          discountPercentage: 0,
          discountAmount: 0,
          taxRate: prod?.taxRate || 18,
          taxAmount: ((it.quantity * (prod?.standardPrice || 25000)) * 18) / 100,
          lineTotal: (it.quantity * (prod?.standardPrice || 25000)) * 1.18,
        };
      })
    }).then(newQuote => {
      showToast('success', 'Quotation Generated', `Quotation ${newQuote.quotationCode}-V1 drafted from ${enquiry.enquiryCode}.`);
      navigate('/sales/quotations');
    }).catch(err => {
      showToast('error', 'Quotation generation failed', err.message);
    });
  };

  const filteredEnquiries = enquiries.filter(e =>
    e.enquiryCode.toLowerCase().includes(search.toLowerCase()) ||
    e.customerName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <MessageSquareQuote className="w-6 h-6 text-purple-400" />
            Enquiry Management
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Capture detailed technical requirements & RFQs with multi-line product specifications.
          </p>
        </div>

        <button
          onClick={() => setCreateModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow-lg shadow-purple-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          Create Formal Enquiry
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Enquiry # or Customer Name..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>
      </div>

      {/* Enquiries Registry Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3.5 px-4">Enquiry #</th>
                <th className="py-3.5 px-4">Customer Name</th>
                <th className="py-3.5 px-4">Required Delivery</th>
                <th className="py-3.5 px-4">Requested Line Items</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filteredEnquiries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No enquiries found.
                  </td>
                </tr>
              ) : (
                filteredEnquiries.map(enq => (
                  <tr key={enq.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-400">{enq.enquiryCode}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white text-sm">{enq.customerName}</div>
                      <div className="text-slate-500 text-[11px]">Assigned: Sales Rep</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-300 flex items-center gap-1.5 mt-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {enq.requiredDeliveryDate}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        {enq.items.map((it, i) => (
                          <div key={i} className="text-slate-300 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                            <strong>{it.quantity} {it.unit}</strong> - {it.productName || it.customDescription}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={enq.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {enq.status !== 'CONVERTED' && (
                        <button
                          onClick={() => handleCreateQuotationFromEnquiry(enq)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-semibold text-xs transition-all flex items-center gap-1.5 ml-auto"
                        >
                          Generate Quotation <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create Multi-item Enquiry */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-700 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-850">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-purple-400" />
                  Create Customer Enquiry (RFQ)
                </h3>
                <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-white p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateEnquiry} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Select Customer *</label>
                    <select
                      value={customerId}
                      onChange={e => setCustomerId(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    >
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>{c.companyName} ({c.name})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Required Delivery Date *</label>
                    <input
                      type="date"
                      required
                      value={requiredDeliveryDate}
                      onChange={e => setRequiredDeliveryDate(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                {/* Dynamic Line Items Table */}
                <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Box className="w-4 h-4 text-purple-400" />
                      Requirement Line Items
                    </span>
                    <button
                      type="button"
                      onClick={handleAddItemRow}
                      className="px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-300 text-xs font-semibold flex items-center gap-1 hover:bg-purple-500/30"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Row
                    </button>
                  </div>

                  {items.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                      <div className="col-span-4">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Product</label>
                        <select
                          value={row.productId}
                          onChange={e => handleProductSelect(idx, e.target.value)}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                        >
                          {products.map(p => (
                            <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Qty</label>
                        <input
                          type="number"
                          min="1"
                          value={row.quantity}
                          onChange={e => {
                            const updated = [...items];
                            updated[idx].quantity = Number(e.target.value);
                            setItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Unit</label>
                        <input
                          type="text"
                          value={row.unit}
                          onChange={e => {
                            const updated = [...items];
                            updated[idx].unit = e.target.value;
                            setItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>

                      <div className="col-span-3">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Target Warehouse</label>
                        <select
                          value={row.targetWarehouseId}
                          onChange={e => {
                            const updated = [...items];
                            updated[idx].targetWarehouseId = e.target.value;
                            setItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                        >
                          {warehouses.map(w => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-1 text-right mt-3">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          disabled={items.length <= 1}
                          className="text-slate-500 hover:text-rose-400 p-1 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Commercial Remarks / Scope of Delivery</label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    placeholder="Include specific delivery terms, client requirements..."
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-lg shadow-purple-600/30"
                  >
                    Submit Enquiry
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
