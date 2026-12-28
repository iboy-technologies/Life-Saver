import React, { useEffect, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import {
  BLOOD_TYPES,
  ORGANS,
  type BloodType,
  type DonationType,
  type Donor,
  type OrganMatch,
} from '../types/database';
import { MatchStatusBadge, VerificationBadge } from '../components/StatusBadge';
import { TimelineTracker, type TimelineStep } from '../components/TimelineTracker';
import { FacilitationPanel } from '../components/FacilitationPanel';
import { HospitalDonorChat } from '../components/HospitalDonorChat';

export function DonorDashboard() {
  const { profile } = useAuth();
  const [donor, setDonor] = useState<Donor | null>(null);
  const [matches, setMatches] = useState<OrganMatch[]>([]);
  const [hospitalOwnerId, setHospitalOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [bloodType, setBloodType] = useState<BloodType>('O+');
  const [organsPledged, setOrgansPledged] = useState<string[]>(['Kidney']);
  const [donationType, setDonationType] = useState<DonationType>('living');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [isAvailable, setIsAvailable] = useState(true);
  const [medicalNotes, setMedicalNotes] = useState('');

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('donors')
      .select('*')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(async ({ data }) => {
        if (data) {
          const d = data as Donor;
          setDonor(d);
          setBloodType(d.blood_type);
          setOrgansPledged(d.organs_pledged);
          setDonationType(d.donation_type);
          setDateOfBirth(d.date_of_birth);
          setIsAvailable(d.is_available);
          setMedicalNotes(d.medical_notes || '');

          const { data: matchData } = await supabase
            .from('matches')
            .select('*')
            .eq('donor_id', d.id)
            .order('created_at', { ascending: false });

          if (matchData && matchData.length > 0) {
            setMatches(matchData as OrganMatch[]);
            const { data: hosp } = await supabase
              .from('hospitals')
              .select('owner_id')
              .eq('id', (matchData[0] as OrganMatch).hospital_id)
              .maybeSingle();
            if (hosp) setHospitalOwnerId(hosp.owner_id);
          } else if (d.verified_by_hospital_id) {
            const { data: hosp } = await supabase
              .from('hospitals')
              .select('owner_id')
              .eq('id', d.verified_by_hospital_id)
              .maybeSingle();
            if (hosp) setHospitalOwnerId(hosp.owner_id);
          }
        }
        setLoading(false);
      });
  }, [profile]);

  const toggleOrgan = (organ: string) => {
    setOrgansPledged((prev) =>
      prev.includes(organ) ? prev.filter((o) => o !== organ) : [...prev, organ]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMessage(null);

    const payload = {
      profile_id: profile.id,
      blood_type: bloodType,
      organs_pledged: organsPledged,
      donation_type: donationType,
      date_of_birth: dateOfBirth,
      is_available: isAvailable,
      medical_notes: medicalNotes || null,
    };

    const { data, error } = await supabase
      .from('donors')
      .upsert(payload, { onConflict: 'profile_id' })
      .select()
      .single();

    setSaving(false);
    if (error) {
      setMessage(error.message);
    } else if (data) {
      setDonor(data as Donor);
      setMessage('Donor profile saved.');
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading donor profile...</p>;

  const activeMatch = matches[0];
  const timelineSteps: TimelineStep[] = [
    {
      key: 'pledge',
      label: 'Pledge Submitted',
      timestamp: donor?.created_at,
      state: donor ? 'completed' : 'current',
    },
    {
      key: 'verified',
      label: 'Hospital Verified',
      description: donor?.verification_status === 'rejected' ? 'Declined by hospital' : 'Medical eligibility check',
      state:
        donor?.verification_status === 'verified'
          ? 'completed'
          : donor
            ? 'current'
            : 'upcoming',
    },
    {
      key: 'matched',
      label: 'Match Proposed',
      timestamp: activeMatch?.created_at,
      description: activeMatch ? `${activeMatch.organ} (${activeMatch.compatibility_score}%)` : 'Awaiting compatible match',
      state: activeMatch
        ? 'completed'
        : donor?.verification_status === 'verified'
          ? 'current'
          : 'upcoming',
    },
    {
      key: 'completed',
      label: 'Procedure & Recovery',
      timestamp: activeMatch?.updated_at,
      description: activeMatch ? `Status: ${activeMatch.status.replace('_', ' ')}` : 'Pending match',
      state:
        activeMatch?.status === 'completed'
          ? 'completed'
          : activeMatch && activeMatch.status !== 'declined'
            ? 'current'
            : 'upcoming',
    },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Donor Portal</h1>
          <p className="text-sm text-slate-600">
            {profile?.full_name} · {profile?.city}, {profile?.country_code}
          </p>
        </div>
        {donor && <VerificationBadge status={donor.verification_status} />}
      </div>

      <TimelineTracker title="Donor Progress Timeline" steps={timelineSteps} />

      {activeMatch && profile && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Active Match #{activeMatch.id.slice(0, 8)} · {activeMatch.organ}
              </p>
              <p className="text-xs text-slate-500">
                Compatibility {activeMatch.compatibility_score}% (Recipient identity protected)
              </p>
            </div>
            <MatchStatusBadge status={activeMatch.status} />
          </div>

          <FacilitationPanel match={activeMatch} role="donor" actorProfileId={profile.id} />
        </div>
      )}

      {hospitalOwnerId && (
        <HospitalDonorChat
          peerId={hospitalOwnerId}
          peerLabel="Coordinating Hospital"
          matchId={activeMatch?.id}
        />
      )}

      {donor?.verification_status === 'pending' && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          Your donor profile is awaiting medical verification from a verified hospital before you can be matched.
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">{message}</div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Blood Type</label>
            <select
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value as BloodType)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {BLOOD_TYPES.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Donation Type</label>
            <select
              value={donationType}
              onChange={(e) => setDonationType(e.target.value as DonationType)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              <option value="living">Living Donor</option>
              <option value="deceased">Deceased Registry</option>
              <option value="both">Both</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
          <input
            type="date"
            required
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-2">Organs Pledged</label>
          <div className="flex flex-wrap gap-2">
            {ORGANS.map((organ) => {
              const selected = organsPledged.includes(organ);
              return (
                <button
                  key={organ}
                  type="button"
                  onClick={() => toggleOrgan(organ)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    selected
                      ? 'bg-brand-700 text-white border-brand-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {organ}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Medical Notes (Optional)</label>
          <textarea
            rows={3}
            value={medicalNotes}
            onChange={(e) => setMedicalNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            placeholder="Allergies, relevant medical history..."
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(e) => setIsAvailable(e.target.checked)}
            className="rounded border-slate-300 text-brand-700 focus:ring-brand-600"
          />
          Currently available for matching
        </label>

        <button
          type="submit"
          disabled={saving || organsPledged.length === 0}
          className="w-full rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
        >
          {saving ? 'Saving...' : donor ? 'Update Donor Profile' : 'Submit Donor Pledge'}
        </button>
      </form>
    </div>
  );
}
