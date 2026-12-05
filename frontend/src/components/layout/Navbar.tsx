import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Check, ChevronDown, Shield, RefreshCw, LogOut } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';

export const Navbar: React.FC = () => {
  const {
    currentUser,
    switchRole,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    setCommandPaletteOpen,
    triggerGlobalRefresh,
    logout,
    isDemoMode,
  } = useApp();

  const [isNotifOpen, setNotifOpen] = useState(false);
  const [isRoleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const navigate = useNavigate();

  const roles: { role: UserRole; title: string; desc: string }[] = [
    { role: 'SUPER_ADMIN', title: 'Super Admin', desc: 'Full System Access & Settings' },
    { role: 'SALES_EXEC', title: 'Sales Executive', desc: 'Leads, Enquiries & Quotations' },
    { role: 'SALES_MGR', title: 'Sales Manager', desc: 'Approvals & Team Pipeline' },
    { role: 'INVENTORY_MGR', title: 'Inventory Manager', desc: 'Stock Allocations & Availability' },
    { role: 'WAREHOUSE_MGR', title: 'Warehouse Manager', desc: 'Goods Receipt & Pick/Pack' },
    { role: 'PURCHASE_MGR', title: 'Purchase Manager', desc: 'Indents, Consolidation & POs' },
    { role: 'FINANCE', title: 'Finance / Accounts', desc: 'Invoices & Payment Receipts' },
    { role: 'APPROVER', title: 'Approver Committee', desc: 'Dynamic Multi-tier Authorizations' },
    { role: 'PRODUCTION_MGR', title: 'Production Manager', desc: 'BOMs & Work Orders' },
    { role: 'SERVICE_MGR', title: 'Service Manager', desc: 'Tickets & AMC Contracts' },
    { role: 'HR_MGR', title: 'HR Manager', desc: 'Employees, Leave & Payroll' },
  ];

  return (
    <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between sticky top-0 z-30 shadow-md">
      {/* Left: Search Trigger */}
      <div className="flex items-center gap-4 flex-1 max-w-lg">
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-400 text-xs transition-all shadow-inner group"
        >
          <span className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
            <span>Search orders, customers, quotes, items...</span>
          </span>
          <kbd className="bg-slate-900 text-slate-400 px-2 py-0.5 rounded text-[10px] font-mono border border-slate-700">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Refresh button */}
        <button
          onClick={triggerGlobalRefresh}
          title="Refresh Data"
          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
        </button>

        {/* Dynamic Role Switcher */}
        <div className="relative">
          <button
            onClick={() => setRoleDropdownOpen(!isRoleDropdownOpen)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:border-emerald-500/50 transition-all text-xs"
          >
            <Shield className="w-4 h-4 text-emerald-400" />
            <div className="text-left">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">{isDemoMode ? 'Demo Persona' : 'Signed in'}</div>
              <div className="font-bold text-slate-100 flex items-center gap-1">
                {currentUser.name} ({currentUser.role.replace(/_/g, ' ')})
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </div>
            </div>
          </button>

          {isRoleDropdownOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-2 z-50 animate-fade-in">
              <div className="px-3 py-2 border-b border-slate-800">
                <div className="text-xs font-semibold text-slate-100">{currentUser.name}</div>
                <div className="text-[10px] text-slate-400">{currentUser.email} · {currentUser.department}</div>
              </div>
              {isDemoMode && (
                <div className="max-h-80 overflow-y-auto p-1 space-y-1">
                  <div className="px-2 pt-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Switch persona (demo mode)</div>
                  {roles.map(r => (
                    <button
                      key={r.role}
                      onClick={() => {
                        switchRole(r.role);
                        setRoleDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left transition-colors ${
                        currentUser.role === r.role ? 'bg-emerald-500/10 text-emerald-400' : 'hover:bg-slate-800 text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">{r.title}</div>
                        <div className="text-[10px] text-slate-400">{r.desc}</div>
                      </div>
                      {currentUser.role === r.role && <Check className="w-4 h-4 text-emerald-400" />}
                    </button>
                  ))}
                </div>
              )}
              {!isDemoMode && (
                <div className="p-1">
                  <button
                    onClick={() => {
                      setRoleDropdownOpen(false);
                      logout();
                      navigate('/');
                    }}
                    className="w-full flex items-center gap-2 p-2.5 rounded-lg text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/10"
                  >
                    <LogOut className="w-4 h-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notification Bell */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen(!isNotifOpen)}
            className="relative p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-900 animate-pulse" />
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50 animate-fade-in">
              <div className="px-4 py-3 bg-slate-850 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Live Notifications ({unreadNotificationCount})
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold">Real-Time Event Stream</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">No notifications</div>
                ) : (
                  notifications.map(notif => (
                    <div
                      key={notif.id}
                      onClick={() => {
                        markNotificationRead(notif.id);
                        if (notif.linkUrl) navigate(notif.linkUrl);
                        setNotifOpen(false);
                      }}
                      className={`p-3 text-xs hover:bg-slate-800/80 cursor-pointer transition-colors ${
                        notif.isRead ? 'opacity-60' : 'bg-slate-850/50 font-medium'
                      }`}
                    >
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="font-semibold text-emerald-400">{notif.title}</span>
                        {!notif.isRead && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                      </div>
                      <p className="text-slate-400 mt-1 text-[11px] leading-relaxed">{notif.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
