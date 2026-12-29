import { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, CreditCard, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ORGAN_RECOVERY_DEFAULTS,
  SUPPORTED_CURRENCIES,
  calculateFacilitationBreakdown,
  formatCurrency,
} from '../lib/facilitation';
import type {
  DonorFacilitation,
  FacilitationCustomItem,
  FacilitationStatus,
  OrganMatch,
} from '../types/database';

interface FacilitationPanelProps {
  match: OrganMatch;
  role: 'donor' | 'patient' | 'hospital';
  actorProfileId: string;
  onUpdated?: () => void;
}

export function FacilitationPanel({ match, role, actorProfileId, onUpdated }: FacilitationPanelProps) {
  const defaults = ORGAN_RECOVERY_DEFAULTS[match.organ] ?? { stayDays: 4, recoveryDays: 14 };
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [record, setRecord] = useState<DonorFacilitation | null>(null);
  const [facilitatorType, setFacilitatorType] = useState<'patient' | 'hospital'>('patient');
  const [currency, setCurrency] = useState('USD');
  const [donorLocation, setDonorLocation] = useState('');
  const [transportMode, setTransportMode] = useState('road');
  const [companionNeeded, setCompanionNeeded] = useState(false);
  const [distanceKm, setDistanceKm] = useState(50);
  const [transportRatePerKm, setTransportRatePerKm] = useState(0.5);
  const [hospitalStayDays, setHospitalStayDays] = useState(defaults.stayDays);
  const [dailyLodgingMealRate, setDailyLodgingMealRate] = useState(40);
  const [recoveryDays, setRecoveryDays] = useState(defaults.recoveryDays);
  const [dailyWelfareStipend, setDailyWelfareStipend] = useState(25);
  const [medicalFollowupCost, setMedicalFollowupCost] = useState(100);
  const [contingencyPct, setContingencyPct] = useState(10);
  const [customItems, setCustomItems] = useState<FacilitationCustomItem[]>([]);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemAmount, setNewItemAmount] = useState(0);
  const [notes, setNotes] = useState('');

  // Clearance / Payment state
  const [paymentMethod, setPaymentMethod] = useState('mobile_money_mtn');
  const [paidByName, setPaidByName] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [payingOnline, setPayingOnline] = useState(false);
  const [donorOptedToPay, setDonorOptedToPay] = useState(false);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Verify PayPal redirect callback if present in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('token');
    const ppStatus = params.get('paypal_status');
    const facId = params.get('facilitation_id');
    if (ppStatus === 'cancelled' && facId === record?.id) {
      setMsg('PayPal checkout was cancelled.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }
    if (orderId && ppStatus === 'success' && facId && record?.id === facId && record.status !== 'funded') {
      setPayingOnline(true);
      supabase.functions
        .invoke('paypal-pay', {
          body: { action: 'verify', orderId, facilitationId: facId, payerName: paidByName.trim() || undefined },
        })
        .then(({ data, error }) => {
          setPayingOnline(false);
          if (error) {
            setMsg(`PayPal verification failed: ${error.message}`);
          } else if (data?.verified) {
            setMsg(`PayPal payment verified! Ref: ${data.reference}`);
            onUpdated?.();
          } else {
            setMsg(`Payment status: ${data?.status || 'Pending'}`);
          }
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, [record?.id, record?.status, paidByName, onUpdated]);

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
          setDonorLocation(f.donor_location || '');
          setTransportMode(f.transport_mode || 'road');
          setCompanionNeeded(Boolean(f.companion_needed));
          setDistanceKm(Number(f.distance_km));
          setTransportRatePerKm(Number(f.transport_rate_per_km));
          setHospitalStayDays(f.hospital_stay_days);
          setDailyLodgingMealRate(Number(f.daily_lodging_meal_rate));
          setRecoveryDays(f.recovery_days);
          setDailyWelfareStipend(Number(f.daily_welfare_stipend));
          setMedicalFollowupCost(Number(f.medical_followup_cost));
          setContingencyPct(Number(f.contingency_pct));
          setCustomItems(Array.isArray(f.custom_items) ? f.custom_items : []);
          setNotes(f.notes || '');
          if (f.payment_method) setPaymentMethod(f.payment_method);
          if (f.paid_by_name) setPaidByName(f.paid_by_name);
          if (f.payment_reference) setPaymentReference(f.payment_reference);
          if (f.receipt_url) setReceiptUrl(f.receipt_url);
        }
      });
  }, [match.id]);

  const breakdown = calculateFacilitationBreakdown({
    distanceKm,
    transportRatePerKm,
    hospitalStayDays,
    dailyLodgingMealRate,
    companionNeeded,
    recoveryDays,
    dailyWelfareStipend,
    medicalFollowupCost,
    contingencyPct,
    customItems,
  });

  const isLockedAfterApproval = Boolean(
    record && ['approved', 'funded', 'settled'].includes(record.status) && role !== 'hospital'
  );

  const persistPlan = async (overrides: Partial<DonorFacilitation> & { status?: FacilitationStatus } = {}) => {
    setSaving(true);
    setMsg(null);
    const nextStatus = overrides.status ?? record?.status ?? 'draft';

    const payload = {
      match_id: match.id,
      donor_id: match.donor_id,
      patient_id: match.patient_id,
      hospital_id: match.hospital_id,
      facilitator_type: facilitatorType,
      currency,
      donor_location: donorLocation || null,
      transport_mode: transportMode,
      companion_needed: companionNeeded,
      distance_km: distanceKm,
      transport_rate_per_km: transportRatePerKm,
      transport_cost: breakdown.transportCost,
      hospital_stay_days: hospitalStayDays,
      daily_lodging_meal_rate: dailyLodgingMealRate,
      accommodation_cost: breakdown.accommodationCost,
      recovery_days: recoveryDays,
      daily_welfare_stipend: dailyWelfareStipend,
      recovery_support_cost: breakdown.recoverySupportCost,
      medical_followup_cost: medicalFollowupCost,
      contingency_pct: contingencyPct,
      custom_items: overrides.custom_items ?? customItems,
      patient_approved: overrides.patient_approved ?? record?.patient_approved ?? false,
      patient_approved_at: overrides.patient_approved_at ?? record?.patient_approved_at ?? null,
      payment_method: overrides.payment_method ?? record?.payment_method ?? null,
      payment_reference: overrides.payment_reference ?? record?.payment_reference ?? null,
      paid_by_name: overrides.paid_by_name ?? record?.paid_by_name ?? null,
      receipt_url: overrides.receipt_url ?? record?.receipt_url ?? null,
      cleared_at: overrides.cleared_at ?? record?.cleared_at ?? null,
      total_amount: breakdown.totalAmount,
      status: nextStatus,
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
      action: `facilitation_${nextStatus}`,
      target_type: 'donor_facilitations',
      target_id: (data as DonorFacilitation).id,
      details: { total_amount: breakdown.totalAmount, currency },
    });
    setMsg(`Facilitation updated (${nextStatus}).`);
    onUpdated?.();
  };

  const addCustomItem = () => {
    if (!newItemLabel.trim() || newItemAmount <= 0) return;
    const item: FacilitationCustomItem = {
      id: `${Date.now()}`,
      label: newItemLabel.trim(),
      amount: newItemAmount,
      added_by: role,
      status: role === 'hospital' ? 'approved' : 'pending',
    };
    setCustomItems((prev) => [...prev, item]);
    setNewItemLabel('');
    setNewItemAmount(0);
  };

  const updateItemStatus = (id: string, status: 'approved' | 'rejected') => {
    setCustomItems((prev) => prev.map((it) => (it.id === id ? { ...it, status } : it)));
  };

  const isQuotationApproved = record && ['approved', 'funded', 'settled'].includes(record.status);

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Calculator className="w-4 h-4 text-brand-700" />
          <span>Donor Facilitation & Quotation ({match.organ})</span>
        </div>
        <div className="flex items-center gap-2">
          {record?.patient_approved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium">
              <CheckCircle2 className="w-3 h-3" /> Patient Approved
            </span>
          )}
          {record && (
            <span className="rounded-full bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-0.5 text-xs font-medium capitalize">
              {record.status}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex gap-2">
        <ShieldCheck className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
        <span>
          Covers verified donor travel, lodging, meals, special care items, and recovery welfare audited by the hospital.
        </span>
      </div>

      {msg && <div className="rounded-xl bg-brand-50 border border-brand-200 p-2.5 text-xs text-brand-900">{msg}</div>}

      {/* Stepper */}
      <div className="flex gap-1.5 text-xs">
        {(
          [
            [1, '1. Location & Travel'],
            [2, '2. Stay & Recovery'],
            [3, '3. Special Care & Summary'],
          ] as const
        ).map(([s, label]) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(s)}
            className={`flex-1 py-2 px-2 rounded-lg font-medium transition ${
              step === s ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">Donor Origin (City / District)</label>
            <input
              disabled={isLockedAfterApproval}
              value={donorLocation}
              onChange={(e) => setDonorLocation(e.target.value)}
              placeholder="e.g. Gulu, Northern Region"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Transport Mode</label>
            <select
              disabled={isLockedAfterApproval}
              value={transportMode}
              onChange={(e) => setTransportMode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            >
              <option value="road">Road / Bus / Taxi</option>
              <option value="air">Domestic / Regional Flight</option>
              <option value="ambulance">Medical / Ambulance Transfer</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Currency</label>
            <select
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
              value={transportRatePerKm}
              onChange={(e) => setTransportRatePerKm(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Facilitator</label>
            <select
              disabled={isLockedAfterApproval}
              value={facilitatorType}
              onChange={(e) => setFacilitatorType(e.target.value as 'patient' | 'hospital')}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            >
              <option value="patient">Patient / Sponsor</option>
              <option value="hospital">Hospital Welfare Fund</option>
            </select>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">Hospital Stay (days)</label>
            <input
              type="number"
              min={0}
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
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
              disabled={isLockedAfterApproval}
              value={contingencyPct}
              onChange={(e) => setContingencyPct(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </div>
          <label className="col-span-2 sm:col-span-3 flex items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              disabled={isLockedAfterApproval}
              checked={companionNeeded}
              onChange={(e) => setCompanionNeeded(e.target.checked)}
            />
            Donor requires a caretaker / companion during stay (+50% lodging/meals allowance)
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3 text-xs">
          <div className="space-y-2">
            <p className="font-medium text-slate-700">Special Care / Custom Items (Evaluated by Hospital)</p>
            {customItems.length > 0 && (
              <div className="space-y-1.5">
                {customItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{it.label}</span>{' '}
                      <span className="text-slate-500">
                        ({formatCurrency(it.amount, currency)} · by {it.added_by})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          it.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : it.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {it.status}
                      </span>
                      {role === 'hospital' && it.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateItemStatus(it.id, 'approved')}
                            className="text-emerald-700 font-semibold hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => updateItemStatus(it.id, 'rejected')}
                            className="text-rose-700 font-semibold hover:underline"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {!isLockedAfterApproval && (
                        <button
                          type="button"
                          onClick={() => setCustomItems((prev) => prev.filter((x) => x.id !== it.id))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isLockedAfterApproval && (
              <div className="flex flex-wrap gap-2">
                <input
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Special care item (e.g. Childcare, Wheelchair)"
                  className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  type="number"
                  min={0}
                  value={newItemAmount || ''}
                  onChange={(e) => setNewItemAmount(Number(e.target.value))}
                  placeholder={`Cost (${currency})`}
                  className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={addCustomItem}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-white font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            )}
          </div>

          <textarea
            rows={2}
            disabled={isLockedAfterApproval}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional donor circumstances or clinical notes..."
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </div>
      )}

      {/* Breakdown Summary */}
      <div className="rounded-xl bg-slate-50 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div>
          <span className="text-slate-500 block">Transport</span>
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
          <span className="text-slate-500 block">Special + Follow-up</span>
          <span className="font-semibold text-slate-900">
            {formatCurrency(
              breakdown.customItemsCost + breakdown.medicalFollowupCost + breakdown.contingencyCost,
              currency
            )}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Total Quotation</span>
          <span className="font-bold text-brand-800 text-sm">{formatCurrency(breakdown.totalAmount, currency)}</span>
        </div>
      </div>

      {/* Role Actions */}
      <div className="flex flex-wrap gap-2">
        {role === 'donor' && !isLockedAfterApproval && (
          <button
            type="button"
            disabled={saving}
            onClick={() => persistPlan({ status: 'submitted' })}
            className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-50"
          >
            Submit Circumstances for Quotation
          </button>
        )}

        {role === 'patient' && (
          <>
            {!isLockedAfterApproval && (
              <button
                type="button"
                disabled={saving}
                onClick={() => persistPlan({ status: 'submitted' })}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                Save / Submit Special Care
              </button>
            )}
            {!record?.patient_approved && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistPlan({
                    patient_approved: true,
                    patient_approved_at: new Date().toISOString(),
                    status: record?.status === 'draft' ? 'submitted' : record?.status,
                  })
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve Facilitation Budget
              </button>
            )}
          </>
        )}

        {role === 'hospital' && (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => persistPlan({ status: 'approved' })}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
            >
              Approve Quotation
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => persistPlan({ status: 'settled' })}
              className="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-semibold"
            >
              Mark Settled
            </button>
          </>
        )}
      </div>

      {/* Clearance / Payment Section (after quotation approval) */}
      {isQuotationApproved && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-900">
              <CreditCard className="w-4 h-4 text-teal-700" />
              <span>Clear Approved Quotation ({formatCurrency(breakdown.totalAmount, currency)})</span>
            </div>
            {record?.cleared_at && (
              <span className="text-[11px] font-semibold text-emerald-700">
                Cleared {new Date(record.cleared_at).toLocaleDateString()}
              </span>
            )}
          </div>

          {role === 'donor' && record?.status !== 'funded' && record?.status !== 'settled' && (
            <div className="space-y-2 text-xs text-slate-700">
              <p>
                This facilitation is covered by the <strong>Patient, Sponsor, or Hospital</strong>. You do not need to
                pay unless you choose to contribute.
              </p>
              <label className="inline-flex items-center gap-2 font-medium text-teal-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={donorOptedToPay}
                  onChange={(e) => setDonorOptedToPay(e.target.checked)}
                />
                I choose to cover / clear this facilitation myself
              </label>
            </div>
          )}

          {(role !== 'donor' || donorOptedToPay || record?.status === 'funded' || record?.status === 'settled') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <input
              value={paidByName}
              onChange={(e) => setPaidByName(e.target.value)}
              placeholder="Payer / Sponsor Full Name"
              className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            >
              <option value="mobile_money_mtn">Direct MTN Mobile Money</option>
              <option value="mobile_money_airtel">Direct Airtel Money</option>
              <option value="mobile_money_mpesa">Direct M-Pesa</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="hospital_fund">Hospital Welfare Fund</option>
            </select>
            <input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="MoMo / Bank Transaction ID (for direct payment)"
              className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            />
            <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-2.5 py-2 bg-white cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-brand-700 shrink-0" />
              <span className="truncate">
                {uploadingReceipt
                  ? 'Uploading receipt...'
                  : receiptUrl
                    ? 'Receipt attached'
                    : 'Upload MoMo / Bank Receipt (optional)'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file || !record?.id) return;
                  setUploadingReceipt(true);
                  const ext = file.name.split('.').pop() || 'png';
                  const path = `receipts/${record.id}-${Date.now()}.${ext}`;
                  const { error: upErr } = await supabase.storage.from('public-media').upload(path, file);
                  setUploadingReceipt(false);
                  if (upErr) {
                    setMsg(`Receipt upload failed: ${upErr.message}`);
                    return;
                  }
                  const { data: pub } = supabase.storage.from('public-media').getPublicUrl(path);
                  setReceiptUrl(pub.publicUrl);
                }}
              />
            </label>
          </div>

          {receiptUrl && (
            <a
              href={receiptUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-medium text-teal-800 hover:underline"
            >
              View Uploaded Payment Receipt →
            </a>
          )}

          {record?.status !== 'funded' && record?.status !== 'settled' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={payingOnline || !record?.id}
                onClick={async () => {
                  if (!record?.id) return;
                  setPayingOnline(true);
                  setMsg(null);
                  const redirectUrl = `${window.location.origin}${window.location.pathname}?facilitation_id=${record.id}`;
                  const { data, error } = await supabase.functions.invoke('paypal-pay', {
                    body: {
                      action: 'initiate',
                      facilitationId: record.id,
                      redirectUrl,
                    },
                  });
                  setPayingOnline(false);
                  if (error || !data?.link) {
                    setMsg(error?.message || data?.error || 'Could not start PayPal checkout.');
                    return;
                  }
                  window.location.href = data.link;
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0070ba] text-white text-xs font-bold hover:bg-[#005ea6] disabled:opacity-50 transition"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z" />
                </svg>
                <span>{payingOnline ? 'Connecting PayPal...' : 'Pay with PayPal (Visa / Mastercard)'}</span>
              </button>

              <button
                type="button"
                disabled={saving || !paidByName.trim() || !paymentReference.trim()}
                onClick={() =>
                  persistPlan({
                    status: 'funded',
                    payment_method: paymentMethod,
                    paid_by_name: paidByName.trim(),
                    payment_reference: paymentReference.trim(),
                    receipt_url: receiptUrl || null,
                    cleared_at: new Date().toISOString(),
                  })
                }
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50"
              >
                Submit Direct MoMo / Bank Clearance
              </button>
            </div>
          )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
