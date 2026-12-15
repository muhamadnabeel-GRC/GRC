"use client";
import { useState } from "react";
import { CheckCircle2, ChevronRight, Plus, Siren, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { StartHere } from "@/components/ui/Reveal";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { authorisationsMissing, authorisersFor, hoursBetween, invocationAllowed, invocationOutcome, invocationProgress, minutesText, type InvocationCommand } from "@/lib/continuity";
import { ActionForm, Chip, Fact, Field, HistoryFold, ReasonBox, ghostBtn, hoursText, inputCls, linkBtn, nowLocal, primaryBtn, say, smallBtn, smallGhost, useActor, when, type ChipTone } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import type { InvocationStatus, PlanInvocation } from "@/types/domain";

const STATUS_TONE: Record<InvocationStatus, ChipTone> = { "Awaiting authorisation": "warn", Invoked: "bad", "Stood down": "info", "Back to normal": "teal", Closed: "ok" };
const STATUS_TEXT: Record<InvocationStatus, string> = { "Awaiting authorisation": "Waiting to be authorised", Invoked: "Recovery under way", "Stood down": "Stood down", "Back to normal": "Back to normal", Closed: "Closed" };
export const InvocationChip = ({ status }: { status: InvocationStatus }) => <Chip tone={STATUS_TONE[status]}>{STATUS_TEXT[status]}</Chip>;

/** A time and a note, used for standing down and for the return to normal. */
const TimeNote = ({ timeLabel, noteLabel, confirm, onConfirm, onCancel }: { timeLabel: string; noteLabel: string; confirm: string; onConfirm: (at: string, note: string) => void; onCancel: () => void }) => {
  const [at, setAt] = useState(nowLocal);
  const [note, setNote] = useState("");
  return (
    <div className="reveal rounded-xl border border-amber-800 bg-amber-950 p-3 mt-3 grid md:grid-cols-3 gap-3" data-time-note>
      <Field label={timeLabel}><input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={inputCls} /></Field>
      <Field label={noteLabel} className="md:col-span-2"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></Field>
      <div className="md:col-span-3 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={smallGhost}>Cancel</button>
        <button type="button" disabled={!at || !note.trim()} onClick={() => onConfirm(at, note)} className={smallBtn}>{confirm}</button>
      </div>
    </div>
  );
};

export const InvocationDetail = ({ inv, onBack }: { inv: PlanInvocation; onBack: () => void }) => {
  const me = useActor();
  const can = invocationAllowed(inv, me) as Set<string>;
  const run = (cmd: InvocationCommand, done?: string) => say(useBcm.getState().invocationCommand(inv.id, cmd), done);
  const [ask, setAsk] = useState<"standDown" | "normal" | "lesson" | "close" | null>(null);
  const [tick, setTick] = useState<{ no: number; at: string } | null>(null);
  const [raise, setRaise] = useState<string | null>(null);
  const [lesson, setLesson] = useState({ text: "", owner: "", due: "" });
  const missing = authorisationsMissing(inv);
  const outcome = invocationOutcome(inv);
  const openLessons = inv.lessons.filter((l) => !l.actionId).length;
  const done = inv.steps.filter((s) => s.doneAt).length;
  return (
    <div data-invocation={inv.id}>
      <button type="button" onClick={onBack} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All plan invocations</button>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{inv.id} · {inv.planId} version {inv.planVersion} · {inv.dept}</div><h2 className="text-lg font-semibold text-slate-100">{inv.title}</h2></div>
        <div className="flex flex-wrap items-center gap-2"><Chip tone={inv.level === 3 ? "bad" : "warn"}>Level {inv.level}: {inv.level === 3 ? "crisis" : "department disruption"}</Chip><InvocationChip status={inv.status} /></div>
      </div>

      <Card className="p-5 mb-4">
        <ProgressTrack steps={invocationProgress(inv)} label="Progress of the invocation" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-4">
          <Fact label="Why the plan was invoked">{inv.reason}</Fact>
          <Fact label="Disruption began">{when(inv.startedAt)}</Fact>
          <Fact label="Recorded by">{inv.recordedBy}, {when(inv.recordedAt)}</Fact>
          <Fact label="Recovery time objective">{inv.rto != null ? hoursText(inv.rto) : "None set"}</Fact>
        </div>
        <div className="mt-3 rounded-xl bg-inset px-3 py-2.5 text-sm" data-authorisations>
          <div className="text-xs font-semibold text-slate-300">Authorised by</div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {inv.authorisations.map((x) => <Chip key={x.as} tone="ok"><CheckCircle2 size={11} /> {x.by} as {x.as}, {when(x.at)}</Chip>)}
            {missing.map((m) => <Chip key={m} tone="warn">Waiting for the {m}</Chip>)}
          </div>
          {inv.status === "Awaiting authorisation" && <p className="text-xs text-slate-400 mt-2">A Level {inv.level} invocation is authorised by the {authorisersFor(inv.level).join(" with the ")}. Recovery steps open once it is authorised.</p>}
          {can.has("authorise") && <button type="button" data-cmd="authorise" onClick={() => run({ type: "authorise" }, "Authorisation recorded.")} className={`${primaryBtn} mt-2`}><CheckCircle2 size={14} /> Authorise the invocation</button>}
        </div>
        {inv.recoveredAt && (
          <div className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${outcome.within === false ? "border border-rose-800 bg-rose-950 text-slate-100" : "border border-line bg-inset text-slate-200"}`} data-outcome>
            <span className="font-semibold">{outcome.within === false ? "Slower than the objective. " : outcome.within ? "Within the objective. " : ""}</span>{outcome.text}
            {inv.standDownNote && <div className="text-xs text-slate-400 mt-1">Stand-down note: {inv.standDownNote}</div>}
            {inv.normalAt && <div className="text-xs text-slate-400 mt-1">Normal working resumed {when(inv.normalAt)}: {inv.normalNote}</div>}
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-3">
          {can.has("standDown") && ask !== "standDown" && <button type="button" data-cmd="standDown" onClick={() => setAsk("standDown")} className={primaryBtn}>Stand down: the process is running again</button>}
          {can.has("returnToNormal") && ask !== "normal" && <button type="button" data-cmd="returnToNormal" onClick={() => setAsk("normal")} className={primaryBtn}>Record the return to normal working</button>}
          {can.has("close") && ask !== "close" && <button type="button" data-cmd="closeInvocation" onClick={() => (inv.lessons.length ? run({ type: "close" }, "Invocation closed.") : setAsk("close"))} className={primaryBtn} disabled={openLessons > 0} title={openLessons > 0 ? "Every lesson needs a corrective action first" : undefined}>Close the invocation</button>}
        </div>
        {can.has("close") && openLessons > 0 && <p className="text-xs text-slate-400 mt-2">{openLessons} {openLessons === 1 ? "lesson has" : "lessons have"} no corrective action yet. The invocation can be closed once each one has an action.</p>}
        {ask === "standDown" && <TimeNote timeLabel="When was the process running again?" noteLabel="How was it recovered?" confirm="Stand down" onCancel={() => setAsk(null)} onConfirm={(at, note) => { if (run({ type: "standDown", at, note }, "Stood down. The actual recovery time is compared with the objective.")) setAsk(null); }} />}
        {ask === "normal" && <TimeNote timeLabel="When did normal working resume?" noteLabel="What was done to return to normal?" confirm="Record the return to normal" onCancel={() => setAsk(null)} onConfirm={(at, note) => { if (run({ type: "returnToNormal", at, note }, "Back to normal working. Record the lessons learned next.")) setAsk(null); }} />}
        {ask === "close" && <ReasonBox label="No lesson was recorded. Why is there none?" confirm="Close the invocation" onCancel={() => setAsk(null)} onConfirm={(note) => { if (run({ type: "close", note }, "Invocation closed.")) setAsk(null); }} />}
      </Card>

      <Card className="p-5 mb-4">
        <CardBand title="Recovery steps" hint="Tick each step with the time it was finished. The times are measured from the start of the disruption." right={<Chip>{done} of {inv.steps.length} done</Chip>} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-invocation-steps>
            <thead><tr className="text-left text-xs text-slate-400">{["", "What is done", "Who does it", "Planned", "Finished", ""].map((h, i) => <th key={i} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {inv.steps.map((s) => (
                <tr key={s.no} className="border-t border-line align-top">
                  <td className="py-2 pr-3">{s.doneAt ? <CheckCircle2 size={15} className="text-emerald-300" /> : <span className="text-slate-500">{s.no}</span>}</td>
                  <td className="py-2 pr-3 text-slate-100">{s.action}</td>
                  <td className="py-2 pr-3 text-slate-300">{s.owner}</td>
                  <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">{minutesText(s.minutes)}</td>
                  <td className="py-2 pr-3 text-slate-300">{s.doneAt ? <>{when(s.doneAt)} <span className="text-xs text-slate-500">({hoursText(hoursBetween(inv.startedAt, s.doneAt))} after the start, by {s.doneBy})</span></> : <span className="text-slate-500">Not yet</span>}</td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {!s.doneAt && can.has("tickStep") && (tick?.no === s.no
                      ? <span className="inline-flex items-center gap-1.5"><input type="datetime-local" aria-label={`When step ${s.no} was finished`} value={tick.at} onChange={(e) => setTick({ no: s.no, at: e.target.value })} className="rounded-lg border border-slate-700 px-2 py-1 text-xs" /><button type="button" data-cmd="confirmTick" onClick={() => { if (run({ type: "tickStep", no: s.no, doneAt: tick.at })) setTick(null); }} className={smallBtn}>Save</button><button type="button" onClick={() => setTick(null)} className={smallGhost}>Cancel</button></span>
                      : <button type="button" data-cmd="tickStep" onClick={() => setTick({ no: s.no, at: nowLocal() })} className={linkBtn}>Tick as done</button>)}
                  </td>
                </tr>
              ))}
              {!inv.steps.length && <tr><td colSpan={6} className="py-3 text-slate-500">The plan had no steps when it was invoked.</td></tr>}
            </tbody>
          </table>
        </div>
        {inv.status === "Awaiting authorisation" && <p className="text-xs text-slate-500 mt-2">Steps can be ticked once the invocation is authorised.</p>}
      </Card>

      <Card className="p-5 mb-4">
        <CardBand title="Lessons learned" hint="Each lesson has an owner and a due date and is raised as a corrective action, which is then tracked under Corrective Actions." count={inv.lessons.length}
          right={can.has("addLesson") && ask !== "lesson" ? <button type="button" data-cmd="addLesson" onClick={() => setAsk("lesson")} className={linkBtn}><Plus size={11} className="inline" /> Add a lesson</button> : undefined} />
        {inv.lessons.length === 0 && <p className="text-sm text-slate-500">{inv.status === "Stood down" || inv.status === "Back to normal" ? "No lesson recorded yet." : inv.status === "Closed" ? "Closed without a lesson." : "Lessons are recorded after the stand-down."}</p>}
        <div className="space-y-2">
          {inv.lessons.map((l) => (
            <div key={l.id} className="rounded-xl border border-line p-3" data-lesson={l.id}>
              <div className="text-sm text-slate-100">{l.text}</div>
              <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5">
                <span className="text-xs text-slate-400">Owner: {l.owner} · due {l.due}</span>
                {l.actionId
                  ? <span className="inline-flex items-center gap-1 text-xs text-teal-300 font-medium"><Wrench size={11} /> Corrective action {l.actionId} raised</span>
                  : can.has("lessonAction") && raise !== l.id ? <button type="button" data-cmd="raiseLesson" onClick={() => setRaise(l.id)} className={smallBtn}>Raise as a corrective action</button>
                  : !can.has("lessonAction") && <Chip tone="warn">No corrective action yet</Chip>}
              </div>
              {raise === l.id && !l.actionId && <ActionForm fixed owner={l.owner} target={l.due} onCancel={() => setRaise(null)} onRaise={({ priority }) => { const res = useBcm.getState().raiseLessonAction(inv.id, l.id, priority); if (say(res, `Corrective action ${res.id} raised for ${l.owner}, due ${l.due}.`)) setRaise(null); }} />}
            </div>
          ))}
        </div>
        {ask === "lesson" && (
          <div className="reveal rounded-xl border border-line bg-inset p-3 mt-3 grid md:grid-cols-4 gap-2 items-end" data-lesson-form>
            <Field label="What was learned" className="md:col-span-2"><input value={lesson.text} onChange={(e) => setLesson({ ...lesson, text: e.target.value })} className={inputCls} /></Field>
            <Field label="Owner"><input value={lesson.owner} onChange={(e) => setLesson({ ...lesson, owner: e.target.value })} className={inputCls} /></Field>
            <Field label="Due date"><input type="date" value={lesson.due} onChange={(e) => setLesson({ ...lesson, due: e.target.value })} className={inputCls} /></Field>
            <div className="md:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setAsk(null)} className={ghostBtn}>Cancel</button>
              <button type="button" data-cmd="saveLesson" disabled={!lesson.text.trim() || !lesson.owner.trim() || !lesson.due} onClick={() => { if (run({ type: "addLesson", ...lesson }, "Lesson recorded. Raise it as a corrective action next.")) { setAsk(null); setLesson({ text: "", owner: "", due: "" }); } }} className={primaryBtn}>Record the lesson</button>
            </div>
          </div>
        )}
      </Card>

      <HistoryFold entries={inv.history} />
    </div>
  );
};

/** Records of plans used for a real disruption: who authorised, what was done and when, and what was learned. */
export const InvocationsTab = ({ deptScope, focus, setFocus, openPlans }: { deptScope: string | null; focus: string | null; setFocus: (id: string | null) => void; openPlans: () => void }) => {
  const invocations = useBcm((s) => s.invocations);
  const sel = invocations.find((x) => x.id === focus);
  if (sel) return <InvocationDetail inv={sel} onBack={() => setFocus(null)} />;
  const list = invocations.filter((x) => !deptScope || x.dept === deptScope);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>Start here: open an invocation to see who authorised it, the steps taken and the lessons learned.</StartHere>
        <MoreInfo label="How a plan is invoked">
          An invocation is recorded from an approved plan (open the plan and choose “Record an invocation”). A Level 2 invocation is authorised by the Department Head with the Risk Specialist; a Level 3 crisis by the Risk Committee. The recovery steps are then ticked with the time each was finished. Standing down records when the process was running again, and that time is compared with the recovery time objective. After the return to normal, each lesson learned is raised as a corrective action before the invocation is closed.
        </MoreInfo>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {list.map((inv) => {
          const o = invocationOutcome(inv);
          const open = inv.lessons.filter((l) => !l.actionId).length;
          return (
            <Card key={inv.id} className="p-5" onClick={() => setFocus(inv.id)}>
              <div className="flex items-start justify-between gap-2" data-invocation-card={inv.id}>
                <div><div className="text-xs font-mono text-slate-400">{inv.id} · {inv.planId} · {inv.dept}</div><div className="font-semibold text-slate-100 mt-0.5">{inv.title}</div></div>
                <InvocationChip status={inv.status} />
              </div>
              <div className="text-sm text-slate-400 mt-1">{inv.reason}</div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <Chip tone={inv.level === 3 ? "bad" : "warn"}>Level {inv.level}</Chip>
                <Chip>Began {when(inv.startedAt)}</Chip>
                {o.within != null && <Chip tone={o.within ? "ok" : "bad"}>Recovered in {hoursText(o.actual)} against {hoursText(o.rto)}</Chip>}
                {open > 0 && <Chip tone="warn">{open} {open === 1 ? "lesson" : "lessons"} without a corrective action</Chip>}
              </div>
            </Card>
          );
        })}
        {!list.length && (
          <Card className="p-6 text-sm text-slate-400">
            <Siren size={16} className="inline mr-1.5 text-slate-500" />No plan has been invoked{deptScope ? ` in ${deptScope}` : ""}. An invocation is recorded from an approved plan. <button type="button" onClick={openPlans} className={linkBtn}>Open the continuity plans</button>
          </Card>
        )}
      </div>
    </div>
  );
};
