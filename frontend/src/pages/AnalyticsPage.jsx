import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Activity, CheckCircle2, DollarSign, ShieldAlert } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatMoney } from '../utils/format.js';
import { StatCard } from '../components/StatCard.jsx';
import { ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';

const PIE_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#6366F1'];

export function AnalyticsPage() {
  const [period, setPeriod] = useState('daily');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiClient.get(`/analytics?period=${period}`);
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) return <LoadingSpinner label="Running database analytics aggregations..." />;

  const ov = data?.overview || {};
  const trends = (data?.trends || []).map((t) => ({
    ...t,
    volumeDollars: Number((t.processedVolume / 100).toFixed(2))
  }));
  const methods = (data?.methodBreakdown || []).map((m) => ({
    ...m,
    volumeDollars: Number((m.volume / 100).toFixed(2))
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics &amp; Financial Reports
          </h1>
          <p className="text-sm text-slate-500">
            Computed directly via MongoDB aggregation pipelines.
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          {['daily', 'weekly', 'monthly'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize ${
                period === p ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadAnalytics} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Processed Volume"
          value={formatMoney(ov.totalProcessedAmount || 0, 'USD')}
          subtitle={`Fees: ${formatMoney(ov.totalFeeAmount || 0, 'USD')}`}
          icon={DollarSign}
          accent="blue"
        />
        <StatCard
          title="Success Rate"
          value={`${ov.successRate || 0}%`}
          subtitle={`${ov.successfulCount || 0} succeeded / ${ov.failedCount || 0} failed`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Total Refunds"
          value={formatMoney(ov.totalRefundedAmount || 0, 'USD')}
          subtitle={`${ov.refundCount || 0} refunds`}
          icon={Activity}
          accent="indigo"
        />
        <StatCard
          title="Fraud Alerts"
          value={ov.fraudAlertsTotal || 0}
          subtitle={`High: ${ov.fraudByLevel?.HIGH || 0} · Med: ${ov.fraudByLevel?.MEDIUM || 0}`}
          icon={ShieldAlert}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Processed Volume Trend (USD)</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="volumeDollars"
                  name="Volume ($)"
                  stroke="#2563EB"
                  fill="#93C5FD"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Success vs Failed Transactions
          </h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="successCount" name="Succeeded" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failedCount" name="Failed" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Payment Method Share</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={methods}
                  dataKey="count"
                  nameKey="method"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {methods.map((_entry, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {data?.merchantPerformance?.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Top Merchant Performance
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="pb-2 font-semibold">Merchant</th>
                    <th className="pb-2 font-semibold">Success / Total</th>
                    <th className="pb-2 font-semibold">Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.merchantPerformance.map((m) => (
                    <tr key={m.merchantId}>
                      <td className="py-2.5 font-medium text-slate-900">{m.businessName}</td>
                      <td className="py-2.5 text-xs text-slate-600 tabular-nums">
                        {m.successCount} / {m.totalCount}
                      </td>
                      <td className="py-2.5 font-semibold tabular-nums text-slate-900">
                        {formatMoney(m.processedVolume, 'USD')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
