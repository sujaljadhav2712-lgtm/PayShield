import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ShieldCheck } from 'lucide-react';
import { loginThunk } from '../store/authSlice.js';
import { getHomeRouteForRole } from '../utils/format.js';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { ErrorBanner } from '../components/StateViews.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Seeded Admin', email: 'admin@payshield.dev', pass: 'PayShield@123' },
  { label: 'Seeded Merchant', email: 'merchant@payshield.dev', pass: 'PayShield@123' },
  { label: 'Seeded Customer', email: 'customer@payshield.dev', pass: 'PayShield@123' }
];

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error } = useSelector((s) => s.auth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await dispatch(loginThunk({ email, password }));
    if (loginThunk.fulfilled.match(res)) {
      navigate(getHomeRouteForRole(res.payload.user.role));
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setResetMsg('');
    try {
      const res = await apiClient.post('/auth/forgot-password', { email: resetEmail });
      const simToken = res.data?.data?.simulatedResetToken;
      if (simToken) {
        setResetToken(simToken);
        setResetMsg(`Simulated reset token generated: ${simToken}`);
      } else {
        setResetMsg(res.data?.message || 'Reset requested');
      }
    } catch (err) {
      setResetMsg(extractErrorMessage(err));
    }
  };

  const handleCompleteReset = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/auth/reset-password', {
        token: resetToken,
        newPassword
      });
      setResetMsg(res.data?.message || 'Password updated');
      setTimeout(() => setResetMode(false), 1200);
    } catch (err) {
      setResetMsg(extractErrorMessage(err));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Sign in to PayShield</h1>
            <p className="text-xs text-slate-500">Access your simulated FinTech console</p>
          </div>
        </div>

        {!resetMode ? (
          <>
            <div className="mt-5">
              <ErrorBanner message={error} />
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  placeholder="merchant@payshield.dev"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => setResetMode(true)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            {/* Quick Seeded Demo Fill */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Seeded Demo Credentials (autofill)
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600"
                  >
                    {acc.label.replace('Seeded ', '')}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="mt-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Reset Password</h2>
            {resetMsg && (
              <div className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800 break-all">
                {resetMsg}
              </div>
            )}
            <form onSubmit={handleRequestReset} className="space-y-3">
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Account email"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-800 py-2 text-xs font-semibold text-white hover:bg-slate-900"
              >
                1. Request Reset Token
              </button>
            </form>
            <form onSubmit={handleCompleteReset} className="space-y-3 border-t border-slate-200 pt-3">
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Reset token"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                2. Update Password
              </button>
            </form>
            <button
              type="button"
              onClick={() => setResetMode(false)}
              className="w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Back to Sign In
            </button>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          Need an account?{' '}
          <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700">
            Register now
          </Link>
        </p>
      </div>
    </div>
  );
}
