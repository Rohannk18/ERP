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
  Undo2, Receipt, BookOpen, Landmark, Factory, Wrench, UserCog, TrendingUp, ShieldCheck, Building2,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { can, isDemoMode, moduleOn } = useApp();
  const navSections: { title: string; items: { to: string; label: string; icon: React.ElementType; badge?: string; perm?: string; mod?: string }[] }[] = [
    {
      title: 'Sales Pipeline',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/sales/leads', label: 'Leads Management', icon: Users, mod: 'sales' },
        { to: '/sales/quotations/create', label: 'Quotation Maker Studio', icon: Sparkles, mod: 'sales' },
        { to: '/sales/enquiries', label: 'Enquiries Registry', icon: MessageSquareQuote, mod: 'sales' },
        { to: '/sales/quotations', label: 'Quotations & Revisions', icon: FileSpreadsheet, mod: 'sales' },
        { to: '/sales/orders', label: 'Sales Orders Hub', icon: ShoppingBag, mod: 'sales' },
        { to: '/masters', label: 'Customers & Vendors', icon: Building2 },
      ],
    },
    {
      title: 'Operations & Supply',
      items: [
        { to: '/inventory', label: 'Inventory & Allocation', icon: Boxes, mod: 'inventory' },
        { to: '/inventory/operations', label: 'Transfers & Stock Counts', icon: ArrowLeftRight, mod: 'inventory' },
        { to: '/procurement', label: 'Procurement & GRN', icon: Layers, mod: 'procurement' },
        { to: '/fulfilment', label: 'Dispatch & Execution', icon: Truck, mod: 'fulfilment' },
        { to: '/production', label: 'Production & BOM', icon: Factory, perm: 'production:read', mod: 'production' },
        { to: '/forecast', label: 'Demand Forecast', icon: TrendingUp, mod: 'forecast' },
      ],
    },
    {
      title: 'Service & People',
      items: [
        { to: '/service', label: 'Service Desk & AMC', icon: Wrench, perm: 'service:read', mod: 'service' },
        { to: '/hr', label: 'HR, Leave & Payroll', icon: UserCog, perm: 'hr:read', mod: 'hr' },
      ],
    },
    {
      title: 'Accounts & Governance',
      items: [
        { to: '/finance', label: 'Invoices & Payments', icon: DollarSign, mod: 'finance' },
        { to: '/payables', label: 'Payables & Vendor Bills', icon: Receipt, mod: 'payables' },
        { to: '/returns', label: 'Returns & Credit Notes', icon: Undo2, mod: 'finance' },
        { to: '/accounting', label: 'Accounting & Books', icon: BookOpen, perm: 'accounts:read', mod: 'accounting' },
        { to: '/gst', label: 'GST Returns', icon: Landmark, perm: 'accounts:read', mod: 'accounting' },
        { to: '/approvals', label: 'Approvals Inbox', icon: CheckSquare },
        { to: '/reports', label: 'Analytics & Reports', icon: BarChart3 },
        { to: '/users', label: 'Users & Roles', icon: ShieldCheck, perm: 'users:manage' },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  return (
    <aside className="w-60 bg-navy-900 flex flex-col h-screen sticky top-0 select-none shrink-0">
      <div className="h-14 px-5 flex items-center gap-2.5 border-b border-white/5">
        <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
          <Layers className="w-[18px] h-[18px] text-white" />
        </div>
        <div className="leading-tight">
          <div className="font-semibold text-[14px] text-white tracking-tight">Quantum ERP</div>
          <div className="text-[10.5px] text-[#8b98ad]">Enterprise Suite</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navSections.map(sec => {
          const items = sec.items.filter(item => moduleOn(item.mod) && (!item.perm || isDemoMode || can(item.perm)));
          if (!items.length) return null;
          return (
            <div key={sec.title}>
              <div className="px-3 pb-1 text-[10.5px] font-semibold text-[#6f7d94] uppercase tracking-[0.06em]">{sec.title}</div>
              <div className="space-y-px">
                {items.map(item => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end
                      className={({ isActive }) =>
                        `relative flex items-center gap-2.5 px-3 py-[7px] rounded-md text-[13px] transition-colors ${
                          isActive ? 'bg-white/[0.08] text-white font-medium' : 'text-[#b4bfd0] hover:text-white hover:bg-white/[0.04]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-emerald-400" />}
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-[#7f8ca2]'}`} strokeWidth={1.8} />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="px-5 py-3 border-t border-white/5 flex items-center justify-between text-[11px] text-[#7f8ca2]">
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-[#34d399]" /> Connected</span>
        <span>v3.0</span>
      </div>
    </aside>
  );
};
