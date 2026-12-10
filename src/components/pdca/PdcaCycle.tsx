"use client";
import { useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import type { PdcaPhase, PdcaStage } from "@/components/pdca/wedges";

interface PdcaCycleProps {
  phases: PdcaPhase[];
  onPick: (stage: PdcaStage) => void;
}

const W = 1000;
const R_IN = 116;
const R_OUT = 154;
const STAGE_GAP = 80; // distance from the ring to the rows of stage links
const CX = W / 2;
const CY = R_OUT + STAGE_GAP + 14;
const H = CY * 2;
const R_MID = (R_IN + R_OUT) / 2;
const PILL_H = 34;
const FONT = "'Google Sans', system-ui, sans-serif";
const ORIGIN = `${CX}px ${CY}px`;

/** Angle 0° is the top of the circle; angles increase clockwise. */
const pol = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
};
const band = (a0: number, a1: number) => {
  const [x0, y0] = pol(R_OUT, a0);
  const [x1, y1] = pol(R_OUT, a1);
  const [x2, y2] = pol(R_IN, a1);
  const [x3, y3] = pol(R_IN, a0);
  // The band ends in a point, so each arc reads as an arrow into the next phase.
  const [tx, ty] = pol(R_MID, a1 + 9);
  return `M ${x0} ${y0} A ${R_OUT} ${R_OUT} 0 0 1 ${x1} ${y1} L ${tx} ${ty} L ${x2} ${y2} A ${R_IN} ${R_IN} 0 0 0 ${x3} ${y3} Z`;
};
const pillWidth = (label: string) => Math.max(128, Math.round(label.length * 7.7 + 66));

interface Placed {
  stage: PdcaStage;
  step: number;
  /** pill top-left */
  x: number;
  y: number;
  w: number;
  /** leader line */
  path: string;
}

/** Lay the stages of one phase out beside its arc: a row above/below, a column left/right. */
const place = (phaseIndex: number, stages: PdcaStage[], firstStep: number): Placed[] => {
  const n = stages.length;
  const centre = phaseIndex * 90;
  const widths = stages.map((s) => pillWidth(s.label));
  const spread = n === 1 ? 0 : Math.min(26, 60 / (n - 1));
  return stages.map((stage, k) => {
    const w = widths[k];
    const ang = centre + (k - (n - 1) / 2) * spread;
    const [ax, ay] = pol(R_OUT + 5, ang);
    const [bx, by] = pol(R_OUT + 34, ang);
    let x = 0;
    let y = 0;
    let px = 0;
    let py = 0;
    let c2: [number, number] = [0, 0];
    if (phaseIndex === 0 || phaseIndex === 2) {
      const gap = 14;
      const total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1);
      // Visual order follows the arc: left → right on top, right → left underneath.
      const before = phaseIndex === 0 ? widths.slice(0, k) : widths.slice(k + 1);
      x = CX - total / 2 + before.reduce((a, b) => a + b, 0) + gap * before.length;
      y = phaseIndex === 0 ? CY - R_OUT - STAGE_GAP : CY + R_OUT + STAGE_GAP - PILL_H;
      px = x + w / 2;
      py = phaseIndex === 0 ? y + PILL_H : y;
      c2 = [px, py + (phaseIndex === 0 ? 30 : -30)];
    } else {
      const gap = 12;
      const total = n * PILL_H + gap * (n - 1);
      const order = phaseIndex === 1 ? k : n - 1 - k; // left arc runs bottom → top
      y = CY - total / 2 + order * (PILL_H + gap);
      x = phaseIndex === 1 ? CX + R_OUT + 66 : CX - R_OUT - 66 - w;
      px = phaseIndex === 1 ? x : x + w;
      py = y + PILL_H / 2;
      c2 = [px + (phaseIndex === 1 ? -34 : 34), py];
    }
    return { stage, step: firstStep + k, x, y, w, path: `M ${ax} ${ay} C ${bx} ${by}, ${c2[0]} ${c2[1]}, ${px} ${py}` };
  });
};

/**
 * The module's journey as a Plan → Do → Check → Act cycle.
 * Every stage is always visible as a numbered link beside its arc. Nothing
 * overlaps and nothing is hidden.
 *
 * At rest the wheel behaves like the landing emblem: a halo breathes, sonar
 * rings ripple out, a band of light runs round the cycle and each numbered step
 * pings in turn, so the order reads at a glance. Hovering a phase switches to
 * the relationship-graph language: the arc lifts and echoes, dotted links flow
 * out to its steps with sparks riding them, and the core pulses in that colour.
 */
export const PdcaCycle = ({ phases, onPick }: PdcaCycleProps) => {
  const [active, setActive] = useState<number | null>(null);
  // Steps are numbered once around the cycle, starting at Plan.
  const layout = phases.map((p, i) => place(i, p.stages, 1 + phases.slice(0, i).reduce((n, q) => n + q.stages.length, 0)));
  const key = (e: KeyboardEvent, s: PdcaStage) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick(s);
    }
  };
  const cur = active != null ? phases[active] : null;
  const idle = active == null;
  const steps = layout.reduce((n, l) => n + l.length, 0);
  /** One full round of step pings at rest: each step in turn, then a pause. */
  const beat = Math.max(4.2, steps * 0.6 + 1.8);

  return (
    <div>
      {/* ── Wide screens: the cycle ── */}
      <svg viewBox={`0 0 ${W} ${H}`} className="hidden md:block w-full max-w-5xl mx-auto select-none" role="group" aria-label="Plan, Do, Check, Act cycle" onMouseLeave={() => setActive(null)}>
        <defs>
          <filter id="pdcaGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="pdcaSoft" x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="pdcaHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#969cc3" stopOpacity="0.30" />
            <stop offset="55%" stopColor="#abb9d7" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#abb9d7" stopOpacity="0" />
          </radialGradient>
          {/* The shape of the four arcs, so the travelling light only shows on the ring itself. */}
          <mask id="pdcaBands" maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
            {phases.map((p, i) => (
              <path key={p.phase} d={band(i * 90 - 40, i * 90 + 31)} fill="#fff" />
            ))}
          </mask>
          <radialGradient id="pdcaCore" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="#f4f6fb" />
            <stop offset="100%" stopColor="#efeef2" />
          </radialGradient>
          {phases.map((p, i) => {
            const c = i * 90;
            const [sx, sy] = pol(R_MID, c - 34);
            const [ex, ey] = pol(R_MID, c + 30);
            // The bottom arc is drawn right → left so its label is not upside-down.
            const d = i === 2 ? `M ${ex} ${ey} A ${R_MID} ${R_MID} 0 0 0 ${sx} ${sy}` : `M ${sx} ${sy} A ${R_MID} ${R_MID} 0 0 1 ${ex} ${ey}`;
            return <path key={p.phase} id={`pdcaLabel${i}`} d={d} fill="none" />;
          })}
        </defs>

        {/* At rest: a breathing halo and sonar rings, like the landing emblem. They fade out while a phase is in focus. */}
        <g className="pdca-idle" opacity={idle ? 1 : 0} style={{ transition: "opacity .35s", transformOrigin: ORIGIN }}>
          <circle cx={CX} cy={CY} r={R_OUT + 74} fill="url(#pdcaHalo)" className="pdca-halo" style={{ transformOrigin: ORIGIN }} />
          {[0, 1].map((k) => (
            <circle key={k} cx={CX} cy={CY} r={R_OUT} fill="none" stroke="#65948d" strokeWidth="1.6" className="pdca-sonar" style={{ transformOrigin: ORIGIN, animationDelay: `${k * 1.9}s` }} />
          ))}
        </g>

        {/* guide rings + a dashed ring that drifts clockwise: the cycle never stops */}
        <circle cx={CX} cy={CY} r={R_OUT + 16} fill="none" stroke="rgba(101,148,141,0.1)" strokeWidth="1" />
        <circle cx={CX} cy={CY} r={R_IN - 14} fill="none" stroke={cur ? cur.color : "rgba(101,148,141,0.28)"} strokeOpacity={cur ? 0.7 : 1} strokeWidth="1.5" strokeDasharray="3 11" className={cur ? "pdca-flow pdca-fast" : "pdca-flow"} style={{ transition: "stroke .25s" }} />
        <g className="pdca-orbit" style={{ transformOrigin: ORIGIN }}>
          <circle cx={CX} cy={CY - R_IN + 14} r="3.5" fill={cur ? cur.color : "#79a9a1"} filter="url(#pdcaGlow)" style={{ transition: "fill .25s" }} />
        </g>

        {/* In focus: the arc sends echoes outward, the way the graph's centre pulses. */}
        {cur && active != null && (
          <g key={`echo${active}`} style={{ pointerEvents: "none" }}>
            {[0, 1].map((k) => (
              <path key={k} d={band(active * 90 - 40, active * 90 + 31)} fill="none" stroke={cur.color} strokeWidth="2" className="pdca-echo" style={{ transformOrigin: ORIGIN, animationDelay: `${k * 0.9}s` }} />
            ))}
          </g>
        )}

        {/* leader lines: quiet at rest; in focus they become flowing dots with sparks riding out to each step */}
        {phases.map((p, i) =>
          layout[i].map((pl, k) => {
            const on = active === i;
            return (
              <g key={`l${pl.step}`} style={{ pointerEvents: "none" }}>
                <path d={pl.path} fill="none" stroke={p.color} strokeWidth="1.2" opacity={idle ? 0.4 : on ? 0.3 : 0.12} style={{ transition: "opacity .25s" }} />
                {on && (
                  <>
                    <path d={pl.path} fill="none" stroke={p.color} strokeWidth="2.6" strokeLinecap="round" strokeDasharray="1 13" className="pdca-dash" />
                    {[0, 1].map((n) => (
                      <circle key={n} r="3.2" fill={p.color} filter="url(#pdcaSoft)" className="pdca-spark">
                        <animateMotion dur={`${1.5 + k * 0.2}s`} begin={`${n * 0.75 + k * 0.18}s`} repeatCount="indefinite" path={pl.path} />
                      </circle>
                    ))}
                  </>
                )}
              </g>
            );
          }),
        )}

        {/* phase arcs */}
        {phases.map((p, i) => {
          const c = i * 90;
          const on = active === i;
          const single = p.stages.length === 1;
          return (
            <g key={p.phase} className="pdca-arc-in" style={{ transformOrigin: ORIGIN, animationDelay: `${i * 0.14}s` }}>
              <g onMouseEnter={() => setActive(i)} onClick={() => single && onPick(p.stages[0])} style={{ cursor: single ? "pointer" : "default", transformOrigin: ORIGIN, transform: on ? "scale(1.04)" : "scale(1)", transition: "transform .35s cubic-bezier(.34,1.56,.64,1)" }}>
                <path d={band(c - 40, c + 31)} fill={p.color} opacity={idle ? 0.92 : on ? 1 : 0.22} filter={on ? "url(#pdcaGlow)" : undefined} style={{ transition: "opacity .25s" }} />
                <text fontSize="15" fontWeight="800" fill="#062126" opacity={idle || on ? 1 : 0.5} style={{ fontFamily: FONT, letterSpacing: "3.5px", pointerEvents: "none" }} dominantBaseline="central">
                  <textPath href={`#pdcaLabel${i}`} startOffset="50%" textAnchor="middle">
                    {p.phase.toUpperCase()}
                  </textPath>
                </text>
              </g>
            </g>
          );
        })}

        {/* At rest: a band of light runs round the cycle, like the emblem. */}
        <g mask="url(#pdcaBands)" opacity={idle ? 1 : 0} style={{ transition: "opacity .3s", pointerEvents: "none" }}>
          <g className="pdca-light" style={{ transformOrigin: ORIGIN }}>
            <circle cx={CX} cy={CY} r={R_MID} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth={R_OUT - R_IN + 26} pathLength={1} strokeDasharray="0.07 0.93" style={{ filter: "blur(7px)" }} />
          </g>
        </g>

        {/* core */}
        {cur && <circle key={`pulse${active}`} cx={CX} cy={CY} r={R_IN - 26} fill="none" stroke={cur.color} strokeWidth="1.5" className="pdca-core-pulse" style={{ transformOrigin: ORIGIN, pointerEvents: "none" }} />}
        <circle cx={CX} cy={CY} r={R_IN - 26} fill="url(#pdcaCore)" stroke={cur ? cur.color : "rgba(101,148,141,0.35)"} strokeWidth="1.5" style={{ transition: "stroke .25s" }} />
        <foreignObject x={CX - 68} y={CY - 50} width="136" height="100" style={{ pointerEvents: "none" }}>
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: FONT }}>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: cur ? 0 : 3, color: cur ? cur.color : "#3a615c" }}>{cur ? cur.phase : "PDCA"}</div>
            <div style={{ fontSize: 11, lineHeight: 1.3, color: "#56607a", marginTop: 3 }}>{cur ? cur.meaning : "A continual cycle. Pick any step."}</div>
          </div>
        </foreignObject>

        {/* stage links */}
        {phases.map((p, i) =>
          layout[i].map((pl, k) => {
            const on = active === i;
            const bx = pl.x + PILL_H / 2;
            const by = pl.y + PILL_H / 2;
            return (
              <g key={`s${pl.step}`} className="pdca-pill-in" style={{ animationDelay: `${0.55 + pl.step * 0.07}s` }}>
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`Step ${pl.step}: ${pl.stage.label} (${p.phase})`}
                  onClick={() => onPick(pl.stage)}
                  onKeyDown={(e) => key(e, pl.stage)}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="pdca-pill"
                  opacity={idle || on ? 1 : 0.3}
                  style={{ cursor: "pointer", outline: "none", filter: on ? `drop-shadow(0 3px 9px ${p.color}66)` : undefined }}
                >
                  <rect x={pl.x} y={pl.y} width={pl.w} height={PILL_H} rx={PILL_H / 2} fill="#ffffff" stroke={p.color} strokeWidth={on ? 1.8 : 1.1} strokeOpacity={on ? 1 : 0.55} />
                  {/* A ping from the step number: one after another at rest (the order of the journey), together when the phase is in focus. */}
                  {(idle || on) && (
                    <circle
                      key={on ? "on" : "idle"}
                      cx={bx}
                      cy={by}
                      r={11}
                      fill="none"
                      stroke={p.color}
                      strokeWidth="1.6"
                      className={on ? "pdca-ping-on" : "pdca-ping"}
                      style={{ transformOrigin: `${bx}px ${by}px`, animationDuration: on ? undefined : `${beat}s`, animationDelay: on ? `${k * 0.25}s` : `${1.4 + (pl.step - 1) * 0.6}s`, pointerEvents: "none" }}
                    />
                  )}
                  <circle cx={bx} cy={by} r={11} fill={p.color} />
                  <text x={bx} y={by} textAnchor="middle" dominantBaseline="central" fontSize="11.5" fontWeight="800" fill="#062126" style={{ fontFamily: FONT }}>
                    {pl.step}
                  </text>
                  <text x={pl.x + PILL_H + 4} y={by} dominantBaseline="central" fontSize="13" fontWeight="600" fill="#2a3350" style={{ fontFamily: FONT }}>
                    {pl.stage.label}
                  </text>
                  <path d={`M ${pl.x + pl.w - 17} ${by - 4} l 4 4 l -4 4`} fill="none" stroke={p.color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="pdca-chev" />
                </g>
              </g>
            );
          }),
        )}

        <style>{`
          .pdca-flow { animation: pdcaFlow 3s linear infinite; }
          .pdca-flow.pdca-fast { animation-duration: 1.1s; }
          .pdca-dash { animation: pdcaFlow 0.8s linear infinite; }
          .pdca-orbit { animation: pdcaSpin 16s linear infinite; }
          .pdca-halo { animation: pdcaBreathe 5s ease-in-out infinite; }
          .pdca-sonar { opacity: 0; animation: pdcaSonar 3.8s ease-out infinite; }
          .pdca-light { animation: pdcaSpin 5.5s linear infinite; }
          .pdca-echo { opacity: 0; animation: pdcaEcho 1.8s ease-out infinite; }
          .pdca-core-pulse { animation: pdcaCorePulse 2.2s ease-out infinite; }
          .pdca-ping { opacity: 0; animation-name: pdcaPing; animation-timing-function: ease-out; animation-iteration-count: infinite; }
          .pdca-ping-on { opacity: 0; animation: pdcaPingOn 1.5s ease-out infinite; }
          .pdca-arc-in { animation: pdcaArcIn .7s cubic-bezier(.2,.8,.2,1) backwards; }
          .pdca-pill-in { animation: pdcaPillIn .5s ease-out backwards; }
          .pdca-pill { transition: opacity .25s, transform .2s, filter .25s; }
          .pdca-pill:hover, .pdca-pill:focus-visible { transform: translateY(-2px); }
          .pdca-pill:hover rect, .pdca-pill:focus-visible rect { fill: #f4f6fb; stroke-opacity: 1; }
          .pdca-pill:focus-visible rect { stroke-width: 2.4; }
          .pdca-chev { transition: transform .2s; }
          .pdca-pill:hover .pdca-chev { transform: translateX(3px); }
          @keyframes pdcaFlow { to { stroke-dashoffset: -28; } }
          @keyframes pdcaSpin { to { transform: rotate(360deg); } }
          @keyframes pdcaBreathe { 0%, 100% { transform: scale(1); opacity: .8; } 50% { transform: scale(1.07); opacity: 1; } }
          @keyframes pdcaSonar { 0% { transform: scale(.96); opacity: .5; } 60%, 100% { transform: scale(1.5); opacity: 0; } }
          @keyframes pdcaEcho { 0% { transform: scale(1.02); opacity: .65; } 100% { transform: scale(1.22); opacity: 0; } }
          @keyframes pdcaCorePulse { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(1.5); opacity: 0; } }
          @keyframes pdcaPing { 0% { transform: scale(1); opacity: .75; } 14%, 100% { transform: scale(2.3); opacity: 0; } }
          @keyframes pdcaPingOn { 0% { transform: scale(1); opacity: .8; } 70%, 100% { transform: scale(2.1); opacity: 0; } }
          @keyframes pdcaArcIn { from { opacity: 0; transform: rotate(-22deg) scale(.9); } }
          @keyframes pdcaPillIn { from { opacity: 0; transform: translateY(6px); } }
          @media (prefers-reduced-motion: reduce) {
            .pdca-flow, .pdca-dash, .pdca-orbit, .pdca-halo, .pdca-light, .pdca-arc-in, .pdca-pill-in { animation: none; }
            .pdca-sonar, .pdca-echo, .pdca-core-pulse, .pdca-ping, .pdca-ping-on, .pdca-spark { display: none; }
            .pdca-pill:hover, .pdca-pill:focus-visible { transform: none; }
          }
        `}</style>
      </svg>

      {/* ── Small screens: the same journey as a simple list ── */}
      <div className="md:hidden space-y-3">
        {phases.map((p, i) => (
          <div key={p.phase} className="rounded-2xl border border-line bg-inset p-3.5">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-bold tracking-widest" style={{ color: p.color }}>
                {p.phase.toUpperCase()}
              </span>
              <span className="text-xs text-slate-400">{p.meaning}</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {layout[i].map((pl) => (
                <button key={pl.step} onClick={() => onPick(pl.stage)} className="w-full flex items-center gap-2.5 rounded-xl bg-inset px-3 py-2.5 text-left active:bg-inset-2">
                  <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0" style={{ background: p.color, color: "#062126" }}>
                    {pl.step}
                  </span>
                  <span className="text-sm text-slate-100 font-medium flex-1">{pl.stage.label}</span>
                  <ChevronRight size={15} style={{ color: p.color }} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
