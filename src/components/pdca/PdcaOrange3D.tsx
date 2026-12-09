// @ts-nocheck
import { useState } from "react";
import { _pol } from "@/components/pdca/geometry";

/* ════════════════════ PDCA ORANGE 3D — 4 labelled sections, each slice opens on hover ════════════════════ */
export const PdcaOrange3D = ({ wedges, onPick }) => {
  const [hov, setHov] = useState(null);
  const C = 230, R = 178, Rcore = 50, gap = 2.6;
  const segAngles = [[0, 90], [90, 180], [180, 270], [270, 360]];
  return (
    <div className="flex justify-center py-2" style={{ perspective: 1100 }}>
      <svg viewBox="0 0 460 470" className="w-full max-w-lg mx-auto select-none" style={{ overflow: "visible" }} onMouseLeave={() => setHov(null)}>
        <defs>
          {wedges.map((w, i) => (
            <radialGradient key={i} id={`peel${i}`} cx="42%" cy="34%" r="75%">
              <stop offset="0%" stopColor={w.peelLite} /><stop offset="62%" stopColor={w.peel} /><stop offset="100%" stopColor={w.peelDark} />
            </radialGradient>
          ))}
          <radialGradient id="o3sheen" cx="38%" cy="30%" r="60%"><stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" /><stop offset="55%" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
          <radialGradient id="o3core2" cx="50%" cy="42%" r="62%"><stop offset="0%" stopColor="#143038" /><stop offset="100%" stopColor="#0a1f24" /></radialGradient>
          <filter id="o3lift" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#1e293b" floodOpacity="0.28" /></filter>
        </defs>

        {/* ground shadow */}
        <ellipse cx={C} cy={C + R + 14} rx={R * 0.82} ry="15" fill="#cbd5e1" opacity="0.13" />

        {wedges.map((w, i) => {
          const [a0r, a1r] = segAngles[i]; const a0 = a0r + gap, a1 = a1r - gap; const mid = (a0 + a1) / 2;
          const isH = hov === i;
          const [ux, uy] = _pol(0, 0, 1, mid);
          const slide = isH ? 30 : 0;                          // the slice slides open outward
          const wedgePath = `M ${C} ${C} L ${_pol(C, C, R, a0).join(" ")} A ${R} ${R} 0 0 1 ${_pol(C, C, R, a1).join(" ")} Z`;
          const segs = [0.22, 0.4, 0.58, 0.76].map(t => { const a = a0 + (a1 - a0) * t; return `M ${_pol(C, C, Rcore + 2, a).join(" ")} L ${_pol(C, C, R - 6, a).join(" ")}`; });
          const [plx, ply] = _pol(C, C, (Rcore + R) / 2 + 4, mid);
          return (
            <g key={i} onMouseEnter={() => setHov(i)}
              onClick={() => w.stages.length === 1 && onPick(w.stages[0].tab)} style={{ cursor: "pointer" }}>
              {/* stable hit area (does not move) so hover never flickers as the peel slides */}
              <path d={wedgePath} fill="transparent" stroke="transparent" strokeWidth="14" />
              {/* PULP (interior) — sits underneath, revealed when the peel slides off */}
              <g style={{ opacity: isH ? 1 : 0, transition: "opacity .25s .1s" }}>
                <path d={wedgePath} fill={w.pulp} stroke="#fff" strokeWidth="3" />
                {segs.map((d, k) => <path key={k} d={d} stroke="#ffffff" strokeWidth="1.6" opacity="0.85" />)}
                {[0.42, 0.6, 0.78].map((rr, k) => { const [vx, vy] = _pol(C, C, R * rr, mid); return <circle key={k} cx={vx} cy={vy} r="2.3" fill="#fff" opacity="0.55" />; })}
              </g>
              {/* PEEL (skin lid) — slides outward along the bisector on hover */}
              <g style={{ transform: `translate(${ux * slide}px, ${uy * slide}px)`, opacity: isH ? 0.78 : 1, transition: "transform .4s cubic-bezier(.34,1.3,.5,1), opacity .3s", filter: isH ? "url(#o3lift)" : "none" }}>
                <path d={wedgePath} fill={`url(#peel${i})`} stroke="#fff" strokeWidth="3" />
                <path d={wedgePath} fill="url(#o3sheen)" style={{ pointerEvents: "none" }} />
                {!isH && <text x={plx} y={ply + 5} textAnchor="middle" fontSize="18" fontWeight="500" fill="#fff" style={{ fontFamily: "Poppins, Nunito, system-ui, sans-serif", letterSpacing: "2px", pointerEvents: "none", textShadow: "0 1px 2px rgba(120,40,10,.45)" }}>{w.phase.toUpperCase()}</text>}
              </g>
            </g>
          );
        })}

        {/* process pills for the hovered slice — drawn on top so they are always visible */}
        {hov != null && (() => {
          const [a0r, a1r] = segAngles[hov]; const a0 = a0r + gap, a1 = a1r - gap; const mid = (a0 + a1) / 2;
          const [plx, ply] = _pol(C, C, (Rcore + R) / 2 + 8, mid);
          const w = wedges[hov];
          return w.stages.map((s, k) => {
            const yy = ply + (k - (w.stages.length - 1) / 2) * 28;
            const tw = Math.max(60, s.short.length * 7.2 + 22);
            return (
              <g key={k} onClick={() => onPick(s.tab)} style={{ cursor: "pointer", animation: `o3pop .24s ease ${k * 0.05}s both` }}>
                <rect x={plx - tw / 2} y={yy - 12} width={tw} height={24} rx={12} fill="#ffffff" stroke={w.peel} strokeWidth="1.5" filter="url(#o3lift)" />
                <text x={plx} y={yy + 4} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#cbd5e1" style={{ fontFamily: "Poppins, Nunito, system-ui, sans-serif" }}>{s.short}</text>
              </g>
            );
          });
        })()}

        {/* core / pith */}
        <circle cx={C} cy={C} r={Rcore} fill="url(#o3core2)" stroke="rgba(255,255,255,.18)" strokeWidth="2" />
        {hov == null
          ? <><text x={C} y={C - 3} textAnchor="middle" fontSize="14" fontWeight="500" fill="#b45309" style={{ fontFamily: "Poppins, Nunito, system-ui, sans-serif", letterSpacing: "1.5px", pointerEvents: "none" }}>PDCA</text><text x={C} y={C + 13} textAnchor="middle" fontSize="8.5" fill="#c4926a" style={{ pointerEvents: "none" }}>hover a section</text></>
          : <><text x={C} y={C - 2} textAnchor="middle" fontSize="14" fontWeight="500" fill="#b45309" style={{ fontFamily: "Poppins, Nunito, system-ui, sans-serif", pointerEvents: "none" }}>{wedges[hov].phase}</text><text x={C} y={C + 14} textAnchor="middle" fontSize="8.5" fill="#c4926a" style={{ pointerEvents: "none" }}>{wedges[hov].stages.length} stage{wedges[hov].stages.length > 1 ? "s" : ""}</text></>}

      </svg>
    </div>
  );
};
