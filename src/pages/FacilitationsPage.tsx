import { useCallback, useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { OrganMatch } from '../types/database';
import { FacilitationPanel } from '../components/FacilitationPanel';
import { MatchStatusBadge } from '../components/StatusBadge';

export function FacilitationsPage() {
  const { profile, hospital } = useAuth();
  const [matches, setMatches] = useState<OrganMatch[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMatches = useCallback(async () => {
    if (!profile) {
      setLoading(false);
      return;
    }
    setLoading(true);

    if (profile.role === 'donor') {
      const { data: donor } = await supabase
        .from('donors')
        .select('id')
        .eq('profile_id', profile.id)
        .maybeSingle();
      if (donor) {
        const { data } = await supabase
          .from('matches')
          .select('*')
          .eq('donor_id', donor.id)
          .order('created_at', { ascending: false });
        if (data) setMatches(data as OrganMatch[]);
      }
    } else if (profile.role === 'patient') {
      const { data: patient } = await supabase
        .from('patients')
        .select('id')
        .eq('profile_id', profile.id)
        .maybeSingle();
      if (patient) {
        const { data } = await supabase
          .from('matches')
          .select('*')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false });
        if (data) setMatches(data as OrganMatch[]);
      }
    } else if (profile.role === 'hospital' && hospital) {
      const { data } = await supabase
        .from('matches')
        .select('*')
        .eq('hospital_id', hospital.id)
        .order('created_at', { ascending: false });
      if (data) setMatches(data as OrganMatch[]);
    } else if (profile.role === 'admin') {
      const { data } = await supabase
        .from('matches')
        .select('*')
        .order('created_at', { ascending: false });
      if (data) setMatches(data as OrganMatch[]);
    }

    setLoading(false);
  }, [profile, hospital]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  if (!profile) return null;

  const panelRole = profile.role === 'admin' ? 'hospital' : profile.role;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Calculator className="w-6 h-6 text-brand-700" />
          <h1 className="text-2xl font-bold text-slate-900">Facilitations & Clearances</h1>
        </div>
        <p className="text-sm text-slate-600">
          {profile.role === 'donor'
            ? 'Submit your travel & recovery circumstances for quotation. Facilitation is covered by the Patient, Sponsor, or Hospital unless you choose to contribute.'
            : 'Review donor travel/recovery quotations, add or approve special care items, and clear approved budgets.'}
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading facilitations...</p>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
          No organ matches found yet. Once a match is proposed, its facilitation quotation and payment clearance will
          appear here.
        </div>
      ) : (
        <div className="space-y-6">
          {matches.map((m) => (
            <div key={m.id} className="space-y-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Match #{m.id.slice(0, 8)} · {m.organ}
                  </p>
                  <p className="text-xs text-slate-500">Compatibility {m.compatibility_score}%</p>
                </div>
                <MatchStatusBadge status={m.status} />
              </div>

              <FacilitationPanel
                match={m}
                role={panelRole}
                actorProfileId={profile.id}
                onUpdated={loadMatches}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
