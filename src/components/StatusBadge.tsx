import type { MatchStatus, UrgencyLevel, VerificationStatus } from '../types/database';

const VERIFICATION_STYLES: Record<VerificationStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  verified: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-800 border-rose-200',
};

const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-sky-100 text-sky-800 border-sky-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  critical: 'bg-rose-100 text-rose-800 border-rose-200 font-semibold',
};

const MATCH_STYLES: Record<MatchStatus, string> = {
  proposed: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  accepted: 'bg-teal-100 text-teal-800 border-teal-200',
  in_transit: 'bg-amber-100 text-amber-800 border-amber-200',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  declined: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${VERIFICATION_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function UrgencyBadge({ level }: { level: UrgencyLevel }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${URGENCY_STYLES[level]}`}
    >
      {level}
    </span>
  );
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${MATCH_STYLES[status]}`}
    >
      {status.replace('_', ' ')}
    </span>
  );
}
