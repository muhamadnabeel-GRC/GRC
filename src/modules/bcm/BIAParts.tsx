"use client";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Link2, Plus, ShieldAlert, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Pill } from "@/components/ui/Pill";
import { SECTIONS } from "@/data/org";
import { DEPENDENCE, dependenceText, effectiveCriticality, effectiveRto, handshake, isPriority, priorityProcesses, tightestNeed, type AnalysisCommand, type ContinuityRiskInput, type ItDepInput, type ResDepInput } from "@/lib/continuity";
import { BIA_TF, CONTROL_BANDS, NO_CONTROL_RATING, controlQuality, matrixRating, residualLevel, tfLabel } from "@/lib/methodology";
import { appetiteStatement, isAboveAppetite } from "@/lib/settings";
import { ActionForm, Chip, Field, HoursInput, ReasonBox, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, say, selectCls, smallBtn, smallGhost, todayIso, type ChipTone } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { ContinuityItDependency, ContinuityProcess, DependenceMap, ImpactAnalysis, ProcessDependence, Risk } from "@/types/domain";

interface TabProps {
  a: ImpactAnalysis;
  can: Set<string>;
  run: (c: AnalysisCommand, done?: string) => boolean;
  /** Show only what this process depends on, and tie new items to it. Without it, everything recorded for the department is shown. */
  only?: ContinuityProcess;
}

const DEP_TONE: Record<ProcessDependence, ChipTone> = { High: "bad", Medium: "warn", Low: "muted" };
const DEP_GUIDE = DEPENDENCE.map((d) => `${d.level}: ${d.text}`).join(" ");
/** How much a process depends on an item, in words. */
export const DependenceChip = ({ level }: { level: ProcessDependence }) => <Chip tone={DEP_TONE[level]} title={DEPENDENCE.find((d) => d.level === level)?.text}>{dependenceText(level)}</Chip>;

/** The other processes an item is tied to, as short text: "Also needed by: Payroll (High)". */
const usedBy = (uses: DependenceMap | undefined, a: ImpactAnalysis, except?: number) =>
  a.processes.filter((p) => uses?.[p.no] && p.no !== except).map((p) => `${p.title} (${uses![p.no]})`);

/** One row per critical or high process: not used, or how much the process depends on the item. */
export const UsesPicker = ({ a, value, onChange, noun }: { a: ImpactAnalysis; value: DependenceMap; onChange: (next: DependenceMap) => void; noun: string }) => {
  const procs = priorityProcesses(a.processes);
  const pick = (no: number, level: ProcessDependence | null) => { const next = { ...value }; if (level) next[no] = level; else delete next[no]; onChange(next); };
  return (
    <div data-uses-picker className="rounded-xl border border-line p-3 mt-3">
      <div className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1">Which critical processes depend on this {noun}? <InfoTip term="Dependence" text={DEP_GUIDE} /></div>
      {!procs.length && <p className="text-xs text-slate-500 mt-1">No critical or high process in this analysis yet. Rate the processes first; the {noun} can be tied to them afterwards.</p>}
      <div className="mt-1 divide-y divide-[var(--line)]">
        {procs.map((p) => (
          <div key={p.no} data-uses-row={p.no} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <div className="text-sm text-slate-200 min-w-0">{p.title} <span className="text-xs text-slate-500">· back within {hoursText(effectiveRto(p))}</span></div>
            <div role="group" aria-label={`How much ${p.title} depends on it`} className="inline-flex rounded-lg border border-line overflow-hidden text-xs flex-shrink-0">
              {([null, "Low", "Medium", "High"] as const).map((lv) => {
                const on = (value[p.no] ?? null) === lv;
                return <button key={lv ?? "none"} type="button" aria-pressed={on} title={lv ? DEPENDENCE.find((d) => d.level === lv)?.text : "The process does not use it."} onClick={() => pick(p.no, lv)} className={`px-2.5 py-1 font-medium border-l border-line first:border-l-0 transition-colors ${on ? (lv === "High" ? "bg-rose-900 text-rose-300" : lv === "Medium" ? "bg-amber-900 text-amber-300" : lv === "Low" ? "bg-teal-900 text-teal-200" : "bg-inset-2 text-slate-200") : "text-slate-400 hover:bg-inset"}`}>{lv ?? "Not used"}</button>;
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/** Tie an item that is already recorded for the department to the process in view. */
const LinkExisting = ({ kind, options, process, run }: { kind: "it" | "resource"; options: { no: number; label: string }[]; process: ContinuityProcess; run: TabProps["run"] }) => {
  const [no, setNo] = useState("");
  const [level, setLevel] = useState<ProcessDependence>("High");
  if (!options.length) return null;
  const noun = kind === "it" ? "service" : "resource";
  return (
    <div data-link-existing className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line bg-inset px-3 py-2">
      <span className="text-xs text-slate-400 inline-flex items-center gap-1"><Link2 size={12} /> Already recorded for the department:</span>
      <select aria-label={`A ${noun} already recorded`} value={no} onChange={(e) => setNo(e.target.value)} className={`${selectCls} !w-auto !py-1.5 text-xs max-w-[16rem]`}><option value="">Choose a {noun}</option>{options.map((o) => <option key={o.no} value={o.no}>{o.label}</option>)}</select>
      <select aria-label="How much the process depends on it" value={level} onChange={(e) => setLevel(e.target.value as ProcessDependence)} className={`${selectCls} !w-auto !py-1.5 text-xs`}>{DEPENDENCE.map((d) => <option key={d.level} value={d.level}>{d.short}</option>)}</select>
      <button type="button" data-cmd="linkDep" disabled={!no} onClick={() => { if (run({ type: "linkDep", kind, no: Number(no), process: process.no, level }, `Tied to ${process.title}.`)) setNo(""); }} className={smallBtn}>Tie it to this process</button>
    </div>
  );
};

/** The dependence of the process in view on one item, with the controls to change or remove the tie. */
const TieLine = ({ kind, no, level, process, can, run }: { kind: "it" | "resource"; no: number; level: ProcessDependence; process: ContinuityProcess; can: Set<string>; run: TabProps["run"] }) =>
  can.has("linkDep") ? (
    <span className="inline-flex items-center gap-2">
      <select aria-label={`How much ${process.title} depends on it`} value={level} onChange={(e) => run({ type: "linkDep", kind, no, process: process.no, level: e.target.value as ProcessDependence }, "Dependence changed.")} className={`${selectCls} !w-auto !py-1 text-xs`}>{DEPENDENCE.map((d) => <option key={d.level} value={d.level}>{d.short}</option>)}</select>
      <button type="button" data-cmd="untie" onClick={() => run({ type: "linkDep", kind, no, process: process.no, level: null }, `No longer tied to ${process.title}.`)} className={linkBtn}>Untie</button>
    </span>
  ) : <DependenceChip level={level} />;

const point = (h: number | null) => (h == null ? "Not stated" : h === 0 ? "No data loss" : hoursText(h));
const time = (h: number | null) => (h == null ? "Not stated" : hoursText(h));

const blankIt = (): ItDepInput => ({ name: "", desc: "", managedBy: "IT", poc: "", criticality: "High", needRto: null, needRpo: null, canRto: null, canRpo: null });

/** Business–IT handshake: what the business needs from each IT service against what IT can deliver. */
export const ItServicesTab = ({ a, can, run, gapCount: allGaps, only }: TabProps & { gapCount: number }) => {
  const [form, setForm] = useState<ItDepInput | null>(null);
  const [answer, setAnswer] = useState<{ no: number; canRto: number | null; canRpo: number | null } | null>(null);
  const [raise, setRaise] = useState<number | null>(null);
  const [remove, setRemove] = useState<number | null>(null);
  const dep = (no: number) => a.itDeps.find((d) => d.no === no) as ContinuityItDependency;
  const rows = handshake(a).filter((r) => !only || !!dep(r.no).uses?.[only.no]);
  const gapCount = only ? rows.filter((r) => r.status === "gap").length : allGaps;
  const set = <K extends keyof ItDepInput>(k: K, v: ItDepInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const hasPriority = priorityProcesses(a.processes).length > 0;
  const tight = form ? tightestNeed(form.uses, a.processes) : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MoreInfo label="How the business and IT agree on recovery">
            The department states how quickly each IT service must be back (recovery time) and how much data it can afford to lose (recovery point). IT states what it can deliver. Where IT is slower, or would lose more data, the difference is listed as a gap. A gap can be raised as a corrective action, which the Risk Specialist then tracks under Corrective Actions. Each gap takes one action.
          </MoreInfo>
          {gapCount > 0 ? <Chip tone="bad">{gapCount} {gapCount === 1 ? "service" : "services"} where IT cannot meet the need</Chip> : rows.length > 0 && <Chip tone="ok">No recovery gaps</Chip>}
        </div>
        {can.has("saveItDep") && !form && <button type="button" data-cmd="addItDep" onClick={() => setForm({ ...blankIt(), uses: only ? { [only.no]: "High" } : {}, needRto: only ? effectiveRto(only) : null, needRpo: only ? only.rpo : null })} className={primaryBtn}><Plus size={14} /> Add an IT service</button>}
      </div>
      {only && can.has("linkDep") && !form && <LinkExisting kind="it" process={only} run={run} options={a.itDeps.filter((d) => !d.uses?.[only.no]).map((d) => ({ no: d.no, label: d.name }))} />}

      {form && (
        <Card className="p-5">
          <CardBand title={form.no != null ? "Change the IT service" : "New IT service"} hint="State what the business needs. IT fills in what it can deliver, now or later." />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Service or application"><input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} /></Field>
            <Field label="What it is used for" className="md:col-span-2"><input value={form.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} /></Field>
            <Field label="Managed by"><input value={form.managedBy} onChange={(e) => set("managedBy", e.target.value)} className={inputCls} /></Field>
            <Field label="Contact"><input value={form.poc} onChange={(e) => set("poc", e.target.value)} className={inputCls} placeholder="For example: IT service desk" /></Field>
            {!hasPriority && <Field label="How much the processes depend on it"><select value={form.criticality} onChange={(e) => set("criticality", e.target.value as ItDepInput["criticality"])} className={selectCls}>{(["High", "Medium", "Low"] as const).map((c) => <option key={c}>{c}</option>)}</select></Field>}
            <Field label="What the processes do while it is down (workaround)" className={hasPriority ? "" : "md:col-span-3"}><input value={form.workaround ?? ""} onChange={(e) => set("workaround", e.target.value)} className={inputCls} placeholder="For example: paper log, keyed in after recovery" /></Field>
          </div>
          <UsesPicker a={a} noun="service" value={form.uses ?? {}} onChange={(u) => set("uses", u)} />
          {tight && <p data-need-hint className={`text-xs mt-2 ${form.needRto != null && form.needRto > tight.rto ? "text-amber-300" : "text-slate-500"}`}>“{tight.process.title}” cannot run without this service and must be back within {hoursText(tight.rto)}{form.needRto != null && form.needRto > tight.rto ? `, so asking for the service back within ${hoursText(form.needRto)} is too late.` : "."}</p>}
          <div className="grid md:grid-cols-2 gap-3 mt-3">
            <div className="rounded-xl border border-line p-3">
              <div className="text-xs font-semibold text-slate-300">The business needs (required)</div>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <Field label="Back within"><HoursInput label="Recovery time the business needs, in hours" value={form.needRto} onChange={(v) => set("needRto", v)} /></Field>
                <Field label="Data loss up to" hint="0 means none"><HoursInput label="Recovery point the business needs, in hours" value={form.needRpo} onChange={(v) => set("needRpo", v)} /></Field>
              </div>
            </div>
            <div className="rounded-xl border border-line p-3">
              <div className="text-xs font-semibold text-slate-300">IT can deliver (leave blank until IT answers)</div>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <Field label="Back within"><HoursInput label="Recovery time IT can deliver, in hours" value={form.canRto} onChange={(v) => set("canRto", v)} /></Field>
                <Field label="Restores data to"><HoursInput label="Recovery point IT can deliver, in hours" value={form.canRpo} onChange={(v) => set("canRpo", v)} /></Field>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setForm(null)} className={ghostBtn}>Cancel</button>
            <button type="button" disabled={!form.name.trim()} onClick={() => { if (run({ type: "saveItDep", dep: form }, form.no != null ? "IT service changed." : "IT service added.")) setForm(null); }} className={primaryBtn}>{form.no != null ? "Save changes" : "Add the service"}</button>
          </div>
        </Card>
      )}

      {rows.length === 0 && !form && <Card className="p-6 text-sm text-slate-400">{only ? `No IT service is tied to “${only.title}” yet. ${can.has("saveItDep") ? "Add one, or tie one that is already recorded for the department." : "The department's Champion ties the services while the analysis is a draft."}` : "No IT services recorded yet. Add the systems the processes rely on."}</Card>}

      {rows.map((r) => {
        const d = dep(r.no);
        const others = usedBy(d.uses, a, only?.no);
        const late = only && d.uses?.[only.no] === "High" && d.needRto != null && effectiveRto(only) != null && d.needRto > (effectiveRto(only) as number);
        return (
          <Card key={r.no} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3" data-it-service={r.no}>
              <div className="min-w-0">
                <div className="font-medium text-slate-100">{d.name} <span className="text-xs text-slate-500 font-normal">· managed by {d.managedBy || "—"}{d.poc ? ` · contact: ${d.poc}` : ""}</span></div>
                <div className="text-xs text-slate-500 mt-0.5">{d.desc}</div>
              </div>
              {r.status === "met" ? <Chip tone="ok"><CheckCircle2 size={11} /> IT meets the need</Chip> : r.status === "gap" ? <Chip tone="bad">IT cannot meet the need</Chip> : <Chip tone="warn">IT has not answered yet</Chip>}
            </div>
            <div data-ties className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-400">
              {only
                ? <><span>For this process:</span><TieLine kind="it" no={d.no} level={d.uses![only.no]} process={only} can={can} run={run} />{others.length > 0 && <span className="text-slate-500">Also needed by: {others.join(", ")}</span>}</>
                : others.length ? <span>Needed by: {others.join(", ")}</span> : hasPriority ? <Chip tone="warn">Not tied to a process yet</Chip> : null}
            </div>
            {d.workaround && <div className="text-xs text-slate-400 mt-1"><span className="text-slate-500">While it is down: </span>{d.workaround}</div>}
            {late && <div data-late-need className="mt-2 rounded-lg border border-amber-800 bg-amber-950 px-3 py-2 text-xs text-slate-200">This process must be back within {hoursText(effectiveRto(only!))}, but the service is only asked back within {hoursText(d.needRto)}. Shorten what the business asks for, or lower the dependence if the process can run without it.</div>}
            <div className="grid sm:grid-cols-2 gap-2 mt-3 text-sm">
              <div className="rounded-lg bg-inset px-3 py-2"><div className="text-[11px] text-slate-500">The business needs</div><div className="text-slate-100">Back within <strong>{time(d.needRto)}</strong> · data loss limit <strong>{point(d.needRpo)}</strong></div></div>
              <div className="rounded-lg bg-inset px-3 py-2"><div className="text-[11px] text-slate-500">IT can deliver</div><div className="text-slate-100">Back within <strong>{time(d.canRto)}</strong> · restores data to <strong>{point(d.canRpo)}</strong></div></div>
            </div>
            {r.lines.length > 0 && (
              <div className="mt-2 rounded-lg border border-rose-800 bg-rose-950 px-3 py-2 text-xs text-slate-200" data-it-gap>
                {r.lines.map((l) => <div key={l}>{l}</div>)}
                <div className="mt-1.5">
                  {r.actionId
                    ? <span className="inline-flex items-center gap-1 text-teal-300 font-medium"><Wrench size={11} /> Corrective action {r.actionId} raised by {d.gapActionBy} on {d.gapActionAt?.slice(0, 10)}. It is tracked under Corrective Actions.</span>
                    : can.has("gapAction") ? <button type="button" data-cmd="raiseGap" onClick={() => setRaise(r.no)} className={smallBtn}><Wrench size={11} className="inline" /> Raise as a corrective action</button>
                    : <span className="text-slate-400">No corrective action raised yet. The department&apos;s Champion or Head, or the Risk Specialist, can raise one.</span>}
                </div>
              </div>
            )}
            {raise === r.no && !r.actionId && (
              <ActionForm owner={d.managedBy === "IT" ? "Head of Information Technology" : ""} onCancel={() => setRaise(null)}
                onRaise={(input) => { const res = useBcm.getState().raiseItGapAction(a.id, r.no, input); if (say(res, `Corrective action ${res.id} raised. The Risk Specialist tracks it under Corrective Actions.`)) setRaise(null); }} />
            )}
            <div className="flex flex-wrap items-center gap-3 mt-2">
              {can.has("itCapability") && <button type="button" data-cmd="askCapability" onClick={() => setAnswer({ no: r.no, canRto: d.canRto, canRpo: d.canRpo })} className={linkBtn}>Record what IT can deliver</button>}
              {can.has("saveItDep") && <button type="button" onClick={() => setForm({ ...d })} className={linkBtn}>Change</button>}
              {can.has("removeItDep") && <button type="button" onClick={() => setRemove(r.no)} className={linkBtn}><Trash2 size={11} className="inline" /> Remove</button>}
            </div>
            {answer?.no === r.no && (
              <div className="reveal rounded-xl border border-line bg-inset p-3 mt-2 grid sm:grid-cols-3 gap-2 items-end">
                <Field label="IT can have it back within"><HoursInput label="Recovery time IT can deliver, in hours" value={answer.canRto} onChange={(v) => setAnswer((x) => (x ? { ...x, canRto: v } : x))} /></Field>
                <Field label="IT can restore data to" hint="0 means no data loss"><HoursInput label="Recovery point IT can deliver, in hours" value={answer.canRpo} onChange={(v) => setAnswer((x) => (x ? { ...x, canRpo: v } : x))} /></Field>
                <div className="flex gap-2 justify-end">
                  <button type="button" onClick={() => setAnswer(null)} className={smallGhost}>Cancel</button>
                  <button type="button" data-cmd="itCapability" onClick={() => { if (run({ type: "itCapability", no: r.no, canRto: answer.canRto, canRpo: answer.canRpo }, "What IT can deliver was recorded.")) setAnswer(null); }} className={smallBtn}>Save IT&apos;s answer</button>
                </div>
              </div>
            )}
            {remove === r.no && <ReasonBox label={`Why is ${d.name} being removed?`} confirm="Remove the service" onCancel={() => setRemove(null)} onConfirm={(reason) => { if (run({ type: "removeItDep", no: r.no, reason }, "IT service removed.")) setRemove(null); }} />}
          </Card>
        );
      })}
    </div>
  );
};

const blankRes = (): ResDepInput => ({ type: "People", desc: "", bau: 1, minRecovery: 1, criticality: "High", recovery: "", uses: {} });
const stagedText = (staged: Partial<Record<number, number>> | undefined) => BIA_TF.filter((t) => staged?.[t] != null).map((t) => `${tfLabel(t)}: ${staged![t]}`).join(" · ");

/** People, premises, equipment, records and suppliers the processes need, and the least needed to recover. */
export const ResourcesTab = ({ a, can, run, only }: TabProps) => {
  const [form, setForm] = useState<ResDepInput | null>(null);
  const [remove, setRemove] = useState<number | null>(null);
  const set = <K extends keyof ResDepInput>(k: K, v: ResDepInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const list = a.resDeps.filter((d) => !only || !!d.uses?.[only.no]);
  const hasPriority = priorityProcesses(a.processes).length > 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400 max-w-2xl">People, premises, equipment, vital records and suppliers the processes need. The least needed to recover is what the continuity plan has to provide.</p>
        {can.has("saveResDep") && !form && <button type="button" data-cmd="addResDep" onClick={() => setForm({ ...blankRes(), uses: only ? { [only.no]: "High" } : {} })} className={primaryBtn}><Plus size={14} /> Add a resource</button>}
      </div>
      {only && can.has("linkDep") && !form && <LinkExisting kind="resource" process={only} run={run} options={a.resDeps.filter((d) => !d.uses?.[only.no]).map((d) => ({ no: d.no, label: `${d.type}: ${d.desc}` }))} />}
      {form && (
        <Card className="p-5">
          <CardBand title={form.no != null ? "Change the resource" : "New resource"} />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Kind of resource"><select value={form.type} onChange={(e) => set("type", e.target.value)} className={selectCls}>{["People", "Facility", "Equipment", "Vital Records", "Vendor / Supplier"].map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Description" className="md:col-span-2"><input value={form.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} /></Field>
            <Field label="Number in normal working"><input type="number" min={0} value={form.bau} onChange={(e) => set("bau", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
            <Field label="Least needed to recover"><input type="number" min={0} value={form.minRecovery} onChange={(e) => set("minRecovery", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
            {!hasPriority && <Field label="How much the processes depend on it"><select value={form.criticality} onChange={(e) => set("criticality", e.target.value)} className={selectCls}>{["High", "Medium", "Low"].map((c) => <option key={c}>{c}</option>)}</select></Field>}
            <Field label="Workaround, or how it is recovered" className="md:col-span-3"><input value={form.recovery} onChange={(e) => set("recovery", e.target.value)} className={inputCls} /></Field>
          </div>
          <div className="rounded-xl border border-line p-3 mt-3">
            <div className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1">Number needed as time passes (optional) <InfoTip term="Staged recovery" text="Where the need builds up, give the number needed by each point in time after the disruption. Leave a box empty where it does not change. The least needed to recover is the first number." /></div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-2">
              {BIA_TF.map((t) => <Field key={t} label={`By ${tfLabel(t)}`}><input type="number" min={0} aria-label={`Number needed by ${tfLabel(t)}`} value={form.staged?.[t] ?? ""} onChange={(e) => { const next = { ...(form.staged ?? {}) }; if (e.target.value === "") delete next[t]; else next[t] = Math.max(0, Number(e.target.value)); set("staged", next); }} className={inputCls} /></Field>)}
            </div>
          </div>
          <UsesPicker a={a} noun="resource" value={form.uses ?? {}} onChange={(u) => set("uses", u)} />
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setForm(null)} className={ghostBtn}>Cancel</button>
            <button type="button" disabled={!form.desc.trim()} onClick={() => { if (run({ type: "saveResDep", dep: form }, form.no != null ? "Resource changed." : "Resource added.")) setForm(null); }} className={primaryBtn}>{form.no != null ? "Save changes" : "Add the resource"}</button>
          </div>
        </Card>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-400">{["Kind", "Description", "In normal working", "Least needed to recover", only ? "This process" : "Needed by", "Workaround or recovery", ""].map((h) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate-400">{only ? `No resource is tied to “${only.title}” yet.` : "No resources recorded yet."}</td></tr>}
            {list.map((d) => {
              const others = usedBy(d.uses, a, only?.no);
              return (
              <tr key={d.no} data-resource={d.no} className="border-t border-line align-top">
                <td className="px-4 py-3"><Chip>{d.type}</Chip></td>
                <td className="px-4 py-3 font-medium text-slate-100">{d.desc}{only && others.length > 0 && <div className="text-[11px] font-normal text-slate-500 mt-0.5">Also needed by: {others.join(", ")}</div>}</td>
                <td className="px-4 py-3 text-slate-300">{d.bau}</td>
                <td className="px-4 py-3 text-slate-300">{d.minRecovery}{d.staged && <div className="text-[11px] text-slate-500 mt-0.5 max-w-[11rem]">{stagedText(d.staged)}</div>}</td>
                <td className="px-4 py-3 text-xs text-slate-300">{only
                  ? <TieLine kind="resource" no={d.no} level={d.uses![only.no]} process={only} can={can} run={run} />
                  : others.length ? <div className="max-w-[14rem]">{others.join(", ")}</div> : hasPriority ? <Chip tone="warn">Not tied to a process yet</Chip> : <Chip tone={d.criticality === "High" ? "bad" : "warn"}>{d.criticality}</Chip>}</td>
                <td className="px-4 py-3 text-slate-400 max-w-xs">{d.recovery}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {can.has("saveResDep") && <button type="button" onClick={() => setForm({ ...d })} className={linkBtn}>Change</button>}
                  {can.has("removeResDep") && <button type="button" onClick={() => setRemove(d.no)} className={`${linkBtn} ml-3`}>Remove</button>}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {remove != null && <ReasonBox label="Why is this resource being removed?" confirm="Remove the resource" onCancel={() => setRemove(null)} onConfirm={(reason) => { if (run({ type: "removeResDep", no: remove, reason }, "Resource removed.")) setRemove(null); }} />}
    </div>
  );
};

const blankRisk = (process = ""): ContinuityRiskInput => ({ process, category: "Business Continuity", title: "", desc: "", likelihood: 3, impact: 4, ctrl: NO_CONTROL_RATING, treatment: "", owner: "", target: "" });
const CONTROL_CHOICES = CONTROL_BANDS.map((b) => ({ value: b.to === 10 ? NO_CONTROL_RATING : b.to, label: b.to === 10 ? "None in place" : controlQuality(b.to), text: b.text }));

/** Continuity risks rated against the department's critical and high processes, each checked against the risk appetite. */
export const RisksTab = ({ a, can, run, openRisk, risks, only }: TabProps & { openRisk: (r: Risk) => void; risks: Risk[] }) => {
  const settings = useGrc((s) => s.settings);
  const [form, setForm] = useState<ContinuityRiskInput | null>(null);
  const [promote, setPromote] = useState<string | null>(null);
  const sections = SECTIONS[a.dept] ?? [];
  const [section, setSection] = useState(sections[0] ?? "");
  const procs = only ? [only] : a.processes.filter((p) => isPriority(effectiveCriticality(p)));
  const list = a.risks.filter((r) => !only || r.process === only.title);
  const canRate = can.has("saveRisk");
  const set = <K extends keyof ContinuityRiskInput>(k: K, v: ContinuityRiskInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const rate = (r: { likelihood: number; impact: number; ctrl: number }) => {
    const inherent = matrixRating(r.likelihood, r.impact);
    const residual = residualLevel(inherent, r.ctrl);
    return { inherent, residual, above: isAboveAppetite(residual, settings) };
  };
  const live = form ? rate(form) : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MoreInfo label="How a continuity risk is rated and checked">
            A continuity risk is rated the same way as an enterprise risk: likelihood and impact give the inherent level, and the strength of the current controls gives the residual level. {appetiteStatement(settings)} A continuity risk above the limit is sent to Enterprise Risk as a draft; it joins the register only after the Department Head and the Risk Specialist approve it, and is assessed and treated there.
          </MoreInfo>
          <Chip>{list.length} continuity {list.length === 1 ? "risk" : "risks"} rated{only ? " for this process" : ""}</Chip>
        </div>
        {canRate && !form && <button type="button" data-cmd="addRisk" onClick={() => setForm(blankRisk(procs[0]?.title))} className={primaryBtn} disabled={!procs.length}><Plus size={14} /> Rate a continuity risk</button>}
      </div>
      {!procs.length && <Card className="p-5 text-sm text-slate-400">Continuity risks are rated against critical and high processes. This analysis has none yet: complete the processes and impacts first.</Card>}

      {form && live && (
        <Card className="p-5">
          <CardBand title={form.id ? "Change the continuity risk" : "Rate a continuity risk"} />
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Process it threatens"><select value={form.process} disabled={!!only} onChange={(e) => set("process", e.target.value)} className={selectCls}><option value="">Choose a process</option>{procs.map((p) => <option key={p.no} value={p.title}>{p.title}</option>)}</select></Field>
            <Field label="Kind of risk"><select value={form.category} onChange={(e) => set("category", e.target.value as ContinuityRiskInput["category"])} className={selectCls}><option>Business Continuity</option><option>Disaster Recovery</option></select></Field>
            <Field label="Risk title" className="md:col-span-2"><input value={form.title} onChange={(e) => set("title", e.target.value)} className={inputCls} /></Field>
            <Field label="What could go wrong, and why" className="md:col-span-2">
              <textarea value={form.desc} onChange={(e) => set("desc", e.target.value)} rows={2} className={inputCls} />
              <AiTextAssist kind="treatment" draft={form.desc} context={`continuity risk for process ${form.process}`} onApply={(t: string) => set("desc", t)} />
            </Field>
            <Field label={`Likelihood (1 to 5): ${form.likelihood}`}><input type="range" min={1} max={5} value={form.likelihood} onChange={(e) => set("likelihood", Number(e.target.value))} className="mt-2 w-full accent-teal-700" /></Field>
            <Field label={`Impact (1 to 5): ${form.impact}`}><input type="range" min={1} max={5} value={form.impact} onChange={(e) => set("impact", Number(e.target.value))} className="mt-2 w-full accent-teal-700" /></Field>
            <Field label="How good are the current controls?" hint={CONTROL_CHOICES.find((c) => c.value === form.ctrl)?.text}>
              <select value={form.ctrl} onChange={(e) => set("ctrl", Number(e.target.value))} className={selectCls}>{CONTROL_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
            </Field>
            <Field label="Planned treatment"><input value={form.treatment} onChange={(e) => set("treatment", e.target.value)} className={inputCls} /></Field>
            <Field label="Risk owner"><input value={form.owner} onChange={(e) => set("owner", e.target.value)} className={inputCls} /></Field>
            <Field label="Target date"><input type="date" value={form.target} onChange={(e) => set("target", e.target.value)} className={inputCls} /></Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">Inherent <Pill map={RATE_COLORS} label={live.inherent} /> Residual <Pill map={RES_COLORS} label={live.residual} /> {live.above ? <Chip tone="bad"><ShieldAlert size={11} /> Above appetite</Chip> : <Chip tone="ok"><ShieldCheck size={11} /> Within appetite</Chip>}</div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setForm(null)} className={ghostBtn}>Cancel</button>
              <button type="button" data-cmd="saveRisk" disabled={!form.title.trim() || !form.process} onClick={() => { if (run({ type: "saveRisk", risk: form }, form.id ? "Continuity risk changed." : "Continuity risk saved in this analysis.")) setForm(null); }} className={primaryBtn}>Save the risk</button>
            </div>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {list.length === 0 && procs.length > 0 && !form && <Card className="p-6 text-sm text-slate-400">{only ? `No continuity risk is rated for “${only.title}” yet.` : "No continuity risks rated yet."}</Card>}
        {list.map((r) => {
          const x = rate(r);
          const er = r.erm ? risks.find((k) => k.id === r.erm) : undefined;
          return (
            <Card key={r.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3" data-continuity-risk={r.id}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-slate-100 text-sm">{r.title}</span>
                    <Chip tone={r.category === "Disaster Recovery" ? "info" : "teal"}>{r.category}</Chip>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{r.desc}</div>
                  <div className="text-xs text-slate-400 mt-1">{[only ? "" : `Process: ${r.process}${a.processes.some((p) => p.title === r.process) ? "" : " (no longer in the analysis)"}`, r.treatment ? `Treatment: ${r.treatment}` : "", r.owner ? `Owner: ${r.owner}` : "", r.target ? `Target: ${r.target}` : ""].filter(Boolean).join(" · ")}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs text-slate-500">
                    Inherent <Pill map={RATE_COLORS} label={x.inherent} /> Residual <Pill map={RES_COLORS} label={x.residual} />
                    <InfoTip term="Residual level" text={`Likelihood ${r.likelihood} and impact ${r.impact} give the inherent level; the current controls (${controlQuality(r.ctrl).toLowerCase()}) give the residual level.`} />
                    {x.above ? <Chip tone="bad"><ShieldAlert size={11} /> Above appetite</Chip> : <Chip tone="ok"><ShieldCheck size={11} /> Within appetite</Chip>}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  {r.erm && (er
                    ? <button type="button" onClick={() => openRisk(er)} className={linkBtn}>{r.erm}: {er.wf?.stage ?? er.lifecycle} <ArrowRight size={11} className="inline" /></button>
                    : <Chip>Linked to {r.erm}</Chip>)}
                  {canRate && <button type="button" onClick={() => setForm({ id: r.id, process: r.process, category: r.category, title: r.title, desc: r.desc, likelihood: r.likelihood, impact: r.impact, ctrl: r.ctrl, treatment: r.treatment, owner: r.owner, target: r.target })} className={linkBtn}>Change the rating</button>}
                </div>
              </div>
              {!r.erm && (
                <div className={`mt-3 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${x.above ? "border border-rose-800 bg-rose-950 text-slate-200" : "bg-inset text-slate-400"}`} data-appetite-check={x.above ? "above" : "within"}>
                  <span>{x.above
                    ? "This rating is above the appetite limit. It needs a treatment or an approved acceptance, which are handled in Enterprise Risk."
                    : "This rating is within appetite. It can stay in this analysis, or be sent to Enterprise Risk if it should be on the register."}</span>
                  {can.has("linkRisk") && promote !== r.id && <button type="button" data-cmd="askPromote" onClick={() => setPromote(r.id)} className={x.above ? smallBtn : smallGhost}>Send to Enterprise Risk as a draft</button>}
                </div>
              )}
              {promote === r.id && !r.erm && (
                <div className="reveal rounded-xl border border-line bg-inset p-3 mt-2 grid sm:grid-cols-3 gap-2 items-end">
                  <Field label="Section of the department it belongs to" className="sm:col-span-2"><select value={section} onChange={(e) => setSection(e.target.value)} className={selectCls}>{sections.map((s) => <option key={s}>{s}</option>)}</select></Field>
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setPromote(null)} className={smallGhost}>Cancel</button>
                    <button type="button" data-cmd="promote" onClick={() => {
                      const res = useBcm.getState().promoteRisk(a.id, r.id, section);
                      if (say(res, `Sent to Enterprise Risk as draft ${res.id}. It is not on the register yet: it goes to the Department Head and then the Risk Specialist for approval.`)) setPromote(null);
                    }} className={smallBtn}>Create the draft risk</button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">Checked against the appetite rules in force on {todayIso()}.</p>
    </div>
  );
};
