import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { RefreshCcw } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function RefundsPage() {
  const dispatch = useDispatch();
  const lastTick = useSelector((s) => s.ui.lastRealtimeTick);

  const [refunds, setRefunds] = useState([]);
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [amountDisplay, setAmountDisplay] = useState('');
  const [reason, setReason] = useState('Customer requested refund');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [refRes, ordRes] = await Promise.all([
        apiClient.get('/refunds?limit=30'),
        apiClient.get('/payments/orders?status=SUCCESS&limit=30')
      ]);
      setRefunds(refRes.data.data.refunds || []);
      const orders = (ordRes.data.data.orders || []).filter(
        (o) => o.amount - (o.refundedAmount || 0) > 0
      );
      setEligibleOrders(orders);
      if (orders[0]) {
        setSelectedOrderId((prev) => prev || orders[0].orderId);
        if (!amountDisplay) {
          setAmountDisplay(((orders[0].amount - (orders[0].refundedAmount || 0)) / 100).toFixed(2));
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [amountDisplay]);

  useEffect(() => {
    loadData();
  }, [loadData, lastTick]);

  const selectedOrder = eligibleOrders.find((o) => o.orderId === selectedOrderId);

  const handleConfirmRefund = async () => {
    if (!selectedOrder) return;
    const minor = Math.round(Number(amountDisplay) * 100);
    if (!Number.isFinite(minor) || minor <= 0) return;

    try {
      setSubmitting(true);
      await apiClient.post(`/refunds/${selectedOrder.orderId}`, {
        amount: minor,
        reason
      });
      dispatch(
        addToast({
          type: 'success',
          title: 'Refund Completed',
          message: `Refunded ${formatMoney(minor, selectedOrder.currency)} for ${selectedOrder.orderId}.`
        })
      );
      setConfirmOpen(false);
      setSelectedOrderId('');
      setAmountDisplay('');
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Refund Error', message: extractErrorMessage(err) }));
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading refund records..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Refund Management</h1>
        <p className="text-sm text-slate-500">
          Issue full or partial refunds with atomic double-entry reversing ledger entries.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Issue Refund Form */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <RefreshCcw className="h-4 w-4 text-blue-600" />
            Issue New Refund
          </h2>
          {eligibleOrders.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No refundable SUCCESS payment orders available right now.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Eligible Payment Order
                </label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => {
                    const ord = eligibleOrders.find((o) => o.orderId === e.target.value);
                    setSelectedOrderId(e.target.value);
                    if (ord) {
                      setAmountDisplay(
                        ((ord.amount - (ord.refundedAmount || 0)) / 100).toFixed(2)
                      );
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {eligibleOrders.map((o) => (
                    <option key={o._id} value={o.orderId}>
                      {o.orderId} — Rem:{' '}
                      {formatMoney(o.amount - (o.refundedAmount || 0), o.currency)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Refund Amount ({selectedOrder?.currency || 'USD'})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amountDisplay}
                  onChange={(e) => setAmountDisplay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Reason</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Submit Refund
              </button>
            </div>
          )}
        </div>

        {/* Refund History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Refund History</h2>
          <div className="mt-4">
            {refunds.length === 0 ? (
              <EmptyState title="No refunds issued yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-2 font-semibold">Refund ID</th>
                      <th className="pb-2 font-semibold">Order</th>
                      <th className="pb-2 font-semibold">Type</th>
                      <th className="pb-2 font-semibold">Amount</th>
                      <th className="pb-2 font-semibold">Status</th>
                      <th className="pb-2 font-semibold">Journal</th>
                      <th className="pb-2 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {refunds.map((r) => (
                      <tr key={r._id}>
                        <td className="py-3 font-mono text-xs font-semibold text-slate-800">
                          {r.refundId}
                        </td>
                        <td className="py-3 font-mono text-xs">
                          <Link
                            to={`/transactions/${r.paymentOrderId?.orderId}`}
                            className="text-blue-600 hover:underline"
                          >
                            {r.paymentOrderId?.orderId}
                          </Link>
                        </td>
                        <td className="py-3 text-xs text-slate-600">{r.refundType}</td>
                        <td className="py-3 font-semibold tabular-nums text-slate-900">
                          {formatMoney(r.amount, r.currency)}
                        </td>
                        <td className="py-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-3 font-mono text-xs text-slate-500">{r.journalRef}</td>
                        <td className="py-3 text-xs text-slate-500">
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

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Atomic Refund"
        message={`Issue ${amountDisplay} ${selectedOrder?.currency || 'USD'} refund on order ${selectedOrder?.orderId}? Reversing ledger entries will be posted immediately.`}
        confirmLabel="Confirm Refund"
        variant="primary"
        loading={submitting}
        onConfirm={handleConfirmRefund}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
