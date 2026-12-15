"use client";
import { Check } from "lucide-react";

export interface TrackStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  /** Who acts at this step */
  who?: string;
  note?: string;
}

/**
 * Where a record stands on its path: finished steps are ticked, the step it is
 * waiting at is highlighted, and each step names who acts there.
 */
export const ProgressTrack = ({ steps, label = "Progress" }: { steps: TrackStep[]; label?: string }) => (
  <ol aria-label={label} data-progress-track className="flex flex-wrap gap-y-3">
    {steps.map((s, i) => {
      const done = s.state === "done", current = s.state === "current";
      return (
        <li key={`${s.label}-${i}`} aria-current={current ? "step" : undefined} data-state={s.state} className="flex-1 min-w-[5.25rem] relative px-1">
          {i > 0 && <span aria-hidden="true" className={`absolute left-[-50%] right-[50%] top-[11px] h-0.5 ${done || current ? "bg-teal-500/70" : "bg-slate-700"}`} />}
          <div className="relative flex flex-col items-center text-center">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold border-2 ${done ? "bg-teal-600 border-teal-600 text-white" : current ? "bg-white border-teal-500 text-teal-300 shadow-[0_0_0_4px_rgba(65,155,144,0.18)]" : "bg-white border-slate-600 text-slate-500"}`}>
              {done ? <Check size={13} strokeWidth={3} /> : i + 1}
            </span>
            <span className={`mt-1.5 text-xs leading-tight ${current ? "font-semibold text-slate-50" : done ? "font-medium text-slate-200" : "text-slate-500"}`}>{s.label}</span>
            {s.who && <span className="text-[10px] leading-tight text-slate-500 mt-0.5">{s.who}</span>}
            {s.note && <span className={`text-[10px] leading-tight mt-0.5 ${/overdue|was due|sent back/i.test(s.note) ? "text-rose-300 font-medium" : "text-slate-400"}`}>{s.note}</span>}
          </div>
        </li>
      );
    })}
  </ol>
);
