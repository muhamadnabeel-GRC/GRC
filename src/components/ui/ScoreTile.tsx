import { useEffect, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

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
}

/** HUD ring gauge KPI tile: tick scale, glowing arc, inner counter-arc; animates on mount. */

export const ScoreTile = ({ label, value, sub, tone = "#2dd4bf", pct = 100, icon: Icon, delay = 0 }: ScoreTileProps) => {
  const [draw, setDraw] = useState(0);
  useEffect(() => { const t = setTimeout(() => setDraw(1), 80 + delay); return () => clearTimeout(t); }, [delay]);
  const R = 27, circ = 2 * Math.PI * R, frac = Math.max(0.03, Math.min(1, (pct || 0) / 100));
  const arc = 2 * Math.PI * 21; // secondary inner arc
  return (
    <div className="relative rounded-2xl p-4 overflow-hidden" style={{ background: "linear-gradient(180deg, rgba(24,52,58,0.5), rgba(13,32,38,0.55))", border: "1px solid rgba(125,211,212,0.12)", boxShadow: "inset 0 1px 0 rgba(180,235,235,0.08)" }}>
      <div className="absolute -right-8 -top-8 w-24 h-24 rounded-full" style={{ background: tone, opacity: 0.16, filter: "blur(6px)" }} />
      <div className="flex items-center gap-3 relative">
        <svg width="76" height="76" viewBox="0 0 80 80" className="flex-shrink-0">
          {/* HUD tick scale */}
          {Array.from({ length: 40 }).map((_, k) => { const a = (k * 9) * Math.PI / 180; const big = k % 5 === 0; const r0 = 37, r1 = big ? 32.5 : 34.5; return <line key={k} x1={40 + r0 * Math.sin(a)} y1={40 - r0 * Math.cos(a)} x2={40 + r1 * Math.sin(a)} y2={40 - r1 * Math.cos(a)} stroke="rgba(125,211,212,0.28)" strokeWidth={big ? 1.1 : 0.6} />; })}
          {/* track + glowing progress */}
          <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="5" />
          <circle cx="40" cy="40" r={R} fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={`${draw * frac * circ} ${circ}`} transform="rotate(-90 40 40)"
            style={{ transition: "stroke-dasharray 1s cubic-bezier(.34,1,.4,1)", filter: `drop-shadow(0 0 4px ${tone})` }} />
          {/* faint counter inner arc for depth */}
          <circle cx="40" cy="40" r="21" fill="none" stroke="rgba(125,211,212,0.14)" strokeWidth="1"
            strokeDasharray={`${draw * frac * 0.55 * arc} ${arc}`} transform="rotate(90 40 40)" style={{ transition: "stroke-dasharray 1.1s ease" }} />
          <text x="40" y="46.5" textAnchor="middle" fontSize="19" fontWeight="700" fill="#f1f5f9" style={{ fontFamily: "Poppins, Nunito, system-ui, sans-serif" }}>{value}</text>
        </svg>
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-300 leading-snug">{label}</div>
          {sub && <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">{Icon && <Icon size={11} />}{sub}</div>}
        </div>
      </div>
    </div>
  );
};
