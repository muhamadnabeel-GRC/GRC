"use client";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PdcaFocus } from "@/components/pdca/PdcaFocus";
import type { PdcaPhase, PdcaStage } from "@/components/pdca/wedges";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { SYSTEM_COLORS } from "@/styles/theme";

interface LandingStat {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  /** 0 to 100: how far the gauge is filled. Give it when the figure is a share of something ("4 of 40"). Left out, the gauge is simply full when there is something to count. */
  pct?: number;
  /** Opens the page behind the figure. */
  onClick?: () => void;
  /** Where the tile leads, e.g. "Open the risk register". */
  hint?: string;
}

interface OrangeLandingProps {
  title: string;
  sub: string;
  icon?: LucideIcon;
  /** Which management system this is: sets the accent colour of the title. */
  system?: "erm" | "bcms" | "isms";
  /** The standard the module follows, shown above the title, e.g. "ISO 31000". */
  standard?: string;
  wedges: PdcaPhase[];
  /** Open a tab in this module. */
  onPick: (tab: string) => void;
  /** Jump to another module (used by stages that live elsewhere, e.g. Corrective Actions). */
  navigate?: (to: { module: string; tab?: string }) => void;
  stats?: LandingStat[];
  /** Kept for callers; there is a single cycle design now. */
  viz?: string;
}

/** Module landing page: a centred title, headline numbers, then the module's journey as a PDCA cycle. */
export const OrangeLanding = ({ title, sub, icon: Icon, system = "erm", standard, wedges, onPick, navigate, stats }: OrangeLandingProps) => {
  const pick = (s: PdcaStage) => {
    if (s.module && navigate) navigate({ module: s.module, tab: s.tab });
    else if (s.tab) onPick(s.tab);
  };
  const c = SYSTEM_COLORS[system];


  return (
    <div className="rounded-3xl p-6 md:p-8" style={{ background: "linear-gradient(160deg,#fbfaf8 0%,#f5f4f0 62%,#fbfaf8 100%)", border: "1px solid rgba(44, 46, 58,0.07)", boxShadow: "0 20px 60px rgba(27,34,54,0.3)" }}>
      {/* ── Title ── */}
      <header data-module-hero className="relative flex flex-col items-center text-center pt-1 pb-2">
        <div aria-hidden className="absolute left-1/2 -translate-x-1/2 -top-10 w-[34rem] max-w-full h-48 pointer-events-none" style={{ background: `radial-gradient(closest-side, ${c.tint}, transparent)` }} />
        <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})`, boxShadow: `0 14px 26px -12px ${c.to}` }}>
          {Icon && <Icon size={26} strokeWidth={1.8} />}
          <span aria-hidden className="absolute -inset-1.5 rounded-[22px]" style={{ border: `1px solid ${c.from}66` }} />
        </div>
        {standard && (
          <div className="relative mt-4 flex items-center gap-3 text-[11px] font-semibold tracking-[0.22em] uppercase" style={{ color: c.ink }}>
            <span aria-hidden className="h-px w-10" style={{ background: `linear-gradient(90deg, transparent, ${c.to})` }} />
            {standard}
            <span aria-hidden className="h-px w-10" style={{ background: `linear-gradient(90deg, ${c.to}, transparent)` }} />
          </div>
        )}
        <h2 className="relative mt-2 text-3xl md:text-[2.6rem] font-semibold leading-[1.1] tracking-tight" style={{ backgroundImage: `linear-gradient(90deg, #1f2a52 0%, #1f2a52 38%, ${c.to} 100%)`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
          {title}
        </h2>
        <p className="relative mt-2 text-[15px] text-slate-400 max-w-2xl leading-relaxed">{sub}</p>
        {/* A shallow arc under the title: the same curve as the side menu. */}
        <svg aria-hidden viewBox="0 0 400 18" className="relative mt-2 w-72 h-[18px]" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`heroArc-${system}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={c.from} stopOpacity="0" />
              <stop offset="0.5" stopColor={c.to} />
              <stop offset="1" stopColor={c.from} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 4 3 Q 200 26 396 3" fill="none" stroke={`url(#heroArc-${system})`} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </header>

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-5 mb-6">
          {stats.map((s, i) => (
            <ScoreTile key={s.label} large label={s.label} value={s.value} sub={s.sub} tone={s.tone || "#2e736c"} pct={s.pct ?? (Number.parseFloat(String(s.value)) > 0 ? 100 : 0)} delay={i * 90} onClick={s.onClick} hint={s.hint} />
          ))}
        </div>
      )}

      <div className="rounded-2xl md:p-2" style={{ background: "radial-gradient(520px 420px at 50% 50%, rgba(65,155,144,0.08), transparent 70%)" }}>
        <PdcaFocus phases={wedges} onPick={pick} />
      </div>
    </div>
  );
};
