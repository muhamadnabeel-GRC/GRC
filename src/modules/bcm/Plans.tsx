"use client";
import { useState } from "react";
import { ChevronRight, PenLine, Plus, Siren, Trash2, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { StartHere } from "@/components/ui/Reveal";
import {
  authorisersFor, exerciseOutcome, isCommittee, isHeadOf, isSpecialist, minutesText, planAllowed, planInForce, planProblems, planProgress, planRto, planStepMinutes, planTimeWarning, prepares, processRows, waitingOn,
  type Check, type PlanPatch, type RouteCommand,
} from "@/lib/continuity";
import { Checks, Chip, CritPill, Fact, Field, HistoryFold, ReviewChip, RoutePanel, StagePill, VersionList, ghostBtn, hoursText, inputCls, linkBtn, nowLocal, primaryBtn, say, selectCls, useActor, when } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import type { ContinuityPlan, InvocationStatus, PlanStep, Risk } from "@/types/domain";

/** A plan is in use from the moment an invocation is recorded until it is stood down. */
const inUse = (status: InvocationStatus) => status === "Awaiting authorisation" || status === "Invoked";
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

interface PlanForm {
  title: string;
  covers: string[];
  invokers: string;
  team: string;
  scenarios: string;
  steps: PlanStep[];
  riskId: string;
}
const toForm = (p: ContinuityPlan): PlanForm => ({ title: p.title, covers: p.covers, invokers: p.invokers.join("\n"), team: p.team.join("\n"), scenarios: p.scenarios.join("\n"), steps: p.steps.map((s) => ({ ...s })), riskId: p.riskId ?? "" });
const toPatch = (f: PlanForm): PlanPatch => ({ title: f.title, covers: f.covers, invokers: lines(f.invokers), team: lines(f.team), scenarios: lines(f.scenarios), steps: f.steps, riskId: f.riskId || null });

/** The form a draft plan is written in. Only what is typed here lives outside the store. */
export const PlanEditor = ({ plan, risks, onDone }: { plan: ContinuityPlan; risks: Risk[]; onDone: () => void }) => {
  const analyses = useBcm((s) => s.analyses);
  const [f, setF] = useState<PlanForm>(() => toForm(plan));
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const procs = processRows(analyses).filter((r) => r.analysisId === plan.analysisId);
  const rto = planRto({ covers: f.covers }, analyses);
  const total = planStepMinutes(f);
  const warning = planTimeWarning(f, rto);
  const step = (i: number, patch: Partial<PlanStep>) => set("steps", f.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const deptRisks = risks.filter((r) => r.dept === plan.dept);
  const save = () => {
    if (say(useBcm.getState().planCommand(plan.id, { type: "edit", patch: toPatch(f) }), "Plan saved. The change is in the plan's history.")) onDone();
  };
  return (
    <Card className="p-5">
      <CardBand title="Write the plan" hint="Saved to the draft. Nothing is approved until the Department Head and the Risk Specialist have both signed." icon={PenLine} />
      <div className="grid md:grid-cols-2 gap-3" data-plan-editor>
        <Field label="Name of the plan" className="md:col-span-2"><input value={f.title} onChange={(e) => set("title", e.target.value)} className={inputCls} /></Field>
        <Field label="Processes this plan recovers" className="md:col-span-2" hint={rto != null ? `The plan has to recover within ${hoursText(rto)}: the shortest recovery time among the processes chosen.` : "Choose at least one process."}>
          <div className="flex flex-wrap gap-2 mt-1">
            {procs.map((r) => {
              const on = f.covers.includes(r.id);
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => set("covers", on ? f.covers.filter((x) => x !== r.id) : [...f.covers, r.id])}
                  className={`text-xs rounded-xl border px-3 py-2 text-left ${on ? "border-teal-400 bg-teal-900 text-teal-200" : "border-slate-700 text-slate-300"}`}>
                  <span className="font-medium">{r.title}</span><span className="block text-[11px] opacity-80">{r.criticality} · back within {hoursText(r.rto)}</span>
                </button>
              );
            })}
            {!procs.length && <span className="text-xs text-slate-500">The department&apos;s impact analysis has no processes yet.</span>}
          </div>
        </Field>
        <Field label="Who can invoke the plan" hint="One per line."><textarea rows={3} value={f.invokers} onChange={(e) => set("invokers", e.target.value)} className={inputCls} placeholder={`Head of ${plan.dept}`} /></Field>
        <Field label="Recovery team" hint="One per line."><textarea rows={3} value={f.team} onChange={(e) => set("team", e.target.value)} className={inputCls} /></Field>
        <Field label="Scenarios the plan covers" hint="One per line. Optional." className="md:col-span-2"><textarea rows={3} value={f.scenarios} onChange={(e) => set("scenarios", e.target.value)} className={inputCls} placeholder="Loss of premises: move the team to the alternate site" /></Field>
        <Field label="Enterprise risk this plan answers" hint="Optional. A failed exercise of this plan asks for this risk to be reviewed." className="md:col-span-2">
          <select value={f.riskId} onChange={(e) => set("riskId", e.target.value)} className={selectCls}>
            <option value="">None</option>
            {f.riskId && !deptRisks.some((r) => r.id === f.riskId) && <option value={f.riskId}>{f.riskId}</option>}
            {deptRisks.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
          </select>
        </Field>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-300">Recovery steps, in order</div>
          <button type="button" data-cmd="addStep" onClick={() => set("steps", [...f.steps, { no: f.steps.length + 1, action: "", owner: "", minutes: 30 }])} className={linkBtn}><Plus size={11} className="inline" /> Add a step</button>
        </div>
        <div className="space-y-2 mt-2">
          {f.steps.map((s, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-1 text-xs text-slate-500 text-center">{i + 1}</span>
              <input aria-label={`Step ${i + 1}: what is done`} value={s.action} onChange={(e) => step(i, { action: e.target.value })} placeholder="What is done" className="col-span-5 rounded-xl border border-slate-700 px-3 py-2 text-sm" />
              <input aria-label={`Step ${i + 1}: who does it`} value={s.owner} onChange={(e) => step(i, { owner: e.target.value })} placeholder="Who does it" className="col-span-3 rounded-xl border border-slate-700 px-3 py-2 text-sm" />
              <div className="col-span-2 relative">
                <input aria-label={`Step ${i + 1}: minutes it takes`} type="number" min={0} value={s.minutes} onChange={(e) => step(i, { minutes: Math.max(0, Number(e.target.value)) })} className="w-full rounded-xl border border-slate-700 pl-3 pr-10 py-2 text-sm" />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-500 pointer-events-none">min</span>
              </div>
              <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => set("steps", f.steps.filter((_, j) => j !== i))} className="col-span-1 text-slate-500 hover:text-rose-300 flex justify-center"><Trash2 size={14} /></button>
            </div>
          ))}
          {!f.steps.length && <div className="text-xs text-slate-500">No steps yet. Add what is done first, by whom, and how long it takes.</div>}
        </div>
        <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${warning ? "border border-amber-800 bg-amber-950 text-slate-200" : "bg-inset text-slate-400"}`} data-step-total>
          Steps add up to <strong className="text-slate-100">{minutesText(total)}</strong>{rto != null ? <> against a recovery time objective of <strong className="text-slate-100">{hoursText(rto)}</strong>.</> : "."} {warning && "This is a warning: the plan can still be sent, and the warning is written into its history."}
        </div>
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
        <button type="button" data-cmd="savePlan" onClick={save} className={primaryBtn}>Save the plan</button>
      </div>
    </Card>
  );
};

/** Records that the plan is being used for a real disruption. */
export const InvokeForm = ({ plan, onDone, onOpen }: { plan: ContinuityPlan; onDone: () => void; onOpen: (id: string) => void }) => {
  const [level, setLevel] = useState<2 | 3>(2);
  const [reason, setReason] = useState("");
  const [startedAt, setStartedAt] = useState(nowLocal);
  const go = () => {
    const res = useBcm.getState().invokePlan(plan.id, { level, reason, startedAt });
    if (say(res, `Invocation ${res.id} recorded. Open it to see who still has to authorise it.`) && res.id) { onDone(); onOpen(res.id); }
  };
  return (
    <Card className="p-5">
      <CardBand title="Record that this plan is invoked" hint="Use this when a real disruption means the plan is being used. It records who authorised it, when and why." icon={Siren} tone="attention" />
      <div className="grid md:grid-cols-2 gap-3" data-invoke-form>
        {([2, 3] as const).map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className={`text-left rounded-xl border px-3 py-2.5 ${level === l ? "border-teal-400 bg-teal-900" : "border-slate-700"}`}>
            <div className="text-sm font-medium text-slate-100">{l === 2 ? "Level 2: department disruption" : "Level 3: crisis"}</div>
            <div className="text-xs text-slate-400 mt-0.5">Authorised by the {authorisersFor(l).join(" with the ")}.</div>
          </button>
        ))}
        <Field label="When did the disruption begin?" hint="The recovery clock starts here."><input type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} className={inputCls} /></Field>
        <Field label="Why is the plan being invoked?"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
        <button type="button" data-cmd="invoke" disabled={!reason.trim() || !startedAt} onClick={go} className={primaryBtn}>Record the invocation</button>
      </div>
    </Card>
  );
};

export const PlanDetail = ({ plan, risks, openRisk, onBack, openInvocation, openExercises }: { plan: ContinuityPlan; risks: Risk[]; openRisk: (r: Risk) => void; onBack: () => void; openInvocation: (id: string) => void; openExercises: () => void }) => {
  const me = useActor();
  const analyses = useBcm((s) => s.analyses);
  const exercises = useBcm((s) => s.exercises);
  const invocations = useBcm((s) => s.invocations);
  const [editing, setEditing] = useState(false);
  const [invoking, setInvoking] = useState(false);
  const can = planAllowed(plan, me) as Set<string>;
  const run = (cmd: RouteCommand, done: string) => say(useBcm.getState().planCommand(plan.id, cmd), done);
  const rto = planRto(plan, analyses);
  const warning = planTimeWarning(plan, rto);
  const checks: Check[] = [
    ...(plan.stage === "Approved" ? [] : planProblems(plan).map((text) => ({ text, blocking: true }))),
    ...(warning ? [{ text: warning, blocking: false }] : []),
  ];
  const covered = processRows(analyses).filter((r) => plan.covers.includes(r.id));
  const approved = planInForce(plan);
  const mayInvoke = !!approved && (isSpecialist(me) || isHeadOf(me, plan.dept) || isCommittee(me));
  const open = invocations.find((x) => x.planId === plan.id && x.status !== "Closed");
  const mine = exercises.filter((e) => e.planId === plan.id);
  const last = mine.filter((e) => e.carriedOutOn).sort((a, b) => (b.carriedOutOn ?? "").localeCompare(a.carriedOutOn ?? ""))[0];
  const next = mine.filter((e) => e.status === "Scheduled").sort((a, b) => a.date.localeCompare(b.date))[0];
  const risk = plan.riskId ? risks.find((r) => r.id === plan.riskId) : undefined;
  const totals = plan.steps.map((_, i) => planStepMinutes({ steps: plan.steps.slice(0, i + 1) }));
  return (
    <div data-plan={plan.id}>
      <button type="button" onClick={onBack} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All continuity plans</button>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{plan.id} · version {plan.version} · from impact analysis {plan.analysisId}</div><h2 className="text-lg font-semibold text-slate-100">{plan.title}</h2></div>
        <div className="flex flex-wrap items-center gap-2"><StagePill stage={plan.stage} returned={plan.returned} inForce={plan.inForce?.version} /><ReviewChip nextReview={plan.nextReview} /></div>
      </div>

      <Card className="p-5 mb-4">
        <RoutePanel record={plan} noun="plan" steps={planProgress(plan)} can={can} run={run}>
          <Checks checks={checks} title={plan.stage === "Draft" ? "Before this can be sent" : "Before this can be signed off or approved"} />
        </RoutePanel>
      </Card>

      {open && (
        <button type="button" onClick={() => openInvocation(open.id)} className={`w-full text-left rounded-2xl border px-4 py-3 mb-4 text-sm text-slate-100 flex items-center justify-between gap-3 ${inUse(open.status) ? "border-rose-800 bg-rose-950" : "border-amber-800 bg-amber-950"}`} data-open-invocation>
          <span><Siren size={14} className="inline text-rose-300 mr-1.5" />{inUse(open.status) ? <>This plan is in use: invocation {open.id} is <strong>{open.status === "Invoked" ? "under way" : "waiting to be authorised"}</strong>.</> : <>Invocation {open.id} of this plan is <strong>{open.status.toLowerCase()}</strong> and not closed yet. A new invocation can be recorded once it is closed.</>}</span>
          <span className="text-xs text-teal-300 font-medium whitespace-nowrap">Open the invocation</span>
        </button>
      )}

      {editing ? <PlanEditor plan={plan} risks={risks} onDone={() => setEditing(false)} /> : invoking ? <InvokeForm plan={plan} onDone={() => setInvoking(false)} onOpen={openInvocation} /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            {can.has("edit") && <button type="button" data-cmd="editPlan" onClick={() => setEditing(true)} className={primaryBtn}><PenLine size={14} /> Write or change the plan</button>}
            {mayInvoke && !open && <button type="button" data-cmd="askInvoke" onClick={() => setInvoking(true)} className={ghostBtn}><Siren size={14} /> Record an invocation</button>}
          </div>
          {plan.stage !== "Draft" && plan.stage !== "Approved" && <p className="text-xs text-slate-500">The plan cannot be changed while it is being approved. It can be sent back with a reason.</p>}
          {plan.stage === "Approved" && <p className="text-xs text-slate-500">An approved plan is changed by starting a new version. Version {plan.version} stays in force until the new one is approved.</p>}

          <Card className="p-5">
            <CardBand title="What the plan recovers" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {covered.map((r) => (
                <div key={r.id} className="rounded-lg bg-inset px-3 py-2">
                  <div className="text-sm text-slate-100 font-medium">{r.title}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-400"><CritPill level={r.criticality} /> back within {hoursText(r.rto)}</div>
                </div>
              ))}
              {!covered.length && <div className="text-sm text-slate-500">No process chosen yet.</div>}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-3">
              <Fact label="Recovery time objective">{rto != null ? hoursText(rto) : "Not known yet"} <InfoTip term="Recovery time objective" text="The shortest recovery time among the processes the plan covers, taken from the impact analysis." /></Fact>
              <Fact label="Enterprise risk it answers">{plan.riskId ? (risk ? <button type="button" onClick={() => openRisk(risk)} className={linkBtn}>{plan.riskId} · {risk.title}</button> : plan.riskId) : "None linked"}</Fact>
              <Fact label="Last exercise">{last ? `${last.carriedOutOn}: ${exerciseOutcome(last) ?? "no result"}` : "Never exercised"}</Fact>
              <Fact label="Next exercise">{next ? next.date : "None scheduled"} <button type="button" onClick={openExercises} className={`${linkBtn} ml-1`}>Open exercises</button></Fact>
            </div>
          </Card>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <CardBand title="Who can invoke the plan" hint="A Level 2 invocation is authorised by the Department Head with the Risk Specialist; a Level 3 crisis by the Risk Committee." />
              <div className="flex flex-wrap gap-1.5">{plan.invokers.map((t) => <Chip key={t} tone="teal">{t}</Chip>)}{!plan.invokers.length && <span className="text-sm text-slate-500">Not named yet.</span>}</div>
            </Card>
            <Card className="p-5">
              <CardBand title="Recovery team" />
              <div className="flex flex-wrap gap-1.5">{plan.team.map((t) => <Chip key={t}><Users size={11} /> {t}</Chip>)}{!plan.team.length && <span className="text-sm text-slate-500">Not named yet.</span>}</div>
            </Card>
          </div>

          <Card className="p-5">
            <CardBand title="Recovery steps" hint="Each step has an owner and the time it takes. The running total is compared with the recovery time objective." count={plan.steps.length} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-plan-steps>
                <thead><tr className="text-left text-xs text-slate-400">{["", "What is done", "Who does it", "Time", "Running total"].map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {plan.steps.map((s, i) => {
                    const running = totals[i];
                    const over = rto != null && running > rto * 60;
                    return (
                      <tr key={s.no} className="border-t border-line">
                        <td className="py-2 pr-3 text-slate-500">{s.no}</td>
                        <td className="py-2 pr-3 text-slate-100">{s.action}</td>
                        <td className="py-2 pr-3 text-slate-300">{s.owner}</td>
                        <td className="py-2 pr-3 text-slate-300 whitespace-nowrap">{minutesText(s.minutes)}</td>
                        <td className={`py-2 pr-3 whitespace-nowrap ${over ? "text-rose-300 font-medium" : "text-slate-400"}`}>{minutesText(running)}{over ? " (past the objective)" : ""}</td>
                      </tr>
                    );
                  })}
                  {!plan.steps.length && <tr><td colSpan={5} className="py-3 text-slate-500">No steps written yet.</td></tr>}
                </tbody>
              </table>
            </div>
            {plan.steps.length > 0 && <div className="mt-2 text-xs text-slate-400">Total {minutesText(planStepMinutes(plan))}{rto != null ? `, objective ${hoursText(rto)}` : ""}.</div>}
          </Card>

          {plan.scenarios.length > 0 && (
            <Card className="p-5">
              <CardBand title="What the plan does in each scenario" />
              <div className="grid md:grid-cols-3 gap-2">
                {plan.scenarios.map((s) => {
                  const [head, ...rest] = s.split(/: | — /);
                  return <div key={s} className="rounded-xl bg-inset-2 p-3"><div className="text-xs font-semibold text-slate-200">{head}</div><p className="text-xs text-slate-500 mt-1">{rest.join(": ")}</p></div>;
                })}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <CardBand title="Versions" hint="Each approved version is kept. The newest approved version is the one in force." />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
              <Fact label="Written by">{plan.preparedBy}</Fact>
              <Fact label="Sent for sign-off">{plan.submittedBy ? `${plan.submittedBy}, ${when(plan.submittedAt)}` : "Not sent yet"}</Fact>
              <Fact label="Signed off by the Department Head">{plan.headApprovedBy ? `${plan.headApprovedBy}, ${when(plan.headApprovedAt)}` : "Not yet"}</Fact>
              <Fact label="Next review">{plan.nextReview ?? "Set when the plan is approved (one year later)"}</Fact>
            </div>
            <VersionList record={plan} />
          </Card>
          <HistoryFold entries={plan.history} />
        </div>
      )}
    </div>
  );
};

/** Continuity plans: written as a draft, signed off by the Department Head, approved by the Risk Specialist. */
export const PlansTab = ({ deptScope, risks, openRisk, openInvocation, openExercises }: { deptScope: string | null; risks: Risk[]; openRisk: (r: Risk) => void; openInvocation: (id: string) => void; openExercises: () => void }) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  const analyses = useBcm((s) => s.analyses);
  const invocations = useBcm((s) => s.invocations);
  const [selId, setSelId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [form, setForm] = useState<{ analysisId: string; title: string; covers: string[] }>({ analysisId: "", title: "", covers: [] });
  const sel = plans.find((p) => p.id === selId);
  if (sel) return <PlanDetail plan={sel} risks={risks} openRisk={openRisk} onBack={() => setSelId(null)} openInvocation={openInvocation} openExercises={openExercises} />;

  const list = plans.filter((p) => !deptScope || p.dept === deptScope);
  const mine = analyses.filter((a) => (!deptScope || a.dept === deptScope) && prepares(me, a.dept) && a.processes.length > 0);
  const rows = processRows(analyses);
  const chosen = analyses.find((a) => a.id === form.analysisId);
  const start = () => {
    if (!chosen) return;
    const res = useBcm.getState().startPlan({ dept: chosen.dept, analysisId: chosen.id, title: form.title, covers: form.covers });
    if (say(res, "Plan started as a draft. Write the team and the recovery steps next.") && res.id) { setSelId(res.id); setStarting(false); setForm({ analysisId: "", title: "", covers: [] }); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>Start here: open a plan to see where it stands, who can invoke it and its recovery steps.</StartHere>
        <div className="flex items-center gap-2">
          <MoreInfo label="How a plan is approved">
            A plan is written as a draft by the department&apos;s Champion, signed off by the Department Head and approved by the Risk Specialist. Nobody approves a plan they sent themselves. Each approval makes a new version and sets the next review one year later. Changing an approved plan opens a new draft version; the approved one stays in force until the new one is approved.
          </MoreInfo>
          {mine.length > 0 && <button type="button" data-cmd="startPlan" onClick={() => { setStarting((v) => !v); setForm((f) => ({ ...f, analysisId: f.analysisId || mine[0].id })); }} className={primaryBtn}><Plus size={14} /> Start a plan</button>}
        </div>
      </div>

      {starting && (
        <Card className="p-5">
          <CardBand title="Start a continuity plan" hint="It starts as a draft in your name." />
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Department (from its impact analysis)"><select value={form.analysisId} onChange={(e) => setForm({ ...form, analysisId: e.target.value, covers: [] })} className={selectCls}>{mine.map((a) => <option key={a.id} value={a.id}>{a.dept} · {a.id}</option>)}</select></Field>
            <Field label="Name of the plan"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="For example: Payroll recovery plan" /></Field>
            <Field label="Processes this plan recovers" className="md:col-span-2">
              <div className="flex flex-wrap gap-2 mt-1">
                {rows.filter((r) => r.analysisId === form.analysisId).map((r) => {
                  const on = form.covers.includes(r.id);
                  return <button key={r.id} type="button" aria-pressed={on} onClick={() => setForm({ ...form, covers: on ? form.covers.filter((x) => x !== r.id) : [...form.covers, r.id] })} className={`text-xs rounded-xl border px-3 py-2 text-left ${on ? "border-teal-400 bg-teal-900 text-teal-200" : "border-slate-700 text-slate-300"}`}><span className="font-medium">{r.title}</span><span className="block text-[11px] opacity-80">{r.criticality} · back within {hoursText(r.rto)}</span></button>;
                })}
              </div>
            </Field>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setStarting(false)} className={ghostBtn}>Cancel</button>
            <button type="button" disabled={!form.title.trim() || !form.covers.length} onClick={start} className={primaryBtn}>Start the draft</button>
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-3">
        {list.map((p) => {
          const rto = planRto(p, analyses);
          const warning = planTimeWarning(p, rto);
          const problems = p.stage === "Draft" ? planProblems(p).length : 0;
          const live = invocations.some((x) => x.planId === p.id && inUse(x.status));
          return (
            <Card key={p.id} className="p-5" onClick={() => setSelId(p.id)}>
              <div className="flex items-start justify-between gap-2" data-plan-card={p.id}>
                <div><div className="text-xs font-mono text-slate-400">{p.id} · version {p.version} · {p.dept}</div><div className="font-semibold text-slate-100 mt-0.5">{p.title}</div></div>
                <StagePill stage={p.stage} returned={p.returned} inForce={p.inForce?.version} />
              </div>
              <div className="text-sm text-slate-400 mt-1">{p.stage === "Approved" ? `Approved by ${p.versions[p.versions.length - 1]?.approvedBy ?? "—"}` : `Waiting for ${waitingOn(p)}`}</div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <Chip>{p.covers.length} {p.covers.length === 1 ? "process" : "processes"} covered</Chip>
                {rto != null && <Chip>Objective: back within {hoursText(rto)}</Chip>}
                {p.steps.length > 0 && <Chip tone={warning ? "warn" : "muted"} title={warning ?? undefined}>Steps take {minutesText(planStepMinutes(p))}{warning ? ": longer than the objective" : ""}</Chip>}
                {problems > 0 && <Chip tone="bad">{problems} {problems === 1 ? "item" : "items"} to complete before sending</Chip>}
                {live && <Chip tone="bad"><Siren size={11} /> In use now</Chip>}
                <ReviewChip nextReview={p.nextReview} />
              </div>
            </Card>
          );
        })}
        {!list.length && <Card className="p-6 text-sm text-slate-400">No continuity plan yet{deptScope ? ` for ${deptScope}` : ""}.</Card>}
      </div>
    </div>
  );
};
