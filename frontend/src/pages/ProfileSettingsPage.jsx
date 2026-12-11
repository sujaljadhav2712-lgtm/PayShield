import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { apiClient, extractErrorMessage } from '../api/client.js';
import { updateAuthEntities } from '../store/authSlice.js';
import { addToast } from '../store/uiSlice.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function ProfileSettingsPage() {
  const { user, merchant, customer } = useSelector((s) => s.auth);
  const dispatch = useDispatch();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [city, setCity] = useState(customer?.billingAddress?.city || '');
  const [country, setCountry] = useState(customer?.billingAddress?.country || 'US');

  const [businessName, setBusinessName] = useState(merchant?.businessName || '');
  const [legalName, setLegalName] = useState(merchant?.legalName || '');
  const [businessType, setBusinessType] = useState(merchant?.businessType || 'ecommerce');
  const [website, setWebsite] = useState(merchant?.website || '');
  const [supportEmail, setSupportEmail] = useState(merchant?.supportEmail || user?.email || '');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient.patch('/auth/me', {
        name,
        ...(user?.role === 'customer'
          ? { phone, billingAddress: { city, country } }
          : {})
      });
      dispatch(updateAuthEntities(res.data.data));
      dispatch(addToast({ type: 'success', title: 'Profile Saved', message: 'Your account settings have been updated.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Save Failed', message: extractErrorMessage(err) }));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMerchant = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient.put('/merchants/me/onboarding', {
        businessName,
        legalName,
        businessType,
        website,
        supportEmail,
        settlementCurrency: merchant?.settlementCurrency || 'USD'
      });
      dispatch(updateAuthEntities({ merchant: res.data.data.merchant }));
      dispatch(
        addToast({
          type: 'success',
          title: 'Merchant Onboarding Updated',
          message: `Onboarding status: ${res.data.data.merchant.onboardingStatus}`
        })
      );
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Update Failed', message: extractErrorMessage(err) }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-slate-500">
          Manage your identity, billing details, and merchant onboarding profile.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">User Identity</h2>
          <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold uppercase text-blue-700">
            {user?.role}
          </span>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
              />
            </div>
          </div>

          {user?.role === 'customer' && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Country</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Save User Profile
          </button>
        </form>
      </div>

      {user?.role === 'merchant' && merchant && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Merchant Business &amp; Onboarding
            </h2>
            <StatusBadge status={merchant.onboardingStatus} />
          </div>

          <form onSubmit={handleSaveMerchant} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Legal Name</label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Business Type
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ecommerce">E-Commerce</option>
                  <option value="saas">SaaS</option>
                  <option value="marketplace">Marketplace</option>
                  <option value="services">Services</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Support Email
                </label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Website URL</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Submit Onboarding Details
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
