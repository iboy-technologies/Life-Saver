import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { AuditLog, Hospital, SupportedCountry } from '../types/database';
import { VerificationBadge } from '../components/StatusBadge';

export function AdminDashboard() {
  const { profile } = useAuth();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [hRes, cRes, lRes] = await Promise.all([
      supabase.from('hospitals').select('*').order('created_at', { ascending: false }),
      supabase.from('supported_countries').select('*').order('name'),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(25),
    ]);

    if (hRes.data) setHospitals(hRes.data as Hospital[]);
    if (cRes.data) setCountries(cRes.data as SupportedCountry[]);
    if (lRes.data) setLogs(lRes.data as AuditLog[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setHospitalStatus = async (hospitalId: string, status: 'verified' | 'rejected') => {
    if (!profile) return;
    await supabase
      .from('hospitals')
      .update({
        verification_status: status,
        verified_by: profile.id,
        verified_at: new Date().toISOString(),
      })
      .eq('id', hospitalId);

    await supabase.from('audit_logs').insert({
      actor_id: profile.id,
      action: `hospital_${status}`,
      target_type: 'hospitals',
      target_id: hospitalId,
    });

    loadData();
  };

  const toggleCountry = async (country: SupportedCountry) => {
    if (!profile) return;
    await supabase
      .from('supported_countries')
      .update({ is_active: !country.is_active })
      .eq('code', country.code);

    await supabase.from('audit_logs').insert({
      actor_id: profile.id,
      action: country.is_active ? 'country_disabled' : 'country_enabled',
      target_type: 'supported_countries',
      target_id: country.code,
    });

    loadData();
  };

  if (loading) return <p className="text-sm text-slate-500">Loading admin console...</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600">Approve hospitals, manage country eligibility, and review audit logs.</p>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">Hospital Verification Queue ({hospitals.length})</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {hospitals.map((h) => (
            <div key={h.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 text-sm">{h.name}</span>
                <VerificationBadge status={h.verification_status} />
              </div>
              <p className="text-xs text-slate-600">
                License: {h.license_number} · {h.city}, {h.country_code}
              </p>
              {h.verification_status === 'pending' && (
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setHospitalStatus(h.id, 'verified')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                  >
                    Approve Hospital
                  </button>
                  <button
                    onClick={() => setHospitalStatus(h.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">Supported Countries</h2>
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {countries.map((c) => (
            <div
              key={c.code}
              className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{c.name}</p>
                <p className="text-xs text-slate-500">Min age {c.min_donor_age}</p>
              </div>
              <button
                onClick={() => toggleCountry(c)}
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  c.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {c.is_active ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">Recent Audit Logs</h2>
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
          {logs.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">No audit events recorded yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-medium text-slate-800">{log.action}</span>{' '}
                  <span className="text-slate-500">
                    ({log.target_type}: {log.target_id.slice(0, 12)})
                  </span>
                </div>
                <span className="text-slate-400">{new Date(log.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
