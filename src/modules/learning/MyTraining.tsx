"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, GraduationCap, Play, Save, Send, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { Reveal } from "@/components/ui/Reveal";
import {
  AREAS, PENDING_NOTE, SLOT_LABEL, actingPerson, allowedQuiz, areaLabel, indicatorOf, levelForScore, quizOf, quizOverdue, sessionStatus, trackerRow,
  type Actor, type CompetenceState, type Person, type Quiz, type QuizAssignment,
} from "@/lib/competence";
import { toast } from "@/lib/toast";
import { Refusal, SampleTag } from "@/modules/admin/parts";
import { ghostBtn, primaryBtn } from "@/modules/erm/parts";
import { CompetencePie, LevelChip, QuizStatusChip, StandingChip, Suggestion, stepLabel } from "@/modules/governance/champions/parts";
import { when } from "@/modules/incidents/ui";
import { useCompetence, useCompetenceRecords } from "@/store/competence";
import { useGrc } from "@/store/grc";
import type { Navigate } from "@/types/domain";

const linkBtn = "text-sm font-semibold text-teal-300 hover:underline inline-flex items-center gap-1";

/* ─────────────────────────── Taking a quiz ─────────────────────────── */

const QuizRunner = ({ q, quiz, onClose }: { q: QuizAssignment; quiz: Quiz; onClose: () => void }) => {
  const n = quiz.questions.length;
  const [answers, setAnswers] = useState<(number | null)[]>(() => quiz.questions.map((_, i) => q.answers[i] ?? null));
  const [index, setIndex] = useState(() => {
    const first = quiz.questions.findIndex((_, i) => (q.answers[i] ?? null) === null);
    return first < 0 ? n - 1 : first;
  });
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const question = quiz.questions[index];
  const answered = answers.filter((a) => a !== null).length;
  const last = index === n - 1;

  const choose = (option: number) => { setError(""); setConfirming(false); setAnswers(answers.map((a, i) => (i === index ? option : a))); };
  const keep = (): boolean => {
    const res = useCompetence.getState().saveAnswers(q.id, answers);
    if (!res.ok) setError(res.error ?? "Your answers could not be saved.");
    return res.ok;
  };
  const next = () => { if (keep()) setIndex(Math.min(n - 1, index + 1)); };
  const saveAndLeave = () => {
    if (!keep()) return;
    toast(`Saved: ${answered} of ${n} questions answered. Nothing has been sent yet.`, "info");
    onClose();
  };
  const askToSend = () => {
    if (answered < n) return setError(`Answer every question before sending. ${n - answered} ${n - answered === 1 ? "question is" : "questions are"} still to answer.`);
    setError("");
    setConfirming(true);
  };
  const send = () => {
    const res = useCompetence.getState().sendAnswers(q.id, answers);
    if (!res.ok) { setConfirming(false); return setError(res.error ?? "Your answers could not be sent."); }
    toast("Your answers have been sent.", "success");
  };

  return (
    <Reveal>
      <div data-quiz-runner={q.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold text-slate-50">{quiz.title}</div>
            <div className="text-xs text-slate-400">{areaLabel(quiz.area)} · due {when(q.due)} · one attempt</div>
          </div>
          <div className="text-sm font-medium text-slate-200" data-quiz-progress aria-live="polite">Question {index + 1} of {n}</div>
        </div>
        <div className="flex gap-1.5 mt-3" aria-label={`${answered} of ${n} questions answered`}>
          {quiz.questions.map((_, i) => (
            <button key={i} type="button" onClick={() => { setConfirming(false); setIndex(i); }} aria-label={`Go to question ${i + 1}${answers[i] !== null ? ", answered" : ", not answered"}`} aria-current={i === index ? "step" : undefined}
              className={`h-2 flex-1 rounded-full transition-colors ${i === index ? "bg-teal-600" : answers[i] !== null ? "bg-teal-500/60" : "bg-inset-2"}`} />
          ))}
        </div>

        <div className="mt-5 text-base font-medium text-slate-50 leading-snug" data-quiz-question>{question.text}</div>
        <div className="grid gap-2 mt-3" role="radiogroup" aria-label={`Question ${index + 1}`}>
          {question.options.map((o, i) => (
            <button key={i} type="button" role="radio" aria-checked={answers[index] === i} data-quiz-option={i} onClick={() => choose(i)}
              className={`text-left rounded-xl border px-3.5 py-2.5 text-sm transition-colors flex items-start gap-2.5 ${answers[index] === i ? "border-teal-400/70 bg-teal-500/10 text-slate-50" : "border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500"}`}>
              <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 ${answers[index] === i ? "border-teal-600 bg-teal-600" : "border-slate-500"}`} aria-hidden="true" />
              {o}
            </button>
          ))}
        </div>

        <Refusal>{error}</Refusal>

        {confirming ? (
          <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-900 px-4 py-3" data-quiz-confirm role="alertdialog" aria-label="Send your answers?">
            <div className="text-sm font-semibold text-slate-50">Send your answers?</div>
            <p className="text-sm text-slate-200 mt-0.5">You have one attempt. Once your answers are sent, they and your score cannot be changed.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" onClick={send} className={primaryBtn} data-quiz-send-confirm><Send size={14} /> Yes, send my answers</button>
              <button type="button" onClick={() => setConfirming(false)} className={ghostBtn}>Not yet</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} className={`${ghostBtn} disabled:opacity-40`}><ArrowLeft size={14} /> Back</button>
              <button type="button" onClick={saveAndLeave} className={ghostBtn} data-quiz-save><Save size={14} /> Save and continue later</button>
            </div>
            {last
              ? <button type="button" onClick={askToSend} className={primaryBtn} data-quiz-send><Send size={14} /> Send my answers</button>
              : <button type="button" onClick={next} className={primaryBtn} data-quiz-next>Next <ArrowRight size={14} /></button>}
          </div>
        )}
        <p className="text-xs text-slate-500 mt-3">{answered} of {n} questions answered. Your answers are saved as you move on; nothing is sent until you choose “Send my answers”.</p>
      </div>
    </Reveal>
  );
};

/** What the person sees once the quiz is sent: the score, the suggested step, and every question with its right answer. */
const QuizResult = ({ q, quiz, onClose }: { q: QuizAssignment; quiz: Quiz; onClose: () => void }) => {
  const score = q.score ?? 0;
  const level = levelForScore(score);
  const hasAnswers = q.answers.some((a) => a !== null);
  const right = quiz.questions.filter((x, i) => q.answers[i] === x.correct).length;
  return (
    <Reveal>
      <div data-quiz-result={q.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold text-slate-50">{quiz.title}</div>
            <div className="text-xs text-slate-400">{areaLabel(quiz.area)} · sent {when(q.completedAt)}{q.recordedBy ? " · recorded by the Risk Specialist" : ""}</div>
          </div>
          <button type="button" onClick={onClose} className={ghostBtn}><ArrowLeft size={14} /> Back to my training</button>
        </div>
        <div className="mt-4 grid sm:grid-cols-[auto_1fr] gap-4 items-center rounded-2xl bg-inset px-4 py-3">
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wide font-medium">Your score</div>
            <div className="text-3xl font-semibold text-slate-50 tabular-nums" data-quiz-score>{score}%</div>
            {hasAnswers && <div className="text-xs text-slate-500">{right} of {quiz.questions.length} correct</div>}
          </div>
          <div>
            <div className="text-xs text-slate-400">Suggested step for {areaLabel(quiz.area)}</div>
            <div className="mt-1" data-quiz-suggestion><Suggestion level={level} area={quiz.area} /></div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              {level.pending ? PENDING_NOTE : "This is a suggestion from the threshold table."} The quiz does not change your competency by itself: the Risk Specialist uses it when recording your post-training assessment.
            </p>
          </div>
        </div>
        {!hasAnswers && <p className="text-sm text-slate-400 mt-3">This result was recorded for you by the Risk Specialist, so your individual answers are not kept here.</p>}
        <ol className="mt-4 space-y-3">
          {quiz.questions.map((x, i) => {
            const mine = q.answers[i];
            const ok = mine === x.correct;
            return (
              <li key={i} className="rounded-xl border border-line px-3.5 py-3" data-quiz-review={i}>
                <div className="flex items-start gap-2">
                  {hasAnswers && (ok ? <CheckCircle2 size={16} className="text-emerald-300 mt-0.5 flex-shrink-0" aria-label="Correct" /> : <X size={16} className="text-rose-300 mt-0.5 flex-shrink-0" aria-label="Not correct" />)}
                  <div className="text-sm font-medium text-slate-100">{i + 1}. {x.text}</div>
                </div>
                {hasAnswers && !ok && mine !== null && <div className="text-xs text-rose-300 mt-1.5">Your answer: {x.options[mine]}</div>}
                <div className="text-xs text-emerald-300 mt-1 flex items-start gap-1"><Check size={12} className="mt-0.5 flex-shrink-0" /> Right answer: {x.options[x.correct]}</div>
                <div className="text-xs text-slate-400 mt-1 leading-relaxed">{x.explanation}</div>
              </li>
            );
          })}
        </ol>
      </div>
    </Reveal>
  );
};

/* ─────────────────────────── The champion's own page ─────────────────────────── */

const ChampionTraining = ({ state, me, actor, today }: { state: CompetenceState; me: Person; actor: Actor; today: string }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const row = trackerRow(state, me.id, today);
  const quizzes = state.assignments.filter((q) => q.personId === me.id).sort((a, b) => Number(a.status === "Completed") - Number(b.status === "Completed") || a.due.localeCompare(b.due));
  const sessions = state.sessions.filter((s) => s.invited.includes(me.id)).sort((a, b) => b.date.localeCompare(a.date));
  const open = quizzes.find((q) => q.id === openId);
  const openQuiz = open ? quizOf(state, open.quizId) : undefined;
  const current = row?.latest ?? row?.initial;
  if (!row) return null;

  return (
    <Card className="p-5 mb-6" data-my-training={me.id}>
      <CardBand icon={GraduationCap} tone="teal" title="My training"
        hint={<span data-acting-as>You are acting as {me.name}, {SLOT_LABEL[row.slot].toLowerCase()} for {row.dept}.</span>} />

      {open && openQuiz ? (
        open.status === "Completed"
          ? <QuizResult q={open} quiz={openQuiz} onClose={() => setOpenId(null)} />
          : <QuizRunner key={open.id} q={open} quiz={openQuiz} onClose={() => setOpenId(null)} />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6">
          <div>
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">My competency</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-inset px-3 py-2"><div className="text-[11px] text-slate-500">Required for my role</div><div className="mt-1"><LevelChip level={row.required} /></div></div>
              <div className="rounded-xl bg-inset px-3 py-2"><div className="text-[11px] text-slate-500">My level now</div><div className="mt-1"><LevelChip level={row.overall} /></div></div>
            </div>
            <ul className="mt-3 space-y-1.5" data-my-areas>
              {AREAS.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-200">{a.label}</span>
                  <span className="inline-flex items-center gap-2 text-xs text-slate-300">
                    {current ? indicatorOf(current.steps[a.id]).level : "Not assessed"}
                    <CompetencePie step={current ? current.steps[a.id] : null} size={20} label={`${a.label}: ${current ? stepLabel(current.steps[a.id]) : "not assessed"}`} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3"><StandingChip standing={row.standing} /></div>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              {current ? `From the ${current.kind.toLowerCase()} assessment of ${when(current.date)}, recorded by the Risk Specialist. ` : "The Risk Specialist has not recorded an assessment for you yet. "}
              Your overall level is that of your weakest area.
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">My quizzes</div>
            {quizzes.length === 0 ? <BandEmpty>No quiz has been assigned to you.</BandEmpty> : (
              <ul className="space-y-2">
                {quizzes.map((q) => {
                  const quiz = quizOf(state, q.quizId);
                  if (!quiz) return null;
                  const can = allowedQuiz(state, q, actor);
                  const late = quizOverdue(q, today);
                  const answered = q.answers.filter((a) => a !== null).length;
                  return (
                    <li key={q.id} data-quiz={q.id} className="rounded-xl border border-line px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-100">{quiz.title}{q.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</div>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                          <QuizStatusChip q={q} today={today} />
                          {q.status === "Completed"
                            ? <><span className="text-slate-100 font-semibold">{q.score}%</span><Suggestion level={levelForScore(q.score ?? 0)} area={quiz.area} /></>
                            : <span className={late ? "text-rose-300 font-medium" : ""}>{late ? "Was due" : "Due"} {when(q.due)} · {quiz.questions.length} questions{q.status === "In progress" ? ` · ${answered} answered` : ""}</span>}
                        </div>
                      </div>
                      {can.has("take") && <button type="button" onClick={() => setOpenId(q.id)} className={primaryBtn} data-quiz-start><Play size={14} /> {q.status === "In progress" ? "Continue" : "Start"}</button>}
                      {q.status === "Completed" && <button type="button" onClick={() => setOpenId(q.id)} className={ghostBtn} data-quiz-review-open>See the answers</button>}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mt-5 mb-2">My training sessions</div>
            {sessions.length === 0 ? <BandEmpty>You have not been invited to a training session yet.</BandEmpty> : (
              <ul className="space-y-1.5" data-my-sessions>
                {sessions.map((s) => {
                  const status = sessionStatus(s, today);
                  const mark = s.attendance[me.id];
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="text-xs text-slate-400 whitespace-nowrap w-24">{when(s.date)}</span>
                      <span className="text-slate-100">{s.title}</span>
                      <span className="text-xs text-slate-500">{s.type}</span>
                      <span className={`text-xs font-medium ${mark === "Attended" ? "text-emerald-300" : mark === "Did not attend" ? "text-rose-300" : "text-teal-300"}`}>
                        {s.recorded ? mark : status === "Upcoming" ? "Upcoming: you are invited" : "Attendance not recorded yet"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};

/**
 * My training, at the top of Learning & Development. For a champion it shows
 * their level, sessions and quizzes, and runs a quiz one question at a time.
 * Everyone else gets a short note about who is trained here.
 */
export const MyTraining = ({ navigate }: { navigate?: Navigate }) => {
  const state = useCompetenceRecords();
  const user = useGrc((s) => s.user);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const me = actingPerson(state, user);

  if (me) return <ChampionTraining key={me.id} state={state} me={me} actor={user} today={today} />;

  const note = (text: string, action?: { label: string; go: () => void }) => (
    <Card className="p-5 mb-6" data-my-training="none">
      <CardBand icon={GraduationCap} tone="teal" title="My training" hint="Training sessions, quizzes and competency for the Risk & Business Continuity Champions." />
      <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">{text}</p>
      {action && <button type="button" onClick={action.go} className={`${linkBtn} mt-2`} data-open-tracker>{action.label} <ArrowRight size={14} /></button>}
    </Card>
  );

  if (user.role === "GRC Administrator")
    return note(
      "As Risk Specialist you schedule the sessions, assign the quizzes and record each champion's assessment. That is done in Governance, under Champions & competence.",
      navigate ? { label: "Open the competence tracker", go: () => navigate({ module: "Governance", tab: "Champions & competence" }) } : undefined,
    );
  if (user.role === "Risk / BCM Champion")
    return note(`No primary champion is confirmed for ${user.dept} yet, so there is no training record to show. The Head of ${user.dept} or the Risk Specialist nominates one in Governance, under Champions & competence.`);
  return note(
    `Sessions and quizzes here are for each department's Risk & Business Continuity Champions: the primary champion and the backup. ${user.role === "Department Head" ? `You can see how the champions of ${user.dept} are doing, and nominate them, in Governance under Champions & competence. ` : ""}The guides below are open to everyone.`,
    navigate && (user.role === "Department Head" || user.role === "Risk Committee") ? { label: "Open Champions & competence", go: () => navigate({ module: "Governance", tab: "Champions & competence" }) } : undefined,
  );
};
