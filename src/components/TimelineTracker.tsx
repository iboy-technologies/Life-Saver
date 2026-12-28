import { CheckCircle2, Circle, Clock } from 'lucide-react';

export interface TimelineStep {
  key: string;
  label: string;
  description?: string;
  timestamp?: string | null;
  state: 'completed' | 'current' | 'upcoming';
}

export function TimelineTracker({ title, steps }: { title: string; steps: TimelineStep[] }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, idx) => (
          <div
            key={step.key}
            className={`rounded-xl border p-3 space-y-1 transition ${
              step.state === 'completed'
                ? 'bg-emerald-50/70 border-emerald-200'
                : step.state === 'current'
                  ? 'bg-brand-50 border-brand-300'
                  : 'bg-slate-50 border-slate-200 opacity-70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Step {idx + 1}
              </span>
              {step.state === 'completed' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : step.state === 'current' ? (
                <Clock className="w-4 h-4 text-brand-700 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </div>
            <p className="text-xs font-semibold text-slate-900">{step.label}</p>
            {step.description && <p className="text-[11px] text-slate-600">{step.description}</p>}
            {step.timestamp && (
              <p className="text-[10px] text-slate-400">{new Date(step.timestamp).toLocaleString()}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
