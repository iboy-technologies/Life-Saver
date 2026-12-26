import React, { useEffect, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import { BLOOD_TYPES, ORGANS, type BloodType, type Patient, type UrgencyLevel } from '../types/database';
import { UrgencyBadge, VerificationBadge } from '../components/StatusBadge';

export function PatientDashboard() {
  const { profile } = useAuth();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [bloodType, setBloodType] = useState<BloodType>('O+');
  const [organNeeded, setOrganNeeded] = useState<string>('Kidney');
  const [urgencyLevel, setUrgencyLevel] = useState<UrgencyLevel>('medium');
  const [clinicalNotes, setClinicalNotes] = useState('');

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('patients')
      .select('*')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const p = data as Patient;
          setPatient(p);
          setBloodType(p.blood_type);
          setOrganNeeded(p.organ_needed);
          setUrgencyLevel(p.urgency_level);
          setClinicalNotes(p.clinical_notes || '');
        }
        setLoading(false);
      });
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMessage(null);

    const payload = {
      profile_id: profile.id,
      blood_type: bloodType,
      organ_needed: organNeeded,
      urgency_level: urgencyLevel,
      clinical_notes: clinicalNotes || null,
    };

    const { data, error } = patient
      ? await supabase.from('patients').update(payload).eq('id', patient.id).select().single()
      : await supabase.from('patients').insert(payload).select().single();

    setSaving(false);
    if (error) {
      setMessage(error.message);
    } else if (data) {
      setPatient(data as Patient);
      setMessage('Patient waitlist profile saved.');
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading patient profile...</p>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Portal</h1>
          <p className="text-sm text-slate-600">
            {profile?.full_name} · {profile?.city}, {profile?.country_code}
          </p>
        </div>
        {patient && (
          <div className="flex items-center gap-2">
            <UrgencyBadge level={patient.urgency_level} />
            <VerificationBadge status={patient.verification_status} />
          </div>
        )}
      </div>

      {patient && (
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between text-sm">
          <span className="text-slate-600">Current Waitlist Status</span>
          <span className="font-semibold capitalize text-brand-800">{patient.waitlist_status}</span>
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">{message}</div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Organ Needed</label>
            <select
              value={organNeeded}
              onChange={(e) => setOrganNeeded(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {ORGANS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Urgency</label>
            <select
              value={urgencyLevel}
              onChange={(e) => setUrgencyLevel(e.target.value as UrgencyLevel)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes (Optional)</label>
          <textarea
            rows={3}
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            placeholder="Treating physician, diagnosis summary..."
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
        >
          {saving ? 'Saving...' : patient ? 'Update Waitlist Profile' : 'Register on Waitlist'}
        </button>
      </form>
    </div>
  );
}
