"use client";
import { useState } from "react";
import { Check, ChevronDown, ChevronRight, FileText, Layers, type LucideIcon } from "lucide-react";
import { gradCss } from "@/components/charts/gradients";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip } from "@/components/ui/InfoTip";
import { TabBar } from "@/components/ui/TabBar";
import {
  analysisAllowed, analysisChecks, byRecoveryOrder, calculated, effectiveCriticality, effectiveRto, handshake, isPriority, plansFor, priorityProcesses, processId, processLinks, unlinkedItems, waitingOn,
  type AnalysisCommand, type ProcessOverviewRow,
} from "@/lib/continuity";
import { BIA_IMPACT_CATS, BIA_TF, RTO_PRIORITIZATION, catMTPD, catRTO, rtoPriority, tfLabel } from "@/lib/methodology";
import { ReadOnlyNote } from "@/modules/admin/parts";
import { ItServicesTab, ResourcesTab, RisksTab } from "@/modules/bcm/BIAParts";
import { Chip, CritPill, ReviewChip, StagePill, hoursText, linkBtn, say, smallGhost, useActor } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { LEVEL_FILL, SCORE_CHIP, impactLevel } from "@/styles/theme";
import type { ContinuityProcess, ImpactAnalysis, ImpactMatrix, Risk } from "@/types/domain";

/* ─────────────────────────── Numbered steps ─────────────────────────── */

export interface StepItem<K extends string> { key: K; n?: number; /** For views that are not done in order: an icon in place of the number */ icon?: LucideIcon; title: string; hint: string; /** How far the step has got, in a few words */ status?: string; done?: boolean }

/** The steps of the analysis as large numbered buttons: one is open at a time, in the order the work is done. */
export const StepSwitch = <K extends string>({ steps, active, onChange }: { steps: readonly StepItem<K>[]; active: K; onChange: (k: K) => void }) => (
  <div data-bia-steps role="tablist" className="flex flex-wrap gap-2 mb-5">
    {steps.map((s) => {
      const on = s.key === active;
      return (
        <button key={s.key} type="button" role="tab" aria-selected={on} data-view={s.key} onClick={() => onChange(s.key)}
          className={`flex-1 min-w-[12rem] text-left rounded-2xl border px-4 py-3 transition-colors ${on ? "border-teal-400/70 bg-teal-500/[0.09] shadow-sm" : "border-line bg-white/60 hover:border-slate-500"}`}>
          <div className="flex items-center gap-2">
            {s.icon
              ? <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${on ? "btn-primary text-white" : "bg-inset-2 text-slate-400"}`}><s.icon size={13} /></span>
              : <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0 ${on ? "btn-primary text-white" : s.done ? "bg-emerald-900 text-emerald-300" : "bg-inset-2 text-slate-400"}`}>{s.done && !on ? <Check size={13} /> : s.n ?? <FileText size={12} />}</span>}
            <span className={`text-sm font-semibold ${on ? "text-slate-50" : "text-slate-200"}`}>{s.title}</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 pl-8">{s.hint}</div>
          {s.status && <div data-step-status className={`text-[11px] font-medium mt-1.5 pl-8 ${s.done ? "text-emerald-300" : "text-slate-500"}`}>{s.status}</div>}
        </button>
      );
    })}
  </div>
);

/* ─────────────────────────── Recovery order ─────────────────────────── */

export interface TierItem { key: string; title: string; sub?: string; rto: number | null; onClick?: () => void }

/** Processes in four columns by how quickly they must be back: the order in which they are recovered. */
export const TierBoard = ({ items }: { items: TierItem[] }) => (
  <div data-tier-board className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
    {RTO_PRIORITIZATION.map((tier) => {
      const inTier = items.filter((p) => rtoPriority(p.rto)?.t === tier.t).sort((x, y) => (x.rto ?? 0) - (y.rto ?? 0));
      return (
        <div key={tier.t} data-tier={tier.t} className="rounded-2xl border border-line overflow-hidden bg-white/50">
          <div className="px-3 py-2 text-white text-xs font-semibold flex items-center justify-between" style={{ background: tier.c }}><span>{tier.t}</span><span>{inTier.length} {inTier.length === 1 ? "process" : "processes"}</span></div>
          <div className="p-2.5 space-y-1.5 min-h-[60px]">
            <div className="text-xs text-slate-400">{tier.label.split(" - ")[1]}</div>
            {inTier.map((p) => {
              const body = (
                <>
                  <span className="min-w-0"><span className="block truncate text-slate-100" title={p.title}>{p.title}</span>{p.sub && <span className="block truncate text-[11px] text-slate-500">{p.sub}</span>}</span>
                  <span className="text-slate-400 flex-shrink-0 font-medium">{hoursText(p.rto)}</span>
                </>
              );
              const cls = "w-full text-left text-xs bg-inset-2 rounded-lg px-2 py-1.5 flex items-center justify-between gap-2";
              return p.onClick ? <button key={p.key} type="button" onClick={p.onClick} className={`${cls} hover:ring-1 hover:ring-teal-400/60`}>{body}</button> : <div key={p.key} className={cls}>{body}</div>;
            })}
            {inTier.length === 0 && <div className="text-xs text-slate-500">None</div>}
          </div>
        </div>
      );
    })}
  </div>
);

/* ─────────────────────────── One process and what it depends on ─────────────────────────── */

const impBg = (v: number | undefined) => SCORE_CHIP[impactLevel(v ?? 0)].bg;
const impFg = (v: number | undefined) => SCORE_CHIP[impactLevel(v ?? 0)].fg;
const ImpactTable = ({ impacts }: { impacts: ImpactMatrix }) => (
  <div className="overflow-x-auto">
    <table className="text-xs w-full">
      <thead><tr><th className="text-left text-slate-400 font-medium pr-4 pb-2">Impact category</th>{BIA_TF.map((t) => <th key={t} className="text-slate-400 font-medium pb-2 px-2">{tfLabel(t)}</th>)}<th className="text-slate-400 font-medium pb-2 px-2">Recovery time</th><th className="text-slate-400 font-medium pb-2 px-2">Tolerable period</th></tr></thead>
      <tbody>
        {BIA_IMPACT_CATS.map((cat) => {
          const vals = impacts[cat] || {};
          return (
            <tr key={cat}>
              <td className="pr-4 py-1 text-slate-300 whitespace-nowrap">{cat}</td>
              {BIA_TF.map((t) => <td key={t} className="px-2 py-1"><div className="w-9 h-7 rounded-md mx-auto flex items-center justify-center font-bold" style={{ background: impBg(vals[t]), color: impFg(vals[t]) }}>{vals[t] || "–"}</div></td>)}
              <td className="px-2 py-1 text-center font-semibold text-slate-200">{hoursText(catRTO(vals))}</td>
              <td className="px-2 py-1 text-center font-semibold text-slate-200">{hoursText(catMTPD(vals))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const Mini = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="bg-inset-2 rounded-xl px-3 py-2"><div className="text-[11px] text-slate-500">{label}</div><div className="text-sm font-semibold text-slate-100 mt-0.5">{children}</div></div>
);

type Run = (c: AnalysisCommand, done?: string) => boolean;
const INNER = ["IT services", "Resources", "Continuity risks", "Impact ratings"] as const;
type Inner = (typeof INNER)[number];

/**
 * The critical and high processes of one department, soonest recovery first.
 * Choosing one shows its IT services, resources and continuity risks on their
 * own tabs, so each can be read against the process that needs it.
 */
export const CriticalProcesses = ({ a, can, run, openRisk, risks, focus }: { a: ImpactAnalysis; can: Set<string>; run: Run; openRisk: (r: Risk) => void; risks: Risk[]; focus?: number | null }) => {
  const plans = useBcm((s) => s.plans);
  const procs = priorityProcesses(a.processes);
  const loose = unlinkedItems(a);
  const looseCount = loose.it.length + loose.res.length + loose.risks.length;
  const [sel, setSel] = useState<number | "all">(focus != null && procs.some((p) => p.no === focus) ? focus : procs[0]?.no ?? "all");
  const [inner, setInner] = useState<Inner>("IT services");
  const p: ContinuityProcess | undefined = sel === "all" ? undefined : procs.find((x) => x.no === sel) ?? procs[0];
  const gaps = handshake(a).filter((g) => g.status === "gap").length;
  const others = a.processes.length - procs.length;

  if (!procs.length && !a.itDeps.length && !a.resDeps.length && !a.risks.length)
    return <Card className="p-6 text-sm text-slate-400">No critical or high process yet. Capture the department&apos;s processes in step 1 and assess them in step 2; the ones that must be back within 48 hours appear here, ready for their IT services, resources and continuity risks.</Card>;

  const links = p ? processLinks(a, p) : null;
  const count: Record<Inner, number | null> = p && links
    ? { "IT services": links.it.length, Resources: links.res.length, "Continuity risks": links.risks.length, "Impact ratings": null }
    : { "IT services": a.itDeps.length, Resources: a.resDeps.length, "Continuity risks": a.risks.length, "Impact ratings": null };
  const tabs = (p ? INNER : INNER.slice(0, 3)).map((t) => (count[t] == null ? t : `${t} · ${count[t]}`));
  const activeInner: Inner = !p && inner === "Impact ratings" ? "IT services" : inner;
  const activeLabel = tabs.find((t) => t.startsWith(activeInner)) ?? tabs[0];
  const calc = p ? calculated(p) : null, rto = p ? effectiveRto(p) : null, tier = rtoPriority(rto);
  const named = p ? plansFor(processId(a.id, p.no), plans) : [];

  return (
    <div data-critical-processes={a.id} className="grid lg:grid-cols-[17.5rem_minmax(0,1fr)] gap-4 items-start">
      <Card className="p-3">
        <div className="px-1.5 pb-2">
          <div className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1">Critical and high processes <InfoTip term="Which processes are listed" text="Processes that must be back within 48 hours (Critical: 2 to 8 hours; High: over 8 and under 48 hours), soonest first. Dependencies are recorded for these, as they are what the continuity plans have to recover." /></div>
          <div className="text-[11px] text-slate-500">Choose one to see what it depends on.</div>
        </div>
        <div className="space-y-1.5">
          {procs.map((x) => {
            const l = processLinks(a, x);
            const on = p?.no === x.no;
            return (
              <button key={x.no} type="button" data-pick-process={x.no} aria-pressed={on} onClick={() => setSel(x.no)}
                className={`w-full text-left rounded-xl border px-3 py-2 transition-colors ${on ? "border-teal-400/70 bg-teal-500/[0.09]" : "border-line hover:border-slate-500"}`}>
                <div className="text-sm font-medium text-slate-100 leading-snug">{x.title}</div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1"><CritPill level={effectiveCriticality(x)} /><span className="text-[11px] text-slate-400">back within {hoursText(effectiveRto(x))}</span></div>
                <div className={`text-[11px] mt-1 ${l.it.length + l.res.length === 0 ? "text-amber-300" : "text-slate-500"}`}>{l.it.length + l.res.length === 0 ? "No dependencies recorded yet" : `${l.it.length} IT · ${l.res.length} ${l.res.length === 1 ? "resource" : "resources"} · ${l.risks.length} ${l.risks.length === 1 ? "risk" : "risks"}`}</div>
              </button>
            );
          })}
          {!procs.length && <div className="text-xs text-slate-500 px-1.5 py-2">None yet.</div>}
          <button type="button" data-pick-process="all" aria-pressed={!p} onClick={() => setSel("all")}
            className={`w-full text-left rounded-xl border border-dashed px-3 py-2 transition-colors ${!p ? "border-teal-400/70 bg-teal-500/[0.09]" : "border-line hover:border-slate-500"}`}>
            <div className="text-sm font-medium text-slate-100 inline-flex items-center gap-1.5"><Layers size={13} className="text-slate-400" /> Dependency matrix</div>
            <div className={`text-[11px] mt-0.5 ${looseCount ? "text-amber-300" : "text-slate-500"}`}>{looseCount ? `${looseCount} ${looseCount === 1 ? "item is" : "items are"} not marked for any process` : "Every service and resource against every critical process"}</div>
          </button>
        </div>
        {others > 0 && <p className="text-[11px] text-slate-500 px-1.5 pt-2">{others} other {others === 1 ? "process is" : "processes are"} non-critical or not rated yet, so no dependencies are needed for {others === 1 ? "it" : "them"}.</p>}
      </Card>

      <div className="min-w-0" key={p ? p.no : "all"}>
        <Card className="p-5 mb-4">
          {p && calc ? (
            <div data-process-head={p.no}>
              <CardBand title={`${p.no}. ${p.title}`} hint={p.desc || undefined} right={<div className="flex flex-wrap items-center gap-1.5 justify-end"><CritPill level={effectiveCriticality(p)} />{tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white whitespace-nowrap" style={{ background: tier.c }}>{tier.t}</span>}</div>} />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <Mini label="Must be back within">{hoursText(rto)}</Mini>
                <Mini label="Longest tolerable outage">{hoursText(calc.mtpd)}</Mini>
                <Mini label="Data loss limit">{p.rpo == null ? "Not stated" : p.rpo === 0 ? "None" : hoursText(p.rpo)}</Mini>
                <Mini label="Continuity plan">{named.length ? named.map((x) => x.id).join(", ") : <span className="text-rose-300">No plan</span>}</Mini>
              </div>
              <div className="text-xs text-slate-500 mt-2">Owner: {p.owner || "—"} · {p.frequency} · {p.personnel} {p.personnel === 1 ? "person" : "people"}{p.gap ? <span className="text-orange-300"> · Known weakness: {p.gap}</span> : null}</div>
            </div>
          ) : (
            <div data-process-head="all">
              <CardBand title="Dependency matrix: whole department" hint="Every IT service and resource against every critical process, with its criticality to each and the workaround if it is unavailable." icon={Layers} />
              <div className="flex flex-wrap gap-1.5">
                <Chip>{a.itDeps.length} IT {a.itDeps.length === 1 ? "service" : "services"}</Chip><Chip>{a.resDeps.length} {a.resDeps.length === 1 ? "resource" : "resources"}</Chip><Chip>{a.risks.length} continuity {a.risks.length === 1 ? "risk" : "risks"}</Chip>
                {looseCount > 0 ? <Chip tone="warn">{looseCount} not marked for any process</Chip> : <Chip tone="ok">Everything is marked against a process</Chip>}
              </div>
            </div>
          )}
        </Card>

        {!can.has("linkDep") && (
          <div data-locked-note className="mb-4"><ReadOnlyNote>
            {a.stage === "Approved"
              ? <>This version is approved, so the criticality and workarounds cannot be changed here. The department&apos;s Champion uses <strong>Start a new version</strong> at the top of the analysis to change them.</>
              : a.stage === "Draft"
              ? <>You are viewing this analysis. Criticality and workarounds are recorded by the department&apos;s Risk / BCM Champion while it is a draft.</>
              : <>The analysis is waiting for {waitingOn(a)}, so the criticality and workarounds are locked. They can be changed again if it is sent back to draft.{can.has("itCapability") ? " You can still record what IT can deliver." : ""}</>}
          </ReadOnlyNote></div>
        )}
        <TabBar tabs={tabs} active={activeLabel} onChange={(t) => setInner(INNER.find((x) => t.startsWith(x)) ?? "IT services")} />
        {activeInner === "IT services" && <ItServicesTab a={a} can={can} run={run} gapCount={gaps} only={p} />}
        {activeInner === "Resources" && <ResourcesTab a={a} can={can} run={run} only={p} />}
        {activeInner === "Continuity risks" && <RisksTab a={a} can={can} run={run} openRisk={openRisk} risks={risks} only={p} />}
        {activeInner === "Impact ratings" && p && <Card className="p-5"><CardBand title="Impact if the process stops" hint="1 Low, 2 Medium, 3 High at each point in time. The recovery time is the first point at which any impact reaches 2; the tolerable period is the first point at which one reaches 3." /><ImpactTable impacts={p.impacts} /></Card>}
      </div>
    </div>
  );
};

/* ─────────────────────────── Organization: every process ─────────────────────────── */

const CRIT_ORDER: Record<string, number> = { Critical: 0, High: 1, "Non-Critical": 2, "—": 3 };
type CritFilter = "All" | "Critical" | "High" | "Non-Critical" | "—";

/** Step 1 for the whole organization (or one department): every process with the result of its impact analysis. */
export const AllProcesses = ({ rows, showDept, onOpen }: { rows: ProcessOverviewRow[]; showDept: boolean; onOpen: (r: ProcessOverviewRow) => void }) => {
  const [crit, setCrit] = useState<CritFilter>("All");
  const [dept, setDept] = useState<string>("All");
  const depts = [...new Set(rows.map((r) => r.dept))].sort();
  const inDept = rows.filter((r) => dept === "All" || r.dept === dept);
  const n = (c: CritFilter) => (c === "All" ? inDept.length : inDept.filter((r) => r.criticality === c).length);
  const shown = inDept.filter((r) => crit === "All" || r.criticality === crit).sort((x, y) => CRIT_ORDER[x.criticality] - CRIT_ORDER[y.criticality] || byRecoveryOrder(x, y));
  const LEVELS: { key: CritFilter; label: string; hint: string; color: string }[] = [
    { key: "Critical", label: "Critical", hint: "Back within 2 to 8 hours", color: LEVEL_FILL.Extreme },
    { key: "High", label: "High", hint: "Back in over 8 and under 48 hours", color: LEVEL_FILL.Moderate },
    { key: "Non-Critical", label: "Non-critical", hint: "Can wait 48 hours or more", color: "#8a94ab" },
  ];
  const unrated = n("—");
  if (unrated > 0) LEVELS.push({ key: "—", label: "Not assessed yet", hint: "Captured, impact not rated", color: "#c9c8c2" });
  const all = n("All");
  const procs = (k: number) => `${k} ${k === 1 ? "process" : "processes"}`;
  return (
    <div data-all-processes className="space-y-4">
      {/* One bar for the whole list, split by criticality. Each level is a filter. */}
      <Card className="p-5" data-crit-summary>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-slate-300">
            <span className="font-semibold text-slate-50">{procs(all)} analysed</span>{dept !== "All" ? ` in ${dept}` : ""}, by how quickly each must be back{" "}
            <InfoTip term="Criticality" text="Worked out from the recovery time of each process: critical when it must be back within 2 to 8 hours, high when over 8 and under 48 hours, non-critical when it can wait 48 hours or more. Click a level to list only those processes." />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showDept && depts.length > 1 && (
              <label data-dept-filter className="flex items-center gap-2 text-xs text-slate-400">
                Department
                <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department" className="rounded-xl border border-slate-700 px-3 py-1.5 text-sm text-slate-100 max-w-[16rem] focus:outline-none focus:border-teal-400">
                  <option value="All">All departments ({depts.length})</option>
                  {depts.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
            )}
            <button type="button" data-crit-tile="All" aria-pressed={crit === "All"} onClick={() => setCrit("All")}
              className={`text-xs rounded-full px-3 py-1.5 font-medium border transition-colors ${crit === "All" ? "btn-primary text-white border-transparent" : "border-line text-slate-300 hover:border-slate-500"}`}>
              {crit === "All" ? "Showing every level" : "Show every level"}
            </button>
          </div>
        </div>
        {all > 0 && (
          <div className="flex h-3 gap-[2px] mt-3" role="img" aria-label={LEVELS.map((l) => `${n(l.key)} ${l.label.toLowerCase()}`).join(", ")}>
            {LEVELS.filter((l) => n(l.key) > 0).map((l) => (
              <span key={l.key} title={`${l.label}: ${procs(n(l.key))}`} className={`h-full rounded-full transition-opacity ${crit !== "All" && crit !== l.key ? "opacity-30" : ""}`} style={{ flexGrow: n(l.key), flexBasis: 0, background: gradCss(l.color) }} />
            ))}
          </div>
        )}
        <div className={`grid gap-2 mt-3 ${LEVELS.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
          {LEVELS.map((l) => (
            <button key={l.key} type="button" data-crit-tile={l.key} aria-pressed={crit === l.key} onClick={() => setCrit(crit === l.key ? "All" : l.key)}
              className={`flex items-start gap-2.5 text-left rounded-xl border px-3 py-2 transition-colors ${crit === l.key ? "border-teal-400/70 bg-teal-500/[0.09]" : "border-line hover:border-slate-500"}`}>
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5" style={{ background: l.color }} />
              <span className="min-w-0">
                <span className="block text-sm text-slate-200"><span className="font-semibold text-slate-50">{l.label}</span> · {procs(n(l.key))}</span>
                <span className="block text-[11px] text-slate-500">{l.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="px-4 py-3 font-medium">Process</th>
              {showDept && <th className="px-4 py-3 font-medium">Department</th>}
              <th className="px-4 py-3 font-medium whitespace-nowrap">Back within <InfoTip term="Recovery time objective (RTO)" text="How quickly the process must be running again: the first point in time at which any impact reaches Medium." /></th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Longest tolerable <InfoTip term="Maximum tolerable period (MTPD)" text="The longest the process can be stopped before the damage becomes unacceptable: the first point at which any impact reaches High." /></th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Data loss limit</th>
              <th className="px-4 py-3 font-medium">Criticality</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Dependencies <InfoTip term="Dependencies" text="The IT services, resources and continuity risks recorded against the process. They are recorded for critical and high processes." /></th>
              <th className="px-4 py-3 font-medium">Analysis</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const priority = isPriority(r.criticality);
              return (
                <tr key={r.id} data-process-row={r.id} tabIndex={0} onClick={() => onOpen(r)} onKeyDown={(e) => { if (e.key === "Enter") onOpen(r); }} className="border-t border-line align-top cursor-pointer hover:bg-inset">
                  <td className="px-4 py-3"><div className="font-medium text-slate-100">{r.title}</div><div className="text-[11px] text-slate-500">Owner: {r.owner || "—"}{r.overridden ? " · set by the Department Head" : ""}</div></td>
                  {showDept && <td className="px-4 py-3 text-slate-300">{r.dept}</td>}
                  <td className="px-4 py-3 text-slate-200 font-medium whitespace-nowrap">{hoursText(r.rto)}</td>
                  <td className="px-4 py-3 text-slate-300 whitespace-nowrap">{hoursText(r.mtpd)}</td>
                  <td className="px-4 py-3 text-slate-300 whitespace-nowrap">{r.rpo == null ? "Not stated" : r.rpo === 0 ? "None" : hoursText(r.rpo)}</td>
                  <td className="px-4 py-3"><CritPill level={r.criticality} /></td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{!priority ? <span className="text-slate-500">Not needed</span> : r.it + r.res === 0 ? <Chip tone="warn">None recorded yet</Chip> : <span className="text-slate-300">{r.it} IT · {r.res} {r.res === 1 ? "resource" : "resources"} · {r.risks} {r.risks === 1 ? "risk" : "risks"}</span>}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{r.analysisApproved ? <Chip tone="ok">Approved · version {r.version}</Chip> : <Chip tone="warn">{r.stage === "Draft" ? "Draft" : "Not approved yet"}</Chip>}</td>
                  <td className="px-2 py-3 text-slate-500"><ChevronRight size={15} /></td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={9} className="px-4 py-5 text-slate-400">No process matches.</td></tr>}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-slate-500">Figures come from the approved version of each impact analysis; a process from an analysis that is not approved yet says so.{unrated > 0 ? ` ${unrated} ${unrated === 1 ? "process has" : "processes have"} no impact ratings yet.` : ""} Click a process to open it in its department.</p>
    </div>
  );
};

/* ─────────────────────────── Organization: by department ─────────────────────────── */

/**
 * Step 3: each department's analysis as a row that opens to its critical
 * processes and, under each, the IT services, resources and continuity risks.
 */
export const DepartmentsView = ({ analyses, openId, setOpenId, focus, onRecord, openRisk, risks }: {
  analyses: ImpactAnalysis[]; openId: string | null; setOpenId: (id: string | null) => void; focus: number | null; onRecord: (id: string) => void; openRisk: (r: Risk) => void; risks: Risk[];
}) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  return (
    <div data-departments className="space-y-3">
      {analyses.map((a) => {
        const open = openId === a.id;
        const can = analysisAllowed(a, me) as Set<string>;
        const run: Run = (cmd, done) => say(useBcm.getState().analysisCommand(a.id, cmd), done);
        const priority = priorityProcesses(a.processes).length;
        const gaps = handshake(a).filter((g) => g.status === "gap").length;
        const blocking = analysisChecks(a, plans).filter((c) => c.blocking).length;
        const loose = unlinkedItems(a); const looseCount = loose.it.length + loose.res.length + loose.risks.length;
        const mine = can.has("headApprove") || can.has("approve") || (can.has("submit") && a.preparedBy === me.name);
        return (
          <div key={a.id} data-dept-block={a.id}>
            <Card className={`px-4 py-3 ${open ? "ring-1 ring-teal-400/40" : ""}`}>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" data-dept-toggle={a.id} aria-expanded={open} onClick={() => setOpenId(open ? null : a.id)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${open ? "btn-primary text-white" : "bg-inset-2 text-slate-400"}`}><ChevronDown size={15} className={`transition-transform ${open ? "" : "-rotate-90"}`} /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-100">{a.dept}</span>
                    <span className="block text-[11px] text-slate-500 font-mono">{a.id} · version {a.version}</span>
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StagePill stage={a.stage} returned={a.returned} inForce={a.inForce?.version} />
                  {mine && <Chip tone="teal">Waiting for you</Chip>}
                  <Chip>{a.processes.length} {a.processes.length === 1 ? "process" : "processes"}</Chip>
                  {priority > 0 && <Chip tone="warn">{priority} critical or high</Chip>}
                  {gaps > 0 && <Chip tone="bad">{gaps} IT recovery {gaps === 1 ? "gap" : "gaps"}</Chip>}
                  {looseCount > 0 && <Chip tone="warn">{looseCount} not marked for any process</Chip>}
                  {a.stage === "Draft" && blocking > 0 && <Chip tone="bad">{blocking} to complete before sending</Chip>}
                  <ReviewChip nextReview={a.nextReview} />
                </div>
                <button type="button" data-open-record={a.id} onClick={() => onRecord(a.id)} className={smallGhost}>Open the analysis</button>
              </div>
              {!open && a.stage !== "Approved" && <div className="text-xs text-slate-500 mt-1.5 pl-10">Waiting for {waitingOn(a)}</div>}
            </Card>
            {open && (
              <div className="reveal mt-3 pl-0 lg:pl-4 lg:border-l-2 lg:border-teal-400/30">
                <CriticalProcesses key={`${a.id}-${focus ?? ""}`} a={a} can={can} run={run} openRisk={openRisk} risks={risks} focus={focus} />
              </div>
            )}
          </div>
        );
      })}
      {!analyses.length && <Card className="p-6 text-sm text-slate-400">No impact analysis yet.</Card>}
      <p className="text-xs text-slate-500">Open a department to see its critical processes. <button type="button" className={linkBtn} onClick={() => setOpenId(null)}>Close all</button></p>
    </div>
  );
};
