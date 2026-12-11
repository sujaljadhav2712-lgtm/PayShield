import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RefreshCw, Send, Trash2, Webhook } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { formatDateTime } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateViews.jsx';
import { addToast } from '../store/uiSlice.js';

const EVENT_TYPES = [
  'payment.created',
  'payment.succeeded',
  'payment.failed',
  'payment.cancelled',
  'refund.succeeded',
  'fraud.flagged'
];

export function WebhooksPage() {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();

  const [endpoints, setEndpoints] = useState([]);
  const [events, setEvents] = useState([]);
  const [url, setUrl] = useState('https://httpbin.org/post');
  const [description, setDescription] = useState('');
  const [subscribedEvents, setSubscribedEvents] = useState([
    'payment.succeeded',
    'payment.failed',
    'refund.succeeded'
  ]);
  const [revealedSecret, setRevealedSecret] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [epRes, evRes] = await Promise.all([
        apiClient.get('/webhooks/endpoints'),
        apiClient.get('/webhooks/events?limit=25')
      ]);
      setEndpoints(epRes.data.data.endpoints || []);
      setEvents(evRes.data.data.events || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleEvent = (evt) => {
    setSubscribedEvents((prev) =>
      prev.includes(evt) ? prev.filter((e) => e !== evt) : [...prev, evt]
    );
  };

  const handleAddEndpoint = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/webhooks/endpoints', {
        url,
        description,
        subscribedEvents
      });
      setRevealedSecret(res.data.data.signingSecret);
      setDescription('');
      dispatch(addToast({ type: 'success', title: 'Webhook Endpoint Added', message: 'HMAC signing secret generated.' }));
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  };

  const handleTestPing = async (epId) => {
    try {
      const res = await apiClient.post(`/webhooks/endpoints/${epId}/test`);
      const evt = res.data.data.event;
      dispatch(
        addToast({
          type: evt?.status === 'DELIVERED' ? 'success' : 'warning',
          title: 'Test Ping Sent',
          message: `Delivery status: ${evt?.status || 'QUEUED'} (HTTP ${evt?.lastStatusCode || '—'})`
        })
      );
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Ping Failed', message: extractErrorMessage(err) }));
    }
  };

  const handleRotateSecret = async (epId) => {
    try {
      const res = await apiClient.post(`/webhooks/endpoints/${epId}/rotate-secret`);
      setRevealedSecret(res.data.data.signingSecret);
      dispatch(addToast({ type: 'info', title: 'Secret Rotated', message: 'Update your receiver verification secret.' }));
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  };

  const handleDelete = async (epId) => {
    try {
      await apiClient.delete(`/webhooks/endpoints/${epId}`);
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  };

  const handleRetryEvent = async (eventId) => {
    try {
      const res = await apiClient.post(`/webhooks/events/${eventId}/retry`);
      dispatch(
        addToast({
          type: 'info',
          title: 'Retry Attempted',
          message: `Event ${eventId} status: ${res.data.data.event.status}`
        })
      );
      await loadData();
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Retry Failed', message: extractErrorMessage(err) }));
    }
  };

  if (loading) return <LoadingSpinner label="Loading webhook configuration..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Webhook Configuration &amp; Delivery History
        </h1>
        <p className="text-sm text-slate-500">
          Events are signed using HMAC-SHA256 (`X-PayShield-Signature`) and retried with
          exponential backoff.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {revealedSecret && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-xs font-semibold text-emerald-900">
            Webhook HMAC Signing Secret (copy now — shown once):
          </p>
          <code className="mt-1 block rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900 break-all">
            {revealedSecret}
          </code>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {user?.role === 'merchant' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Webhook className="h-4 w-4 text-blue-600" />
              Add Endpoint
            </h2>
            <form onSubmit={handleAddEndpoint} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Receiver URL</label>
                <input
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Production order listener"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Subscribed Events
                </label>
                <div className="mt-1.5 space-y-1.5">
                  {EVENT_TYPES.map((evt) => (
                    <label key={evt} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={subscribedEvents.includes(evt)}
                        onChange={() => toggleEvent(evt)}
                      />
                      <span className="font-mono">{evt}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Register Endpoint
              </button>
            </form>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Configured Endpoints</h2>
          <div className="mt-4 space-y-3">
            {endpoints.length === 0 ? (
              <EmptyState title="No webhook endpoints configured" />
            ) : (
              endpoints.map((ep) => (
                <div key={ep._id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-900 break-all">
                        {ep.url}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {ep.description || 'No description'} · Secret:{' '}
                        <span className="font-mono">{ep.secretPreview}</span>
                      </p>
                    </div>
                    <StatusBadge status={ep.isActive ? 'ACTIVE' : 'REVOKED'} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ep.subscribedEvents.map((ev) => (
                      <span
                        key={ev}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                  {user?.role === 'merchant' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestPing(ep._id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Send className="h-3 w-3" /> Send Test Ping
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRotateSecret(ep._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3 w-3" /> Rotate Secret
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ep._id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Event Delivery Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Webhook Event Delivery History</h2>
        <div className="mt-4">
          {events.length === 0 ? (
            <EmptyState title="No webhook deliveries logged yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="pb-2 font-semibold">Event ID</th>
                    <th className="pb-2 font-semibold">Event Type</th>
                    <th className="pb-2 font-semibold">Status</th>
                    <th className="pb-2 font-semibold">Attempts</th>
                    <th className="pb-2 font-semibold">Last HTTP</th>
                    <th className="pb-2 font-semibold">Created</th>
                    <th className="pb-2 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((ev) => (
                    <tr key={ev._id}>
                      <td className="py-2.5 font-mono text-xs text-slate-800">{ev.eventId}</td>
                      <td className="py-2.5 font-mono text-xs text-slate-700">{ev.eventType}</td>
                      <td className="py-2.5">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="py-2.5 text-xs tabular-nums">
                        {ev.attemptCount} / {ev.maxAttempts}
                      </td>
                      <td className="py-2.5 text-xs text-slate-600">
                        {ev.lastStatusCode || ev.lastError || '—'}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {formatDateTime(ev.createdAt)}
                      </td>
                      <td className="py-2.5">
                        {ev.status !== 'DELIVERED' && (
                          <button
                            type="button"
                            onClick={() => handleRetryEvent(ev.eventId)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Retry Now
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
  );
}
