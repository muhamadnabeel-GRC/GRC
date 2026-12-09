"use client";
import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Download, GitMerge, Search, X } from "lucide-react";
import { DomainChips } from "@/components/linkage/DomainChips";
import { Card } from "@/components/ui/Card";
import { InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import { DEPTS, SECTIONS } from "@/data/org";
import { riskLinkage, type LinkageContext } from "@/lib/linkage";
import { controlAdequacyLabel, impactLabel, isSharedView, likelihoodLabel } from "@/lib/methodology";
import { LEVELS, REGISTER_COLUMNS, filterRows, registerCsv, registerLines, sortRows, type ColumnGroup, type RegisterFilter, type RegisterRow, type SortKey } from "@/lib/riskRegister";
import { CATEGORY_GROUPS, RISK_CATEGORIES, categoryGroup, categoryShort, CATEGORY_GROUP_COLOR } from "@/lib/riskTaxonomy";
import { RES_COLORS } from "@/styles/theme";
import type { ResidualClass, Risk, RiskLevel } from "@/types/domain";
import { ratingTone } from "./ControlsPanel";
import { AttentionPill, Box, Fact, LevelPill, ghostBtn } from "./parts";
import { Progress, STATUS_TONE } from "./TreatmentPanel";

const GROUP_COLOR: Record<ColumnGroup, string> = { "Risk register": "#2dd4bf", "Current controls": "#38bdf8", "Risk treatment": "#fb923c" };
const LEVEL_ATTENTION: Record<RiskLevel, ResidualClass> = { Extreme: "Active Management", Significant: "Continuous Review", Moderate: "Periodic Monitoring", Low: "No Major Concern" };

export const CategoryTag = ({ category }: { category: string }) => {
  const g = categoryGroup(category);
  const c = CATEGORY_GROUP_COLOR[g] ?? "#94a3b8";
  return (
    <span className="inline-flex items-start gap-1.5 text-xs text-slate-200 max-w-[11rem]">
      <span className="w-2 h-2 rounded-full flex-shrink-0 mt-1" style={{ background: c }} />
      <span className="leading-tight">{g === category ? category : <>{categoryShort(category)}<span className="block text-[11px] text-slate-500">{g}</span></>}</span>
    </span>
  );
};

const COLS: { key: SortKey; label: string; tip?: string }[] = [
  { key: "ref", label: "Ref" },
  { key: "title", label: "Risk title" },
  { key: "category", label: "Category" },
  { key: "dept", label: "Department" },
  { key: "score", label: "Score", tip: "Inherent risk score = impact + likelihood (2 to 10). Shown for reference; the rating comes from the matrix." },
  { key: "inherent", label: "Inherent", tip: "The rating before any controls, read from the impact and likelihood matrix." },
  { key: "residual", label: "Residual", tip: "Management attention level after the current controls." },
  { key: "final", label: "Final / target", tip: "Where the risk is expected to be once the additional controls are in place." },
  { key: "status", label: "Status", tip: "Inactive means No Major Concern: routine monitoring only. Everything else is Active." },
];

interface Props {
  rows: RegisterRow[];
  deptScope: string | null;
  filter: RegisterFilter;
  setFilter: (f: RegisterFilter) => void;
  linkCtx: LinkageContext;
  ismsCount: (id: string) => number;
  openRisk: (r: Risk) => void;
  /** Open one of the working steps with this risk selected. */
  goStep: (tab: string, id: string) => void;
}

const Record = ({ r, linkCtx, openRisk, goStep }: { r: RegisterRow } & Pick<Props, "linkCtx" | "openRisk" | "goStep">) => {
  const lk = riskLinkage(r, linkCtx);
  const gaps = lk.findings.filter((f) => f.severity === "high").length;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-3">
      <div className="grid xl:grid-cols-3 gap-3">
        <Box title="1 · Risk register" hint="Identification and inherent rating" color={GROUP_COLOR["Risk register"]} right={<button onClick={() => goStep("Assessment Workshop", r.id)} className="text-xs text-teal-300 hover:underline whitespace-nowrap">Reassess</button>}>
          <p className="text-sm text-slate-300 mb-3">{r.statement}</p>
          <div className="grid grid-cols-2 gap-2">
            <Fact label="Risk ID">{r.id}</Fact>
            <Fact label="Dept. risk ref.">{r.ref}</Fact>
            <Fact label="Risk category">{r.category}</Fact>
            <Fact label="Risk owner">{r.owner}</Fact>
            <Fact label="Department">{r.dept}</Fact>
            <Fact label="Section">{r.section}</Fact>
            <Fact label="Process">{r.process}</Fact>
            <Fact label="Next review">{r.review}</Fact>
            <Fact label="Inherent impact">{r.I} · {impactLabel(r.I)}</Fact>
            <Fact label="Inherent likelihood">{r.L} · {likelihoodLabel(r.L)}</Fact>
            <Fact label="Inherent risk score">{r.score}</Fact>
            <Fact label="Risk rating (inherent)"><LevelPill level={r.inherent} /></Fact>
          </div>
        </Box>

        <Box title="2 · Current controls" hint="What is in place and what risk is left" color={GROUP_COLOR["Current controls"]} right={<button onClick={() => goStep("Controls & Reassessment", r.id)} className="text-xs text-sky-300 hover:underline whitespace-nowrap">Edit controls</button>}>
          {r.controls.length === 0 && <div className="text-sm text-slate-400 mb-3">No controls recorded.</div>}
          <div className="space-y-1.5 mb-3">
            {r.controls.map((c) => (
              <div key={c.ref} className="rounded-lg bg-black/20 px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm text-slate-100"><span className="font-mono text-[11px] text-slate-500 mr-1.5">{c.ref}</span>{c.name}</div>
                  <span className={`text-xs font-semibold whitespace-nowrap ${ratingTone(c.rating)}`}>{controlAdequacyLabel(c.rating)}</span>
                </div>
                {c.description && <p className="text-xs text-slate-400 mt-1">{c.description}</p>}
                <div className="text-[11px] text-slate-500 mt-1">{c.type} · {c.automation} · {c.frequency}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Fact label="Average control rating">{r.hasControls ? r.ctrlRating : "—"}</Fact>
            <Fact label="Control adequacy">{r.hasControls ? r.adequacy : "No controls"}</Fact>
            <Fact label="Attention level (residual)"><AttentionPill level={r.residual} /></Fact>
            <Fact label="Risk rating (residual)"><LevelPill level={r.residualLevel} /></Fact>
            <Fact label="Risk status">{r.status}</Fact>
            <Fact label="Additional mitigation needed?">{r.needsMitigation ? "Yes" : "No"}</Fact>
          </div>
        </Box>

        <Box title="3 · Risk treatment" hint="Additional controls and the target" color={GROUP_COLOR["Risk treatment"]} right={<button onClick={() => goStep("Treatment", r.id)} className="text-xs text-orange-300 hover:underline whitespace-nowrap">Edit treatment</button>}>
          {r.treatments.length === 0 && <div className="text-sm text-slate-400 mb-3">{r.needsMitigation ? "Mitigation is needed but nothing is planned yet." : "No additional controls planned."}</div>}
          <div className="space-y-1.5 mb-3">
            {r.treatments.map((t) => (
              <div key={t.ref} className="rounded-lg bg-black/20 px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm text-slate-100"><span className="font-mono text-[11px] text-slate-500 mr-1.5">{t.ref}</span>{t.name}</div>
                  <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${STATUS_TONE[t.status]}`}>{t.status}</span>
                </div>
                {t.description && <p className="text-xs text-slate-400 mt-1">{t.description}</p>}
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mt-1.5 text-[11px] text-slate-400">
                  <span>Owner: <span className="text-slate-200">{t.owner || "—"}</span></span>
                  <span>Approval: <span className={t.approval === "Approved" ? "text-emerald-300" : "text-amber-300"}>{t.approval}</span></span>
                  <span>Start: <span className="text-slate-200">{t.start || "—"}</span></span>
                  <span>End: <span className={t.status !== "Completed" && t.end && t.end < today ? "text-rose-300" : "text-slate-200"}>{t.end || "—"}</span></span>
                  <span>Cost: <span className="text-slate-200">{t.cost || "—"}</span></span>
                  <span>Effectiveness: <span className="text-slate-200">{t.effectiveness}</span></span>
                  <span className="col-span-2">Additional control rating: <span className={t.rating === null ? "text-slate-300" : ratingTone(t.rating)}>{t.rating === null ? "Not assessed yet" : controlAdequacyLabel(t.rating)}</span></span>
                </div>
                <div className="mt-1.5"><Progress value={t.completion} overdue={t.status !== "Completed" && !!t.end && t.end < today} /></div>
                {t.remarks && <p className="text-[11px] text-slate-400 mt-1.5 italic">{t.remarks}</p>}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Fact label="Treatment decision">{r.treatment}</Fact>
            <Fact label="Additional control adequacy">{r.addAdequacy ?? "—"}</Fact>
            <Fact label="Attention level (final)">{r.awaiting ? "Awaiting assessment" : <AttentionPill level={r.final} />}</Fact>
            <Fact label="Risk rating (final)">{r.awaiting ? "—" : <LevelPill level={r.finalLevel} />}</Fact>
          </div>
          {r.remarks && <div className="mt-2"><Fact label="Remarks">{r.remarks}</Fact></div>}
        </Box>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-400/20 bg-violet-500/[0.05] px-3 py-2">
        <GitMerge size={14} className="text-violet-300" />
        <span className="text-xs text-slate-300">Linked across</span>
        <DomainChips domains={lk.domains} expected={lk.expected} />
        <span className="text-xs text-slate-400">{lk.assets.length} asset{lk.assets.length === 1 ? "" : "s"} · {lk.processes.length} process{lk.processes.length === 1 ? "" : "es"} · {lk.ismsRisks.length} asset risk{lk.ismsRisks.length === 1 ? "" : "s"}</span>
        {gaps > 0 && <span className="text-[11px] rounded-full px-2 py-0.5 bg-rose-500/15 text-rose-300 font-semibold">{gaps} gap{gaps > 1 ? "s" : ""} to fix</span>}
        <button onClick={() => openRisk(r)} className={`${ghostBtn} ml-auto !py-1.5 !text-xs`}>See what it is linked to</button>
      </div>
    </div>
  );
};

/** The consolidated register: filter, search and sort; open a row for the full record; or view and export every field. */
export const RiskRegister = ({ rows, deptScope, filter, setFilter, linkCtx, ismsCount, openRisk, goStep }: Props) => {
  const [view, setView] = useState<"summary" | "all">("summary");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "residual", dir: "desc" });
  const [open, setOpen] = useState<string | null>(null);
  const set = (patch: RegisterFilter) => setFilter({ ...filter, ...patch });

  const shown = useMemo(() => sortRows(filterRows(rows, filter), sort.key, sort.dir), [rows, filter, sort]);
  const sections = filter.dept ? (SECTIONS[filter.dept] ?? []) : deptScope ? (SECTIONS[deptScope] ?? []) : [...new Set(rows.map((r) => r.section))].sort();
  const active = Object.entries(filter).filter(([, v]) => v !== undefined && v !== "" && v !== false);
  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "title" || key === "category" || key === "dept" || key === "ref" ? "asc" : "desc" }));

  const exportCsv = () => {
    const blob = new Blob(["﻿" + registerCsv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `risk-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const sel = "glass-field text-xs rounded-lg px-2.5 py-1.5 max-w-[13rem]";
  return (
    <Card className="overflow-hidden">
      {/* ── title, view switch, export ── */}
      <div className="flex flex-wrap items-center gap-3 px-4 pt-4">
        <div>
          <div className="font-semibold text-slate-100">Consolidated risk register</div>
          <div className="text-xs text-slate-400">Every risk in one place. Filter and sort, then open a row for its full record.</div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-black/25 p-1" role="group" aria-label="Register view">
            {([["summary", "Summary"], ["all", "All fields"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`text-xs rounded-lg px-3 py-1.5 font-medium transition-colors ${view === v ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>{l}</button>
            ))}
          </div>
          <button onClick={exportCsv} className={`${ghostBtn} !py-1.5 !text-xs`} title="Download what is shown as a spreadsheet file, with every register column"><Download size={13} /> Export</button>
        </div>
      </div>

      {/* ── filters ── */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-700">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={filter.q ?? ""} onChange={(e) => set({ q: e.target.value })} placeholder="Search title, category, owner, ref" aria-label="Search the register" className="rounded-lg border border-slate-700 pl-8 pr-2 py-1.5 text-xs w-60 focus:outline-none focus:border-teal-400" />
        </div>
        {!deptScope && (
          <select value={filter.dept ?? ""} onChange={(e) => set({ dept: e.target.value, section: "" })} aria-label="Department" className={sel}>
            <option value="">All departments</option>
            {DEPTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        )}
        <select value={filter.section ?? ""} onChange={(e) => set({ section: e.target.value })} aria-label="Section" className={sel}>
          <option value="">All sections</option>
          {sections.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select value={filter.category ?? ""} onChange={(e) => set({ category: e.target.value })} aria-label="Category" className={sel}>
          <option value="">All categories</option>
          {CATEGORY_GROUPS.map((g) => {
            const subs = RISK_CATEGORIES.filter((c) => c !== g && categoryGroup(c) === g);
            return subs.length ? (
              <optgroup key={g} label={g}>
                <option value={g}>All {g}</option>
                {subs.map((c) => <option key={c} value={c}>{categoryShort(c)}</option>)}
              </optgroup>
            ) : <option key={g} value={g}>{g}</option>;
          })}
        </select>
        <select value={filter.level ?? ""} onChange={(e) => set({ level: e.target.value as RiskLevel | "" })} aria-label="Risk level" className={sel}>
          <option value="">All risk levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l} · {LEVEL_ATTENTION[l]}</option>)}
        </select>
        <select value={filter.status ?? ""} onChange={(e) => set({ status: e.target.value as "Active" | "Inactive" | "" })} aria-label="Status" className={sel}>
          <option value="">All statuses</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
        <select value={filter.tier ?? ""} onChange={(e) => set({ tier: e.target.value ? Number(e.target.value) : "" })} aria-label="Tier" className={sel}>
          <option value="">All tiers</option>
          <option value={1}>Tier 1 · Organizational</option>
          <option value={2}>Tier 2 · Departmental</option>
        </select>
        <InfoTip k="tier" />
        {filter.priority && <button onClick={() => set({ priority: false })} className="text-xs rounded-full px-2.5 py-1 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25 inline-flex items-center gap-1">Priority risks only <X size={11} /></button>}
        {filter.inherent && <button onClick={() => set({ inherent: "" })} className="text-xs rounded-full px-2.5 py-1 bg-white/5 text-slate-300 hover:bg-white/10 inline-flex items-center gap-1">Inherent: {filter.inherent} <X size={11} /></button>}
        {(filter.L || filter.I) && <button onClick={() => set({ L: undefined, I: undefined })} className="text-xs rounded-full px-2.5 py-1 bg-white/5 text-slate-300 hover:bg-white/10 inline-flex items-center gap-1">Heat map cell: impact {filter.I} · likelihood {filter.L} <X size={11} /></button>}
        {active.length > 0 && <button onClick={() => setFilter({})} className="text-xs text-teal-300 hover:underline">Clear filters</button>}
        <div className="ml-auto text-xs text-slate-400">
          <b className="text-slate-200">{shown.length}</b> of {rows.length} risks{deptScope && <span className="ml-2 bg-teal-900 text-teal-300 rounded-full px-2 py-0.5">{deptScope} + shared</span>}
        </div>
      </div>

      {view === "summary" ? (
        <div className="overflow-x-auto @container">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                <th className="w-8" />
                {COLS.map((c) => (
                  <th key={c.key} className="px-2.5 py-2.5 font-medium whitespace-nowrap" aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                    <span className="inline-flex items-center gap-1">
                      <button onClick={() => toggleSort(c.key)} className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-teal-200 ${sort.key === c.key ? "text-teal-300" : ""}`}>
                        {c.label}
                        {sort.key === c.key ? sort.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} /> : <ArrowUpDown size={11} className="opacity-40" />}
                      </button>
                      {c.tip && <InfoTip term={c.label} text={c.tip} size={11} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const isOpen = open === r.id;
                const nIs = ismsCount(r.id);
                return (
                  <Fragment key={r.id}>
                    <tr data-row={r.id} onClick={() => setOpen(isOpen ? null : r.id)} className={`border-t border-slate-700 cursor-pointer transition-colors ${isOpen ? "bg-teal-900/40" : "hover:bg-teal-900/25"}`}>
                      <td className="pl-3 text-slate-400"><ChevronDown size={14} className={`transition-transform ${isOpen ? "" : "-rotate-90"}`} /></td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap"><div className="font-mono text-xs text-slate-200">{r.id}</div><div className="font-mono text-[11px] text-slate-500">{r.ref}</div></td>
                      <td className="px-2.5 py-2.5 min-w-[13rem]">
                        <div className="text-slate-100 font-medium leading-snug">{r.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <TierBadge tier={r.tier} />
                          <span>{r.owner}</span>
                          {nIs > 0 && <span className="text-violet-300">· {nIs} asset risk{nIs > 1 ? "s" : ""} (ISMS)</span>}
                          {isSharedView(r, deptScope) && <span className="text-cyan-300">· shared with you</span>}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5"><CategoryTag category={r.category} /></td>
                      <td className="px-2.5 py-2.5"><div className="text-slate-200 text-xs">{r.dept}</div><div className="text-[11px] text-slate-500">{r.section}</div></td>
                      <td className="px-2.5 py-2.5 text-center font-semibold text-slate-200">{r.score}</td>
                      <td className="px-2.5 py-2.5"><LevelPill level={r.inherent} /></td>
                      <td className="px-2.5 py-2.5"><AttentionPill level={r.residual} /></td>
                      <td className="px-2.5 py-2.5">{r.awaiting ? <span className="text-xs text-slate-400 whitespace-nowrap">Awaiting assessment</span> : <AttentionPill level={r.final} />}</td>
                      <td className="px-2.5 py-2.5"><span className={`text-xs font-medium ${r.status === "Active" ? "text-amber-200" : "text-slate-400"}`}>{r.status}</span></td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-black/25">
                        <td colSpan={COLS.length + 1} className="p-0"><div className="sticky left-0 w-[100cqw] px-4 py-4"><Record r={r} linkCtx={linkCtx} openRisk={openRisk} goStep={goStep} /></div></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {shown.length === 0 && <tr><td colSpan={COLS.length + 1} className="px-4 py-10 text-center text-sm text-slate-400">No risks match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          <div className="px-4 py-2 text-xs text-slate-400 border-b border-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>All {REGISTER_COLUMNS.length} register columns, one line per control. Scroll sideways, or use Export to open it as a spreadsheet.</span>
            {(Object.keys(GROUP_COLOR) as ColumnGroup[]).map((g) => <span key={g} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: GROUP_COLOR[g] }} />{g}</span>)}
          </div>
          <div className="overflow-auto max-h-[36rem]">
            <table className="text-xs border-separate border-spacing-0">
              <thead className="sticky top-0 z-10">
                <tr>
                  {(Object.keys(GROUP_COLOR) as ColumnGroup[]).map((g) => (
                    <th key={g} colSpan={REGISTER_COLUMNS.filter((c) => c.group === g).length} className="px-3 py-1.5 text-left font-semibold uppercase tracking-wide text-slate-900" style={{ background: GROUP_COLOR[g] }}>{g}</th>
                  ))}
                </tr>
                <tr>
                  {REGISTER_COLUMNS.map((c) => <th key={c.key} className="px-3 py-2 text-left font-medium text-slate-300 whitespace-nowrap bg-[#12292f] border-b border-slate-700" style={{ boxShadow: `inset 0 2px 0 ${GROUP_COLOR[c.group]}` }}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {registerLines(shown).map((l, i) => (
                  <tr key={i} className="hover:bg-white/[0.03]">
                    {REGISTER_COLUMNS.map((c) => {
                      const v = l[c.key];
                      const long = c.key === "statement" || c.key.endsWith("Description") || c.key === "remarks";
                      const lvl = c.key === "residual" || c.key === "final" ? RES_COLORS[v as ResidualClass] : null;
                      return (
                        <td key={c.key} title={long ? String(v) : undefined} className={`px-3 py-1.5 border-b border-slate-800 text-slate-300 align-top ${long ? "min-w-[18rem] max-w-[22rem]" : c.key === "title" || c.key.endsWith("Name") ? "min-w-[14rem]" : "whitespace-nowrap"}`}>
                          {lvl ? <span style={{ color: lvl.text }}>{v}</span> : long ? <span className="line-clamp-2">{v}</span> : v}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
};
