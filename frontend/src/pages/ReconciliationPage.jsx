import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { FileCheck2, Play } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function ReconciliationPage() {
  const dispatch = useDispatch();
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    try {
      setError('');
      const res = await apiClient.get('/reconciliation/reports');
      const list = res.data.data.reports || [];
      setReports(list);
      if (list[0]) setSelectedReport((prev) => prev || list[0]);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleRun = async (e) => {
    e.preventDefault();
    try {
      setRunning(true);
      const res = await apiClient.post('/reconciliation/run', { notes });
      const report = res.data.data.report;
      setSelectedReport(report);
      setNotes('');
      dispatch(
        addToast({
          type: report.discrepancyCount === 0 ? 'success' : 'warning',
          title: 'Reconciliation Completed',
          message: `${report.totalPaymentsChecked} payments checked, ${report.discrepancyCount} discrepancies.`
        })
      );
      await loadReports();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Reconciliation Failed', message: extractErrorMessage(err) }));
    } finally {
      setRunning(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading reconciliation history..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Transaction &amp; Ledger Reconciliation
        </h1>
        <p className="text-sm text-slate-500">
          Verifies payment transactions and refunds against immutable double-entry ledger records
          without altering history.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={loadReports} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileCheck2 className="h-4 w-4 text-blue-600" />
            Run Reconciliation Audit
          </h2>
          <form onSubmit={handleRun} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Audit Notes</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="End-of-day ledger parity check"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={running}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running ? 'Auditing Ledger...' : 'Run Reconciliation Now'}
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Reconciliation History</h2>
          <div className="mt-4">
            {reports.length === 0 ? (
              <EmptyState title="No reconciliation reports run yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2 font-semibold">Report ID</th>
                      <th className="pb-2 font-semibold">Status</th>
                      <th className="pb-2 font-semibold">Payments</th>
                      <th className="pb-2 font-semibold">Matched</th>
                      <th className="pb-2 font-semibold">Discrepancies</th>
                      <th className="pb-2 font-semibold">Run Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.map((r) => (
                      <tr
                        key={r._id}
                        onClick={() => setSelectedReport(r)}
                        className="cursor-pointer hover:bg-slate-50"
                      >
                        <td className="py-2.5 font-mono text-xs font-semibold text-blue-600">
                          {r.reportId}
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2.5 text-xs tabular-nums">{r.totalPaymentsChecked}</td>
                        <td className="py-2.5 text-xs tabular-nums">{r.matchedCount}</td>
                        <td className="py-2.5 text-xs font-bold tabular-nums text-rose-600">
                          {r.discrepancyCount}
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">
                          {formatDateTime(r.createdAt)}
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

      {selectedReport && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Report Detail: <span className="font-mono">{selectedReport.reportId}</span>
            </h2>
            <StatusBadge status={selectedReport.status} />
          </div>
          <div className="mt-4 grid gap-4 text-sm sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Expected Payment Volume</p>
              <p className="mt-1 font-bold tabular-nums">
                {formatMoney(selectedReport.totalExpectedVolume, 'USD')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Ledger Capture Volume</p>
              <p className="mt-1 font-bold tabular-nums">
                {formatMoney(selectedReport.totalLedgerVolume, 'USD')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Journals Verified</p>
              <p className="mt-1 font-bold tabular-nums">{selectedReport.totalJournalsChecked}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Discrepancies</p>
              <p className="mt-1 font-bold tabular-nums text-rose-600">
                {selectedReport.discrepancyCount}
              </p>
            </div>
          </div>

          {selectedReport.discrepancies?.length > 0 && (
            <div className="mt-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase text-rose-700">
                Detected Discrepancies
              </h3>
              {selectedReport.discrepancies.map((d, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
                >
                  <strong>{d.issueType}</strong> — {d.details} (Expected: {d.expectedAmount},
                  Ledger: {d.ledgerAmount})
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
