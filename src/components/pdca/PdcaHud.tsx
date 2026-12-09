// @ts-nocheck
import { useState } from "react";
import { _arc, _pol } from "@/components/pdca/geometry";

/* ════════════════════ PDCA HUD — glowing reticle; arcs rotate, stages reveal on hover ════════════════════ */
export const PdcaHud = ({ wedges, onPick }) => {
  const [hov, setHov] = useState(null);
  const C = 230, Rcore = 56, rInner = 88, rTick0 = 104, rTick1 = 118, rArc0 = 132, rArc1 = 154, rOuter = 172;
  const centers = [0, 90, 180, 270];     // Plan top, Do right, Check bottom, Act left
  const half = 45, gap = 7;
  const F = "Poppins, Nunito, system-ui, sans-serif";
  return (
    <div className="flex justify-center py-2">
      <svg viewBox="0 0 460 470" className="w-full max-w-lg mx-auto select-none" style={{ overflow: "visible" }} onMouseLeave={() => setHov(null)}>
        <defs>
          {wedges.map((w, i) => <filter key={i} id={`hudg${i}`} x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="0" stdDeviation="5" floodColor={w.peelLite} floodOpacity="0.95" /></filter>)}
          <filter id="hudSoft" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#5eeadf" floodOpacity="0.6" /></filter>
        </defs>

        <circle cx={C} cy={C} r={rInner} fill="none" stroke="rgba(94,234,212,0.16)" strokeWidth="1" />
        <circle cx={C} cy={C} r={rOuter} fill="none" stroke="rgba(94,234,212,0.10)" strokeWidth="1" />

        {/* tick scale ring — counter-rotates while a stage is open */}
        <g style={{ transformBox: "fill-box", transformOrigin: "center", animation: hov != null ? "hudSpinRev 22s linear infinite" : "none" }}>
          {Array.from({ length: 72 }).map((_, k) => { const a = k * 5; const [x1, y1] = _pol(C, C, rTick0, a); const big = k % 6 === 0; const [x2, y2] = _pol(C, C, big ? rTick1 + 5 : rTick1, a); return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(94,234,212,0.22)" strokeWidth={big ? 1.4 : 0.7} />; })}
        </g>

        {/* thin glowing quadrant dividers (the 4 sections) */}
        {[45, 135, 225, 315].map(a => { const [x1, y1] = _pol(C, C, rInner - 8, a); const [x2, y2] = _pol(C, C, rOuter + 10, a); return <line key={a} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(94,234,212,0.55)" strokeWidth="1.2" filter="url(#hudSoft)" />; })}

        {/* thick broken arc ring — rotates while hovering */}
        <g style={{ transformBox: "fill-box", transformOrigin: "center", animation: hov != null ? "hudSpin 7s linear infinite" : "none" }}>
          {wedges.map((w, i) => { const c = centers[i]; const dim = hov != null && hov !== i ? 0.12 : 1; const path = _arc(C, C, rArc1, rArc0, c - half + gap, c + half - gap); return <path key={i} d={path} fill={w.peel} opacity={dim} filter={hov === i ? `url(#hudg${i})` : "none"} style={{ transition: "opacity .35s" }} />; })}
        </g>

        {/* outer accent ticks — slow counter-rotation */}
        <g style={{ transformBox: "fill-box", transformOrigin: "center", animation: hov != null ? "hudSpinRev 13s linear infinite" : "none" }}>
          {[18, 108, 198, 288].map((a, i) => <path key={i} d={_arc(C, C, rOuter + 7, rOuter + 3, a, a + 30)} fill="rgba(94,234,212,0.45)" />)}
        </g>

        {/* hit sectors + phase labels */}
        {wedges.map((w, i) => { const c = centers[i]; const dim = hov != null && hov !== i ? 0.15 : 1; const sector = `M ${C} ${C} L ${_pol(C, C, rOuter + 12, c - half).join(" ")} A ${rOuter + 12} ${rOuter + 12} 0 0 1 ${_pol(C, C, rOuter + 12, c + half).join(" ")} Z`; const [lx, ly] = _pol(C, C, (rTick1 + rArc0) / 2 + 6, c);
          return (
            <g key={i} onMouseEnter={() => setHov(i)} onClick={() => w.stages.length === 1 && onPick(w.stages[0].tab)} style={{ cursor: "pointer" }}>
              <path d={sector} fill="transparent" />
              {hov !== i && <text x={lx} y={ly + 4} textAnchor="middle" fontSize="15" fontWeight="600" fill={hov === i ? w.peelLite : "#cbd5e1"} opacity={dim} style={{ fontFamily: F, letterSpacing: "1.5px", transition: "opacity .35s", pointerEvents: "none" }}>{w.phase.toUpperCase()}</text>}
            </g>
          );
        })}

        {/* core */}
        <circle cx={C} cy={C} r={Rcore} fill="rgba(8,22,27,0.9)" stroke="rgba(94,234,212,0.4)" strokeWidth="1.5" filter="url(#hudSoft)" />
        {hov == null
          ? <><text x={C} y={C - 3} textAnchor="middle" fontSize="14" fontWeight="600" fill="#5eead4" style={{ fontFamily: F, letterSpacing: "2px", pointerEvents: "none" }}>PDCA</text><text x={C} y={C + 14} textAnchor="middle" fontSize="8.5" fill="#64748b" style={{ pointerEvents: "none" }}>hover a section</text></>
          : <><text x={C} y={C - 2} textAnchor="middle" fontSize="15" fontWeight="600" fill={wedges[hov].peelLite} style={{ fontFamily: F, pointerEvents: "none" }}>{wedges[hov].phase}</text><text x={C} y={C + 15} textAnchor="middle" fontSize="8.5" fill="#64748b" style={{ pointerEvents: "none" }}>{wedges[hov].stages.length} stage{wedges[hov].stages.length > 1 ? "s" : ""}</text></>}

        {/* process chips for the open section (others have faded) */}
        {hov != null && (() => { const c = centers[hov]; const [ux, uy] = _pol(0, 0, 1, c); const [px, py] = [-uy, ux]; const n = wedges[hov].stages.length; const r0 = (Rcore + rArc0) / 2 + 4;
          return wedges[hov].stages.map((s, k) => { const x = C + ux * r0 + px * (k - (n - 1) / 2) * 30; const y = C + uy * r0 + py * (k - (n - 1) / 2) * 30; const wdt = Math.max(60, s.short.length * 7 + 22);
            return (
              <g key={k} onClick={() => onPick(s.tab)} style={{ cursor: "pointer", animation: `o3pop .25s ease ${k * 0.05}s both` }}>
                <rect x={x - wdt / 2} y={y - 13} width={wdt} height={26} rx={13} fill="rgba(8,22,27,0.94)" stroke={wedges[hov].peel} strokeWidth="1.4" filter="url(#hudSoft)" />
                <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill={wedges[hov].peelLite} style={{ fontFamily: F }}>{s.short}</text>
              </g>
            );
          });
        })()}
        <style>{`@keyframes hudSpin{to{transform:rotate(360deg)}}@keyframes hudSpinRev{to{transform:rotate(-360deg)}}@keyframes o3pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}`}</style>
      </svg>
    </div>
  );
};
