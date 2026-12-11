import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  Lock,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  Webhook
} from 'lucide-react';

const CAPABILITIES = [
  {
    icon: Database,
    title: 'Double-Entry Ledger',
    desc: 'Every capture and refund posts immutable, balanced DEBIT/CREDIT journals inside MongoDB ACID transactions.'
  },
  {
    icon: RefreshCcw,
    title: 'Idempotent Consistency',
    desc: 'Request-scoped Idempotency-Key locking prevents duplicate charges and rejects mismatched payload reuse.'
  },
  {
    icon: ShieldAlert,
    title: 'Rule-Based Fraud Engine',
    desc: 'Configurable velocity, high-amount, failure-burst, and duplicate-pattern scoring with human review logs.'
  },
  {
    icon: Webhook,
    title: 'HMAC-Signed Webhooks',
    desc: 'Asynchronous event dispatch with SHA-256 HMAC signatures, exponential backoff retries, and attempt logs.'
  },
  {
    icon: Activity,
    title: 'Automated Reconciliation',
    desc: 'Verifies payment transactions, refunds, and ledger account balances without silently mutating history.'
  },
  {
    icon: Lock,
    title: 'FinTech API Security',
    desc: 'JWT rotation, httpOnly refresh cookies, hashed merchant API keys, RBAC enforcement, and Redis rate limiting.'
  }
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      {/* Navbar */}
      <header className="border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">PayShield</span>
            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300">
              Sandbox Platform
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 hover:text-white"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-600/25 hover:bg-blue-500"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden py-20 sm:py-28">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.2),transparent_50%)]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1 text-xs font-medium text-amber-300">
              100% Simulated Payment Gateway — Built for FinTech Engineering
            </div>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              Production-Grade Payment Processing &amp; Fraud Intelligence
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-300">
              PayShield models real-world financial infrastructure end to end: strict payment state
              machines, double-entry accounting ledgers, idempotency protection, real-time fraud
              scoring, HMAC webhooks, and automated reconciliation.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500"
              >
                Launch Demo Console
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Create Sandbox Account
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-6 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                MongoDB Replica-Set ACID Transactions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Socket.IO Real-Time Monitoring
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Customer, Merchant &amp; Admin Portals
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="border-t border-slate-800/80 bg-navy-900 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Engineered Around Financial Invariants
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Built as a clean modular monolith where business logic, accounting integrity, and
              access control are enforced at the service and database layers.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-2xl border border-slate-800 bg-navy-950/70 p-6 transition hover:border-blue-500/40"
                >
                  <div className="inline-flex rounded-xl bg-blue-600/15 p-3 text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-8 text-center text-xs text-slate-500">
        PayShield Simulated FinTech Platform — All transactions and balances are simulated.
      </footer>
    </div>
  );
}
