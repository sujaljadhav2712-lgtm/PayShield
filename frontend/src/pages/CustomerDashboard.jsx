import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Activity, ArrowUpRight, CheckCircle2, CreditCard, PlusCircle, Wallet } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatCard } from '../components/StatCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function CustomerDashboard() {
  const dispatch = useDispatch();
  const lastTick = useSelector((s) => s.ui.lastRealtimeTick);

  const [wallet, setWallet] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [txns, setTxns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topupAmount, setTopupAmount] = useState('100');
  const [topupLoading, setTopupLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [walletRes, analyticsRes, txnsRes] = await Promise.all([
        apiClient.get('/customers/wallet'),
        apiClient.get('/analytics'),
        apiClient.get('/payments/transactions?limit=8')
      ]);
      setWallet(walletRes.data.data.wallet);
      setAnalytics(analyticsRes.data.data.overview);
      setTxns(txnsRes.data.data.transactions || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, lastTick]);

  const handleWalletTopup = async (e) => {
    e.preventDefault();
    const minor = Math.round(Number(topupAmount) * 100);
    if (!Number.isFinite(minor) || minor < 100) return;

    try {
      setTopupLoading(true);
      await apiClient.post('/customers/wallet/topup', { amount: minor, currency: 'USD' });
      dispatch(
        addToast({
          type: 'success',
          title: 'Simulated Wallet Funded',
          message: `Added ${formatMoney(minor, 'USD')} via balanced ledger journal.`
        })
      );
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Top-up Failed', message: extractErrorMessage(err) }));
    } finally {
      setTopupLoading(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading customer portal..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Dashboard</h1>
          <p className="text-sm text-slate-500">
            Simulated wallet balance derived from immutable ledger entries and personal payments.
          </p>
        </div>
        <Link
          to="/payments/new"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <CreditCard className="h-4 w-4" />
          Initiate Simulated Payment
        </Link>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Simulated Wallet Balance"
          value={formatMoney(wallet?.liveBalance || 0, wallet?.currency || 'USD')}
          subtitle={`Ledger Account: ${wallet?.accountCode || '—'}`}
          icon={Wallet}
          accent="blue"
        />
        <StatCard
          title="Total Spent"
          value={formatMoney(analytics?.totalProcessedAmount || 0, 'USD')}
          subtitle={`${analytics?.successfulCount || 0} successful payments`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Total Attempts"
          value={analytics?.totalTransactions || 0}
          subtitle={`${analytics?.successRate || 0}% success rate`}
          icon={Activity}
          accent="indigo"
        />
        <StatCard
          title="Refunds Received"
          value={formatMoney(analytics?.totalRefundedAmount || 0, 'USD')}
          subtitle={`${analytics?.refundCount || 0} refund(s) processed`}
          icon={ArrowUpRight}
          accent="amber"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Simulated Wallet Top-Up */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Simulated Wallet Top-Up</h2>
          <p className="mt-1 text-xs text-slate-500">
            Credits your simulated wallet via a balanced double-entry journal (`PLATFORM_CLEARING`
            → `CUSTOMER_WALLET`).
          </p>
          <form onSubmit={handleWalletTopup} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount (USD)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={topupLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              {topupLoading ? 'Posting Journal...' : 'Add Simulated Funds'}
            </button>
          </form>
        </div>

        {/* Recent Transactions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Personal Transactions</h2>
            <Link to="/transactions" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View All →
            </Link>
          </div>
          <div className="mt-4">
            {txns.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Initiate your first simulated payment to see live ledger tracking."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2.5 font-semibold">Transaction</th>
                      <th className="pb-2.5 font-semibold">Merchant</th>
                      <th className="pb-2.5 font-semibold">Amount</th>
                      <th className="pb-2.5 font-semibold">Status</th>
                      <th className="pb-2.5 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txns.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50/70">
                        <td className="py-3 font-mono text-xs">
                          <Link
                            to={`/transactions/${t.transactionId}`}
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            {t.transactionId}
                          </Link>
                          {t.isSeededDemo && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                              Seeded
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-xs text-slate-700">
                          {t.merchantId?.businessName || 'Merchant'}
                        </td>
                        <td className="py-3 font-semibold tabular-nums text-slate-900">
                          {formatMoney(t.amount, t.currency)}
                        </td>
                        <td className="py-3">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="py-3 text-xs text-slate-500">{formatDateTime(t.createdAt)}</td>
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
