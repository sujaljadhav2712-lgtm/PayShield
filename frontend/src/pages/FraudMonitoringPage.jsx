import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ShieldAlert, Sliders } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function FraudMonitoringPage() {
  const user = useSelector((s) => s.auth.user);
  const lastTick = useSelector((s) => s.ui.lastRealtimeTick);
  const dispatch = useDispatch();

  const [tab, setTab] = useState('alerts');
  const [alerts, setAlerts] = useState([]);
  const [rules, setRules] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reviewingAlert, setReviewingAlert] = useState(null);
  const [reviewAction, setReviewAction] = useState('UNDER_REVIEW');
  const [reviewNotes, setReviewNotes] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const params = statusFilter ? `?status=${statusFilter}` : '';
      const [alertRes, ruleRes] = await Promise.all([
        apiClient.get(`/fraud/alerts${params}`),
        apiClient.get('/fraud/rules')
      ]);
      setAlerts(alertRes.data.data.alerts || []);
      setRules(ruleRes.data.data.rules || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, lastTick]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewingAlert) return;
    try {
      await apiClient.patch(`/fraud/alerts/${reviewingAlert.alertId}/review`, {
        action: reviewAction,
        notes: reviewNotes
      });
      dispatch(
        addToast({
          type: 'success',
          title: 'Fraud Decision Logged',
          message: `Alert ${reviewingAlert.alertId} updated to ${reviewAction}.`
        })
      );
      setReviewingAlert(null);
      setReviewNotes('');
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Review Error', message: extractErrorMessage(err) }));
    }
  };

  const handleToggleRule = async (rule) => {
    try {
      await apiClient.patch(`/fraud/rules/${rule.code}`, {
        enabled: !rule.enabled
      });
      dispatch(
        addToast({
          type: 'info',
          title: 'Fraud Rule Updated',
          message: `${rule.code} is now ${!rule.enabled ? 'enabled' : 'disabled'}.`
        })
      );
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Update Error', message: extractErrorMessage(err) }));
    }
  };

  if (loading) return <LoadingSpinner label="Loading fraud intelligence..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Fraud Detection &amp; Risk Monitoring
          </h1>
          <p className="text-sm text-slate-500">
            Suspicious activity is scored and flagged separately from admin-confirmed fraud.
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'alerts' ? 'bg-blue-600 text-white' : 'text-slate-600'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Alerts ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'rules' ? 'bg-blue-600 text-white' : 'text-slate-600'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" /> Detection Rules ({rules.length})
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {tab === 'alerts' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Alert Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="CONFIRMED_FRAUD">CONFIRMED_FRAUD</option>
              <option value="FALSE_POSITIVE">FALSE_POSITIVE</option>
              <option value="DISMISSED">DISMISSED</option>
            </select>
          </div>

          {alerts.length === 0 ? (
            <EmptyState
              title="No fraud alerts found"
              description="Transactions exceeding risk thresholds appear here automatically."
            />
          ) : (
            <div className="space-y-3">
              {alerts.map((a) => (
                <div
                  key={a._id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {a.alertId}
                        </span>
                        <StatusBadge status={a.riskLevel} />
                        <StatusBadge status={a.status} />
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                          Risk Score: {a.riskScore}/100
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Merchant: <strong>{a.merchantId?.businessName || '—'}</strong> · Txn:{' '}
                        <Link
                          to={`/transactions/${a.transactionId?.transactionId}`}
                          className="font-mono text-blue-600 hover:underline"
                        >
                          {a.transactionId?.transactionId}
                        </Link>{' '}
                        ({formatMoney(a.transactionId?.amount, a.transactionId?.currency)}) ·{' '}
                        {formatDateTime(a.createdAt)}
                      </p>
                    </div>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingAlert(a);
                          setReviewAction(
                            a.status === 'OPEN' ? 'UNDER_REVIEW' : a.status
                          );
                        }}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Review Decision
                      </button>
                    )}
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {a.triggeredRules.map((r, i) => (
                      <div key={i} className="rounded-xl bg-slate-50 p-3 text-xs">
                        <div className="flex justify-between font-semibold text-slate-800">
                          <span>{r.ruleName}</span>
                          <span className="text-rose-600">+{r.score}</span>
                        </div>
                        <p className="mt-0.5 text-slate-500">{r.details}</p>
                      </div>
                    ))}
                  </div>

                  {a.decisionLog?.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      Latest decision: <strong>{a.decisionLog[a.decisionLog.length - 1].action}</strong>{' '}
                      — {a.decisionLog[a.decisionLog.length - 1].notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Rule Code</th>
                <th className="px-4 py-3 font-semibold">Name &amp; Description</th>
                <th className="px-4 py-3 font-semibold">Weight</th>
                <th className="px-4 py-3 font-semibold">Thresholds</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r._id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {r.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{r.name}</p>
                    <p className="text-xs text-slate-500">{r.description}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">+{r.weight}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {JSON.stringify(r.thresholdConfig)}
                  </td>
                  <td className="px-4 py-3">
                    {user?.role === 'admin' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleRule(r)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          r.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {r.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    ) : (
                      <StatusBadge status={r.enabled ? 'ACTIVE' : 'CANCELLED'} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Decision Modal */}
      {reviewingAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-900">
              Review Alert {reviewingAlert.alertId}
            </h3>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Decision</label>
                <select
                  value={reviewAction}
                  onChange={(e) => setReviewAction(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                  <option value="FALSE_POSITIVE">FALSE_POSITIVE (Clear Transaction)</option>
                  <option value="DISMISSED">DISMISSED (Clear Transaction)</option>
                  <option value="CONFIRMED_FRAUD">CONFIRMED_FRAUD</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Analyst Notes</label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Document investigation rationale..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReviewingAlert(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Save Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
