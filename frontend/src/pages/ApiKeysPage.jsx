import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

const ALL_SCOPES = ['payments:read', 'payments:write', 'refunds:write', 'webhooks:read'];

export function ApiKeysPage() {
  const dispatch = useDispatch();
  const [keys, setKeys] = useState([]);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState(['payments:read', 'payments:write', 'refunds:write']);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadKeys = useCallback(async () => {
    try {
      setError('');
      const res = await apiClient.get('/merchants/me/api-keys');
      setKeys(res.data.data.apiKeys || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const toggleScope = (scope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    try {
      const res = await apiClient.post('/merchants/me/api-keys', { name, scopes });
      setNewlyCreatedKey(res.data.data.rawKey);
      setName('');
      dispatch(addToast({ type: 'success', title: 'API Key Generated', message: 'Copy and store your key securely.' }));
      await loadKeys();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    try {
      await apiClient.delete(`/merchants/me/api-keys/${revokeTarget._id}`);
      dispatch(addToast({ type: 'info', title: 'API Key Revoked', message: `${revokeTarget.keyPrefix}... is now inactive.` }));
      setRevokeTarget(null);
      await loadKeys();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  };

  if (loading) return <LoadingSpinner label="Loading merchant API keys..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Merchant API Key Management
        </h1>
        <p className="text-sm text-slate-500">
          API keys are SHA-256 hashed at rest. Raw keys are displayed only once upon generation.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={loadKeys} />

      {newlyCreatedKey && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
          <p className="text-sm font-semibold text-emerald-900">
            New API Key Secret (save now — never shown again):
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-white px-3.5 py-2 font-mono text-xs text-slate-900 break-all border border-emerald-200">
              {newlyCreatedKey}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(newlyCreatedKey);
                dispatch(addToast({ type: 'info', title: 'Copied', message: 'API key copied to clipboard.' }));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-blue-600" />
            Generate New Key
          </h2>
          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Key Label</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Checkout Backend Server"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Allowed Scopes</label>
              <div className="mt-2 space-y-2">
                {ALL_SCOPES.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={scopes.includes(s)}
                      onChange={() => toggleScope(s)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span className="font-mono">{s}</span>
                  </label>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Create API Key
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Issued Keys</h2>
          <div className="mt-4">
            {keys.length === 0 ? (
              <EmptyState title="No API keys created yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2 font-semibold">Name</th>
                      <th className="pb-2 font-semibold">Prefix</th>
                      <th className="pb-2 font-semibold">Scopes</th>
                      <th className="pb-2 font-semibold">Status</th>
                      <th className="pb-2 font-semibold">Last Used</th>
                      <th className="pb-2 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {keys.map((k) => (
                      <tr key={k._id}>
                        <td className="py-3 font-medium text-slate-900">{k.name}</td>
                        <td className="py-3 font-mono text-xs text-slate-600">{k.keyPrefix}...</td>
                        <td className="py-3 text-xs text-slate-500">{k.scopes.join(', ')}</td>
                        <td className="py-3">
                          <StatusBadge status={k.status} />
                        </td>
                        <td className="py-3 text-xs text-slate-500">
                          {formatDateTime(k.lastUsedAt)}
                        </td>
                        <td className="py-3">
                          {k.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(k)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Revoke
                            </button>
                          )}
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

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke API Key"
        message={`Revoking "${revokeTarget?.name}" (${revokeTarget?.keyPrefix}...) will immediately reject all API calls using this key.`}
        confirmLabel="Revoke Key"
        onConfirm={handleRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
