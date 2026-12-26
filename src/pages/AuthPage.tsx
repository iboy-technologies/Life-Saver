import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { FALLBACK_COUNTRIES } from '../lib/countries';
import type { SupportedCountry, UserRole } from '../types/database';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const initialRole = (searchParams.get('role') as Exclude<UserRole, 'admin'>) || 'donor';

  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [countryCode, setCountryCode] = useState('NG');
  const [city, setCity] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [address, setAddress] = useState('');

  const [countries, setCountries] = useState<SupportedCountry[]>(FALLBACK_COUNTRIES);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { user, signIn, signUp, completeProfile, profile, profileError, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile) {
      navigate(`/${profile.role}`, { replace: true });
    }
  }, [profile, navigate]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('supported_countries')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => {
        if (data && data.length > 0) {
          setCountries(data as SupportedCountry[]);
          setCountryCode(data[0].code);
        }
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!isSupabaseConfigured) {
      setError('Please configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.');
      return;
    }

    setSubmitting(true);
    try {
      if (user && !profile) {
        const res = await completeProfile({
          role,
          fullName,
          phone,
          countryCode,
          city,
          hospitalName,
          licenseNumber,
          address,
        });
        if (res.error) setError(res.error);
      } else if (mode === 'signin') {
        const res = await signIn(email, password);
        if (res.error) setError(res.error);
      } else {
        const res = await signUp({
          email,
          password,
          role,
          fullName,
          phone,
          countryCode,
          city,
          hospitalName,
          licenseNumber,
          address,
        });
        if (res.error) {
          setError(res.error);
        } else if (res.needsEmailConfirm) {
          setNotice('Check your email to confirm your account, then sign in.');
          setMode('signin');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="text-center text-sm text-slate-500 py-8">Loading account...</p>;
  }

  const needsProfileCompletion = Boolean(user && !profile);

  return (
    <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      {needsProfileCompletion ? (
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">Complete Your Profile</h1>
          <p className="text-xs text-slate-600">
            Signed in as <span className="font-medium">{user?.email}</span>. Finish setting up your role and location.
          </p>
        </div>
      ) : (
        <div className="flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
              mode === 'signin' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
              mode === 'signup' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {(error || profileError) && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
          {error || profileError}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{notice}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {(mode === 'signup' || needsProfileCompletion) && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Account Type</label>
              <div className="grid grid-cols-3 gap-2">
                {(['donor', 'patient', 'hospital'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`py-2 px-3 rounded-xl border text-xs font-medium capitalize transition ${
                      role === r
                        ? 'border-brand-600 bg-brand-50 text-brand-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {role === 'hospital' ? 'Coordinator Full Name' : 'Full Name'}
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                placeholder="Dr. Jane Doe"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-600 focus:outline-none"
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                  placeholder="Lagos"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone (Optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                placeholder="+234..."
              />
            </div>

            {role === 'hospital' && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs font-medium text-slate-700">
                  Hospital Details (Admin verification required before matching)
                </p>
                <input
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  placeholder="Hospital / Transplant Center Name"
                />
                <input
                  required
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  placeholder="Medical License / Accreditation Number"
                />
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  placeholder="Street Address"
                />
              </div>
            )}
          </>
        )}

        {!needsProfileCompletion && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                placeholder="••••••••"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50 transition"
        >
          {submitting
            ? 'Please wait...'
            : needsProfileCompletion
              ? 'Save Profile'
              : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
        </button>
      </form>
    </div>
  );
}
