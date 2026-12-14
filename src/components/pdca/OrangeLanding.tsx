"use client";
import { useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PdcaCycle } from "@/components/pdca/PdcaCycle";
import { PdcaCompass, PdcaFocus, PdcaTrack } from "@/components/pdca/PdcaSamples";
import type { PdcaPhase, PdcaStage } from "@/components/pdca/wedges";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { SYSTEM_COLORS } from "@/styles/theme";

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

/* Temporary: the PDCA layouts on offer while one is being chosen. */
const SAMPLES = [
  { id: "current", name: "Current", note: "The wheel with step links around it" },
  { id: "A", name: "Sample A", note: "Wheel with a panel for each phase" },
  { id: "B", name: "Sample B", note: "Left-to-right step track" },
  { id: "C", name: "Sample C", note: "Pick a phase, see its steps" },
] as const;
type SampleId = (typeof SAMPLES)[number]["id"];
const SAMPLE_KEY = "keystone.pdcaSample";
/* The choice is kept in the browser so it holds across the three modules. */
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const readSample = (): SampleId => {
  const saved = window.localStorage.getItem(SAMPLE_KEY);
  return SAMPLES.find((s) => s.id === saved)?.id ?? "current";
};
const choose = (id: SampleId) => {
  window.localStorage.setItem(SAMPLE_KEY, id);
  listeners.forEach((fn) => fn());
};

/** Module landing page: a centred title, headline numbers, then the module's journey as a PDCA cycle. */
export const OrangeLanding = ({ title, sub, icon: Icon, system = "erm", standard, wedges, onPick, navigate, stats }: OrangeLandingProps) => {
  const pick = (s: PdcaStage) => {
    if (s.module && navigate) navigate({ module: s.module, tab: s.tab });
    else if (s.tab) onPick(s.tab);
  };
  const mx = stats ? Math.max(...stats.map((s) => Number(s.value) || 0), 1) : 1;
  const c = SYSTEM_COLORS[system];

  const sample = useSyncExternalStore(subscribe, readSample, () => "current" as SampleId);

  return (
    <div className="rounded-3xl p-6 md:p-8" style={{ background: "linear-gradient(160deg,#f4f6fb 0%,#eef1f8 62%,#f4f6fb 100%)", border: "1px solid rgba(37,51,98,0.07)", boxShadow: "0 20px 60px rgba(27,34,54,0.3)" }}>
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-5">
          {stats.map((s, i) => (
            <ScoreTile key={s.label} label={s.label} value={s.value} sub={s.sub} tone={s.tone || "#2e736c"} pct={((Number(s.value) || 0) / mx) * 100} delay={i * 90} onClick={s.onClick} hint={s.hint} />
          ))}
        </div>
      )}

      {/* ── Temporary: choose between the PDCA layouts ── */}
      <div data-pdca-chooser className="mb-4 rounded-2xl border border-dashed px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2" style={{ borderColor: "rgba(90,100,184,0.45)", background: "rgba(96,104,188,0.05)" }}>
        <div className="mr-auto">
          <div className="text-sm font-semibold text-slate-100">Design samples for this cycle</div>
          <div className="text-xs text-slate-400">Temporary. Try each one, then tell me which to keep and I will remove the others.</div>
        </div>
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-inset p-1" role="group" aria-label="Design sample">
          {SAMPLES.map((s) => (
            <button key={s.id} type="button" data-pdca-choice={s.id} aria-pressed={sample === s.id} title={s.note} onClick={() => choose(s.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${sample === s.id ? "bg-white text-slate-50 shadow-sm" : "text-slate-400 hover:text-slate-200"}`}>
              {s.name}
            </button>
          ))}
        </div>
        <div className="basis-full text-xs text-slate-300">{SAMPLES.find((s) => s.id === sample)?.note}</div>
      </div>

      <div className="rounded-2xl md:p-2" style={{ background: "radial-gradient(520px 420px at 50% 50%, rgba(65,155,144,0.08), transparent 70%)" }}>
        {sample === "current" && <PdcaCycle phases={wedges} onPick={pick} />}
        {sample === "A" && <PdcaCompass phases={wedges} onPick={pick} />}
        {sample === "B" && <PdcaTrack phases={wedges} onPick={pick} />}
        {sample === "C" && <PdcaFocus phases={wedges} onPick={pick} />}
      </div>
    </div>
  );
};
