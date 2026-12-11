import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Printer, RefreshCcw, ShieldAlert } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

export function TransactionDetailPage() {
  const { id } = useParams();
  const dispatch = useDispatch();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Customer requested refund');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refundLoading, setRefundLoading] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiClient.get(`/payments/transactions/${id}`);
      const data = res.data.data;
      setDetail(data);
      if (data.order) {
        const remaining = (data.order.amount - (data.order.refundedAmount || 0)) / 100;
        setRefundAmount(remaining > 0 ? remaining.toFixed(2) : '');
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleIssueRefund = async () => {
    if (!detail?.order) return;
    const minor = Math.round(Number(refundAmount) * 100);
    if (!Number.isFinite(minor) || minor <= 0) return;

    try {
      setRefundLoading(true);
      await apiClient.post(`/refunds/${detail.order.orderId}`, {
        amount: minor,
        reason: refundReason
      });
      dispatch(
        addToast({
          type: 'success',
          title: 'Refund Issued',
          message: `Reversed ${formatMoney(minor, detail.order.currency)} via double-entry ledger.`
        })
      );
      setConfirmOpen(false);
      await loadDetail();
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Refund Failed',
          message: extractErrorMessage(err)
        })
      );
      setConfirmOpen(false);
    } finally {
      setRefundLoading(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading transaction receipt & ledger..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadDetail} />;
  if (!detail) return null;

  const { transaction: txn, order, ledgerEntries = [], refunds = [], fraudAlerts = [] } = detail;
  const remainingRefundable = order ? order.amount - (order.refundedAmount || 0) : 0;
  const totalDebits = ledgerEntries
    .filter((e) => e.direction === 'DEBIT')
    .reduce((a, b) => a + b.amount, 0);
  const totalCredits = ledgerEntries
    .filter((e) => e.direction === 'CREDIT')
    .reduce((a, b) => a + b.amount, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-slate-900">
              {txn?.transactionId || order?.orderId}
            </h1>
            <StatusBadge status={order?.status || txn?.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Order: <span className="font-mono">{order?.orderId}</span> · Receipt:{' '}
            <span className="font-mono">{order?.receiptNumber || 'Not issued'}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          Print Receipt
        </button>
      </div>

      {/* Receipt & Lifecycle */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Payment Receipt Summary</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Gross Amount</dt>
              <dd className="mt-1 font-bold tabular-nums text-slate-900">
                {formatMoney(order?.amount, order?.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Gateway Fee</dt>
              <dd className="mt-1 font-semibold tabular-nums text-slate-700">
                {formatMoney(txn?.feeAmount || 0, order?.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Refunded</dt>
              <dd className="mt-1 font-semibold tabular-nums text-indigo-700">
                {formatMoney(order?.refundedAmount || 0, order?.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Merchant</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {order?.merchantId?.businessName || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Method</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {txn?.paymentMethod || '—'} ({txn?.cardLast4 || '—'})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Processed At</dt>
              <dd className="mt-1 text-xs text-slate-700">
                {formatDateTime(txn?.processedAt || order?.createdAt)}
              </dd>
            </div>
          </dl>

          <h3 className="mt-6 border-t border-slate-100 pt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            State Machine Lifecycle
          </h3>
          <ol className="mt-3 space-y-2">
            {(order?.statusHistory || []).map((step, idx) => (
              <li key={idx} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <StatusBadge status={step.status} />
                  <span className="text-slate-700">{step.reason}</span>
                </div>
                <span className="text-slate-400">{formatDateTime(step.changedAt)}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Refund Action Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <RefreshCcw className="h-4 w-4 text-blue-600" />
            Refund Controls
          </h2>
          {order?.status === 'SUCCESS' && remainingRefundable > 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-xs text-slate-500">
                Remaining refundable:{' '}
                <strong className="text-slate-900">
                  {formatMoney(remainingRefundable, order.currency)}
                </strong>
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Refund Amount ({order.currency})
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={(remainingRefundable / 100).toFixed(2)}
                  step="0.01"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Issue Refund
              </button>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              Refunds are available only for SUCCESS orders with remaining balance.
            </p>
          )}

          {refunds.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold uppercase text-slate-500">Refund History</h3>
              <ul className="mt-2 space-y-2 text-xs">
                {refunds.map((r) => (
                  <li key={r._id} className="flex justify-between rounded-lg bg-slate-50 p-2">
                    <span className="font-mono">{r.refundId}</span>
                    <span className="font-semibold">
                      {formatMoney(r.amount, r.currency)} ({r.refundType})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Double-Entry Ledger Entries */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Double-Entry Ledger Journal Records
          </h2>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 tabular-nums">
            Debits: {formatMoney(totalDebits, order?.currency)} = Credits:{' '}
            {formatMoney(totalCredits, order?.currency)}
          </span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="pb-2 font-semibold">Journal Ref</th>
                <th className="pb-2 font-semibold">Account</th>
                <th className="pb-2 font-semibold">Entry Type</th>
                <th className="pb-2 font-semibold">Direction</th>
                <th className="pb-2 font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgerEntries.map((entry) => (
                <tr key={entry._id}>
                  <td className="py-2.5 font-mono text-xs text-slate-700">{entry.journalRef}</td>
                  <td className="py-2.5 font-mono text-xs text-slate-800">{entry.accountCode}</td>
                  <td className="py-2.5 text-xs text-slate-600">{entry.entryType}</td>
                  <td className="py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                        entry.direction === 'DEBIT'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {entry.direction}
                    </span>
                  </td>
                  <td className="py-2.5 font-semibold tabular-nums text-slate-900">
                    {formatMoney(entry.amount, entry.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fraud Alerts */}
      {fraudAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-amber-950">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            Fraud Evaluation &amp; Alerts
          </h2>
          {fraudAlerts.map((a) => (
            <div key={a._id} className="mt-3 rounded-xl bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold">{a.alertId}</span>
                <div className="flex gap-2">
                  <StatusBadge status={a.riskLevel} />
                  <StatusBadge status={a.status} />
                </div>
              </div>
              <ul className="mt-2 list-disc pl-5 text-xs text-slate-600">
                {a.triggeredRules.map((r, idx) => (
                  <li key={idx}>
                    <strong>{r.ruleName}</strong> (+{r.score}): {r.details}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Ledger Refund"
        message={`This will issue a refund of ${refundAmount} ${order?.currency} for order ${order?.orderId} and post immutable reversing double-entry ledger entries.`}
        confirmLabel="Process Refund"
        variant="primary"
        loading={refundLoading}
        onConfirm={handleIssueRefund}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
