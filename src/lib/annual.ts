/**
 * The annual programme: what every department has to do once in each calendar
 * year, and where it stands for a given year.
 *
 *  - business impact analysis: reviewed and approved again every year
 *  - risk register review: every registered risk reviewed in the year
 *  - champion competency review: each champion assessed in the year
 *  - training cycle: each champion attends training and finishes the quizzes
 *
 * Nothing is typed in. Each cell is read from the dated records (approved
 * versions, review dates, assessments, attendance), so a past year stays as
 * it was and the current year moves as the work is done.
 */
import { dayText, overallOf, type CompetenceState } from "@/lib/competence";
import type { ContinuityState } from "@/lib/continuity";
import { officialRisks, wfOf } from "@/lib/riskWorkflow";
import type { Risk } from "@/types/domain";

export type CycleState = "Completed" | "In progress" | "Due" | "Overdue" | "Not started" | "Planned" | "No record";
export type CycleTone = "ok" | "warn" | "bad" | "muted";

export interface CycleCell {
  state: CycleState;
  tone: CycleTone;
  /** The few words shown in the table */
  text: string;
  /** The date that goes with the text: when it was done, or when it is due */
  when?: string;
  whenLabel?: "Done" | "Due" | "Since" | "On";
  /** The records behind the cell, shown when it is pointed at or opened */
  detail: string;
}

export type ActivityKey = "bia" | "register" | "champion" | "training";
export const ACTIVITIES: readonly { key: ActivityKey; label: string; short: string; system: "erm" | "bcms" | "all"; rule: string }[] = [
  { key: "bia", label: "Business impact analysis", short: "Impact analysis", system: "bcms", rule: "Each department reviews its impact analysis and has it approved again once a year, or sooner after a major change." },
  { key: "register", label: "Risk register review", short: "Register review", system: "erm", rule: "Every risk in the department's register is reviewed at least once in the year." },
  { key: "champion", label: "Champion competency review", short: "Champion review", system: "all", rule: "Each Risk / BCM Champion, and the backup where one is confirmed, is assessed against the competency guide once a year." },
  { key: "training", label: "Training cycle", short: "Training", system: "all", rule: "Each champion attends at least one training session in the year and completes the quizzes assigned after it." },
];

export interface DeptCycle extends Record<ActivityKey, CycleCell> {
  dept: string;
  /** How many of the four activities are completed for the year */
  done: number;
}

export interface AnnualInput {
  depts: string[];
  risks: Risk[];
  continuity: Pick<ContinuityState, "analyses">;
  competence: Pick<CompetenceState, "people" | "roles" | "sessions" | "assignments" | "assessments">;
}

const TONE: Record<CycleState, CycleTone> = { Completed: "ok", "In progress": "warn", Due: "warn", Overdue: "bad", "Not started": "bad", Planned: "muted", "No record": "muted" };
const cell = (state: CycleState, text: string, detail: string, when?: string, whenLabel?: CycleCell["whenLabel"], tone?: CycleTone): CycleCell =>
  ({ state, tone: tone ?? TONE[state], text, detail, ...(when ? { when, whenLabel } : {}) });
const inYear = (date: string | undefined, year: number) => !!date && date.slice(0, 4) === String(year);
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const day = dayText;
const yearOf = (today: string) => Number(today.slice(0, 4));
const yearEnd = (year: number) => `${year}-12-31`;

/** The years the tracker offers: last year, this year and next year. */
export const programmeYears = (today: string): number[] => { const y = yearOf(today); return [y - 1, y, y + 1]; };

/* ─────────────────────────── Business impact analysis ─────────────────────────── */

export const annualBia = (analyses: AnnualInput["continuity"]["analyses"], dept: string, year: number, today: string): CycleCell => {
  const a = analyses.find((x) => x.dept === dept);
  const cur = yearOf(today);
  const approved = a?.versions.filter((v) => inYear(v.approvedAt, year)).at(-1);
  if (a && approved) return cell("Completed", "Completed", `${a.id} version ${approved.version} was approved on ${day(approved.approvedAt)} by ${approved.approvedBy}${approved.note ? ` (${approved.note.toLowerCase()})` : ""}.${year === cur && a.nextReview ? ` Next review ${day(a.nextReview)}.` : ""}`, approved.approvedAt, "Done");
  const earlier = a?.versions.filter((v) => v.approvedAt.slice(0, 4) < String(year)).at(-1);
  if (year < cur) return earlier ? cell("Overdue", "Not reviewed", `${a!.id} was last approved on ${day(earlier.approvedAt)} and was not approved again in ${year}.`) : cell("No record", "No record", `No impact analysis was approved for this department in ${year}.`);
  if (year > cur) return a?.nextReview && inYear(a.nextReview, year) ? cell("Planned", "Planned", `${a.id} is due for its yearly review by ${day(a.nextReview)}.`, a.nextReview, "Due") : cell("Planned", "Planned", `The ${year} review is due within the year.`);
  if (!a) return cell("Not started", "Not started", `No impact analysis has been opened for this department. One is due by ${day(yearEnd(year))}.`, yearEnd(year), "Due");
  if (a.stage !== "Approved") {
    const where = a.stage === "Draft" ? "being prepared" : a.stage === "With Department Head" ? "with the Department Head" : "with the Risk Specialist";
    return cell("In progress", a.stage === "Draft" ? "In progress: draft" : a.stage === "With Department Head" ? "In progress: with Head" : "In progress: with Specialist",
      `${a.id} version ${a.version} is ${where}${earlier ? `; version ${earlier.version}, approved on ${day(earlier.approvedAt)}, stays in force` : ""}. It counts for ${year} once it is approved.`, a.nextReview && a.nextReview <= yearEnd(year) ? a.nextReview : yearEnd(year), "Due");
  }
  const due = a.nextReview && a.nextReview <= yearEnd(year) ? a.nextReview : yearEnd(year);
  return due < today
    ? cell("Overdue", "Overdue", `${a.id} was last approved on ${earlier ? day(earlier.approvedAt) : "an earlier date"}. Its yearly review was due on ${day(due)}. Use “Update an impact analysis” to open the ${year} version.`, due, "Since")
    : cell("Due", "Due", `${a.id} was last approved on ${earlier ? day(earlier.approvedAt) : "an earlier date"}. Its ${year} review is due by ${day(due)}. Use “Update an impact analysis” to open the new version.`, due, "Due");
};

/* ─────────────────────────── Risk register review ─────────────────────────── */

/**
 * The year a risk was last reviewed in, as far as the record shows: the review
 * date when there is one. For the running year only, a risk with no dated
 * review counts as reviewed when its next review falls in the following year
 * (reviews are never more than twelve months apart).
 */
const reviewedIn = (r: Risk, year: number, current: boolean): boolean => {
  const w = wfOf(r);
  const last = w.review.last ?? w.assessment.versions.at(-1)?.releasedAt;
  if (last) return inYear(last, year) || w.assessment.versions.some((v) => inYear(v.releasedAt, year));
  // No dated review on the record: only the running year is inferred, from the next review falling in the year after.
  return current && !!w.review.due && inYear(w.review.due, year + 1);
};

export const annualRegister = (risks: Risk[], dept: string, year: number, today: string): CycleCell => {
  const mine = officialRisks(risks.filter((r) => r.dept === dept));
  const cur = yearOf(today);
  const done = mine.filter((r) => reviewedIn(r, year, year === cur));
  const rest = mine.filter((r) => !done.includes(r));
  const dues = rest.map((r) => wfOf(r).review.due).filter((d): d is string => !!d && (year <= cur || inYear(d, year))).sort();
  if (!mine.length) return year === cur ? cell("Not started", "No risks registered", "The department has no risks in the register, so there is nothing to review. Identify and register its risks.") : cell("No record", "No record", `No registered risks on record for ${year}.`);
  const base = `${done.length} of ${n(mine.length, "registered risk")} reviewed in ${year}.`;
  if (done.length === mine.length) return cell("Completed", "Completed", `${base} Every risk in the register was reviewed during the year.`);
  if (year < cur) return done.length ? cell("Overdue", `${done.length} of ${mine.length} reviewed`, `${base} The others have no review on record for that year.`) : cell("No record", "No record", `No review dated ${year} is on record for the risks now in the register.`);
  if (year > cur) return cell("Planned", "Planned", `${n(mine.length, "risk")} to review in ${year}.${dues[0] ? ` The first falls due on ${day(dues[0])}.` : ""}`, dues[0], "Due");
  const late = rest.filter((r) => { const d = wfOf(r).review.due; return !!d && d < today; });
  if (late.length) return cell("Overdue", `${done.length} of ${mine.length} reviewed`, `${base} ${n(late.length, "review")} past the due date: ${late.map((r) => r.id).join(", ")}.`, dues[0], "Since");
  return cell(done.length ? "In progress" : "Due", `${done.length} of ${mine.length} reviewed`, `${base} Still to review: ${rest.map((r) => r.id).join(", ")}.`, dues[0] && dues[0] <= yearEnd(year) ? dues[0] : yearEnd(year), "Due");
};

/* ─────────────────────────── Champions: competency review and training ─────────────────────────── */

const holders = (c: AnnualInput["competence"], dept: string) => {
  const role = c.roles.find((r) => r.dept === dept);
  const ids = [role?.primary.personId, role?.backup.personId].filter((x): x is string => !!x);
  return { primary: role?.primary.personId, people: ids.map((id) => ({ id, name: c.people.find((p) => p.id === id)?.name ?? id })) };
};
const noChampion = (year: number, cur: number): CycleCell => (year === cur
  ? cell("Not started", "No champion", "No Risk / BCM Champion is confirmed for this department. Nominate one under Champions & competence.")
  : cell("No record", "No record", "No champion is on record for this department."));

export const annualChampion = (c: AnnualInput["competence"], dept: string, year: number, today: string): CycleCell => {
  const cur = yearOf(today);
  const h = holders(c, dept);
  if (!h.primary) return noChampion(year, cur);
  const latest = (id: string) => c.assessments.filter((a) => a.personId === id && inYear(a.date, year)).sort((x, y) => (x.date < y.date ? -1 : 1)).at(-1);
  const assessed = h.people.filter((p) => latest(p.id));
  const lines = h.people.map((p) => { const a = latest(p.id); return a ? `${p.name}: ${overallOf(a)} (${a.kind.toLowerCase()} assessment, ${day(a.date)})` : `${p.name}: not assessed in ${year}`; }).join("; ");
  const lastDate = assessed.map((p) => latest(p.id)!.date).sort().at(-1);
  if (assessed.length === h.people.length) return cell("Completed", "Completed", `${lines}.`, lastDate, "Done");
  if (year < cur) return assessed.length ? cell("Overdue", `${assessed.length} of ${h.people.length} assessed`, `${lines}.`, lastDate, "Done") : cell("No record", "No record", `No competency assessment dated ${year} is on record.`);
  if (year > cur) return cell("Planned", "Planned", `${n(h.people.length, "champion")} to assess in ${year}: ${h.people.map((p) => p.name).join(", ")}.`);
  return cell(assessed.length ? "In progress" : "Due", assessed.length ? `${assessed.length} of ${h.people.length} assessed` : "Due", `${lines}.`, yearEnd(year), "Due");
};

export const annualTraining = (c: AnnualInput["competence"], dept: string, year: number, today: string): CycleCell => {
  const cur = yearOf(today);
  const h = holders(c, dept);
  if (!h.primary) return noChampion(year, cur);
  const sessions = c.sessions.filter((s) => inYear(s.date, year));
  const attended = (id: string) => sessions.filter((s) => s.attendance[id] === "Attended");
  const open = (id: string) => c.assignments.filter((q) => q.personId === id && inYear(q.due, year) && q.status !== "Completed");
  const upcoming = sessions.filter((s) => s.date >= today && h.people.some((p) => s.invited.includes(p.id))).map((s) => s.date).sort()[0];
  const went = h.people.filter((p) => attended(p.id).length > 0);
  const quizzes = h.people.reduce((sum, p) => sum + open(p.id).length, 0);
  const lines = h.people.map((p) => `${p.name}: ${n(attended(p.id).length, "session")} attended${open(p.id).length ? `, ${n(open(p.id).length, "quiz", "quizzes")} not finished` : ""}`).join("; ");
  const lastDate = h.people.flatMap((p) => attended(p.id).map((s) => s.date)).sort().at(-1);
  if (went.length === h.people.length && !quizzes) return cell("Completed", "Completed", `${lines}.`, lastDate, "Done");
  if (year < cur) return went.length ? cell("Overdue", `${went.length} of ${h.people.length} trained`, `${lines}.`, lastDate, "Done") : cell("No record", "No record", `No training attendance dated ${year} is on record.`);
  if (year > cur) return upcoming ? cell("Planned", "Session planned", `${lines}. The first session is on ${day(upcoming)}.`, upcoming, "On") : cell("Planned", "Planned", `No session is scheduled for ${year} yet.`);
  if (went.length === h.people.length) return cell("In progress", `${n(quizzes, "quiz", "quizzes")} to finish`, `${lines}.`, yearEnd(year), "Due");
  if (went.length) return cell("In progress", `${went.length} of ${h.people.length} trained`, `${lines}.`, upcoming ?? yearEnd(year), upcoming ? "On" : "Due");
  return upcoming ? cell("Due", "Session planned", `${lines}. The next session is on ${day(upcoming)}.`, upcoming, "On") : cell("Due", "Due", `${lines}. No further session is scheduled in ${year}.`, yearEnd(year), "Due");
};

/* ─────────────────────────── The year, by department ─────────────────────────── */

export const annualProgramme = (i: AnnualInput, year: number, today: string): DeptCycle[] =>
  i.depts.map((dept) => {
    const row = {
      bia: annualBia(i.continuity.analyses, dept, year, today),
      register: annualRegister(i.risks, dept, year, today),
      champion: annualChampion(i.competence, dept, year, today),
      training: annualTraining(i.competence, dept, year, today),
    };
    return { dept, ...row, done: ACTIVITIES.filter((a) => row[a.key].state === "Completed").length };
  });

export interface ActivityTotal { key: ActivityKey; completed: number; inProgress: number; due: number; overdue: number; notStarted: number; of: number }
export const annualTotals = (rows: DeptCycle[]): ActivityTotal[] =>
  ACTIVITIES.map((a) => ({
    key: a.key, of: rows.length,
    completed: rows.filter((r) => r[a.key].state === "Completed").length,
    inProgress: rows.filter((r) => r[a.key].state === "In progress").length,
    due: rows.filter((r) => r[a.key].state === "Due").length,
    overdue: rows.filter((r) => r[a.key].state === "Overdue").length,
    notStarted: rows.filter((r) => r[a.key].state === "Not started").length,
  }));

const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** The year as a spreadsheet, in the layout of a programme tracker. */
export const annualCsv = (rows: DeptCycle[], year: number): string =>
  [["Department", ...ACTIVITIES.map((a) => `${a.label} ${year}`), "Completed (of 4)"],
    ...rows.map((r) => [r.dept, ...ACTIVITIES.map((a) => { const c = r[a.key]; return c.when ? `${c.text} (${c.whenLabel?.toLowerCase()} ${c.when})` : c.text; }), String(r.done)])]
    .map((line) => line.map(csvCell).join(",")).join("\r\n");
