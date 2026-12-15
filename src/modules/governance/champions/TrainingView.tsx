"use client";
import { Fragment, useState } from "react";
import { ArrowRight, CalendarPlus, ChevronDown, ChevronRight, ClipboardCheck, ListChecks, PencilLine, Presentation, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { Disclosure, Reveal } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import {
  AREAS, SESSION_TYPES, SLOT_LABEL, actingPerson, allowedQuiz, allowedSession, areaLabel, canAssign, canSchedule, champions, levelForScore, personOf, quizOf, quizOverdue,
  roleOfPerson, sessionStatus,
  type Actor, type AreaId, type Attendance, type ChampionRef, type CompetenceState, type QuizAssignment, type SessionType, type TrainingSession,
} from "@/lib/competence";
import { addMonths } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { Dialog, ReadOnlyNote, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { when } from "@/modules/incidents/ui";
import { useCompetence } from "@/store/competence";
import type { Navigate } from "@/types/domain";
import { QuizStatusChip, SessionStatusChip, SubHead, Suggestion, smallBtn } from "./parts";

const roleLine = (state: CompetenceState, personId: string): string => {
  const r = roleOfPerson(state, personId);
  return r ? `${SLOT_LABEL[r.slot]} · ${r.dept}` : "No champion role now";
};

/** Tick boxes for choosing champions, with "everyone" and "nobody" shortcuts. */
const PeoplePicker = ({ all, value, onChange }: { all: ChampionRef[]; value: string[]; onChange: (ids: string[]) => void }) => (
  <div>
    <div className="flex gap-3 text-xs mb-1.5">
      <button type="button" onClick={() => onChange(all.map((c) => c.person.id))} className="text-teal-300 font-medium hover:underline">Choose everyone</button>
      <button type="button" onClick={() => onChange([])} className="text-teal-300 font-medium hover:underline">Clear</button>
      <span className="text-slate-500">{value.length} of {all.length} chosen</span>
    </div>
    <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 max-h-56 overflow-y-auto rounded-xl border border-line p-3">
      {all.map((c) => (
        <label key={c.person.id} className="flex items-start gap-2 text-sm text-slate-100 cursor-pointer">
          <input type="checkbox" className="mt-1" data-pick-person={c.person.id} checked={value.includes(c.person.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.person.id] : value.filter((x) => x !== c.person.id))} />
          <span>{c.person.name}<span className="block text-xs text-slate-500">{SLOT_LABEL[c.slot]} · {c.dept}</span></span>
        </label>
      ))}
    </div>
  </div>
);

/* ─────────────────────────── Sessions ─────────────────────────── */

const ScheduleSession = ({ state, today, onClose }: { state: CompetenceState; today: string; onClose: () => void }) => {
  const all = champions(state);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(addMonths(today, 1));
  const [kind, setKind] = useState<SessionType>("Classroom");
  const [areas, setAreas] = useState<AreaId[]>([]);
  const [invited, setInvited] = useState<string[]>(all.map((c) => c.person.id));
  const [error, setError] = useState("");
  const save = () => {
    const res = useCompetence.getState().scheduleSession({ title, date, kind, areas, invited });
    if (!res.ok) return setError(res.error ?? "The session was refused.");
    toast(`Session ${res.id} scheduled for ${when(date)}.`, "success");
    onClose();
  };
  return (
    <Dialog wide title="Schedule a training session" sub="The people invited see the session in Learning & Development, under My training. After the session, record who attended here." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Continuity planning workshop" className={inputCls} data-session-title /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} data-session-date /></Field>
          <Field label="Type"><select value={kind} onChange={(e) => setKind(e.target.value as SessionType)} className={selectCls}>{SESSION_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        </div>
        <Field label="Areas covered">
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
            {AREAS.map((a) => (
              <label key={a.id} className="flex items-center gap-1.5 text-sm text-slate-100 cursor-pointer">
                <input type="checkbox" data-session-area={a.id} checked={areas.includes(a.id)} onChange={(e) => setAreas(e.target.checked ? [...areas, a.id] : areas.filter((x) => x !== a.id))} /> {a.label}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Who is invited"><div className="mt-1"><PeoplePicker all={all} value={invited} onChange={setInvited} /></div></Field>
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-session-save>Schedule the session</button>
      </div>
    </Dialog>
  );
};

const ATTENDED: Attendance = "Attended", ABSENT: Attendance = "Did not attend";

const AttendanceForm = ({ state, session, onClose }: { state: CompetenceState; session: TrainingSession; onClose: () => void }) => {
  const correcting = !!session.recorded;
  const [marks, setMarks] = useState<Record<string, Attendance>>(() => ({ ...session.attendance }));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const set = (id: string, v: Attendance) => setMarks((m) => ({ ...m, [id]: v }));
  const save = () => {
    const res = useCompetence.getState().recordAttendance(session.id, marks, reason);
    if (!res.ok) return setError(res.error ?? "The attendance was refused.");
    toast(correcting ? "Attendance corrected." : "Attendance recorded.", "success");
    onClose();
  };
  return (
    <Reveal className="rounded-2xl border border-line bg-white/70 p-4 mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-slate-100">{correcting ? "Correct the attendance" : "Record who attended"}</div>
        <button type="button" onClick={() => setMarks(Object.fromEntries(session.invited.map((id) => [id, ATTENDED])))} className="text-xs text-teal-300 font-medium hover:underline" data-attendance-all>Mark everyone as attended</button>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {session.invited.map((id) => (
          <li key={id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-slate-100">{personOf(state, id)?.name ?? "No longer listed"} <span className="text-xs text-slate-500">{roleLine(state, id)}</span></span>
            <span className="inline-flex rounded-lg bg-inset-2 p-0.5 gap-0.5" role="group" aria-label="Attendance">
              {[ATTENDED, ABSENT].map((v) => (
                <button key={v} type="button" aria-pressed={marks[id] === v} onClick={() => set(id, v)} data-attendance={`${id}:${v === ATTENDED ? "yes" : "no"}`}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${marks[id] === v ? (v === ATTENDED ? "bg-white text-emerald-300 shadow-sm" : "bg-white text-rose-300 shadow-sm") : "text-slate-400 hover:text-slate-200"}`}>{v}</button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {correcting && <Field label="Reason for the correction" className="mt-2"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>}
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-3">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-attendance-save>{correcting ? "Save the correction" : "Record the attendance"}</button>
      </div>
    </Reveal>
  );
};

const ATT_CLS: Record<Attendance, string> = { Invited: "bg-inset-2 text-slate-400", Attended: "bg-emerald-900 text-emerald-300", "Did not attend": "bg-rose-900 text-rose-300" };

const Sessions = ({ state, actor, today, focus }: { state: CompetenceState; actor: Actor; today: string; focus?: string }) => {
  const [openId, setOpenId] = useState<string | null>(() => state.sessions.find((x) => x.id === focus)?.id ?? null);
  const [marking, setMarking] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const rows = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date));
  const toRecord = rows.filter((x) => sessionStatus(x, today) === "Attendance to record").length;
  const toggle = (id: string) => { setMarking(false); setOpenId(openId === id ? null : id); };
  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={Presentation} tone="progress" title="Training sessions" count={rows.length}
        hint={`${toRecord} ${toRecord === 1 ? "session is" : "sessions are"} waiting for attendance to be recorded. Open a session to see who was invited and who attended.`}
        right={canSchedule(actor) ? <button type="button" onClick={() => setScheduling(true)} className={primaryBtn} data-session-schedule><CalendarPlus size={14} /> Schedule a session</button> : undefined} />
      {rows.length === 0 ? <div className="p-5"><BandEmpty>No training session has been scheduled yet.</BandEmpty></div> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-sessions>
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["", "Date", "Session", "Type", "Areas covered", "Attendance", "Status"].map((h, i) => <th key={i} className="px-3 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((x) => {
                const open = openId === x.id;
                const status = sessionStatus(x, today);
                const attended = x.invited.filter((id) => x.attendance[id] === "Attended").length;
                const can = allowedSession(x, actor, today);
                return (
                  <Fragment key={x.id}>
                    <tr data-session={x.id} tabIndex={0} aria-expanded={open} onClick={() => toggle(x.id)} onKeyDown={(e) => { if (e.key === "Enter") toggle(x.id); }}
                      className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none align-top">
                      <td className="pl-4 pr-1 py-3 text-slate-400">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{when(x.date)}</td>
                      <td className="px-3 py-3 text-slate-100 font-medium">{x.title}{x.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</td>
                      <td className="px-3 py-3 text-slate-300">{x.type}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs max-w-[16rem]">{x.areas.map(areaLabel).join(", ")}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs whitespace-nowrap">{x.recorded ? `${attended} of ${x.invited.length} attended` : `${x.invited.length} invited`}</td>
                      <td className="px-3 py-3"><SessionStatusChip status={status} /></td>
                    </tr>
                    {open && (
                      <tr className="border-t border-line bg-inset/40">
                        <td />
                        <td colSpan={6} className="px-3 py-4">
                          <div className="flex flex-wrap gap-2">
                            {can.has("attendance") && !marking && <button type="button" onClick={() => setMarking(true)} className={primaryBtn} data-attendance-record><ClipboardCheck size={14} /> Record who attended</button>}
                            {can.has("correct") && !marking && <button type="button" onClick={() => setMarking(true)} className={smallBtn}><PencilLine size={13} /> Correct the attendance</button>}
                          </div>
                          {status === "Upcoming" && <p className="text-xs text-slate-400">Attendance is recorded by the Risk Specialist once the session has taken place.</p>}
                          {marking ? <AttendanceForm state={state} session={x} onClose={() => setMarking(false)} /> : (
                            <ul className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5">
                              {x.invited.map((id) => (
                                <li key={id} className="flex items-center justify-between gap-2 text-sm">
                                  <span className="text-slate-100 truncate" title={roleLine(state, id)}>{personOf(state, id)?.name ?? "No longer listed"}</span>
                                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ATT_CLS[x.attendance[id] ?? "Invited"]}`}>{x.attendance[id] ?? "Invited"}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <SubHead>Change history</SubHead>
                          <ChangeHistory entries={x.history} limit={4} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {scheduling && <ScheduleSession state={state} today={today} onClose={() => setScheduling(false)} />}
    </Card>
  );
};

/* ─────────────────────────── Quizzes ─────────────────────────── */

const AssignQuiz = ({ state, today, onClose }: { state: CompetenceState; today: string; onClose: () => void }) => {
  const all = champions(state);
  const [quizId, setQuizId] = useState(state.quizzes[0]?.id ?? "");
  const [people, setPeople] = useState<string[]>([]);
  const [due, setDue] = useState(addMonths(today, 1));
  const [sessionId, setSessionId] = useState("");
  const [error, setError] = useState("");
  const quiz = quizOf(state, quizId);
  const linkSession = (id: string) => {
    setSessionId(id);
    const s = state.sessions.find((x) => x.id === id);
    if (s && !people.length) setPeople(s.invited.filter((p) => all.some((c) => c.person.id === p)));
  };
  const save = () => {
    const res = useCompetence.getState().assignQuiz({ quizId, people, due, sessionId: sessionId || undefined });
    if (!res.ok) return setError(res.error ?? "The assignment was refused.");
    toast(`Quiz assigned to ${people.length} ${people.length === 1 ? "person" : "people"}, due ${when(due)}.`, "success");
    onClose();
  };
  return (
    <Dialog wide title="Assign a quiz" sub="Each person gets one attempt. They take the quiz in Learning & Development, under My training." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Quiz">
          <select value={quizId} onChange={(e) => setQuizId(e.target.value)} className={selectCls} data-assign-quiz>
            {state.quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
          </select>
        </Field>
        {quiz && <p className="text-xs text-slate-400 -mt-1">Covers {areaLabel(quiz.area)} · {quiz.questions.length} questions. The score suggests a step for this area only.</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Due date"><input type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} data-assign-due /></Field>
          <Field label="Linked training session (optional)">
            <select value={sessionId} onChange={(e) => linkSession(e.target.value)} className={selectCls}>
              <option value="">None</option>
              {[...state.sessions].sort((a, b) => b.date.localeCompare(a.date)).map((s) => <option key={s.id} value={s.id}>{when(s.date)} · {s.title}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Who takes it"><div className="mt-1"><PeoplePicker all={all} value={people} onChange={setPeople} /></div></Field>
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-assign-save>Assign the quiz</button>
      </div>
    </Dialog>
  );
};

const ReopenQuiz = ({ state, q, today, onClose }: { state: CompetenceState; q: QuizAssignment; today: string; onClose: () => void }) => {
  const [reason, setReason] = useState("");
  const [due, setDue] = useState(q.due >= today ? q.due : addMonths(today, 1));
  const [error, setError] = useState("");
  const who = personOf(state, q.personId)?.name ?? "this person";
  const save = () => {
    const res = useCompetence.getState().reopenQuiz(q.id, reason, due);
    if (!res.ok) return setError(res.error ?? "The step was refused.");
    toast(`Quiz reopened for ${who}.`, "success");
    onClose();
  };
  return (
    <Dialog title={`Reopen the quiz for ${who}`} sub={`The result of ${q.score}% stays in the history. ${who} gets a new attempt, starting from blank answers.`} onClose={onClose}>
      <Field label="Reason"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} data-reopen-reason /></Field>
      <Field label="New due date" className="mt-3"><input type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-reopen-save>Reopen the quiz</button>
      </div>
    </Dialog>
  );
};

const RecordResult = ({ state, q, onClose }: { state: CompetenceState; q: QuizAssignment; onClose: () => void }) => {
  const quiz = quizOf(state, q.quizId);
  const n = quiz?.questions.length ?? 0;
  const [correct, setCorrect] = useState("");
  const [error, setError] = useState("");
  const who = personOf(state, q.personId)?.name ?? "this person";
  const value = correct === "" ? null : Number(correct);
  const score = value !== null && Number.isInteger(value) && value >= 0 && value <= n && n ? Math.round((value / n) * 100) : null;
  const save = () => {
    const res = useCompetence.getState().recordQuizResult(q.id, value ?? Number.NaN);
    if (!res.ok) return setError(res.error ?? "The result was refused.");
    toast(`Result recorded for ${who}.`, "success");
    onClose();
  };
  return (
    <Dialog title={`Record the result for ${who}`} sub={`${quiz?.title ?? "Quiz"}. The result is marked “recorded by the Risk Specialist”, and the quiz counts as ${who}'s one attempt.`} onClose={onClose}>
      <Field label={`Correct answers, out of ${n}`}><input type="number" min={0} max={n} step={1} value={correct} onChange={(e) => setCorrect(e.target.value)} className={inputCls} data-result-correct /></Field>
      {score !== null && quiz && (
        <div className="mt-3 rounded-xl bg-inset px-3 py-2 text-sm text-slate-100 flex flex-wrap items-center gap-2">
          Score {score}% · suggested step for {areaLabel(quiz.area)}: <Suggestion level={levelForScore(score)} area={quiz.area} />
        </div>
      )}
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-result-save>Record the result</button>
      </div>
    </Dialog>
  );
};

type QuizForm = { type: "assign" } | { type: "reopen" | "result"; id: string };

const Quizzes = ({ state, actor, today, focus }: { state: CompetenceState; actor: Actor; today: string; focus?: string }) => {
  const [openId, setOpenId] = useState<string | null>(() => state.assignments.find((q) => q.batchId === focus || q.id === focus)?.batchId ?? null);
  const [form, setForm] = useState<QuizForm | null>(null);
  const specialist = canAssign(actor);
  const batches = [...new Set(state.assignments.map((q) => q.batchId))]
    .map((id) => ({ id, items: state.assignments.filter((q) => q.batchId === id) }))
    .sort((a, b) => b.items[0].assignedAt.localeCompare(a.items[0].assignedAt));
  const open = state.assignments.filter((q) => q.status !== "Completed").length;
  const late = state.assignments.filter((q) => quizOverdue(q, today)).length;
  const target = form && form.type !== "assign" ? state.assignments.find((q) => q.id === form.id) : undefined;

  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={ListChecks} tone="neutral" title="Quizzes assigned" count={batches.length}
        hint={`${open} ${open === 1 ? "quiz is" : "quizzes are"} still to complete, ${late} of them overdue. Open an assignment to see each person's status and score.`}
        right={specialist ? <button type="button" onClick={() => setForm({ type: "assign" })} className={primaryBtn} data-quiz-assign><ListChecks size={14} /> Assign a quiz</button> : undefined} />
      {batches.length === 0 ? <div className="p-5"><BandEmpty>No quiz has been assigned yet.</BandEmpty></div> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-quiz-batches>
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["", "Quiz", "Area", "Assigned", "Due", "Linked session", "Progress"].map((h, i) => <th key={i} className="px-3 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {batches.map((b) => {
                const first = b.items[0];
                const quiz = quizOf(state, first.quizId);
                const session = state.sessions.find((s) => s.id === first.sessionId);
                const done = b.items.filter((q) => q.status === "Completed").length;
                const overdue = b.items.filter((q) => quizOverdue(q, today)).length;
                const isOpen = openId === b.id;
                return (
                  <Fragment key={b.id}>
                    <tr data-quiz-batch={b.id} tabIndex={0} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : b.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpenId(isOpen ? null : b.id); }}
                      className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none align-top">
                      <td className="pl-4 pr-1 py-3 text-slate-400">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-3 py-3 text-slate-100 font-medium">{quiz?.title ?? "Quiz no longer in the bank"}{first.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs">{quiz ? areaLabel(quiz.area) : ""}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs whitespace-nowrap">{when(first.assignedAt.slice(0, 10))}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs whitespace-nowrap">{[...new Set(b.items.map((q) => q.due))].map((d) => when(d)).join(", ")}</td>
                      <td className="px-3 py-3 text-slate-300 text-xs">{session ? session.title : "None"}</td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap"><span className="text-slate-100 font-medium">{done} of {b.items.length} completed</span>{overdue > 0 && <span className="text-rose-300 font-medium"> · {overdue} overdue</span>}</td>
                    </tr>
                    {isOpen && (
                      <tr className="border-t border-line bg-inset/40">
                        <td />
                        <td colSpan={6} className="px-3 py-4">
                          {specialist && b.items.some((q) => q.status !== "Completed") && (
                            <ReadOnlyNote>
                              Why “Record a result” is here: this demonstration has no real sign-in. Only the primary champion of each department can be acted as (Role, in the header). A backup champion cannot sign in to take a quiz, so you record their result for them. It is marked “recorded by the Risk Specialist”.
                            </ReadOnlyNote>
                          )}
                          <table className="w-full text-sm mt-2">
                            <thead><tr className="text-left text-xs text-slate-500">{["Person", "Status", "Score", "Suggested step", ""].map((h, i) => <th key={i} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
                            <tbody>
                              {b.items.map((q) => {
                                const can = allowedQuiz(state, q, actor);
                                return (
                                  <tr key={q.id} data-quiz={q.id} className="border-t border-line align-middle">
                                    <td className="py-2 pr-3"><span className="text-slate-100">{personOf(state, q.personId)?.name ?? "No longer listed"}</span><span className="block text-xs text-slate-500">{roleLine(state, q.personId)}</span></td>
                                    <td className="py-2 pr-3"><QuizStatusChip q={q} today={today} />{q.status !== "Completed" && q.due !== first.due && <span className="block text-xs text-slate-500 mt-0.5">Due {when(q.due)}</span>}</td>
                                    <td className="py-2 pr-3 text-slate-100 tabular-nums whitespace-nowrap">
                                      {q.score !== undefined ? <><span className="font-semibold">{q.score}%</span>{q.recordedBy && <span className="block text-xs text-slate-500 font-normal">recorded by the Risk Specialist</span>}</> : <span className="text-slate-500">None yet</span>}
                                      {q.previous.length > 0 && <span className="block text-xs text-slate-500">Earlier: {q.previous.map((p) => `${p.score}%`).join(", ")}</span>}
                                    </td>
                                    <td className="py-2 pr-3">{q.score !== undefined && quiz ? <Suggestion level={levelForScore(q.score)} area={quiz.area} /> : <span className="text-xs text-slate-500">After the quiz is completed</span>}</td>
                                    <td className="py-2 text-right whitespace-nowrap">
                                      {can.has("reopen") && <button type="button" onClick={() => setForm({ type: "reopen", id: q.id })} className={smallBtn} data-quiz-reopen><RotateCcw size={12} /> Reopen</button>}
                                      {can.has("recordResult") && <button type="button" onClick={() => setForm({ type: "result", id: q.id })} className={smallBtn} data-quiz-record><PencilLine size={12} /> Record a result</button>}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {form?.type === "assign" && <AssignQuiz state={state} today={today} onClose={() => setForm(null)} />}
      {form?.type === "reopen" && target && <ReopenQuiz state={state} q={target} today={today} onClose={() => setForm(null)} />}
      {form?.type === "result" && target && <RecordResult state={state} q={target} onClose={() => setForm(null)} />}
    </Card>
  );
};

/** The quiz bank with the right answers. Shown to the Risk Specialist only, so the answers stay out of sight of the people taking the quizzes. */
const QuizBank = ({ state }: { state: CompetenceState }) => (
  <Disclosure title="Quiz bank" sub={`${state.quizzes.length} quizzes, one for each area. Shown to the Risk Specialist only, because it includes the right answers.`} icon={<ListChecks />}>
    <div className="grid lg:grid-cols-2 gap-4">
      {state.quizzes.map((q) => (
        <div key={q.id} className="rounded-2xl border border-line p-4" data-bank-quiz={q.id}>
          <div className="text-sm font-semibold text-slate-100">{q.title}</div>
          <div className="text-xs text-slate-500">{areaLabel(q.area)} · {q.questions.length} questions</div>
          <ol className="mt-2 space-y-2 list-decimal pl-4">
            {q.questions.map((x, i) => (
              <li key={i} className="text-sm text-slate-200">
                {x.text}
                <div className="text-xs text-emerald-300 mt-0.5">Right answer: {x.options[x.correct]}</div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  </Disclosure>
);

/** Training sessions and quiz assignments. Everyone can read; the Risk Specialist schedules, records and assigns. */
export const TrainingView = ({ state, actor, today, navigate, focus }: { state: CompetenceState; actor: Actor; today: string; navigate: Navigate; focus?: string }) => {
  const me = actingPerson(state, actor);
  return (
    <div className="space-y-4">
      {me && (
        <div className="rounded-2xl border border-line bg-white/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-slate-200">You are acting as <span className="font-semibold text-slate-50">{me.name}</span>. Your own sessions and quizzes are in Learning &amp; Development, under My training.</div>
          <button type="button" onClick={() => navigate({ module: "Learning & Development" })} className={ghostBtn}>Open My training <ArrowRight size={14} /></button>
        </div>
      )}
      <Sessions state={state} actor={actor} today={today} focus={focus} />
      <Quizzes state={state} actor={actor} today={today} focus={focus} />
      {canAssign(actor) && <QuizBank state={state} />}
    </div>
  );
};
