import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import { computeCompatibility } from '../lib/matching';
import type { Donor, MatchStatus, OrganMatch, Patient } from '../types/database';
import { MatchStatusBadge, UrgencyBadge, VerificationBadge } from '../components/StatusBadge';
import { TimelineTracker, type TimelineStep } from '../components/TimelineTracker';
import { FacilitationPanel } from '../components/FacilitationPanel';
import { HospitalDonorChat } from '../components/HospitalDonorChat';

export function HospitalDashboard() {
  const { hospital, profile } = useAuth();
  const [tab, setTab] = useState<'matching' | 'verify' | 'matches' | 'messages'>('matching');
  const [donors, setDonors] = useState<Donor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [matches, setMatches] = useState<OrganMatch[]>([]);
  const [selectedDonorProfileId, setSelectedDonorProfileId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!hospital || hospital.verification_status !== 'verified') {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [dRes, pRes, mRes] = await Promise.all([
      supabase.from('donors').select('*, profiles(*)').order('created_at', { ascending: false }),
      supabase.from('patients').select('*, profiles(*)').order('created_at', { ascending: false }),
      supabase.from('matches').select('*').order('created_at', { ascending: false }),
    ]);

    if (dRes.data) {
      const list = dRes.data as Donor[];
      setDonors(list);
      if (!selectedDonorProfileId && list.length > 0) {
        setSelectedDonorProfileId(list[0].profile_id);
      }
    }
    if (pRes.data) setPatients(pRes.data as Patient[]);
    if (mRes.data) setMatches(mRes.data as OrganMatch[]);
    setLoading(false);
  }, [hospital, selectedDonorProfileId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const compatiblePairs = useMemo(() => {
    const verifiedDonors = donors.filter((d) => d.verification_status === 'verified' && d.is_available);
    const waitingPatients = patients.filter(
      (p) => p.verification_status === 'verified' && p.waitlist_status === 'waiting'
    );

    const pairs: { donor: Donor; patient: Patient; score: number }[] = [];
    for (const patient of waitingPatients) {
      for (const donor of verifiedDonors) {
        const score = computeCompatibility(donor, patient);
        if (score !== null) {
          pairs.push({ donor, patient, score });
        }
      }
    }
    return pairs.sort((a, b) => b.score - a.score);
  }, [donors, patients]);

  const verifyRecord = async (
    table: 'donors' | 'patients',
    record: Donor | Patient,
    status: 'verified' | 'rejected'
  ) => {
    if (!hospital || !profile) return;
    const update =
      table === 'donors'
        ? { verification_status: status, verified_by_hospital_id: hospital.id }
        : { verification_status: status, hospital_id: hospital.id };

    const { error } = await supabase.from(table).update(update).eq('id', record.id);
    if (error) {
      setFeedback(error.message);
      return;
    }

    await Promise.all([
      supabase.from('audit_logs').insert({
        actor_id: profile.id,
        action: `${table.slice(0, -1)}_${status}`,
        target_type: table,
        target_id: record.id,
      }),
      supabase.from('notifications').insert({
        recipient_id: record.profile_id,
        sender_id: profile.id,
        category: 'match_update',
        title: `Profile ${status}`,
        body: `${hospital.name} marked your ${table.slice(0, -1)} profile as ${status}.`,
      }),
    ]);

    setFeedback(`Record marked as ${status}.`);
    loadData();
  };

  const proposeMatch = async (donor: Donor, patient: Patient, score: number) => {
    if (!hospital || !profile) return;
    const { error } = await supabase.from('matches').insert({
      donor_id: donor.id,
      patient_id: patient.id,
      hospital_id: hospital.id,
      organ: patient.organ_needed,
      compatibility_score: score,
      status: 'proposed',
    });

    if (error) {
      setFeedback(error.message);
      return;
    }

    await Promise.all([
      supabase.from('audit_logs').insert({
        actor_id: profile.id,
        action: 'match_proposed',
        target_type: 'matches',
        target_id: `${donor.id}:${patient.id}`,
        details: { organ: patient.organ_needed, score },
      }),
      supabase.from('notifications').insert([
        {
          recipient_id: donor.profile_id,
          sender_id: profile.id,
          category: 'urgent',
          title: `New ${patient.organ_needed} Match Proposed`,
          body: `${hospital.name} proposed a ${score}% compatible match. Open your portal to review details.`,
        },
        {
          recipient_id: patient.profile_id,
          sender_id: profile.id,
          category: 'urgent',
          title: `Potential ${patient.organ_needed} Match Found`,
          body: `${hospital.name} proposed a ${score}% compatible match for your waitlist request.`,
        },
      ]),
    ]);

    setFeedback('Match proposed and notifications sent.');
    setTab('matches');
    loadData();
  };

  const updateMatchStatus = async (match: OrganMatch, status: MatchStatus) => {
    if (!profile || !hospital) return;
    const { error } = await supabase
      .from('matches')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', match.id);

    if (error) {
      setFeedback(error.message);
      return;
    }

    const donor = donors.find((d) => d.id === match.donor_id);
    const patient = patients.find((p) => p.id === match.patient_id);

    const notifications = [donor?.profile_id, patient?.profile_id]
      .filter((id): id is string => Boolean(id))
      .map((recipient_id) => ({
        recipient_id,
        sender_id: profile.id,
        category: 'match_update' as const,
        title: `Match Status: ${status.replace('_', ' ')}`,
        body: `${hospital.name} updated your ${match.organ} match to ${status.replace('_', ' ')}.`,
      }));

    await Promise.all([
      supabase.from('audit_logs').insert({
        actor_id: profile.id,
        action: `match_${status}`,
        target_type: 'matches',
        target_id: match.id,
      }),
      notifications.length > 0 ? supabase.from('notifications').insert(notifications) : Promise.resolve(),
    ]);

    loadData();
  };

  if (!hospital) {
    return <p className="text-sm text-slate-600">No hospital registration found for this account.</p>;
  }

  const onboardingSteps: TimelineStep[] = [
    { key: 'applied', label: 'Application Submitted', timestamp: hospital.created_at, state: 'completed' },
    {
      key: 'verified',
      label: 'Admin Verified',
      timestamp: hospital.verified_at,
      description:
        hospital.verification_status === 'rejected'
          ? 'Declined by Admin'
          : hospital.verification_status === 'verified'
            ? 'Approved'
            : 'Pending Admin approval',
      state: hospital.verification_status === 'verified' ? 'completed' : 'current',
    },
    {
      key: 'active',
      label: 'Active Transplant Center',
      description: 'Verify profiles & coordinate matches',
      state: hospital.verification_status === 'verified' ? 'completed' : 'upcoming',
    },
  ];

  if (hospital.verification_status !== 'verified') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <TimelineTracker title="Hospital Onboarding Timeline" steps={onboardingSteps} />
        <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700">
              {hospital.verification_status === 'pending' ? (
                <Clock className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-rose-600" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{hospital.name}</h1>
              <VerificationBadge status={hospital.verification_status} />
            </div>
          </div>
          <p className="text-sm text-slate-600">
            {hospital.verification_status === 'pending'
              ? 'Your hospital is currently awaiting Admin verification. Once approved, you will be able to verify donors/patients and run organ compatibility matching.'
              : 'Your hospital verification was declined. Please contact platform administrators for review.'}
          </p>
        </div>
      </div>
    );
  }

  const selectedDonor = donors.find((d) => d.profile_id === selectedDonorProfileId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{hospital.name}</h1>
          <p className="text-sm text-slate-600">
            {hospital.city}, {hospital.country_code} · License {hospital.license_number}
          </p>
        </div>
        <VerificationBadge status={hospital.verification_status} />
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {(
          [
            ['matching', `Compatible Matches (${compatiblePairs.length})`],
            ['verify', 'Verify Profiles'],
            ['matches', `Active Matches (${matches.length})`],
            ['messages', 'Message Donors'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition ${
              tab === key ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">{feedback}</div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading hospital workspace...</p>
      ) : tab === 'matching' ? (
        <div className="space-y-3">
          {compatiblePairs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
              No compatible verified donor–patient pairs found yet.
            </div>
          ) : (
            compatiblePairs.map(({ donor, patient, score }) => (
              <div
                key={`${donor.id}-${patient.id}`}
                className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 text-sm">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900">{patient.organ_needed}</span>
                    <span className="rounded-full bg-brand-50 text-brand-800 px-2.5 py-0.5 text-xs font-semibold">
                      Score {score}%
                    </span>
                    <UrgencyBadge level={patient.urgency_level} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Donor: {donor.blood_type} ({donor.profiles?.city}, {donor.profiles?.country_code}) → Patient:{' '}
                    {patient.blood_type} ({patient.profiles?.city}, {patient.profiles?.country_code})
                  </p>
                </div>
                <button
                  onClick={() => proposeMatch(donor, patient, score)}
                  className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 shrink-0"
                >
                  Propose Match
                </button>
              </div>
            ))
          )}
        </div>
      ) : tab === 'verify' ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-semibold text-slate-900">Donors ({donors.length})</h2>
            {donors.map((d) => (
              <div key={d.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900">
                    {d.profiles?.full_name || 'Donor'} · {d.blood_type}
                  </span>
                  <VerificationBadge status={d.verification_status} />
                </div>
                <p className="text-xs text-slate-600">Organs: {d.organs_pledged.join(', ')}</p>
                {d.verification_status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => verifyRecord('donors', d, 'verified')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                    >
                      Verify
                    </button>
                    <button
                      onClick={() => verifyRecord('donors', d, 'rejected')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold text-slate-900">Patients ({patients.length})</h2>
            {patients.map((p) => (
              <div key={p.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900">
                    {p.profiles?.full_name || 'Patient'} · {p.blood_type}
                  </span>
                  <VerificationBadge status={p.verification_status} />
                </div>
                <p className="text-xs text-slate-600">
                  Needs: {p.organ_needed} · Urgency: {p.urgency_level}
                </p>
                {p.verification_status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => verifyRecord('patients', p, 'verified')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                    >
                      Verify
                    </button>
                    <button
                      onClick={() => verifyRecord('patients', p, 'rejected')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'matches' ? (
        <div className="space-y-4">
          {matches.map((m) => (
            <div key={m.id} className="space-y-3 rounded-2xl bg-slate-100/70 p-3 border border-slate-200">
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 text-sm">{m.organ}</span>
                    <MatchStatusBadge status={m.status} />
                    <span className="text-xs text-slate-500">Score {m.compatibility_score}%</span>
                  </div>
                  <p className="text-xs text-slate-500">Match ID: {m.id.slice(0, 8)}...</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {m.status === 'proposed' && (
                    <>
                      <button
                        onClick={() => updateMatchStatus(m, 'accepted')}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => updateMatchStatus(m, 'declined')}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-medium"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {m.status === 'accepted' && (
                    <button
                      onClick={() => updateMatchStatus(m, 'in_transit')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium"
                    >
                      Mark In Transit
                    </button>
                  )}
                  {m.status === 'in_transit' && (
                    <button
                      onClick={() => updateMatchStatus(m, 'completed')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                    >
                      Complete Transplant
                    </button>
                  )}
                </div>
              </div>

              {profile && (
                <FacilitationPanel match={m} role="hospital" actorProfileId={profile.id} onUpdated={loadData} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Donor to Message</label>
            <select
              value={selectedDonorProfileId}
              onChange={(e) => setSelectedDonorProfileId(e.target.value)}
              className="w-full max-w-sm rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {donors.map((d) => (
                <option key={d.id} value={d.profile_id}>
                  {d.profiles?.full_name || 'Donor'} ({d.blood_type})
                </option>
              ))}
            </select>
          </div>
          {selectedDonor ? (
            <HospitalDonorChat
              peerId={selectedDonor.profile_id}
              peerLabel={selectedDonor.profiles?.full_name || 'Donor'}
            />
          ) : (
            <p className="text-sm text-slate-500">No donors available to message.</p>
          )}
        </div>
      )}
    </div>
  );
}
