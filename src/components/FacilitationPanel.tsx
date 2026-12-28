import React, { useEffect, useState } from 'react';
import { Calculator, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ORGAN_RECOVERY_DEFAULTS,
  SUPPORTED_CURRENCIES,
  calculateFacilitationBreakdown,
  formatCurrency,
} from '../lib/facilitation';
import type { DonorFacilitation, FacilitationStatus, OrganMatch } from '../types/database';

interface FacilitationPanelProps {
  match: OrganMatch;
  role: 'donor' | 'patient' | 'hospital';
  actorProfileId: string;
  onUpdated?: () => void;
}

export function FacilitationPanel({ match, role, actorProfileId, onUpdated }: FacilitationPanelProps) {
  const defaults = ORGAN_RECOVERY_DEFAULTS[match.organ] ?? { stayDays: 4, recoveryDays: 14 };
  const [record, setRecord] = useState<DonorFacilitation | null>(null);
  const [facilitatorType, setFacilitatorType] = useState<'patient' | 'hospital'>('patient');
  const [currency, setCurrency] = useState('USD');
  const [distanceKm, setDistanceKm] = useState(50);
  const [transportRatePerKm, setTransportRatePerKm] = useState(0.5);
  const [hospitalStayDays, setHospitalStayDays] = useState(defaults.stayDays);
  const [dailyLodgingMealRate, setDailyLodgingMealRate] = useState(40);
  const [recoveryDays, setRecoveryDays] = useState(defaults.recoveryDays);
  const [dailyWelfareStipend, setDailyWelfareStipend] = useState(25);
  const [medicalFollowupCost, setMedicalFollowupCost] = useState(100);
  const [contingencyPct, setContingencyPct] = useState(10);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('donor_facilitations')
      .select('*')
      .eq('match_id', match.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const f = data as DonorFacilitation;
          setRecord(f);
          setFacilitatorType(f.facilitator_type);
          setCurrency(f.currency);
          setDistanceKm(Number(f.distance_km));
          setTransportRatePerKm(Number(f.transport_rate_per_km));
          setHospitalStayDays(f.hospital_stay_days);
          setDailyLodgingMealRate(Number(f.daily_lodging_meal_rate));
          setRecoveryDays(f.recovery_days);
          setDailyWelfareStipend(Number(f.daily_welfare_stipend));
          setMedicalFollowupCost(Number(f.medical_followup_cost));
          setContingencyPct(Number(f.contingency_pct));
          setNotes(f.notes || '');
        }
      });
  }, [match.id]);

  const breakdown = calculateFacilitationBreakdown({
    distanceKm,
    transportRatePerKm,
    hospitalStayDays,
    dailyLodgingMealRate,
    recoveryDays,
    dailyWelfareStipend,
    medicalFollowupCost,
    contingencyPct,
  });

  const canEdit = role === 'hospital' || (role === 'patient' && (!record || record.status === 'draft'));

  const savePlan = async (nextStatus?: FacilitationStatus) => {
    setSaving(true);
    setMsg(null);
    const statusToSave = nextStatus ?? record?.status ?? 'draft';

    const payload = {
      match_id: match.id,
      donor_id: match.donor_id,
      patient_id: match.patient_id,
      hospital_id: match.hospital_id,
      facilitator_type: facilitatorType,
      currency,
      distance_km: distanceKm,
      transport_rate_per_km: transportRatePerKm,
      transport_cost: breakdown.transportCost,
      hospital_stay_days: hospitalStayDays,
      daily_lodging_meal_rate: dailyLodgingMealRate,
      accommodation_cost: breakdown.accommodationCost,
      recovery_days: recoveryDays,
      daily_welfare_stipend: dailyWelfareStipend,
      recovery_support_cost: breakdown.recoverySupportCost,
      medical_followup_cost: breakdown.medicalFollowupCost,
      contingency_pct: contingencyPct,
      total_amount: breakdown.totalAmount,
      status: statusToSave,
      notes: notes || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('donor_facilitations')
      .upsert(payload, { onConflict: 'match_id' })
      .select()
      .single();

    setSaving(false);
    if (error) {
      setMsg(error.message);
      return;
    }

    setRecord(data as DonorFacilitation);
    await supabase.from('audit_logs').insert({
      actor_id: actorProfileId,
      action: `facilitation_${statusToSave}`,
      target_type: 'donor_facilitations',
      target_id: (data as DonorFacilitation).id,
      details: { total_amount: breakdown.totalAmount, currency },
    });
    setMsg(`Facilitation plan saved (${statusToSave}).`);
    onUpdated?.();
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Calculator className="w-4 h-4 text-brand-700" />
          <span>Donor Expense Facilitation ({match.organ})</span>
        </div>
        {record && (
          <span className="rounded-full bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-0.5 text-xs font-medium capitalize">
            {record.status}
          </span>
        )}
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex gap-2">
        <ShieldCheck className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
        <span>
          Facilitation strictly reimburses verified donor transport, lodging, meals, and post-transplant recovery welfare
          audited by the hospital—never payment for organs.
        </span>
      </div>

      {msg && <div className="rounded-xl bg-brand-50 border border-brand-200 p-2.5 text-xs text-brand-900">{msg}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-medium text-slate-600 mb-1">Facilitator</label>
          <select
            disabled={!canEdit}
            value={facilitatorType}
            onChange={(e) => setFacilitatorType(e.target.value as 'patient' | 'hospital')}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="patient">Patient / Sponsor</option>
            <option value="hospital">Hospital Fund</option>
          </select>
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Currency</label>
          <select
            disabled={!canEdit}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">One-Way Distance (km)</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={distanceKm}
            onChange={(e) => setDistanceKm(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Rate / km ({currency})</label>
          <input
            type="number"
            min={0}
            step="0.1"
            disabled={!canEdit}
            value={transportRatePerKm}
            onChange={(e) => setTransportRatePerKm(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Hospital Stay (days)</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={hospitalStayDays}
            onChange={(e) => setHospitalStayDays(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Lodging & Meals / day</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={dailyLodgingMealRate}
            onChange={(e) => setDailyLodgingMealRate(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Recovery Days</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={recoveryDays}
            onChange={(e) => setRecoveryDays(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Welfare Stipend / day</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={dailyWelfareStipend}
            onChange={(e) => setDailyWelfareStipend(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Post-Op Follow-up</label>
          <input
            type="number"
            min={0}
            disabled={!canEdit}
            value={medicalFollowupCost}
            onChange={(e) => setMedicalFollowupCost(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-600 mb-1">Contingency (%)</label>
          <input
            type="number"
            min={0}
            max={30}
            disabled={!canEdit}
            value={contingencyPct}
            onChange={(e) => setContingencyPct(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div>
          <span className="text-slate-500 block">Round-Trip Transport</span>
          <span className="font-semibold text-slate-900">{formatCurrency(breakdown.transportCost, currency)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Accommodation</span>
          <span className="font-semibold text-slate-900">{formatCurrency(breakdown.accommodationCost, currency)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Recovery Welfare</span>
          <span className="font-semibold text-slate-900">{formatCurrency(breakdown.recoverySupportCost, currency)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Follow-up + Buffer</span>
          <span className="font-semibold text-slate-900">
            {formatCurrency(breakdown.medicalFollowupCost + breakdown.contingencyCost, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Total Facilitation</span>
          <span className="font-bold text-brand-800 text-sm">{formatCurrency(breakdown.totalAmount, currency)}</span>
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {role === 'patient' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => savePlan('submitted')}
              className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-50"
            >
              Submit to Hospital for Review
            </button>
          )}
          {role === 'hospital' && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => savePlan('approved')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Approve Plan
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => savePlan('funded')}
                className="px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Mark Funded
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => savePlan('settled')}
                className="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-semibold"
              >
                Mark Settled
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
