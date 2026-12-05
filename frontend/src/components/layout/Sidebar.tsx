import React from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  LayoutDashboard,
  Users,
  MessageSquareQuote,
  FileSpreadsheet,
  ShoppingBag,
  Boxes,
  Truck,
  DollarSign,
  CheckSquare,
  BarChart3,
  Settings,
  Layers,
  ChevronRight,
  Sparkles,
  ArrowLeftRight,
  Undo2, Receipt, BookOpen, Landmark, Factory, Wrench, UserCog, TrendingUp,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { can, isDemoMode } = useApp();
  const navSections: { title: string; items: { to: string; label: string; icon: React.ElementType; badge?: string; perm?: string }[] }[] = [
    {
      title: 'Sales Pipeline',
      items: [
        { to: '/', label: 'Executive Dashboard', icon: LayoutDashboard },
        { to: '/sales/leads', label: 'Leads Management', icon: Users },
        { to: '/sales/quotations/create', label: 'Quotation Maker Studio', icon: Sparkles, badge: 'Studio' },
        { to: '/sales/enquiries', label: 'Enquiries Registry', icon: MessageSquareQuote },
        { to: '/sales/quotations', label: 'Quotations & Revisions', icon: FileSpreadsheet },
        { to: '/sales/orders', label: 'Sales Orders Hub', icon: ShoppingBag, badge: 'Core' },
      ],
    },
    {
      title: 'Operations & Supply',
      items: [
        { to: '/inventory', label: 'Inventory & Allocation', icon: Boxes },
        { to: '/inventory/operations', label: 'Transfers & Stock Counts', icon: ArrowLeftRight },
        { to: '/procurement', label: 'Procurement & GRN', icon: Layers },
        { to: '/fulfilment', label: 'Dispatch & Execution', icon: Truck },
        { to: '/production', label: 'Production & BOM', icon: Factory, perm: 'production:read' },
        { to: '/forecast', label: 'Demand Forecast', icon: TrendingUp },
      ],
    },
    {
      title: 'Service & People',
      items: [
        { to: '/service', label: 'Service Desk & AMC', icon: Wrench, perm: 'service:read' },
        { to: '/hr', label: 'HR, Leave & Payroll', icon: UserCog, perm: 'hr:read' },
      ],
    },
    {
      title: 'Accounts & Governance',
      items: [
        { to: '/finance', label: 'Invoices & Payments', icon: DollarSign },
        { to: '/payables', label: 'Payables & Vendor Bills', icon: Receipt },
        { to: '/returns', label: 'Returns & Credit Notes', icon: Undo2 },
        { to: '/accounting', label: 'Accounting & Books', icon: BookOpen, perm: 'accounts:read' },
        { to: '/gst', label: 'GST Returns', icon: Landmark, perm: 'accounts:read' },
        { to: '/approvals', label: 'Approvals Inbox', icon: CheckSquare },
        { to: '/reports', label: 'Analytics & Reports', icon: BarChart3 },
        { to: '/settings', label: 'System Automation', icon: Settings },
      ],
    },
  ];

  return (
    <aside className="w-64 bg-slate-950 border-r border-slate-800 flex flex-col h-screen sticky top-0 select-none">
      {/* Brand Header */}
      <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
          <Layers className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="font-bold text-sm text-white tracking-wide">QUANTUM ERP</h1>
          <p className="text-[10px] text-emerald-400 font-semibold tracking-wider uppercase">Order Fulfilment Suite</p>
        </div>
      </div>

      {/* Nav links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navSections.map((sec, sIdx) => (
          <div key={sIdx} className="space-y-1">
            <div className="px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              {sec.title}
            </div>
            <div className="space-y-0.5 mt-1">
              {sec.items.filter(item => !item.perm || isDemoMode || can(item.perm)).map((item, idx) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={idx}
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all duration-150 group ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-400 font-semibold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center gap-2.5">
                          <Icon
                            className={`w-4 h-4 transition-colors ${
                              isActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                            }`}
                          />
                          <span>{item.label}</span>
                        </div>
                        {item.badge ? (
                          <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded uppercase">
                            {item.badge}
                          </span>
                        ) : (
                          isActive && <ChevronRight className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer System Status */}
      <div className="p-4 border-t border-slate-800/80 bg-slate-950/60">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Engines Online
          </span>
          <span className="font-mono text-slate-500">v2.4 Live</span>
        </div>
      </div>
    </aside>
  );
};
