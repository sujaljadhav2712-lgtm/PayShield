import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, CreditCard, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { addToast } from '../store/uiSlice.js';
import { formatMoney } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ErrorBanner } from '../components/StateViews.jsx';

export function PaymentCreatePage() {
  const user = useSelector((s) => s.auth.user);
  const merchantProfile = useSelector((s) => s.auth.merchant);
  const dispatch = useDispatch();

  const [merchants, setMerchants] = useState([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [amountDisplay, setAmountDisplay] = useState('125.00');
  const [currency, setCurrency] = useState('USD');
  const [description, setDescription] = useState('PayShield Simulated Order');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `idem_${Math.random().toString(36).slice(2, 10)}`
  );

  const [createdOrder, setCreatedOrder] = useState(null);
  const [replayBanner, setReplayBanner] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CARD_SIM');
  const [cardLast4, setCardLast4] = useState('4242');
  const [simulationOutcome, setSimulationOutcome] = useState('AUTO_SUCCESS');
  const [processResult, setProcessResult] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role === 'merchant' && merchantProfile) {
      setSelectedMerchantId(merchantProfile._id);
      return;
    }
    apiClient
      .get('/merchants/directory')
      .then((res) => {
        const list = res.data.data.merchants || [];
        setMerchants(list);
        if (list[0]) setSelectedMerchantId(list[0]._id);
      })
      .catch(() => {});
  }, [user, merchantProfile]);

  const regenerateKey = () => {
    setIdempotencyKey(`idem_${Math.random().toString(36).slice(2, 10)}`);
    setReplayBanner('');
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setError('');
    setReplayBanner('');
    setProcessResult(null);

    const amountMinor = Math.round(Number(amountDisplay) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      setError('Enter a valid positive amount');
      return;
    }

    try {
      setLoading(true);
      const res = await apiClient.post(
        '/payments/orders',
        {
          merchantId: selectedMerchantId || undefined,
          amount: amountMinor,
          currency,
          description
        },
        {
          headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
        }
      );
      setCreatedOrder(res.data.data.order);
      if (res.headers['x-idempotent-replay'] === 'true') {
        setReplayBanner(
          `Idempotent replay detected (X-Idempotent-Replay: true): returned original order ${res.data.data.order.orderId}.`
        );
      } else {
        dispatch(
          addToast({
            type: 'info',
            title: 'Payment Order Created',
            message: `Order ${res.data.data.order.orderId} is ready for simulated checkout.`
          })
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    if (!createdOrder) return;
    setError('');

    try {
      setLoading(true);
      const res = await apiClient.post(
        `/payments/orders/${createdOrder.orderId}/process`,
        {
          paymentMethod,
          cardLast4,
          simulationOutcome
        },
        {
          headers: { 'Idempotency-Key': `proc_${createdOrder.orderId}` }
        }
      );
      setCreatedOrder(res.data.data.order);
      setProcessResult(res.data.data);
      dispatch(
        addToast({
          type: res.data.data.order.status === 'SUCCESS' ? 'success' : 'warning',
          title: `Payment ${res.data.data.order.status}`,
          message: `Transaction ${res.data.data.transaction.transactionId} completed.`
        })
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!createdOrder) return;
    setError('');
    try {
      setLoading(true);
      const res = await apiClient.post(`/payments/orders/${createdOrder.orderId}/cancel`, {
        reason: 'Cancelled from checkout simulator'
      });
      setCreatedOrder(res.data.data.order);
      dispatch(
        addToast({
          type: 'info',
          title: 'Order Cancelled',
          message: `${createdOrder.orderId} transitioned to CANCELLED.`
        })
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Simulated Payment Terminal
        </h1>
        <p className="text-sm text-slate-500">
          Step 1 initializes an idempotent PaymentOrder; Step 2 executes the simulated payment
          state machine, fraud scoring, and double-entry ledger capture.
        </p>
      </div>

      <ErrorBanner message={error} />

      {replayBanner && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          {replayBanner}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Step 1: Create Payment Order */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">1. Create Payment Order</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              Idempotent
            </span>
          </div>

          <form onSubmit={handleCreateOrder} className="mt-4 space-y-4">
            {user?.role !== 'merchant' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Target Merchant
                </label>
                <select
                  required
                  value={selectedMerchantId}
                  onChange={(e) => setSelectedMerchantId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                >
                  {merchants.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.businessName} ({m.merchantCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Amount</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={amountDisplay}
                  onChange={(e) => setAmountDisplay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="INR">INR</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Description</label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Idempotency-Key Header
                </label>
                <button
                  type="button"
                  onClick={regenerateKey}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="h-3 w-3" /> New Key
                </button>
              </div>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Submit twice with the same key to verify idempotent replay protection.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? 'Creating Order...' : 'Create Payment Order'}
            </button>
          </form>
        </div>

        {/* Step 2: Simulated Checkout Processor */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              2. Execute Simulated Payment
            </h2>
            {createdOrder && <StatusBadge status={createdOrder.status} />}
          </div>

          {!createdOrder ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
              <CreditCard className="h-10 w-10 opacity-40" />
              <p className="mt-3 text-sm">Create a payment order on the left to begin checkout.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order ID</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {createdOrder.orderId}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-bold tabular-nums text-slate-900">
                    {formatMoney(createdOrder.amount, createdOrder.currency)}
                  </span>
                </div>
              </div>

              {['CREATED', 'PENDING'].includes(createdOrder.status) ? (
                <form onSubmit={handleProcessPayment} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Payment Method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="CARD_SIM">Simulated Card</option>
                        <option value="UPI_SIM">Simulated UPI</option>
                        <option value="BANK_SIM">Simulated Bank Transfer</option>
                        {user?.role === 'customer' && (
                          <option value="WALLET_SIM">Customer Ledger Wallet</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Simulated Last 4
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        pattern="\d{4}"
                        value={cardLast4}
                        onChange={(e) => setCardLast4(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Simulation Outcome Scenario
                    </label>
                    <select
                      value={simulationOutcome}
                      onChange={(e) => setSimulationOutcome(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="AUTO_SUCCESS">AUTO_SUCCESS — Capture &amp; Post Ledger</option>
                      <option value="HIGH_RISK_TEST">
                        HIGH_RISK_TEST — Succeed + Trigger Fraud Alert
                      </option>
                      <option value="INSUFFICIENT_FUNDS">
                        INSUFFICIENT_FUNDS — Simulated Decline
                      </option>
                      <option value="FORCE_FAIL">FORCE_FAIL — Processor Decline</option>
                      <option value="NETWORK_TIMEOUT">NETWORK_TIMEOUT — Simulated Timeout</option>
                    </select>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {loading ? 'Processing...' : 'Process Payment'}
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleCancelOrder}
                      className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2">
                    {createdOrder.status === 'SUCCESS' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span className="font-semibold text-slate-900">
                      Order Finalized: {createdOrder.status}
                    </span>
                  </div>

                  {processResult?.transaction && (
                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        Transaction ID:{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {processResult.transaction.transactionId}
                        </span>
                      </p>
                      {processResult.journalRef && (
                        <p>
                          Ledger Journal:{' '}
                          <span className="font-mono font-semibold text-emerald-700">
                            {processResult.journalRef}
                          </span>
                        </p>
                      )}
                      <p>
                        Fraud Risk Score:{' '}
                        <span className="font-semibold">
                          {processResult.transaction.riskScore}/100 (
                          {processResult.transaction.riskLevel})
                        </span>
                      </p>
                    </div>
                  )}

                  {processResult?.fraudAlert && (
                    <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>
                        Fraud Alert <strong>{processResult.fraudAlert.alertId}</strong> flagged for
                        review.
                      </span>
                    </div>
                  )}

                  <div className="pt-2">
                    <Link
                      to={`/transactions/${
                        processResult?.transaction?.transactionId || createdOrder.orderId
                      }`}
                      className="inline-flex w-full justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Inspect Receipt &amp; Double-Entry Ledger →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
