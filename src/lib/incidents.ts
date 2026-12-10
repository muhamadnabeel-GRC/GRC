/**
 * Incident portal rules: two streams (Risk Incident and HSE Incident), each with
 * its own form, team and closure workflow, under one event reference.
 *
 *   Risk  Pending risk verification → Verified and assigned → In progress →
 *         Closure requested → Head approved → Closed
 *   HSE   Submitted → HSE triage → Assigned and acknowledged →
 *         Investigation and actions → HSE review → Closed
 *
 * Everything here is a pure function so the rules can be tested on their own.
 * In this demo the Risk Specialist is the GRC Administrator role, and the HSE
 * Coordinator role also holds the HSE reviewer authority.
 */
import type { Incident, Role } from "@/types/domain";
import type {
  ActionType, Channel, HistoryEntry, HseEventType, ImpactRating, IncidentAction, IncidentActionStatus, IncidentEvent, IncidentSeverity,
  IncidentStatus, IncidentStream, Investigation, NotificationRecord, ResponsePriority, RiskOutcomeType,
} from "@/types/incident";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

/* ─────────────────────────── Reference lists ─────────────────────────── */

export const STREAMS: { id: IncidentStream; label: string; team: string; text: string; examples: string }[] = [
  {
    id: "Risk",
    label: "Risk Incident",
    team: "Risk Specialist",
    text: "Something went wrong, or nearly did, because a risk happened or a control did not work.",
    examples: "A missed deadline with a penalty, a payment sent twice, a data leak, a supplier failure, a serious IT outage.",
  },
  {
    id: "HSE",
    label: "HSE Incident",
    team: "HSE Coordinator",
    text: "Something that harmed, or could harm, people, property or the environment.",
    examples: "An injury, a slip or fall, a near miss, an unsafe condition, a fire hazard, a spill.",
  },
];
export const streamLabel = (s: IncidentStream) => (s === "Risk" ? "Risk Incident" : "HSE Incident");
export const responsibleTeam = (s: IncidentStream) => (s === "Risk" ? "Risk Specialist" : "HSE Coordinator");

export const SEVERITIES: IncidentSeverity[] = ["Low", "Medium", "High", "Critical"];
export const PRIORITIES: ResponsePriority[] = ["Low", "Normal", "High", "Immediate"];
export const IMPACT_RATINGS: ImpactRating[] = ["Very High", "High", "Medium", "Low", "Very Low", "Not Applicable"];
export const ACTION_TYPES: ActionType[] = ["Corrective Action", "Preventive Action"];
export const ACTION_STATUSES: IncidentActionStatus[] = ["Open", "In progress", "Blocked", "Completed with evidence", "Closed"];

export const RISK_OUTCOMES: { id: RiskOutcomeType; text: string }[] = [
  { id: "Operational Loss", text: "A loss actually happened: money, service, data or reputation." },
  { id: "Rapidly Recovered Loss", text: "A loss happened but was fully recovered quickly, for example a payment returned the same day." },
  { id: "Potential Loss", text: "A loss is likely to follow from what happened, but has not been confirmed yet." },
  { id: "Near Miss", text: "It almost happened. There was no loss, only because of luck or a last-minute catch." },
  { id: "Issue", text: "A weakness or problem was found before anything went wrong." },
  { id: "Unsure", text: "Not sure which one fits. The Risk Specialist will decide." },
];

export const HSE_EVENT_TYPES: { id: HseEventType; text: string }[] = [
  { id: "Incident or accident", text: "Someone was hurt or became ill, or property was damaged." },
  { id: "Near miss", text: "Nobody was hurt and nothing was damaged, but it could easily have happened." },
  { id: "Unsafe condition or act", text: "A situation or behaviour that could cause harm, such as a blocked fire exit." },
  { id: "Hazard observation", text: "Something you noticed that could become a danger if nothing is done." },
  { id: "Environmental event", text: "A spill, leak, emission or waste problem that affects the environment." },
];

/** Emergency response never waits for the portal. Shown on both forms before submission. */
export const EMERGENCY_GUIDANCE = "If anyone is in danger, call the emergency services (999) and building security first. Report here once people are safe.";

export const RISK_PATH: IncidentStatus[] = ["Pending risk verification", "Verified and assigned", "In progress", "Closure requested", "Head approved", "Closed"];
export const HSE_PATH: IncidentStatus[] = ["Submitted", "HSE triage", "Assigned and acknowledged", "Investigation and actions", "HSE review", "Closed"];

/** What happens to a report after it is sent, in plain words. Shown beside the form. */
export const AFTER_SUBMIT: Record<IncidentStream, string[]> = {
  Risk: [
    "The Risk Specialist checks that it is a risk incident and assigns an owner. An everyday IT problem is passed to the IT service desk instead.",
    "The owner acknowledges the case, investigates it and records the actions to take.",
    "The Head of the department approves the closure.",
    "The Risk Specialist verifies the work and closes the case. The lessons update the risk register.",
  ],
  HSE: [
    "The HSE Coordinator reviews the report and assigns an investigator.",
    "The investigator acknowledges the case, investigates it and records corrective actions.",
    "The HSE reviewer checks the evidence and the actions, then closes the case.",
    "If the event matters for the organisation’s risks, a risk review is added under the same reference.",
  ],
};

/* ─────────────────────────── Blank record ─────────────────────────── */

export const blankInvestigation = (): Investigation => ({ findings: "", controlFindings: "", rootCause: "", lessons: "", riskReviewOutcome: "" });

export const blankIncident = (stream: IncidentStream, actor: Actor, id: string, profile: { email: string; mobile: string }): IncidentEvent => ({
  id, ref: null, stream, status: "Draft",
  reporter: actor.name, reporterEmail: profile.email, reporterMobile: profile.mobile,
  dept: actor.dept, section: "", location: "", title: "", narrative: "",
  occurred: { at: "" }, discovered: { at: "" },
  immediateAction: "", urgent: false, severity: "", priority: "", submittedAt: null,
  risk: {
    outcomeType: "", category: "", affectedActivity: "", impact: "", relevance: "", riskId: null, proposedRisk: "", itCase: "",
    impacts: { financial: "", reputational: "", disruption: "", staff: "" }, loss: { kind: "Unknown" }, recovery: { kind: "Unknown" },
  },
  hse: { eventType: "", personsAffected: "", injurySummary: "", firstAid: "", propertyDamage: "", environmentalImpact: "" },
  evidence: [], owner: null, investigation: blankInvestigation(), actions: [], riskReview: null,
  history: [], comments: [], notifications: [],
});

/* ─────────────────────────── Form rules ─────────────────────────── */

/** Priority suggested from severity and the urgent-help flag. A different choice needs a reason. */
export const suggestPriority = (severity: IncidentSeverity | "", urgent: boolean): ResponsePriority | "" => {
  if (!severity) return "";
  if (severity === "Critical") return urgent ? "Immediate" : "High";
  if (severity === "High") return urgent ? "Immediate" : "High";
  if (severity === "Medium") return urgent ? "High" : "Normal";
  return urgent ? "High" : "Low";
};

/** Which conditional HSE fields apply to this event type and answers. */
export const hseFields = (inc: Pick<IncidentEvent, "hse">) => {
  const t = inc.hse.eventType;
  const persons = t === "Incident or accident";
  return {
    persons,
    health: persons && inc.hse.personsAffected === "Yes",
    damage: t === "Incident or accident" || t === "Environmental event",
  };
};

/** Files a reporter may attach. Checked by name and size; the real portal also scans each file. */
export const EVIDENCE_TYPES = ["pdf", "jpg", "jpeg", "png", "docx", "xlsx", "msg", "mp4"];
export const EVIDENCE_MAX_KB = 10 * 1024;
export const evidenceProblem = (name: string, sizeKb: number): string | null => {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  if (!EVIDENCE_TYPES.includes(ext)) return `“${name}” was not added: only ${EVIDENCE_TYPES.join(", ")} files are accepted.`;
  if (sizeKb > EVIDENCE_MAX_KB) return `“${name}” was not added: files must be ${EVIDENCE_MAX_KB / 1024} MB or smaller.`;
  return null;
};

export interface FieldProblem {
  field: string;
  message: string;
}

const timeProblems = (label: string, key: string, t: IncidentEvent["occurred"]): FieldProblem[] => {
  if (t.unknown) return t.unknownReason?.trim() ? [] : [{ field: key, message: `Say why the ${label} date is not known.` }];
  return t.at ? [] : [{ field: key, message: `Give the date and time it ${label}, or mark it as not known.` }];
};

/** Everything that stops a report from being submitted. An empty list means it can go. */
export const reportProblems = (inc: IncidentEvent): FieldProblem[] => {
  const out: FieldProblem[] = [];
  const need = (ok: unknown, field: string, message: string) => {
    if (!ok || (typeof ok === "string" && !ok.trim())) out.push({ field, message });
  };
  need(inc.title, "title", "Give the incident a short title.");
  need(inc.narrative, "narrative", "Describe what happened.");
  need(inc.dept, "dept", "Choose the department.");
  need(inc.location, "location", "Say where it happened.");
  out.push(...timeProblems("happened", "occurred", inc.occurred), ...timeProblems("was discovered", "discovered", inc.discovered));
  if (inc.occurred.at && inc.discovered.at && !inc.occurred.unknown && !inc.discovered.unknown && inc.discovered.at < inc.occurred.at)
    out.push({ field: "discovered", message: "It cannot be discovered before it happened. Check the two dates." });
  need(inc.immediateAction, "immediateAction", "Say what was done straight away, or write “None”.");
  need(inc.severity, "severity", "Choose how serious it is.");
  need(inc.priority, "priority", "Choose the response priority.");
  const suggested = suggestPriority(inc.severity, inc.urgent);
  if (inc.priority && suggested && inc.priority !== suggested && !inc.priorityOverride?.reason.trim())
    out.push({ field: "priority", message: `The suggested priority is ${suggested}. Give a reason for choosing ${inc.priority}.` });
  need(inc.reporterMobile, "reporterMobile", "A mobile number is required so the team can reach you.");

  if (inc.stream === "Risk") {
    need(inc.risk.outcomeType, "outcomeType", "Choose the type of outcome, or Unsure.");
    need(inc.risk.category, "category", "Choose the risk category, or Unsure.");
    need(inc.risk.affectedActivity, "affectedActivity", "Say which activity or service was affected.");
    need(inc.risk.impact, "impact", "Describe the actual or possible impact.");
    need(inc.risk.relevance, "relevance", "Say why this relates to a risk or a control weakness, or write “Unsure”.");
    if (!inc.risk.riskId && !inc.risk.proposedRisk.trim())
      out.push({ field: "riskLink", message: "Choose a risk from your department’s register, or describe a new risk." });
  } else {
    need(inc.hse.eventType, "eventType", "Choose the type of HSE event.");
    const f = hseFields(inc);
    if (f.persons) need(inc.hse.personsAffected, "personsAffected", "Say whether anyone was affected. Unknown is accepted.");
    if (f.health) {
      need(inc.hse.injurySummary, "injurySummary", "Summarise the injury or illness. Unknown is accepted.");
      need(inc.hse.firstAid, "firstAid", "Say what first aid or response was given. Unknown is accepted.");
    }
  }
  return out;
};

/* ─────────────────────────── Who can see and do what ─────────────────────────── */

export const isSpecialist = (a: Actor) => a.role === "GRC Administrator";
export const isHseTeam = (a: Actor) => a.role === "HSE Coordinator";
export const isHeadOf = (inc: IncidentEvent, a: Actor) => a.role === "Department Head" && a.dept === inc.dept;
export const isOwner = (inc: IncidentEvent, a: Actor) => !!inc.owner && inc.owner === a.name;
export const isReporter = (inc: IncidentEvent, a: Actor) => inc.reporter === a.name;

/** Records a user is allowed to open. Drafts are private to their author. */
export const canSee = (inc: IncidentEvent, a: Actor): boolean => {
  if (inc.status === "Draft") return isReporter(inc, a);
  if (isReporter(inc, a) || isOwner(inc, a) || inc.actions.some((x) => x.owner === a.name)) return true;
  if (isSpecialist(a)) return true; // the authorised combined view; restricted HSE details stay hidden
  if (isHseTeam(a)) return inc.stream === "HSE";
  return (a.role === "Department Head" || a.role === "Risk / BCM Champion") && a.dept === inc.dept;
};

/** Health and personal details, and restricted evidence, are for authorised HSE roles (and the person who wrote them). */
export const canSeeRestricted = (inc: IncidentEvent, a: Actor): boolean => inc.stream !== "HSE" || isHseTeam(a) || isOwner(inc, a) || isReporter(inc, a);

/** Investigation findings and notes are hidden from the reporter and from anyone outside the case team. */
export const canSeeInvestigation = (inc: IncidentEvent, a: Actor): boolean =>
  isOwner(inc, a) || isHeadOf(inc, a) || (inc.stream === "Risk" ? isSpecialist(a) : isHseTeam(a));

export const actionDone = (x: IncidentAction) => x.status === "Completed with evidence" || x.status === "Closed";
export const actionOverdue = (x: IncidentAction, today: string) => !actionDone(x) && !!x.due && x.due < today;
export const ackOverdue = (inc: IncidentEvent, now: string) => !!inc.owner && !inc.acknowledgedAt && !!inc.ackDue && inc.ackDue < now && !isEnded(inc);

export const isEnded = (inc: IncidentEvent) => inc.status === "Closed" || inc.status === "Duplicate" || inc.status === "Not accepted";
const ownerMayWork = (inc: IncidentEvent) =>
  inc.stream === "Risk"
    ? inc.status === "In progress" || inc.status === "Reopened" || (inc.status === "Returned" && inc.returnedTo === "owner")
    : inc.status === "Assigned and acknowledged" || inc.status === "Investigation and actions" || inc.status === "Reopened" || inc.status === "Returned";

/** What still has to be recorded before the owner can ask for closure. Empty means ready. */
export const closureGaps = (inc: IncidentEvent): string[] => {
  const gaps: string[] = [];
  const v = inc.investigation;
  if (!v.findings.trim()) gaps.push(inc.stream === "Risk" ? "Record the findings on the consequence" : "Record what the investigation found");
  if (!v.rootCause.trim()) gaps.push("Record the root cause, or why none could be established");
  if (!v.lessons.trim()) gaps.push("Record the lessons learned");
  if (inc.stream === "Risk" && !v.riskReviewOutcome.trim()) gaps.push("Record the outcome of the risk review");
  for (const x of inc.actions) {
    if (actionDone(x) || x.acceptance) continue;
    if (x.critical) gaps.push(`Critical action ${x.ref} is still open: complete it, or have it accepted`);
    else if (x.type === "Corrective Action") gaps.push(`Corrective action ${x.ref} is still open`);
    else if (!x.owner.trim() || !x.due) gaps.push(`Preventive action ${x.ref} needs an owner and a due date to continue after closure`);
  }
  return gaps;
};

export type Command =
  | { type: "submit" }
  | { type: "verify"; owner: string; category: string; severity: IncidentSeverity; priority: ResponsePriority; outcomeType?: RiskOutcomeType; riskId: string | null; note: string }
  | { type: "returnToReporter"; reason: string }
  | { type: "notAccepted"; as: "IT request" | "No risk relevance"; reason: string }
  | { type: "duplicate"; reason: string }
  | { type: "correctStream"; reason: string }
  | { type: "triage"; owner: string; severity: IncidentSeverity; priority: ResponsePriority; eventType?: HseEventType }
  | { type: "reassign"; owner: string; reason: string }
  | { type: "acknowledge" }
  | { type: "hold"; reason: string }
  | { type: "resume" }
  | { type: "saveInvestigation"; investigation: Investigation }
  | { type: "saveAction"; action: IncidentAction }
  | { type: "acceptAction"; ref: string; reason: string }
  | { type: "requestClosure" }
  | { type: "approve" }
  | { type: "return"; reason: string }
  | { type: "close" }
  | { type: "reopen"; reason: string }
  | { type: "requestRiskReview"; reason: string }
  | { type: "startRiskReview" }
  | { type: "completeRiskReview"; outcome: string; riskId: string | null }
  | { type: "riskReviewNotRequired"; reason: string }
  | { type: "comment"; text: string; restricted: boolean };

export type CommandType = Command["type"];

/** The commands this person may use on this case right now. */
export const allowed = (inc: IncidentEvent, a: Actor): Set<CommandType> => {
  const can = new Set<CommandType>();
  const s = inc.status;
  const risk = inc.stream === "Risk";
  const specialist = isSpecialist(a);
  const hse = isHseTeam(a);
  const owner = isOwner(inc, a);
  const steward = risk ? specialist : hse; // the team that runs the stream

  if (isReporter(inc, a) && (s === "Draft" || (s === "Returned" && inc.returnedTo === "reporter"))) can.add("submit");
  if (!canSee(inc, a) || s === "Draft") return can;
  can.add("comment");

  if (risk) {
    if (specialist && s === "Pending risk verification") ["verify", "returnToReporter", "notAccepted", "duplicate", "correctStream"].forEach((c) => can.add(c as CommandType));
    if (owner && s === "Verified and assigned") can.add("acknowledge");
    if (isHeadOf(inc, a) && s === "Closure requested") ["approve", "return"].forEach((c) => can.add(c as CommandType));
    if (specialist && s === "Head approved") ["close", "return"].forEach((c) => can.add(c as CommandType));
  } else {
    if (hse && (s === "Submitted" || s === "HSE triage")) ["triage", "correctStream"].forEach((c) => can.add(c as CommandType));
    if (owner && s === "HSE triage") can.add("acknowledge");
    if (hse && s === "HSE review") ["close", "return"].forEach((c) => can.add(c as CommandType));
    if ((hse || owner) && !inc.riskReview && s !== "Submitted") can.add("requestRiskReview");
    if (specialist && inc.riskReview?.status === "Requested") ["startRiskReview", "riskReviewNotRequired"].forEach((c) => can.add(c as CommandType));
    if (specialist && inc.riskReview?.status === "In review") ["completeRiskReview", "riskReviewNotRequired"].forEach((c) => can.add(c as CommandType));
  }

  if (owner && ownerMayWork(inc)) ["saveInvestigation", "saveAction", "requestClosure"].forEach((c) => can.add(c as CommandType));
  // An action owner may update their own action while the case is open.
  if (!isEnded(inc) && inc.actions.some((x) => x.owner === a.name)) can.add("saveAction");
  if (inc.actions.some((x) => x.critical && !actionDone(x) && !x.acceptance) && !isEnded(inc) && (risk ? isHeadOf(inc, a) : hse)) can.add("acceptAction");
  if (steward && inc.owner && !isEnded(inc) && s !== "On hold") can.add("reassign");
  if ((steward || owner) && !isEnded(inc) && s !== "On hold" && s !== "Pending risk verification" && s !== "Submitted") can.add("hold");
  if ((steward || owner) && s === "On hold") can.add("resume");
  if (steward && isEnded(inc)) can.add("reopen");
  return can;
};

/** Who the case is waiting for, in plain words. */
export const waitingFor = (inc: IncidentEvent): string => {
  const owner = inc.owner ?? "the assigned owner";
  switch (inc.status) {
    case "Draft": return "You: finish the report and submit it.";
    case "Pending risk verification": return "The Risk Specialist, to confirm it is a risk incident and assign an owner.";
    case "Verified and assigned": return `${owner}, to acknowledge the assignment.`;
    case "In progress": return `${owner}, to investigate, record findings and actions, then request closure.`;
    case "Closure requested": return `The Head of ${inc.dept}, to approve the closure or return it.`;
    case "Head approved": return "The Risk Specialist, to verify and close the case.";
    case "Submitted": return "The HSE Coordinator, to triage the report and assign an investigator.";
    case "HSE triage": return inc.owner ? `${owner}, to acknowledge the assignment.` : "The HSE Coordinator, to assign an investigator.";
    case "Assigned and acknowledged":
    case "Investigation and actions": return `${owner}, to investigate, record corrective actions, then send it for HSE review.`;
    case "HSE review": return "The HSE reviewer, to verify the evidence and actions and close the case.";
    case "Returned": return inc.returnedTo === "reporter" ? `${inc.reporter}, to correct the report and send it again.` : `${owner}, to make the corrections and request closure again.`;
    case "Reopened": return `${owner}, to continue the work and request closure again.`;
    case "On hold": return "Nobody: the case is on hold until it is resumed.";
    default: return "Nobody: the case has ended.";
  }
};

/** The demo persona a case is waiting for, so a viewer can step into that role. Null when it is not a demo persona, or nobody. */
export const nextActor = (inc: IncidentEvent): { role: Role; dept: string; label: string } | null => {
  const fromName = (name: string | null): { role: Role; dept: string; label: string } | null => {
    if (!name) return null;
    if (name === "Alex Morgan") return { role: "Normal Staff", dept: inc.dept, label: "Alex Morgan (staff member)" };
    if (name === "Amira Hassan") return specialist;
    if (name === "Rana Saeed") return hse;
    if (name.startsWith("Head of ")) return { role: "Department Head", dept: name.slice(8), label: name };
    if (name.endsWith(" Champion")) return { role: "Risk / BCM Champion", dept: name.slice(0, -9), label: name };
    return null;
  };
  const specialist = { role: "GRC Administrator" as Role, dept: inc.dept, label: "the Risk Specialist" };
  const hse = { role: "HSE Coordinator" as Role, dept: inc.dept, label: "the HSE Coordinator" };
  switch (inc.status) {
    case "Draft": return fromName(inc.reporter);
    case "Pending risk verification":
    case "Head approved": return specialist;
    case "Closure requested": return { role: "Department Head", dept: inc.dept, label: `the Head of ${inc.dept}` };
    case "Submitted":
    case "HSE review": return hse;
    case "HSE triage": return inc.owner ? fromName(inc.owner) : hse;
    case "Returned": return fromName(inc.returnedTo === "reporter" ? inc.reporter : inc.owner);
    case "Verified and assigned":
    case "In progress":
    case "Assigned and acknowledged":
    case "Investigation and actions":
    case "Reopened": return fromName(inc.owner);
    default: return null;
  }
};

/* ─────────────────────────── Notifications (recorded, not sent, in this demo) ─────────────────────────── */

const ALL: Channel[] = ["Portal", "Email", "Mobile"];
const PE: Channel[] = ["Portal", "Email"];

const note = (at: string, event: string, to: string, channels: Channel[]): NotificationRecord => ({ at, event, to, channels, delivery: "Delivered" });

/** The alerts an event produces, following the notification matrix. */
export const notificationsFor = (inc: IncidentEvent, type: CommandType, at: string): NotificationRecord[] => {
  const steward = responsibleTeam(inc.stream);
  const head = `Head of ${inc.dept}`;
  const owner = inc.owner ?? "Assigned owner";
  const urgent = inc.urgent || inc.priority === "Immediate";
  switch (type) {
    case "submit":
      return [
        note(at, "Report received", inc.reporter, PE),
        note(at, inc.stream === "Risk" ? "Risk concern submitted" : "HSE report submitted", steward, urgent || inc.stream === "Risk" ? ALL : PE),
        ...(inc.stream === "Risk" ? [note(at, "For information: a report from your department", head, ["Email"])] : []),
        ...(urgent ? [note(at, "Urgent help requested", "Emergency contacts", ALL)] : []),
      ];
    case "verify":
      return [note(at, "Risk incident verified and assigned to you", owner, ALL), note(at, "Risk incident verified and routed", head, PE), note(at, "Risk incident verified and routed", `${inc.dept} Champion`, PE)];
    case "triage":
    case "reassign":
      return [note(at, "Case assigned to you", owner, urgent ? ALL : PE), note(at, "Case assigned", inc.stream === "Risk" ? head : steward, PE)];
    case "returnToReporter":
      return [note(at, "Your report was returned for clarification", inc.reporter, PE)];
    case "notAccepted":
      return [note(at, inc.notAcceptedAs === "IT request" ? "Not accepted: this is an IT request. Please raise it with the IT service desk" : "Your report was not accepted as a risk incident", inc.reporter, PE)];
    case "duplicate":
      return [note(at, "Your report was marked as a duplicate", inc.reporter, PE)];
    case "correctStream":
      return [note(at, `Your report was moved to the ${streamLabel(inc.stream)} stream`, inc.reporter, PE), note(at, "A report was moved to your stream", steward, PE)];
    case "requestClosure":
      return [note(at, "Closure requested", inc.stream === "Risk" ? head : "HSE reviewer", PE)];
    case "approve":
      return [note(at, "Closure approved by the Department Head", "Risk Specialist", PE), note(at, "Closure approved by the Department Head", owner, PE)];
    case "return":
      return [note(at, "Case returned for corrections", owner, PE)];
    case "close":
      return [note(at, "Case closed", inc.reporter, PE), note(at, "Case closed", owner, PE)];
    case "reopen":
      return [note(at, "Case reopened", owner, urgent ? ALL : PE), note(at, "Case reopened", inc.reporter, PE)];
    case "requestRiskReview":
      return [note(at, "Risk review requested for an HSE event", "Risk Specialist", PE)];
    case "completeRiskReview":
    case "riskReviewNotRequired":
      return [note(at, "Linked risk review finished", "HSE Coordinator", PE)];
    default:
      return [];
  }
};

/* ─────────────────────────── Applying a command ─────────────────────────── */

export type Result = { ok: true; inc: IncidentEvent } | { ok: false; error: string };

export interface ApplyContext {
  /** Local date and time, YYYY-MM-DDTHH:mm. */
  now: string;
  /** Issues the next unused event reference. */
  nextRef: () => string;
}

const addHours = (iso: string, h: number) => {
  const d = new Date(`${iso}:00Z`);
  d.setUTCHours(d.getUTCHours() + h);
  return d.toISOString().slice(0, 16);
};
/** Hours an owner has to acknowledge an assignment, by priority. */
export const ACK_HOURS: Record<ResponsePriority, number> = { Immediate: 1, High: 4, Normal: 24, Low: 48 };

const fail = (error: string): Result => ({ ok: false, error });

/** Apply one decision to a case. Refuses anything the person may not do, or that lacks a required reason. */
export const apply = (inc: IncidentEvent, cmd: Command, a: Actor, ctx: ApplyContext): Result => {
  if (!allowed(inc, a).has(cmd.type)) return fail("You cannot do this on the case as it stands.");
  const { now } = ctx;
  const entry = (action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({ at: now, by: a.name, role: a.title, action, ...extra });
  const reasonOf = (r: string) => r.trim();
  let next: IncidentEvent = inc;
  let log: HistoryEntry;

  switch (cmd.type) {
    case "submit": {
      const problems = reportProblems(inc);
      if (problems.length) return fail(problems[0].message);
      const status: IncidentStatus = inc.stream === "Risk" ? "Pending risk verification" : "Submitted";
      next = { ...inc, ref: inc.ref ?? ctx.nextRef(), status, submittedAt: inc.submittedAt ?? now, returnedTo: undefined, decisionReason: undefined };
      log = entry(inc.ref ? "Corrected and resubmitted" : "Submitted", { before: inc.status, after: status });
      break;
    }
    case "verify": {
      if (!cmd.owner.trim()) return fail("Choose who will own the investigation.");
      if (!cmd.category || cmd.category === "Unsure") return fail("Confirm the risk category before routing.");
      if (!cmd.riskId && !inc.risk.proposedRisk.trim()) return fail("Confirm the linked risk, or keep the proposed new risk.");
      next = {
        ...inc, status: "Verified and assigned", owner: cmd.owner, severity: cmd.severity, priority: cmd.priority,
        ackDue: addHours(now, ACK_HOURS[cmd.priority]), acknowledgedAt: undefined,
        risk: { ...inc.risk, category: cmd.category, riskId: cmd.riskId, outcomeType: cmd.outcomeType ?? inc.risk.outcomeType },
      };
      log = entry("Verified as a risk incident and assigned", { before: inc.status, after: `Assigned to ${cmd.owner}`, reason: reasonOf(cmd.note) || undefined });
      break;
    }
    case "returnToReporter": {
      if (!reasonOf(cmd.reason)) return fail("Say what the reporter needs to clarify.");
      next = { ...inc, status: "Returned", returnedTo: "reporter", decisionReason: reasonOf(cmd.reason) };
      log = entry("Returned to the reporter for clarification", { before: inc.status, after: "Returned", reason: reasonOf(cmd.reason) });
      break;
    }
    case "notAccepted": {
      if (!reasonOf(cmd.reason)) return fail("A reason is always recorded when a report is not accepted.");
      next = { ...inc, status: "Not accepted", notAcceptedAs: cmd.as, decisionReason: reasonOf(cmd.reason) };
      log = entry(`Not accepted (${cmd.as})`, { before: inc.status, after: "Not accepted", reason: reasonOf(cmd.reason) });
      break;
    }
    case "duplicate": {
      if (!reasonOf(cmd.reason)) return fail("Say which report this one duplicates.");
      next = { ...inc, status: "Duplicate", decisionReason: reasonOf(cmd.reason) };
      log = entry("Marked as a duplicate", { before: inc.status, after: "Duplicate", reason: reasonOf(cmd.reason) });
      break;
    }
    case "correctStream": {
      if (!reasonOf(cmd.reason)) return fail("Say why the report belongs in the other stream.");
      const stream: IncidentStream = inc.stream === "Risk" ? "HSE" : "Risk";
      const status: IncidentStatus = stream === "HSE" ? "Submitted" : "Pending risk verification";
      next = { ...inc, stream, status, owner: null, ackDue: undefined, acknowledgedAt: undefined };
      log = entry(`Stream corrected to ${streamLabel(stream)} (same reference)`, { before: streamLabel(inc.stream), after: streamLabel(stream), reason: reasonOf(cmd.reason) });
      break;
    }
    case "triage": {
      if (!cmd.owner.trim()) return fail("Choose the investigator.");
      next = {
        ...inc, status: "HSE triage", owner: cmd.owner, severity: cmd.severity, priority: cmd.priority,
        ackDue: addHours(now, ACK_HOURS[cmd.priority]), acknowledgedAt: undefined,
        hse: { ...inc.hse, eventType: cmd.eventType ?? inc.hse.eventType },
      };
      log = entry("Triaged and assigned", { before: inc.status, after: `Assigned to ${cmd.owner}` });
      break;
    }
    case "reassign": {
      if (!cmd.owner.trim() || cmd.owner === inc.owner) return fail("Choose a different owner.");
      if (!reasonOf(cmd.reason)) return fail("A reason is required to reassign a case.");
      next = { ...inc, owner: cmd.owner, ackDue: addHours(now, ACK_HOURS[inc.priority || "Normal"]), acknowledgedAt: undefined };
      log = entry("Reassigned", { before: inc.owner ?? "—", after: cmd.owner, reason: reasonOf(cmd.reason) });
      break;
    }
    case "acknowledge": {
      const status: IncidentStatus = inc.stream === "Risk" ? "In progress" : "Assigned and acknowledged";
      next = { ...inc, status, acknowledgedAt: now };
      log = entry("Assignment acknowledged", { before: inc.status, after: status });
      break;
    }
    case "hold": {
      if (!reasonOf(cmd.reason)) return fail("A reason is required to put a case on hold.");
      next = { ...inc, status: "On hold", heldFrom: inc.status };
      log = entry("Put on hold", { before: inc.status, after: "On hold", reason: reasonOf(cmd.reason) });
      break;
    }
    case "resume": {
      const status = inc.heldFrom ?? (inc.stream === "Risk" ? "In progress" : "Investigation and actions");
      next = { ...inc, status, heldFrom: undefined };
      log = entry("Resumed", { before: "On hold", after: status });
      break;
    }
    case "saveInvestigation": {
      next = { ...inc, investigation: { ...cmd.investigation, by: a.name, at: now } };
      if (inc.status === "Assigned and acknowledged") next.status = "Investigation and actions";
      log = entry("Investigation findings saved");
      break;
    }
    case "saveAction": {
      const x = cmd.action;
      if (!x.title.trim()) return fail("Give the action a title.");
      if (!x.owner.trim()) return fail("Every action needs an owner.");
      if (!x.due) return fail("Every action needs a due date.");
      if (x.status === "Completed with evidence" && !x.evidence.trim()) return fail("Describe the completion evidence before marking the action complete.");
      const exists = !!x.ref && inc.actions.some((y) => y.ref === x.ref);
      if (!exists && !isOwner(inc, a)) return fail("Only the case owner can add an action.");
      const ref = exists ? x.ref : `${inc.ref}-A${inc.actions.length + 1}`;
      const before = inc.actions.find((y) => y.ref === ref);
      if (before && before.due !== x.due && !isOwner(inc, a)) return fail("Only the case owner can change the due date.");
      next = { ...inc, actions: exists ? inc.actions.map((y) => (y.ref === ref ? { ...x, ref } : y)) : [...inc.actions, { ...x, ref }] };
      if (inc.status === "Assigned and acknowledged") next.status = "Investigation and actions";
      log = entry(exists ? `Action ${ref} updated` : `Action ${ref} added`, before ? { before: `${before.status} · ${before.progress}%`, after: `${x.status} · ${x.progress}%` } : { after: `${x.type}: ${x.title}` });
      break;
    }
    case "acceptAction": {
      if (!reasonOf(cmd.reason)) return fail("A reason is required to accept closing with a critical action still open.");
      if (!inc.actions.some((x) => x.ref === cmd.ref)) return fail("That action is not on this case.");
      next = { ...inc, actions: inc.actions.map((x) => (x.ref === cmd.ref ? { ...x, acceptance: { by: a.name, at: now, reason: reasonOf(cmd.reason) } } : x)) };
      log = entry(`Accepted open critical action ${cmd.ref}`, { reason: reasonOf(cmd.reason) });
      break;
    }
    case "requestClosure": {
      const gaps = closureGaps(inc);
      if (gaps.length) return fail(`${gaps[0]}.`);
      const status: IncidentStatus = inc.stream === "Risk" ? "Closure requested" : "HSE review";
      next = { ...inc, status, returnedTo: undefined };
      log = entry(inc.stream === "Risk" ? "Closure requested" : "Sent for HSE review", { before: inc.status, after: status });
      break;
    }
    case "approve": {
      next = { ...inc, status: "Head approved" };
      log = entry("Closure approved by the Department Head", { before: inc.status, after: "Head approved" });
      break;
    }
    case "return": {
      if (!reasonOf(cmd.reason)) return fail("Say what needs to be corrected.");
      next = { ...inc, status: "Returned", returnedTo: "owner", decisionReason: reasonOf(cmd.reason) };
      log = entry("Returned to the owner for corrections", { before: inc.status, after: "Returned", reason: reasonOf(cmd.reason) });
      break;
    }
    case "close": {
      const gaps = closureGaps(inc);
      if (gaps.length) return fail(`${gaps[0]}.`);
      next = { ...inc, status: "Closed" };
      log = entry(inc.stream === "Risk" ? "Verified and closed" : "Evidence verified and case closed", { before: inc.status, after: "Closed" });
      break;
    }
    case "reopen": {
      if (!reasonOf(cmd.reason)) return fail("A reason is required to reopen a case.");
      const status: IncidentStatus = inc.status === "Closed" ? "Reopened" : "Pending risk verification";
      next = { ...inc, status, notAcceptedAs: undefined, decisionReason: undefined };
      log = entry("Reopened", { before: inc.status, after: status, reason: reasonOf(cmd.reason) });
      break;
    }
    case "requestRiskReview": {
      if (!reasonOf(cmd.reason)) return fail("Say why this event may matter to the organisation’s risks.");
      next = { ...inc, riskReview: { requestedBy: a.name, requestedAt: now, reason: reasonOf(cmd.reason), status: "Requested", riskId: null, outcome: "" } };
      log = entry("Linked risk review requested (same reference, no second incident)", { reason: reasonOf(cmd.reason) });
      break;
    }
    case "startRiskReview": {
      next = { ...inc, riskReview: { ...inc.riskReview!, status: "In review" } };
      log = entry("Risk review started");
      break;
    }
    case "completeRiskReview": {
      if (!cmd.outcome.trim()) return fail("Record the outcome of the risk review.");
      next = { ...inc, riskReview: { ...inc.riskReview!, status: "Completed with outcome", outcome: cmd.outcome.trim(), riskId: cmd.riskId, completedBy: a.name, completedAt: now } };
      log = entry("Risk review completed", { after: cmd.riskId ? `Linked to ${cmd.riskId}` : "No risk linked" });
      break;
    }
    case "riskReviewNotRequired": {
      if (!reasonOf(cmd.reason)) return fail("Say why a risk review is not required.");
      next = { ...inc, riskReview: { ...inc.riskReview!, status: "Not required", outcome: reasonOf(cmd.reason), completedBy: a.name, completedAt: now } };
      log = entry("Risk review marked as not required", { reason: reasonOf(cmd.reason) });
      break;
    }
    case "comment": {
      if (!cmd.text.trim()) return fail("Write the comment first.");
      if (cmd.restricted && !canSeeInvestigation(inc, a)) return fail("Only the case team can add investigation notes.");
      return { ok: true, inc: { ...inc, comments: [...inc.comments, { at: now, by: a.name, text: cmd.text.trim(), restricted: cmd.restricted }] } };
    }
  }

  return { ok: true, inc: { ...next, history: [...next.history, log], notifications: [...next.notifications, ...notificationsFor(next, cmd.type, now)] } };
};

/* ─────────────────────────── Counting and reporting ─────────────────────────── */

/** A submitted report that has not been accepted into its stream yet. */
export const isPending = (inc: IncidentEvent) => inc.stream === "Risk" && (inc.status === "Pending risk verification" || (inc.status === "Returned" && inc.returnedTo === "reporter"));

/** An accepted event: counted once in totals. Drafts, pending reports, duplicates and reports not accepted are left out. */
export const isCounted = (inc: IncidentEvent) => !!inc.ref && inc.status !== "Draft" && inc.status !== "Duplicate" && inc.status !== "Not accepted" && !isPending(inc);

export interface IncidentStats {
  /** Unique accepted events. */
  events: number;
  open: number;
  closed: number;
  pending: number;
  duplicates: number;
  notAccepted: number;
  itRequests: number;
  overdueActions: number;
  openActions: number;
  /** HSE events with a linked risk review: a subset, never added to the total. */
  linkedReviews: number;
  bySeverity: Record<IncidentSeverity, number>;
  byStatus: Record<string, number>;
  byDept: Record<string, number>;
  byType: Record<string, number>;
  /** Sum of known and estimated losses. Unknown amounts are not treated as zero. */
  knownLoss: number;
  unknownLoss: number;
}

export const incidentStats = (rows: IncidentEvent[], today: string): IncidentStats => {
  const submitted = rows.filter((r) => r.status !== "Draft" && r.ref);
  const counted = submitted.filter(isCounted);
  const tally = (key: (r: IncidentEvent) => string) => counted.reduce<Record<string, number>>((m, r) => ({ ...m, [key(r)]: (m[key(r)] ?? 0) + 1 }), {});
  const actions = counted.flatMap((r) => r.actions);
  const riskRows = counted.filter((r) => r.stream === "Risk");
  return {
    events: counted.length,
    open: counted.filter((r) => r.status !== "Closed").length,
    closed: counted.filter((r) => r.status === "Closed").length,
    pending: submitted.filter(isPending).length,
    duplicates: submitted.filter((r) => r.status === "Duplicate").length,
    notAccepted: submitted.filter((r) => r.status === "Not accepted" && r.notAcceptedAs !== "IT request").length,
    itRequests: submitted.filter((r) => r.status === "Not accepted" && r.notAcceptedAs === "IT request").length,
    overdueActions: actions.filter((x) => actionOverdue(x, today)).length,
    openActions: actions.filter((x) => !actionDone(x)).length,
    linkedReviews: counted.filter((r) => r.stream === "HSE" && r.riskReview).length,
    bySeverity: SEVERITIES.reduce((m, s) => ({ ...m, [s]: counted.filter((r) => r.severity === s).length }), {} as Record<IncidentSeverity, number>),
    byStatus: tally((r) => r.status),
    byDept: tally((r) => r.dept),
    byType: tally((r) => (r.stream === "Risk" ? r.risk.outcomeType || "Unsure" : r.hse.eventType || "Not classified")),
    knownLoss: riskRows.reduce((sum, r) => sum + (r.risk.loss.kind !== "Unknown" ? (r.risk.loss.value ?? 0) : 0), 0),
    unknownLoss: riskRows.filter((r) => r.risk.loss.kind === "Unknown").length,
  };
};

export interface IncidentFilter {
  q?: string;
  stream?: IncidentStream | "";
  status?: string;
  severity?: string;
  dept?: string;
  /** Only cases waiting for this person. */
  mine?: boolean;
}

/** True when the case is waiting for this person to act. */
export const needsMe = (inc: IncidentEvent, a: Actor): boolean => {
  const can = allowed(inc, a);
  const decisive: CommandType[] = ["submit", "verify", "triage", "acknowledge", "approve", "close", "requestClosure", "startRiskReview", "completeRiskReview", "resume"];
  // Once an investigator is assigned, triage is done: the case waits for the acknowledgement.
  return decisive.some((c) => can.has(c) && !(c === "triage" && inc.owner));
};

export const filterIncidents = (rows: IncidentEvent[], f: IncidentFilter, a: Actor): IncidentEvent[] => {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows.filter(
    (r) =>
      canSee(r, a) &&
      (!q || (r.ref ?? "").toLowerCase().includes(q) || r.title.toLowerCase().includes(q)) &&
      (!f.stream || r.stream === f.stream) &&
      (!f.status || r.status === f.status) &&
      (!f.severity || r.severity === f.severity) &&
      (!f.dept || r.dept === f.dept) &&
      (!f.mine || needsMe(r, a)),
  );
};

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** The register as a spreadsheet file. Restricted HSE details are never exported. */
export const incidentsCsv = (rows: IncidentEvent[]): string => {
  const head = ["Reference", "Stream", "Title", "Type", "Department", "Location", "Occurred", "Severity", "Priority", "Status", "Owner", "Reporter", "Linked risk", "Open actions", "Submitted"];
  const lines = rows.map((r) =>
    [
      r.ref, streamLabel(r.stream), r.title, r.stream === "Risk" ? r.risk.outcomeType : r.hse.eventType, r.dept, r.location,
      r.occurred.unknown ? "Not known" : r.occurred.at.replace("T", " "), r.severity, r.priority, r.status, r.owner ?? "", r.reporter,
      r.risk.riskId ?? r.riskReview?.riskId ?? "", r.actions.filter((x) => !actionDone(x)).length, (r.submittedAt ?? "").replace("T", " "),
    ].map(csvCell).join(","),
  );
  return [head.map(csvCell).join(","), ...lines].join("\r\n");
};

/** The next unused reference, e.g. INC-015. References are never reused. */
export const nextIncidentRef = (rows: IncidentEvent[]): string => {
  const n = Math.max(0, ...rows.map((r) => parseInt((r.ref ?? "").replace(/\D/g, ""), 10) || 0)) + 1;
  return `INC-${String(n).padStart(3, "0")}`;
};

/** The short record other modules use to show incidents linked to a risk. */
export const toLinkedIncident = (inc: IncidentEvent): Incident => ({
  id: inc.ref ?? inc.id,
  title: inc.title,
  level: inc.severity === "Critical" ? 3 : inc.severity === "High" ? 2 : 1,
  type: inc.stream === "Risk" ? inc.risk.outcomeType || "Risk incident" : inc.hse.eventType || "HSE incident",
  dept: inc.dept,
  date: inc.occurred.at.slice(0, 10) || (inc.submittedAt ?? "").slice(0, 10),
  status: inc.status === "Closed" ? "Closed" : inc.status === "In progress" || inc.status === "Investigation and actions" ? "RCA In Progress" : "Open",
  risk: inc.risk.riskId ?? inc.riskReview?.riskId ?? null,
  bcp: false,
  rca: !!inc.investigation.rootCause || inc.severity === "High" || inc.severity === "Critical",
  owner: inc.owner ?? "Unassigned",
});
