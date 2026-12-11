const STYLES = {
  SUCCESS: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  DELIVERED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  verified: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CLEAN: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CLEARED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  FALSE_POSITIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  LOW: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',

  CREATED: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  submitted: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  PROCESSING: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  RETRYING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  OPEN: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  UNDER_REVIEW: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  MEDIUM: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PARTIAL: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  REFUNDED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',

  FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  REVOKED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  suspended: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  FLAGGED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  CONFIRMED_FRAUD: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  HIGH: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  DISCREPANCIES_FOUND: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  DISMISSED: 'bg-slate-100 text-slate-600 ring-slate-500/20'
};

export function StatusBadge({ status }) {
  const label = String(status || 'UNKNOWN');
  const style = STYLES[label] || 'bg-slate-100 text-slate-700 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${style}`}
    >
      {label.replace(/_/g, ' ')}
    </span>
  );
}
