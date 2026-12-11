import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMeThunk } from './store/authSlice.js';
import { useSocket } from './hooks/useSocket.js';
import { ToastContainer } from './components/ToastContainer.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './components/AppLayout.jsx';

import { LandingPage } from './pages/LandingPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { CustomerDashboard } from './pages/CustomerDashboard.jsx';
import { MerchantDashboard } from './pages/MerchantDashboard.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';
import { PaymentCreatePage } from './pages/PaymentCreatePage.jsx';
import { TransactionsPage } from './pages/TransactionsPage.jsx';
import { TransactionDetailPage } from './pages/TransactionDetailPage.jsx';
import { RefundsPage } from './pages/RefundsPage.jsx';
import { FraudMonitoringPage } from './pages/FraudMonitoringPage.jsx';
import { ApiKeysPage } from './pages/ApiKeysPage.jsx';
import { WebhooksPage } from './pages/WebhooksPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { ReconciliationPage } from './pages/ReconciliationPage.jsx';
import { UsersMerchantsPage } from './pages/UsersMerchantsPage.jsx';
import { AuditLogsPage } from './pages/AuditLogsPage.jsx';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage.jsx';

function ProtectedShell({ allowedRoles, children }) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export function App() {
  const dispatch = useDispatch();
  const accessToken = useSelector((s) => s.auth.accessToken);
  const user = useSelector((s) => s.auth.user);

  useSocket();

  useEffect(() => {
    if (accessToken && !user) {
      dispatch(fetchMeThunk());
    }
  }, [accessToken, user, dispatch]);

  return (
    <BrowserRouter>
      <ToastContainer />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/customer/dashboard"
          element={
            <ProtectedShell allowedRoles={['customer']}>
              <CustomerDashboard />
            </ProtectedShell>
          }
        />
        <Route
          path="/merchant/dashboard"
          element={
            <ProtectedShell allowedRoles={['merchant']}>
              <MerchantDashboard />
            </ProtectedShell>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedShell allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedShell>
          }
        />

        <Route
          path="/payments/new"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <PaymentCreatePage />
            </ProtectedShell>
          }
        />
        <Route
          path="/transactions"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <TransactionsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/transactions/:id"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <TransactionDetailPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/refunds"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <RefundsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/fraud"
          element={
            <ProtectedShell allowedRoles={['merchant', 'admin']}>
              <FraudMonitoringPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/merchant/api-keys"
          element={
            <ProtectedShell allowedRoles={['merchant']}>
              <ApiKeysPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/merchant/webhooks"
          element={
            <ProtectedShell allowedRoles={['merchant', 'admin']}>
              <WebhooksPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <AnalyticsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/reconciliation"
          element={
            <ProtectedShell allowedRoles={['admin']}>
              <ReconciliationPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/admin/users-merchants"
          element={
            <ProtectedShell allowedRoles={['admin']}>
              <UsersMerchantsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedShell allowedRoles={['admin']}>
              <AuditLogsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedShell allowedRoles={['customer', 'merchant', 'admin']}>
              <ProfileSettingsPage />
            </ProtectedShell>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
