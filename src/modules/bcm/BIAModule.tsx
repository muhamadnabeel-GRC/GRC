"use client";
import { useState, type ReactNode } from "react";
import { BookOpen, Building2, ChevronDown, ChevronRight, List, ListOrdered, PenLine, Plus, RefreshCw, UserCog } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure, StartHere } from "@/components/ui/Reveal";
import { DEPTS } from "@/data/org";
import {
  analysisAllowed, analysisChecks, analysisProgress, byRecoveryOrder, calculated, captureProgress, effectiveCriticality, effectiveRto, isAssessed, isPriority, plansFor, prepares, priorityProcesses, processId, processLinks, processOverview, waitingOn,
  type AnalysisCommand, type ProcessInput,
} from "@/lib/continuity";
import { annualBia } from "@/lib/annual";
import { divisionOfDept, divisionsOf } from "@/lib/settings";
import { dayText } from "@/lib/competence";
import { BIA_IMPACT_CATS, BIA_MATRIX_DEFS, BIA_TF, calcMTPD, calcRTO, catMTPD, catRTO, critFromRTO, rtoPriority, tfLabel } from "@/lib/methodology";
import { CaptureTab, NextStep, StepGuide } from "@/modules/bcm/BIACapture";
import { AllProcesses, CriticalProcesses, DepartmentsView, StepSwitch, TierBoard, type StepItem } from "@/modules/bcm/BIAViews";
import { Checks, Chip, CritPill, Fact, Field, HistoryFold, HoursInput, ReasonBox, ReviewChip, RoutePanel, StagePill, VersionList, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, say, selectCls, smallBtn, smallGhost, useActor, when } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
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

/** Step 2 form: rate the impact of one captured process stopping, over time. The recovery figures are calculated from the ratings. */
export const ImpactEditor = ({ initial, onSave, onCancel }: { initial: ProcessInput; onSave: (p: ProcessInput) => boolean; onCancel: () => void }) => {
  const [p, setP] = useState<ProcessInput>(initial);
  const set = <K extends keyof ProcessInput>(k: K, v: ProcessInput[K]) => setP((x) => ({ ...x, [k]: v }));
  const rto = calcRTO(p.impacts), mtpd = calcMTPD(p.impacts), crit = critFromRTO(rto), tier = rtoPriority(rto);
  const needsReason = isPriority(crit);
  return (
    <div data-impact-editor className="reveal rounded-xl border border-teal-400/40 bg-teal-500/[0.04] p-4 mt-3">
      <div className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1">If this process stops, how bad is it after each length of time? <InfoTip term="How to rate" text="For each impact category, click the cell under each time to move it through not rated, 1 (Low), 2 (Medium) and 3 (High). Use the impact rating guide above for what each level means. Leave a category empty where it does not apply." /></div>
      <div className="text-[11px] text-slate-500 mb-2">Click a cell to move it through not rated, 1, 2, 3.</div>
      <ImpactGrid impacts={p.impacts} onChange={(next) => set("impacts", next)} />

      <div className="text-xs font-semibold text-slate-400 mt-4 mb-1.5">Calculated from your ratings</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Tile label="Calculated recovery time" tip={<InfoTip term="Recovery time objective (RTO)" text="How quickly the process must be running again. It is the first point in time at which any impact reaches 2 (Medium)." />}>{hoursText(rto)}</Tile>
        <Tile label="Maximum tolerable period" tip={<InfoTip term="Maximum tolerable period (MTPD)" text="The longest the process can be stopped before the damage becomes unacceptable. It is the first point in time at which any impact reaches 3 (High)." />}>{hoursText(mtpd)}</Tile>
        <Tile label="Criticality" tip={<InfoTip term="Criticality" text="Follows the recovery time: 2 to 8 hours is Critical, over 8 and under 48 hours is High, 48 hours and over is Non-critical." />}><CritPill level={crit} /></Tile>
        <Tile label="Recovery priority">{tier ? <span style={{ color: tier.c }}>{tier.t}</span> : "—"}</Tile>
      </div>
      {needsReason && (
        <Field label="Recovery time justification (required for Critical and High)" className="mt-3">
          <textarea value={p.justification} onChange={(e) => set("justification", e.target.value)} rows={2} className={inputCls} placeholder="Why the process must be back this quickly" />
        </Field>
      )}
      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <Field label="Most data the business can afford to lose" hint="The recovery point objective. 0 means no data may be lost."><HoursInput label="Recovery point objective in hours" value={p.rpo} onChange={(v) => set("rpo", v)} /></Field>
        <Field label="Known weakness in recovering this process (optional)"><input value={p.gap ?? ""} onChange={(e) => set("gap", e.target.value || null)} className={inputCls} /></Field>
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
        <button type="button" data-cmd="saveImpact" onClick={() => { if (onSave(p)) onCancel(); }} className={primaryBtn}>Save the assessment</button>
      </div>
    </div>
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

/** Step 2: the impact of each captured process stopping, and the recovery figures calculated from the ratings. */
export const AssessTab = ({ a, can, run, focus, onCapture, onNext }: { a: ImpactAnalysis; can: Set<string>; run: (c: AnalysisCommand, done?: string) => boolean; focus?: number | null; onCapture: () => void; onNext: () => void }) => {
  const plans = useBcm((s) => s.plans);
  const canEdit = can.has("saveProcess");
  const [editing, setEditing] = useState<number | null>(focus != null && canEdit ? focus : null);
  const [open, setOpen] = useState<number | null>(null);
  const [ask, setAsk] = useState<{ no: number; what: "override" | "clear" } | null>(null);
  const todo = a.processes.filter((p) => !isAssessed(p));
  const priority = priorityProcesses(a.processes).length;
  return (
    <div className="space-y-4" data-assess>
      <StepGuide
        more={<MoreInfo label="How the recovery times are worked out">
          For each impact category, the recovery time objective is the first point in time at which the impact reaches 2 (Medium), and the maximum tolerable period is the first point at which it reaches 3 (High). The process takes the shortest of each across the categories. Criticality follows the recovery time: 2 to 8 hours is Critical, over 8 and under 48 hours is High, 48 hours and over is Non-critical. Only the Department Head can set a different value, with a written justification.
        </MoreInfo>}>
        {canEdit
          ? <>For each process captured in step 1, rate how bad it would be if it stopped for 2 hours, 4 hours, and so on up to one week. The recovery time and criticality are calculated for you.</>
          : <>Each process was rated for the impact of it stopping over time. The recovery time and criticality are calculated from those ratings.</>}
      </StepGuide>

      {a.processes.length === 0 && (
        <Card className="p-6 text-sm text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <span>Nothing to assess yet: the processes are captured first, in step 1.</span>
          <button type="button" onClick={onCapture} className={ghostBtn}><ChevronRight size={14} className="rotate-180" /> Go to step 1</button>
        </Card>
      )}

      {a.processes.length > 0 && (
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
      )}

      {a.processes.map((p) => {
        const calc = calculated(p), rto = effectiveRto(p), crit = effectiveCriticality(p), tier = rtoPriority(rto);
        const named = plansFor(processId(a.id, p.no), plans);
        const shown = open === p.no, done = isAssessed(p), inEdit = editing === p.no;
        return (
          <Card key={p.no} className="p-5" >
            <div className="flex flex-wrap items-start justify-between gap-3" data-process={p.no}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-100">{p.no}. {p.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
                <div className="text-xs text-slate-400 mt-1"><span className="text-slate-500">Business as usual: </span>{[p.unit, p.location, p.frequency, p.hours, p.peak && p.peak !== "—" ? `peak ${p.peak}` : "", `${p.personnel} ${p.personnel === 1 ? "person" : "people"}`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {done ? <CritPill level={crit} /> : <Chip tone="warn">Not assessed yet</Chip>}
                {tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white" style={{ background: tier.c }}>Recovery priority: {tier.t}</span>}
                {rto != null && rto < 48 && (named.length ? <Chip tone="teal">Plan: {named.map((x) => x.id).join(", ")}</Chip> : <Chip tone="bad">No plan</Chip>)}
              </div>
            </div>

            {inEdit ? (
              <ImpactEditor initial={{ ...p, impacts: JSON.parse(JSON.stringify(p.impacts)) as ImpactMatrix }} onCancel={() => setEditing(null)}
                onSave={(next) => run({ type: "saveProcess", process: next }, done ? "Assessment changed." : "Impact assessed. The recovery time and criticality are calculated.")} />
            ) : !done ? (
              <div data-not-assessed className="mt-3 rounded-xl border border-amber-800 bg-amber-950 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-slate-200">The impact of this process stopping has not been rated yet, so it has no recovery time or criticality.</span>
                {canEdit ? <button type="button" data-cmd="assess" onClick={() => setEditing(p.no)} className={primaryBtn}><PenLine size={14} /> Assess the impact</button> : <span className="text-xs text-slate-400">{a.preparedBy} rates it while the analysis is a draft.</span>}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
                  <Tile label="Must be back within">{hoursText(rto)}{p.override?.rto != null && <span className="block text-[11px] font-normal text-amber-300">set by the Department Head (calculated {hoursText(calc.rto)})</span>}</Tile>
                  <Tile label="Longest tolerable outage">{hoursText(calc.mtpd)}</Tile>
                  <Tile label="Data loss limit">{p.rpo == null ? "Not stated" : p.rpo === 0 ? "None" : hoursText(p.rpo)}</Tile>
                  <Tile label="Criticality">{crit === "—" ? "Not rated yet" : crit === "Non-Critical" ? "Non-critical" : crit}{p.override?.criticality && <span className="block text-[11px] font-normal text-amber-300">set by the Department Head</span>}</Tile>
                </div>
                {p.justification && <div className="mt-2 text-xs text-slate-400 bg-inset rounded-lg px-3 py-2"><span className="text-slate-500">Recovery time justification: </span>{p.justification}</div>}
                {p.gap && <div className="mt-2 text-xs text-slate-300 bg-orange-950 border border-orange-800 rounded-lg px-3 py-2"><span className="font-medium">Known weakness: </span>{p.gap}</div>}
                {p.override && (
                  <div className="mt-2 text-xs text-slate-300 bg-amber-950 border border-amber-800 rounded-lg px-3 py-2" data-override>
                    <span className="font-semibold text-amber-300">Changed by {p.override.by}</span> on {when(p.override.at)}: {p.override.justification}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3 mt-3">
                  <button type="button" onClick={() => setOpen(shown ? null : p.no)} aria-expanded={shown} className={linkBtn}>{shown ? "Hide the impact ratings" : "Show the impact ratings"} <ChevronDown size={12} className={`inline transition-transform ${shown ? "rotate-180" : ""}`} /></button>
                  {canEdit && <button type="button" data-cmd="reassess" onClick={() => setEditing(p.no)} className={linkBtn}><PenLine size={11} className="inline" /> Change the ratings</button>}
                  {can.has("override") && <button type="button" data-cmd="askOverride" onClick={() => setAsk({ no: p.no, what: "override" })} className={linkBtn}><UserCog size={11} className="inline" /> Change the recovery time or criticality</button>}
                  {can.has("clearOverride") && p.override && <button type="button" onClick={() => setAsk({ no: p.no, what: "clear" })} className={linkBtn}>Go back to the calculated values</button>}
                </div>
                {shown && <div className="reveal mt-3"><ImpactGrid impacts={p.impacts} /></div>}
                {ask?.no === p.no && ask.what === "override" && <OverrideForm process={p} onCancel={() => setAsk(null)} onSave={(r, c, why) => run({ type: "override", no: p.no, rto: r, criticality: c, justification: why }, "Change recorded with your justification.")} />}
                {ask?.no === p.no && ask.what === "clear" && <ReasonBox label="Why go back to the calculated values?" confirm="Restore the calculated values" onCancel={() => setAsk(null)} onConfirm={(reason) => { if (run({ type: "clearOverride", no: p.no, reason }, "Calculated values restored.")) setAsk(null); }} />}
              </>
            )}
          </Card>
        );
      })}

      {a.processes.length > 0 && (
        <NextStep warn={todo.length > 0}
          note={todo.length ? `${todo.length} of ${a.processes.length} ${a.processes.length === 1 ? "process is" : "processes are"} not assessed yet.` : `All ${a.processes.length} assessed: ${priority} critical or high, which go on to recovery priorities and dependencies.`}
          label="Next: step 3, recovery priorities" onNext={onNext} />
      )}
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
      <p className="text-xs text-slate-500 mt-3">Worked out from the recovery time of each process assessed in step 2. {a.processes.length - priority.length > 0 ? `${a.processes.length - priority.length} non-critical or unrated ${a.processes.length - priority.length === 1 ? "process is" : "processes are"} not listed.` : ""} {onPick ? "Click a process to see what it depends on." : ""}</p>
    </Card>
  );
};

/** Who prepared, signed off and approved the analysis; its versions; its change history. */
export const RecordTab = ({ a }: { a: ImpactAnalysis }) => (
  <div className="space-y-4">
    <Card className="p-5">
      <CardBand title="Document control" hint="Which department the analysis is for, who updated it and why, and who approved it." />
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

/** Where this department's analysis stands in the running year. */
const CycleNote = ({ a }: { a: ImpactAnalysis }) => {
  const today = new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const c = annualBia([a], a.dept, year, today);
  return <span data-cycle-note><Chip tone={CYCLE_TONE[c.tone]} title={c.detail}>{year} cycle: {c.text.toLowerCase()}{c.when ? ` · ${c.whenLabel?.toLowerCase()} ${dayText(c.when)}` : ""}</Chip></span>;
};

type DetailStep = "capture" | "assess" | "priorities" | "dependencies" | "record";

/** The steps of one analysis, in the order of the impact analysis workbook, each with how far it has got. */
const detailSteps = (a: ImpactAnalysis): StepItem<DetailStep>[] => {
  const prog = captureProgress(a);
  const priority = priorityProcesses(a.processes);
  const withDeps = priority.filter((p) => { const l = processLinks(a, p); return l.it.length + l.res.length > 0; }).length;
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  return [
    { key: "capture", n: 1, title: "Capture the processes", hint: "What the department does, and how each process runs on a normal day.", status: prog.captured ? `${n(prog.captured, "process", "processes")} captured` : "Start here", done: prog.captured > 0 && prog.bauIncomplete === 0 },
    { key: "assess", n: 2, title: "Assess the impact", hint: "Rate what happens if each process stops. Recovery time and criticality are calculated.", status: prog.captured ? `${prog.assessed} of ${prog.captured} assessed` : "After step 1", done: prog.captured > 0 && prog.assessed === prog.captured },
    { key: "priorities", n: 3, title: "Recovery priorities", hint: "The critical and high processes, in the order they are recovered.", status: prog.assessed ? `${priority.length} critical or high` : "After step 2", done: prog.assessed > 0 && prog.assessed === prog.captured },
    { key: "dependencies", n: 4, title: "Dependencies and risks", hint: "For each critical process: IT services, resources and continuity risks.", status: priority.length ? `${withDeps} of ${priority.length} with dependencies` : "After step 3", done: priority.length > 0 && withDeps === priority.length },
    { key: "record", title: "Document control", hint: "Who prepared and approved it, versions and every change." },
  ];
};

export const AnalysisDetail = ({ a, onBack, openRisk, risks, focus, startAt, autoAdd = false }: { a: ImpactAnalysis; onBack?: () => void; openRisk: (r: Risk) => void; risks: Risk[]; focus?: number | null; startAt?: DetailStep; autoAdd?: boolean }) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  const [step, setStep] = useState<DetailStep>(startAt ?? (focus != null ? "dependencies" : "capture"));
  const [pick, setPick] = useState<number | null>(focus ?? null);
  const [assess, setAssess] = useState<number | null>(null);
  const can = analysisAllowed(a, me) as Set<string>;
  const run = (cmd: AnalysisCommand, done?: string) => say(useBcm.getState().analysisCommand(a.id, cmd), done);
  const checks = analysisChecks(a, plans);
  return (
    <div data-analysis={a.id}>
      {onBack && <button type="button" onClick={onBack} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All departments</button>}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{a.id} · version {a.version}</div><h2 className="text-lg font-semibold text-slate-100">{a.dept}: business impact analysis</h2></div>
        <div className="flex flex-wrap items-center gap-2"><CycleNote a={a} /><StagePill stage={a.stage} returned={a.returned} inForce={a.inForce?.version} /><ReviewChip nextReview={a.nextReview} /></div>
      </div>

      <Card className="p-5 mb-4">
        <RoutePanel record={a} noun="impact analysis" steps={analysisProgress(a)} can={can} run={(cmd, done) => run(cmd, done)}>
          <Checks checks={a.stage === "Approved" ? checks.filter((c) => !c.blocking) : checks} title={a.stage === "Draft" ? "Before this can be sent" : "Before this can be signed off or approved"} />
        </RoutePanel>
      </Card>

      <StepSwitch steps={detailSteps(a)} active={step} onChange={(k) => { setAssess(null); setStep(k); }} />
      {step === "capture" && <CaptureTab a={a} can={can} run={run} autoAdd={autoAdd} onAssess={(no) => { setAssess(no ?? null); setStep("assess"); }} />}
      {step === "assess" && <AssessTab key={assess ?? "all"} a={a} can={can} run={run} focus={assess} onCapture={() => setStep("capture")} onNext={() => setStep("priorities")} />}
      {step === "priorities" && <PrioritiesTab a={a} onPick={(no) => { setPick(no); setStep("dependencies"); }} />}
      {step === "dependencies" && <CriticalProcesses key={pick ?? "first"} a={a} can={can} run={run} openRisk={openRisk} risks={risks} focus={pick} />}
      {step === "record" && <RecordTab a={a} />}
    </div>
  );
};

/** What an update to an existing analysis is usually for. The choice becomes the stated purpose of the new version. */
const UPDATE_REASONS = ["Add a process that was missed", "Yearly review", "A process, system or team has changed"] as const;

/**
 * Update an analysis that already exists. An analysis is one record per
 * department, reviewed every year: a draft is simply opened, an approved one
 * gets a new version while the approved version stays in force.
 */
const UpdateAnalysis = ({ list, onOpen, onCancel }: { list: ImpactAnalysis[]; onOpen: (id: string) => void; onCancel: () => void }) => {
  const me = useActor();
  const [id, setId] = useState(list.length === 1 ? list[0].id : "");
  const [reason, setReason] = useState<string>(UPDATE_REASONS[0]);
  const [other, setOther] = useState("");
  const a = list.find((x) => x.id === id);
  const can = a ? (analysisAllowed(a, me) as Set<string>) : new Set<string>();
  const why = reason === "Other" ? other.trim() : reason;
  const revise = () => { if (a && say(useBcm.getState().analysisCommand(a.id, { type: "revise", reason: why }), `Version ${a.version + 1} of the ${a.dept} analysis opened as a draft. Version ${a.version} stays in force until the new one is approved.`)) onOpen(a.id); };
  return (
    <Card className="p-5">
      <div data-update-analysis>
        <CardBand title="Update an impact analysis" icon={RefreshCw} tone="teal" right={<button type="button" onClick={onCancel} className={linkBtn}>Cancel</button>}
          hint="Each department has one impact analysis, reviewed every year. Update it to add a process that was missed or to record a change."
          tip={<InfoTip term="Updating an analysis" text="A draft is opened and changed directly. An approved analysis is not changed in place: a new version is opened as a draft, the approved version stays in force, and the new one goes to the Department Head and the Risk Specialist again. Every change is kept in the history." />} />
        <div className="text-xs font-semibold text-slate-300 mb-1.5">1 · Which department&apos;s analysis?</div>
        <div className="flex flex-wrap items-center gap-3">
          <select data-update-pick value={id} onChange={(e) => setId(e.target.value)} aria-label="Department" className={`${selectCls} !mt-0 max-w-sm`}>
            <option value="">Choose a department</option>
            {[...list].sort((x, y) => x.dept.localeCompare(y.dept)).map((x) => <option key={x.id} value={x.id}>{x.dept}</option>)}
          </select>
          {a && <span className="text-xs text-slate-400" data-update-picked>{a.id} · {a.stage} · version {a.version} · {a.processes.length} {a.processes.length === 1 ? "process" : "processes"}</span>}
        </div>

        {a && a.stage === "Draft" && can.has("saveProcess") && (
          <div className="reveal mt-4 rounded-xl bg-inset px-3 py-2.5 flex flex-wrap items-center justify-between gap-3" data-update-next="draft">
            <span className="text-sm text-slate-200">This analysis is a draft (version {a.version}), so it can be changed straight away.</span>
            <button type="button" data-cmd="openDraft" onClick={() => onOpen(a.id)} className={primaryBtn}><Plus size={14} /> Open it and add a process</button>
          </div>
        )}
        {a && a.stage === "Approved" && can.has("revise") && (
          <div className="reveal mt-4" data-update-next="revise">
            <div className="text-xs font-semibold text-slate-300 mb-1.5">2 · What is the update for?</div>
            <div className="flex flex-wrap gap-2">
              {[...UPDATE_REASONS, "Other"].map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${reason === r ? "border-teal-400/70 bg-teal-500/[0.09] text-slate-100" : "border-line text-slate-300 hover:border-slate-500"}`}>{r}</button>)}
            </div>
            {reason === "Other" && <input autoFocus value={other} onChange={(e) => setOther(e.target.value)} className={`${inputCls} mt-2`} placeholder="What the update is for" />}
            <div className="mt-3 rounded-xl bg-inset px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-slate-200">Version {a.version} is approved and stays in force. Your update opens as version {a.version + 1}, a draft, and is approved again when you send it.</span>
              <button type="button" data-cmd="reviseAnalysis" disabled={!why} onClick={revise} className={primaryBtn}><RefreshCw size={14} /> Open version {a.version + 1} for the update</button>
            </div>
          </div>
        )}
        {a && !((a.stage === "Draft" && can.has("saveProcess")) || (a.stage === "Approved" && can.has("revise"))) && (
          <div className="reveal mt-4 rounded-xl bg-inset px-3 py-2.5 flex flex-wrap items-center justify-between gap-3" data-update-next="locked">
            <span className="text-sm text-slate-200">
              {a.stage === "Draft" || a.stage === "Approved"
                ? `The ${a.dept} analysis is updated by the department's Risk / BCM Champion or Head, or by the Risk Specialist.`
                : `The ${a.dept} analysis is waiting for ${waitingOn(a)}, so it cannot be changed now. It can be updated once it is approved, or sooner if it is sent back to draft.`}
            </span>
            <button type="button" onClick={() => onOpen(a.id)} className={ghostBtn}>Open it to view</button>
          </div>
        )}
      </div>
    </Card>
  );
};

const CYCLE_TONE = { ok: "ok", warn: "warn", bad: "bad", muted: "muted" } as const;

/** This year's impact analysis for every department: done, in progress, due or not started. One analysis per department per year. */
const AnnualBiaStrip = ({ analyses, depts, onOpen }: { analyses: ImpactAnalysis[]; depts: string[]; onOpen: (id: string) => void }) => {
  const today = new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const URGENCY = ["Overdue", "Due", "In progress", "Not started", "Completed"];
  const cells = depts.map((dept) => ({ dept, a: analyses.find((x) => x.dept === dept), c: annualBia(analyses, dept, year, today) }))
    .sort((x, y) => URGENCY.indexOf(x.c.state) - URGENCY.indexOf(y.c.state));
  const done = cells.filter((x) => x.c.state === "Completed").length;
  const [all, setAll] = useState(false);
  const FOLD = 8;
  const shown = all || cells.length <= FOLD ? cells : cells.slice(0, FOLD);
  return (
    <Card className="p-5" data-annual-bia={year}>
        <CardBand title={cells.length === 1 ? `${year} cycle: ${done ? "approved this year" : "not yet approved this year"}` : `${year} cycle: ${done} of ${cells.length} departments approved this year`} pad={5}
          hint="Each department has one impact analysis, reviewed and approved again every year."
          tip={<InfoTip term="Yearly cycle" text="The standards ask for the impact analysis to be reviewed at least once a year, or sooner after a major change. A department is completed for the year once a version is approved in that year. Until then the last approved version stays in force. The same yearly view for the risk register, the champions and training is under Governance, Programme status." />} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {shown.map(({ dept, a, c }) => (
            <button key={dept} type="button" data-annual-dept={dept} disabled={!a} title={c.detail} onClick={() => a && onOpen(a.id)}
              className={`text-left rounded-xl border border-line px-3 py-2 transition-colors ${a ? "hover:border-slate-500" : "cursor-default"}`}>
              <div className="text-sm font-medium text-slate-100">{dept}</div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1"><Chip tone={CYCLE_TONE[c.tone]}>{c.text}</Chip>{c.when && <span className="text-[11px] text-slate-500">{c.whenLabel} {dayText(c.when)}</span>}</div>
            </button>
          ))}
        </div>
        {cells.length > FOLD && <button type="button" data-cmd="allDepts" onClick={() => setAll((v) => !v)} className={`${linkBtn} mt-3`}>{all ? "Show fewer" : `Show all ${cells.length} departments`}</button>}
    </Card>
  );
};

type OrgStep = "processes" | "priorities" | "departments";
const ORG_STEPS: readonly StepItem<OrgStep>[] = [
  { key: "processes", icon: List, title: "All processes", hint: "Every process captured, with the result of its impact assessment." },
  { key: "priorities", icon: ListOrdered, title: "Priorities", hint: "Critical and high processes across departments, in recovery order." },
  { key: "departments", icon: Building2, title: "By department", hint: "Each department's critical processes with their IT services, resources and risks." },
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
  const [updating, setUpdating] = useState(false);
  const [toCapture, setToCapture] = useState(false);
  const divisions = divisionsOf(useGrc((s) => s.settings));
  /** The department's division on the chart, when it is still on the list. */
  const divisionFor = (dept: string) => { const d = divisionOfDept(dept); return d && divisions.includes(d) ? d : ""; };
  const [form, setForm] = useState({ dept: deptScope ?? "", division: "", nature: "Initial analysis" });

  const list = analyses.filter((x) => !deptScope || x.dept === deptScope);
  const sel = analyses.find((x) => x.id === selId);
  if (sel) return <AnalysisDetail key={sel.id} a={sel} onBack={() => { setSelId(null); setToCapture(false); }} openRisk={openRisk} risks={risks} startAt={toCapture ? "capture" : undefined} autoAdd={toCapture} />;
  // One department in view: its analysis is the screen.
  if (deptScope && list.length === 1) return <AnalysisDetail key={list[0].id} a={list[0]} openRisk={openRisk} risks={risks} />;

  const free = DEPTS.filter((d) => (!deptScope || d === deptScope) && prepares(me, d) && !analyses.some((x) => x.dept === d));
  const start = () => {
    const res = useBcm.getState().startAnalysis(form);
    if (say(res, "Impact analysis started as a draft. Capture the department's processes next.") && res.id) { setToCapture(true); setSelId(res.id); setStarting(false); }
  };
  const rows = processOverview(list, plans);
  const toDept = (analysisId: string, no: number | null) => { setOpenDept(analysisId); setFocus(no); setStep("departments"); };
  const missing = deptScope ? [] : DEPTS.filter((d) => !analyses.some((x) => x.dept === d));
  return (
    <div className="space-y-4" data-bia-org>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>Three views of the same analyses: {rows.length} {rows.length === 1 ? "process" : "processes"} in {list.length} impact {list.length === 1 ? "analysis" : "analyses"}{deptScope ? ` for ${deptScope}` : " across the organization"}.</StartHere>
        <div className="flex flex-wrap items-center gap-2">
          {list.length > 0 && <button type="button" data-cmd="updateAnalysis" onClick={() => { setStarting(false); setUpdating((v) => !v); }} className={ghostBtn}><RefreshCw size={14} /> Update an impact analysis</button>}
          {free.length > 0 && <button type="button" data-cmd="startAnalysis" onClick={() => { setUpdating(false); setForm((f) => ({ ...f, dept: deptScope ?? free[0], division: divisionFor(deptScope ?? free[0]) })); setStarting((v) => !v); }} className={primaryBtn}><Plus size={14} /> Start an impact analysis</button>}
        </div>
      </div>

      {updating && <UpdateAnalysis list={list} onCancel={() => setUpdating(false)} onOpen={(id) => { setToCapture(true); setSelId(id); setUpdating(false); }} />}

      {starting && (
        <Card className="p-5">
          <CardBand title="Start an impact analysis" hint="For a department that has none yet. It starts as a draft in your name: you capture the processes, assess them, then send it to the Department Head to sign off." />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Department"><select data-field="dept" value={form.dept} onChange={(e) => setForm((f) => ({ ...f, dept: e.target.value, division: divisionFor(e.target.value) }))} className={selectCls}>{free.map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field label="Division">
              <select data-field="division" value={form.division} onChange={(e) => setForm((f) => ({ ...f, division: e.target.value }))} className={selectCls}>
                <option value="">Choose a division</option>
                {divisions.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="What this analysis is for"><input value={form.nature} onChange={(e) => setForm((f) => ({ ...f, nature: e.target.value }))} className={inputCls} /></Field>
          </div>
          <p className="text-[11px] text-slate-500 mt-2" data-division-note>The division is chosen from one list so it is always written the same way. If yours is missing, the Risk Specialist adds it under Administration, Divisions &amp; departments.</p>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setStarting(false)} className={ghostBtn}>Cancel</button>
            <button type="button" onClick={start} disabled={!form.dept} className={primaryBtn}>Start the draft</button>
          </div>
        </Card>
      )}

      {!starting && !updating && <AnnualBiaStrip analyses={list} depts={deptScope ? [deptScope] : DEPTS} onOpen={(id) => setSelId(id)} />}

      {deptScope && !list.length && <Card className="p-6 text-sm text-slate-400">No impact analysis for {deptScope} yet. {free.length ? "Start one to capture the department's processes and assess their impact." : "The department's Champion or Head starts it."}</Card>}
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
