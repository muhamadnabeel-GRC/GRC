import { useId } from "react";
import { MARK, MarkGradients, arcPath, keystonePath } from "@/components/brand/KeystoneMark";

const W = 320;
const H = 250;
const CX = 160;
const CY = 132;

/**
 * The animated emblem on the landing page.
 *
 * On load the three arcs of the cycle draw themselves in turn, then the
 * keystone drops in and locks the ring with a ripple. After that it idles:
 * a band of light runs round the cycle, the keystone glows softly and the
 * whole mark floats.
 */
export const GrcEmblem = () => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const mask = `ksMask${id}`;
  const halo = `ksHalo${id}`;
  const disc = `ksDisc${id}`;
  const ring = `ksRing${id}`;
  const stone = `ksKey${id}`;
  const key = keystonePath(CX, CY);

  return (
    <div className="ks-emblem relative mx-auto pointer-events-none" style={{ width: W, height: H }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="ResilAIence" style={{ overflow: "visible" }}>
        <defs>
          <radialGradient id={halo} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8fcfc3" stopOpacity="0.30" />
            <stop offset="55%" stopColor="#e9dcc2" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#e9dcc2" stopOpacity="0" />
          </radialGradient>
          <MarkGradients ringId={ring} keyId={stone} cx={CX} cy={CY} />
          <radialGradient id={disc} cx="40%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.28" />
          </radialGradient>
          {/* The shape of the mark, so the travelling light only shows on the ring itself. */}
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
            {MARK.arcs.map((a) => (
              <path key={a.from} d={arcPath(CX, CY, MARK.ringR, a.from, a.to)} fill="none" stroke="#fff" strokeWidth={MARK.ringW} />
            ))}
            <path d={key} fill="#fff" />
          </mask>
        </defs>

        <g className="ks-float">
          <circle className="ks-halo" cx={CX} cy={CY} r="124" fill={`url(#${halo})`} />

          <circle className="ks-dash" cx={CX} cy={CY} r="108" fill="none" stroke="rgba(31,42,82,0.20)" strokeWidth="1.2" strokeDasharray="2 11" strokeLinecap="round" />

          {/* The ripple when the keystone locks, repeated quietly afterwards. */}
          <circle className="ks-ripple" cx={CX} cy={CY} r={MARK.ringR} fill="none" stroke={MARK.teal} strokeWidth="2" />

          <g style={{ filter: "drop-shadow(0 12px 16px rgba(31,42,82,0.24))" }}>
            <circle cx={CX} cy={CY} r={MARK.ringR - MARK.ringW / 2 - 3} fill={`url(#${disc})`} />
            {MARK.arcs.map((a, i) => (
              <path key={a.from} className="ks-arc" pathLength={1} d={arcPath(CX, CY, MARK.ringR, a.from, a.to)} fill="none" stroke={`url(#${ring})`} strokeWidth={MARK.ringW} style={{ animationDelay: `${0.15 + i * 0.28}s` }} />
            ))}
            <path className="ks-key" d={key} fill={`url(#${stone})`} stroke={`url(#${stone})`} strokeWidth="3" strokeLinejoin="round" />
          </g>

          {/* A band of light running round the cycle. */}
          <g mask={`url(#${mask})`}>
            <g className="ks-light">
              <circle cx={CX} cy={CY} r={MARK.ringR} fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth={MARK.ringW + 30} pathLength={1} strokeDasharray="0.06 0.94" style={{ filter: "blur(7px)" }} />
            </g>
          </g>
        </g>
      </svg>
      <style>{`
        .ks-emblem .ks-float { animation: ksFloat 6s ease-in-out infinite; }
        .ks-emblem .ks-halo { transform-origin: ${CX}px ${CY}px; animation: ksBreathe 5s ease-in-out infinite; }
        .ks-emblem .ks-dash { transform-origin: ${CX}px ${CY}px; animation: ksSpin 48s linear infinite; }
        .ks-emblem .ks-arc { stroke-dasharray: 1; stroke-dashoffset: 1; animation: ksDraw .75s cubic-bezier(.4,0,.2,1) forwards; }
        .ks-emblem .ks-key { transform-box: fill-box; transform-origin: 50% 100%; animation: ksDrop .65s cubic-bezier(.34,1.56,.64,1) 1.15s both, ksGlow 3.6s ease-in-out 2.2s infinite; }
        .ks-emblem .ks-ripple { transform-origin: ${CX}px ${CY}px; opacity: 0; animation: ksRipple 3.6s ease-out 1.6s infinite; }
        .ks-emblem .ks-light { transform-origin: ${CX}px ${CY}px; opacity: 0; animation: ksFade .8s ease-out 2s forwards, ksSpin 4.8s linear 2s infinite; }
        @keyframes ksFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-9px); } }
        @keyframes ksBreathe { 0%, 100% { transform: scale(1); opacity: .85; } 50% { transform: scale(1.08); opacity: 1; } }
        @keyframes ksSpin { to { transform: rotate(360deg); } }
        @keyframes ksDraw { to { stroke-dashoffset: 0; } }
        @keyframes ksDrop { 0% { opacity: 0; transform: translateY(-38px) scale(.86); } 55% { opacity: 1; } 100% { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes ksGlow { 0%, 100% { filter: drop-shadow(0 0 0 rgba(54,131,124,0)); } 50% { filter: drop-shadow(0 0 9px rgba(54,131,124,.6)); } }
        @keyframes ksRipple { 0% { transform: scale(.95); opacity: .55; } 45%, 100% { transform: scale(1.75); opacity: 0; } }
        @keyframes ksFade { to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .ks-emblem * { animation: none !important; }
          .ks-emblem .ks-arc { stroke-dashoffset: 0; }
          .ks-emblem .ks-ripple, .ks-emblem .ks-light { display: none; }
        }
      `}</style>
    </div>
  );
};
