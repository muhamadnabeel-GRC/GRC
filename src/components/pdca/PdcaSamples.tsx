"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronRight, CornerDownLeft } from "lucide-react";
import { PHASE_GRADIENT, type PdcaPhase, type PdcaStage } from "@/components/pdca/wedges";

/**
 * Three alternative ways to show a module's Plan → Do → Check → Act journey.
 * They are design samples: the module landing offers a switch between them
 * until one is chosen, after which the other two are removed.
 */

interface SampleProps {
  phases: PdcaPhase[];
  onPick: (stage: PdcaStage) => void;
}

const INK = "#062126";
const grad = (p: PdcaPhase, angle = 135) => `linear-gradient(${angle}deg, ${PHASE_GRADIENT[p.phase][0]}, ${PHASE_GRADIENT[p.phase][1]})`;
/** Steps are numbered once around the cycle, starting at Plan. */
const firstStep = (phases: PdcaPhase[], i: number) => 1 + phases.slice(0, i).reduce((n, q) => n + q.stages.length, 0);

/* ───────────────────────── shared pieces ───────────────────────── */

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

/* Phases are named, never numbered: the only numbers on screen are the steps. */
const PhaseTag = ({ phase }: { phase: PdcaPhase }) => (
  <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tracking-[0.18em]" style={{ background: grad(phase, 90), color: INK }}>
    {phase.phase.toUpperCase()}
  </span>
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
        <stop offset="100%" stopColor="#eef1f8" />
      </radialGradient>
    </defs>
    <circle cx={C} cy={C} r={RO + 10} fill="none" stroke="rgba(37,51,98,0.08)" strokeWidth="1" />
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
    <div style={{ fontSize: 11, lineHeight: 1.3, color: "#56607a", marginTop: 3 }}>{phase ? phase.meaning : "A continual cycle. Pick any step."}</div>
  </>
);

/* ───────────────────────── Sample A: wheel with four panels ───────────────────────── */

/**
 * The wheel stays in the middle. Each phase gets a panel on its own side of the wheel
 * (Plan above, Do right, Check below, Act left) holding its numbered steps with a
 * one-line description. Pointing at a panel or its arc brings that phase forward.
 */
export const PdcaCompass = ({ phases, onPick }: SampleProps) => {
  const [active, setActive] = useState<number | null>(null);
  const AREA = ["plan", "do", "check", "act"];
  return (
    <div data-pdca-sample="A" className="pdca-compass grid gap-3 lg:gap-x-5 lg:gap-y-2 items-center">
      <div className="hidden lg:flex justify-center" data-area style={{ ["--area" as string]: "ring" }}>
        <Ring phases={phases} active={active} onActive={setActive} uid="pdcaA" size={300}><Core phase={active != null ? phases[active] : null} /></Ring>
      </div>
      {phases.map((p, i) => {
        const on = active === i;
        const across = i === 0 || i === 2;
        const first = firstStep(phases, i);
        return (
          <section key={p.phase} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
            data-area className={`rounded-2xl bg-white/75 p-3 transition-all duration-300 ${across ? "lg:justify-self-center lg:w-full lg:max-w-3xl" : ""}`}
            style={{ ["--area" as string]: AREA[i], border: `1px solid ${on ? p.color : "rgba(37,51,98,0.09)"}`, boxShadow: on ? `0 14px 30px -18px ${p.color}` : "0 6px 18px -14px rgba(27,34,54,0.35)", opacity: active == null || on ? 1 : 0.55 }}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-2.5">
              <PhaseTag phase={p} />
              <span className="text-xs text-slate-400">{p.meaning}</span>
            </div>
            <div className={`grid gap-2 ${across ? "pdca-across" : ""}`} style={{ ["--n" as string]: p.stages.length }}>
              {p.stages.map((s, k) => <StepRow key={s.label} phase={p} stage={s} step={first + k} onPick={onPick} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
};

/* ───────────────────────── Sample B: step track ───────────────────────── */

/**
 * The cycle laid out left to right as four columns, the way people read a process:
 * a chevron bar names the phases, each column lists its steps, and a return line
 * underneath shows that Act leads back into Plan.
 */
export const PdcaTrack = ({ phases, onPick }: SampleProps) => {
  const [active, setActive] = useState<number | null>(null);
  return (
    <div data-pdca-sample="B" onMouseLeave={() => setActive(null)}>
      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        {phases.map((p, i) => {
          const on = active === i;
          const first = firstStep(phases, i);
          const tip = 18;
          return (
            <section key={p.phase} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} className="flex flex-col transition-opacity duration-300" style={{ opacity: active == null || on ? 1 : 0.6 }}>
              <div className="relative h-[52px] flex items-center pl-7 pr-6 xl:-mr-3"
                style={{ background: grad(p, 90), color: INK, clipPath: `polygon(0 0, calc(100% - ${tip}px) 0, 100% 50%, calc(100% - ${tip}px) 100%, 0 100%, ${i === 0 ? 0 : tip}px 50%)`, borderRadius: i === 0 ? "14px 0 0 14px" : 0, filter: on ? "saturate(1.15)" : undefined }}>
                <span className="text-sm font-extrabold tracking-[0.22em]">{p.phase.toUpperCase()}</span>
              </div>
              <div className="mt-2 flex-1 rounded-2xl bg-white/75 p-3 transition-all duration-300" style={{ border: `1px solid ${on ? p.color : "rgba(37,51,98,0.09)"}`, boxShadow: on ? `0 14px 30px -18px ${p.color}` : "0 6px 18px -14px rgba(27,34,54,0.35)" }}>
                <p className="text-xs text-slate-400 px-1 pb-2.5 min-h-[2rem]">{p.meaning}</p>
                <div className="space-y-2">
                  {p.stages.map((s, k) => <StepRow key={s.label} phase={p} stage={s} step={first + k} onPick={onPick} />)}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      {/* The way back: Act feeds the next Plan. */}
      <div className="hidden xl:block relative mt-1 h-14" aria-hidden>
        <svg viewBox="0 0 1000 56" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="pdcaBack" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0" stopColor={PHASE_GRADIENT.Act[1]} />
              <stop offset="1" stopColor={PHASE_GRADIENT.Plan[1]} />
            </linearGradient>
          </defs>
          <path d="M 875 2 C 875 44, 760 40, 500 40 C 240 40, 125 44, 125 8" fill="none" stroke="url(#pdcaBack)" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute left-[12.5%] top-0 -translate-x-1/2 w-0 h-0" style={{ borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderBottom: `9px solid ${PHASE_GRADIENT.Plan[1]}` }} />
        <span className="absolute left-1/2 top-[40px] -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-slate-300 border border-line whitespace-nowrap">
          <CornerDownLeft size={12} className="text-slate-400" /> Then round again: what you learn in <b className="font-semibold">Act</b> shapes the next <b className="font-semibold">Plan</b>
        </span>
      </div>
    </div>
  );
};

/* ───────────────────────── Sample C: pick a phase ───────────────────────── */

/**
 * One phase at a time. The wheel on the left is the chooser; the panel on the right
 * shows only the steps of the phase that is chosen, with room to explain each one,
 * and a button that moves on to the next phase.
 */
export const PdcaFocus = ({ phases, onPick }: SampleProps) => {
  const [sel, setSel] = useState(0);
  const p = phases[sel];
  const first = firstStep(phases, sel);
  const next = (sel + 1) % phases.length;
  return (
    <div data-pdca-sample="C" className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] items-center max-w-5xl mx-auto">
      <div className="flex flex-col items-center gap-3">
        <div className="hidden md:block">
          <Ring phases={phases} active={sel} onChoose={setSel} uid="pdcaC" size={320}><Core phase={p} /></Ring>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Choose a phase">
          {phases.map((q, i) => (
            <button key={q.phase} type="button" role="tab" aria-selected={i === sel} data-pdca-phase={q.phase} onClick={() => setSel(i)}
              className="rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
              style={i === sel ? { background: grad(q, 90), color: INK, boxShadow: `0 8px 16px -10px ${q.color}` } : { background: "rgba(37,51,98,0.05)", color: "#56607a" }}>
              {q.phase}
            </button>
          ))}
        </div>
      </div>
      <section key={p.phase} className="reveal rounded-2xl bg-white/80 overflow-hidden" style={{ border: `1px solid ${p.color}55`, boxShadow: `0 18px 40px -24px ${p.color}` }} role="tabpanel" aria-label={p.phase}>
        <div className="flex items-center gap-3.5 px-5 py-4 border-b border-line" style={{ background: `linear-gradient(90deg, ${PHASE_GRADIENT[p.phase][0]}38, rgba(255,255,255,0) 80%)` }}>
          <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-lg font-bold flex-shrink-0" style={{ background: grad(p), color: INK, boxShadow: `0 8px 16px -9px ${p.color}` }}>{p.phase[0]}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-[0.18em] text-slate-400">{["FIRST", "SECOND", "THIRD", "FOURTH"][sel]} OF {phases.length} PHASES</div>
            <h3 className="text-lg font-semibold text-slate-50 leading-tight">{p.phase} <span className="font-normal text-slate-400">· {p.meaning}</span></h3>
          </div>
        </div>
        <div className="p-4 space-y-2">
          {p.stages.map((s, k) => <StepRow key={s.label} phase={p} stage={s} step={first + k} onPick={onPick} big />)}
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-line">
          <span className="text-xs text-slate-400">{p.stages.length === 1 ? "1 step in this phase" : `${p.stages.length} steps in this phase`} · open any of them</span>
          <button type="button" data-pdca-next onClick={() => setSel(next)} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-slate-500 transition-colors">
            {next === 0 ? "Back to" : "Next:"} {phases[next].phase} <ArrowRight size={13} />
          </button>
        </div>
      </section>
    </div>
  );
};
