"use client";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Plus, ShieldAlert, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Pill } from "@/components/ui/Pill";
import { SECTIONS } from "@/data/org";
import { effectiveCriticality, handshake, isPriority, type AnalysisCommand, type ContinuityRiskInput, type ItDepInput, type ResDepInput } from "@/lib/continuity";
import { CONTROL_BANDS, NO_CONTROL_RATING, controlQuality, matrixRating, residualLevel } from "@/lib/methodology";
import { appetiteStatement, isAboveAppetite } from "@/lib/settings";
import { ActionForm, Chip, Field, HoursInput, ReasonBox, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, say, selectCls, smallBtn, smallGhost, todayIso } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { ContinuityItDependency, ImpactAnalysis, Risk } from "@/types/domain";

interface TabProps {
  a: ImpactAnalysis;
  can: Set<string>;
  run: (c: AnalysisCommand, done?: string) => boolean;
}

const point = (h: number | null) => (h == null ? "Not stated" : h === 0 ? "No data loss" : hoursText(h));
const time = (h: number | null) => (h == null ? "Not stated" : hoursText(h));

const blankIt = (): ItDepInput => ({ name: "", desc: "", managedBy: "IT", poc: "", criticality: "High", needRto: null, needRpo: null, canRto: null, canRpo: null });

/** Business–IT handshake: what the business needs from each IT service against what IT can deliver. */
export const ItServicesTab = ({ a, can, run, gapCount }: TabProps & { gapCount: number }) => {
  const [form, setForm] = useState<ItDepInput | null>(null);
  const [answer, setAnswer] = useState<{ no: number; canRto: number | null; canRpo: number | null } | null>(null);
  const [raise, setRaise] = useState<number | null>(null);
  const [remove, setRemove] = useState<number | null>(null);
  const rows = handshake(a);
  const set = <K extends keyof ItDepInput>(k: K, v: ItDepInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const dep = (no: number) => a.itDeps.find((d) => d.no === no) as ContinuityItDependency;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MoreInfo label="How the business and IT agree on recovery">
            The department states how quickly each IT service must be back (recovery time) and how much data it can afford to lose (recovery point). IT states what it can deliver. Where IT is slower, or would lose more data, the difference is listed as a gap. A gap can be raised as a corrective action, which the Risk Specialist then tracks under Corrective Actions. Each gap takes one action.
          </MoreInfo>
          {gapCount > 0 ? <Chip tone="bad">{gapCount} {gapCount === 1 ? "service" : "services"} where IT cannot meet the need</Chip> : a.itDeps.length > 0 && <Chip tone="ok">No recovery gaps</Chip>}
        </div>
        {can.has("saveItDep") && !form && <button type="button" data-cmd="addItDep" onClick={() => setForm(blankIt())} className={primaryBtn}><Plus size={14} /> Add an IT service</button>}
      </div>

      {form && (
        <Card className="p-5">
          <CardBand title={form.no != null ? "Change the IT service" : "New IT service"} hint="State what the business needs. IT fills in what it can deliver, now or later." />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Service or application"><input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} /></Field>
            <Field label="What it is used for" className="md:col-span-2"><input value={form.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} /></Field>
            <Field label="Managed by"><input value={form.managedBy} onChange={(e) => set("managedBy", e.target.value)} className={inputCls} /></Field>
            <Field label="Contact"><input value={form.poc} onChange={(e) => set("poc", e.target.value)} className={inputCls} placeholder="For example: IT service desk" /></Field>
            <Field label="How much the processes depend on it"><select value={form.criticality} onChange={(e) => set("criticality", e.target.value as ItDepInput["criticality"])} className={selectCls}>{(["High", "Medium", "Low"] as const).map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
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

      {a.itDeps.length === 0 && !form && <Card className="p-6 text-sm text-slate-400">No IT services recorded yet. Add the systems the processes rely on.</Card>}

      {rows.map((r) => {
        const d = dep(r.no);
        return (
          <Card key={r.no} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3" data-it-service={r.no}>
              <div className="min-w-0">
                <div className="font-medium text-slate-100">{d.name} <span className="text-xs text-slate-500 font-normal">· managed by {d.managedBy || "—"}{d.poc ? ` · contact: ${d.poc}` : ""}</span></div>
                <div className="text-xs text-slate-500 mt-0.5">{d.desc}</div>
              </div>
              {r.status === "met" ? <Chip tone="ok"><CheckCircle2 size={11} /> IT meets the need</Chip> : r.status === "gap" ? <Chip tone="bad">IT cannot meet the need</Chip> : <Chip tone="warn">IT has not answered yet</Chip>}
            </div>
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

const blankRes = (): ResDepInput => ({ type: "People", desc: "", bau: 1, minRecovery: 1, criticality: "High", recovery: "" });

/** People, premises, equipment, records and suppliers the processes need, and the least needed to recover. */
export const ResourcesTab = ({ a, can, run }: TabProps) => {
  const [form, setForm] = useState<ResDepInput | null>(null);
  const [remove, setRemove] = useState<number | null>(null);
  const set = <K extends keyof ResDepInput>(k: K, v: ResDepInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400 max-w-2xl">People, premises, equipment, vital records and suppliers the processes need. The least needed to recover is what the continuity plan has to provide.</p>
        {can.has("saveResDep") && !form && <button type="button" onClick={() => setForm(blankRes())} className={primaryBtn}><Plus size={14} /> Add a resource</button>}
      </div>
      {form && (
        <Card className="p-5">
          <CardBand title={form.no != null ? "Change the resource" : "New resource"} />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Kind of resource"><select value={form.type} onChange={(e) => set("type", e.target.value)} className={selectCls}>{["People", "Facility", "Equipment", "Vital Records", "Vendor / Supplier"].map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Description" className="md:col-span-2"><input value={form.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} /></Field>
            <Field label="Number in normal working"><input type="number" min={0} value={form.bau} onChange={(e) => set("bau", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
            <Field label="Least needed to recover"><input type="number" min={0} value={form.minRecovery} onChange={(e) => set("minRecovery", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
            <Field label="How much the processes depend on it"><select value={form.criticality} onChange={(e) => set("criticality", e.target.value)} className={selectCls}>{["High", "Medium", "Low"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="How it is recovered" className="md:col-span-3"><input value={form.recovery} onChange={(e) => set("recovery", e.target.value)} className={inputCls} /></Field>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setForm(null)} className={ghostBtn}>Cancel</button>
            <button type="button" disabled={!form.desc.trim()} onClick={() => { if (run({ type: "saveResDep", dep: form }, form.no != null ? "Resource changed." : "Resource added.")) setForm(null); }} className={primaryBtn}>{form.no != null ? "Save changes" : "Add the resource"}</button>
          </div>
        </Card>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-400">{["Kind", "Description", "In normal working", "Least needed to recover", "Dependence", "How it is recovered", ""].map((h) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {a.resDeps.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate-400">No resources recorded yet.</td></tr>}
            {a.resDeps.map((d) => (
              <tr key={d.no} className="border-t border-line align-top">
                <td className="px-4 py-3"><Chip>{d.type}</Chip></td>
                <td className="px-4 py-3 font-medium text-slate-100">{d.desc}</td>
                <td className="px-4 py-3 text-slate-300">{d.bau}</td>
                <td className="px-4 py-3 text-slate-300">{d.minRecovery}</td>
                <td className="px-4 py-3"><Chip tone={d.criticality === "High" ? "bad" : "warn"}>{d.criticality}</Chip></td>
                <td className="px-4 py-3 text-slate-400 max-w-xs">{d.recovery}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {can.has("saveResDep") && <button type="button" onClick={() => setForm({ ...d })} className={linkBtn}>Change</button>}
                  {can.has("removeResDep") && <button type="button" onClick={() => setRemove(d.no)} className={`${linkBtn} ml-3`}>Remove</button>}
                </td>
              </tr>
            ))}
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
export const RisksTab = ({ a, can, run, openRisk, risks }: TabProps & { openRisk: (r: Risk) => void; risks: Risk[] }) => {
  const settings = useGrc((s) => s.settings);
  const [form, setForm] = useState<ContinuityRiskInput | null>(null);
  const [promote, setPromote] = useState<string | null>(null);
  const sections = SECTIONS[a.dept] ?? [];
  const [section, setSection] = useState(sections[0] ?? "");
  const procs = a.processes.filter((p) => isPriority(effectiveCriticality(p)));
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
          <Chip>{a.risks.length} continuity {a.risks.length === 1 ? "risk" : "risks"} rated</Chip>
        </div>
        {canRate && !form && <button type="button" data-cmd="addRisk" onClick={() => setForm(blankRisk(procs[0]?.title))} className={primaryBtn} disabled={!procs.length}><Plus size={14} /> Rate a continuity risk</button>}
      </div>
      {!procs.length && <Card className="p-5 text-sm text-slate-400">Continuity risks are rated against critical and high processes. This analysis has none yet: complete the processes and impacts first.</Card>}

      {form && live && (
        <Card className="p-5">
          <CardBand title={form.id ? "Change the continuity risk" : "Rate a continuity risk"} />
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Process it threatens"><select value={form.process} onChange={(e) => set("process", e.target.value)} className={selectCls}><option value="">Choose a process</option>{procs.map((p) => <option key={p.no} value={p.title}>{p.title}</option>)}</select></Field>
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
        {a.risks.length === 0 && procs.length > 0 && !form && <Card className="p-6 text-sm text-slate-400">No continuity risks rated yet.</Card>}
        {a.risks.map((r) => {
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
                  <div className="text-xs text-slate-400 mt-1">Process: {r.process}{r.treatment ? ` · Treatment: ${r.treatment}` : ""}{r.owner ? ` · Owner: ${r.owner}` : ""}{r.target ? ` · Target: ${r.target}` : ""}</div>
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
