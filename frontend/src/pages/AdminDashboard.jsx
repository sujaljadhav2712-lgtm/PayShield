import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { AlertTriangle, Building2, CheckCircle2, DollarSign, FileCheck2 } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatCard } from '../components/StatCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';

export function AdminDashboard() {
  const lastTick = useSelector((s) => s.ui.lastRealtimeTick);
  const [analytics, setAnalytics] = useState(null);
  const [merchants, setMerchants] = useState([]);
  const [ledgerData, setLedgerData] = useState({ accounts: [], recentEntries: [] });
  const [alerts, setAlerts] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [anaRes, merRes, ledRes, frdRes, recRes] = await Promise.all([
        apiClient.get('/analytics'),
        apiClient.get('/admin/merchants'),
        apiClient.get('/admin/ledger'),
        apiClient.get('/fraud/alerts?limit=5'),
        apiClient.get('/reconciliation/reports?limit=3')
      ]);
      setAnalytics(anaRes.data.data);
      setMerchants(merRes.data.data.merchants || []);
      setLedgerData(ledRes.data.data);
      setAlerts(frdRes.data.data.alerts || []);
      setReports(recRes.data.data.reports || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, lastTick]);

  if (loading) return <LoadingSpinner label="Loading platform administration console..." />;

  const ov = analytics?.overview || {};
  const latestReport = reports[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Administrator System Console
          </h1>
          <p className="text-sm text-slate-500">
            Platform-wide payment telemetry, ledger accounts, fraud alerts, and reconciliation.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/reconciliation"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileCheck2 className="h-4 w-4" />
            Reconciliation
          </Link>
          <Link
            to="/fraud"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <AlertTriangle className="h-4 w-4" />
            Review Fraud Queue
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Platform Processed Volume"
          value={formatMoney(ov.totalProcessedAmount || 0, 'USD')}
          subtitle={`Fee revenue: ${formatMoney(ov.totalFeeAmount || 0, 'USD')}`}
          icon={DollarSign}
          accent="blue"
        />
        <StatCard
          title="Gateway Success Rate"
          value={`${ov.successRate || 0}%`}
          subtitle={`${ov.successfulCount || 0} / ${ov.totalTransactions || 0} txns`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Registered Merchants"
          value={merchants.length}
          subtitle={`${merchants.filter((m) => m.status === 'active').length} active`}
          icon={Building2}
          accent="indigo"
        />
        <StatCard
          title="Fraud Alerts"
          value={ov.fraudAlertsTotal || 0}
          subtitle={`Latest Recon: ${latestReport?.status || 'NONE'}`}
          icon={AlertTriangle}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Platform Ledger Accounts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Platform &amp; Participant Ledger Accounts
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-2 font-semibold">Account Code</th>
                  <th className="pb-2 font-semibold">Type</th>
                  <th className="pb-2 font-semibold">Live Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerData.accounts.slice(0, 8).map((acc) => (
                  <tr key={acc._id}>
                    <td className="py-2.5 font-mono text-xs text-slate-800">{acc.accountCode}</td>
                    <td className="py-2.5 text-xs text-slate-500">
                      {acc.ownerType} · {acc.type}
                    </td>
                    <td className="py-2.5 font-semibold tabular-nums text-slate-900">
                      {formatMoney(acc.liveBalance, acc.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Fraud Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Suspicious Activity</h2>
            <Link to="/fraud" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              Manage Queue →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {alerts.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">No fraud alerts recorded.</p>
            ) : (
              alerts.map((a) => (
                <div
                  key={a._id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {a.alertId}
                      </span>
                      <StatusBadge status={a.riskLevel} />
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {a.merchantId?.businessName} · Score: {a.riskScore}/100 ·{' '}
                      {formatDateTime(a.createdAt)}
                    </p>
                  </div>
                  <Link
                    to="/fraud"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Review
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
