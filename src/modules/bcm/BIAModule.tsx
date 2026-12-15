"use client";
import { useState, type ReactNode } from "react";
import { BookOpen, ChevronDown, ChevronRight, Clock, FileText, PenLine, Plus, Sparkles, Trash2, UserCog } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure, StartHere } from "@/components/ui/Reveal";
import { DEPTS } from "@/data/org";
import { callAI, parseJSON } from "@/lib/ai";
import {
  analysisAllowed, analysisChecks, analysisProgress, byRecoveryOrder, calculated, effectiveCriticality, effectiveRto, isPriority, plansFor, prepares, priorityProcesses, processId, processOverview,
  type AnalysisCommand, type ProcessInput,
} from "@/lib/continuity";
import { BIA_IMPACT_CATS, BIA_MATRIX_DEFS, BIA_TF, EMPTY_IMPACTS, calcMTPD, calcRTO, catMTPD, catRTO, critFromRTO, rtoPriority, tfLabel } from "@/lib/methodology";
import { AllProcesses, CriticalProcesses, DepartmentsView, StepSwitch, TierBoard, type StepItem } from "@/modules/bcm/BIAViews";
import { Checks, Chip, CritPill, Fact, Field, HistoryFold, HoursInput, ReasonBox, ReviewChip, RoutePanel, StagePill, VersionList, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, say, selectCls, smallBtn, smallGhost, useActor, when } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { SCORE_CHIP, impactLevel } from "@/styles/theme";
import type { ContinuityProcess, ImpactAnalysis, ImpactMatrix, ProcessCriticality, Risk } from "@/types/domain";

const impBg = (v: number | undefined) => SCORE_CHIP[impactLevel(v ?? 0)].bg;
const impFg = (v: number | undefined) => SCORE_CHIP[impactLevel(v ?? 0)].fg;

/** The impact ratings of one process over time. Click a cell to change it when `onChange` is given. */
const ImpactGrid = ({ impacts, onChange }: { impacts: ImpactMatrix; onChange?: (next: ImpactMatrix) => void }) => (
  <div className="overflow-x-auto">
    <table className="text-xs w-full">
      <thead>
        <tr>
          <th className="text-left text-slate-400 font-medium pr-4 pb-2">Impact category</th>
          {BIA_TF.map((t) => <th key={t} className="text-slate-400 font-medium pb-2 px-2">{tfLabel(t)}</th>)}
          <th className="text-slate-400 font-medium pb-2 px-2">Recovery time</th>
          <th className="text-slate-400 font-medium pb-2 px-2">Tolerable period</th>
        </tr>
      </thead>
      <tbody>
        {BIA_IMPACT_CATS.map((cat) => {
          const vals = impacts[cat] || {};
          return (
            <tr key={cat}>
              <td className="pr-4 py-1 text-slate-300 whitespace-nowrap">{cat}</td>
              {BIA_TF.map((t) => {
                const v = vals[t];
                const cls = "w-9 h-7 rounded-md mx-auto flex items-center justify-center font-bold";
                return (
                  <td key={t} className="px-2 py-1">
                    {onChange ? (
                      <button type="button" aria-label={`${cat} at ${tfLabel(t)}: ${v ?? "not rated"}`} className={`${cls} border border-transparent hover:border-teal-300 transition-colors`} style={{ background: impBg(v), color: impFg(v) }}
                        onClick={() => {
                          const next = { ...impacts, [cat]: { ...vals } };
                          if (v === 3) delete next[cat][t]; else next[cat][t] = (v ?? 0) + 1;
                          onChange(next);
                        }}>{v || "–"}</button>
                    ) : <div className={cls} style={{ background: impBg(v), color: impFg(v) }}>{v || "–"}</div>}
                  </td>
                );
              })}
              <td className="px-2 py-1 text-center font-semibold text-slate-200">{hoursText(catRTO(vals))}</td>
              <td className="px-2 py-1 text-center font-semibold text-slate-200">{hoursText(catMTPD(vals))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const Tile = ({ label, children, tip }: { label: string; children: ReactNode; tip?: ReactNode }) => (
  <div className="bg-inset-2 rounded-xl p-2.5 text-center">
    <div className="text-xs text-slate-400 inline-flex items-center gap-1">{label}{tip}</div>
    <div className="text-sm font-semibold text-slate-100 mt-0.5">{children}</div>
  </div>
);

const blankProcess = (owner: string): ProcessInput => ({ title: "", desc: "", owner, location: "", frequency: "Daily", hours: "08:00–15:00", peak: "", personnel: 1, impacts: EMPTY_IMPACTS(), rpo: null, justification: "", gap: null });

/** Add or change one process: its details, the impact ratings and the figures calculated from them. */
export const ProcessEditor = ({ initial, onSave, onCancel }: { initial: ProcessInput; onSave: (p: ProcessInput) => boolean; onCancel: () => void }) => {
  const [p, setP] = useState<ProcessInput>(initial);
  const set = <K extends keyof ProcessInput>(k: K, v: ProcessInput[K]) => setP((x) => ({ ...x, [k]: v }));
  const rto = calcRTO(p.impacts), mtpd = calcMTPD(p.impacts), crit = critFromRTO(rto), tier = rtoPriority(rto);
  const needsReason = isPriority(crit);
  return (
    <Card className="p-5">
      <CardBand title={initial.no != null ? "Change the process" : "New process"} hint="Rate the impact of the process being stopped at each point in time. The recovery times are calculated from your ratings." icon={PenLine} tone="teal" />
      <div className="grid md:grid-cols-3 gap-3 mb-4">
        <Field label="Name of the process"><input value={p.title} onChange={(e) => set("title", e.target.value)} className={inputCls} /></Field>
        <Field label="Process owner"><input value={p.owner} onChange={(e) => set("owner", e.target.value)} className={inputCls} /></Field>
        <Field label="How often it runs"><select value={p.frequency} onChange={(e) => set("frequency", e.target.value)} className={selectCls}>{["Continuous", "Daily", "Weekly", "Monthly", "Quarterly", "Annually"].map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label="What the process does" className="md:col-span-3"><input value={p.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} /></Field>
        <Field label="Location"><input value={p.location} onChange={(e) => set("location", e.target.value)} className={inputCls} /></Field>
        <Field label="Working hours"><input value={p.hours} onChange={(e) => set("hours", e.target.value)} className={inputCls} /></Field>
        <Field label="Peak period"><input value={p.peak} onChange={(e) => set("peak", e.target.value)} className={inputCls} placeholder="For example: month-end" /></Field>
        <Field label="People who run it"><input type="number" min={0} value={p.personnel} onChange={(e) => set("personnel", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
        <Field label="Most data the business can afford to lose" hint="The recovery point objective. 0 means no data may be lost."><HoursInput label="Recovery point objective in hours" value={p.rpo} onChange={(v) => set("rpo", v)} /></Field>
      </div>

      <div className="text-xs font-semibold text-slate-400 mb-2">Impact if the process stops for this long. Click a cell to move it through not rated, 1, 2, 3.</div>
      <ImpactGrid impacts={p.impacts} onChange={(next) => set("impacts", next)} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
        <Tile label="Calculated recovery time" tip={<InfoTip term="Recovery time objective (RTO)" text="How quickly the process must be running again. It is the first point in time at which any impact reaches 2 (Medium)." />}>{hoursText(rto)}</Tile>
        <Tile label="Maximum tolerable period" tip={<InfoTip term="Maximum tolerable period (MTPD)" text="The longest the process can be stopped before the damage becomes unacceptable. It is the first point in time at which any impact reaches 3 (High)." />}>{hoursText(mtpd)}</Tile>
        <Tile label="Criticality" tip={<InfoTip term="Criticality" text="Follows the recovery time: 2 to 8 hours is Critical, over 8 and under 48 hours is High, 48 hours and over is Non-critical." />}><CritPill level={crit} /></Tile>
        <Tile label="Recovery priority">{tier ? <span style={{ color: tier.c }}>{tier.t}</span> : "—"}</Tile>
      </div>
      {needsReason && (
        <Field label="Why is this recovery time needed? (required for Critical and High)" className="mt-3">
          <textarea value={p.justification} onChange={(e) => set("justification", e.target.value)} rows={2} className={inputCls} />
        </Field>
      )}
      <Field label="Known weakness in recovering this process (optional)" className="mt-3"><input value={p.gap ?? ""} onChange={(e) => set("gap", e.target.value || null)} className={inputCls} /></Field>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
        <button type="button" data-cmd="saveProcess" disabled={!p.title.trim()} onClick={() => { if (onSave(p)) onCancel(); }} className={primaryBtn}>{initial.no != null ? "Save changes" : "Add the process"}</button>
      </div>
    </Card>
  );
};

/** Department Head only: set a recovery time or criticality other than the calculated one, with a written justification. */
export const OverrideForm = ({ process, onSave, onCancel }: { process: ContinuityProcess; onSave: (rto: number | undefined, crit: ProcessCriticality | undefined, justification: string) => boolean; onCancel: () => void }) => {
  const calc = calculated(process);
  const [rto, setRto] = useState<string>(process.override?.rto != null ? String(process.override.rto) : "");
  const [crit, setCrit] = useState<string>(process.override?.criticality ?? "");
  const [why, setWhy] = useState("");
  return (
    <div className="reveal rounded-xl border border-amber-800 bg-amber-950 p-3 mt-3" data-override-form>
      <div className="text-xs font-semibold text-amber-300">Change the calculated values (Department Head)</div>
      <p className="text-xs text-slate-400 mt-0.5">Calculated: back within {hoursText(calc.rto)}, {calc.criticality === "—" ? "not rated" : calc.criticality}. Your change is recorded with the values before and after, and the Risk Specialist sees it at review.</p>
      <div className="grid sm:grid-cols-2 gap-3 mt-2">
        <Field label="Recovery time objective"><select value={rto} onChange={(e) => setRto(e.target.value)} className={selectCls}><option value="">Keep the calculated time ({hoursText(calc.rto)})</option>{BIA_TF.map((t) => <option key={t} value={t}>{tfLabel(t)}</option>)}</select></Field>
        <Field label="Criticality"><select value={crit} onChange={(e) => setCrit(e.target.value)} className={selectCls}><option value="">Follow the recovery time</option><option value="Critical">Critical</option><option value="High">High</option><option value="Non-Critical">Non-critical</option></select></Field>
        <Field label="Business justification (required)" className="sm:col-span-2"><textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} className={inputCls} placeholder="Why the business needs a different value from the calculated one" /></Field>
      </div>
      <div className="flex justify-end gap-2 mt-2">
        <button type="button" onClick={onCancel} className={smallGhost}>Cancel</button>
        <button type="button" data-cmd="override" disabled={why.trim().length < 10 || (!rto && !crit)} onClick={() => { if (onSave(rto ? Number(rto) : undefined, (crit || undefined) as ProcessCriticality | undefined, why)) onCancel(); }} className={smallBtn}>Record the change</button>
      </div>
    </div>
  );
};

interface ExtractedProcess { title: string; desc?: string; frequency?: string }

/** Reads a document and proposes the department's processes. Each proposal still goes through the impact ratings. */
const ExtractCard = ({ dept, onPick }: { dept: string; onPick: (p: ExtractedProcess) => void }) => {
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<ExtractedProcess[] | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const read = async (file: File) => {
    setBusy(true); setErr(""); setFound(null); setName(file.name);
    const prompt = `You are a business continuity analyst. Read this functional or operational document for the "${dept}" department and extract the distinct business processes it performs. For each process give a short title, a one-line description, and a best-guess operating frequency (Continuous/Daily/Weekly/Monthly/Quarterly/Annually). Return ONLY JSON, no markdown: {"processes":[{"title":"...","desc":"...","frequency":"..."}]}. Limit to the 12 most important processes.`;
    try {
      const readAs = (how: "data" | "text") => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; if (how === "data") r.readAsDataURL(file); else r.readAsText(file); });
      let content: Array<Record<string, unknown>>;
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) content = [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: (await readAs("data")).split(",")[1] } }, { type: "text", text: prompt }];
      else if (file.type.startsWith("image/")) content = [{ type: "image", source: { type: "base64", media_type: file.type, data: (await readAs("data")).split(",")[1] } }, { type: "text", text: prompt }];
      else content = [{ type: "text", text: `${prompt}\n\nDOCUMENT:\n${(await readAs("text")).slice(0, 60000)}` }];
      const j = parseJSON(await callAI(content, 1500)) as { processes?: ExtractedProcess[] } | null;
      if (j && Array.isArray(j.processes) && j.processes.length) setFound(j.processes);
      else setErr("No processes could be identified in that document. Try a clearer one, or add the processes yourself.");
    } catch (e) {
      setErr((e as { code?: string })?.code === "not_configured" ? "The AI service is not connected, so documents cannot be read. Add the processes yourself for now." : "That file could not be read. Use a PDF, an image or a text file, or add the processes yourself.");
    }
    setBusy(false);
  };
  return (
    <Disclosure title="Propose processes from a document" sub="Optional: upload a procedure or function description and the AI assistant lists the processes it finds. You still rate each one." icon={<Sparkles />}>
      <label className={`rounded-xl px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${busy ? "bg-inset-2 text-slate-500" : "btn-primary text-white"}`}>
        {busy ? <><Clock size={14} className="animate-spin" /> Reading…</> : <><FileText size={14} /> Upload a document</>}
        <input type="file" accept=".pdf,.txt,.md,.csv,image/*" disabled={busy} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
      </label>
      {err && <div className="mt-3 text-xs text-rose-300 bg-rose-950 border border-rose-800 rounded-lg px-3 py-2">{err}</div>}
      {found && (
        <div className="mt-4">
          <div className="text-xs font-semibold text-slate-400 mb-2">{found.length} {found.length === 1 ? "process" : "processes"} proposed from {name}. Choose the ones to rate.</div>
          <div className="grid md:grid-cols-2 gap-2">
            {found.map((p, i) => (
              <div key={i} className="rounded-xl border border-line bg-inset p-3 flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="text-sm font-medium text-slate-100">{p.title}</div><div className="text-xs text-slate-500">{p.desc}</div></div>
                <button type="button" onClick={() => { onPick(p); setFound((x) => (x ?? []).filter((y) => y !== p)); }} className={smallBtn}><Plus size={11} className="inline" /> Rate it</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Disclosure>
  );
};

/** The processes of an analysis, with their impact ratings and calculated recovery figures. */
export const ProcessesTab = ({ a, can, run }: { a: ImpactAnalysis; can: Set<string>; run: (c: AnalysisCommand, done?: string) => boolean }) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  const [editing, setEditing] = useState<ProcessInput | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [ask, setAsk] = useState<{ no: number; what: "override" | "clear" | "remove" } | null>(null);
  const canEdit = can.has("saveProcess");
  return (
    <div className="space-y-4">
      <Disclosure title="Impact rating guide" sub="What 1 (Low), 2 (Medium) and 3 (High) mean in each impact category." icon={<BookOpen />}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-400"><th className="px-3 py-2 font-medium">Impact category</th><th className="px-3 py-2 font-medium">1 · Low</th><th className="px-3 py-2 font-medium">2 · Medium</th><th className="px-3 py-2 font-medium">3 · High</th></tr></thead>
            <tbody>
              {BIA_IMPACT_CATS.map((cat) => (
                <tr key={cat} className="border-t border-line align-top">
                  <td className="px-3 py-2 font-medium text-slate-200 whitespace-nowrap">{cat}</td>
                  {BIA_MATRIX_DEFS[cat].map((d, i) => <td key={i} className="px-3 py-2 text-slate-400" style={{ background: [SCORE_CHIP.low.bg, SCORE_CHIP.mid.bg, SCORE_CHIP.severe.bg][i] + "55" }}>{d}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>

      {canEdit && !editing && <ExtractCard dept={a.dept} onPick={(p) => setEditing({ ...blankProcess(me.name), title: p.title, desc: p.desc ?? "", frequency: p.frequency ?? "Daily" })} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MoreInfo label="How the recovery times are worked out">
          For each impact category, the recovery time objective is the first point in time at which the impact reaches 2 (Medium), and the maximum tolerable period is the first point at which it reaches 3 (High). The process takes the shortest of each across the categories. Criticality follows the recovery time: 2 to 8 hours is Critical, over 8 and under 48 hours is High, 48 hours and over is Non-critical. Only the Department Head can set a different value, with a written justification.
        </MoreInfo>
        {canEdit && !editing && <button type="button" data-cmd="addProcess" onClick={() => setEditing(blankProcess(me.name))} className={primaryBtn}><Plus size={14} /> Add a process</button>}
      </div>

      {editing && <ProcessEditor key={editing.no ?? "new"} initial={editing} onCancel={() => setEditing(null)} onSave={(p) => run({ type: "saveProcess", process: p }, p.no != null ? "Process changed." : "Process added.")} />}

      {a.processes.length === 0 && !editing && <Card className="p-6 text-sm text-slate-400">No processes yet. {canEdit ? "Add the department's processes to begin." : `${a.preparedBy} adds the department's processes.`}</Card>}

      {a.processes.map((p) => {
        const calc = calculated(p), rto = effectiveRto(p), crit = effectiveCriticality(p), tier = rtoPriority(rto);
        const named = plansFor(processId(a.id, p.no), plans);
        const shown = open === p.no;
        return (
          <Card key={p.no} className="p-5" >
            <div className="flex flex-wrap items-start justify-between gap-3" data-process={p.no}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-100">{p.no}. {p.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
                <div className="text-xs text-slate-400 mt-1">Owner: {p.owner || "—"} · {p.frequency} · {p.hours}{p.peak && p.peak !== "—" ? ` · peak ${p.peak}` : ""} · {p.personnel} {p.personnel === 1 ? "person" : "people"}</div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <CritPill level={crit} />
                {tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white" style={{ background: tier.c }}>Recovery priority: {tier.t}</span>}
                {rto != null && rto < 48 && (named.length ? <Chip tone="teal">Plan: {named.map((x) => x.id).join(", ")}</Chip> : <Chip tone="bad">No plan</Chip>)}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
              <Tile label="Must be back within">{hoursText(rto)}{p.override?.rto != null && <span className="block text-[11px] font-normal text-amber-300">set by the Department Head (calculated {hoursText(calc.rto)})</span>}</Tile>
              <Tile label="Longest tolerable outage">{hoursText(calc.mtpd)}</Tile>
              <Tile label="Data loss limit">{p.rpo == null ? "Not stated" : p.rpo === 0 ? "None" : hoursText(p.rpo)}</Tile>
              <Tile label="Criticality">{crit === "—" ? "Not rated yet" : crit === "Non-Critical" ? "Non-critical" : crit}{p.override?.criticality && <span className="block text-[11px] font-normal text-amber-300">set by the Department Head</span>}</Tile>
            </div>
            {p.justification && <div className="mt-2 text-xs text-slate-400 bg-inset rounded-lg px-3 py-2"><span className="text-slate-500">Why this recovery time: </span>{p.justification}</div>}
            {p.gap && <div className="mt-2 text-xs text-slate-300 bg-orange-950 border border-orange-800 rounded-lg px-3 py-2"><span className="font-medium">Known weakness: </span>{p.gap}</div>}
            {p.override && (
              <div className="mt-2 text-xs text-slate-300 bg-amber-950 border border-amber-800 rounded-lg px-3 py-2" data-override>
                <span className="font-semibold text-amber-300">Changed by {p.override.by}</span> on {when(p.override.at)}: {p.override.justification}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 mt-3">
              <button type="button" onClick={() => setOpen(shown ? null : p.no)} aria-expanded={shown} className={linkBtn}>{shown ? "Hide the impact ratings" : "Show the impact ratings"} <ChevronDown size={12} className={`inline transition-transform ${shown ? "rotate-180" : ""}`} /></button>
              {canEdit && <button type="button" onClick={() => setEditing({ ...p, impacts: JSON.parse(JSON.stringify(p.impacts)) as ImpactMatrix })} className={linkBtn}><PenLine size={11} className="inline" /> Change</button>}
              {can.has("removeProcess") && <button type="button" onClick={() => setAsk({ no: p.no, what: "remove" })} className={linkBtn}><Trash2 size={11} className="inline" /> Remove</button>}
              {can.has("override") && <button type="button" data-cmd="askOverride" onClick={() => setAsk({ no: p.no, what: "override" })} className={linkBtn}><UserCog size={11} className="inline" /> Change the recovery time or criticality</button>}
              {can.has("clearOverride") && p.override && <button type="button" onClick={() => setAsk({ no: p.no, what: "clear" })} className={linkBtn}>Go back to the calculated values</button>}
            </div>
            {shown && <div className="reveal mt-3"><ImpactGrid impacts={p.impacts} /></div>}
            {ask?.no === p.no && ask.what === "override" && <OverrideForm process={p} onCancel={() => setAsk(null)} onSave={(r, c, why) => run({ type: "override", no: p.no, rto: r, criticality: c, justification: why }, "Change recorded with your justification.")} />}
            {ask?.no === p.no && ask.what === "clear" && <ReasonBox label="Why go back to the calculated values?" confirm="Restore the calculated values" onCancel={() => setAsk(null)} onConfirm={(reason) => { if (run({ type: "clearOverride", no: p.no, reason }, "Calculated values restored.")) setAsk(null); }} />}
            {ask?.no === p.no && ask.what === "remove" && <ReasonBox label={`Why is “${p.title}” being removed from the analysis?`} confirm="Remove the process" onCancel={() => setAsk(null)} onConfirm={(reason) => { if (run({ type: "removeProcess", no: p.no, reason }, "Process removed.")) setAsk(null); }} />}
          </Card>
        );
      })}
    </div>
  );
};

/** Processes grouped by how quickly they must be back: the order in which they are recovered. */
export const PrioritiesTab = ({ a, onPick }: { a: ImpactAnalysis; onPick?: (no: number) => void }) => {
  const priority = priorityProcesses(a.processes);
  return (
    <Card className="p-5">
      <CardBand title="Recovery priorities" hint="Critical and high processes grouped by how quickly they must be back. This is the order in which they are recovered after a disruption." />
      <TierBoard items={priority.map((p) => ({ key: String(p.no), title: p.title, sub: effectiveCriticality(p), rto: effectiveRto(p), onClick: onPick ? () => onPick(p.no) : undefined }))} />
      <p className="text-xs text-slate-500 mt-3">Worked out from the recovery time of each process in step 1. {a.processes.length - priority.length > 0 ? `${a.processes.length - priority.length} non-critical or unrated ${a.processes.length - priority.length === 1 ? "process is" : "processes are"} not listed.` : ""} {onPick ? "Click a process to see what it depends on." : ""}</p>
    </Card>
  );
};

/** Who prepared, signed off and approved the analysis; its versions; its change history. */
export const RecordTab = ({ a }: { a: ImpactAnalysis }) => (
  <div className="space-y-4">
    <Card className="p-5">
      <CardBand title="About this analysis" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <Fact label="Department">{a.dept}</Fact>
        <Fact label="Division">{a.division}</Fact>
        <Fact label="Prepared by">{a.preparedBy}</Fact>
        <Fact label="What this version is for">{a.nature}</Fact>
        <Fact label="Started">{a.createdAt}</Fact>
        <Fact label="Sent for sign-off">{a.submittedBy ? `${a.submittedBy}, ${when(a.submittedAt)}` : "Not sent yet"}</Fact>
        <Fact label="Signed off by the Department Head">{a.headApprovedBy ? `${a.headApprovedBy}, ${when(a.headApprovedAt)}` : "Not yet"}</Fact>
        <Fact label="Next review">{a.nextReview ?? "Set when the analysis is approved (one year later)"}</Fact>
      </div>
    </Card>
    <Card className="p-5">
      <CardBand title="Versions" hint="Each approved version is kept. The newest approved version is the one in force." />
      <VersionList record={a} />
    </Card>
    <HistoryFold entries={a.history} open />
  </div>
);

type DetailStep = "processes" | "priorities" | "dependencies" | "record";
const DETAIL_STEPS: readonly StepItem<DetailStep>[] = [
  { key: "processes", n: 1, title: "Processes and impacts", hint: "Every process of the department, rated for impact over time." },
  { key: "priorities", n: 2, title: "Recovery priorities", hint: "The critical and high processes, in the order they are recovered." },
  { key: "dependencies", n: 3, title: "Dependencies and risks", hint: "For each critical process: IT services, resources and continuity risks." },
  { key: "record", title: "Versions and history", hint: "Who prepared and approved it, and every change." },
];

export const AnalysisDetail = ({ a, onBack, openRisk, risks, focus }: { a: ImpactAnalysis; onBack?: () => void; openRisk: (r: Risk) => void; risks: Risk[]; focus?: number | null }) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  const [step, setStep] = useState<DetailStep>(focus != null ? "dependencies" : "processes");
  const [pick, setPick] = useState<number | null>(focus ?? null);
  const can = analysisAllowed(a, me) as Set<string>;
  const run = (cmd: AnalysisCommand, done?: string) => say(useBcm.getState().analysisCommand(a.id, cmd), done);
  const checks = analysisChecks(a, plans);
  return (
    <div data-analysis={a.id}>
      {onBack && <button type="button" onClick={onBack} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All departments</button>}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{a.id} · version {a.version}</div><h2 className="text-lg font-semibold text-slate-100">{a.dept}: business impact analysis</h2></div>
        <div className="flex flex-wrap items-center gap-2"><StagePill stage={a.stage} returned={a.returned} inForce={a.inForce?.version} /><ReviewChip nextReview={a.nextReview} /></div>
      </div>

      <Card className="p-5 mb-4">
        <RoutePanel record={a} noun="impact analysis" steps={analysisProgress(a)} can={can} run={(cmd, done) => run(cmd, done)}>
          <Checks checks={a.stage === "Approved" ? checks.filter((c) => !c.blocking) : checks} title={a.stage === "Draft" ? "Before this can be sent" : "Before this can be signed off or approved"} />
        </RoutePanel>
      </Card>

      <StepSwitch steps={DETAIL_STEPS} active={step} onChange={setStep} />
      {step === "processes" && <ProcessesTab a={a} can={can} run={run} />}
      {step === "priorities" && <PrioritiesTab a={a} onPick={(no) => { setPick(no); setStep("dependencies"); }} />}
      {step === "dependencies" && <CriticalProcesses key={pick ?? "first"} a={a} can={can} run={run} openRisk={openRisk} risks={risks} focus={pick} />}
      {step === "record" && <RecordTab a={a} />}
    </div>
  );
};

type OrgStep = "processes" | "priorities" | "departments";
const ORG_STEPS: readonly StepItem<OrgStep>[] = [
  { key: "processes", n: 1, title: "All processes", hint: "Every process with the result of its impact analysis." },
  { key: "priorities", n: 2, title: "Priorities", hint: "Critical and high processes across departments, in recovery order." },
  { key: "departments", n: 3, title: "By department", hint: "Each department's critical processes with their IT services, resources and risks." },
];

/**
 * Business impact analysis. Someone who sees every department works in three
 * steps: all processes, their priorities, then department by department down
 * to what each critical process depends on. Someone who belongs to one
 * department opens that department's analysis directly, in the same steps.
 */
export const BIAModule = ({ deptScope, openRisk, risks }: { deptScope: string | null; openRisk: (r: Risk) => void; risks: Risk[] }) => {
  const me = useActor();
  const analyses = useBcm((s) => s.analyses);
  const plans = useBcm((s) => s.plans);
  const [selId, setSelId] = useState<string | null>(null);
  const [step, setStep] = useState<OrgStep>("processes");
  const [openDept, setOpenDept] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [form, setForm] = useState({ dept: deptScope ?? "", division: "", nature: "Initial analysis" });

  const list = analyses.filter((x) => !deptScope || x.dept === deptScope);
  const sel = analyses.find((x) => x.id === selId);
  if (sel) return <AnalysisDetail key={sel.id} a={sel} onBack={() => setSelId(null)} openRisk={openRisk} risks={risks} />;
  // One department in view: its analysis is the screen.
  if (deptScope && list.length === 1) return <AnalysisDetail key={list[0].id} a={list[0]} openRisk={openRisk} risks={risks} />;

  const free = DEPTS.filter((d) => (!deptScope || d === deptScope) && prepares(me, d) && !analyses.some((x) => x.dept === d));
  const start = () => {
    const res = useBcm.getState().startAnalysis(form);
    if (say(res, "Impact analysis started as a draft. Add the department's processes next.") && res.id) { setSelId(res.id); setStarting(false); }
  };
  const rows = processOverview(list, plans);
  const toDept = (analysisId: string, no: number | null) => { setOpenDept(analysisId); setFocus(no); setStep("departments"); };
  const missing = deptScope ? [] : DEPTS.filter((d) => !analyses.some((x) => x.dept === d));
  return (
    <div className="space-y-4" data-bia-org>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>Work through the three steps: {rows.length} {rows.length === 1 ? "process" : "processes"} in {list.length} impact {list.length === 1 ? "analysis" : "analyses"}{deptScope ? ` for ${deptScope}` : " across the organization"}.</StartHere>
        {free.length > 0 && <button type="button" data-cmd="startAnalysis" onClick={() => { setForm((f) => ({ ...f, dept: deptScope ?? free[0] })); setStarting((v) => !v); }} className={primaryBtn}><Plus size={14} /> Start an impact analysis</button>}
      </div>

      {starting && (
        <Card className="p-5">
          <CardBand title="Start an impact analysis" hint="It starts as a draft in your name. You add the processes, then send it to the Department Head to sign off." />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Department"><select value={form.dept} onChange={(e) => setForm((f) => ({ ...f, dept: e.target.value }))} className={selectCls}>{free.map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field label="Division"><input value={form.division} onChange={(e) => setForm((f) => ({ ...f, division: e.target.value }))} className={inputCls} placeholder="For example: Corporate Services" /></Field>
            <Field label="What this analysis is for"><input value={form.nature} onChange={(e) => setForm((f) => ({ ...f, nature: e.target.value }))} className={inputCls} /></Field>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setStarting(false)} className={ghostBtn}>Cancel</button>
            <button type="button" onClick={start} disabled={!form.dept} className={primaryBtn}>Start the draft</button>
          </div>
        </Card>
      )}

      {deptScope && !list.length && <Card className="p-6 text-sm text-slate-400">No impact analysis for {deptScope} yet. {free.length ? "Start one to list the department's processes and rate their impact." : "The department's Champion or Head starts it."}</Card>}
      {(!deptScope || list.length > 0) && <StepSwitch steps={ORG_STEPS} active={step} onChange={setStep} />}

      {step === "processes" && list.length > 0 && <AllProcesses rows={rows} showDept={!deptScope} onOpen={(r) => toDept(r.analysisId, isPriority(r.criticality) ? r.no : null)} />}

      {step === "priorities" && (
        <Card className="p-5">
          <CardBand title="Recovery priorities across the organization" hint="Critical and high processes from every department, grouped by how quickly they must be back. Click one to open it in its department." tip={<InfoTip term="Recovery priority" text="Platinum: back within 2 hours. Gold: within 4 hours. Silver: within 8 hours. Bronze: over 8 hours. The tier follows the recovery time objective of the process." />} />
          <TierBoard items={rows.filter((r) => isPriority(r.criticality)).sort(byRecoveryOrder).map((r) => ({ key: r.id, title: r.title, sub: `${r.dept} · ${r.criticality}${r.analysisApproved ? "" : " · not approved yet"}`, rto: r.rto, onClick: () => toDept(r.analysisId, r.no) }))} />
        </Card>
      )}

      {step === "departments" && (
        <>
          <DepartmentsView analyses={list} openId={openDept} setOpenId={(id) => { setOpenDept(id); setFocus(null); }} focus={focus} onRecord={setSelId} openRisk={openRisk} risks={risks} />
          {missing.length > 0 && <p className="text-xs text-slate-500">No impact analysis yet for: {missing.join(", ")}.</p>}
        </>
      )}
    </div>
  );
};
