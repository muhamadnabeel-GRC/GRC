"use client";
import { useState, type ReactNode } from "react";
import { CalendarPlus, CheckCircle2, ChevronRight, Plus, ShieldAlert, Wrench, XCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import {
  EXERCISE_TYPES, exerciseAllowed, exerciseMisses, exerciseObjectives, exerciseOutcome, exerciseProgress, exercisesDue, linkedRiskIds, measureMet, planInForce, prepares,
  type ExerciseCommand, type MeasureInput,
} from "@/lib/continuity";
import { ActionForm, Chip, Fact, Field, HistoryFold, HoursInput, ReasonBox, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, say, selectCls, smallBtn, smallGhost, todayIso, useActor, type ChipTone } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import type { ContinuityExercise, ExerciseMeasure, ExerciseOutcome, ExerciseStatus, ExerciseType, Risk } from "@/types/domain";

const OUTCOME_TONE: Record<ExerciseOutcome, ChipTone> = { Passed: "ok", "Passed with findings": "warn", Failed: "bad" };
const STATUS_TONE: Record<ExerciseStatus, ChipTone> = { Scheduled: "info", "Carried out": "warn", Closed: "ok", Cancelled: "muted" };
const OutcomeChip = ({ e }: { e: ContinuityExercise }) => {
  const o = exerciseOutcome(e);
  return o ? <Chip tone={OUTCOME_TONE[o]}>Result: {o}</Chip> : null;
};
const Met = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1 ${ok ? "text-emerald-300" : "text-rose-300 font-medium"}`}>{ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {children}</span>
);

/** The figures of an exercise: for each process, what was reached against the objective. The result is worked out as they are typed. */
export const RecordForm = ({ e, onDone }: { e: ContinuityExercise; onDone: () => void }) => {
  const plans = useBcm((s) => s.plans);
  const analyses = useBcm((s) => s.analyses);
  const plan = plans.find((p) => p.id === e.planId);
  const objectives = plan ? exerciseObjectives(plan, analyses) : [];
  const linked = plan ? linkedRiskIds(plan, analyses) : [];
  const [carriedOutOn, setCarriedOutOn] = useState(() => (e.date <= todayIso() ? e.date : todayIso()));
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<Record<string, MeasureInput>>({});
  const row = (id: string): MeasureInput => rows[id] ?? { processId: id, actualRto: null, actualRpo: null, capacityReached: null };
  const set = (id: string, patch: Partial<MeasureInput>) => setRows((r) => ({ ...r, [id]: { ...row(id), ...patch } }));
  const complete = objectives.length > 0 && objectives.every((o) => { const m = row(o.processId); return m.actualRto != null && m.capacityReached != null && (o.rpo == null || m.actualRpo != null); });
  const measures: ExerciseMeasure[] = objectives.map((o) => ({ ...o, ...row(o.processId) }));
  const preview = complete ? exerciseOutcome({ status: "Carried out", measures, findings: [], capacityTarget: e.capacityTarget }) : null;
  const save = () => {
    const res = useBcm.getState().exerciseCommand(e.id, { type: "record", carriedOutOn, measures: objectives.map((o) => row(o.processId)), notes });
    if (!say(res)) return;
    const flagged = res.ok ? res.exercise.riskFlagged ?? [] : [];
    say({ ok: true }, preview === "Failed"
      ? `Recorded as failed. ${flagged.length ? `A review was asked for on ${flagged.join(", ")}. ` : ""}Record what has to be fixed as findings.`
      : "Recorded. Add any findings, then raise each as a corrective action.");
    onDone();
  };
  return (
    <Card className="p-5 mb-4">
      <CardBand title="Record what the exercise reached" hint="Give the figures for each process. The result is worked out from them: it is not chosen." />
      <div className="grid md:grid-cols-3 gap-3" data-record-form>
        <Field label="Date carried out"><input type="date" value={carriedOutOn} max={todayIso()} onChange={(ev) => setCarriedOutOn(ev.target.value)} className={inputCls} /></Field>
        <Field label="Notes (optional)" className="md:col-span-2"><input value={notes} onChange={(ev) => setNotes(ev.target.value)} className={inputCls} /></Field>
      </div>
      <div className="space-y-2 mt-3">
        {objectives.map((o) => {
          const m = row(o.processId);
          return (
            <div key={o.processId} className="rounded-xl border border-line p-3" data-measure={o.processId}>
              <div className="text-sm font-medium text-slate-100">{o.process}</div>
              <div className="text-xs text-slate-400">Objective: back within {hoursText(o.rto)}{o.rpo != null ? ` · data loss up to ${o.rpo === 0 ? "none" : hoursText(o.rpo)}` : ""} · at least {e.capacityTarget}% of normal capacity</div>
              <div className="grid sm:grid-cols-3 gap-2 mt-2">
                <Field label="Actual recovery time"><HoursInput label={`Actual recovery time for ${o.process}, in hours`} value={m.actualRto} onChange={(v) => set(o.processId, { actualRto: v })} /></Field>
                {o.rpo != null && <Field label="Data was recovered to" hint="Hours before the disruption. 0 means no data lost."><HoursInput label={`Data recovery point reached for ${o.process}, in hours`} value={m.actualRpo} onChange={(v) => set(o.processId, { actualRpo: v })} /></Field>}
                <Field label="Capacity reached (%)"><input type="number" min={0} max={100} aria-label={`Capacity reached for ${o.process}, percent`} value={m.capacityReached ?? ""} onChange={(ev) => set(o.processId, { capacityReached: ev.target.value === "" ? null : Math.min(100, Math.max(0, Number(ev.target.value))) })} className={inputCls} /></Field>
              </div>
            </div>
          );
        })}
        {!objectives.length && <p className="text-sm text-slate-500">The plan covers no process, so there is nothing to measure. Add the processes to the plan first.</p>}
      </div>
      <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${preview === "Failed" ? "border border-rose-800 bg-rose-950 text-slate-100" : "bg-inset text-slate-300"}`} data-preview>
        {!preview ? "The result appears once every figure is filled in."
          : preview === "Failed" ? <><strong>Result: Failed.</strong> {exerciseMisses({ measures, capacityTarget: e.capacityTarget }).join(" ")} {linked.length > 0 ? `Saving asks for a review of ${linked.join(", ")} in Enterprise Risk.` : "No enterprise risk is linked to this plan, so no risk review is asked for."}</>
          : <><strong>Result: Passed.</strong> Every process met its recovery time, its recovery point and the capacity target. It becomes “Passed with findings” if findings are added.</>}
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
        <button type="button" data-cmd="saveRecord" disabled={!complete || !carriedOutOn} onClick={save} className={primaryBtn}>Save the figures</button>
      </div>
    </Card>
  );
};

export const ExerciseDetail = ({ e, onBack, risks, openRisk }: { e: ContinuityExercise; onBack: () => void; risks: Risk[]; openRisk: (r: Risk) => void }) => {
  const me = useActor();
  const plan = useBcm((s) => s.plans.find((p) => p.id === e.planId));
  const can = exerciseAllowed(e, me) as Set<string>;
  const run = (cmd: ExerciseCommand, done?: string) => say(useBcm.getState().exerciseCommand(e.id, cmd), done);
  const [ask, setAsk] = useState<"record" | "move" | "cancel" | "finding" | null>(null);
  const [newDate, setNewDate] = useState(e.date);
  const [raise, setRaise] = useState<string | null>(null);
  const [finding, setFinding] = useState({ text: "", owner: "", due: "" });
  const outcome = exerciseOutcome(e);
  const openFindings = e.findings.filter((f) => !f.actionId).length;
  const needsFinding = outcome === "Failed" && !e.findings.length;
  const late = e.status === "Scheduled" && e.date < todayIso();
  return (
    <div data-exercise={e.id}>
      <button type="button" onClick={onBack} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All exercises</button>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{e.id} · {e.planId} · {e.dept}</div><h2 className="text-lg font-semibold text-slate-100">{e.type}: {plan ? (planInForce(plan) ?? plan).title : e.planId}</h2></div>
        <div className="flex flex-wrap items-center gap-2"><Chip tone={STATUS_TONE[e.status]}>{e.status}</Chip><OutcomeChip e={e} />{late && <Chip tone="bad">Date passed, not recorded</Chip>}</div>
      </div>

      <Card className="p-5 mb-4">
        <ProgressTrack steps={exerciseProgress(e)} label="Progress of the exercise" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-4">
          <Fact label="What is exercised">{e.scope}</Fact>
          <Fact label="Planned date">{e.date}</Fact>
          <Fact label="Led by">{e.lead}</Fact>
          <Fact label="Capacity target">{e.capacityTarget}% of normal <InfoTip term="Capacity target" text="The share of normal working the process has to reach during the exercise. It is set when the exercise is scheduled." /></Fact>
        </div>
        {e.notes && <p className="text-xs text-slate-400 mt-2">Notes: {e.notes}</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          {can.has("record") && ask !== "record" && <button type="button" data-cmd="record" onClick={() => setAsk("record")} className={primaryBtn}>Record what the exercise reached</button>}
          {can.has("reschedule") && ask !== "move" && <button type="button" data-cmd="reschedule" onClick={() => setAsk("move")} className={ghostBtn}>Move the date</button>}
          {can.has("cancel") && ask !== "cancel" && <button type="button" data-cmd="cancelExercise" onClick={() => setAsk("cancel")} className={ghostBtn}>Cancel the exercise</button>}
          {can.has("close") && <button type="button" data-cmd="closeExercise" disabled={openFindings > 0 || needsFinding} onClick={() => run({ type: "close" }, "Exercise closed.")} className={primaryBtn}>Close the exercise</button>}
        </div>
        {e.status === "Carried out" && (openFindings > 0 || needsFinding) && (
          <p className="text-xs text-slate-400 mt-2" data-close-blocked>{needsFinding ? "A failed exercise needs at least one finding that says what has to be fixed." : `${openFindings} ${openFindings === 1 ? "finding has" : "findings have"} no corrective action yet. The exercise can be closed once each one has an action.`}</p>
        )}
        {ask === "move" && (
          <div className="mt-3">
            <Field label="New date"><input type="date" value={newDate} min={todayIso()} onChange={(ev) => setNewDate(ev.target.value)} className={`${inputCls} max-w-xs`} /></Field>
            <ReasonBox label="Why is the exercise being moved?" confirm="Move the exercise" onCancel={() => setAsk(null)} onConfirm={(reason) => { if (run({ type: "reschedule", date: newDate, reason }, `Exercise moved to ${newDate}.`)) setAsk(null); }} />
          </div>
        )}
        {ask === "cancel" && <ReasonBox label="Why is the exercise being cancelled?" confirm="Cancel the exercise" onCancel={() => setAsk(null)} onConfirm={(reason) => { if (run({ type: "cancel", reason }, "Exercise cancelled.")) setAsk(null); }} />}
      </Card>

      {ask === "record" && <RecordForm e={e} onDone={() => setAsk(null)} />}

      {e.measures.length > 0 && (
        <Card className="p-5 mb-4">
          <CardBand title="What was reached against the objective" hint={`Carried out on ${e.carriedOutOn}. The result is worked out from these figures.`} right={<OutcomeChip e={e} />} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-measures>
              <thead><tr className="text-left text-xs text-slate-400">{["Process", "Recovery time", "Data recovery point", "Capacity"].map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {e.measures.map((m) => {
                  const x = measureMet(m, e.capacityTarget);
                  return (
                    <tr key={m.processId} className="border-t border-line">
                      <td className="py-2 pr-3 text-slate-100 font-medium">{m.process}</td>
                      <td className="py-2 pr-3"><Met ok={x.time}>{hoursText(m.actualRto)} against {hoursText(m.rto)}</Met></td>
                      <td className="py-2 pr-3">{m.rpo == null ? <span className="text-slate-500">No objective</span> : <Met ok={x.point}>{m.actualRpo === 0 ? "no data lost" : hoursText(m.actualRpo)} against {m.rpo === 0 ? "none" : hoursText(m.rpo)}</Met>}</td>
                      <td className="py-2 pr-3"><Met ok={x.capacity}>{m.capacityReached ?? 0}% against {e.capacityTarget}%</Met></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {outcome === "Failed" && (
            <div className="mt-3 rounded-xl border border-rose-800 bg-rose-950 px-3 py-2.5 text-xs text-slate-100" data-failed>
              <div className="font-semibold text-rose-300 flex items-center gap-1.5"><ShieldAlert size={13} /> The exercise failed</div>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">{exerciseMisses(e).map((t) => <li key={t}>{t}</li>)}</ul>
              <div className="mt-1.5">
                {e.riskFlagged?.length
                  ? <>A review was asked for on {e.riskFlagged.map((id) => { const r = risks.find((k) => k.id === id); return r ? <button key={id} type="button" onClick={() => openRisk(r)} className={`${linkBtn} mr-1.5`}>{id}</button> : <span key={id} className="mr-1.5">{id}</span>; })} in Enterprise Risk: the assessment has to be checked.</>
                  : "No enterprise risk is linked to this plan, so no risk review was asked for."}
              </div>
            </div>
          )}
        </Card>
      )}

      {(e.status === "Carried out" || e.status === "Closed") && (
        <Card className="p-5 mb-4">
          <CardBand title="Findings" hint="Each finding has an owner and a due date and is raised as a corrective action, tracked under Corrective Actions." count={e.findings.length}
            right={can.has("addFinding") && ask !== "finding" ? <button type="button" data-cmd="addFinding" onClick={() => setAsk("finding")} className={linkBtn}><Plus size={11} className="inline" /> Add a finding</button> : undefined} />
          {e.findings.length === 0 && <p className="text-sm text-slate-500">No findings recorded.</p>}
          <div className="space-y-2">
            {e.findings.map((f) => (
              <div key={f.id} className="rounded-xl border border-line p-3" data-finding={f.id}>
                <div className="text-sm text-slate-100">{f.text}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5">
                  <span className="text-xs text-slate-400">Owner: {f.owner} · due {f.due}</span>
                  {f.actionId
                    ? <span className="inline-flex items-center gap-1 text-xs text-teal-300 font-medium"><Wrench size={11} /> Corrective action {f.actionId} raised</span>
                    : can.has("findingAction") && raise !== f.id ? <button type="button" data-cmd="raiseFinding" onClick={() => setRaise(f.id)} className={smallBtn}>Raise as a corrective action</button>
                    : !can.has("findingAction") && <Chip tone="warn">No corrective action yet</Chip>}
                </div>
                {raise === f.id && !f.actionId && <ActionForm fixed owner={f.owner} target={f.due} onCancel={() => setRaise(null)} onRaise={({ priority }) => { const res = useBcm.getState().raiseFindingAction(e.id, f.id, priority); if (say(res, `Corrective action ${res.id} raised for ${f.owner}, due ${f.due}.`)) setRaise(null); }} />}
              </div>
            ))}
          </div>
          {ask === "finding" && (
            <div className="reveal rounded-xl border border-line bg-inset p-3 mt-3 grid md:grid-cols-4 gap-2 items-end" data-finding-form>
              <Field label="What was found" className="md:col-span-2"><input value={finding.text} onChange={(ev) => setFinding({ ...finding, text: ev.target.value })} className={inputCls} /></Field>
              <Field label="Owner"><input value={finding.owner} onChange={(ev) => setFinding({ ...finding, owner: ev.target.value })} className={inputCls} /></Field>
              <Field label="Due date"><input type="date" value={finding.due} onChange={(ev) => setFinding({ ...finding, due: ev.target.value })} className={inputCls} /></Field>
              <div className="md:col-span-4 flex justify-end gap-2">
                <button type="button" onClick={() => setAsk(null)} className={smallGhost}>Cancel</button>
                <button type="button" data-cmd="saveFinding" disabled={!finding.text.trim() || !finding.owner.trim() || !finding.due} onClick={() => { if (run({ type: "addFinding", ...finding }, "Finding recorded. Raise it as a corrective action next.")) { setAsk(null); setFinding({ text: "", owner: "", due: "" }); } }} className={smallBtn}>Record the finding</button>
              </div>
            </div>
          )}
        </Card>
      )}

      <HistoryFold entries={e.history} />
    </div>
  );
};

/** Step by step: kind of exercise, then the plan, then the date, scope and lead. */
export const ScheduleCard = ({ deptScope, onDone }: { deptScope: string | null; onDone: (id: string) => void }) => {
  const me = useActor();
  const plans = useBcm((s) => s.plans);
  const [type, setType] = useState<ExerciseType | null>(null);
  const [planId, setPlanId] = useState("");
  const [f, setF] = useState({ date: "", scope: "", lead: me.name, capacityTarget: 50 });
  const mine = plans.filter((p) => (!deptScope || p.dept === deptScope) && prepares(me, p.dept) && planInForce(p));
  const go = () => {
    if (!type) return;
    const res = useBcm.getState().scheduleExercise({ planId, type, ...f });
    if (say(res, `${type} ${res.id} scheduled for ${f.date}. Record its figures on the day.`) && res.id) { setType(null); setPlanId(""); setF({ date: "", scope: "", lead: me.name, capacityTarget: 50 }); onDone(res.id); }
  };
  return (
    <Card className="p-5 self-start">
      <CardBand title="Schedule an exercise" icon={CalendarPlus} />
      {!mine.length ? <p className="text-sm text-slate-400">An exercise is scheduled by the department&apos;s Champion or Head, or the Risk Specialist, for a plan that has an approved version. You have no such plan in this view.</p> : (
        <>
          <StartHere>Start here: choose the kind of exercise.</StartHere>
          {EXERCISE_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t} className={`w-full text-left text-sm rounded-xl border px-3 py-2.5 mb-2 transition-colors ${type === t ? "border-teal-400 bg-teal-900 text-teal-200 font-medium" : "border-slate-700 text-slate-200"}`}>{t}</button>
          ))}
          {!type && <NextHint label="Plan and date" when="They open once you choose the kind of exercise." />}
          {type && (
            <Reveal className="space-y-3 mt-1">
              <Field label="Which plan will be exercised?">
                <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={selectCls}>
                  <option value="">Choose a plan</option>
                  {mine.map((p) => <option key={p.id} value={p.id}>{p.id} · {(planInForce(p) ?? p).title}</option>)}
                </select>
              </Field>
              {planId && (
                <Reveal className="space-y-3">
                  <Field label="Exercise date"><input type="date" min={todayIso()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
                  <Field label="What will be exercised"><input value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} className={inputCls} placeholder="For example: fail over to the recovery site" /></Field>
                  <Field label="Who leads it"><input value={f.lead} onChange={(e) => setF({ ...f, lead: e.target.value })} className={inputCls} /></Field>
                  <Field label="Capacity the process has to reach (%)" hint="The exercise fails below this share of normal working."><input type="number" min={0} max={100} value={f.capacityTarget} onChange={(e) => setF({ ...f, capacityTarget: Math.min(100, Math.max(0, Number(e.target.value))) })} className={inputCls} /></Field>
                  <button type="button" data-cmd="schedule" disabled={!f.date || !f.scope.trim() || !f.lead.trim()} onClick={go} className={primaryBtn}><CalendarPlus size={14} /> Schedule the exercise</button>
                </Reveal>
              )}
            </Reveal>
          )}
        </>
      )}
      <p className="text-xs text-slate-400 mt-3">What happens afterwards: the result is worked out from the figures you record. You raise each finding as a corrective action with one button. A failed exercise asks for a review of the enterprise risks linked to the plan. Nothing else is done for you.</p>
    </Card>
  );
};

/** Exercises of the continuity plans: scheduled, carried out with figures, findings raised as corrective actions, closed. */
export const ExercisesTab = ({ deptScope, risks, openRisk }: { deptScope: string | null; risks: Risk[]; openRisk: (r: Risk) => void }) => {
  const analyses = useBcm((s) => s.analyses);
  const plans = useBcm((s) => s.plans);
  const exercises = useBcm((s) => s.exercises);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = exercises.find((x) => x.id === selId);
  if (sel) return <ExerciseDetail e={sel} onBack={() => setSelId(null)} risks={risks} openRisk={openRisk} />;

  const today = todayIso();
  const due = exercisesDue({ analyses, plans, exercises }, today).filter((d) => !deptScope || d.dept === deptScope);
  const overdue = due.filter((d) => d.overdue);
  const list = exercises.filter((e) => !deptScope || e.dept === deptScope).sort((a, b) => (b.carriedOutOn ?? b.date).localeCompare(a.carriedOutOn ?? a.date));
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <CardBand title="When each plan must next be exercised" hint="Plans that cover a critical or high process are exercised at least once a year."
          right={<span className="flex items-center gap-2">{overdue.length > 0 ? <Chip tone="bad">{overdue.length} {overdue.length === 1 ? "exercise" : "exercises"} overdue</Chip> : <Chip tone="ok">No exercise overdue</Chip>}<MoreInfo label="How the due date is worked out">The due date is one year after the last exercise that was carried out. A plan that was never exercised is due one year after it was first approved. “Exercise overdue” means that date has passed, even when a later exercise is already scheduled.</MoreInfo></span>} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-exercises-due>
            <thead><tr className="text-left text-xs text-slate-400">{["Plan", "Department", "Last exercise", "Next one due by", "Scheduled", ""].map((h, i) => <th key={i} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {due.map((d) => (
                <tr key={d.planId} className="border-t border-line">
                  <td className="py-2 pr-3 text-slate-100"><span className="font-mono text-xs text-slate-400">{d.planId}</span> {d.title}</td>
                  <td className="py-2 pr-3 text-slate-400">{d.dept}</td>
                  <td className="py-2 pr-3 text-slate-300">{d.last ?? "Never"}</td>
                  <td className="py-2 pr-3 text-slate-300">{d.due}</td>
                  <td className="py-2 pr-3 text-slate-300">{d.next ?? "Not scheduled"}</td>
                  <td className="py-2 text-right">{d.overdue ? <Chip tone="bad">Exercise overdue</Chip> : <Chip tone="ok">In date</Chip>}</td>
                </tr>
              ))}
              {!due.length && <tr><td colSpan={6} className="py-3 text-slate-500">No approved plan covers a critical or high process{deptScope ? ` in ${deptScope}` : ""} yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-3">
          <StartHere>Start here: open an exercise to record its figures, its findings and their corrective actions.</StartHere>
          {list.map((e) => {
            const open = e.findings.filter((f) => !f.actionId).length;
            const plan = plans.find((p) => p.id === e.planId);
            return (
              <Card key={e.id} className="p-4" onClick={() => setSelId(e.id)}>
                <div className="flex flex-wrap items-start justify-between gap-2" data-exercise-card={e.id}>
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-400">{e.id} · {e.planId} · {e.dept}</div>
                    <div className="text-sm font-medium text-slate-100 mt-0.5">{e.type}: {plan ? (planInForce(plan) ?? plan).title : e.planId}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{e.scope}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5"><Chip tone={STATUS_TONE[e.status]}>{e.status}</Chip><OutcomeChip e={e} /></div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <Chip>{e.carriedOutOn ? `Carried out ${e.carriedOutOn}` : `Planned for ${e.date}`}</Chip>
                  <Chip>Led by {e.lead}</Chip>
                  {e.status === "Scheduled" && e.date < today && <Chip tone="bad">Date passed, not recorded</Chip>}
                  {e.findings.length > 0 && <Chip tone={open ? "warn" : "ok"}>{open ? `${open} ${open === 1 ? "finding" : "findings"} without a corrective action` : `${e.findings.length} ${e.findings.length === 1 ? "finding" : "findings"}, all with an action`}</Chip>}
                  {!!e.riskFlagged?.length && <Chip tone="bad">Risk review asked for: {e.riskFlagged.join(", ")}</Chip>}
                </div>
              </Card>
            );
          })}
          {!list.length && <Card className="p-6 text-sm text-slate-400">No exercise yet{deptScope ? ` for ${deptScope}` : ""}.</Card>}
        </div>
        <ScheduleCard deptScope={deptScope} onDone={setSelId} />
      </div>
    </div>
  );
};
