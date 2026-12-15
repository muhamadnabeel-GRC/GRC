"use client";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, ClipboardPen, Gauge } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { InfoTip } from "@/components/ui/InfoTip";
import { Reveal } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import {
  AREAS, AREA_IDS, ASSESSMENT_KINDS, CHAMPION_REQUIRED, INDICATORS, PENDING_LABEL, SLOT_LABEL, areaLabel, assessmentPrefill, assessmentsOf, canAssess, indicatorOf, isStep,
  overallOf, personPath, personTimeline, quizOf, quizSuggestion, sessionStatus, standingOf, standingText, trackerRows, weakestStep,
  type Actor, type AreaId, type AssessmentKind, type CompetenceState, type Step, type TrackerRow,
} from "@/lib/competence";
import { toast } from "@/lib/toast";
import { Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { when } from "@/modules/incidents/ui";
import { useCompetence } from "@/store/competence";
import { AreaPies, CompetencePie, LevelChip, QuizStatusChip, StandingChip, SubHead, Suggestion, stepLabel } from "./parts";

const PIES_TIP = `The four pies, left to right: ${AREAS.map((a) => a.label).join(", ")}. Point at a pie to read its level.`;

/* ─────────────────────────── Recording an assessment ─────────────────────────── */

const AssessForm = ({ state, row, today, onClose }: { state: CompetenceState; row: TrackerRow; today: string; onClose: () => void }) => {
  const id = row.person.id;
  const [prefill] = useState(() => assessmentPrefill(state, id));
  const hasEarlier = !!row.initial;
  const [kind, setKind] = useState<AssessmentKind>(hasEarlier ? "Post-training" : "Initial");
  const [date, setDate] = useState(today);
  const [steps, setSteps] = useState<Record<AreaId, Step | null>>(() => ({ bia: prefill.bia.step, ra: prefill.ra.step, bcp: prefill.bcp.step, test: prefill.test.step }));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const complete = AREA_IDS.every((a) => isStep(steps[a]));
  const chosen = complete ? (steps as Record<AreaId, Step>) : undefined;
  const save = () => {
    const res = useCompetence.getState().recordAssessment(id, { kind, date, steps, note });
    if (!res.ok) return setError(res.error ?? "The assessment was refused.");
    toast(`${kind} assessment recorded for ${row.person.name}.`, "success");
    onClose();
  };
  return (
    <Reveal className="rounded-2xl border border-line bg-white/70 p-4 mt-3">
      <div className="text-sm font-semibold text-slate-100">Record an assessment for {row.person.name}</div>
      <p className="text-xs text-slate-400 mt-0.5">Choose the step for each of the four areas. Where a quiz was completed since the last assessment, its suggestion is filled in for you to confirm or change.</p>
      <div className="grid sm:grid-cols-2 gap-3 mt-3 max-w-md">
        <Field label="Kind"><select value={kind} onChange={(e) => setKind(e.target.value as AssessmentKind)} className={selectCls} data-assess-kind>{ASSESSMENT_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Date"><input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} data-assess-date /></Field>
      </div>
      <div className="mt-3 grid md:grid-cols-2 gap-3">
        {AREAS.map((a) => {
          const value = steps[a.id];
          const pre = prefill[a.id];
          return (
            <div key={a.id} className={`rounded-xl border px-3 py-2.5 ${pre.pending && value === null ? "border-amber-400/50 bg-amber-900" : "border-line"}`} data-assess-area={a.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-100">{a.label}</span>
                <span className="text-xs text-slate-300">{value === null ? (pre.pending ? PENDING_LABEL : "Not chosen") : `${indicatorOf(value).level} (${indicatorOf(value).competency})`}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-2" role="radiogroup" aria-label={`${a.label}: step`}>
                {INDICATORS.map((i) => (
                  <button key={i.step} type="button" role="radio" aria-checked={value === i.step} title={stepLabel(i.step)} onClick={() => setSteps({ ...steps, [a.id]: i.step })} data-assess-step={`${a.id}:${i.step}`}
                    className={`rounded-lg p-1.5 ${value === i.step ? "bg-teal-900 ring-2 ring-teal-500" : "hover:bg-inset-2"}`}>
                    <CompetencePie step={i.step} size={22} />
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5 leading-snug">{pre.source}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 rounded-xl bg-inset px-3 py-2 text-sm text-slate-200 flex flex-wrap items-center gap-2" data-assess-preview>
        {chosen ? (
          <>
            Overall: <LevelChip level={overallOf({ steps: chosen })} />
            <span className="text-xs text-slate-400">the weakest area decides ({AREAS.filter((a) => chosen[a.id] === weakestStep(chosen)).map((a) => a.label).join(", ")})</span>
            <span className="text-xs text-slate-300">· {standingText(standingOf({ steps: chosen }, row.required))}</span>
          </>
        ) : <span className="text-slate-400">The overall competency shows here once every area has a step.</span>}
      </div>
      <Field label="Note (optional)" className="mt-3"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: what the step is based on, or what to work on next" className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-3">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-assess-save>Record the assessment</button>
      </div>
    </Reveal>
  );
};

/* ─────────────────────────── One person's full record ─────────────────────────── */

const PersonRecord = ({ state, row, actor, today }: { state: CompetenceState; row: TrackerRow; actor: Actor; today: string }) => {
  const [assessing, setAssessing] = useState(false);
  const id = row.person.id;
  const all = assessmentsOf(state, id);
  const quizzes = state.assignments.filter((q) => q.personId === id).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
  const sessions = state.sessions.filter((s) => s.invited.includes(id)).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div data-person-record={id}>
      <ProgressTrack steps={personPath(state, id, today)} label={`${row.person.name}: path to meeting the requirement`} />
      <div className="text-xs text-slate-400 mt-3">{row.person.email}{row.person.phone ? ` · ${row.person.phone}` : ""}</div>

      <SubHead right={canAssess(actor) && !assessing ? <button type="button" onClick={() => setAssessing(true)} className={primaryBtn} data-assess><ClipboardPen size={14} /> Record an assessment</button> : undefined}>Assessments over time</SubHead>
      {all.length === 0 ? <BandEmpty>No assessment has been recorded yet. The Risk Specialist records the initial assessment.</BandEmpty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-assessments>
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1.5 pr-3 font-medium">Date</th>
                <th className="py-1.5 pr-3 font-medium">Kind</th>
                {AREAS.map((a) => <th key={a.id} className="py-1.5 pr-3 font-medium">{a.short}</th>)}
                <th className="py-1.5 pr-3 font-medium">Overall</th>
                <th className="py-1.5 font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {all.map((a) => (
                <tr key={a.id} className="border-t border-line align-top" data-assessment={a.id}>
                  <td className="py-2 pr-3 text-slate-300 whitespace-nowrap">{when(a.date)}{a.sample && <span className="ml-1.5 align-middle"><SampleTag /></span>}</td>
                  <td className="py-2 pr-3 text-slate-100 whitespace-nowrap">{a.kind}</td>
                  {AREAS.map((x) => (
                    <td key={x.id} className="py-2 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-300"><CompetencePie step={a.steps[x.id]} label={`${x.label}: ${stepLabel(a.steps[x.id])}`} />{indicatorOf(a.steps[x.id]).level}</span>
                    </td>
                  ))}
                  <td className="py-2 pr-3"><LevelChip level={overallOf(a)} /></td>
                  <td className="py-2 text-xs text-slate-400 max-w-[18rem]">{a.note || "None"}<span className="block text-slate-500">Recorded by {a.by}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!canAssess(actor) && <p className="text-xs text-slate-500 mt-2">Only the Risk Specialist records an assessment.</p>}
      {assessing && <AssessForm state={state} row={row} today={today} onClose={() => setAssessing(false)} />}

      <div className="grid lg:grid-cols-2 gap-x-8">
        <div>
          <SubHead>Quizzes</SubHead>
          {quizzes.length === 0 ? <div className="text-sm text-slate-400">No quiz has been assigned.</div> : (
            <ul className="space-y-1.5">
              {quizzes.map((q) => {
                const quiz = quizOf(state, q.quizId);
                const suggestion = quizSuggestion(q);
                return (
                  <li key={q.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="text-slate-100">{quiz?.title ?? "Quiz"}</span>
                    <QuizStatusChip q={q} today={today} />
                    {q.status === "Completed" ? <span className="text-slate-100 font-semibold tabular-nums">{q.score}%</span> : <span className="text-xs text-slate-500">Due {when(q.due)}</span>}
                    {suggestion && quiz && <Suggestion level={suggestion} area={quiz.area} />}
                    {q.recordedBy && <span className="text-xs text-slate-500">recorded by the Risk Specialist</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div>
          <SubHead>Training sessions</SubHead>
          {sessions.length === 0 ? <div className="text-sm text-slate-400">Not invited to a session yet.</div> : (
            <ul className="space-y-1.5">
              {sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="text-slate-400 text-xs whitespace-nowrap">{when(s.date)}</span>
                  <span className="text-slate-100">{s.title}</span>
                  <span className={`text-xs font-medium ${s.attendance[id] === "Attended" ? "text-emerald-300" : s.attendance[id] === "Did not attend" ? "text-rose-300" : "text-slate-400"}`}>
                    {s.recorded ? s.attendance[id] : sessionStatus(s, today) === "Upcoming" ? "Invited" : "Attendance not recorded yet"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <SubHead>Change history</SubHead>
      <ChangeHistory entries={personTimeline(state, id)} limit={5} />
    </div>
  );
};

/* ─────────────────────────── The tracker ─────────────────────────── */

type Filter = "all" | "gap" | "meets" | "none";
const FILTERS: { id: Filter; label: string }[] = [{ id: "all", label: "Everyone" }, { id: "gap", label: "With a gap" }, { id: "meets", label: "Meeting the requirement" }, { id: "none", label: "Not assessed" }];

/** One row per champion: required level, training attended, the first and latest assessment, the latest quiz, and whether the requirement is met. */
export const TrackerView = ({ state, actor, today, focus }: { state: CompetenceState; actor: Actor; today: string; focus?: string }) => {
  const [openId, setOpenId] = useState<string | null>(() => state.people.find((p) => p.id === focus)?.id ?? null);
  const [filter, setFilter] = useState<Filter>("all");
  const rows = trackerRows(state, today);
  const shown = rows.filter((r) => filter === "all" || (filter === "gap" && r.standing.state === "Gap") || (filter === "meets" && r.standing.state === "Meets") || (filter === "none" && r.standing.state === "Not assessed"));
  const meeting = rows.filter((r) => r.standing.state === "Meets").length;

  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={Gauge} tone="teal" title="Competence tracker" count={rows.length}
        hint={`${meeting} of ${rows.length} champions meet the required level (${CHAMPION_REQUIRED} in every area). Open a person to see their full record.`}
        right={
          <label className="text-xs text-slate-400 flex items-center gap-1.5">Show
            <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-100" data-tracker-filter>
              {FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        } />
      {shown.length === 0 ? <div className="p-5"><BandEmpty>{rows.length ? "Nobody matches this filter." : "No champion is confirmed yet. Nominate champions under “Who holds each role”."}</BandEmpty></div> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-tracker>
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                <th className="px-3 py-3" />
                <th className="px-3 py-3 font-medium">Champion</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Required level</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Sessions attended</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Initial assessment <InfoTip term="Reading the pies" text={PIES_TIP} /></th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Latest quiz</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Latest assessment <InfoTip term="Reading the pies" text={PIES_TIP} /></th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Against the requirement</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const open = openId === r.person.id;
                const toggle = () => setOpenId(open ? null : r.person.id);
                return (
                  <Fragment key={r.person.id}>
                    <tr data-tracker-row={r.person.id} tabIndex={0} aria-expanded={open} onClick={toggle} onKeyDown={(e) => { if (e.key === "Enter") toggle(); }}
                      className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none align-top">
                      <td className="pl-4 pr-1 py-3 text-slate-400">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-3 py-3">
                        <div className="text-slate-100 font-medium whitespace-nowrap">{r.person.name}{r.person.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</div>
                        <div className="text-xs text-slate-500 whitespace-nowrap">{SLOT_LABEL[r.slot]} · {r.dept}</div>
                      </td>
                      <td className="px-3 py-3"><LevelChip level={r.required} /></td>
                      <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{r.held ? <><span className="text-slate-100 font-medium tabular-nums">{r.attended} of {r.held}</span> <span className="text-xs text-slate-500">sessions</span></> : <span className="text-xs text-slate-500">No session held yet</span>}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {r.initial ? <div className="flex items-center gap-2"><AreaPies steps={r.initial.steps} /><span className="text-xs text-slate-300">{overallOf(r.initial)}</span></div> : <span className="text-xs text-slate-500">Not assessed</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {r.latestQuiz ? (
                          <div>
                            <span className="text-slate-100 font-semibold tabular-nums">{r.latestQuiz.assignment.score}%</span> <span className="text-xs text-slate-500">{areaLabel(r.latestQuiz.quiz.area)}</span>
                            <div className="mt-0.5"><Suggestion level={r.latestQuiz.suggestion} area={r.latestQuiz.quiz.area} /></div>
                          </div>
                        ) : <span className="text-xs text-slate-500">None completed</span>}
                        {r.openQuizzes > 0 && <div className={`text-xs mt-0.5 ${r.overdueQuizzes ? "text-rose-300 font-medium" : "text-slate-500"}`}>{r.openQuizzes} to complete{r.overdueQuizzes ? `, ${r.overdueQuizzes} overdue` : ""}</div>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {r.latest ? (
                          <div>
                            <div className="flex items-center gap-2"><AreaPies steps={r.latest.steps} /><span className="text-xs text-slate-300">{overallOf(r.latest)}</span></div>
                            <div className="text-xs text-slate-500 mt-0.5">{r.latest.kind}, {when(r.latest.date)}</div>
                          </div>
                        ) : <span className="text-xs text-slate-500">{r.initial ? "None since the initial one" : "Not assessed"}</span>}
                      </td>
                      <td className="px-3 py-3 max-w-[15rem]"><StandingChip standing={r.standing} /></td>
                    </tr>
                    {open && (
                      <tr className="border-t border-line bg-inset/40">
                        <td />
                        <td colSpan={7} className="px-3 py-4"><PersonRecord state={state} row={r} actor={actor} today={today} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
