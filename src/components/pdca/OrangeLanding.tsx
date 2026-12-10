"use client";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PdcaCycle } from "@/components/pdca/PdcaCycle";
import type { PdcaPhase, PdcaStage } from "@/components/pdca/wedges";
import { ScoreTile } from "@/components/ui/ScoreTile";

interface LandingStat {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  /** Opens the page behind the figure. */
  onClick?: () => void;
  /** Where the tile leads, e.g. "Open the risk register". */
  hint?: string;
}

interface OrangeLandingProps {
  title: string;
  sub: string;
  icon?: LucideIcon;
  wedges: PdcaPhase[];
  /** Open a tab in this module. */
  onPick: (tab: string) => void;
  /** Jump to another module (used by stages that live elsewhere, e.g. Corrective Actions). */
  navigate?: (to: { module: string; tab?: string }) => void;
  stats?: LandingStat[];
  /** Kept for callers; there is a single cycle design now. */
  viz?: string;
}

/** Module landing page: headline numbers, then the module's journey as a PDCA cycle. */
export const OrangeLanding = ({ title, sub, icon: Icon, wedges, onPick, navigate, stats }: OrangeLandingProps) => {
  const pick = (s: PdcaStage) => {
    if (s.module && navigate) navigate({ module: s.module, tab: s.tab });
    else if (s.tab) onPick(s.tab);
  };
  const mx = stats ? Math.max(...stats.map((s) => Number(s.value) || 0), 1) : 1;
  return (
    <div className="rounded-3xl p-6 md:p-8" style={{ background: "linear-gradient(160deg,#f4f6fb 0%,#efeef2 62%,#f4f6fb 100%)", border: "1px solid rgba(40,52,90,0.07)", boxShadow: "0 20px 60px rgba(27,34,54,0.3)" }}>
      <div className="flex items-center gap-3 mb-1">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(101,148,141,0.14)", boxShadow: "0 0 18px rgba(101,148,141,0.25)" }}>
          {Icon && <Icon size={19} className="text-teal-300" />}
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-50 leading-tight">{title}</h2>
          <p className="text-sm text-slate-400 max-w-2xl">{sub}</p>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-5">
          {stats.map((s, i) => (
            <ScoreTile key={s.label} label={s.label} value={s.value} sub={s.sub} tone={s.tone || "#486f6a"} pct={((Number(s.value) || 0) / mx) * 100} delay={i * 90} onClick={s.onClick} hint={s.hint} />
          ))}
        </div>
      )}
      <div className="rounded-2xl md:p-2" style={{ background: "radial-gradient(520px 420px at 50% 50%, rgba(101,148,141,0.08), transparent 70%)" }}>
        <PdcaCycle phases={wedges} onPick={pick} />
      </div>
    </div>
  );
};
