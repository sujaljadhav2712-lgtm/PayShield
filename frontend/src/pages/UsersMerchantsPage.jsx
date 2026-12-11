import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function UsersMerchantsPage() {
  const dispatch = useDispatch();
  const [tab, setTab] = useState('merchants');
  const [merchants, setMerchants] = useState([]);
  const [users, setUsers] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [mRes, uRes] = await Promise.all([
        apiClient.get('/admin/merchants'),
        apiClient.get('/admin/users?limit=50')
      ]);
      setMerchants(mRes.data.data.merchants || []);
      setUsers(uRes.data.data.users || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const executeAction = async () => {
    if (!confirmState) return;
    try {
      if (confirmState.kind === 'merchant') {
        await apiClient.patch(`/admin/merchants/${confirmState.id}`, confirmState.payload);
      } else {
        await apiClient.patch(`/admin/users/${confirmState.id}/status`, confirmState.payload);
      }
      dispatch(addToast({ type: 'success', title: 'Updated', message: confirmState.successMsg }));
      setConfirmState(null);
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
      setConfirmState(null);
    }
  };

  if (loading) return <LoadingSpinner label="Loading platform users and merchants..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            User &amp; Merchant Administration
          </h1>
          <p className="text-sm text-slate-500">
            Verify merchant onboarding, enforce account suspensions, and inspect limits.
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('merchants')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === 'merchants' ? 'bg-blue-600 text-white' : 'text-slate-600'
            }`}
          >
            Merchants ({merchants.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === 'users' ? 'bg-blue-600 text-white' : 'text-slate-600'
            }`}
          >
            Users ({users.length})
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {tab === 'merchants' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Merchant</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Onboarding</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Per-Txn Limit</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {merchants.map((m) => (
                  <tr key={m._id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{m.businessName}</p>
                      <p className="font-mono text-xs text-slate-500">{m.merchantCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.userId?.email || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.onboardingStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                      {formatMoney(m.perTransactionLimit, m.settlementCurrency)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {m.onboardingStatus !== 'verified' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                kind: 'merchant',
                                id: m._id,
                                payload: { onboardingStatus: 'verified' },
                                title: 'Verify Merchant Onboarding',
                                message: `Mark ${m.businessName} as verified?`,
                                confirmLabel: 'Verify Merchant',
                                variant: 'primary',
                                successMsg: `${m.businessName} onboarding verified.`
                              })
                            }
                            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Verify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'merchant',
                              id: m._id,
                              payload: {
                                status: m.status === 'active' ? 'suspended' : 'active'
                              },
                              title:
                                m.status === 'active'
                                  ? 'Suspend Merchant Account'
                                  : 'Reactivate Merchant Account',
                              message: `Change status of ${m.businessName} to ${
                                m.status === 'active' ? 'suspended' : 'active'
                              }?`,
                              confirmLabel: m.status === 'active' ? 'Suspend' : 'Reactivate',
                              variant: m.status === 'active' ? 'danger' : 'primary',
                              successMsg: `${m.businessName} status updated.`
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            m.status === 'active'
                              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                          }`}
                        >
                          {m.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Last Login</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold uppercase text-slate-700">
                      {u.role}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(u.lastLoginAt)}
                    </td>
                    <td className="px-4 py-3">
                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'user',
                              id: u._id,
                              payload: {
                                status: u.status === 'active' ? 'suspended' : 'active'
                              },
                              title:
                                u.status === 'active' ? 'Suspend User' : 'Activate User',
                              message: `Update user ${u.email} status to ${
                                u.status === 'active' ? 'suspended' : 'active'
                              }?`,
                              confirmLabel: u.status === 'active' ? 'Suspend' : 'Activate',
                              variant: u.status === 'active' ? 'danger' : 'primary',
                              successMsg: `User ${u.email} updated.`
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            u.status === 'active'
                              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                          }`}
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        variant={confirmState?.variant || 'primary'}
        onConfirm={executeAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
