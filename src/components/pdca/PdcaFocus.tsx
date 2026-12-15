"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronRight, X } from "lucide-react";
import { archEdgeClip, archPath } from "@/components/ui/Arch";
import { PHASE_GRADIENT, type PdcaPhase, type PdcaStage } from "@/components/pdca/wedges";

interface PdcaFocusProps {
  phases: PdcaPhase[];
  onPick: (stage: PdcaStage) => void;
}

const INK = "#062126";
const grad = (p: PdcaPhase, angle = 135) => `linear-gradient(${angle}deg, ${PHASE_GRADIENT[p.phase][0]}, ${PHASE_GRADIENT[p.phase][1]})`;
/** Steps are numbered once around the cycle, starting at Plan. */
const firstStep = (phases: PdcaPhase[], i: number) => 1 + phases.slice(0, i).reduce((n, q) => n + q.stages.length, 0);

/* ───────────────────────── shared pieces ───────────────────────── */

/* Phases are named, never numbered: the only numbers on screen are the steps. */
const StepRow = ({ phase, stage, step, onPick, big = false }: { phase: PdcaPhase; stage: PdcaStage; step: number; onPick: (s: PdcaStage) => void; big?: boolean }) => (
  <button type="button" data-pdca-step={step} onClick={() => onPick(stage)} aria-label={`Step ${step}: ${stage.label} (${phase.phase})`}
    className={`list-row group w-full text-left rounded-xl flex items-center gap-3 ${big ? "px-4 py-3" : "px-3 py-2.5"}`}>
    <span className={`${big ? "w-8 h-8 text-sm" : "w-7 h-7 text-xs"} rounded-full font-bold flex items-center justify-center flex-shrink-0 tabular-nums`} style={{ background: grad(phase), color: INK }}>
      {step}
    </span>
    <span className="min-w-0 flex-1">
      <span className={`block font-semibold text-slate-100 leading-tight ${big ? "text-[15px]" : "text-sm"}`}>{stage.label}</span>
      {stage.hint && <span className="block text-xs text-slate-400 leading-snug mt-0.5">{stage.hint}</span>}
    </span>
    <ChevronRight size={15} className="flex-shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: phase.color }} />
  </button>
);

const C = 160;
const RO = 146;
const RI = 106;
const RM = (RO + RI) / 2;
const pol = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
/** An arc of the wheel that ends in a point, so it reads as an arrow into the next phase. */
const band = (a0: number, a1: number) => {
  const [x0, y0] = pol(RO, a0);
  const [x1, y1] = pol(RO, a1);
  const [x2, y2] = pol(RI, a1);
  const [x3, y3] = pol(RI, a0);
  const [tx, ty] = pol(RM, a1 + 9);
  return `M ${x0} ${y0} A ${RO} ${RO} 0 0 1 ${x1} ${y1} L ${tx} ${ty} L ${x2} ${y2} A ${RI} ${RI} 0 0 0 ${x3} ${y3} Z`;
};

/** The four-arc wheel on its own, without step links. Plan sits at the top and the cycle turns clockwise. */
const Ring = ({ phases, active, onActive, onChoose, uid, size, children }: { phases: PdcaPhase[]; active: number | null; onActive?: (i: number | null) => void; onChoose?: (i: number) => void; uid: string; size: number; children: ReactNode }) => (
  <svg viewBox="0 0 320 320" style={{ width: size, height: size, maxWidth: "100%" }} className="select-none flex-shrink-0" role="group" aria-label="Plan, Do, Check, Act cycle" onMouseLeave={() => onActive?.(null)}>
    <defs>
      {phases.map((p, i) => {
        const v = [{ x1: 0, y1: 0, x2: 1, y2: 0 }, { x1: 0, y1: 0, x2: 0, y2: 1 }, { x1: 1, y1: 0, x2: 0, y2: 0 }, { x1: 0, y1: 1, x2: 0, y2: 0 }][i % 4];
        return (
          <linearGradient key={p.phase} id={`${uid}w${i}`} {...v}>
            <stop offset="0" stopColor={PHASE_GRADIENT[p.phase][0]} />
            <stop offset="1" stopColor={PHASE_GRADIENT[p.phase][1]} />
          </linearGradient>
        );
      })}
      {phases.map((p, i) => {
        const [sx, sy] = pol(RM, i * 90 - 34);
        const [ex, ey] = pol(RM, i * 90 + 30);
        // The bottom arc is drawn right to left so its label is not upside-down.
        const d = i === 2 ? `M ${ex} ${ey} A ${RM} ${RM} 0 0 0 ${sx} ${sy}` : `M ${sx} ${sy} A ${RM} ${RM} 0 0 1 ${ex} ${ey}`;
        return <path key={p.phase} id={`${uid}l${i}`} d={d} fill="none" />;
      })}
      <radialGradient id={`${uid}core`} cx="50%" cy="38%" r="70%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#f5f4f0" />
      </radialGradient>
    </defs>
    <circle cx={C} cy={C} r={RO + 10} fill="none" stroke="rgba(44, 46, 58,0.08)" strokeWidth="1" />
    <circle cx={C} cy={C} r={RI - 12} fill="none" stroke={active != null ? phases[active].color : "rgba(65,155,144,0.3)"} strokeWidth="1.5" strokeDasharray="3 10" style={{ transition: "stroke .25s" }} />
    {phases.map((p, i) => {
      const on = active === i;
      return (
        <g key={p.phase} onMouseEnter={() => onActive?.(i)} onClick={() => onChoose?.(i)}
          role={onChoose ? "button" : undefined} tabIndex={onChoose ? 0 : undefined} aria-label={onChoose ? `${p.phase}: ${p.meaning}` : undefined} aria-pressed={onChoose ? on : undefined}
          onKeyDown={(e) => { if (onChoose && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onChoose(i); } }}
          style={{ cursor: onChoose ? "pointer" : "default", outline: "none", transformOrigin: `${C}px ${C}px`, transform: on ? "scale(1.045)" : "scale(1)", transition: "transform .3s cubic-bezier(.34,1.56,.64,1)" }}>
          <path d={band(i * 90 - 40, i * 90 + 31)} fill={`url(#${uid}w${i})`} opacity={active == null || on ? 1 : 0.28} style={{ transition: "opacity .25s", filter: on ? `drop-shadow(0 6px 10px ${p.color}77)` : undefined }} />
          <text fontSize="14.5" fontWeight="800" fill={INK} opacity={active == null || on ? 1 : 0.5} dominantBaseline="central" style={{ letterSpacing: "3.5px", pointerEvents: "none" }}>
            <textPath href={`#${uid}l${i}`} startOffset="50%" textAnchor="middle">{p.phase.toUpperCase()}</textPath>
          </text>
        </g>
      );
    })}
    <circle cx={C} cy={C} r={RI - 24} fill={`url(#${uid}core)`} stroke={active != null ? phases[active].color : "rgba(65,155,144,0.35)"} strokeWidth="1.5" style={{ transition: "stroke .25s" }} />
    <foreignObject x={C - 66} y={C - 52} width="132" height="104" style={{ pointerEvents: "none" }}>
      <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>{children}</div>
    </foreignObject>
  </svg>
);

const Core = ({ phase }: { phase: PdcaPhase | null }) => (
  <>
    <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: phase ? 0 : 3, color: phase ? phase.color : "#27645d" }}>{phase ? phase.phase : "PDCA"}</div>
    <div style={{ fontSize: 11, lineHeight: 1.3, color: "#56607a", marginTop: 3 }}>{phase ? phase.meaning : "Pick a phase to see its steps"}</div>
  </>
);

/** How far the steps panel curves in around the wheel. */
const ARCH = 46;
const ORDINAL = ["FIRST", "SECOND", "THIRD", "FOURTH"];

/**
 * A module's journey as a Plan → Do → Check → Act cycle.
 * At rest only the wheel is shown, centred. Choosing a phase slides the wheel aside and
 * opens that phase's steps in a panel whose edge curves round the wheel; choosing the same
 * phase again, or the close button, puts it away. Steps are numbered once around the cycle.
 */
export const PdcaFocus = ({ phases, onPick }: PdcaFocusProps) => {
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  /* Which way the wheel last moved, so it glides rather than jumps. Unset until the first choice. */
  const [moved, setMoved] = useState<"open" | "closed" | null>(null);
  const choose = (i: number | null) => {
    const to = i === sel ? null : i;
    if ((to === null) !== (sel === null)) setMoved(to === null ? "closed" : "open");
    setSel(to);
  };
  const p = sel === null ? null : phases[sel];
  const lit = sel ?? hover;
  const next = sel === null ? 0 : (sel + 1) % phases.length;
  return (
    <div data-pdca-focus data-open={p ? "true" : "false"} className="pt-10 pb-6">
      <div className="flex items-center justify-center gap-3 text-[11px] font-semibold tracking-[0.2em] uppercase text-slate-400 mb-6">
        <span className="h-px w-10 bg-inset-2" />
        {p ? "The journey, one phase at a time" : "Pick a phase to see its steps"}
        <span className="h-px w-10 bg-inset-2" />
      </div>
      <div className="flex flex-col lg:flex-row items-center justify-center gap-5 lg:gap-0 max-w-5xl mx-auto">
        <div className={`relative z-10 flex flex-col items-center gap-3 flex-shrink-0 ${moved ? `pdca-wheel-${moved}` : ""}`}>
          <div className="hidden md:block">
            <Ring phases={phases} active={lit} onActive={sel === null ? setHover : undefined} onChoose={choose} uid="pdcaF" size={320}><Core phase={lit === null ? null : phases[lit]} /></Ring>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Choose a phase">
            {phases.map((q, i) => (
              <button key={q.phase} type="button" aria-pressed={i === sel} aria-expanded={i === sel} data-pdca-phase={q.phase} onClick={() => choose(i)}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                style={i === sel ? { background: grad(q, 90), color: INK, boxShadow: `0 8px 16px -10px ${q.color}` } : { background: "rgba(44, 46, 58,0.05)", color: "#56607a" }}>
                {q.phase}
              </button>
            ))}
          </div>
        </div>

        {p && sel !== null && (
          <section key={p.phase} data-pdca-panel={p.phase} aria-label={`${p.phase}: ${p.meaning}`}
            className="pdca-panel relative w-full lg:w-[540px] xl:w-[620px] lg:-ml-7 flex-shrink-0"
            style={{ filter: `drop-shadow(0 18px 26px ${p.color}40) drop-shadow(0 0 1px rgba(44, 46, 58,0.3))`, ["--arch" as string]: archEdgeClip(ARCH, "left") }}>
            {/* the surface: its left edge curves in around the wheel, like the side menu */}
            <div className="pdca-panel-bg absolute inset-0 rounded-3xl lg:rounded-l-none" style={{ background: `linear-gradient(105deg, #ffffff 30%, color-mix(in oklab, ${PHASE_GRADIENT[p.phase][0]} 16%, white))` }} />
            <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-full hidden lg:block" width={ARCH} viewBox={`0 0 ${ARCH} 100`} preserveAspectRatio="none" style={{ overflow: "visible" }}>
              <path d={archPath(ARCH, "left")} fill="none" stroke={p.color} strokeOpacity="0.55" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="relative px-5 py-5 lg:pl-[72px] lg:pr-6">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold tracking-[0.18em]" style={{ color: p.color }}>{ORDINAL[sel]} OF {phases.length} PHASES</div>
                  <h3 className="text-2xl font-semibold text-slate-50 leading-tight mt-0.5">{p.phase}</h3>
                  <p className="text-sm text-slate-400 mt-0.5">{p.meaning}</p>
                </div>
                <button type="button" data-pdca-close onClick={() => choose(sel)} aria-label="Hide the steps" title="Hide the steps"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-inset transition-colors flex-shrink-0">
                  <X size={16} />
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {p.stages.map((s, k) => <StepRow key={s.label} phase={p} stage={s} step={firstStep(phases, sel) + k} onPick={onPick} big />)}
              </div>
              <div className="flex items-center justify-between gap-3 mt-4">
                <span className="text-xs text-slate-400">{p.stages.length === 1 ? "1 step in this phase" : `${p.stages.length} steps in this phase`}</span>
                <button type="button" data-pdca-next onClick={() => setSel(next)} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:border-slate-500 transition-colors">
                  {next === 0 ? "Back to" : "Next:"} {phases[next].phase} <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
