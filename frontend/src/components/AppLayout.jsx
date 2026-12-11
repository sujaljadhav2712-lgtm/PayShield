import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCheck,
  CreditCard,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Webhook,
  X
} from 'lucide-react';
import { logoutThunk } from '../store/authSlice.js';
import { setNotifications } from '../store/uiSlice.js';
import { apiClient } from '../api/client.js';
import { formatDateTime, getHomeRouteForRole } from '../utils/format.js';

function getNavItems(role) {
  if (role === 'admin') {
    return [
      { to: '/admin/dashboard', label: 'Admin Overview', icon: LayoutDashboard },
      { to: '/transactions', label: 'All Transactions', icon: Activity },
      { to: '/refunds', label: 'Refunds', icon: RefreshCcw },
      { to: '/fraud', label: 'Fraud Monitoring', icon: AlertTriangle },
      { to: '/reconciliation', label: 'Reconciliation', icon: FileCheck2 },
      { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { to: '/admin/users-merchants', label: 'Users & Merchants', icon: Users },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
      { to: '/settings', label: 'Profile & Settings', icon: Settings }
    ];
  }

  if (role === 'merchant') {
    return [
      { to: '/merchant/dashboard', label: 'Merchant Dashboard', icon: LayoutDashboard },
      { to: '/payments/new', label: 'Create Payment', icon: CreditCard },
      { to: '/transactions', label: 'Transactions', icon: Activity },
      { to: '/refunds', label: 'Refunds', icon: RefreshCcw },
      { to: '/fraud', label: 'Fraud Alerts', icon: AlertTriangle },
      { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { to: '/merchant/api-keys', label: 'API Keys', icon: KeyRound },
      { to: '/merchant/webhooks', label: 'Webhooks', icon: Webhook },
      { to: '/settings', label: 'Profile & Onboarding', icon: Building2 }
    ];
  }

  return [
    { to: '/customer/dashboard', label: 'Customer Dashboard', icon: LayoutDashboard },
    { to: '/payments/new', label: 'Make a Payment', icon: CreditCard },
    { to: '/transactions', label: 'My Transactions', icon: Activity },
    { to: '/refunds', label: 'My Refunds', icon: RefreshCcw },
    { to: '/analytics', label: 'Spending Analytics', icon: BarChart3 },
    { to: '/settings', label: 'Profile & Settings', icon: Settings }
  ];
}

export function AppLayout({ children }) {
  const { user, merchant } = useSelector((s) => s.auth);
  const { notifications, unreadCount } = useSelector((s) => s.ui);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  useEffect(() => {
    if (!user) return;
    apiClient
      .get('/customers/notifications')
      .then((res) => dispatch(setNotifications(res.data.data)))
      .catch(() => {});
  }, [user, dispatch]);

  const handleMarkAllRead = async () => {
    await apiClient.patch('/customers/notifications/read-all').catch(() => {});
    const res = await apiClient.get('/customers/notifications').catch(() => null);
    if (res) dispatch(setNotifications(res.data.data));
  };

  const handleLogout = async () => {
    await dispatch(logoutThunk());
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <Link to={getHomeRouteForRole(user?.role)} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/30">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">PayShield</span>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-blue-400">
              Sim Gateway
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-800/70 p-3">
          <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
          <p className="truncate text-xs text-slate-400">{user?.email}</p>
          <div className="mt-2 flex items-center justify-between">
            <span className="inline-flex rounded-md bg-blue-500/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-blue-300">
              {user?.role}
            </span>
            {merchant && (
              <span className="truncate text-[11px] text-slate-400">{merchant.merchantCode}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 sm:flex">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Simulated FinTech Sandbox — No Real Funds
            </div>
          </div>

          <div className="relative flex items-center gap-3">
            <Link
              to="/payments/new"
              className="hidden rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 sm:inline-flex"
            >
              + New Simulated Payment
            </Link>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-30 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-sm font-semibold text-slate-900">Notifications</span>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                </div>
                <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No notifications yet
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n._id}
                        className={`rounded-lg p-2.5 text-xs ${
                          n.isRead ? 'bg-slate-50 text-slate-600' : 'bg-blue-50/70 text-slate-900'
                        }`}
                      >
                        <p className="font-semibold">{n.title}</p>
                        <p className="mt-0.5 text-slate-600">{n.message}</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
