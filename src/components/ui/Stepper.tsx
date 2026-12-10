import { Fragment } from "react";
import { Check, ChevronLeft } from "lucide-react";

export interface JourneyStep {
  n: number;
  label: string;
  /** One line on what happens in the step; shown as a hover hint. */
  d: string;
  tab: string;
}

/** "Back to the journey" link, as a quiet pill. */
export const BackLink = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button onClick={onClick} className="inline-flex items-center gap-1 rounded-full bg-white/70 border border-line pl-2 pr-3 py-1 text-xs font-medium text-slate-300 hover:bg-white hover:text-slate-100 whitespace-nowrap flex-shrink-0">
    <ChevronLeft size={14} /> {label}
  </button>
);

interface StepperProps {
  steps: JourneyStep[];
  activeTab: string;
  onGo: (tab: string) => void;
  back?: { label: string; onClick: () => void };
}

/**
 * Slim progress rail: where you are in the numbered journey. It is deliberately
 * small and flat so it reads as a "you are here" marker, not as a second row of tabs.
 */
export const Stepper = ({ steps, activeTab, onGo, back }: StepperProps) => {
  const at = steps.findIndex((x) => x.tab === activeTab);
  return (
    <div data-journey className="flex items-center gap-3 mb-4 overflow-x-auto pb-1">
      {back && <BackLink {...back} />}
      <div className="flex items-center gap-1">
        {steps.map((s, i) => {
          const active = i === at;
          const done = at > i;
          return (
            <Fragment key={s.n}>
              <button
                onClick={() => onGo(s.tab)}
                title={s.d}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 text-xs whitespace-nowrap ${active ? "bg-white font-semibold text-slate-100 shadow-[0_0_0_1px_rgba(27,134,125,0.35),0_4px_10px_-6px_rgba(27,134,125,0.5)]" : "font-medium text-slate-500 hover:bg-white/70 hover:text-slate-200"}`}
              >
                <span className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center flex-shrink-0 ${active ? "bg-teal-600 text-white" : done ? "bg-teal-900 text-teal-300" : "bg-inset-2 text-slate-500"}`}>
                  {done ? <Check size={11} /> : s.n}
                </span>
                {s.label}
              </button>
              {i < steps.length - 1 && <span className={`h-px w-4 flex-shrink-0 ${done ? "bg-teal-500" : "bg-slate-600"}`} />}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
};
