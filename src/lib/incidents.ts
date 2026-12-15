/**
 * Incident portal rules: two streams (Risk Incident and HSE Incident), each with
 * its own form, team and closure workflow, under one event reference.
 *
 *   Risk  Pending risk verification → Verified and assigned → In progress →
 *         Closure requested → Head approved → Closed
 *   HSE   Submitted → HSE triage → Assigned and acknowledged →
 *         Investigation and actions → HSE review → Closed
 *
 * Rules that hold in both streams:
 *   - Two-person rule: whoever investigated a case never approves its closure (closureRoute).
 *   - The response level (1 to 3) is set at triage and decides who leads; Level 3 is confirmed
 *     by the Risk Specialist or the Risk Committee.
 *   - Changing the severity, the priority or what was agreed about an action needs a reason,
 *     and every step is kept in the case history with the values before and after.
 *   - An action is completed by its owner with evidence and closed by the stream's team. A case
 *     can close with follow-up actions open; their owners can still finish them.
 * Risk stream only: the incident report is due to the Risk Specialist a set number of working
 * days after discovery, and where a root-cause analysis is required it is approved before closure.
 * Notices are shown in the portal: nothing here sends an email or a text message.
 *
 * Everything here is a pure function so the rules can be tested on their own.
 * In this demo the Risk Specialist is the GRC Administrator role, and the HSE
 * Coordinator role also holds the HSE reviewer authority.
 */
import type { RaiseInput } from "@/lib/riskWorkflow";
import { DEFAULT_SETTINGS, addBusinessDays } from "@/lib/settings";
import type { ChangeEntry, GrcSettings, Incident, Role } from "@/types/domain";
import type {
  ActionType, CaseInvestigator, Evidence, HistoryEntry, HseEventType, ImpactRating, IncidentAction, IncidentActionStatus, IncidentEvent, IncidentSeverity,
  IncidentStatus, IncidentStream, Investigation, NotificationRecord, ReportReviewStatus, ResponseLevel, ResponseLevelRecord, ResponsePriority, RiskOutcomeType,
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
  { id: "Rapidly Recovered Loss", text: "A loss happened but was fully recovered within 7 days, for example a payment returned the same week." },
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

/** How big the response is. Set at triage; it decides who leads. */
export const RESPONSE_LEVELS: { level: ResponseLevel; label: string; text: string; lead: string }[] = [
  { level: 1, label: "Level 1", text: "Handled with normal procedures.", lead: "The department’s Champion" },
  { level: 2, label: "Level 2", text: "The continuity plan is activated.", lead: "The Department Head with the Risk Specialist" },
  { level: 3, label: "Level 3", text: "A crisis.", lead: "The Risk Committee" },
];

/** Emergency response never waits for the portal. Shown on both forms before submission. */
export const EMERGENCY_GUIDANCE = "If anyone is in danger, call the emergency services (999) and building security first. Report here once people are safe.";

export const RISK_PATH: IncidentStatus[] = ["Pending risk verification", "Verified and assigned", "In progress", "Closure requested", "Head approved", "Closed"];
export const HSE_PATH: IncidentStatus[] = ["Submitted", "HSE triage", "Assigned and acknowledged", "Investigation and actions", "HSE review", "Closed"];

/** What happens to a report after it is sent, in plain words. Shown beside the form. */
export const AFTER_SUBMIT: Record<IncidentStream, string[]> = {
  Risk: [
    "The Risk Specialist checks that it is a risk incident, sets the response level and assigns an owner. An everyday IT problem is for the IT service desk instead.",
    "The owner acknowledges the case, investigates it and sends the incident report to the Risk Specialist. Where a root-cause analysis is required, the Risk Specialist approves it or sends it back.",
    "The Head of the department approves the closure.",
    "The Risk Specialist verifies the work and closes the case. A linked risk in the register is then marked for review.",
  ],
  HSE: [
    "The HSE Coordinator reviews the report, sets the response level and assigns an investigator.",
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
export const isCommittee = (a: Actor) => a.role === "Risk Committee";
export const isHseTeam = (a: Actor) => a.role === "HSE Coordinator";
export const isHeadOf = (inc: IncidentEvent, a: Actor) => a.role === "Department Head" && a.dept === inc.dept;
export const isOwner = (inc: IncidentEvent, a: Actor) => !!inc.owner && inc.owner === a.name;
export const isReporter = (inc: IncidentEvent, a: Actor) => inc.reporter === a.name;
/** The team that runs the stream the case is in: the Risk Specialist, or the HSE Coordinator. */
export const isSteward = (inc: IncidentEvent, a: Actor) => (inc.stream === "Risk" ? isSpecialist(a) : isHseTeam(a));
/** Level 3 (crisis) is confirmed only by the Risk Specialist or the Risk Committee. */
export const mayConfirmLevel3 = (a: Actor) => isSpecialist(a) || isCommittee(a);

/* ─────────────────────────── Two-person rule on closure ─────────────────────────── */

/** The demo role behind a persona name, for cases saved before the role was kept with the name. */
const demoRoleOf = (name: string, dept: string): CaseInvestigator => {
  if (name === "Amira Hassan") return { name, role: "GRC Administrator", dept: "GRC" };
  if (name === "Rana Saeed") return { name, role: "HSE Coordinator", dept };
  if (name.startsWith("Head of ")) return { name, role: "Department Head", dept: name.slice(8) };
  if (name.endsWith(" Champion")) return { name, role: "Risk / BCM Champion", dept: name.slice(0, -9) };
  return { name, role: "Normal Staff", dept };
};

/** Everyone who did investigation work on the case: acknowledged it, recorded findings or actions, or asked for closure. */
export const investigatorsOf = (inc: IncidentEvent): CaseInvestigator[] => {
  const list = [...(inc.investigators ?? [])];
  for (const name of [inc.acknowledgedAt ? inc.owner : null, inc.investigation.by]) {
    if (name && !list.some((x) => x.name === name)) list.push(demoRoleOf(name, inc.dept));
  }
  return list;
};
export const isInvestigator = (inc: IncidentEvent, a: Actor) => investigatorsOf(inc).some((x) => x.name === a.name);
const withInvestigator = (inc: IncidentEvent, a: Actor): IncidentEvent =>
  (inc.investigators ?? []).some((x) => x.name === a.name) ? inc : { ...inc, investigators: [...(inc.investigators ?? []), { name: a.name, role: a.role, dept: a.dept }] };

export type Closer = "Risk Specialist" | "HSE Coordinator" | "Department Head" | "Risk Committee";

export interface ClosureRoute {
  /** Risk stream: the Department Head approves before the final check. Left out when the Head investigated, or when the Head takes the final decision. */
  headStep: boolean;
  /** Who takes the final decision to close, and reviews the root cause. Never someone who investigated the case. */
  closer: Closer;
  /** Why the route differs from the usual one, in plain words. Empty when it is the usual route. */
  why: string;
}

/**
 * Who approves the closure. The person who investigated a case never approves its closure:
 * when the stream's own team investigated, the decision passes to the Head of the case's
 * department, and to the Risk Committee when the severity is Critical or the Head investigated too.
 */
export const closureRoute = (inc: IncidentEvent): ClosureRoute => {
  const risk = inc.stream === "Risk";
  const people = investigatorsOf(inc);
  const team: Closer = risk ? "Risk Specialist" : "HSE Coordinator";
  const teamDid = people.some((x) => x.role === (risk ? "GRC Administrator" : "HSE Coordinator"));
  const headDid = people.some((x) => x.role === "Department Head" && x.dept === inc.dept);
  const head = `the Head of ${inc.dept}`;
  if (!teamDid) {
    return { headStep: risk && !headDid, closer: team, why: risk && headDid ? `The Head of ${inc.dept} investigated this case, so cannot approve its closure. The Risk Specialist checks it and closes it.` : "" };
  }
  if (inc.severity !== "Critical" && !headDid) return { headStep: false, closer: "Department Head", why: `The ${team} investigated this case, so cannot approve its closure. It goes to ${head} instead.` };
  return {
    headStep: risk && !headDid, closer: "Risk Committee",
    why: headDid
      ? `The ${team} and ${head} both investigated this case, so the closure goes to the Risk Committee.`
      : `The ${team} investigated this case and its severity is Critical, so the closure goes to the Risk Committee.`,
  };
};

const holdsCloser = (closer: Closer, inc: IncidentEvent, a: Actor): boolean =>
  closer === "Risk Specialist" ? isSpecialist(a) : closer === "HSE Coordinator" ? isHseTeam(a) : closer === "Department Head" ? isHeadOf(inc, a) : isCommittee(a);
const closerLabel = (closer: Closer, inc: IncidentEvent): string =>
  closer === "Risk Specialist" ? "the Risk Specialist" : closer === "HSE Coordinator" ? "the HSE reviewer" : closer === "Department Head" ? `the Head of ${inc.dept}` : "the Risk Committee";
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/* ─────────────────────────── Visibility ─────────────────────────── */

/** Records a user is allowed to open. Drafts are private to their author. */
export const canSee = (inc: IncidentEvent, a: Actor): boolean => {
  if (inc.status === "Draft") return isReporter(inc, a);
  if (isReporter(inc, a) || isOwner(inc, a) || inc.actions.some((x) => x.owner === a.name)) return true;
  if (isSpecialist(a)) return true; // the authorised combined view; restricted HSE details stay hidden
  if (isHseTeam(a)) return inc.stream === "HSE";
  // The Risk Committee sees the cases it leads (Level 3) and the cases whose closure comes to it.
  if (isCommittee(a)) return inc.responseLevel?.level === 3 || closureRoute(inc).closer === "Risk Committee";
  return (a.role === "Department Head" || a.role === "Risk / BCM Champion") && a.dept === inc.dept;
};

/**
 * Health and personal details, and restricted evidence, are for authorised HSE roles, the HSE
 * investigator and the person who reported them. The restriction belongs to the details and the
 * files: it stays when a case is moved to the other stream.
 */
export const canSeeRestricted = (inc: IncidentEvent, a: Actor): boolean => isHseTeam(a) || isReporter(inc, a) || (inc.stream === "HSE" && isOwner(inc, a));

/** One attached file: a restricted file can be opened by the roles above and by the person who added it. */
export const canSeeEvidence = (inc: IncidentEvent, e: Evidence, a: Actor): boolean => !e.restricted || e.by === a.name || canSeeRestricted(inc, a);

/** Investigation findings and notes are hidden from the reporter and from anyone outside the case team. */
export const canSeeInvestigation = (inc: IncidentEvent, a: Actor): boolean =>
  isOwner(inc, a) || isHeadOf(inc, a) || isSteward(inc, a) || holdsCloser(closureRoute(inc).closer, inc, a);

/* ─────────────────────────── Actions and time limits ─────────────────────────── */

export const actionDone = (x: Pick<IncidentAction, "status">) => x.status === "Completed with evidence" || x.status === "Closed";
export const actionOverdue = (x: IncidentAction, today: string) => !actionDone(x) && !!x.due && x.due < today;
export const ackOverdue = (inc: IncidentEvent, now: string) => !!inc.owner && !inc.acknowledgedAt && !!inc.ackDue && inc.ackDue < now && !isEnded(inc);

export interface AckState {
  /** The time the owner had to acknowledge by. */
  due: string;
  at?: string;
  /** met: acknowledged in time. missed: acknowledged late. waiting: not yet due. overdue: past the deadline and still not acknowledged. */
  state: "met" | "missed" | "waiting" | "overdue";
}
/** The acknowledgement deadline and whether it was met, worked out from the times recorded on the case. Null when nobody is assigned. */
export const ackState = (inc: IncidentEvent, now: string): AckState | null => {
  if (!inc.owner || !inc.ackDue) return null;
  if (inc.acknowledgedAt) return { due: inc.ackDue, at: inc.acknowledgedAt, state: inc.acknowledgedAt <= inc.ackDue ? "met" : "missed" };
  return { due: inc.ackDue, state: inc.ackDue < now && !isEnded(inc) ? "overdue" : "waiting" };
};

export const isEnded = (inc: IncidentEvent) => inc.status === "Closed" || inc.status === "Duplicate" || inc.status === "Not accepted";
const ownerMayWork = (inc: IncidentEvent) =>
  inc.stream === "Risk"
    ? inc.status === "In progress" || inc.status === "Reopened" || (inc.status === "Returned" && inc.returnedTo === "owner")
    : inc.status === "Assigned and acknowledged" || inc.status === "Investigation and actions" || inc.status === "Reopened" || inc.status === "Returned";

/** Actions carried past closure: the case is closed and these are still open with their owners. */
export const followUpActions = (inc: IncidentEvent): IncidentAction[] => (inc.status === "Closed" ? inc.actions.filter((x) => !actionDone(x)) : []);
/** "Closed", or "Closed with 2 follow-up actions open". */
export const closedLabel = (inc: IncidentEvent): string => {
  const n = followUpActions(inc).length;
  return n ? `Closed with ${n} follow-up ${n === 1 ? "action" : "actions"} open` : "Closed";
};
/** The open actions this person owns on a case, including follow-up actions on a closed case. */
export const myOpenActions = (inc: IncidentEvent, a: Actor): IncidentAction[] =>
  inc.status === "Draft" || inc.status === "Duplicate" || inc.status === "Not accepted" ? [] : inc.actions.filter((x) => x.owner === a.name && !actionDone(x));

/* ─────────────────────────── Response level ─────────────────────────── */

export interface ResponseLead {
  level: ResponseLevel;
  /** False while Level 3 is only proposed. */
  confirmed: boolean;
  label: string;
  /** Who leads the response. */
  lead: string;
  text: string;
}
/** The response level of a case and who leads it. Null until it is set at triage. */
export const responseLead = (inc: IncidentEvent): ResponseLead | null => {
  const r = inc.responseLevel;
  if (!r) return null;
  const two = `Head of ${inc.dept} with the Risk Specialist`;
  if (r.level === 1) return { level: 1, confirmed: true, label: "Level 1", lead: `${inc.dept} Champion`, text: "Handled with normal procedures." };
  if (r.level === 2) return { level: 2, confirmed: true, label: "Level 2", lead: two, text: "The continuity plan is activated." };
  return r.awaitingConfirmation
    ? { level: 3, confirmed: false, label: "Level 3 proposed", lead: two, text: "A crisis has been proposed. The case is led as Level 2 until the Risk Specialist or the Risk Committee confirms it." }
    : { level: 3, confirmed: true, label: "Level 3", lead: "Risk Committee", text: "A crisis." };
};
const levelText = (r?: ResponseLevelRecord) => (!r ? "Not set" : r.level === 3 && r.awaitingConfirmation ? "Level 3 (proposed, not confirmed)" : `Level ${r.level}`);

/* ─────────────────────────── Incident report and root cause (Risk stream) ─────────────────────────── */

/** A root-cause analysis is required for losses of medium severity and above, rapidly recovered losses and near misses. */
export const rcaRequired = (inc: Pick<IncidentEvent, "stream" | "severity" | "risk">): boolean => {
  if (inc.stream !== "Risk") return false;
  const o = inc.risk.outcomeType;
  if (o === "Rapidly Recovered Loss" || o === "Near Miss") return true;
  if (o === "Operational Loss" || o === "Potential Loss") return inc.severity === "Medium" || inc.severity === "High" || inc.severity === "Critical";
  return false;
};

const reportDue = (inc: IncidentEvent, days: number): string | null => {
  const from = (!inc.discovered.unknown && inc.discovered.at) || inc.submittedAt;
  return from ? addBusinessDays(from, days) : null;
};

export interface ReportState {
  /** The root cause must be approved before the case can close. */
  rcaRequired: boolean;
  /** The date the incident report (and root cause) is due to the Risk Specialist. */
  due: string | null;
  status: ReportReviewStatus;
  sentAt?: string;
  /** Not sent and past the due date, or sent after it. */
  late: boolean;
}
/**
 * Where the incident report stands for an accepted Risk-stream case. It is due a set number of
 * working days after discovery (after the report was sent in, when the discovery date is not known).
 */
export const reportState = (inc: IncidentEvent, today: string, settings: Pick<GrcSettings, "rcaBusinessDays"> = DEFAULT_SETTINGS): ReportState | null => {
  if (inc.stream !== "Risk" || !isCounted(inc)) return null;
  const due = inc.rcaDue ?? reportDue(inc, settings.rcaBusinessDays);
  const sentAt = inc.rca?.sentAt;
  const late = !!due && (sentAt ? sentAt.slice(0, 10) > due : inc.status !== "Closed" && today > due);
  return { rcaRequired: rcaRequired(inc), due, status: inc.rca?.status ?? "Not sent", sentAt, late };
};

/** What this person may do with one action right now, or with a new action when `x` is null. The same rules `apply` enforces. */
export const actionRights = (inc: IncidentEvent, x: IncidentAction | null, a: Actor): { update: boolean; manage: boolean; close: boolean } => {
  if (!allowed(inc, a).has("saveAction")) return { update: false, manage: false, close: false };
  const steward = isSteward(inc, a);
  const ended = isEnded(inc);
  // manage: add an action, or change its type, description, owner, due date or critical flag.
  const manage = !ended && ((isOwner(inc, a) && ownerMayWork(inc)) || steward);
  if (!x) return { update: manage, manage, close: false };
  const update = manage || (steward && ended) || (x.owner === a.name && !(ended && actionDone(x)));
  // close: check the evidence and close the action. Never its own owner.
  return { update, manage, close: steward && x.owner !== a.name };
};

/** What still has to be recorded before the owner can ask for closure. Empty means ready. */
export const closureGaps = (inc: IncidentEvent): string[] => {
  const gaps: string[] = [];
  const v = inc.investigation;
  const risk = inc.stream === "Risk";
  const rca = rcaRequired(inc);
  if (!v.findings.trim()) gaps.push(risk ? "Record the findings on the consequence" : "Record what the investigation found");
  if ((!risk || rca) && !v.rootCause.trim()) gaps.push("Record the root cause, or why none could be established");
  if (!v.lessons.trim()) gaps.push("Record the lessons learned");
  if (risk && !v.riskReviewOutcome.trim()) gaps.push("Record the outcome of the risk review");
  if (rca) {
    const reviewer = closerLabel(closureRoute(inc).closer, inc);
    const status = inc.rca?.status ?? "Not sent";
    if (status === "Not sent") gaps.push(`Send the incident report and root cause to ${reviewer} for review`);
    else if (status === "Sent") gaps.push(`${cap(reviewer)} has not approved the root cause yet`);
    else if (status === "Sent back") gaps.push("The root cause was sent back: correct it and send it again");
  }
  for (const x of inc.actions) {
    if (actionDone(x)) {
      if (!x.evidence.trim()) gaps.push(`Action ${x.ref} is marked done without evidence`);
      continue;
    }
    if (x.acceptance) continue;
    if (x.critical) gaps.push(`Critical action ${x.ref} is still open: complete it, or have it accepted`);
    else if (x.type === "Corrective Action") gaps.push(`Corrective action ${x.ref} is still open`);
    else if (!x.owner.trim() || !x.due) gaps.push(`Preventive action ${x.ref} needs an owner and a due date to continue after closure`);
  }
  return gaps;
};

export type Command =
  | { type: "submit" }
  | { type: "verify"; owner: string; category: string; severity: IncidentSeverity; priority: ResponsePriority; outcomeType?: RiskOutcomeType; riskId: string | null; note: string; responseLevel?: ResponseLevel; levelReason?: string }
  | { type: "returnToReporter"; reason: string }
  | { type: "notAccepted"; as: "IT request" | "No risk relevance"; reason: string }
  | { type: "duplicate"; reason: string }
  | { type: "correctStream"; reason: string }
  | { type: "triage"; owner: string; severity: IncidentSeverity; priority: ResponsePriority; eventType?: HseEventType; responseLevel?: ResponseLevel; levelReason?: string }
  | { type: "reassign"; owner: string; reason: string }
  | { type: "acknowledge" }
  /** After triage: change the severity, the response priority or (Risk stream) the outcome type. A reason is required. */
  | { type: "reclassify"; severity: IncidentSeverity; priority: ResponsePriority; outcomeType?: RiskOutcomeType; reason: string }
  /** Change the response level. Level 3 set by anyone but the Risk Specialist or the Risk Committee is recorded as proposed. */
  | { type: "setResponseLevel"; level: ResponseLevel; reason: string }
  | { type: "hold"; reason: string }
  | { type: "resume" }
  | { type: "saveInvestigation"; investigation: Investigation }
  /** `reason` is required when the critical flag, the type or the due date of an existing action changes. */
  | { type: "saveAction"; action: IncidentAction; reason?: string }
  | { type: "acceptAction"; ref: string; reason: string }
  /** Risk stream: hand the incident report (and root cause, where required) to the Risk Specialist. */
  | { type: "submitRca" }
  /** Risk stream: approve the root cause, or send the report back with a reason. */
  | { type: "reviewRca"; approve: boolean; reason: string }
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
  const add = (...c: CommandType[]) => c.forEach((x) => can.add(x));
  const s = inc.status;
  const risk = inc.stream === "Risk";
  const specialist = isSpecialist(a);
  const hse = isHseTeam(a);
  const owner = isOwner(inc, a);
  const steward = risk ? specialist : hse; // the team that runs the stream
  const ended = isEnded(inc);

  if (isReporter(inc, a) && (s === "Draft" || (s === "Returned" && inc.returnedTo === "reporter"))) add("submit");
  if (!canSee(inc, a) || s === "Draft") return can;
  add("comment");

  // Two-person rule: whoever investigated the case takes no part in approving its closure.
  const route = closureRoute(inc);
  const independent = !isInvestigator(inc, a);
  const closer = independent && holdsCloser(route.closer, inc, a);

  if (risk) {
    if (specialist && s === "Pending risk verification") add("verify", "returnToReporter", "notAccepted", "duplicate", "correctStream");
    if (owner && s === "Verified and assigned") add("acknowledge");
    if (s === "Closure requested") {
      if (route.headStep) {
        if (independent && isHeadOf(inc, a)) add("approve", "return");
      } else if (closer) add("close", "return");
    }
    if (s === "Head approved" && closer) add("close", "return");
    const report = inc.rca?.status ?? "Not sent";
    if (owner && ownerMayWork(inc) && (report === "Not sent" || report === "Sent back")) add("submitRca");
    if (closer && !ended && report === "Sent" && rcaRequired(inc)) add("reviewRca");
  } else {
    if (hse && (s === "Submitted" || s === "HSE triage")) add("correctStream");
    // Once an investigator is assigned, triage is done: later changes go through reassign and reclassify, with a reason.
    if (hse && (s === "Submitted" || (s === "HSE triage" && !inc.owner))) add("triage");
    if (owner && s === "HSE triage") add("acknowledge");
    if (s === "HSE review" && closer) add("close", "return");
    if ((hse || owner) && !inc.riskReview && s !== "Submitted") add("requestRiskReview");
    if (specialist && inc.riskReview?.status === "Requested") add("startRiskReview", "riskReviewNotRequired");
    if (specialist && inc.riskReview?.status === "In review") add("completeRiskReview", "riskReviewNotRequired");
  }

  const triaged = !!inc.owner && !ended && !isPending(inc) && s !== "Submitted";
  if (owner && ownerMayWork(inc)) add("saveInvestigation", "saveAction", "requestClosure");
  // The team that runs the stream manages the actions and the classification once the case is assigned.
  if (steward && triaged) add("saveAction", "reclassify");
  if ((steward || mayConfirmLevel3(a)) && triaged) add("setResponseLevel");
  // An action owner may update the status, progress note and evidence of their own action while the case is open…
  if (!ended && inc.actions.some((x) => x.owner === a.name)) add("saveAction");
  // …and may still finish a follow-up action after closure. The stream's team can check and close it.
  if (s === "Closed" && inc.actions.some((x) => (x.owner === a.name && !actionDone(x)) || (steward && x.status !== "Closed"))) add("saveAction");
  const approver = independent && (risk && route.headStep ? isHeadOf(inc, a) : holdsCloser(route.closer, inc, a));
  if (inc.actions.some((x) => x.critical && !actionDone(x) && !x.acceptance) && !ended && approver) add("acceptAction");
  if (steward && inc.owner && !ended && s !== "On hold") add("reassign");
  if ((steward || owner) && !ended && s !== "On hold" && s !== "Pending risk verification" && s !== "Submitted") add("hold");
  if ((steward || owner) && s === "On hold") add("resume");
  if (steward && ended) add("reopen");
  return can;
};

/** Who the case is waiting for, in plain words. */
export const waitingFor = (inc: IncidentEvent): string => {
  const owner = inc.owner ?? "the assigned owner";
  const route = closureRoute(inc);
  const closer = cap(closerLabel(route.closer, inc));
  const why = route.why ? ` ${route.why}` : "";
  switch (inc.status) {
    case "Draft": return "You: finish the report and submit it.";
    case "Pending risk verification": return "The Risk Specialist, to confirm it is a risk incident and assign an owner.";
    case "Verified and assigned": return `${owner}, to acknowledge the assignment.`;
    case "In progress":
      if (inc.rca?.status === "Sent" && rcaRequired(inc)) return `${closer}, to review the incident report and root cause. ${owner} can keep working on the actions meanwhile.`;
      return `${owner}, to investigate, record findings and actions, then request closure.`;
    case "Closure requested": return route.headStep ? `The Head of ${inc.dept}, to approve the closure or return it.` : `${closer}, to check the work and close the case or return it.${why}`;
    case "Head approved": return `${closer}, to verify and close the case.${why}`;
    case "Submitted": return "The HSE Coordinator, to triage the report and assign an investigator.";
    case "HSE triage": return inc.owner ? `${owner}, to acknowledge the assignment.` : "The HSE Coordinator, to assign an investigator.";
    case "Assigned and acknowledged":
    case "Investigation and actions": return `${owner}, to investigate, record corrective actions, then send it for HSE review.`;
    case "HSE review": return `${closer}, to verify the evidence and actions and close the case.${why}`;
    case "Returned": return inc.returnedTo === "reporter" ? `${inc.reporter}, to correct the report and send it again.` : `${owner}, to make the corrections and request closure again.`;
    case "Reopened": return `${owner}, to continue the work and request closure again.`;
    case "On hold": return "Nobody: the case is on hold until it is resumed.";
    case "Closed": {
      const open = followUpActions(inc);
      if (!open.length) return "Nobody: the case has ended.";
      return `Nobody for the case itself. ${open.length} follow-up ${open.length === 1 ? "action is" : "actions are"} still open with ${[...new Set(open.map((x) => x.owner))].join(", ")}.`;
    }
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
  const head = { role: "Department Head" as Role, dept: inc.dept, label: `the Head of ${inc.dept}` };
  const route = closureRoute(inc);
  const closer = route.closer === "Risk Specialist" ? specialist : route.closer === "HSE Coordinator" ? hse : route.closer === "Department Head" ? head : { role: "Risk Committee" as Role, dept: inc.dept, label: "the Risk Committee" };
  switch (inc.status) {
    case "Draft": return fromName(inc.reporter);
    case "Pending risk verification": return specialist;
    case "Head approved":
    case "HSE review": return closer;
    case "Closure requested": return route.headStep ? head : closer;
    case "Submitted": return hse;
    case "HSE triage": return inc.owner ? fromName(inc.owner) : hse;
    case "Returned": return fromName(inc.returnedTo === "reporter" ? inc.reporter : inc.owner);
    case "In progress": return inc.rca?.status === "Sent" && rcaRequired(inc) ? closer : fromName(inc.owner);
    case "Verified and assigned":
    case "Assigned and acknowledged":
    case "Investigation and actions":
    case "Reopened": return fromName(inc.owner);
    default: return null;
  }
};

/* ─────────────────────────── Notices (shown in the portal; nothing is emailed or sent to a phone) ─────────────────────────── */

const note = (at: string, event: string, to: string): NotificationRecord => ({ at, event, to, channels: ["Portal"], delivery: "Shown in the portal" });

/** The portal notices an event produces: who is told what. */
export const notificationsFor = (inc: IncidentEvent, type: CommandType, at: string): NotificationRecord[] => {
  const steward = responsibleTeam(inc.stream);
  const head = `Head of ${inc.dept}`;
  const owner = inc.owner ?? "Assigned owner";
  const urgent = inc.urgent || inc.priority === "Immediate";
  const route = closureRoute(inc);
  const closer = cap(closerLabel(route.closer, inc)).replace(/^The /, "");
  switch (type) {
    case "submit":
      return [
        note(at, "Report received", inc.reporter),
        note(at, `${urgent ? "Urgent: " : ""}${inc.stream === "Risk" ? "Risk concern submitted" : "HSE report submitted"}`, steward),
        ...(inc.stream === "Risk" ? [note(at, "For information: a report from your department", head)] : []),
      ];
    case "verify":
      return [note(at, "Risk incident verified and assigned to you", owner), note(at, "Risk incident verified and assigned", head), note(at, "Risk incident verified and assigned", `${inc.dept} Champion`)];
    case "triage":
    case "reassign":
      return [note(at, `${urgent ? "Urgent: " : ""}Case assigned to you`, owner), note(at, "Case assigned", inc.stream === "Risk" ? head : steward)];
    case "returnToReporter":
      return [note(at, "Your report was returned for clarification", inc.reporter)];
    case "notAccepted":
      return [note(at, inc.notAcceptedAs === "IT request" ? "Not accepted: this is an IT request. Please raise it with the IT service desk" : "Your report was not accepted as a risk incident", inc.reporter)];
    case "duplicate":
      return [note(at, "Your report was marked as a duplicate", inc.reporter)];
    case "correctStream":
      return [note(at, `Your report was moved to the ${streamLabel(inc.stream)} stream`, inc.reporter), note(at, "A report was moved to your stream", steward)];
    case "reclassify":
      return [note(at, "Severity or priority changed", owner)];
    case "setResponseLevel": {
      const lead = responseLead(inc);
      if (!lead) return [];
      return lead.confirmed ? [note(at, `Response level set to ${lead.label}: you lead the response`, lead.lead)] : [note(at, "Level 3 (crisis) proposed: please confirm", "Risk Specialist"), note(at, "Level 3 (crisis) proposed: please confirm", "Risk Committee")];
    }
    case "submitRca":
      return [note(at, rcaRequired(inc) ? "Incident report and root cause sent for your review" : "Incident report sent", closer)];
    case "reviewRca":
      return [note(at, inc.rca?.status === "Approved" ? "Incident report and root cause approved" : "Incident report sent back for corrections", owner)];
    case "requestClosure":
      return [note(at, "Closure requested", inc.stream === "Risk" && route.headStep ? head : closer)];
    case "approve":
      return [note(at, "Closure approved by the Department Head", closer), note(at, "Closure approved by the Department Head", owner)];
    case "return":
      return [note(at, "Case returned for corrections", owner)];
    case "close":
      return [note(at, "Case closed", inc.reporter), note(at, "Case closed", owner), ...[...new Set(followUpActions(inc).map((x) => x.owner))].filter((o) => o !== owner).map((o) => note(at, "Case closed: your follow-up action stays open", o))];
    case "reopen":
      return [note(at, `${urgent ? "Urgent: " : ""}Case reopened`, owner), note(at, "Case reopened", inc.reporter)];
    case "requestRiskReview":
      return [note(at, "Risk review requested for an HSE event", "Risk Specialist")];
    case "completeRiskReview":
    case "riskReviewNotRequired":
      return [note(at, "Linked risk review finished", "HSE Coordinator")];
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
  /** The rules an administrator can change. Only the working days allowed for the incident report are used here. */
  settings?: Pick<GrcSettings, "rcaBusinessDays">;
}

const addHours = (iso: string, h: number) => {
  const d = new Date(`${iso}:00Z`);
  d.setUTCHours(d.getUTCHours() + h);
  return d.toISOString().slice(0, 16);
};
/** Hours an owner has to acknowledge an assignment, by priority. The deadline is shown on the case; nobody is reminded automatically. */
export const ACK_HOURS: Record<ResponsePriority, number> = { Immediate: 1, High: 4, Normal: 24, Low: 48 };

const fail = (error: string): Result => ({ ok: false, error });

type Change = { field: string; before: string; after: string };
const diff = (field: string, before: string, after: string): Change[] => (before === after ? [] : [{ field, before: before || "—", after: after || "—" }]);
const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const clip = (t: string) => (t.length > 160 ? `${t.slice(0, 157)}…` : t);

/** What the people who manage the case decide about an action… */
const STRUCTURAL = [
  { key: "type", field: "Type" }, { key: "title", field: "Action" }, { key: "details", field: "Details" },
  { key: "owner", field: "Owner" }, { key: "due", field: "Due date" }, { key: "critical", field: "Critical" },
] as const;
/** …and what the person doing it reports. */
const PROGRESS = [
  { key: "status", field: "Status" }, { key: "progress", field: "Progress" }, { key: "note", field: "Progress note" },
  { key: "blocker", field: "Blocked by" }, { key: "evidence", field: "Evidence" },
] as const;
type ActionKey = (typeof STRUCTURAL)[number]["key"] | (typeof PROGRESS)[number]["key"];
/** A change to one of these on an existing action needs a reason. */
const NEEDS_REASON: ActionKey[] = ["critical", "type", "due"];
const showValue = (x: Partial<IncidentAction>, key: ActionKey): string => {
  const v = x[key];
  if (key === "critical") return v ? "Yes" : "No";
  if (key === "progress") return `${v ?? 0}%`;
  return String(v ?? "").trim() || "—";
};
/** Only the fields a person can set through the form: an acceptance or a verification can never be written this way. */
const actionInput = (x: IncidentAction) => {
  const done = x.status === "Completed with evidence" || x.status === "Closed";
  return {
    type: x.type, title: (x.title ?? "").trim(), details: (x.details ?? "").trim(), owner: (x.owner ?? "").trim(), due: x.due ?? "", critical: !!x.critical,
    status: x.status, progress: done ? 100 : Math.max(0, Math.min(100, Math.round(Number(x.progress) || 0))),
    note: (x.note ?? "").trim(), blocker: (x.blocker ?? "").trim(), evidence: (x.evidence ?? "").trim(),
  };
};

const levelStep = (inc: IncidentEvent, level: ResponseLevel, reason: string, a: Actor, now: string): { ok: true; record: ResponseLevelRecord; changes: Change[] } | { ok: false; error: string } => {
  const why = reason.trim();
  if (level >= 2 && !why) return { ok: false, error: `Say why Level ${level} is needed.` };
  const record: ResponseLevelRecord = { level, reason: why, by: a.name, at: now, ...(level === 3 && !mayConfirmLevel3(a) ? { awaitingConfirmation: true } : {}) };
  return { ok: true, record, changes: diff("Response level", levelText(inc.responseLevel), levelText(record)) };
};

/** Apply one decision to a case. Refuses anything the person may not do, or that lacks a required reason. */
export const apply = (inc: IncidentEvent, cmd: Command, a: Actor, ctx: ApplyContext): Result => {
  if ((cmd.type === "approve" || cmd.type === "close" || cmd.type === "acceptAction" || cmd.type === "reviewRca") && canSee(inc, a) && isInvestigator(inc, a)) {
    const what = cmd.type === "acceptAction" ? "accept closing it with an action still open" : cmd.type === "reviewRca" ? "approve your own root cause" : "approve its closure";
    return fail(`You investigated this case, so you cannot ${what}. ${cap(closerLabel(closureRoute(inc).closer, inc))} decides instead.`);
  }
  if (!allowed(inc, a).has(cmd.type)) return fail("You cannot do this on the case as it stands.");
  const { now } = ctx;
  const settings = ctx.settings ?? DEFAULT_SETTINGS;
  const entry = (action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry => {
    const e: HistoryEntry = { at: now, by: a.name, role: a.title, action, ...extra };
    if (!e.reason) delete e.reason;
    if (!e.changes?.length) delete e.changes;
    return e;
  };
  const reasonOf = (r: string) => r.trim();
  const team = responsibleTeam(inc.stream);
  let next: IncidentEvent = inc;
  let log: HistoryEntry;
  const extra: NotificationRecord[] = [];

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
      const outcome = cmd.outcomeType ?? inc.risk.outcomeType;
      if (!outcome || outcome === "Unsure") return fail("Confirm the type of outcome before routing: operational loss, rapidly recovered loss, potential loss, near miss or issue.");
      if (!cmd.riskId && !inc.risk.proposedRisk.trim()) return fail("Confirm the linked risk, or keep the proposed new risk.");
      const level = levelStep(inc, cmd.responseLevel ?? 1, cmd.levelReason ?? "", a, now);
      if (!level.ok) return fail(level.error);
      const proposed = inc.risk.proposedRisk.trim();
      next = {
        ...inc, status: "Verified and assigned", owner: cmd.owner, severity: cmd.severity, priority: cmd.priority,
        ackDue: addHours(now, ACK_HOURS[cmd.priority]), acknowledgedAt: undefined, responseLevel: level.record,
        rcaDue: reportDue(inc, settings.rcaBusinessDays) ?? addBusinessDays(now, settings.rcaBusinessDays),
        // A proposal that is replaced by an existing risk is dropped; one that is kept is drafted in the register by the hand-off.
        risk: { ...inc.risk, category: cmd.category, riskId: cmd.riskId, outcomeType: outcome, proposedRisk: cmd.riskId ? "" : inc.risk.proposedRisk },
      };
      log = entry("Verified as a risk incident and assigned", {
        before: inc.status, after: `Assigned to ${cmd.owner}`, reason: [reasonOf(cmd.note), level.record.level > 1 ? `${levelText(level.record)}: ${level.record.reason}` : ""].filter(Boolean).join(" · "),
        changes: [
          ...diff("Severity", inc.severity, cmd.severity), ...diff("Response priority", inc.priority, cmd.priority), ...diff("Outcome type", inc.risk.outcomeType, outcome),
          ...diff("Risk category", inc.risk.category, cmd.category), ...level.changes,
          ...(cmd.riskId ? diff("Linked risk", inc.risk.riskId ?? (proposed ? `New risk proposed: ${clip(proposed)}` : ""), cmd.riskId) : []),
        ],
      });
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
      // Restricted details and restricted files keep their restriction: it does not depend on the stream.
      next = { ...inc, stream, status, owner: null, ackDue: undefined, acknowledgedAt: undefined, responseLevel: undefined, rcaDue: undefined };
      log = entry(`Stream corrected to ${streamLabel(stream)} (same reference)`, { before: streamLabel(inc.stream), after: streamLabel(stream), reason: reasonOf(cmd.reason) });
      break;
    }
    case "triage": {
      if (!cmd.owner.trim()) return fail("Choose the investigator.");
      const level = levelStep(inc, cmd.responseLevel ?? 1, cmd.levelReason ?? "", a, now);
      if (!level.ok) return fail(level.error);
      const eventType = cmd.eventType ?? inc.hse.eventType;
      next = {
        ...inc, status: "HSE triage", owner: cmd.owner, severity: cmd.severity, priority: cmd.priority,
        ackDue: addHours(now, ACK_HOURS[cmd.priority]), acknowledgedAt: undefined, responseLevel: level.record,
        hse: { ...inc.hse, eventType },
      };
      log = entry("Triaged and assigned", {
        before: inc.status, after: `Assigned to ${cmd.owner}`, reason: level.record.level > 1 ? `${levelText(level.record)}: ${level.record.reason}` : "",
        changes: [...diff("Severity", inc.severity, cmd.severity), ...diff("Response priority", inc.priority, cmd.priority), ...diff("Event type", inc.hse.eventType, eventType), ...level.changes],
      });
      if (level.record.awaitingConfirmation) extra.push(note(now, "Level 3 (crisis) proposed: please confirm", "Risk Specialist"), note(now, "Level 3 (crisis) proposed: please confirm", "Risk Committee"));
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
      next = withInvestigator({ ...inc, status, acknowledgedAt: now }, a);
      log = entry("Assignment acknowledged", { before: inc.status, after: status, changes: inc.ackDue ? [{ field: "Acknowledgement", before: `Due by ${inc.ackDue.replace("T", " ")}`, after: now <= inc.ackDue ? "In time" : "Late" }] : [] });
      break;
    }
    case "reclassify": {
      if (!reasonOf(cmd.reason)) return fail("Give the reason for changing the severity, the priority or the outcome type.");
      const outcome = inc.stream === "Risk" ? (cmd.outcomeType ?? inc.risk.outcomeType) : inc.risk.outcomeType;
      if (inc.stream === "Risk" && outcome === "Unsure") return fail("Choose a confirmed type of outcome.");
      const changes = [...diff("Severity", inc.severity, cmd.severity), ...diff("Response priority", inc.priority, cmd.priority), ...diff("Outcome type", inc.risk.outcomeType, outcome)];
      if (!changes.length) return fail("Nothing was changed.");
      const ackDue = !inc.acknowledgedAt && cmd.priority !== inc.priority ? addHours(now, ACK_HOURS[cmd.priority]) : inc.ackDue;
      next = { ...inc, severity: cmd.severity, priority: cmd.priority, ackDue, risk: { ...inc.risk, outcomeType: outcome } };
      log = entry(`${list(changes.map((c, i) => (i ? c.field.toLowerCase() : c.field)))} changed`, {
        ...(changes.length === 1 ? { before: changes[0].before, after: changes[0].after } : {}), reason: reasonOf(cmd.reason),
        changes: [...changes, ...diff("Acknowledge by", (inc.ackDue ?? "").replace("T", " "), (ackDue ?? "").replace("T", " "))],
      });
      break;
    }
    case "setResponseLevel": {
      const cur = inc.responseLevel;
      const confirming = !!cur?.awaitingConfirmation && cmd.level === 3 && mayConfirmLevel3(a);
      if (cur && cur.level === cmd.level && !confirming) return fail(cur.awaitingConfirmation ? "Level 3 is already proposed. It is waiting for the Risk Specialist or the Risk Committee to confirm it." : "The case is already at this level.");
      if (cur && !reasonOf(cmd.reason)) return fail("Give the reason for changing the response level.");
      const level = levelStep(inc, cmd.level, cmd.reason, a, now);
      if (!level.ok) return fail(level.error);
      next = { ...inc, responseLevel: level.record };
      const leadBefore = responseLead(inc)?.lead ?? "";
      const leadAfter = responseLead(next)?.lead ?? "";
      log = entry(confirming ? "Response Level 3 (crisis) confirmed" : level.record.awaitingConfirmation ? "Response Level 3 (crisis) proposed: waiting to be confirmed" : `Response level set to Level ${cmd.level}`, {
        before: levelText(cur), after: levelText(level.record), reason: level.record.reason, changes: [...level.changes, ...diff("Led by", leadBefore, leadAfter)],
      });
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
      const was = inc.investigation;
      const now_ = cmd.investigation;
      const text = (k: "findings" | "controlFindings" | "rootCause" | "lessons" | "riskReviewOutcome", v: Investigation) => (v[k] ?? "").trim();
      const changes = [
        ...diff(inc.stream === "Risk" ? "Findings on the consequence" : "Findings", clip(text("findings", was)), clip(text("findings", now_))),
        ...diff("Findings on the controls", clip(text("controlFindings", was)), clip(text("controlFindings", now_))),
        ...diff("Root cause", clip(text("rootCause", was)), clip(text("rootCause", now_))),
        ...diff("Lessons learned", clip(text("lessons", was)), clip(text("lessons", now_))),
        ...diff("Outcome of the risk review", clip(text("riskReviewOutcome", was)), clip(text("riskReviewOutcome", now_))),
      ];
      // A report that was already sent or approved covers the old wording: it has to be sent again.
      const sent = inc.rca?.status === "Sent" || inc.rca?.status === "Approved";
      const reset = sent && (text("rootCause", was) !== text("rootCause", now_) || text("findings", was) !== text("findings", now_));
      next = withInvestigator({ ...inc, investigation: { ...now_, by: a.name, at: now }, ...(reset ? { rca: { ...inc.rca!, status: "Not sent" as const, decidedBy: undefined, decidedAt: undefined, reason: undefined } } : {}) }, a);
      if (inc.status === "Assigned and acknowledged") next.status = "Investigation and actions";
      log = entry("Investigation findings saved", { changes: [...changes, ...(reset ? diff("Incident report", inc.rca!.status, "Not sent: the findings or the root cause changed, so it must be sent again") : [])] });
      break;
    }
    case "saveAction": {
      const steward = isSteward(inc, a);
      const ended = isEnded(inc);
      // The people who manage the case: its investigator while they may work on it, and the team that runs the stream.
      const manager = !ended && ((isOwner(inc, a) && ownerMayWork(inc)) || steward);
      const x = actionInput(cmd.action);
      const before = cmd.action.ref ? inc.actions.find((y) => y.ref === cmd.action.ref) : undefined;
      if (cmd.action.ref && !before) return fail("That action is not on this case.");
      if (!before && !manager) return fail(ended ? "The case is closed, so a new action cannot be added. Reopen the case first." : `Only the investigator or the ${team} can add an action.`);
      if (before && !manager && before.owner !== a.name && !(steward && ended)) return fail("You can only update an action that is assigned to you.");
      const changed = (keys: readonly { key: ActionKey; field: string }[]) =>
        before ? keys.filter((f) => showValue(before, f.key) !== showValue(x, f.key)).map((f) => ({ key: f.key, field: f.field, before: showValue(before, f.key), after: showValue(x, f.key) })) : [];
      const structural = changed(STRUCTURAL);
      const progress = changed(PROGRESS);
      if (before && !structural.length && !progress.length) return fail("Nothing was changed on this action.");
      if (structural.length && !manager) {
        const names = list(structural.map((c) => (c.key === "critical" ? "critical flag" : c.field.toLowerCase())));
        return fail(ended
          ? `The case is closed, so only the status, progress note and evidence of a follow-up action can be updated. Reopen the case to change the ${names}.`
          : `Only the investigator or the ${team} can change the ${names} of an action. You can update the status, progress note and evidence of your own action.`);
      }
      if (ended && before && actionDone(before) && !steward) return fail("This action is already complete.");
      if (!x.title) return fail("Give the action a title.");
      if (!x.owner) return fail("Every action needs an owner.");
      if (!x.due) return fail("Every action needs a due date.");
      const reason = reasonOf(cmd.reason ?? "");
      const guarded = structural.filter((c) => NEEDS_REASON.includes(c.key));
      if (guarded.length && !reason) return fail(`Give a reason for changing the ${list(guarded.map((c) => (c.key === "critical" ? "critical flag" : c.field.toLowerCase())))} of ${before!.ref}.`);
      if (actionDone(x) && !x.evidence) return fail("Describe the completion evidence before marking the action done.");
      const closing = x.status === "Closed" && before?.status !== "Closed";
      if (closing && !steward) return fail(`Only the ${team} can close an action, after checking the evidence. Mark it “Completed with evidence” instead.`);
      if (closing && x.owner === a.name) return fail("An action is not closed by its own owner. Leave it as “Completed with evidence”.");
      if (before?.status === "Closed" && x.status !== "Closed" && !steward) return fail(`This action was checked and closed. Only the ${team} can open it again.`);
      const ref = before ? before.ref : `${inc.ref}-A${inc.actions.length + 1}`;
      const saved: IncidentAction = { ref, ...x };
      if (before?.acceptance) saved.acceptance = before.acceptance;
      if (x.status === "Closed") saved.verified = closing ? { by: a.name, at: now } : before?.verified;
      next = { ...inc, actions: before ? inc.actions.map((y) => (y.ref === ref ? saved : y)) : [...inc.actions, saved] };
      if (!ended && isOwner(inc, a)) next = withInvestigator(next, a);
      if (inc.status === "Assigned and acknowledged") next.status = "Investigation and actions";
      const moved = !!before && (before.status !== x.status || before.progress !== x.progress);
      log = before
        ? entry(ended ? `Follow-up action ${ref} updated after closure` : closing ? `Action ${ref} checked and closed` : `Action ${ref} updated`, {
            ...(moved ? { before: `${before.status} · ${before.progress}%`, after: `${x.status} · ${x.progress}%` } : {}), reason,
            changes: [...structural, ...progress].map(({ field, before: b, after: c }) => ({ field, before: clip(b), after: clip(c) })),
          })
        : entry(`Action ${ref} added`, { after: `${x.type}: ${x.title}`, changes: [{ field: "Owner", before: "—", after: x.owner }, { field: "Due date", before: "—", after: x.due }, ...(x.critical ? [{ field: "Critical", before: "—", after: "Yes" }] : [])] });
      if (ended && before && !actionDone(before) && actionDone(x)) extra.push(note(now, `Follow-up action ${ref} completed with evidence`, team));
      break;
    }
    case "acceptAction": {
      if (!reasonOf(cmd.reason)) return fail("A reason is required to accept closing with a critical action still open.");
      if (!inc.actions.some((x) => x.ref === cmd.ref)) return fail("That action is not on this case.");
      next = { ...inc, actions: inc.actions.map((x) => (x.ref === cmd.ref ? { ...x, acceptance: { by: a.name, at: now, reason: reasonOf(cmd.reason) } } : x)) };
      log = entry(`Accepted open critical action ${cmd.ref}`, { reason: reasonOf(cmd.reason) });
      break;
    }
    case "submitRca": {
      const need = rcaRequired(inc);
      if (!inc.investigation.findings.trim()) return fail("Record the findings before sending the incident report.");
      if (need && !inc.investigation.rootCause.trim()) return fail("Record the root cause before sending the report: a root-cause analysis is required for this case.");
      const first = !inc.rca?.sentAt;
      const due = inc.rcaDue ?? reportDue(inc, settings.rcaBusinessDays);
      next = withInvestigator({ ...inc, rca: { status: "Sent", sentBy: inc.rca?.sentBy ?? a.name, sentAt: inc.rca?.sentAt ?? now } }, a);
      log = entry(need ? "Incident report and root cause sent for review" : "Incident report sent", {
        before: inc.rca?.status ?? "Not sent", after: "Sent",
        changes: first && due ? [{ field: "Report due", before: due, after: now.slice(0, 10) > due ? `Sent late, on ${now.slice(0, 10)}` : `Sent in time, on ${now.slice(0, 10)}` }] : [],
      });
      break;
    }
    case "reviewRca": {
      if (!cmd.approve && !reasonOf(cmd.reason)) return fail("Say what needs to be corrected in the report or the root cause.");
      const status = cmd.approve ? "Approved" : "Sent back";
      next = { ...inc, rca: { ...inc.rca!, status, decidedBy: a.name, decidedAt: now, reason: cmd.approve ? undefined : reasonOf(cmd.reason) } };
      log = entry(cmd.approve ? "Incident report and root cause approved" : "Incident report sent back for corrections", { before: "Sent", after: status, reason: reasonOf(cmd.reason) });
      break;
    }
    case "requestClosure": {
      const gaps = closureGaps(inc);
      if (gaps.length) return fail(`${gaps[0]}.`);
      const status: IncidentStatus = inc.stream === "Risk" ? "Closure requested" : "HSE review";
      // Where no root-cause review is required, asking for closure is what hands the incident report in.
      const handIn = inc.stream === "Risk" && (inc.rca?.status ?? "Not sent") === "Not sent";
      next = withInvestigator({ ...inc, status, returnedTo: undefined, ...(handIn ? { rca: { status: "Sent" as const, sentBy: inc.rca?.sentBy ?? a.name, sentAt: inc.rca?.sentAt ?? now } } : {}) }, a);
      log = entry(inc.stream === "Risk" ? "Closure requested" : "Sent for HSE review", { before: inc.status, after: status, reason: closureRoute(next).why });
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
      const open = followUpActions(next);
      const base = inc.stream === "Risk" ? "Verified and closed" : "Evidence verified and case closed";
      log = entry(open.length ? `${base} with ${open.length} follow-up ${open.length === 1 ? "action" : "actions"} open` : base, {
        before: inc.status, after: "Closed", reason: closureRoute(inc).why,
        changes: open.map((x) => ({ field: `Follow-up ${x.ref}`, before: x.status, after: `Stays open with ${x.owner}, due ${x.due}` })),
      });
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

  return { ok: true, inc: { ...next, history: [...next.history, log], notifications: [...next.notifications, ...notificationsFor(next, cmd.type, now), ...extra] } };
};

/* ─────────────────────────── Hand-off to enterprise risk ─────────────────────────── */

export interface RiskHandOff {
  /** A registered risk linked to the case should be reviewed now. Only the reference travels with it. */
  review?: { riskId: string; trigger: string; ref: string };
  /** A new risk proposed by the case, to be drafted in the register so it enters the normal approval chain. */
  raise?: RaiseInput;
}

const tidy = (t: string) => t.trim().replace(/[.\s]+$/, "");

/**
 * What a step on a case asks of the risk register. A closed case calls for a review of its
 * linked risk; a verified Risk-stream case that keeps a proposed new risk has it drafted.
 * An HSE case stays in the HSE stream: its risk is the one the Risk Specialist linked in the
 * risk review, and nothing but the reference is passed on.
 */
export const riskHandOff = (before: IncidentEvent, after: IncidentEvent): RiskHandOff => {
  const out: RiskHandOff = {};
  const ref = after.ref;
  if (!ref) return out;
  const linked = after.stream === "Risk" ? after.risk.riskId : (after.riskReview?.riskId ?? null);
  const closedNow = after.status === "Closed" && before.status !== "Closed";
  const linkedAfterClosure = after.status === "Closed" && before.status === "Closed" && after.stream === "HSE" && before.riskReview?.riskId !== linked;
  if (linked && (closedNow || linkedAfterClosure)) out.review = { riskId: linked, trigger: `Incident ${ref} closed: check the assessment and controls`, ref };
  const proposed = after.risk.proposedRisk.trim();
  if (after.stream === "Risk" && before.status === "Pending risk verification" && after.status === "Verified and assigned" && !after.risk.riskId && proposed) {
    out.raise = {
      title: tidy(proposed).slice(0, 120), cause: after.risk.relevance.trim().toLowerCase() === "unsure" ? "" : tidy(after.risk.relevance), event: tidy(proposed), impact: tidy(after.risk.impact),
      dept: after.dept, section: after.section, category: after.risk.category, owner: `Head of ${after.dept}`, tier: 2, source: `Incident ${ref}`,
    };
  }
  return out;
};

/** Record on the case the id of the risk that was drafted from its proposal. */
export const withRaisedRisk = (inc: IncidentEvent, riskId: string, a: Actor, now: string): IncidentEvent => ({
  ...inc,
  risk: { ...inc.risk, riskId },
  history: [...inc.history, {
    at: now, by: a.name, role: a.title, action: `New risk ${riskId} drafted in the risk register from this case`,
    changes: [{ field: "Linked risk", before: `New risk proposed: ${clip(inc.risk.proposedRisk.trim())}`, after: `${riskId} (draft: it goes through the normal approval before it joins the register)` }],
  }],
});

/* ─────────────────────────── A report that is still being written ─────────────────────────── */

/**
 * What may be saved outside the workflow: only the reporter's own draft, or their own report
 * that was returned to them, and only the answers on the report form. Everything the workflow
 * owns (status, reference, owner, actions, findings, history) is kept as it is. Null when refused.
 */
export const reporterSave = (current: IncidentEvent | undefined, edited: IncidentEvent, a: Actor): IncidentEvent | null => {
  if (!current) {
    if (edited.status !== "Draft" || edited.ref !== null || edited.reporter !== a.name) return null;
    const blank = blankIncident(edited.stream, a, edited.id, { email: edited.reporterEmail, mobile: edited.reporterMobile });
    return { ...blank, ...reportAnswers(edited), evidence: edited.evidence.filter((e) => e.by === a.name) };
  }
  if (!isReporter(current, a)) return null;
  const draft = current.status === "Draft";
  if (!draft && !(current.status === "Returned" && current.returnedTo === "reporter")) return null;
  return {
    ...current, ...reportAnswers(edited), stream: draft ? edited.stream : current.stream,
    evidence: [...current.evidence.filter((e) => e.by !== a.name), ...edited.evidence.filter((e) => e.by === a.name)],
  };
};
const reportAnswers = (e: IncidentEvent) => ({
  stream: e.stream, dept: e.dept, section: e.section, location: e.location, title: e.title, narrative: e.narrative, occurred: e.occurred, discovered: e.discovered,
  immediateAction: e.immediateAction, urgent: e.urgent, severity: e.severity, priority: e.priority, priorityOverride: e.priorityOverride, reporterMobile: e.reporterMobile,
  risk: e.risk, hse: e.hse,
});

/* ─────────────────────────── Progress and history for the case screen ─────────────────────────── */

export interface CaseStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  /** Who acts at this step. */
  who: string;
  note?: string;
}

/**
 * The path of a case, step by step, with who acts at each step. The steps come from the
 * statuses of the stream; the closing steps follow the two-person rule (see closureRoute).
 * Pass the current date (or date and time) to have the acknowledgement and incident-report deadlines noted.
 */
export const caseProgress = (inc: IncidentEvent, now?: string): CaseStep[] => {
  const today = now?.slice(0, 10);
  const risk = inc.stream === "Risk";
  const route = closureRoute(inc);
  const owner = inc.owner ?? (risk ? "Investigation owner" : "Investigator");
  const closer = cap(closerLabel(route.closer, inc)).replace(/^The /, "");
  const ack = ackState(inc, now ?? "");
  const report = today ? reportState(inc, today) : null;
  const reportNote = !report || !report.due ? undefined
    : report.status === "Approved" ? "Root cause approved"
    : report.status === "Sent back" ? "Report sent back"
    : report.status === "Sent" ? (report.rcaRequired ? `Report with ${closerLabel(route.closer, inc)}` : report.late ? "Report sent late" : "Report sent")
    : inc.status === "Closed" ? undefined
    : report.late ? `Report was due ${report.due}` : `Report due ${report.due}`;
  const ackNote = !ack ? undefined : ack.state === "met" ? "Acknowledged in time" : ack.state === "missed" ? "Acknowledged late" : ack.state === "overdue" ? "Acknowledgement overdue" : `Due by ${ack.due.replace("T", " ")}`;
  const followUps = followUpActions(inc).length;

  const path: { at: IncidentStatus[]; label: string; who: string; note?: string }[] = risk
    ? [
        { at: ["Pending risk verification"], label: "Verify the report", who: "Risk Specialist" },
        { at: ["Verified and assigned"], label: "Acknowledge the assignment", who: owner, note: ackNote },
        { at: ["In progress"], label: "Investigate and act", who: owner, note: reportNote },
        ...(route.headStep
          ? [{ at: ["Closure requested"] as IncidentStatus[], label: "Approve the closure", who: `Head of ${inc.dept}` }, { at: ["Head approved"] as IncidentStatus[], label: "Verify and close", who: closer }]
          : [{ at: ["Closure requested", "Head approved"] as IncidentStatus[], label: "Check and close", who: closer }]),
        { at: ["Closed"], label: "Closed", who: "", note: followUps ? `${followUps} follow-up ${followUps === 1 ? "action" : "actions"} open` : undefined },
      ]
    : [
        { at: ["Submitted"], label: "Triage the report", who: "HSE Coordinator" },
        { at: ["HSE triage"], label: "Acknowledge the assignment", who: owner, note: ackNote },
        { at: ["Assigned and acknowledged", "Investigation and actions"], label: "Investigate and act", who: owner },
        { at: ["HSE review"], label: "Review and close", who: closer },
        { at: ["Closed"], label: "Closed", who: "", note: followUps ? `${followUps} follow-up ${followUps === 1 ? "action" : "actions"} open` : undefined },
      ];

  const index = (s: IncidentStatus | undefined) => path.findIndex((p) => !!s && p.at.includes(s));
  const working = 2;
  const s = inc.status;
  if (s === "Not accepted" || s === "Duplicate") {
    return path.map((p, i) => (i === 0 ? { label: p.label, who: p.who, state: "done", note: s === "Duplicate" ? "Marked as a duplicate" : `Not accepted${inc.notAcceptedAs ? ` (${inc.notAcceptedAs})` : ""}` } : { label: p.label, who: p.who, state: "skipped" }));
  }
  if (s === "Draft") return path.map((p) => ({ label: p.label, who: p.who, state: "todo" }));
  let pos = index(s);
  let who: string | undefined;
  let extra: string | undefined;
  if (s === "On hold") { pos = Math.max(index(inc.heldFrom), 0); extra = "On hold"; }
  else if (s === "Reopened") { pos = working; extra = "Reopened"; }
  else if (s === "Returned" && inc.returnedTo === "reporter") { pos = 0; who = inc.reporter; extra = "Sent back to the reporter"; }
  else if (s === "Returned") { pos = working; extra = "Sent back for corrections"; }
  if (pos < 0) pos = 0;
  return path.map((p, i) => {
    const state: CaseStep["state"] = s === "Closed" || i < pos ? "done" : i === pos ? "current" : "todo";
    const step: CaseStep = { label: p.label, who: i === pos && who ? who : p.who, state };
    const noteText = i === pos && extra ? [extra, p.note].filter(Boolean).join(" · ") : p.note;
    if (noteText) step.note = noteText;
    return step;
  });
};

/** History lines about the investigation and the actions are for the case team: the reporter and outsiders do not see them. */
export const isTeamOnlyEntry = (h: Pick<HistoryEntry, "action">) => /^(Action |Follow-up action |Investigation |Incident report )/.test(h.action);

/** The case history in the shape the shared change-history list shows: reasons, and values before and after. */
export const toChangeEntries = (history: HistoryEntry[]): ChangeEntry[] =>
  history.map((h) => {
    const e: ChangeEntry = { at: h.at, by: h.by, role: h.role, action: h.action };
    if (h.before && h.after) { e.from = h.before; e.to = h.after; }
    else if (h.after) { e.from = "—"; e.to = h.after; }
    if (h.reason) e.reason = h.reason;
    if (h.changes?.length) e.changes = h.changes;
    return e;
  });

/* ─────────────────────────── Counting and reporting ─────────────────────────── */

/** A submitted report that has not been accepted into its stream yet. */
export const isPending = (inc: IncidentEvent) => inc.stream === "Risk" && (inc.status === "Pending risk verification" || (inc.status === "Returned" && inc.returnedTo === "reporter"));

/** Nothing was lost and nobody was hurt: a Risk-stream "Near Miss" outcome or an HSE "Near miss" event. Counted apart from incidents. */
export const isNearMiss = (inc: IncidentEvent) => (inc.stream === "Risk" ? inc.risk.outcomeType === "Near Miss" : inc.hse.eventType === "Near miss");

/** An accepted event: counted once in totals. Drafts, pending reports, duplicates and reports not accepted are left out. */
export const isCounted = (inc: IncidentEvent) => !!inc.ref && inc.status !== "Draft" && inc.status !== "Duplicate" && inc.status !== "Not accepted" && !isPending(inc);

export interface IncidentStats {
  /** Unique accepted events: incidents and near misses together. */
  events: number;
  /** Accepted events where something happened or was found. Near misses are not included. */
  incidents: number;
  /** Accepted near misses, counted apart from incidents. */
  nearMisses: number;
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
  /** Incidents by type. Near misses are left out: see `nearMissByStream`. */
  byType: Record<string, number>;
  nearMissByStream: Record<IncidentStream, number>;
  /** Closed cases that still have follow-up actions open. */
  closedWithFollowUps: number;
  /** Accepted Risk-stream cases whose incident report is late: not sent by the due date, or sent after it. */
  lateReports: number;
  /** Sum of known and estimated losses. Unknown amounts are not treated as zero. */
  knownLoss: number;
  unknownLoss: number;
}

export const incidentStats = (rows: IncidentEvent[], today: string, settings: Pick<GrcSettings, "rcaBusinessDays"> = DEFAULT_SETTINGS): IncidentStats => {
  const submitted = rows.filter((r) => r.status !== "Draft" && r.ref);
  const counted = submitted.filter(isCounted);
  const tallyOf = (list: IncidentEvent[], key: (r: IncidentEvent) => string) => list.reduce<Record<string, number>>((m, r) => ({ ...m, [key(r)]: (m[key(r)] ?? 0) + 1 }), {});
  const tally = (key: (r: IncidentEvent) => string) => tallyOf(counted, key);
  const nearMisses = counted.filter(isNearMiss);
  const incidents = counted.filter((r) => !isNearMiss(r));
  const actions = counted.flatMap((r) => r.actions);
  const riskRows = counted.filter((r) => r.stream === "Risk");
  return {
    events: counted.length,
    incidents: incidents.length,
    nearMisses: nearMisses.length,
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
    byType: tallyOf(incidents, (r) => (r.stream === "Risk" ? r.risk.outcomeType || "Unsure" : r.hse.eventType || "Not classified")),
    nearMissByStream: { Risk: nearMisses.filter((r) => r.stream === "Risk").length, HSE: nearMisses.filter((r) => r.stream === "HSE").length },
    closedWithFollowUps: counted.filter((r) => followUpActions(r).length > 0).length,
    lateReports: counted.filter((r) => reportState(r, today, settings)?.late).length,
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

/**
 * True when the case is waiting for this person to take a decision or the next step.
 * Open actions a person owns are not counted here: see `myOpenActions`.
 */
export const needsMe = (inc: IncidentEvent, a: Actor): boolean => {
  const can = allowed(inc, a);
  const decisive: CommandType[] = ["submit", "verify", "triage", "acknowledge", "approve", "close", "requestClosure", "reviewRca", "startRiskReview", "completeRiskReview", "resume"];
  // Once an investigator is assigned, triage is done: the case waits for the acknowledgement.
  if (decisive.some((c) => can.has(c) && !(c === "triage" && inc.owner))) return true;
  // A proposed Level 3 (crisis) waits for the Risk Specialist or the Risk Committee to confirm it.
  return !!inc.responseLevel?.awaitingConfirmation && mayConfirmLevel3(a) && can.has("setResponseLevel");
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
  const head = ["Reference", "Stream", "Title", "Type", "Department", "Location", "Occurred", "Severity", "Priority", "Status", "Owner", "Reporter", "Linked risk", "Open actions", "Submitted", "Response level", "Incident report due"];
  const lines = rows.map((r) =>
    [
      r.ref, streamLabel(r.stream), r.title, r.stream === "Risk" ? r.risk.outcomeType : r.hse.eventType, r.dept, r.location,
      r.occurred.unknown ? "Not known" : r.occurred.at.replace("T", " "), r.severity, r.priority, r.status === "Closed" ? closedLabel(r) : r.status, r.owner ?? "", r.reporter,
      r.risk.riskId ?? r.riskReview?.riskId ?? "", r.actions.filter((x) => !actionDone(x)).length, (r.submittedAt ?? "").replace("T", " "),
      levelText(r.responseLevel), r.stream === "Risk" ? (r.rcaDue ?? "") : "",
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
