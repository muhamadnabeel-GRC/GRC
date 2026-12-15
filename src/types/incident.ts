/**
 * Incident portal records. One event has one reference for its whole life,
 * whichever stream it sits in, and is counted once.
 */

import type { Role } from "@/types/domain";

/** The first classification. It decides the form, the team, the workflow and the reports. */
export type IncidentStream = "Risk" | "HSE";

export type IncidentSeverity = "Low" | "Medium" | "High" | "Critical";
export type ResponsePriority = "Low" | "Normal" | "High" | "Immediate";

export type RiskOutcomeType = "Operational Loss" | "Rapidly Recovered Loss" | "Potential Loss" | "Near Miss" | "Issue" | "Unsure";
export type HseEventType = "Incident or accident" | "Near miss" | "Unsafe condition or act" | "Hazard observation" | "Environmental event";

export type RiskIncidentStatus =
  | "Draft"
  | "Pending risk verification"
  | "Verified and assigned"
  | "In progress"
  | "On hold"
  | "Closure requested"
  | "Returned"
  | "Head approved"
  | "Closed"
  | "Reopened"
  | "Duplicate"
  | "Not accepted";

export type HseIncidentStatus =
  | "Draft"
  | "Submitted"
  | "HSE triage"
  | "Assigned and acknowledged"
  | "Investigation and actions"
  | "HSE review"
  | "Returned"
  | "On hold"
  | "Closed"
  | "Reopened";

export type IncidentStatus = RiskIncidentStatus | HseIncidentStatus;

export type ImpactRating = "Very High" | "High" | "Medium" | "Low" | "Very Low" | "Not Applicable";
export type YesNoUnknown = "Yes" | "No" | "Unknown";

/** A money amount that may not be known. Unknown is never treated as zero. */
export interface Amount {
  kind: "Known" | "Estimated" | "Unknown";
  value?: number;
}

/** A date and time the reporter may not know; then a reason is required. */
export interface EventTime {
  /** Local date and time, YYYY-MM-DDTHH:mm. Empty when unknown. */
  at: string;
  unknown?: boolean;
  unknownReason?: string;
}

export interface RiskIncidentDetails {
  outcomeType: RiskOutcomeType | "";
  /** A register category, or "Unsure". */
  category: string;
  affectedActivity: string;
  /** Actual or potential impact, in the reporter's words. */
  impact: string;
  /** Why this relates to a risk or a control weakness. */
  relevance: string;
  /** An existing risk from the department register… */
  riskId: string | null;
  /**
   * …or a new risk the reporter proposes when none applies. When the report is verified the proposal is drafted
   * in the risk register and its id is stored in `riskId`; the wording stays here to show where the risk came from.
   */
  proposedRisk: string;
  /** Reference of the IT service desk case, for IT-origin risk events. */
  itCase: string;
  impacts: { financial: ImpactRating | ""; reputational: ImpactRating | ""; disruption: ImpactRating | ""; staff: ImpactRating | "" };
  loss: Amount;
  recovery: Amount;
}

/** Restricted: health and personal details are for authorised HSE roles only. */
export interface HseIncidentDetails {
  eventType: HseEventType | "";
  personsAffected: YesNoUnknown | "";
  injurySummary: string;
  firstAid: string;
  propertyDamage: string;
  environmentalImpact: string;
}

export interface Investigation {
  /** Risk stream: what the consequence was. HSE stream: what the investigation found. */
  findings: string;
  /** Risk stream only: what the event says about the controls. */
  controlFindings: string;
  rootCause: string;
  lessons: string;
  /** Risk stream: required before closure. */
  riskReviewOutcome: string;
  by?: string;
  at?: string;
}

export type ActionType = "Preventive Action" | "Corrective Action";
export type IncidentActionStatus = "Open" | "In progress" | "Blocked" | "Completed with evidence" | "Closed";

export interface IncidentAction {
  ref: string;
  type: ActionType;
  title: string;
  details: string;
  owner: string;
  due: string;
  status: IncidentActionStatus;
  /** 0 to 100. */
  progress: number;
  blocker: string;
  evidence: string;
  /** A critical action blocks closure until it is resolved or accepted. */
  critical: boolean;
  /** Recorded by the authority that accepts closing with this action still open. */
  acceptance?: { by: string; at: string; reason: string };
  /** A short note on progress, written by the person doing the action. */
  note?: string;
  /** Recorded when the team that runs the stream has checked the evidence and closed the action. */
  verified?: { by: string; at: string };
}

/** How big the response is, set at triage. It decides who leads. */
export type ResponseLevel = 1 | 2 | 3;

export interface ResponseLevelRecord {
  level: ResponseLevel;
  /** Required for Level 2 and Level 3. */
  reason: string;
  by: string;
  at: string;
  /** Level 3 proposed by someone who cannot confirm it. Until it is confirmed the case is led as Level 2. */
  awaitingConfirmation?: boolean;
}

export type ReportReviewStatus = "Not sent" | "Sent" | "Approved" | "Sent back";

/** The incident report and root cause handed to the Risk Specialist, and the decision on it. Risk stream only. */
export interface ReportReview {
  status: ReportReviewStatus;
  sentBy?: string;
  sentAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  /** Why it was sent back. */
  reason?: string;
}

/** Someone who did investigation work on the case. They cannot approve its closure. */
export interface CaseInvestigator {
  name: string;
  role: Role;
  dept: string;
}

export type RiskReviewStatus = "Requested" | "In review" | "Completed with outcome" | "Not required";

/** A review of what an HSE event means for the organisation's risks. It is a task, not a second incident. */
export interface RiskReviewTask {
  requestedBy: string;
  requestedAt: string;
  reason: string;
  status: RiskReviewStatus;
  riskId: string | null;
  outcome: string;
  completedBy?: string;
  completedAt?: string;
}

export interface Evidence {
  name: string;
  /** Size in kilobytes. */
  sizeKb: number;
  by: string;
  at: string;
  /** HSE evidence that only authorised HSE roles may open. */
  restricted?: boolean;
}

export interface HistoryEntry {
  at: string;
  by: string;
  role: string;
  action: string;
  reason?: string;
  before?: string;
  after?: string;
  /** The values this step changed. */
  changes?: { field: string; before: string; after: string }[];
}

export interface CaseComment {
  at: string;
  by: string;
  text: string;
  /** Investigation notes, hidden from the reporter and other unauthorised users. */
  restricted: boolean;
}

export type Channel = "Portal" | "Email" | "Mobile";

/**
 * One notice about one event. Notices are shown in the portal only: nothing is
 * emailed or sent to a phone. The other delivery values exist only on records
 * saved by an earlier version and are shown as "Shown in the portal".
 */
export interface NotificationRecord {
  at: string;
  event: string;
  to: string;
  channels: Channel[];
  delivery: "Shown in the portal" | "Delivered" | "Failed" | "Fallback used";
  note?: string;
}

export interface IncidentEvent {
  /** Internal id, stable from the first draft. */
  id: string;
  /** Issued on submission, e.g. INC-015. Never changes and is never reused. */
  ref: string | null;
  stream: IncidentStream;
  status: IncidentStatus;
  /** The status a case was in before it was put on hold. */
  heldFrom?: IncidentStatus;
  /** Who a returned case is waiting for. */
  returnedTo?: "reporter" | "owner";
  reporter: string;
  reporterEmail: string;
  reporterMobile: string;
  dept: string;
  section: string;
  location: string;
  title: string;
  narrative: string;
  occurred: EventTime;
  discovered: EventTime;
  immediateAction: string;
  /** Urgent help is needed now. */
  urgent: boolean;
  severity: IncidentSeverity | "";
  priority: ResponsePriority | "";
  /** Kept when someone chooses a priority other than the suggested one. */
  priorityOverride?: { suggested: ResponsePriority; reason: string };
  submittedAt: string | null;
  risk: RiskIncidentDetails;
  hse: HseIncidentDetails;
  evidence: Evidence[];
  /** The person investigating and delivering the actions. */
  owner: string | null;
  /** The owner must acknowledge the assignment by this time. */
  ackDue?: string;
  acknowledgedAt?: string;
  /** Response level set at triage, with who set it and why. */
  responseLevel?: ResponseLevelRecord;
  /** Risk stream: the date the incident report and root cause are due to the Risk Specialist. Fixed when the report is verified. */
  rcaDue?: string;
  /** Risk stream: the hand-in of the incident report and root cause, and the review decision. */
  rca?: ReportReview;
  /** Everyone who did investigation work on the case. None of them can approve its closure. */
  investigators?: CaseInvestigator[];
  investigation: Investigation;
  actions: IncidentAction[];
  /** HSE only: the linked organisational risk review, if one was requested. */
  riskReview: RiskReviewTask | null;
  /** Why the case ended outside the workflow (Not accepted, Duplicate) or was returned. */
  decisionReason?: string;
  /** "IT request" cases are kept as a record but are not counted as incidents. */
  notAcceptedAs?: "IT request" | "No risk relevance";
  history: HistoryEntry[];
  comments: CaseComment[];
  notifications: NotificationRecord[];
}
