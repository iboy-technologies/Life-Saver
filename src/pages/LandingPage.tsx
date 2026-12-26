import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Globe2, HeartHandshake, ShieldCheck, Stethoscope } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { FALLBACK_COUNTRIES } from '../lib/countries';
import type { SupportedCountry } from '../types/database';
import { useAuth } from '../features/auth/AuthContext';

export function LandingPage() {
  const { user, profile } = useAuth();
  const [countries, setCountries] = useState<SupportedCountry[]>(FALLBACK_COUNTRIES);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('supported_countries')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => {
        if (data && data.length > 0) setCountries(data as SupportedCountry[]);
      });
  }, []);

  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-gradient-to-br from-brand-700 to-teal-900 text-white p-6 md:p-12 shadow-sm">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            <Globe2 className="w-3.5 h-3.5" />
            Global Hospital-Verified Organ Network
          </span>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Connecting organ donors, patients, and verified hospitals.
          </h1>
          <p className="text-teal-100 text-sm md:text-base leading-relaxed">
            Life-Saver streamlines organ donor pledges, patient waitlists, and hospital compatibility matching across
            participating countries—with mandatory hospital verification to keep every match safe and accountable.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {user && profile ? (
              <Link
                to={`/${profile.role}`}
                className="px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 transition"
              >
                Go to my {profile.role} portal
              </Link>
            ) : (
              <>
                <Link
                  to="/auth?mode=signup&role=donor"
                  className="px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 transition"
                >
                  Register as Donor
                </Link>
                <Link
                  to="/auth?mode=signup&role=hospital"
                  className="px-5 py-3 rounded-xl bg-teal-600/60 border border-white/30 text-white font-semibold text-sm hover:bg-teal-600 transition"
                >
                  Hospital Onboarding
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Donors</h2>
          <p className="text-sm text-slate-600">
            Pledge organs as a living or deceased donor, manage availability, and get medically verified by a local
            hospital.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Patients</h2>
          <p className="text-sm text-slate-600">
            Register your needed organ, blood type, and urgency level, and track your waitlist and match progress.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Verified Hospitals</h2>
          <p className="text-sm text-slate-600">
            Hospitals undergo admin verification before verifying medical profiles and coordinating compatible matches.
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-semibold">
          <ShieldCheck className="w-5 h-5 text-brand-700" />
          <h2>Active Supported Countries ({countries.length})</h2>
        </div>
        <p className="text-sm text-slate-600">
          Registration is open in participating regions where hospital-coordinated matching is supported.
        </p>
        <div className="flex flex-wrap gap-2">
          {countries.map((c) => (
            <span
              key={c.code}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
            >
              <span className="font-mono text-slate-500">{c.code}</span>
              {c.name}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
