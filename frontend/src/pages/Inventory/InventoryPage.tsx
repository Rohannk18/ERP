import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Boxes, Search, Plus, ArrowUpDown, Tag, AlertTriangle, Layers, Clock, X, Smartphone, Laptop, Headphones, BatteryCharging, Filter } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { ProductMatrixItem, StockMovement } from '../../types';

export const InventoryPage: React.FC = () => {
  const { globalRefreshTrigger, showToast, currentUser } = useApp();
  const [matrix, setMatrix] = useState<ProductMatrixItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'matrix' | 'movements'>('matrix');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Admin Add Product Modal State
  const [isAddProductModalOpen, setAddProductModalOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    sku: '',
    category: 'Mobiles',
    uom: 'NOS',
    hsnCode: '',
    description: '',
    standardPrice: 15000,
    costPrice: 12000,
    taxRate: 18,
    reorderLevel: 10,
    initialStock: 25,
  });

  const loadInventory = async () => {
    try {
      setLoading(true);
      const [matrixData, moveData] = await Promise.all([
        api.getInventoryMatrix(),
        api.getStockMovements(),
      ]);
      setMatrix(matrixData);
      setMovements(moveData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, [globalRefreshTrigger]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createProduct({
        ...newProduct,
        userId: currentUser.id,
      });

      showToast('success', 'Product Added to Catalog!', `${created.name} (${created.sku}) added with initial stock.`);
      setAddProductModalOpen(false);
      setNewProduct({
        name: '',
        sku: '',
        category: 'Mobiles',
        uom: 'NOS',
        hsnCode: '',
        description: '',
        standardPrice: 15000,
        costPrice: 12000,
        taxRate: 18,
        reorderLevel: 10,
        initialStock: 25,
      });
      loadInventory();
    } catch (err: any) {
      showToast('error', 'Failed to Add Product', err.message);
    }
  };

  const categories = ['ALL', 'Mobiles', 'Laptops', 'Headphones', 'Power Banks'];

  const filteredMatrix = matrix.filter(item => {
    const matchesSearch =
      item.product.name.toLowerCase().includes(search.toLowerCase()) ||
      item.product.sku.toLowerCase().includes(search.toLowerCase()) ||
      item.product.category.toLowerCase().includes(search.toLowerCase());

    const matchesCategory = selectedCategory === 'ALL' || item.product.category.toLowerCase() === selectedCategory.toLowerCase();

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <Boxes className="w-6 h-6 text-emerald-600" />
            Inventory Master & Multi-Warehouse Stock
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time stock balance model: <strong className="text-slate-50">Physical Stock - Reserved - Allocated = Available</strong> across Mumbai, Delhi, and Bengaluru hubs.
          </p>
        </div>

        <button
          onClick={() => setAddProductModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          + Add New Product (Admin)
        </button>
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 flex-wrap">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              selectedCategory === cat
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800 hover:border-slate-700'
            }`}
          >
            {cat === 'Mobiles' && <Smartphone className="w-3.5 h-3.5" />}
            {cat === 'Laptops' && <Laptop className="w-3.5 h-3.5" />}
            {cat === 'Headphones' && <Headphones className="w-3.5 h-3.5" />}
            {cat === 'Power Banks' && <BatteryCharging className="w-3.5 h-3.5" />}
            {cat} ({cat === 'ALL' ? matrix.length : matrix.filter(m => m.product.category.toLowerCase() === cat.toLowerCase()).length})
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('matrix')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'matrix'
              ? 'bg-slate-900 text-emerald-600 border-emerald-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Multi-Warehouse Stock Matrix ({filteredMatrix.length})
        </button>
        <button
          onClick={() => setActiveTab('movements')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'movements'
              ? 'bg-slate-900 text-emerald-600 border-emerald-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Stock Movement Ledger ({movements.length})
        </button>
      </div>

      {/* Tab 1: Multi-Warehouse Matrix */}
      {activeTab === 'matrix' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by Product Name, SKU, Category..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                  <tr>
                    <th className="py-3.5 px-4">SKU / Product Name</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Standard Price</th>
                    <th className="py-3.5 px-4">Physical Total</th>
                    <th className="py-3.5 px-4">Allocated</th>
                    <th className="py-3.5 px-4">Net Available</th>
                    <th className="py-3.5 px-4">Warehouse Breakdown</th>
                    <th className="py-3.5 px-4">Reorder Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {filteredMatrix.map(item => {
                    const isLowStock = item.stockInfo.totalAvailable <= item.product.reorderLevel;

                    return (
                      <tr key={item.product.id} className="hover:bg-slate-800/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-50 text-sm">{item.product.name}</div>
                          <div className="text-emerald-600 font-mono text-[11px]">{item.product.sku}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700 font-medium">
                            {item.product.category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-50">
                          ₹{item.product.standardPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-50">{item.stockInfo.totalPhysical}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-600">{item.stockInfo.totalAllocated}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-emerald-600 text-sm">{item.stockInfo.totalAvailable}</div>
                          {isLowStock && (
                            <span className="text-[10px] bg-rose-500/20 text-rose-700 px-1.5 py-0.5 rounded flex items-center gap-1 w-fit mt-0.5">
                              <AlertTriangle className="w-3 h-3" /> Low Stock
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            {item.stockInfo.byWarehouse.map((wh, wIdx) => (
                              <div key={wIdx} className="text-[11px] text-slate-300 flex justify-between gap-4 font-mono">
                                <span className="text-slate-400">{wh.warehouseId.toUpperCase()}:</span>
                                <span>Avail: <strong className="text-emerald-600">{wh.available}</strong> (Phys: {wh.physical} | Alloc: {wh.allocated})</span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-400">{item.product.reorderLevel} {item.product.uom}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Stock Movement Ledger */}
      {activeTab === 'movements' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-50 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              Immutable Stock Movement Audit Ledger
            </h3>
            <span className="text-xs text-slate-500">Every stock modification is logged with transaction origin.</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Warehouse</th>
                  <th className="py-3 px-4">Quantity Change</th>
                  <th className="py-3 px-4">Ref Document</th>
                  <th className="py-3 px-4">Audit Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300 font-mono">
                {movements.map(mov => (
                  <tr key={mov.id} className="hover:bg-slate-800/50">
                    <td className="py-3 px-4 text-slate-400">{new Date(mov.timestamp).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4">
                      <span className="bg-slate-800 text-emerald-600 px-2 py-0.5 rounded border border-slate-700 text-[11px] font-sans font-semibold">
                        {mov.movementType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-sans font-medium text-slate-50">{mov.productId}</td>
                    <td className="py-3 px-4">{mov.warehouseId}</td>
                    <td className={`py-3 px-4 font-bold ${mov.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {mov.quantity > 0 ? `+${mov.quantity}` : mov.quantity}
                    </td>
                    <td className="py-3 px-4 text-blue-600">{mov.referenceType}: {mov.referenceId}</td>
                    <td className="py-3 px-4 font-sans text-slate-400 text-[11px]">{mov.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Admin Add Product Modal */}
      <AnimatePresence>
        {isAddProductModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-emerald-500/50 w-full max-w-xl rounded-xl shadow-sm p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-600">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-50">Add New Product Master (Admin)</h3>
                    <p className="text-xs text-slate-400">Create SKU and initialize multi-warehouse stock.</p>
                  </div>
                </div>
                <button onClick={() => setAddProductModalOpen(false)} className="text-slate-400 hover:text-slate-50">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateProduct} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Product Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apple iPad Pro 13-inch M4 256GB WiFi Space Black"
                    value={newProduct.name}
                    onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Category *</label>
                    <select
                      value={newProduct.category}
                      onChange={e => setNewProduct({ ...newProduct, category: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50"
                    >
                      <option value="Mobiles">Mobiles & Smartphones</option>
                      <option value="Laptops">Laptops & Workstations</option>
                      <option value="Headphones">Headphones & Audio</option>
                      <option value="Power Banks">Power Banks & Chargers</option>
                      <option value="Accessories">Accessories & Peripherals</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">SKU Code (Optional)</label>
                    <input
                      type="text"
                      placeholder="Auto-generated if empty"
                      value={newProduct.sku}
                      onChange={e => setNewProduct({ ...newProduct, sku: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">HSN / SAC code</label>
                    <input
                      type="text"
                      placeholder="e.g. 85171300"
                      value={newProduct.hsnCode}
                      onChange={e => setNewProduct({ ...newProduct, hsnCode: e.target.value.replace(/\D/g, '') })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Selling Price (₹) *</label>
                    <input
                      type="number"
                      required
                      value={newProduct.standardPrice}
                      onChange={e => setNewProduct({ ...newProduct, standardPrice: Number(e.target.value) })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-emerald-600 font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Cost Price (₹)</label>
                    <input
                      type="number"
                      value={newProduct.costPrice}
                      onChange={e => setNewProduct({ ...newProduct, costPrice: Number(e.target.value) })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-300 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Initial Stock Units</label>
                    <input
                      type="number"
                      value={newProduct.initialStock}
                      onChange={e => setNewProduct({ ...newProduct, initialStock: Number(e.target.value) })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-50 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setAddProductModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm"
                  >
                    Add Product & Seed Stock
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
