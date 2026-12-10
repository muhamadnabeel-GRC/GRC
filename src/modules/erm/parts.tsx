"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, ClipboardList, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { InfoTip } from "@/components/ui/InfoTip";
import { Pill } from "@/components/ui/Pill";
import { StartHere } from "@/components/ui/Reveal";
import { DEPTS } from "@/data/org";
import { REGISTER_COLUMNS, type RegisterColumn, type RegisterRow } from "@/lib/riskRegister";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { ResidualClass, RiskLevel } from "@/types/domain";

export const inputCls = "mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400";
export const selectCls = "mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 focus:outline-none focus:border-teal-400";
export const primaryBtn = "btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed";
export const ghostBtn = "rounded-xl border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:border-teal-400 hover:text-teal-200 transition-colors inline-flex items-center gap-2";

export const LevelPill = ({ level }: { level: RiskLevel }) => <Pill map={RATE_COLORS} label={level} />;
export const AttentionPill = ({ level }: { level: ResidualClass }) => <Pill map={RES_COLORS} label={level} />;

/** Numbered header for a step of the risk cycle, with the register fields it captures. */
export const StepHeader = ({ n, title, children, captured }: { n?: number; title: string; children: ReactNode; captured?: RegisterColumn["captured"] }) => {
  const fields = captured ? REGISTER_COLUMNS.filter((c) => c.captured === captured) : [];
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-1">
        {n != null && <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">{n}</span>}
        <span className="font-semibold text-slate-100">{title}</span>
      </div>
      <p className="text-sm text-slate-400 max-w-4xl">{children}</p>
      {fields.length > 0 && (
        <details className="mt-3 group">
          <summary className="inline-flex items-center gap-1.5 rounded-full bg-inset hover:bg-inset-2 px-2.5 py-1 text-xs font-medium text-slate-400 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
            <ClipboardList size={12} /> {fields.length} register fields are filled in here
            <ChevronDown size={12} className="transition-transform group-open:rotate-180" />
          </summary>
          <p className="text-xs text-slate-500 mt-2">These are the columns of your risk register that this step fills in. Fields marked “auto” are calculated for you.</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {fields.map((f) => (
              <span key={f.key} className={`text-[11px] rounded-full px-2 py-0.5 ${f.auto ? "bg-inset text-slate-400 border border-dashed border-slate-600" : "bg-teal-900 text-teal-200"}`}>
                {f.label}
                {f.auto && <span className="text-slate-500"> · auto</span>}
              </span>
            ))}
          </div>
        </details>
      )}
    </Card>
  );
};

/** A titled, bordered group of related fields. */
export const Box = ({ title, hint, color = "#486f6a", right, children, className = "" }: { title: string; hint?: ReactNode; color?: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`rounded-2xl glass-card overflow-hidden ${className}`}>
    <header className="flex items-start justify-between gap-3 px-4 py-2.5 border-b border-line" style={{ background: `${color}12` }}>
      <div className="min-w-0">
        <h4 className="text-sm font-semibold" style={{ color }}>{title}</h4>
        {hint && <p className="text-xs text-slate-400 mt-0.5">{hint}</p>}
      </div>
      {right}
    </header>
    <div className="p-4">{children}</div>
  </section>
);

export const Field = ({ label, tip, children, className = "" }: { label: string; tip?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={className}>
    <label className="text-xs font-medium text-slate-400 flex items-center gap-1">
      {label}
      {tip && <InfoTip term={label} text={tip} size={11} />}
    </label>
    {children}
  </div>
);

/** Read-only label / value pair for record views. */
export const Fact = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={`rounded-lg bg-inset px-3 py-2 ${wide ? "sm:col-span-2 lg:col-span-3" : ""}`}>
    <div className="text-[11px] text-slate-500">{label}</div>
    <div className="text-sm text-slate-100 mt-0.5 break-words">{children}</div>
  </div>
);

/** inherent → residual → final, as a row of tiles joined by arrows. */
export const StageFlow = ({ steps }: { steps: { label: string; value: ReactNode; sub?: ReactNode; bg?: string; fg?: string }[] }) => (
  <div className="flex flex-wrap items-stretch gap-2">
    {steps.map((s, i) => (
      <div key={s.label} className="flex items-stretch gap-2 flex-1 min-w-[9.5rem]">
        <div className="flex-1 rounded-xl border border-line px-3 py-2.5 text-center" style={{ background: s.bg ?? "rgba(59,66,92,0.1)" }}>
          <div className="text-[11px] text-slate-400">{s.label}</div>
          <div className="text-sm font-semibold mt-1" style={{ color: s.fg ?? "#1b2236" }}>{s.value}</div>
          {s.sub && <div className="text-[10px] text-slate-500 mt-0.5">{s.sub}</div>}
        </div>
        {i < steps.length - 1 && <ArrowRight size={14} className="text-slate-500 self-center flex-shrink-0 hidden md:block" />}
      </div>
    ))}
  </div>
);

interface RiskListProps {
  rows: RegisterRow[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Locks the department filter for department users. */
  deptScope: string | null;
  /** Named quick filters, e.g. "Needs controls". The first is the default. */
  views: { label: string; test: (r: RegisterRow) => boolean }[];
  /** Small status shown on the right of each risk. */
  badge: (r: RegisterRow) => ReactNode;
  /** Shown above the list until a risk is chosen, e.g. "Choose a risk to assess". */
  prompt?: string;
}

/** Left-hand list used by the Assess, Controls and Treatment steps: pick a risk, work on it on the right. */
export const RiskList = ({ rows, selected, onSelect, deptScope, views, badge, prompt }: RiskListProps) => {
  const [view, setView] = useState(0);
  const [dept, setDept] = useState(deptScope || "All");
  const [q, setQ] = useState("");
  const depts = useMemo(() => DEPTS.filter((d) => rows.some((r) => r.dept === d)), [rows]);
  const shown = rows.filter(
    (r) => views[view].test(r) && (dept === "All" || r.dept === dept) && (!q || `${r.id} ${r.ref} ${r.title}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <Card className={`lg:sticky lg:top-2 self-start ${selected ? "p-3" : "p-4"}`}>
      {!selected && prompt && <StartHere>{prompt}</StartHere>}
      <div className="flex flex-wrap gap-1 mb-2">
        {views.map((v, i) => (
          <button key={v.label} onClick={() => setView(i)} className={`text-xs rounded-lg px-2.5 py-1.5 font-medium transition-colors ${view === i ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
            {v.label} <span className="text-slate-500">{rows.filter(v.test).length}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 mb-2">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search risks" aria-label="Search risks" className="w-full rounded-lg border border-slate-700 pl-8 pr-2 py-1.5 text-xs focus:outline-none focus:border-teal-400" />
        </div>
        {!deptScope && (
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department" className="rounded-lg border border-slate-700 px-2 py-1.5 text-xs bg-slate-800 max-w-[9rem]">
            <option value="All">All departments</option>
            {depts.map((d) => <option key={d}>{d}</option>)}
          </select>
        )}
      </div>
      <div className="max-h-[32rem] overflow-y-auto space-y-1 pr-0.5">
        {shown.length === 0 && <div className="text-xs text-slate-500 px-2 py-6 text-center">Nothing here. Try another filter.</div>}
        {shown.map((r) => (
          <button key={r.id} data-risk={r.id} onClick={() => onSelect(r.id)} className={`w-full text-left rounded-xl border px-3 py-2 transition-colors ${selected === r.id ? "border-teal-400/60 bg-teal-500/10" : "border-transparent hover:bg-inset"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-500">{r.id} · {r.ref}</span>
              {badge(r)}
            </div>
            <div className="text-sm text-slate-100 leading-snug mt-0.5">{r.title}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{r.dept} · {r.section}</div>
          </button>
        ))}
      </div>
    </Card>
  );
};

/**
 * The risk being worked on. Nothing is chosen until the user picks one, unless
 * they arrive from another step with a risk already in hand (`preferred`).
 */
export const useSelectedRisk = (rows: RegisterRow[], preferred: string | null): [RegisterRow | null, (id: string) => void] => {
  const [id, setId] = useState<string | null>(preferred);
  const row = rows.find((r) => r.id === id) ?? null;
  return [row, setId];
};

/**
 * Pick-then-work layout: the list stands alone until a risk is chosen, then
 * moves to the side and the working area opens beside it.
 */
export const PickLayout = ({ picked, children }: { picked: boolean; children: ReactNode }) => (
  <div className={picked ? "grid lg:grid-cols-[20rem_1fr] gap-4" : "grid gap-4 max-w-2xl"}>{children}</div>
);
