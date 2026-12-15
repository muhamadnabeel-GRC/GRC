/**
 * Programme status: where each department stands on its risk register, its
 * impact analysis, its continuity plans and its exercises.
 *
 * This is the tracker a risk team usually keeps by hand in a spreadsheet. Here
 * nothing is typed in: every cell is worked out from the records, so it cannot
 * drift from them.
 */
import { EXERCISE_MONTHS, analysisInForce, approvedPlansFor, exerciseOutcome, isPriority, plansFor, processRows, reviewOf as continuityReviewOf, type ContinuityState } from "@/lib/continuity";
import { addMonths } from "@/lib/orgContext";
import { appetiteOf, officialRisks, reviewOf } from "@/lib/riskWorkflow";
import type { GrcSettings, Risk } from "@/types/domain";

export type CellTone = "ok" | "warn" | "bad" | "muted";

export interface StatusCell {
  /** The few words shown in the table */
  text: string;
  tone: CellTone;
  /** The figures behind it, shown when the cell is pointed at */
  detail: string;
  /** A date that belongs with the text, shown small beside it */
  when?: string;
}

export interface DeptStatus {
  dept: string;
  register: StatusCell;
  analysis: StatusCell;
  critical: StatusCell;
  plans: StatusCell;
  exercise: StatusCell;
  recoveryTest: StatusCell;
  /** The one thing to do next, in plain words. Empty when nothing is outstanding. */
  next: string;
  /** How many of the six cells are in order */
  done: number;
}

const cell = (text: string, tone: CellTone, detail: string, when?: string): StatusCell => ({ text, tone, detail, ...(when ? { when } : {}) });
const n = (count: number, one: string, many = one + "s") => `${count} ${count === 1 ? one : many}`;
const RECOVERY_TEST = "Technical recovery test";

export interface ProgrammeInput {
  depts: string[];
  risks: Risk[];
  settings: GrcSettings;
  continuity: Pick<ContinuityState, "analyses" | "plans" | "exercises">;
}

export const programmeStatus = (i: ProgrammeInput, today: string): DeptStatus[] => {
  const rows = processRows(i.continuity.analyses);
  const since = addMonths(today, -EXERCISE_MONTHS);

  return i.depts.map((dept) => {
    /* ── Risk register ── */
    const mine = i.risks.filter((r) => r.dept === dept);
    const registered = officialRisks(mine);
    const pending = mine.length - registered.length;
    const reviewsLate = registered.filter((r) => reviewOf(r, today).overdue).length;
    const needAction = registered.filter((r) => appetiteOf(r, i.settings, today).actionNeeded).length;
    const registerDetail = `${n(registered.length, "risk")} in the register. ${reviewsLate === 1 ? "1 review is" : `${reviewsLate} reviews are`} past the due date. ${needAction === 1 ? "1 risk is" : `${needAction} risks are`} above appetite with nothing in place. ${n(pending, "draft")} not yet approved.`;
    const register = !registered.length ? cell("No risks registered", "bad", registerDetail)
      : reviewsLate ? cell(`${n(reviewsLate, "review")} overdue`, "bad", registerDetail)
      : needAction ? cell(`${n(needAction, "risk")} above appetite`, "warn", registerDetail)
      : cell("Up to date", "ok", registerDetail);

    /* ── Impact analysis ── */
    const a = i.continuity.analyses.find((x) => x.dept === dept);
    const approved = a ? analysisInForce(a) : null;
    const aReview = a ? continuityReviewOf(a, today) : null;
    const analysis = !a ? cell("Not started", "bad", "No impact analysis has been opened for this department.")
      : a.stage !== "Approved" ? cell(approved ? `Version ${a.version}: ${a.stage.toLowerCase()}` : a.stage, approved ? "warn" : a.stage === "Draft" ? "bad" : "warn", approved ? `Version ${approved.version} stays in force while version ${a.version} is ${a.stage === "Draft" ? "drafted" : "approved"}.` : `${a.id} has not been approved yet. It is at: ${a.stage}.`)
      : aReview?.overdue ? cell("Review overdue", "bad", `${a.id} version ${a.version} was due for review on ${a.nextReview}.`)
      : cell(`Approved, version ${a.version}`, "ok", `${a.id} · next review ${a.nextReview ?? "not set"}.`);

    /* ── Critical processes ── */
    const procs = rows.filter((r) => r.dept === dept);
    const priority = procs.filter((r) => isPriority(r.criticality));
    const critical = !a ? cell("Not known yet", "muted", "The impact analysis says which processes are critical.")
      : cell(priority.length ? `Yes, ${priority.length}` : "None", "muted", `${n(procs.length, "process", "processes")} analysed. ${priority.length} rated critical or high${priority.length ? `: ${priority.map((p) => p.title).join("; ")}` : ""}.`);

    /* ── Continuity plans ── */
    const covered = priority.filter((p) => approvedPlansFor(p.id, i.continuity.plans).length > 0);
    const drafting = priority.filter((p) => !covered.includes(p) && plansFor(p.id, i.continuity.plans).length > 0);
    const plans = !a ? cell("Not known yet", "muted", "Whether a plan is required depends on the impact analysis.")
      : !priority.length ? cell("Not required", "muted", "No process is rated critical or high, so no continuity plan is required.")
      : covered.length === priority.length ? cell("Approved", "ok", `All ${n(priority.length, "critical or high process", "critical or high processes")} covered by an approved plan.`)
      : cell(`${covered.length} of ${priority.length} covered`, covered.length || drafting.length ? "warn" : "bad", `${covered.length} of ${n(priority.length, "critical or high process", "critical or high processes")} covered by an approved plan. ${drafting.length} more with a plan still in draft or approval.`);

    /* ── Exercises ── */
    const deptPlans = i.continuity.plans.filter((p) => p.dept === dept);
    const ex = i.continuity.exercises.filter((e) => e.dept === dept && e.status !== "Cancelled");
    const statusOf = (list: typeof ex, what: string, required: boolean): StatusCell => {
      const done = list.filter((e) => e.carriedOutOn).sort((x, y) => (x.carriedOutOn! < y.carriedOutOn! ? 1 : -1));
      const last = done[0], next = list.filter((e) => e.status === "Scheduled").map((e) => e.date).sort()[0];
      if (last && last.carriedOutOn! >= since) {
        const outcome = exerciseOutcome(last) ?? "Carried out";
        return cell(outcome, outcome === "Failed" ? "bad" : outcome === "Passed" ? "ok" : "warn", `${last.id} · ${last.type} · ${last.scope}${next ? ` Next one scheduled for ${next}.` : ""}`, last.carriedOutOn);
      }
      if (next) return cell(next < today ? "Scheduled, now late" : "Scheduled", next < today ? "bad" : "warn", (last ? `The last ${what} was on ${last.carriedOutOn}, more than ${EXERCISE_MONTHS} months ago.` : `No ${what} has been carried out yet.`) + ` The next one is scheduled for ${next}.`, next);
      if (!required) return cell(a ? "Not due yet" : "Not known yet", "muted", a ? `No approved plan for a critical or high process calls for a ${what} yet.` : "Depends on the impact analysis and the plans that follow it.");
      return cell(last ? "Out of date" : "None yet", "bad", `A ${what} is due every ${EXERCISE_MONTHS} months for each approved plan that covers a critical or high process.`, last?.carriedOutOn);
    };
    const needsExercise = covered.length > 0 || deptPlans.some((p) => p.stage === "Approved");
    const exercise = statusOf(ex.filter((e) => e.type !== RECOVERY_TEST), "plan exercise", needsExercise);
    const recoveryTest = statusOf(ex.filter((e) => e.type === RECOVERY_TEST), "technical recovery test", false);

    /* ── What is next ── */
    const next = !registered.length ? "Identify and register the department's risks."
      : reviewsLate ? `Carry out ${n(reviewsLate, "overdue risk review")}.`
      : !a ? "Start the impact analysis."
      : a.stage !== "Approved" ? `Impact analysis ${a.id}: ${a.stage === "Draft" ? "finish and send for sign-off" : a.stage === "With Department Head" ? "waiting for the Department Head" : "waiting for the Risk Specialist"}.`
      : aReview?.overdue ? "Review the impact analysis."
      : priority.length && covered.length < priority.length ? `Approve a continuity plan for ${n(priority.length - covered.length, "more process", "more processes")}.`
      : exercise.tone === "bad" ? "Schedule or repeat the plan exercise."
      : needAction ? `Put a plan or an acceptance in place for ${n(needAction, "risk")} above appetite.`
      : "";

    const cells = [register, analysis, plans, exercise];
    return { dept, register, analysis, critical, plans, exercise, recoveryTest, next, done: cells.filter((c) => c.tone === "ok" || c.tone === "muted").length };
  });
};

export interface ProgrammeTotals {
  depts: number;
  registersCurrent: number;
  analysesApproved: number;
  plansApproved: number;
  /** Departments that need a plan (they have a critical or high process) */
  plansNeeded: number;
  exercised: number;
  /** Departments with nothing outstanding */
  clear: number;
}

export const programmeTotals = (rows: DeptStatus[]): ProgrammeTotals => ({
  depts: rows.length,
  registersCurrent: rows.filter((r) => r.register.tone === "ok").length,
  analysesApproved: rows.filter((r) => r.analysis.tone === "ok").length,
  plansApproved: rows.filter((r) => r.plans.tone === "ok").length,
  plansNeeded: rows.filter((r) => r.plans.text !== "Not required" && r.plans.text !== "Not known yet").length,
  exercised: rows.filter((r) => r.exercise.text.startsWith("Passed")).length,
  clear: rows.filter((r) => !r.next).length,
});

const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** The table as a spreadsheet, for anyone who still wants the file. */
export const programmeCsv = (rows: DeptStatus[]): string =>
  [["Department", "Risk register", "Impact analysis", "Critical processes", "Continuity plans", "Plan exercise", "Technical recovery test", "What is next"],
    ...rows.map((r) => [r.dept, ...[r.register, r.analysis, r.critical, r.plans, r.exercise, r.recoveryTest].map((c) => (c.when ? `${c.text}, ${c.when}` : c.text)), r.next || "Nothing outstanding"])]
    .map((line) => line.map(csvCell).join(",")).join("\r\n");
