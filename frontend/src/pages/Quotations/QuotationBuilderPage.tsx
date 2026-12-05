import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileSpreadsheet,
  Plus,
  Search,
  CheckCircle2,
  Trash2,
  ArrowLeft,
  Send,
  Printer,
  Sparkles,
  Smartphone,
  Laptop,
  Headphones,
  BatteryCharging,
  DollarSign,
  Building2,
  User,
  Percent,
  Check,
  AlertCircle,
  FileText,
  Boxes,
  CreditCard,
  HelpCircle,
  Mail
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Lead, Customer, Product, ProductMatrixItem } from '../../types';

export const QuotationBuilderPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast, currentUser } = useApp();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [productsMatrix, setProductsMatrix] = useState<ProductMatrixItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Selection & Form State
  const [selectedLeadId, setSelectedLeadId] = useState<string>(searchParams.get('leadId') || '');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  
  const [customerName, setCustomerName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  
  const [paymentTerms, setPaymentTerms] = useState('30_DAYS_NET');
  const [deliveryTerms, setDeliveryTerms] = useState('FOR_DESTINATION');
  const [warrantyTerms, setWarrantyTerms] = useState('1 Year Comprehensive Manufacturer Warranty with Onsite Support');
  
  // Advance Payment State
  const [hasAdvancePayment, setHasAdvancePayment] = useState(false);
  const [advancePaymentAmount, setAdvancePaymentAmount] = useState<number>(0);
  const [advancePaymentMode, setAdvancePaymentMode] = useState<any>('NEFT');
  const [advanceTxnRef, setAdvanceTxnRef] = useState(`TXN-ADV-${Date.now().toString().slice(-6)}`);

  // Selected Quote Line Items
  const [quoteItems, setQuoteItems] = useState<any[]>([]);

  // Product Catalog Filter State
  const [catalogCategory, setCatalogCategory] = useState<string>('ALL');
  const [catalogSearch, setCatalogSearch] = useState<string>('');

  // PDF Preview State
  const [isPDFPreviewOpen, setPDFPreviewOpen] = useState(false);
  const [savedQuotation, setSavedQuotation] = useState<any>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [leadsData, custData, matrixData] = await Promise.all([
          api.getLeads(),
          api.getCustomers(),
          api.getInventoryMatrix(),
        ]);
        setLeads(leadsData);
        setCustomers(custData);
        setProductsMatrix(matrixData);

        // Pre-fill if leadId param provided
        const prefillLeadId = searchParams.get('leadId');
        if (prefillLeadId) {
          const lead = leadsData.find(l => l.id === prefillLeadId);
          if (lead) {
            setSelectedLeadId(lead.id);
            setCustomerName(lead.companyName);
            setContactPerson(lead.contactPerson);
            setCustomerEmail(lead.email);
            setCustomerPhone(lead.phone);
            setCustomerAddress(lead.address);
          }
        } else if (!selectedCustomerId && custData.length > 0) {
          setSelectedCustomerId(custData[0].id);
          const c = custData[0];
          setCustomerName(c.companyName);
          setContactPerson(c.name);
          setCustomerEmail(c.email);
          setCustomerPhone(c.phone);
          setCustomerAddress(c.billingAddress);
        }

        // Add initial default items from catalog if empty
        if (matrixData.length >= 2 && quoteItems.length === 0) {
          const p1 = matrixData[0].product;
          const p2 = matrixData[1].product;
          setQuoteItems([
            {
              productId: p1.id,
              productName: p1.name,
              sku: p1.sku,
              quantity: 2,
              unitPrice: p1.standardPrice,
              costPrice: p1.costPrice,
              discountPercentage: 0,
              taxRate: p1.taxRate || 18,
            },
            {
              productId: p2.id,
              productName: p2.name,
              sku: p2.sku,
              quantity: 5,
              unitPrice: p2.standardPrice,
              costPrice: p2.costPrice,
              discountPercentage: 5,
              taxRate: p2.taxRate || 18,
            }
          ]);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [searchParams]);

  const handleLeadSelect = (leadId: string) => {
    setSelectedLeadId(leadId);
    if (!leadId) return;
    const lead = leads.find(l => l.id === leadId);
    if (lead) {
      setCustomerName(lead.companyName);
      setContactPerson(lead.contactPerson);
      setCustomerEmail(lead.email);
      setCustomerPhone(lead.phone);
      setCustomerAddress(lead.address);

      // Check if existing customer matches
      const matchedCust = customers.find(c => c.companyName.toLowerCase() === lead.companyName.toLowerCase());
      if (matchedCust) setSelectedCustomerId(matchedCust.id);
      else setSelectedCustomerId('');
    }
  };

  const handleCustomerSelect = (custId: string) => {
    setSelectedCustomerId(custId);
    setSelectedLeadId('');
    if (!custId) return;
    const cust = customers.find(c => c.id === custId);
    if (cust) {
      setCustomerName(cust.companyName);
      setContactPerson(cust.name);
      setCustomerEmail(cust.email);
      setCustomerPhone(cust.phone);
      setCustomerAddress(cust.billingAddress);
    }
  };

  // Add Product from Catalog Grid
  const handleAddProductToQuote = (product: Product) => {
    const existingIndex = quoteItems.findIndex(it => it.productId === product.id);
    if (existingIndex > -1) {
      const updated = [...quoteItems];
      updated[existingIndex].quantity += 1;
      setQuoteItems(updated);
      showToast('info', 'Quantity Updated', `Increased quantity for ${product.name}`);
    } else {
      setQuoteItems([
        ...quoteItems,
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          quantity: 1,
          unitPrice: product.standardPrice,
          costPrice: product.costPrice,
          discountPercentage: 0,
          taxRate: product.taxRate || 18,
        }
      ]);
      showToast('success', 'Product Added', `Added ${product.name} to quotation draft.`);
    }
  };

  const handleRemoveItem = (index: number) => {
    setQuoteItems(quoteItems.filter((_, i) => i !== index));
  };

  // Financial Calculations
  const calculateGrossTotal = () => {
    return quoteItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  };

  const calculateDiscountTotal = () => {
    return quoteItems.reduce((sum, item) => {
      const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
      return sum + discount;
    }, 0);
  };

  const calculateTaxableTotal = () => {
    return calculateGrossTotal() - calculateDiscountTotal();
  };

  const calculateTaxTotal = () => {
    return quoteItems.reduce((sum, item) => {
      const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
      const net = gross - discount;
      return sum + (net * (Number(item.taxRate) || 18)) / 100;
    }, 0);
  };

  const calculateGrandTotal = () => {
    return calculateTaxableTotal() + calculateTaxTotal();
  };

  const calculateTotalCost = () => {
    return quoteItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.costPrice) || 0), 0);
  };

  const calculateGrossProfit = () => {
    const revenue = calculateTaxableTotal();
    const cost = calculateTotalCost();
    return revenue - cost;
  };

  const calculateMarginPercentage = () => {
    const revenue = calculateTaxableTotal();
    if (revenue === 0) return 0;
    return Math.round((calculateGrossProfit() / revenue) * 100);
  };

  // Submit Quotation
  const handleSaveQuotation = async (sendEmailDirectly: boolean = false) => {
    if (quoteItems.length === 0) {
      showToast('error', 'No Items Selected', 'Please add at least one product to the quotation.');
      return;
    }
    if (!customerName) {
      showToast('error', 'Customer Required', 'Please select or enter the customer company name.');
      return;
    }

    try {
      const quotePayload = {
        customerId: selectedCustomerId || `cust-temp-${Date.now()}`,
        customerName,
        customerEmail,
        customerPhone,
        customerAddress,
        leadId: selectedLeadId || undefined,
        createdByUserId: currentUser.id,
        paymentTerms,
        deliveryTerms,
        warrantyTerms,
        items: quoteItems,
      };

      const created = await api.createQuotation(quotePayload);
      setSavedQuotation(created);

      if (sendEmailDirectly) {
        await api.sendQuotationEmail(created.id, currentUser.id);
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        showToast('success', 'Quotation Created & Sent to Lead!', `Quotation ${created.quotationCode}-V1 emailed to ${customerEmail || customerName}.`);
      } else {
        showToast('success', 'Quotation Saved!', `Quotation ${created.quotationCode}-V1 generated successfully.`);
      }

      setPDFPreviewOpen(true);
    } catch (err: any) {
      showToast('error', 'Quotation Creation Failed', err.message);
    }
  };

  const handleConvertQuotationToOrder = async () => {
    if (!savedQuotation) return;
    try {
      const res = await api.acceptQuotation(savedQuotation.id, {
        advancePaymentAmount: hasAdvancePayment ? advancePaymentAmount : 0,
        paymentMode: advancePaymentMode,
        transactionReference: advanceTxnRef,
      });
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
      showToast('success', 'Quotation Converted to Sales Order!', `Sales Order ${res.order.orderCode} generated.${hasAdvancePayment && advancePaymentAmount > 0 ? ' Advance payment credited to accounts!' : ''}`);
      navigate(`/sales/orders/${res.order.id}`);
    } catch (err: any) {
      showToast('error', 'Conversion Failed', err.message);
    }
  };

  // Catalog Filters
  const categories = ['ALL', 'Mobiles', 'Laptops', 'Headphones', 'Power Banks'];
  const filteredCatalog = productsMatrix.filter(item => {
    const matchesCategory = catalogCategory === 'ALL' || item.product.category.toLowerCase() === catalogCategory.toLowerCase();
    const matchesSearch =
      item.product.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      item.product.sku.toLowerCase().includes(catalogSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const selectedLead = leads.find(l => l.id === selectedLeadId);

  return (
    <div className="space-y-6 pb-16">
      {/* Top Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/sales/quotations')}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
              <FileSpreadsheet className="w-6 h-6 text-amber-600" />
              Manual Quotation Maker Studio
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Select a customer or lead requirement, browse & add products from catalog, configure prices, and generate official branded PDF quotations.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleSaveQuotation(false)}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 flex items-center gap-2"
          >
            <FileText className="w-4 h-4 text-amber-600" /> Save Draft Quote
          </button>

          <button
            type="button"
            onClick={() => handleSaveQuotation(true)}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-2 animate-pulse"
          >
            <Send className="w-4 h-4" /> Save & Send PDF to Customer Email
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column (4 cols): Lead & Customer Context */}
        <div className="lg:col-span-4 space-y-4">
          {/* Lead Selector Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
                <User className="w-4 h-4 text-amber-600" />
                1. Link Lead or Existing Customer
              </h3>
              <span className="text-[10px] text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded font-mono">Step 1</span>
            </div>

            {/* Select Lead */}
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Select from Inbound Leads</label>
              <select
                value={selectedLeadId}
                onChange={e => handleLeadSelect(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
              >
                <option value="">-- Or Select Lead Opportunity --</option>
                {leads.map(l => (
                  <option key={l.id} value={l.id}>
                    [{l.leadCode}] {l.companyName} ({l.contactPerson} • Exp: ₹{(l.expectedValue / 100000).toFixed(1)}L)
                  </option>
                ))}
              </select>
            </div>

            {/* Display Lead's Specific Requirement if selected */}
            {selectedLead && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Lead's Specific Requirement:
                  </span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-700 px-1.5 py-0.5 rounded font-mono">{selectedLead.leadCode}</span>
                </div>
                <p className="text-xs text-slate-200 italic leading-relaxed">
                  "{selectedLead.requirementSummary}"
                </p>
                <div className="text-[11px] text-slate-400 font-mono">
                  Source: {selectedLead.leadSource} • Expected Budget: <strong>₹{selectedLead.expectedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
                </div>
              </div>
            )}

            {/* Select Existing Customer */}
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Or Select Existing Customer Account</label>
              <select
                value={selectedCustomerId}
                onChange={e => handleCustomerSelect(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-amber-500"
              >
                <option value="">-- Pick Registered Customer --</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.name} • {c.tier})
                  </option>
                ))}
              </select>
            </div>

            {/* Customer Details Form */}
            <div className="pt-2 border-t border-slate-800 space-y-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">Company Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="e.g. Titan Enterprise Tech Ltd"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">Contact Person</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={e => setContactPerson(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">Phone #</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={e => setCustomerPhone(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">Email (For PDF Dispatch) *</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={e => setCustomerEmail(e.target.value)}
                  placeholder="procurement@client.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">Billing & Delivery Address</label>
                <textarea
                  rows={2}
                  value={customerAddress}
                  onChange={e => setCustomerAddress(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-slate-50"
                />
              </div>
            </div>
          </div>

          {/* Terms & Commercial Parameters */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
            <h3 className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              Commercial & Warranty Terms
            </h3>

            <div>
              <label className="text-[11px] text-slate-400 block mb-0.5">Payment Terms</label>
              <select
                value={paymentTerms}
                onChange={e => setPaymentTerms(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
              >
                <option value="30_DAYS_NET">30 Days Net</option>
                <option value="100_PERCENT_ADVANCE">100% Advance Wire Transfer</option>
                <option value="50_ADVANCE_50_ON_DISPATCH">50% Advance / 50% On Dispatch</option>
                <option value="45_DAYS_NET">45 Days Net</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-0.5">Delivery Terms</label>
              <select
                value={deliveryTerms}
                onChange={e => setDeliveryTerms(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-50"
              >
                <option value="FOR_DESTINATION">Free Door Delivery (F.O.R Destination)</option>
                <option value="EX_WAREHOUSE">Ex-Warehouse Mumbai</option>
                <option value="COURIER_PAID">Express Air Freight Included</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-0.5">Warranty & Service SLA</label>
              <textarea
                rows={2}
                value={warrantyTerms}
                onChange={e => setWarrantyTerms(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-slate-50"
              />
            </div>

            {/* Advance Payment Section */}
            <div className="pt-3 border-t border-slate-800 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasAdvancePayment}
                  onChange={e => {
                    setHasAdvancePayment(e.target.checked);
                    if (e.target.checked && advancePaymentAmount === 0) {
                      setAdvancePaymentAmount(Math.round(calculateGrandTotal() * 0.5));
                    }
                  }}
                  className="w-4 h-4 rounded text-emerald-500"
                />
                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" /> Advance Payment Received from Lead
                </span>
              </label>

              {hasAdvancePayment && (
                <div className="p-3 bg-slate-950/80 rounded-xl border border-emerald-500/30 space-y-2.5">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">Advance Amount Paid (₹) *</label>
                    <input
                      type="number"
                      value={advancePaymentAmount}
                      onChange={e => setAdvancePaymentAmount(Number(e.target.value))}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1 text-xs text-emerald-600 font-bold font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Payment Mode</label>
                      <select
                        value={advancePaymentMode}
                        onChange={e => setAdvancePaymentMode(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50"
                      >
                        <option value="NEFT">NEFT / RTGS Wire</option>
                        <option value="UPI">UPI / Digital</option>
                        <option value="CHEQUE">Cheque</option>
                        <option value="CARD">Credit Card</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Transaction Ref #</label>
                      <input
                        type="text"
                        value={advanceTxnRef}
                        onChange={e => setAdvanceTxnRef(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50 font-mono"
                      />
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 block">
                    ✨ Will automatically post a <strong>Payment Credit</strong> in Accounts & Customer Ledger upon order creation.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (8 cols): Product Picker & Live Items Grid */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Section A: Interactive Product Catalog Picker */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-emerald-600" />
                  2. Select Products from Inventory Catalog (20 Items)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Click any product to add to your custom quotation line items.</p>
              </div>

              {/* Category Filter */}
              <div className="flex gap-1.5 flex-wrap">
                {categories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogCategory(cat)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      catalogCategory === cat
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Catalog Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search Mobiles, Laptops, Headphones, Power Banks by name or SKU..."
                value={catalogSearch}
                onChange={e => setCatalogSearch(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Catalog Grid Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
              {filteredCatalog.map(({ product, stockInfo }) => (
                <div
                  key={product.id}
                  onClick={() => handleAddProductToQuote(product)}
                  className="p-3 bg-slate-850 hover:bg-slate-800 border border-slate-750 hover:border-emerald-500/50 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-50 text-xs truncate group-hover:text-emerald-600 transition-colors">
                        {product.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px]">
                      <span className="font-mono text-slate-400">{product.sku}</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-emerald-600 font-mono font-bold">
                        ₹{product.standardPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                      <span>Available: <strong className="text-slate-300 font-mono">{stockInfo.totalAvailable} units</strong></span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="p-2 rounded-lg bg-emerald-600/20 group-hover:bg-emerald-500 text-emerald-600 group-hover:text-slate-950 transition-all font-bold text-xs"
                    title="Add to Quote"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Section B: Configured Quotation Line Items Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                3. Configured Quotation Line Items ({quoteItems.length})
              </h3>
              <span className="text-xs text-slate-400">Modify Quantity, Unit Price, or Discount % live</span>
            </div>

            {quoteItems.length === 0 ? (
              <div className="py-12 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
                No products added yet. Click on products from the catalog above to add them to this quotation.
              </div>
            ) : (
              <div className="space-y-3">
                {quoteItems.map((item, idx) => {
                  const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                  const discount = (gross * (Number(item.discountPercentage) || 0)) / 100;
                  const tax = ((gross - discount) * (Number(item.taxRate) || 18)) / 100;
                  const lineTotal = gross - discount + tax;

                  return (
                    <div key={idx} className="p-3.5 bg-slate-850 border border-slate-800 rounded-xl grid grid-cols-12 gap-3 items-center">
                      <div className="col-span-4">
                        <div className="font-bold text-slate-50 text-xs truncate">{item.productName}</div>
                        <div className="text-slate-500 font-mono text-[10px]">{item.sku}</div>
                      </div>

                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Unit Price (₹)</label>
                        <input
                          type="number"
                          value={item.unitPrice}
                          onChange={e => {
                            const updated = [...quoteItems];
                            updated[idx].unitPrice = Number(e.target.value);
                            setQuoteItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50 font-mono"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Quantity</label>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={e => {
                            const updated = [...quoteItems];
                            updated[idx].quantity = Math.max(1, Number(e.target.value));
                            setQuoteItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-50 font-mono font-bold text-center"
                        />
                      </div>

                      <div className="col-span-1">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Disc %</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.discountPercentage}
                          onChange={e => {
                            const updated = [...quoteItems];
                            updated[idx].discountPercentage = Number(e.target.value);
                            setQuoteItems(updated);
                          }}
                          className="w-full bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-xs text-amber-700 font-mono text-center"
                        />
                      </div>

                      <div className="col-span-2 text-right">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Line Total (GST 18%)</label>
                        <div className="font-mono font-bold text-emerald-600 text-xs">
                          ₹{lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      <div className="col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-slate-500 hover:text-rose-600 p-1 transition-colors"
                          title="Remove Item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section C: Live Financial Profit & Grand Total Summary */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Profitability Margin Widget */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <span className="text-xs font-bold text-slate-50 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  Live Deal Margin Analysis
                </span>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono">
                  <div>
                    <span className="text-slate-500 text-[11px] block">Total Product Cost:</span>
                    <span className="text-slate-300 font-bold">₹{calculateTotalCost().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[11px] block">Estimated Gross Profit:</span>
                    <span className="text-teal-600 font-bold">₹{calculateGrossProfit().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  </div>
                </div>
                <div className="pt-2 flex items-center justify-between border-t border-slate-850">
                  <span className="text-xs text-slate-400 font-semibold">Gross Profit Margin:</span>
                  <span className="text-sm font-bold text-teal-600 font-mono bg-teal-500/10 px-2 py-0.5 rounded">
                    {calculateMarginPercentage()}% Margin
                  </span>
                </div>
              </div>

              {/* Grand Total Breakdown */}
              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>Gross Amount:</span>
                  <span className="text-slate-50 font-bold">₹{calculateGrossTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </div>
                {calculateDiscountTotal() > 0 && (
                  <div className="flex justify-between text-amber-600 font-bold">
                    <span>Corporate Discount:</span>
                    <span>-₹{calculateDiscountTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-400">
                  <span>Taxable Base Value:</span>
                  <span className="text-slate-50">₹{calculateTaxableTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>GST Tax Total (18%):</span>
                  <span className="text-slate-50">₹{calculateTaxTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-emerald-600 pt-2 border-t border-slate-800">
                  <span>Final Quotation Value:</span>
                  <span>₹{calculateGrandTotal().toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>

            {/* Action Buttons Bar */}
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between flex-wrap gap-3">
              <div className="text-xs text-slate-400 font-medium">
                Quotation will be created in official format with 30-day validity.
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveQuotation(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-2 border border-slate-700"
                >
                  <FileText className="w-4 h-4 text-amber-600" /> Save Quotation
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveQuotation(true)}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-2"
                >
                  <Mail className="w-4 h-4" /> Save & Send PDF to Customer Email
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live PDF Preview Modal */}
      <AnimatePresence>
        {isPDFPreviewOpen && savedQuotation && (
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
                  <span className="font-bold text-sm">Official Commercial Quotation ({savedQuotation.quotationCode}-V{savedQuotation.versionNumber})</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => savedQuotation && downloadFile(`/quotations/${savedQuotation.id}/pdf`, `${savedQuotation.quotationCode}.pdf`, true).catch(e => showToast('error', 'PDF failed', e.message))}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                  </button>
                  <button
                    onClick={handleConvertQuotationToOrder}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Convert to Sales Order
                  </button>
                  <button onClick={() => setPDFPreviewOpen(false)} className="p-1 text-slate-400 hover:text-slate-50">
                    ✕
                  </button>
                </div>
              </div>

              {/* Printable Document */}
              <div className="p-8 space-y-6 print:p-0">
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
                    <div className="text-sm font-bold text-slate-900 mt-2 font-mono">{savedQuotation.quotationCode}</div>
                    <div className="text-xs text-slate-600">Version: <strong>V{savedQuotation.versionNumber}</strong></div>
                    <div className="text-xs text-slate-600">Date: {savedQuotation.quotationDate}</div>
                    <div className="text-xs text-slate-600">Valid Until: {savedQuotation.validityDate}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-500 uppercase block mb-1">Quotation Prepared For:</span>
                    <div className="font-bold text-sm text-slate-900">{savedQuotation.customerName}</div>
                    <div className="text-slate-700 mt-0.5">{savedQuotation.customerAddress || 'Enterprise Headquarters'}</div>
                    <div className="text-slate-700">Email: {savedQuotation.customerEmail || 'procurement@client.com'}</div>
                    <div className="text-slate-700">Phone: {savedQuotation.customerPhone || '+91 98200 00000'}</div>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500 uppercase block mb-1">Commercial Parameters:</span>
                    <div className="text-slate-800">Payment Terms: <strong>{savedQuotation.paymentTerms}</strong></div>
                    <div className="text-slate-800">Delivery Terms: <strong>{savedQuotation.deliveryTerms}</strong></div>
                    <div className="text-slate-800">Warranty: <strong>{savedQuotation.warrantyTerms}</strong></div>
                  </div>
                </div>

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
                    {savedQuotation.items.map((it: any, idx: number) => (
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

                <div className="flex justify-end pt-2">
                  <div className="w-72 space-y-2 text-xs border-t-2 border-slate-900 pt-3">
                    <div className="flex justify-between text-slate-700">
                      <span>Gross Amount:</span>
                      <span className="font-mono">₹{savedQuotation.subtotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    {savedQuotation.discountTotal > 0 && (
                      <div className="flex justify-between text-amber-700 font-semibold">
                        <span>Enterprise Discount:</span>
                        <span className="font-mono">-₹{savedQuotation.discountTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-700">
                      <span>CGST (9%) + SGST (9%):</span>
                      <span className="font-mono">₹{savedQuotation.taxTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-base font-semibold border-t pt-2 text-slate-900">
                      <span>Total Amount (INR):</span>
                      <span className="font-mono text-emerald-700">₹{savedQuotation.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>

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
    </div>
  );
};
