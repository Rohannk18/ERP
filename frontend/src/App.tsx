import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { LoginPage } from './pages/Auth/LoginPage';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/common/ToastContainer';
import { CommandPalette } from './components/common/CommandPalette';

// Pages
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { LeadsPage } from './pages/Leads/LeadsPage';
import { EnquiriesPage } from './pages/Enquiries/EnquiriesPage';
import { QuotationsPage } from './pages/Quotations/QuotationsPage';
import { QuotationBuilderPage } from './pages/Quotations/QuotationBuilderPage';
import { SalesOrdersPage } from './pages/SalesOrders/SalesOrdersPage';
import { SalesOrderDetailHub } from './pages/SalesOrders/SalesOrderDetailHub';
import { InventoryPage } from './pages/Inventory/InventoryPage';
import { ProcurementPage } from './pages/Procurement/ProcurementPage';
import { FulfilmentPage } from './pages/Fulfilment/FulfilmentPage';
import { FinancePage } from './pages/Finance/FinancePage';
import { ApprovalsPage } from './pages/Approvals/ApprovalsPage';
import { ReportsPage } from './pages/Reports/ReportsPage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { StockOperationsPage } from './pages/StockOps/StockOperationsPage';
import { ReturnsPage } from './pages/Returns/ReturnsPage';
import { PayablesPage } from './pages/Payables/PayablesPage';
import { AccountingPage } from './pages/Accounting/AccountingPage';
import { GstPage } from './pages/Gst/GstPage';
import { ProductionPage } from './pages/Production/ProductionPage';
import { ServicePage } from './pages/Service/ServicePage';
import { HrPage } from './pages/HR/HrPage';
import { ForecastPage } from './pages/Forecast/ForecastPage';
import { UsersPage } from './pages/Users/UsersPage';
import { MastersPage } from './pages/Masters/MastersPage';

/** Shows a notice instead of a screen whose module an admin has switched off. */
function Gate({ mod, children }: { mod: string; children: React.ReactNode }) {
  const { moduleOn, modules } = useApp();
  if (moduleOn(mod)) return <>{children}</>;
  const m = modules.find(x => x.key === mod);
  return (
    <div className="max-w-lg mx-auto mt-24 text-center bg-white border border-slate-700 rounded-xl p-10">
      <h2 className="text-[17px] font-semibold text-slate-50">{m?.label ?? 'This module'} is switched off</h2>
      <p className="text-[13.5px] text-slate-400 mt-2">An administrator can turn it on in Settings → Modules. Your data is kept.</p>
    </div>
  );
}

/** The page area is its own scroll container, so reset it on navigation. */
function ScrollReset() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    document.getElementById('page-scroll')?.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Shell() {
  const { authReady, isAuthenticated } = useApp();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }
  return (
      <BrowserRouter>
        <div className="flex h-screen overflow-hidden bg-slate-950 text-slate-200 font-sans">
          {/* Collapsible Persistent Sidebar */}
          <Sidebar />

          {/* Main Area */}
          <div id="page-scroll" className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
            <ScrollReset />
            <Navbar />

            <main className="flex-1 px-8 py-6 max-w-[1400px] w-full mx-auto">
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/sales/leads" element={<Gate mod="sales"><LeadsPage /></Gate>} />
                <Route path="/sales/enquiries" element={<Gate mod="sales"><EnquiriesPage /></Gate>} />
                <Route path="/sales/quotations" element={<Gate mod="sales"><QuotationsPage /></Gate>} />
                <Route path="/sales/quotations/create" element={<Gate mod="sales"><QuotationBuilderPage /></Gate>} />
                <Route path="/sales/quotations/builder" element={<Gate mod="sales"><QuotationBuilderPage /></Gate>} />
                <Route path="/sales/orders" element={<Gate mod="sales"><SalesOrdersPage /></Gate>} />
                <Route path="/sales/orders/:id" element={<Gate mod="sales"><SalesOrderDetailHub /></Gate>} />
                <Route path="/inventory" element={<Gate mod="inventory"><InventoryPage /></Gate>} />
                <Route path="/procurement" element={<Gate mod="procurement"><ProcurementPage /></Gate>} />
                <Route path="/fulfilment" element={<Gate mod="fulfilment"><FulfilmentPage /></Gate>} />
                <Route path="/finance" element={<Gate mod="finance"><FinancePage /></Gate>} />
                <Route path="/approvals" element={<ApprovalsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/inventory/operations" element={<Gate mod="inventory"><StockOperationsPage /></Gate>} />
                <Route path="/returns" element={<Gate mod="finance"><ReturnsPage /></Gate>} />
                <Route path="/payables" element={<Gate mod="payables"><PayablesPage /></Gate>} />
                <Route path="/accounting" element={<Gate mod="accounting"><AccountingPage /></Gate>} />
                <Route path="/gst" element={<Gate mod="accounting"><GstPage /></Gate>} />
                <Route path="/production" element={<Gate mod="production"><ProductionPage /></Gate>} />
                <Route path="/service" element={<Gate mod="service"><ServicePage /></Gate>} />
                <Route path="/hr" element={<Gate mod="hr"><HrPage /></Gate>} />
                <Route path="/forecast" element={<Gate mod="forecast"><ForecastPage /></Gate>} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/masters" element={<MastersPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>

          {/* Global Overlays */}
          <ToastContainer />
          <CommandPalette />
        </div>
      </BrowserRouter>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

export default App;
