import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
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

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="flex min-h-screen bg-slate-950 text-slate-100 font-sans">
          {/* Collapsible Persistent Sidebar */}
          <Sidebar />

          {/* Main Area */}
          <div className="flex-1 flex flex-col min-w-0 bg-slate-900/40">
            <Navbar />

            <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/sales/leads" element={<LeadsPage />} />
                <Route path="/sales/enquiries" element={<EnquiriesPage />} />
                <Route path="/sales/quotations" element={<QuotationsPage />} />
                <Route path="/sales/quotations/create" element={<QuotationBuilderPage />} />
                <Route path="/sales/quotations/builder" element={<QuotationBuilderPage />} />
                <Route path="/sales/orders" element={<SalesOrdersPage />} />
                <Route path="/sales/orders/:id" element={<SalesOrderDetailHub />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/procurement" element={<ProcurementPage />} />
                <Route path="/fulfilment" element={<FulfilmentPage />} />
                <Route path="/finance" element={<FinancePage />} />
                <Route path="/approvals" element={<ApprovalsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>

          {/* Global Overlays */}
          <ToastContainer />
          <CommandPalette />
        </div>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
