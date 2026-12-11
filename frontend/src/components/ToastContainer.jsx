import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { removeToast } from '../store/uiSlice.js';

const ICONS = {
  success: { icon: CheckCircle2, style: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  error: { icon: XCircle, style: 'border-rose-200 bg-rose-50 text-rose-800' },
  warning: { icon: AlertTriangle, style: 'border-amber-200 bg-amber-50 text-amber-800' },
  info: { icon: Info, style: 'border-blue-200 bg-blue-50 text-blue-800' }
};

function ToastItem({ toast, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 4500);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const cfg = ICONS[toast.type] || ICONS.info;
  const Icon = cfg.icon;

  return (
    <div
      className={`pointer-events-auto flex w-80 items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${cfg.style}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {toast.title && <p className="text-sm font-semibold">{toast.title}</p>}
        <p className="text-xs opacity-90">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="rounded p-0.5 opacity-60 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useSelector((s) => s.ui.toasts);
  const dispatch = useDispatch();

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={(id) => dispatch(removeToast(id))} />
      ))}
    </div>
  );
}
