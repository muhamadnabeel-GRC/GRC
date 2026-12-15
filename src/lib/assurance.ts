/**
 * Assurance rules: compliance assessments, the governance calendar, the
 * decisions log and management reviews, plus the table of who approves what.
 *
 * Pure rules, no screen or storage code. Each command checks who is acting,
 * returns a plain-language reason when it refuses, and adds a dated line to
 * the record's own history when it succeeds.
 */
import { clauseKey, isGap, openingStatus } from "@/lib/compliance";
import { acceptanceRoute, planRoute } from "@/lib/riskWorkflow";
import { levelsAboveAppetite } from "@/lib/settings";
import { ATTENTION_LEVELS } from "@/lib/methodology";
import type {
  ActionPriority, ActivityEntry, ChangeEntry, ClauseAssessment, ClauseStatus, CorrectiveAction, GovDecision, GovDecisionStatus, GovEvent,
  GovEventKind, GovEventStatus, GrcSettings, ManagementReview, ResidualClass, Role, Standard, StandardClause,
} from "@/types/domain";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

type Refused = { ok: false; error: string };
const no = (error: string): Refused => ({ ok: false, error });

const isDate = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const short = (t: string, n = 140): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t) || "blank";
const line = (a: Actor, now: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: now, by: a.name, role: a.title, action, ...extra });
const diff = (pairs: [string, string, string][]): { field: string; before: string; after: string }[] =>
  pairs.filter(([, b, c]) => b !== c).map(([field, before, after]) => ({ field, before: short(before), after: short(after) }));

/** Next free reference with a prefix: GC-001, GC-002, … */
export const nextRef = (prefix: string, ids: string[]): string => {
  const n = Math.max(0, ...ids.filter((x) => x.startsWith(`${prefix}-`)).map((x) => parseInt(x.slice(prefix.length + 1), 10) || 0)) + 1;
  return `${prefix}-${String(n).padStart(3, "0")}`;
};

export const PRIORITIES: readonly ActionPriority[] = ["Critical", "High", "Medium", "Low"];
/** Source wording of the corrective actions raised here, as the action register lists its sources. */
export const GAP_SOURCE = "Compliance gap";
export const REVIEW_SOURCE = "Management review";

/* ─────────────────────────── Roles ─────────────────────────── */

export const isSpecialist = (a: Actor): boolean => a.role === "GRC Administrator";
/** Only the Risk Specialist assesses requirements and raises the corrective action for a gap. */
export const canAssess = isSpecialist;
/** The Risk Specialist and the Risk Committee record governance items; everyone else reads. */
export const canRecordGovernance = (a: Actor): boolean => a.role === "GRC Administrator" || a.role === "Risk Committee";

const ASSESS_ONLY = "Only the Risk Specialist can assess a requirement.";
const GOV_ONLY = "Only the Risk Specialist and the Risk Committee can record governance items.";

/* ─────────────────────────── Compliance: assessing a requirement ─────────────────────────── */

export interface AssessInput {
  status: ClauseStatus;
  evidenceRef: string;
  note: string;
  nextReview: string;
}

export type AssessResult = { ok: true; assessment: ClauseAssessment } | Refused;

/** True once someone has assessed the requirement (a record can exist earlier, to hold a corrective action raised on the opening status). */
export const isAssessed = (a: ClauseAssessment | undefined): a is ClauseAssessment => !!a && !!a.assessedAt;

/** The record a requirement starts from when it has none: its opening status, not yet assessed by anyone. */
const openingRecord = (standardId: string, clause: StandardClause): ClauseAssessment => ({
  standardId, ref: clause.ref, status: openingStatus(clause), evidenceRef: "", note: "", assessedBy: "", assessedAt: "", nextReview: clause.next, history: [],
});

/**
 * Records the assessment of one requirement. Evidence is required when it is
 * met or partly met, and a note is required whenever the status changes.
 */
export const assessClause = (standardId: string, clause: StandardClause, current: ClauseAssessment | undefined, input: AssessInput, a: Actor, now: string): AssessResult => {
  if (!canAssess(a)) return no(ASSESS_ONLY);
  const prev = current ?? openingRecord(standardId, clause);
  const status = input.status, evidenceRef = input.evidenceRef.trim(), note = input.note.trim(), nextReview = input.nextReview.trim();
  if (!["Met", "Partly met", "Not met", "Not applicable"].includes(status)) return no("Choose a status: Met, Partly met, Not met or Not applicable.");
  if ((status === "Met" || status === "Partly met") && !evidenceRef) return no(`Give the evidence reference. A requirement cannot be recorded as ${status.toLowerCase()} without saying where the evidence is kept.`);
  if (status !== prev.status && !note) return no(`Add a note saying why the status changes from ${prev.status} to ${status}.`);
  if (status === "Not applicable" && !note) return no("Add a note saying why this requirement does not apply.");
  if (status !== "Not applicable") {
    if (!isDate(nextReview)) return no("Give the date of the next review.");
    if (nextReview < now.slice(0, 10)) return no("The next review date cannot be in the past.");
  }
  const first = !isAssessed(current);
  const changes = diff([["Evidence reference", prev.evidenceRef, evidenceRef], ["Next review", prev.nextReview, nextReview], ...(first ? [] : ([["Note", prev.note, note]] as [string, string, string][]))]);
  if (!first && status === prev.status && !changes.length) return no("Nothing was changed.");
  const entry = line(a, now, first ? (status === prev.status ? "Requirement assessed: opening status confirmed" : "Requirement assessed") : status === prev.status ? "Assessment updated" : "Requirement reassessed", {
    ...(status !== prev.status ? { from: prev.status, to: status } : {}),
    reason: note || undefined,
    changes: changes.filter((c) => c.field !== "Note"),
  });
  return {
    ok: true,
    assessment: { ...prev, status, evidenceRef, note, nextReview: status === "Not applicable" && !isDate(nextReview) ? "" : nextReview, assessedBy: a.name, assessedAt: now, sample: undefined, history: [...prev.history, entry] },
  };
};

/* ─────────────────────────── Corrective actions raised from a record ─────────────────────────── */

export interface ActionInput {
  desc: string;
  owner: string;
  target: string;
  priority: ActionPriority;
}

const actionProblem = (input: ActionInput, today: string): string | null => {
  if (!input.desc.trim()) return "Say what has to be done.";
  if (!input.owner.trim()) return "Name the person who owns the action.";
  if (!isDate(input.target)) return "Give the target date.";
  if (input.target < today) return "The target date cannot be in the past.";
  if (!PRIORITIES.includes(input.priority)) return "Choose a priority.";
  return null;
};

/** A linked action stops a second one being raised until it is closed or cancelled. */
const stillOpen = (actionId: string | undefined, linkedStatus: string | undefined): boolean =>
  !!actionId && linkedStatus !== undefined && !["closed", "cancelled"].includes(linkedStatus.trim().toLowerCase());

export type GapActionResult = { ok: true; assessment: ClauseAssessment; action: CorrectiveAction } | Refused;

/**
 * Raises the corrective action for a gap and remembers it on the requirement,
 * so it cannot be raised twice. `linkedStatus` is the status of the action
 * already linked, when it still exists.
 */
export const raiseGapAction = (
  standard: Pick<Standard, "id" | "name">, clause: StandardClause, current: ClauseAssessment | undefined, linkedStatus: string | undefined,
  input: ActionInput, actionId: string, a: Actor, now: string,
): GapActionResult => {
  if (!canAssess(a)) return no("Only the Risk Specialist can raise the corrective action for a gap.");
  const prev = current ?? openingRecord(standard.id, clause);
  if (!isGap(prev.status)) return no("A corrective action is raised only for a requirement that is partly met or not met.");
  if (stillOpen(prev.actionId, linkedStatus)) return no(`Corrective action ${prev.actionId} is already open for this requirement.`);
  const problem = actionProblem(input, now.slice(0, 10));
  if (problem) return no(problem);
  const action: CorrectiveAction = {
    id: actionId, source: GAP_SOURCE, desc: input.desc.trim(), risk: null, owner: input.owner.trim(), target: input.target, priority: input.priority,
    status: "Open", clause: `${standard.name} · ${clause.ref}`, dept: "GRC",
  };
  const entry = line(a, now, `Corrective action ${actionId} raised for this gap`, { reason: prev.actionId ? `Follows ${prev.actionId}, which is no longer open.` : undefined, changes: diff([["Owner", "", action.owner], ["Target date", "", action.target]]) });
  return { ok: true, action, assessment: { ...prev, actionId, history: [...prev.history, entry] } };
};

/* ─────────────────────────── Governance calendar ─────────────────────────── */

/** The meetings and reports the framework requires each year. */
export const CYCLE_KINDS: readonly GovEventKind[] = ["Risk Committee meeting", "Champions meeting", "Champion reports", "Consolidated report", "Programme indicators"];
/** The activities of the annual programme plan: what the risk team sets out to do in the year. */
export const PROGRAMME_KINDS: readonly GovEventKind[] = ["Management review", "Training or awareness", "Register and analysis review", "Exercise or drill", "Audit or inspection", "Programme activity"];
export const GOV_KINDS: readonly GovEventKind[] = [...CYCLE_KINDS, ...PROGRAMME_KINDS];

/** What the framework requires of each kind of item, or what the item is for. */
export const GOV_RULE: Record<GovEventKind, string> = {
  "Risk Committee meeting": "The Risk Committee meets twice a year.",
  "Champions meeting": "The Risk Specialist meets the Champions twice a year.",
  "Champion reports": "Champions report to the Risk Specialist every six months.",
  "Consolidated report": "The Risk Specialist gives the Risk Committee a consolidated report at least once a year.",
  "Programme indicators": "Programme indicators are reported every quarter.",
  "Management review": "Top management reviews the three management systems at planned intervals. Record the full review under Management reviews.",
  "Training or awareness": "A training or awareness session for leaders, Champions or staff. Attendance by Champions is recorded under Champions & competence.",
  "Register and analysis review": "Department risk registers and impact analyses are reviewed at least once a year.",
  "Exercise or drill": "A continuity exercise, recovery test or emergency drill. The result of a plan exercise is recorded in Business Continuity.",
  "Audit or inspection": "An internal or external audit, or an inspection. Findings are raised as corrective actions.",
  "Programme activity": "Any other planned activity of the yearly programme.",
};

const MEETINGS: readonly GovEventKind[] = ["Risk Committee meeting", "Champions meeting", "Management review", "Training or awareness"];
/** A meeting or a session: something with a date held, attendees and an outcome. */
export const isMeeting = (k: GovEventKind): boolean => MEETINGS.includes(k);
export const isProgramme = (k: GovEventKind): boolean => PROGRAMME_KINDS.includes(k);
/** The word for "done" that fits the kind: a meeting is held, a report delivered, an activity completed. */
export const doneWord = (k: GovEventKind): "Held" | "Delivered" | "Completed" => (isMeeting(k) ? "Held" : isProgramme(k) ? "Completed" : "Delivered");
/** What the item is, for a sentence: "the meeting", "the report", "the activity". */
export const kindNoun = (k: GovEventKind): "meeting" | "report" | "activity" => (isMeeting(k) ? "meeting" : isProgramme(k) ? "activity" : "report");

/** Planned until it is held; overdue once the due date has passed without it. */
export const eventStatus = (e: Pick<GovEvent, "due" | "held">, today: string): GovEventStatus => (e.held ? "Held" : e.due < today ? "Overdue" : "Planned");
/** The status in the words used on screen: a report is "Delivered" where a meeting is "Held". */
export const eventStatusLabel = (e: Pick<GovEvent, "due" | "held" | "kind">, today: string): string => {
  const s = eventStatus(e, today);
  return s === "Held" ? doneWord(e.kind) : s;
};

/** The framework's cycle for one year: what is due and when. */
export const cycleFor = (year: number): { kind: GovEventKind; title: string; due: string }[] => [
  { kind: "Programme indicators", title: "Programme indicators, first quarter", due: `${year}-03-31` },
  { kind: "Champions meeting", title: "Risk Specialist meets the Champions, first half", due: `${year}-05-20` },
  { kind: "Champion reports", title: "Champions report to the Risk Specialist, first half", due: `${year}-05-31` },
  { kind: "Risk Committee meeting", title: "Risk Committee meeting, first half", due: `${year}-06-15` },
  { kind: "Programme indicators", title: "Programme indicators, second quarter", due: `${year}-06-30` },
  { kind: "Programme indicators", title: "Programme indicators, third quarter", due: `${year}-09-30` },
  { kind: "Champions meeting", title: "Risk Specialist meets the Champions, second half", due: `${year}-11-18` },
  { kind: "Champion reports", title: "Champions report to the Risk Specialist, second half", due: `${year}-11-30` },
  { kind: "Risk Committee meeting", title: "Risk Committee meeting, second half", due: `${year}-12-10` },
  { kind: "Consolidated report", title: "Consolidated report to the Risk Committee", due: `${year}-12-10` },
  { kind: "Programme indicators", title: "Programme indicators, fourth quarter", due: `${year}-12-31` },
];

/**
 * A starting point for the year's programme plan: the activities a risk, continuity
 * and security programme usually runs. Dates are suggestions and each can be moved.
 */
export const programmeFor = (year: number): { kind: GovEventKind; title: string; due: string }[] => [
  { kind: "Programme activity", title: "Annual programme plan approved", due: `${year}-01-20` },
  { kind: "Management review", title: "Management review of the three systems", due: `${year}-01-27` },
  { kind: "Training or awareness", title: "Awareness session for the leadership team", due: `${year}-02-05` },
  { kind: "Programme activity", title: "Champions and their backups confirmed for the year", due: `${year}-02-12` },
  { kind: "Training or awareness", title: "Training session for Champions", due: `${year}-02-24` },
  { kind: "Register and analysis review", title: "Department risk registers reviewed", due: `${year}-03-15` },
  { kind: "Register and analysis review", title: "Impact analyses reviewed and consolidated", due: `${year}-03-31` },
  { kind: "Programme activity", title: "Service-level review with critical suppliers", due: `${year}-04-15` },
  { kind: "Exercise or drill", title: "Evacuation drill", due: `${year}-04-22` },
  { kind: "Audit or inspection", title: "Internal audit of the management systems", due: `${year}-05-12` },
  { kind: "Programme activity", title: "Emerging risks update", due: `${year}-07-15` },
  { kind: "Exercise or drill", title: "IT recovery test", due: `${year}-09-15` },
  { kind: "Training or awareness", title: "Awareness campaign for all staff", due: `${year}-09-28` },
  { kind: "Programme activity", title: "Policies and framework reviewed", due: `${year}-10-12` },
  { kind: "Audit or inspection", title: "External audit", due: `${year}-10-26` },
  { kind: "Programme activity", title: "Follow-up of mitigation plans", due: `${year}-11-09` },
  { kind: "Programme activity", title: "Programme plan for next year drafted", due: `${year}-12-07` },
];

export type EventResult = { ok: true; event: GovEvent } | Refused;

export interface EventInput {
  kind: GovEventKind;
  title: string;
  due: string;
}

export const scheduleEvent = (input: EventInput, id: string, a: Actor, now: string): EventResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (!GOV_KINDS.includes(input.kind)) return no("Choose what kind of item this is.");
  if (!input.title.trim()) return no("Give the item a title.");
  if (!isDate(input.due)) return no("Give the due date.");
  return { ok: true, event: { id, kind: input.kind, title: input.title.trim(), due: input.due, history: [line(a, now, "Added to the calendar", { to: `Due ${input.due}` })] } };
};

/** Adds the items of a year's cycle that are not on the calendar yet. Refused when the year is already complete. */
export const addCycle = (year: number, existing: GovEvent[], a: Actor, now: string, items: { kind: GovEventKind; title: string; due: string }[] = cycleFor(year)): { ok: true; events: GovEvent[] } | Refused => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return no("Give a valid year.");
  const missing = items.filter((c) => !existing.some((e) => e.kind === c.kind && e.title === c.title && e.due.slice(0, 4) === String(year)));
  if (!missing.length) return no(`The ${year} cycle is already on the calendar.`);
  const ids = existing.map((e) => e.id);
  const events = missing.map((c) => {
    const id = nextRef("GC", ids);
    ids.push(id);
    return { id, ...c, history: [line(a, now, `Added with the ${year} cycle`, { to: `Due ${c.due}` })] };
  });
  return { ok: true, events };
};

/** Moves the due date. A reason is required, and an item already held cannot be moved. */
export const rescheduleEvent = (e: GovEvent, due: string, reason: string, a: Actor, now: string): EventResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (e.held) return no("This item is already recorded as done. Its due date can no longer be moved.");
  if (!isDate(due)) return no("Give the new due date.");
  if (due === e.due) return no("That is the date it already has.");
  if (!reason.trim()) return no("Give the reason for moving the date.");
  return { ok: true, event: { ...e, due, history: [...e.history, line(a, now, "Due date moved", { reason: reason.trim(), changes: diff([["Due date", e.due, due]]) })] } };
};

export interface HeldInput {
  date: string;
  attendees: string;
  decisions: string;
}

const heldProblem = (e: GovEvent, input: HeldInput, today: string): string | null => {
  if (!isDate(input.date)) return `Give the date the ${kindNoun(e.kind)} was ${doneWord(e.kind).toLowerCase()}.`;
  if (input.date > today) return "That date is in the future. Record it once it has happened.";
  if (isMeeting(e.kind)) {
    if (!input.attendees.trim()) return "List who attended.";
    if (!input.decisions.trim()) return "Record the decisions taken, or write that none were taken.";
  }
  return null;
};

/** Records that a meeting was held (date, attendees, decisions) or a report delivered. */
export const recordHeld = (e: GovEvent, input: HeldInput, a: Actor, now: string): EventResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (e.held) return no("This item is already recorded. Use Correct the record to change it.");
  const problem = heldProblem(e, input, now.slice(0, 10));
  if (problem) return no(problem);
  const was = eventStatus(e, now.slice(0, 10));
  const held = { date: input.date, attendees: input.attendees.trim(), decisions: input.decisions.trim(), recordedBy: a.name, recordedAt: now };
  return { ok: true, event: { ...e, held, sample: undefined, history: [...e.history, line(a, now, `${kindNoun(e.kind)[0].toUpperCase()}${kindNoun(e.kind).slice(1)} recorded as ${doneWord(e.kind).toLowerCase()}`, { from: was, to: doneWord(e.kind), changes: diff([["Date", "", held.date]]) })] } };
};

/** Corrects what was recorded for a held item. A reason is required and the old values stay in the history. */
export const correctHeld = (e: GovEvent, input: HeldInput, reason: string, a: Actor, now: string): EventResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (!e.held) return no("Nothing has been recorded for this item yet.");
  const problem = heldProblem(e, input, now.slice(0, 10));
  if (problem) return no(problem);
  const changes = diff([["Date", e.held.date, input.date], ["Attendees", e.held.attendees, input.attendees.trim()], [isMeeting(e.kind) ? "Decisions" : "Summary", e.held.decisions, input.decisions.trim()]]);
  if (!changes.length) return no("Nothing was changed.");
  if (!reason.trim()) return no("Give the reason for the correction.");
  return { ok: true, event: { ...e, held: { ...e.held, date: input.date, attendees: input.attendees.trim(), decisions: input.decisions.trim() }, history: [...e.history, line(a, now, "Record corrected", { reason: reason.trim(), changes })] } };
};

/** Counts for the calendar heading. */
export const calendarSummary = (events: GovEvent[], today: string): Record<GovEventStatus, number> => {
  const n = (s: GovEventStatus) => events.filter((e) => eventStatus(e, today) === s).length;
  return { Planned: n("Planned"), Held: n("Held"), Overdue: n("Overdue") };
};

/* ─────────────────────────── Decisions log ─────────────────────────── */

export const DECISION_STATUSES: readonly GovDecisionStatus[] = ["Open", "In progress", "Completed", "Withdrawn"];
const decisionLive = (s: GovDecisionStatus) => s === "Open" || s === "In progress";

/** A decision still open after its due date. */
export const decisionOverdue = (d: Pick<GovDecision, "status" | "due">, today: string): boolean => decisionLive(d.status) && d.due < today;

export interface DecisionInput {
  date: string;
  decision: string;
  owner: string;
  due: string;
  linked: string;
}

export type DecisionResult = { ok: true; decision: GovDecision } | Refused;

export const addDecision = (input: DecisionInput, id: string, a: Actor, now: string): DecisionResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (!isDate(input.date)) return no("Give the date the decision was taken.");
  if (input.date > now.slice(0, 10)) return no("The decision date cannot be in the future.");
  if (!input.decision.trim()) return no("Write the decision.");
  if (!input.owner.trim()) return no("Name the person who owns the decision.");
  if (!isDate(input.due)) return no("Give the date it is due.");
  if (input.due < input.date) return no("The due date cannot be before the decision date.");
  return {
    ok: true,
    decision: { id, date: input.date, decision: input.decision.trim(), owner: input.owner.trim(), due: input.due, linked: input.linked.trim(), status: "Open", history: [line(a, now, "Decision recorded", { to: "Open" })] },
  };
};

export interface DecisionPatch {
  status?: GovDecisionStatus;
  owner?: string;
  due?: string;
  linked?: string;
}

/**
 * Updates a decision. A reason is required to withdraw it, to reopen it or to
 * move its due date later. The wording of the decision itself never changes.
 */
export const updateDecision = (d: GovDecision, patch: DecisionPatch, reason: string, a: Actor, now: string): DecisionResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  const status = patch.status ?? d.status, owner = (patch.owner ?? d.owner).trim(), due = patch.due ?? d.due, linked = (patch.linked ?? d.linked).trim();
  if (!DECISION_STATUSES.includes(status)) return no("Choose a status.");
  if (!owner) return no("Name the person who owns the decision.");
  if (!isDate(due)) return no("Give the date it is due.");
  const changes = diff([["Owner", d.owner, owner], ["Due date", d.due, due], ["Linked record", d.linked, linked]]);
  if (status === d.status && !changes.length) return no("Nothing was changed.");
  const reopened = !decisionLive(d.status) && decisionLive(status);
  if (!reason.trim()) {
    if (status === "Withdrawn" && d.status !== "Withdrawn") return no("Give the reason for withdrawing the decision.");
    if (reopened) return no("Give the reason for reopening the decision.");
    if (due > d.due) return no("Give the reason for moving the due date later.");
  }
  const action = status !== d.status ? (reopened ? "Decision reopened" : status === "Completed" ? "Decision completed" : status === "Withdrawn" ? "Decision withdrawn" : "Decision status changed") : "Decision updated";
  return {
    ok: true,
    decision: { ...d, status, owner, due, linked, sample: undefined, history: [...d.history, line(a, now, action, { ...(status !== d.status ? { from: d.status, to: status } : {}), reason: reason.trim() || undefined, changes })] },
  };
};

export type DecisionActionResult = { ok: true; decision: GovDecision; action: CorrectiveAction } | Refused;

/** Raises a corrective action to follow a decision up, and remembers it on the decision. */
export const raiseDecisionAction = (d: GovDecision, linkedStatus: string | undefined, input: ActionInput, actionId: string, a: Actor, now: string): DecisionActionResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  if (!decisionLive(d.status)) return no(`This decision is ${d.status.toLowerCase()}. Reopen it before raising a corrective action.`);
  if (stillOpen(d.actionId, linkedStatus)) return no(`Corrective action ${d.actionId} is already open for this decision.`);
  const problem = actionProblem(input, now.slice(0, 10));
  if (problem) return no(problem);
  const action: CorrectiveAction = {
    id: actionId, source: REVIEW_SOURCE, desc: input.desc.trim(), risk: null, owner: input.owner.trim(), target: input.target, priority: input.priority,
    status: "Open", clause: `Decision ${d.id}`, dept: "GRC",
  };
  const entry = line(a, now, `Corrective action ${actionId} raised to follow this decision up`, { reason: d.actionId ? `Follows ${d.actionId}, which is no longer open.` : undefined, changes: diff([["Owner", "", action.owner], ["Target date", "", action.target]]) });
  return { ok: true, action, decision: { ...d, actionId, history: [...d.history, entry] } };
};

/* ─────────────────────────── Management reviews ─────────────────────────── */

/** What a management review is expected to consider. Shown as guidance beside the form. */
export const REVIEW_INPUTS: readonly string[] = [
  "Actions from earlier reviews and whether they were done",
  "Changes inside and outside the organisation that affect risk",
  "The risk profile and the position against risk appetite",
  "Incidents, near misses and what was learned",
  "Compliance results and open gaps",
  "Results of continuity exercises and tests",
  "Corrective actions: open, overdue and verified",
  "Resources and opportunities to improve",
];

export interface ReviewInput {
  date: string;
  period: string;
  inputs: string;
  outputs: string;
}

export type ReviewResult = { ok: true; review: ManagementReview } | Refused;

const reviewProblem = (input: ReviewInput, today: string): string | null => {
  if (!isDate(input.date)) return "Give the date of the review.";
  if (input.date > today) return "The review date cannot be in the future.";
  if (!input.period.trim()) return "Say which period the review covers.";
  if (!input.inputs.trim()) return "Record the inputs that were considered.";
  if (!input.outputs.trim()) return "Record the outputs: the decisions and actions agreed.";
  return null;
};

/** Records a management review. There is one record per review: a second one for the same date is refused. */
export const recordReview = (input: ReviewInput, id: string, existing: ManagementReview[], a: Actor, now: string): ReviewResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  const problem = reviewProblem(input, now.slice(0, 10));
  if (problem) return no(problem);
  const same = existing.find((r) => r.date === input.date);
  if (same) return no(`A management review is already recorded for ${input.date} (${same.id}). Amend that record instead.`);
  return {
    ok: true,
    review: { id, date: input.date, period: input.period.trim(), inputs: input.inputs.trim(), outputs: input.outputs.trim(), recordedBy: a.name, history: [line(a, now, "Management review recorded")] },
  };
};

/** Amends a review record. A reason is required and the earlier wording stays in the history. */
export const amendReview = (r: ManagementReview, input: ReviewInput, reason: string, existing: ManagementReview[], a: Actor, now: string): ReviewResult => {
  if (!canRecordGovernance(a)) return no(GOV_ONLY);
  const problem = reviewProblem(input, now.slice(0, 10));
  if (problem) return no(problem);
  const same = existing.find((x) => x.id !== r.id && x.date === input.date);
  if (same) return no(`A management review is already recorded for ${input.date} (${same.id}).`);
  const changes = diff([["Date", r.date, input.date], ["Period", r.period, input.period.trim()], ["Inputs considered", r.inputs, input.inputs.trim()], ["Outputs and decisions", r.outputs, input.outputs.trim()]]);
  if (!changes.length) return no("Nothing was changed.");
  if (!reason.trim()) return no("Give the reason for amending the record.");
  return {
    ok: true,
    review: { ...r, date: input.date, period: input.period.trim(), inputs: input.inputs.trim(), outputs: input.outputs.trim(), sample: undefined, history: [...r.history, line(a, now, "Record amended", { reason: reason.trim(), changes })] },
  };
};

/* ─────────────────────────── Who approves what ─────────────────────────── */

export interface ApprovalRule {
  /** What is being approved */
  item: string;
  /** When the rule applies, where it depends on something */
  when?: string;
  prepares: string;
  /** The approval steps in order: who, and what they do */
  steps: { who: string; does: string }[];
  note?: string;
}

/** Residual levels grouped by the route they share, most serious first. */
const byRoute = (levels: readonly ResidualClass[], route: (l: ResidualClass) => string[]): { levels: ResidualClass[]; route: string[] }[] => {
  const groups: { levels: ResidualClass[]; route: string[] }[] = [];
  for (const l of levels) {
    const r = route(l);
    const g = groups.find((x) => x.route.join(">") === r.join(">"));
    if (g) g.levels.push(l);
    else groups.push({ levels: [l], route: r });
  }
  return groups;
};

/** The approval rules in force, read from the same rules the workflow applies. */
export const approvalRules = (s: GrcSettings): ApprovalRule[] => {
  const above = levelsAboveAppetite(s);
  const levels = above.length ? above : ATTENTION_LEVELS;
  const scope = (ls: ResidualClass[]) => `Residual level ${ls.join(" or ")}`;
  const barred = s.noAcceptanceGroups.length ? ` Never possible for ${s.noAcceptanceGroups.join(", ")} risks.` : "";
  return [
    {
      item: "New risk", prepares: "Whoever raises it; the department's Champion completes it",
      steps: [{ who: "Department Head", does: "confirms" }, { who: "Risk Specialist", does: "approves into the register" }, { who: "Risk Committee", does: "endorses, for a Tier 1 risk only" }],
      note: `The Department Head shows as overdue after ${s.headReminderDays} ${s.headReminderDays === 1 ? "day" : "days"}.`,
    },
    {
      item: "Risk assessment", prepares: "Champion",
      steps: [{ who: "Department Head", does: "approves" }, { who: "Risk Specialist", does: "releases" }],
      note: "The register changes only when the assessment is released.",
    },
    ...byRoute(levels, planRoute).map((g) => ({
      item: "Mitigation plan", when: scope(g.levels), prepares: "Champion or Department Head",
      steps: g.route.map((who) => ({ who, does: "approves" })),
      note: `Treatment is due within ${s.treatmentMonths} months of the risk being found above appetite.`,
    })),
    ...byRoute(levels, acceptanceRoute).map((g) => ({
      item: "Risk acceptance", when: scope(g.levels), prepares: "Champion or Department Head",
      steps: g.route.map((who, i) => ({ who, does: i === 0 && g.route.length > 1 ? "acknowledges" : "decides" })),
      note: `For ${s.acceptanceMaxMonths} months at most.${barred}`,
    })),
    {
      item: "Extension beyond the time limit", prepares: "Department Head or Champion, with a reason",
      steps: [{ who: "Risk Committee", does: "decides" }],
      note: "The original deadline stays on the record.",
    },
    {
      item: "Corrective action closure", prepares: "Action owner, with closure evidence",
      steps: [{ who: "Risk Specialist", does: "verifies that the action addressed the cause" }],
      note: "An action is not closed by its own owner.",
    },
    { item: "Policy or procedure", when: "Department procedure", prepares: "Author", steps: [{ who: "Department Head", does: "approves" }, { who: "Risk Specialist", does: "approves" }] },
    { item: "Policy or procedure", when: "Organisation-wide policy", prepares: "Author", steps: [{ who: "Risk Specialist", does: "approves" }, { who: "Risk Committee", does: "approves" }] },
  ];
};

/* ─────────────────────────── CSV exports ─────────────────────────── */

type Cell = string | number | null | undefined;

const csvCell = (v: Cell): string => {
  const s = String(v ?? "");
  // A leading = + - @ would be run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const toCsv = (headers: string[], rows: Cell[][]): string => [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");

export const activityCsv = (entries: ActivityEntry[]): string =>
  toCsv(["Date and time", "Person", "Role", "Department", "Module", "Category", "Action", "Record", "Detail"], entries.map((e) => [e.ts.replace("T", " "), e.actor, e.role, e.dept, e.module, e.category, e.action, e.object, e.detail]));

/** What the action register works out for an action on the reporting date. */
export interface ActionFacts {
  status: string;
  /** The date in force: the original target, or an approved extension. */
  due: string;
  overdue: boolean;
}

/** One line per corrective action. `facts` supplies the status, date in force and overdue flag as the action register works them out. */
export const actionsCsv = (actions: CorrectiveAction[], facts?: (a: CorrectiveAction) => ActionFacts): string =>
  toCsv(
    ["Action", "Source", "Description", "Linked risk", "Owner", "Department", "Priority", "Status", "Original target date", "Date in force", "Overdue", "Reference", "Raised by", "Raised on", "Root cause", "Closure evidence", "Verified by", "Verified on", "Note"],
    actions.map((x) => {
      const f = facts?.(x) ?? { status: String(x.status), due: x.target, overdue: false };
      return [x.id, x.source, x.desc, x.risk ?? "", x.owner, x.dept ?? "", x.priority, f.status, x.target, f.due, facts ? (f.overdue ? "Yes" : "No") : "", x.clause, x.raisedBy ?? "", (x.raisedAt ?? "").slice(0, 10), x.rootCause ?? "", x.evidence ?? "", x.verification?.by ?? "", x.verification?.date ?? "", x.note ?? ""];
    }),
  );

/** One line per requirement, with the status that counts now and where it comes from. */
export const complianceCsv = (standards: Standard[], assessments: Record<string, ClauseAssessment>): string =>
  toCsv(
    ["Standard", "Clause", "Requirement", "Status", "Basis", "Evidence reference", "Note", "Assessed by", "Assessed on", "Next review", "Corrective action"],
    standards.flatMap((s) =>
      s.clauses.map((c) => {
        const a = assessments[clauseKey(s.id, c.ref)];
        const done = isAssessed(a);
        return [s.name, c.ref, c.req, a?.status ?? openingStatus(c), done ? "Assessed" : "Opening status (sample)", a?.evidenceRef ?? "", a?.note ?? "", a?.assessedBy ?? "", done ? a.assessedAt.slice(0, 10) : "", a?.nextReview || c.next, a?.actionId ?? ""];
      }),
    ),
  );
