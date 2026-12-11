import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { AlertTriangle, CheckCircle2, CreditCard, DollarSign, Landmark, RefreshCcw } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatCard } from '../components/StatCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';

export function MerchantDashboard() {
  const lastTick = useSelector((s) => s.ui.lastRealtimeTick);
  const [profile, setProfile] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [txns, setTxns] = useState([]);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [meRes, analyticsRes, txnsRes, ledgerRes] = await Promise.all([
        apiClient.get('/merchants/me'),
        apiClient.get('/analytics'),
        apiClient.get('/payments/transactions?limit=7'),
        apiClient.get('/merchants/me/ledger?limit=8')
      ]);
      setProfile(meRes.data.data);
      setAnalytics(analyticsRes.data.data.overview);
      setTxns(txnsRes.data.data.transactions || []);
      setLedgerEntries(ledgerRes.data.data.entries || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, lastTick]);

  if (loading) return <LoadingSpinner label="Loading merchant dashboard..." />;

  const merchant = profile?.merchant;
  const ledgerAccount = profile?.ledgerAccount;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {merchant?.businessName || 'Merchant Dashboard'}
            </h1>
            <StatusBadge status={merchant?.onboardingStatus || 'pending'} />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Merchant Code: <span className="font-mono">{merchant?.merchantCode}</span> · Fee Rate:{' '}
            {((merchant?.feeBps || 200) / 100).toFixed(2)}%
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/merchant/api-keys"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage API Keys
          </Link>
          <Link
            to="/payments/new"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <CreditCard className="h-4 w-4" />
            Create Payment Order
          </Link>
        </div>
      </div>

      {merchant?.onboardingStatus !== 'verified' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            Merchant onboarding status is currently <strong>{merchant?.onboardingStatus}</strong>.
            Complete your business details in Profile &amp; Onboarding for admin verification.
          </span>
          <Link
            to="/settings"
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Complete Onboarding
          </Link>
        </div>
      )}

      <ErrorBanner message={error} onRetry={loadData} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Ledger Payable Balance"
          value={formatMoney(ledgerAccount?.liveBalance || 0, ledgerAccount?.currency || 'USD')}
          subtitle="Computed live from LedgerEntries"
          icon={Landmark}
          accent="blue"
        />
        <StatCard
          title="Processed Volume"
          value={formatMoney(analytics?.totalProcessedAmount || 0, 'USD')}
          subtitle={`${analytics?.successRate || 0}% success rate`}
          icon={DollarSign}
          accent="emerald"
        />
        <StatCard
          title="Refunded Total"
          value={formatMoney(analytics?.totalRefundedAmount || 0, 'USD')}
          subtitle={`${analytics?.refundCount || 0} completed refund(s)`}
          icon={RefreshCcw}
          accent="indigo"
        />
        <StatCard
          title="Fraud Alerts"
          value={analytics?.fraudAlertsTotal || 0}
          subtitle={`${analytics?.fraudByLevel?.HIGH || 0} high risk`}
          icon={AlertTriangle}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Transactions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <Link to="/transactions" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              All Transactions →
            </Link>
          </div>
          <div className="mt-4">
            {txns.length === 0 ? (
              <EmptyState title="No merchant transactions yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2 font-semibold">ID</th>
                      <th className="pb-2 font-semibold">Method</th>
                      <th className="pb-2 font-semibold">Amount</th>
                      <th className="pb-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txns.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50">
                        <td className="py-2.5 font-mono text-xs">
                          <Link
                            to={`/transactions/${t.transactionId}`}
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            {t.transactionId}
                          </Link>
                        </td>
                        <td className="py-2.5 text-xs text-slate-600">{t.paymentMethod}</td>
                        <td className="py-2.5 font-semibold tabular-nums text-slate-900">
                          {formatMoney(t.amount, t.currency)}
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={t.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Immutable Ledger Journal History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Double-Entry Ledger History
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Immutable
            </span>
          </div>
          <div className="mt-4">
            {ledgerEntries.length === 0 ? (
              <EmptyState title="No ledger entries posted yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2 font-semibold">Journal</th>
                      <th className="pb-2 font-semibold">Type</th>
                      <th className="pb-2 font-semibold">Dir</th>
                      <th className="pb-2 font-semibold">Amount</th>
                      <th className="pb-2 font-semibold">Posted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledgerEntries.map((e) => (
                      <tr key={e._id}>
                        <td className="py-2.5 font-mono text-xs text-slate-700">{e.journalRef}</td>
                        <td className="py-2.5 text-xs text-slate-600">{e.entryType}</td>
                        <td className="py-2.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                              e.direction === 'CREDIT'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {e.direction}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold tabular-nums text-slate-900">
                          {formatMoney(e.amount, e.currency)}
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">
                          {formatDateTime(e.postedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
