import React, { useEffect, useState } from 'react';
import { Settings, Save, Sparkles, Sliders, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SystemSettings } from '../../types';

export const SettingsPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [settings, setSettings] = useState<SystemSettings>({
    invoiceTrigger: 'ON_EXECUTION',
    allocationStrategy: 'FIFO',
    autoStockCheckOnApproval: true,
    autoIndentOnShortage: true,
    autoAllocateOnGRN: true,
    allowPartialDispatch: true,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getSettings().then(data => {
      if (data) setSettings(data);
    }).finally(() => setLoading(false));
  }, [globalRefreshTrigger]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSettings(settings);
      showToast('success', 'Automation Rules Saved', 'ERP engine triggers successfully updated.');
    } catch (err: any) {
      showToast('error', 'Failed to save settings', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Settings className="w-6 h-6 text-slate-300" />
          System Automation & Workflow Triggers
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Configure rule-based automation engines as defined in the PRD (Invoicing triggers, stock allocation rules, and auto-indents).
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
        {/* Section 1: Sales Invoicing Trigger */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            1. Automatic Sales Invoice Trigger (PRD Sec 30)
          </h3>
          <p className="text-xs text-slate-400">Select when the ERP should automatically generate the Sales Invoice.</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { value: 'ON_EXECUTION', title: 'On Order Execution (Default)', desc: 'Generate invoice once technician verifies delivery & installation' },
              { value: 'ON_DISPATCH', title: 'On Dispatch Confirmation', desc: 'Generate invoice immediately when goods leave warehouse' },
              { value: 'ON_SALES_ORDER', title: 'On Sales Order Approval', desc: 'Generate invoice upfront upon customer order acceptance' },
              { value: 'MANUAL', title: 'Manual Invoicing Only', desc: 'Accounts team generates invoices manually via button click' },
            ].map(opt => (
              <label
                key={opt.value}
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  settings.invoiceTrigger === opt.value
                    ? 'bg-emerald-500/10 border-emerald-500/80 text-white'
                    : 'bg-slate-850 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="invoiceTrigger"
                  checked={settings.invoiceTrigger === opt.value}
                  onChange={() => setSettings({ ...settings, invoiceTrigger: opt.value as any })}
                  className="mt-0.5 text-emerald-500"
                />
                <div>
                  <div className="font-semibold text-xs text-white">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Section 2: Stock Allocation Priority */}
        <div className="space-y-3 pt-4 border-t border-slate-800">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-400" />
            2. Multi-Warehouse Auto-Allocation Rule (PRD Sec 16)
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { value: 'FIFO', title: 'FIFO (First In, First Out)', desc: 'Allocate from oldest inventory batches first' },
              { value: 'NEAREST_WAREHOUSE', title: 'Nearest Warehouse', desc: 'Allocate stock from warehouse geographically closest to shipping address' },
              { value: 'CUSTOMER_TIER', title: 'Customer Priority Tier', desc: 'Enterprise & Gold clients receive stock priority over standard clients' },
              { value: 'DELIVERY_DATE', title: 'Earliest Promised Delivery', desc: 'Orders with nearest promised delivery date receive stock first' },
            ].map(opt => (
              <label
                key={opt.value}
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  settings.allocationStrategy === opt.value
                    ? 'bg-amber-500/10 border-amber-500/80 text-white'
                    : 'bg-slate-850 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="allocationStrategy"
                  checked={settings.allocationStrategy === opt.value}
                  onChange={() => setSettings({ ...settings, allocationStrategy: opt.value as any })}
                  className="mt-0.5 text-amber-500"
                />
                <div>
                  <div className="font-semibold text-xs text-white">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Section 3: Engine Automation Toggles */}
        <div className="space-y-3 pt-4 border-t border-slate-800">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            3. Reactive Event Triggers
          </h3>

          <div className="space-y-2">
            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-850 border border-slate-800 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-white block">Auto Stock Check on Sales Order Approval</span>
                <span className="text-[11px] text-slate-400">Trigger multi-warehouse availability scan immediately when order is approved</span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoStockCheckOnApproval}
                onChange={e => setSettings({ ...settings, autoStockCheckOnApproval: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-850 border border-slate-800 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-white block">Auto Purchase Indent on Shortage</span>
                <span className="text-[11px] text-slate-400">Automatically generate internal shortage indent strictly for the deficit quantity</span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoIndentOnShortage}
                onChange={e => setSettings({ ...settings, autoIndentOnShortage: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-850 border border-slate-800 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-white block">Real-Time Auto-Allocation on Goods Receipt (GRN)</span>
                <span className="text-[11px] text-slate-400">When consignment is received, immediately allocate stock to waiting Sales Orders</span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoAllocateOnGRN}
                onChange={e => setSettings({ ...settings, autoAllocateOnGRN: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500"
              />
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
