import { useCallback, useEffect, useState } from 'react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      const res = await apiClient.get(`/admin/audit-logs?${params.toString()}`);
      setLogs(res.data.data.logs || []);
      setMeta(res.data.meta || { page: 1, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Security Audit Logs</h1>
          <p className="text-sm text-slate-500">
            Immutable record of authentication, financial operations, fraud decisions, and admin
            actions.
          </p>
        </div>
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
          placeholder="Filter by action (e.g. REFUND, FRAUD)"
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
        />
      </div>

      <ErrorBanner message={error} onRetry={loadLogs} />

      {loading ? (
        <LoadingSpinner />
      ) : logs.length === 0 ? (
        <EmptyState title="No audit logs matched" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Resource</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {log.actorId?.email || log.actorType} ({log.actorRole})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {log.resourceType}:{log.resourceId || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        status={log.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED'}
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(log.details || {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
              <span>
                Page {meta.page} of {meta.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border px-3 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border px-3 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
