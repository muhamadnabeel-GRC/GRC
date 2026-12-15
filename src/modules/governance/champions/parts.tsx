"use client";
import type { ReactNode } from "react";
import { GraduationCap } from "lucide-react";
import { Disclosure } from "@/components/ui/Reveal";
import {
  AREAS, COMPETENCIES, GUIDE_RULES, INDICATORS, PENDING_LABEL, PENDING_NOTE, REQUIRED_LEVELS, areaLabel, indicatorOf, standingText,
  type AreaId, type Competency, type Overall, type QuizAssignment, type ScoreLevel, type SessionStatus, type Standing, type Step,
} from "@/lib/competence";

/** The app's teal on a soft track of the same hue. */
const FILL = "#36837c", TRACK = "#dcebe7", RING = "#b3d3cc";

export const stepLabel = (step: Step): string => {
  const i = indicatorOf(step);
  return `${i.level} (${i.competency}), indicator ${i.no} of 5`;
};

interface PieProps {
  /** 0 is the empty pie, 4 the full one; null when there is no assessment */
  step: Step | null;
  /** Shows the "pending classification" look instead of a step */
  pending?: boolean;
  size?: number;
  /** Read out and shown on hover; a default is worked out from the step */
  label?: string;
}

/**
 * The five-step indicator as a pie that fills up: empty, quarter, half,
 * three-quarters, full. A result waiting for the Risk Specialist to classify
 * has its own look, and so does "not assessed".
 */
export const CompetencePie = ({ step, pending = false, size = 18, label }: PieProps) => {
  const c = size / 2, r = c - 1;
  const text = label ?? (pending ? PENDING_LABEL : step === null ? "Not assessed" : stepLabel(step));
  const svg = (children: ReactNode) => (
    <svg role="img" aria-label={text} width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0" data-pie={pending ? "pending" : step === null ? "none" : step}>
      <title>{text}</title>
      {children}
    </svg>
  );
  if (pending)
    return svg(
      <>
        <circle cx={c} cy={c} r={r} fill="#f6ecd2" stroke="#cf9a38" strokeWidth={1.2} strokeDasharray="2.4 1.8" />
        <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.58} fontWeight={700} fill="#7a5510">?</text>
      </>,
    );
  if (step === null) return svg(<circle cx={c} cy={c} r={r} fill="none" stroke="#b9bfcc" strokeWidth={1.2} strokeDasharray="2 2" />);
  const angle = (step / 4) * 2 * Math.PI;
  const x = c + r * Math.sin(angle), y = c - r * Math.cos(angle);
  return svg(
    <>
      <circle cx={c} cy={c} r={r} fill={TRACK} stroke={RING} strokeWidth={1} />
      {step === 4 ? <circle cx={c} cy={c} r={r} fill={FILL} /> : step > 0 ? <path d={`M ${c} ${c} L ${c} ${c - r} A ${r} ${r} 0 ${step > 2 ? 1 : 0} 1 ${x.toFixed(3)} ${y.toFixed(3)} Z`} fill={FILL} /> : null}
    </>,
  );
};

/** The four areas as four small pies, always in the same order. Hover a pie to read its area and level. */
export const AreaPies = ({ steps, size = 18 }: { steps: Record<AreaId, Step> | undefined; size?: number }) => (
  <span className="inline-flex items-center gap-1" data-area-pies>
    {AREAS.map((a) => (
      <CompetencePie key={a.id} step={steps ? steps[a.id] : null} size={size} label={steps ? `${a.label}: ${stepLabel(steps[a.id])}` : `${a.label}: not assessed`} />
    ))}
  </span>
);

const LEVEL_CLS: Record<Overall, string> = {
  Basic: "bg-inset-2 text-slate-300",
  Intermediate: "bg-teal-900 text-teal-200",
  Advanced: "bg-emerald-900 text-emerald-300",
  "Not assessed": "border border-dashed border-slate-600 text-slate-500",
};
export const LevelChip = ({ level }: { level: Overall }) => <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${LEVEL_CLS[level]}`}>{level}</span>;

/** "Meets the requirement", "Gap: <areas>" or "Not assessed". */
export const StandingChip = ({ standing }: { standing: Standing }) => (
  <span data-standing={standing.state}
    className={`inline-flex rounded-lg px-2 py-1 text-xs font-medium leading-snug ${standing.state === "Meets" ? "bg-emerald-900 text-emerald-300" : standing.state === "Gap" ? "bg-amber-900 text-amber-300" : "bg-inset-2 text-slate-400"}`}>
    {standingText(standing)}
  </span>
);

const CHIP = "inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

export const QuizStatusChip = ({ q, today }: { q: Pick<QuizAssignment, "status" | "due">; today: string }) => {
  const late = q.status !== "Completed" && q.due < today;
  const cls = q.status === "Completed" ? "bg-emerald-900 text-emerald-300" : late ? "bg-rose-900 text-rose-300" : q.status === "In progress" ? "bg-teal-900 text-teal-200" : "bg-amber-900 text-amber-300";
  return <span className={`${CHIP} ${cls}`} data-quiz-status={q.status}>{q.status}{late ? " · overdue" : ""}</span>;
};

export const SessionStatusChip = ({ status }: { status: SessionStatus }) => (
  <span className={`${CHIP} ${status === "Attendance recorded" ? "bg-emerald-900 text-emerald-300" : status === "Upcoming" ? "bg-teal-900 text-teal-200" : "bg-amber-900 text-amber-300"}`}>{status}</span>
);

/** The step a quiz score suggests: a pie and its name, or the pending-classification mark. */
export const Suggestion = ({ level, area }: { level: ScoreLevel; area?: AreaId }) => (
  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300" data-suggestion={level.pending ? "pending" : level.step}>
    <CompetencePie step={level.pending ? null : level.step} pending={level.pending} size={16} label={`${area ? `${areaLabel(area)}: ` : ""}${level.pending ? PENDING_LABEL : stepLabel(level.step)}`} />
    {level.pending ? <span className="text-amber-300 font-medium">{PENDING_LABEL}</span> : <span>{level.level} <span className="text-slate-500">({level.competency})</span></span>}
  </span>
);

/** A small heading inside an opened record. */
export const SubHead = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 mt-5 mb-2">
    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{children}</div>
    {right}
  </div>
);

export const smallBtn = "rounded-lg border border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-teal-400 hover:text-teal-200 transition-colors inline-flex items-center gap-1.5";

const COMPETENCY_STEPS: Record<Competency, Step[]> = { Basic: [0, 1], Intermediate: [2, 3], Advanced: [4] };

/** The competency guide: the indicator scale, what each competency means, who needs which level, and the two rules. */
export const CompetencyGuide = ({ defaultOpen = false }: { defaultOpen?: boolean }) => (
  <div data-competence-guide>
    <Disclosure title="Competency guide" sub="The five indicators and their score thresholds, what each competency means, and the level each role is required to hold." icon={<GraduationCap />} defaultOpen={defaultOpen}>
      <div className="grid lg:grid-cols-2 gap-6">
        <div>
          <div className="text-sm font-semibold text-slate-100 mb-2">Indicators and score thresholds</div>
          <table className="w-full text-sm" data-indicator-table>
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {["No.", "Indicator", "Competency", "Level", "Score"].map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {INDICATORS.map((i) => (
                <tr key={i.no} className="border-t border-line">
                  <td className="py-2 pr-3 text-slate-400 tabular-nums">{i.no}</td>
                  <td className="py-2 pr-3"><CompetencePie step={i.step} size={22} /></td>
                  <td className="py-2 pr-3"><LevelChip level={i.competency} /></td>
                  <td className="py-2 pr-3 text-slate-100">{i.level}</td>
                  <td className="py-2 text-slate-300">{i.threshold}</td>
                </tr>
              ))}
              <tr className="border-t border-line">
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3"><CompetencePie step={null} pending size={22} /></td>
                <td className="py-2 pr-3 text-slate-100 font-medium" colSpan={2}>{PENDING_LABEL}</td>
                <td className="py-2 text-slate-300">80 to below 100</td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed" data-pending-note>{PENDING_NOTE}</p>

          <div className="text-sm font-semibold text-slate-100 mt-5 mb-2">How a person&apos;s competency is decided</div>
          <ul className="space-y-2">
            {GUIDE_RULES.map((r) => (
              <li key={r.title} className="rounded-xl bg-inset px-3 py-2">
                <div className="text-sm font-medium text-slate-100">{r.title}</div>
                <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{r.text}</div>
              </li>
            ))}
            <li className="rounded-xl bg-inset px-3 py-2">
              <div className="text-sm font-medium text-slate-100">Meeting the requirement</div>
              <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">A person meets the requirement when their overall competency is at or above the level required for their role. Otherwise they have a gap, and the areas below the requirement are named.</div>
            </li>
          </ul>
        </div>

        <div>
          <div className="text-sm font-semibold text-slate-100 mb-2">What each competency means</div>
          <div className="space-y-2">
            {COMPETENCIES.map((c) => (
              <div key={c.competency} className="rounded-xl border border-line px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <LevelChip level={c.competency} />
                  <span className="inline-flex items-center gap-1">{COMPETENCY_STEPS[c.competency].map((s) => <CompetencePie key={s} step={s} size={16} />)}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{c.means}</p>
                <p className="text-xs text-slate-500 mt-1">Typical positions: {c.positions}.</p>
              </div>
            ))}
          </div>

          <div className="text-sm font-semibold text-slate-100 mt-5 mb-2">Required level by role</div>
          <table className="w-full text-sm" data-required-levels>
            <tbody>
              {REQUIRED_LEVELS.map((r) => (
                <tr key={r.role} className="border-t border-line first:border-0">
                  <td className="py-1.5 pr-3 text-slate-200">{r.role}</td>
                  <td className="py-1.5 text-right"><LevelChip level={r.level} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-2">The four areas assessed: {AREAS.map((a) => a.label).join(", ")}.</p>
        </div>
      </div>
    </Disclosure>
  </div>
);
