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
const FONT = "Inter, system-ui, sans-serif";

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
 * Every stage is always visible as a numbered link beside its arc; hovering a
 * phase lights up its arc and links. Nothing overlaps and nothing is hidden.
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
          <radialGradient id="pdcaCore" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="#123138" />
            <stop offset="100%" stopColor="#08161b" />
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

        {/* guide rings + a dashed ring that drifts clockwise: the cycle never stops */}
        <circle cx={CX} cy={CY} r={R_OUT + 16} fill="none" stroke="rgba(94,234,212,0.10)" strokeWidth="1" />
        <circle cx={CX} cy={CY} r={R_IN - 14} fill="none" stroke="rgba(94,234,212,0.28)" strokeWidth="1.5" strokeDasharray="3 11" className="pdca-flow" />
        <g className="pdca-orbit" style={{ transformOrigin: `${CX}px ${CY}px` }}>
          <circle cx={CX} cy={CY - R_IN + 14} r="3.5" fill="#5eead4" filter="url(#pdcaGlow)" />
        </g>

        {/* leader lines */}
        {phases.map((p, i) =>
          layout[i].map((pl) => (
            <path
              key={`l${pl.step}`}
              d={pl.path}
              fill="none"
              stroke={p.color}
              strokeWidth={active === i ? 2 : 1.2}
              strokeDasharray={active === i ? "5 7" : undefined}
              className={active === i ? "pdca-dash" : undefined}
              opacity={active == null ? 0.4 : active === i ? 0.95 : 0.12}
              style={{ transition: "opacity .25s" }}
            />
          )),
        )}

        {/* phase arcs */}
        {phases.map((p, i) => {
          const c = i * 90;
          const on = active === i;
          const single = p.stages.length === 1;
          return (
            <g key={p.phase} onMouseEnter={() => setActive(i)} onClick={() => single && onPick(p.stages[0])} style={{ cursor: single ? "pointer" : "default" }}>
              <path d={band(c - 40, c + 31)} fill={p.color} opacity={active == null ? 0.92 : on ? 1 : 0.22} filter={on ? "url(#pdcaGlow)" : undefined} style={{ transition: "opacity .25s" }} />
              <text fontSize="15" fontWeight="800" fill="#062126" opacity={active == null || on ? 1 : 0.5} style={{ fontFamily: FONT, letterSpacing: "3.5px", pointerEvents: "none" }} dominantBaseline="central">
                <textPath href={`#pdcaLabel${i}`} startOffset="50%" textAnchor="middle">
                  {p.phase.toUpperCase()}
                </textPath>
              </text>
            </g>
          );
        })}

        {/* core */}
        <circle cx={CX} cy={CY} r={R_IN - 26} fill="url(#pdcaCore)" stroke={cur ? cur.color : "rgba(94,234,212,0.35)"} strokeWidth="1.5" style={{ transition: "stroke .25s" }} />
        <foreignObject x={CX - 68} y={CY - 50} width="136" height="100" style={{ pointerEvents: "none" }}>
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: FONT }}>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: cur ? 0 : 3, color: cur ? cur.color : "#5eead4" }}>{cur ? cur.phase : "PDCA"}</div>
            <div style={{ fontSize: 11, lineHeight: 1.3, color: "#94a3b8", marginTop: 3 }}>{cur ? cur.meaning : "A continual cycle. Pick any step."}</div>
          </div>
        </foreignObject>

        {/* stage links */}
        {phases.map((p, i) =>
          layout[i].map((pl) => {
            const on = active === i;
            return (
              <g
                key={`s${pl.step}`}
                role="button"
                tabIndex={0}
                aria-label={`Step ${pl.step}: ${pl.stage.label} (${p.phase})`}
                onClick={() => onPick(pl.stage)}
                onKeyDown={(e) => key(e, pl.stage)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="pdca-pill"
                opacity={active == null || on ? 1 : 0.3}
                style={{ cursor: "pointer", transition: "opacity .25s", outline: "none" }}
              >
                <rect x={pl.x} y={pl.y} width={pl.w} height={PILL_H} rx={PILL_H / 2} fill="#0c2329" stroke={p.color} strokeWidth={on ? 1.8 : 1.1} strokeOpacity={on ? 1 : 0.55} />
                <circle cx={pl.x + PILL_H / 2} cy={pl.y + PILL_H / 2} r={11} fill={p.color} />
                <text x={pl.x + PILL_H / 2} y={pl.y + PILL_H / 2} textAnchor="middle" dominantBaseline="central" fontSize="11.5" fontWeight="800" fill="#062126" style={{ fontFamily: FONT }}>
                  {pl.step}
                </text>
                <text x={pl.x + PILL_H + 4} y={pl.y + PILL_H / 2} dominantBaseline="central" fontSize="13" fontWeight="600" fill="#e2e8f0" style={{ fontFamily: FONT }}>
                  {pl.stage.label}
                </text>
                <path d={`M ${pl.x + pl.w - 17} ${pl.y + PILL_H / 2 - 4} l 4 4 l -4 4`} fill="none" stroke={p.color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            );
          }),
        )}

        <style>{`
          .pdca-flow { animation: pdcaFlow 3s linear infinite; }
          .pdca-dash { animation: pdcaFlow 1.1s linear infinite; }
          .pdca-orbit { animation: pdcaOrbit 16s linear infinite; }
          .pdca-pill:hover rect, .pdca-pill:focus-visible rect { fill: #123138; stroke-opacity: 1; }
          .pdca-pill:focus-visible rect { stroke-width: 2.4; }
          @keyframes pdcaFlow { to { stroke-dashoffset: -28; } }
          @keyframes pdcaOrbit { to { transform: rotate(360deg); } }
          @media (prefers-reduced-motion: reduce) { .pdca-flow, .pdca-dash, .pdca-orbit { animation: none; } }
        `}</style>
      </svg>

      {/* ── Small screens: the same journey as a simple list ── */}
      <div className="md:hidden space-y-3">
        {phases.map((p, i) => (
          <div key={p.phase} className="rounded-2xl border border-white/[0.07] bg-black/15 p-3.5">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-bold tracking-widest" style={{ color: p.color }}>
                {p.phase.toUpperCase()}
              </span>
              <span className="text-xs text-slate-400">{p.meaning}</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {layout[i].map((pl) => (
                <button key={pl.step} onClick={() => onPick(pl.stage)} className="w-full flex items-center gap-2.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-left active:bg-white/10">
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
