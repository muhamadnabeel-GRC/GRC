import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { ArcGauge } from "@/components/ui/ArcGauge";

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

/**
 * Summary tile: a figure on an arc gauge (the same curve as the side menu) with its label beside it.
 * The arc fills to `pct`; the figure in the middle is whatever the tile counts.
 */
export const ScoreTile = ({ label, value, sub, tone = "#2e736c", pct = 100, icon: Icon, delay = 0, onClick, hint }: ScoreTileProps) => {
  const surface = { background: "linear-gradient(180deg, rgba(255,255,255,0.65), rgba(255,255,255,0.7))", border: "1px solid rgba(37,51,98,0.096)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.7)" };
  const inner = (
      <div className="flex items-center gap-3 relative">
        <ArcGauge pct={pct || 0} size={86} from={`color-mix(in oklab, ${tone} 50%, white)`} to={tone} value={value} delay={delay} label={`${label}: ${typeof value === "string" || typeof value === "number" ? value : ""}`} />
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
