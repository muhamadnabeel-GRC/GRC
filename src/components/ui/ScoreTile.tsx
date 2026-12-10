import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

interface ScoreTileProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  /** 0–100: how much of the ring to fill */
  pct?: number;
  icon?: LucideIcon;
  /** ms before the ring animates in (stagger a row of tiles) */
  delay?: number;
  /** Opens the page behind the figure. When set, the whole tile is a button. */
  onClick?: () => void;
  /** Says where the tile leads, e.g. "Open the risk register". Shown on hover and read by screen readers. */
  hint?: string;
}

/** HUD ring gauge KPI tile: tick scale, glowing arc, inner counter-arc; animates on mount. */

export const ScoreTile = ({ label, value, sub, tone = "#486f6a", pct = 100, icon: Icon, delay = 0, onClick, hint }: ScoreTileProps) => {
  const [draw, setDraw] = useState(0);
  useEffect(() => { const t = setTimeout(() => setDraw(1), 80 + delay); return () => clearTimeout(t); }, [delay]);
  const R = 27, circ = 2 * Math.PI * R, frac = Math.max(0.03, Math.min(1, (pct || 0) / 100));
  const arc = 2 * Math.PI * 21; // secondary inner arc
  const surface = { background: "linear-gradient(180deg, rgba(255,255,255,0.65), rgba(255,255,255,0.7))", border: "1px solid rgba(40,52,90,0.096)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.7)" };
  const inner = (
      <div className="flex items-center gap-3 relative">
        <svg width="76" height="76" viewBox="0 0 80 80" className="flex-shrink-0">
          {/* HUD tick scale */}
          {Array.from({ length: 40 }).map((_, k) => { const a = (k * 9) * Math.PI / 180; const big = k % 5 === 0; const r0 = 37, r1 = big ? 32.5 : 34.5; return <line key={k} x1={40 + r0 * Math.sin(a)} y1={40 - r0 * Math.cos(a)} x2={40 + r1 * Math.sin(a)} y2={40 - r1 * Math.cos(a)} stroke="rgba(40,52,90,0.14)" strokeWidth={big ? 1.1 : 0.6} />; })}
          {/* track + glowing progress */}
          <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(40,52,90,0.07)" strokeWidth="5" />
          <circle cx="40" cy="40" r={R} fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={`${draw * frac * circ} ${circ}`} transform="rotate(-90 40 40)"
            style={{ transition: "stroke-dasharray 1s cubic-bezier(.34,1,.4,1)", filter: `drop-shadow(0 0 4px ${tone})` }} />
          {/* faint counter inner arc for depth */}
          <circle cx="40" cy="40" r="21" fill="none" stroke="rgba(40,52,90,0.112)" strokeWidth="1"
            strokeDasharray={`${draw * frac * 0.55 * arc} ${arc}`} transform="rotate(90 40 40)" style={{ transition: "stroke-dasharray 1.1s ease" }} />
          <text x="40" y="46.5" textAnchor="middle" fontSize="19" fontWeight="700" fill="#1b2236" style={{ fontFamily: "'Google Sans', system-ui, sans-serif" }}>{value}</text>
        </svg>
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-300 leading-snug">{label}</div>
          {sub && <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">{Icon && <Icon size={11} />}{sub}</div>}
        </div>
      </div>
  );
  if (!onClick) return <div className="relative rounded-2xl p-4 overflow-hidden" style={surface}>{inner}</div>;
  return (
    <button type="button" onClick={onClick} title={hint} aria-label={hint ? `${label}. ${hint}` : undefined} data-tile-link={label}
      className="tile-link relative rounded-2xl p-4 pr-9 overflow-hidden text-left w-full" style={surface}>
      {inner}
      <ChevronRight size={16} className="tile-link-arrow absolute right-3 top-1/2 -mt-2 text-slate-500" aria-hidden="true" />
    </button>
  );
};
