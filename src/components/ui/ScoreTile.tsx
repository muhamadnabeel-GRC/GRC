import type { ReactNode } from "react";
import { ArrowRight, ChevronRight, type LucideIcon } from "lucide-react";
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
  /** The bigger tile used at the top of a module: a large gauge, the label in full and a visible "Open" link. */
  large?: boolean;
}

/**
 * Summary tile: a figure on an arc gauge (the same curve as the side menu) with its label beside it.
 * The arc fills to `pct`; the figure in the middle is whatever the tile counts.
 */
export const ScoreTile = ({ label, value, sub, tone = "#2e736c", pct = 100, icon: Icon, delay = 0, onClick, hint, large = false }: ScoreTileProps) => {
  const surface = { background: "linear-gradient(180deg, rgba(255,255,255,0.65), rgba(255,255,255,0.7))", border: "1px solid rgba(44, 46, 58,0.096)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.7)" };
  if (large) {
    const body = (
      <>
        <ArcGauge pct={pct || 0} size={132} from={`color-mix(in oklab, ${tone} 46%, white)`} to={tone} value={value} delay={delay} label={`${label}: ${typeof value === "string" || typeof value === "number" ? value : ""}`} />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-slate-50 leading-snug">{label}</div>
          {sub && <div className="text-xs text-slate-400 mt-1 leading-snug flex items-center gap-1">{Icon && <Icon size={11} />}{sub}</div>}
          {onClick && (
            <div className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: `color-mix(in oklab, ${tone} 82%, #1b2236)` }}>
              Open <ArrowRight size={13} className="tile-link-arrow" aria-hidden="true" />
            </div>
          )}
        </div>
      </>
    );
    const cls = "glass-card relative rounded-2xl px-4 py-4 overflow-hidden w-full flex flex-col items-center text-center gap-2 min-[480px]:flex-row min-[480px]:text-left min-[480px]:gap-3.5";
    const wash = { backgroundImage: `radial-gradient(160px 120px at 0% 0%, color-mix(in oklab, ${tone} 9%, transparent), transparent 70%)` };
    if (!onClick) return <div className={cls} style={wash} data-score-tile={label}>{body}</div>;
    return (
      <button type="button" onClick={onClick} title={hint} aria-label={hint ? `${label}. ${hint}` : undefined} data-tile-link={label} data-score-tile={label} className={`tile-link ${cls}`} style={wash}>
        {body}
      </button>
    );
  }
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
