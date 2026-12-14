import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, FileText, ShoppingBag, Box, User, ArrowRight, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

export const CommandPalette: React.FC = () => {
  const { isCommandPaletteOpen, setCommandPaletteOpen } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCommandPaletteOpen) {
      setQuery('');
      setResults([]);
      return;
    }

    const searchAll = async () => {
      try {
        const [orders, quotes, leads, products, customers] = await Promise.all([
          api.getSalesOrders(),
          api.getQuotations(),
          api.getLeads(),
          api.getProducts(),
          api.getCustomers(),
        ]);

        const q = query.toLowerCase().trim();
        if (!q) {
          // Show recent items
          setResults([
            ...orders.slice(0, 3).map(o => ({ type: 'Order', title: o.orderCode, subtitle: o.customerName, link: `/sales/orders/${o.id}`, icon: ShoppingBag })),
            ...quotes.slice(0, 2).map(q => ({ type: 'Quotation', title: `${q.quotationCode}-V${q.versionNumber}`, subtitle: q.customerName, link: `/sales/quotations`, icon: FileText })),
            ...products.slice(0, 2).map(p => ({ type: 'Product', title: p.name, subtitle: p.sku, link: `/inventory/products`, icon: Box })),
          ]);
          return;
        }

        const filteredOrders = orders.filter(o => o.orderCode.toLowerCase().includes(q) || o.customerName?.toLowerCase().includes(q))
          .map(o => ({ type: 'Order', title: o.orderCode, subtitle: `${o.customerName} • ₹${o.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, link: `/sales/orders/${o.id}`, icon: ShoppingBag }));

        const filteredQuotes = quotes.filter(qt => qt.quotationCode.toLowerCase().includes(q) || qt.customerName?.toLowerCase().includes(q))
          .map(qt => ({ type: 'Quotation', title: `${qt.quotationCode}-V${qt.versionNumber}`, subtitle: `${qt.customerName} • ${qt.commercialStatus}`, link: `/sales/quotations`, icon: FileText }));

        const filteredLeads = leads.filter(l => l.leadCode.toLowerCase().includes(q) || l.companyName.toLowerCase().includes(q))
          .map(l => ({ type: 'Lead', title: l.leadCode, subtitle: `${l.companyName} • ${l.status}`, link: `/sales/leads`, icon: User }));

        const filteredProducts = products.filter(p => p.sku.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
          .map(p => ({ type: 'Product', title: p.name, subtitle: `${p.sku} • Stock: ₹${p.standardPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, link: `/inventory/products`, icon: Box }));

        setResults([...filteredOrders, ...filteredQuotes, ...filteredLeads, ...filteredProducts].slice(0, 8));
      } catch (e) {
        console.error(e);
      }
    };

    searchAll();
  }, [isCommandPaletteOpen, query]);

  const handleSelect = (link: string) => {
    setCommandPaletteOpen(false);
    navigate(link);
  };

  if (!isCommandPaletteOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-slate-950/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-xl shadow-sm overflow-hidden"
      >
        {/* Search input bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-800">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            autoFocus
            type="text"
            placeholder="Type a command or search across Orders, Quotations, Leads, Products..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-slate-50 placeholder-slate-500 focus:outline-none"
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-400 px-2 py-1 rounded-md"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="p-2 max-h-96 overflow-y-auto">
          {results.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              No matching records found.
            </div>
          ) : (
            <div className="space-y-1">
              <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {query ? 'Search Results' : 'Suggested Navigation'}
              </div>
              {results.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSelect(item.link)}
                    className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-800/80 transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-slate-800 group-hover:bg-emerald-500/20 text-slate-400 group-hover:text-emerald-600 transition-colors">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-50 group-hover:text-emerald-600 transition-colors">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-400">{item.subtitle}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded uppercase font-medium">
                        {item.type}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-emerald-600 transition-colors" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-950/60 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between">
          <span>Navigate with <strong>↑</strong> <strong>↓</strong> and <strong>Enter</strong></span>
          <span>ProTip: Press <strong>Ctrl + K</strong> anywhere</span>
        </div>
      </motion.div>
    </div>
  );
};
