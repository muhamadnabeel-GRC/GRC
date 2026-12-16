/**
 * Domain model for ResilAIence.
 *
 * These shapes mirror the seed data in src/data and the Prisma schema in
 * prisma/schema.prisma. Keep them in step: the API layer maps database rows
 * onto exactly these interfaces so the UI never sees Prisma types.
 */
import type { LucideIcon } from "lucide-react";

/* ─────────────────────────── shared ─────────────────────────── */

export type ModuleName =
  | "Home"
  | "Dashboard"
  | "My Work"
  | "Governance"
  | "Enterprise Risk"
  | "Business Continuity"
  | "Information Security"
  | "Policies & Procedures"
  | "Compliance Mapping"
  | "Incidents & Issues"
  | "Corrective Actions"
  | "Reports & Analytics"
  | "Learning & Development"
  | "Activity Log"
  | "Administration";

/** A deep link into the app: a module and, optionally, a tab inside it. */
export interface NavTarget {
  module: ModuleName;
  tab?: string;
}
export type Navigate = (to: NavTarget) => void;

export type Role = "GRC Administrator" | "Risk Committee" | "Department Head" | "Risk / BCM Champion" | "HSE Coordinator" | "Normal Staff";

/** null = enterprise-wide view (GRC Administrator); otherwise the department in scope. */
export type DeptScope = string | null;

export type RAG = "Green" | "Amber" | "Red";

export interface ModuleDef {
  name: ModuleName;
  icon: LucideIcon;
}

/* ─────────────────────────── ERM (ISO 31000) ─────────────────────────── */

export type InherentRating = "Low" | "Moderate" | "Significant" | "Extreme";
export type ResidualClass = "No Major Concern" | "Periodic Monitoring" | "Continuous Review" | "Active Management";
export type RiskTier = 1 | 2;

export interface RiskLinks {
  incidents?: number;
  bia?: string | null;
  assets?: number;
  infosec?: string[];
  assetIds?: string[];
}

/** Residual / final risk level that a management attention level stands for. */
export type RiskLevel = InherentRating;
/** Register convention: No Major Concern = Inactive, everything else = Active. */
export type RiskStatus = "Active" | "Inactive";

export type ControlType = "Preventive" | "Detective";
export type ControlAutomation = "Manual" | "System" | "Combination";
export type ControlFrequency = "Transactional" | "Daily" | "Weekly" | "Monthly" | "Quarterly" | "Half-yearly" | "Yearly";

/** A control that exists today ("Current controls" block of the register). */
export interface RiskControl {
  /** e.g. FIN_C2 */
  ref: string;
  name: string;
  /** What it does; add references, weaknesses and the control owner as applicable. */
  description: string;
  type: ControlType;
  automation: ControlAutomation;
  frequency: ControlFrequency;
  /** 1–10, lower = stronger */
  rating: number;
  owner?: string;
}

export type TreatmentApproval = "Proposed" | "Approved";
export type TreatmentStatus = "Planned" | "In Process" | "Completed";
export type TreatmentEffectiveness = "Not assessed" | "Effective" | "Partially effective" | "Not effective";

/** One file uploaded as evidence of progress on a mitigation action. */
export interface TreatmentEvidenceFile {
  name: string;
  /** Size in kilobytes. */
  sizeKb: number;
  by: string;
  /** Date and time it was uploaded. */
  at: string;
  /** Completion reported in the same update (0–100). */
  completion: number;
}

/** An additional control being put in place ("Risk treatment" block of the register). */
export interface RiskTreatment {
  /** e.g. FIN_AC1 */
  ref: string;
  name: string;
  description: string;
  /** Mitigation owner */
  owner: string;
  start: string;
  end: string;
  /** Estimated cost, free text ("AED 40,000", "To be confirmed", "None") */
  cost: string;
  approval: TreatmentApproval;
  status: TreatmentStatus;
  /** 0–100 */
  completion: number;
  effectiveness: TreatmentEffectiveness;
  /** Expected control rating once in place (1–10). null = target not assessed yet. */
  rating: number | null;
  remarks?: string;
  /** What shows the action is done (file name, record reference, link). Required to complete it. */
  evidence?: string;
  /** Files uploaded with progress updates, oldest first. They are kept as a trail and never removed. */
  evidenceFiles?: TreatmentEvidenceFile[];
  completedAt?: string;
  /** Department Head who judged the effectiveness. */
  effectivenessBy?: string;
}

/* ─────────────────────────── Workflow records ─────────────────────────── */

/** One dated line of a record's change history. Entries are only ever added. */
export interface ChangeEntry {
  /** Local date and time, YYYY-MM-DDTHH:mm */
  at: string;
  by: string;
  role: string;
  /** What was done, in plain words: "Sent to the Department Head" */
  action: string;
  /** Status before and after, when the step moved the record on */
  from?: string;
  to?: string;
  reason?: string;
  /** Field-level changes made by this step */
  changes?: { field: string; before: string; after: string }[];
}

/** Where a risk is on the way into the register. */
export type RiskStage = "Draft" | "With Department Head" | "With Risk Specialist" | "With Risk Committee" | "Returned" | "Registered" | "Rejected" | "Retired";
export type AssessmentStatus = "Not started" | "Draft" | "With Department Head" | "With Risk Specialist" | "Returned" | "Released";
export type PlanStatus = "Not required" | "Required" | "Draft" | "With Department Head" | "With Risk Specialist" | "With Risk Committee" | "Returned" | "Approved" | "Completed";
export type AcceptanceStatus = "With Department Head" | "With Risk Committee" | "Approved" | "Declined" | "Withdrawn";

/** The assessment being worked on. It does not change the official register until it is released. */
export interface AssessmentCopy {
  /** 0 = not scored yet */
  L: number;
  I: number;
  rationale: string;
  controls: RiskControl[];
  by: string;
  at: string;
  /** Why the assessment was opened: first assessment, scheduled review, incident, completed treatment… */
  trigger: string;
}

/** A released assessment, kept for good. */
export interface AssessmentVersion {
  version: number;
  L: number;
  I: number;
  ctrl: number;
  controlCount: number;
  inherent: InherentRating;
  residual: ResidualClass;
  aboveAppetite: boolean;
  /** Appetite limit in force when it was released */
  appetiteLimit: ResidualClass;
  rationale: string;
  trigger: string;
  preparedBy: string;
  approvedBy: string;
  releasedBy: string;
  releasedAt: string;
}

/** A decision to live with a risk above appetite for a set time. */
export interface RiskAcceptance {
  status: AcceptanceStatus;
  /** Residual level when it was requested */
  residual: ResidualClass;
  justification: string;
  alternatives: string;
  compensating: string;
  consequences: string;
  /** What will be watched while the risk is accepted */
  indicators: string;
  /** Review or expiry date, YYYY-MM-DD */
  expiry: string;
  requestedBy: string;
  requestedAt: string;
  /** Department Head who acknowledged the exposure and took responsibility */
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export interface DueExtension {
  status: "Requested" | "Approved" | "Declined";
  newDate: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export interface RiskWorkflow {
  stage: RiskStage;
  raisedBy: string;
  raisedAt: string;
  /** Where the risk came from: a department, a review, an incident, a policy… */
  source?: string;
  submittedBy?: string;
  submittedAt?: string;
  confirmedBy?: string;
  assessment: {
    status: AssessmentStatus;
    pending?: AssessmentCopy;
    submittedBy?: string;
    approvedBy?: string;
    versions: AssessmentVersion[];
  };
  plan: {
    status: PlanStatus;
    submittedBy?: string;
    headApprovedBy?: string;
    specialistApprovedBy?: string;
    approvedBy?: string;
    approvedAt?: string;
  };
  acceptance?: RiskAcceptance;
  /** Earlier acceptances, newest last */
  pastAcceptances?: RiskAcceptance[];
  /** Date the risk was found above appetite. Treatment is due a set number of months after it. */
  aboveSince?: string;
  /** Original treatment deadline; an approved extension never replaces it. */
  treatmentDue?: string;
  extension?: DueExtension;
  review: { due?: string; last?: string; trigger?: string; ref?: string };
  retire?: { proposedBy: string; reason: string; at: string };
  history: ChangeEntry[];
}

/** Rules an administrator can change. Every change is kept in `history`. */
export interface GrcSettings {
  /** Highest residual level that is still within appetite. Anything above it needs a plan or an approved acceptance. */
  appetiteLimit: ResidualClass;
  /** Category groups where a risk above appetite can never be accepted. */
  noAcceptanceGroups: string[];
  /** Months allowed to complete treatment once a risk is found above appetite. */
  treatmentMonths: number;
  /** Longest an acceptance can run before it must be decided again. */
  acceptanceMaxMonths: number;
  /** Months between reviews, by residual level. */
  reviewMonths: Record<ResidualClass, number>;
  /** Days a Department Head has to act on a new risk before it shows as overdue. */
  headReminderDays: number;
  /** Working days to send the incident report and root cause to the Risk Specialist. */
  rcaBusinessDays: number;
  /** The divisions offered wherever one is chosen. Kept by the administrator; data saved before the list existed has none and falls back to the opening list. */
  divisions?: string[];
  version: number;
  history: ChangeEntry[];
}

export interface Risk {
  /** Register-wide id, e.g. ERM-012 */
  id: string;
  /** Department risk reference, e.g. FIN_R3 */
  ref: string;
  title: string;
  /** Risk description, written as cause → event → impact */
  statement: string;
  dept: string;
  section: string;
  process: string;
  category: string;
  owner: string;
  controlOwner: string;
  mitOwner: string;
  /** Inherent likelihood 1–5 */
  L: number;
  /** Inherent impact 1–5 */
  I: number;
  /** Average control rating 1–10 (lower = stronger); kept in step with `controls` */
  ctrl: number;
  controls: RiskControl[];
  treatments: RiskTreatment[];
  /** Explicit answer to "Additional mitigation needed?"; when unset it follows the residual level. */
  mitigationNeeded?: boolean;
  remarks?: string;
  lifecycle: string;
  /** Treatment strategy: Reduce / Accept / Transfer / Avoid */
  treatment: string;
  kri: RAG | string;
  review: string;
  tier: RiskTier;
  /** ["All"] = enterprise-shared, otherwise an explicit department list */
  sharedWith: string[];
  links: RiskLinks;
  cause?: string;
  event?: string;
  impact?: string;
  /** Approval, assessment, treatment and review record. Older records without one are read as already registered. */
  wf?: RiskWorkflow;
}

/** Summary of an earlier review cycle, for trend charts. */
export interface RiskCycle {
  cycle: string;
  total: number;
  active: number;
  inherent: Record<InherentRating, number>;
  residual: Record<ResidualClass, number>;
  byDept: Record<string, number>;
  /** key "impact_likelihood" → count */
  heat: Record<string, number>;
}

export interface Kri {
  name: string;
  risk: string;
  owner: string;
  green: string;
  amber: string;
  red: string;
  value: number;
  status: RAG;
  trend: number[];
}

export interface Vote {
  who: string;
  L: number;
  I: number;
  conf: "High" | "Medium" | "Low";
  note: string;
}

/* ─────────────────────────── Incidents & actions ─────────────────────────── */

export interface Incident {
  id: string;
  title: string;
  level: number;
  type: string;
  dept: string;
  date: string;
  status: string;
  risk: string | null;
  bcp: boolean;
  rca: boolean;
  owner: string;
}

export type ActionPriority = "Critical" | "High" | "Medium" | "Low";
/** Where a corrective action stands. "Overdue" is not a status: it is worked out from the dates. */
export type ActionStatus = "Open" | "In progress" | "Awaiting verification" | "Closed" | "Cancelled";

/** A request to move the target date. The original target date is never overwritten. */
export interface ActionExtension {
  status: "Requested" | "Approved" | "Declined";
  newDate: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export interface CorrectiveAction {
  id: string;
  source: string;
  desc: string;
  risk: string | null;
  owner: string;
  /** The original target date. An approved extension is kept beside it, never over it. */
  target: string;
  priority: ActionPriority | string;
  /** Records saved before the workflow existed may hold older wording; `statusOf` in lib/actions reads them. */
  status: ActionStatus | string;
  clause: string;
  dept?: string;
  /** Background to the finding. */
  note?: string;
  /** Set when the action was raised from an integration finding. */
  findingId?: string;
  raisedBy?: string;
  raisedAt?: string;
  /** Why the finding happened. Required before closure for sources that analyse causes. */
  rootCause?: string;
  /** The latest progress note from the owner. */
  lastUpdate?: { at: string; by: string; note: string };
  /** What shows the action is done: a file name, record number or link. */
  evidence?: string;
  evidenceBy?: string;
  evidenceAt?: string;
  /** Recorded by the Risk Specialist when the action is verified and closed. */
  verification?: { by: string; date: string; note: string };
  /** When the fix will be tested again (exercise and test findings). */
  retestDate?: string;
  /** The latest extension request; earlier ones are in `pastExtensions`. */
  extension?: ActionExtension;
  pastExtensions?: ActionExtension[];
  cancelled?: { by: string; at: string; reason: string };
  history?: ChangeEntry[];
}

/* ─────────────────────────── ISMS (ISO 27001) ─────────────────────────── */

export interface Asset {
  id: string;
  name: string;
  type: string;
  owner: string;
  dept: string;
  C: number;
  I: number;
  A: number;
  classification: string;
  crit: string;
  bia: string | null;
  erm: string | null;
  rto: string;
  rpo: string;
  /** Critical-process ids (BiaRow.id) this asset supports — the ISMS ↔ BCMS link. */
  supports?: string[];
  /** Who proposed and who confirmed the classification, with its history. Absent on assets carried over from the earlier inventory. */
  cls?: AssetClassRecord;
  /** What the asset inventory connector last read for this asset. Absent until the asset has been matched to a record in the source system. */
  cmdb?: AssetSourceRecord;
}

/** The record of an asset in the connected inventory system (CMDB), as last read. */
export interface AssetSourceRecord {
  /** The record's id in the source system */
  ci: string;
  status: "In service" | "Retired";
  /** The day the supplier stops fixing it, YYYY-MM-DD */
  endOfSupport?: string;
  /** The day it is planned to be switched off, YYYY-MM-DD */
  endOfService?: string;
  /** True when the connector added the asset to the inventory */
  added?: boolean;
  syncedAt: string;
}

/** The ratings that make up an asset's classification. */
export interface AssetRatings {
  C: number;
  I: number;
  A: number;
  /** Information class: Public, Internal, Confidential or Restricted. */
  classification: string;
  /** Criticality that results from the ratings. */
  crit: string;
}

export type AssetClassStatus = "Not proposed" | "With information security lead" | "Returned" | "Confirmed";

export interface AssetClassRecord {
  status: AssetClassStatus;
  /** A proposed change to a confirmed classification. The confirmed ratings stay in force until it is confirmed. */
  pending?: AssetRatings & { reason: string; by: string; at: string };
  proposedBy?: string;
  proposedAt?: string;
  /** Set once a classification has been confirmed; it stays set while a later change is being decided. */
  confirmedBy?: string;
  confirmedAt?: string;
  history: ChangeEntry[];
}

/** Confidentiality, integrity or availability. */
export type CiaProperty = "C" | "I" | "A";

export type AssetRiskStatus = "Draft" | "Returned" | "With information security lead" | "With Department Head" | "Recorded";
export type AssetRiskDecision = "Reduce" | "Accept" | "Transfer" | "Avoid";
export type AssetRiskAcceptanceStatus = "With Department Head" | "With information security lead" | "With Risk Committee" | "Approved" | "Declined" | "Withdrawn";

/** What is rated on an asset risk. */
export interface AssetRiskRating {
  impact: number;
  likelihood: number;
  affects: CiaProperty[];
  /** Rating of the existing controls, 1 (strongest) to 10 (weakest). */
  ctrl: number;
  /** The existing controls, in words. */
  controls: string;
}

/** One action of a "Reduce" decision. It is tracked in the corrective-action tracker. */
export interface AssetRiskAction {
  desc: string;
  owner: string;
  due: string;
  /** Annex A control the action delivers, e.g. "A.8.8". */
  control: string;
  /** Corrective-action id once it has been raised. */
  actionId?: string;
}

export interface AssetRiskTreatment {
  decision: AssetRiskDecision;
  decidedBy: string;
  decidedAt: string;
  /** Annex A controls that will treat the risk (Reduce). */
  controls?: string[];
  actions?: AssetRiskAction[];
  note?: string;
}

export interface AssetRiskAcceptance {
  status: AssetRiskAcceptanceStatus;
  /** Residual level the acceptance was asked for. It does not cover a higher level. */
  residual: ResidualClass;
  justification: string;
  /** What will be watched while the risk is accepted. */
  watch: string;
  expiry: string;
  requestedBy: string;
  requestedAt: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  /** Date an approved acceptance was ended early. */
  endedAt?: string;
  note?: string;
}

/** Where an asset risk stands: review, appetite check, treatment decision and history. */
export interface AssetRiskWorkflow {
  status: AssetRiskStatus;
  preparedBy: string;
  submittedBy?: string;
  submittedAt?: string;
  /** Set once the risk has been recorded; it stays set while a re-rating is being reviewed. */
  recordedBy?: string;
  recordedAt?: string;
  /** A re-rating waiting for review. The recorded rating stays in force until it is recorded. */
  pending?: AssetRiskRating & { reason: string; by: string; at: string };
  /** Date the risk was first recorded above appetite. */
  aboveSince?: string;
  /** Latest date for the actions of a "Reduce" decision. */
  treatmentDue?: string;
  treatment?: AssetRiskTreatment;
  acceptance?: AssetRiskAcceptance;
  nextReview?: string;
  history: ChangeEntry[];
}

export interface InfosecRisk {
  id: string;
  erm: string | null;
  asset: string;
  threat: string;
  vuln: string;
  C: number;
  I: number;
  A: number;
  inherent: number;
  ctrl: number;
  treatOwner: string;
  target: string;
  annex: string;
  linkType: string;
  /** Impact (1–5) and likelihood (1–5) behind `inherent`, and which of confidentiality, integrity, availability is affected. */
  impact?: number;
  likelihood?: number;
  affects?: CiaProperty[];
  /** The existing controls, in words. `ctrl` is their rating. */
  controls?: string;
  /** Absent on asset risks carried over from the earlier register. */
  wf?: AssetRiskWorkflow;
}

export interface SoaControl {
  clause: string;
  name: string;
  status: string;
  impl: string;
  owner: string;
  risks: string[];
  evidence: string;
}

/* ─────────────────────────── BCMS (ISO 22301) ─────────────────────────── */

/** Impact level per timeframe (hours → 1 Low / 2 Medium / 3 High). */
export type ImpactSeries = Partial<Record<number, number>>;
/** Impact category → impact series. */
export type ImpactMatrix = Record<string, ImpactSeries>;

export interface BiaControl {
  division: string;
  department: string;
  champion: string;
  owner: string;
  reviewer: string;
  approver: string;
  approverTitle: string;
  created: string;
  reviewed: string;
  nextReview: string;
  [key: string]: string;
}

export interface BiaWorkflowStep {
  stage: string;
  who: string;
  done: boolean;
  date: string | null;
}

export interface BiaProcess {
  no: number;
  dept: string;
  title: string;
  desc: string;
  bau: string;
  location: string;
  frequency: string;
  hours: string;
  peak: string;
  personnel: number;
  impacts: ImpactMatrix;
  mtpd: number | null;
  rto: number | null;
  justification: string;
  [key: string]: unknown;
}

export interface BiaItDependency {
  no: number;
  name: string;
  desc: string;
  managedBy: string;
  poc: string;
  email: string;
  bizRPO: string;
  appRPO: string;
  criticality: string;
  appRTO: string;
}

/** How much one process depends on a service or resource. High: it cannot run without it. Medium: it can run with a workaround. Low: little or no effect. */
export type ProcessDependence = "High" | "Medium" | "Low";
/** Process number → how much that process depends on the item. A process that is not listed does not use it. */
export type DependenceMap = Record<number, ProcessDependence>;

export interface BiaResourceDependency {
  no: number;
  type: string;
  desc: string;
  bau: number;
  minRecovery: number;
  criticality: string;
  recovery: string;
  /** The processes that need this resource, and how much. */
  uses?: DependenceMap;
  /** Number needed by each point in time after the disruption (hours → number), where it builds up in stages. */
  staged?: Partial<Record<number, number>>;
}

export interface BiaRiskRaised {
  title: string;
  desc: string;
  erm: string | null;
}

/** A department-level BIA document (the workbook model used by the BIA module). */
export interface BiaDocument {
  id: string;
  status: string;
  version: string;
  control: BiaControl;
  workflow: BiaWorkflowStep[];
  processes: BiaProcess[];
  itDeps: BiaItDependency[];
  resDeps: BiaResourceDependency[];
  risks: BiaRiskRaised[];
}

/** Flat critical-process row used by dashboards. */
export interface BiaRow {
  id: string;
  docId: string;
  dept: string;
  process: string;
  owner: string;
  mtpd: number;
  rto: number;
  rpo: string;
  critical: boolean;
  status: string;
  gap: string | null;
  deps: string[];
  impacts: ImpactMatrix;
}

export interface Bcp {
  id: string;
  dept: string;
  process: string;
  bia: string;
  invoker: string;
  team: string[];
  status: string;
  stageIndex: number;
  lastTest: string | null;
  nextTest: string | null;
  testResult: string;
  scenarios: string[];
  /** Critical-process ids (BiaRow.id) this plan recovers. */
  covers?: string[];
}

/* ── Continuity workflow records (kept in the continuity store, `useBcm`) ── */

/** Where an impact analysis or a continuity plan is on its approval path. */
export type ContinuityStage = "Draft" | "With Department Head" | "With Risk Specialist" | "Approved";
export type ProcessCriticality = "Critical" | "High" | "Non-Critical";

/** One approved version of an impact analysis or a continuity plan. */
export interface ContinuityVersion {
  version: number;
  approvedAt: string;
  approvedBy: string;
  headApprovedBy?: string;
  /** What changed in this version */
  note?: string;
}

/** Set while a record that was sent back is being corrected. */
export interface ContinuityReturn {
  by: string;
  at: string;
  reason: string;
  from: ContinuityStage;
}

/** A Department Head's change to a calculated recovery time or criticality. */
export interface RecoveryOverride {
  /** Recovery time objective in hours, in place of the calculated one */
  rto?: number;
  criticality?: ProcessCriticality;
  justification: string;
  by: string;
  at: string;
}

/** Where a process in an impact analysis was taken from. */
export type ProcessSource =
  | { kind: "procedure"; docId: string; title: string }
  | { kind: "document"; name: string }
  | { kind: "manual" };

export interface ContinuityProcess {
  no: number;
  title: string;
  desc: string;
  owner: string;
  /** Section or unit of the department that runs the process */
  unit?: string;
  /** The procedure, uploaded document or person the process was captured from */
  source?: ProcessSource;
  location: string;
  frequency: string;
  hours: string;
  peak: string;
  personnel: number;
  impacts: ImpactMatrix;
  /** Most data the business can afford to lose, in hours (0 = none). null when not stated. */
  rpo: number | null;
  /** Why the recovery time is what it is */
  justification: string;
  override?: RecoveryOverride;
  /** A known weakness in recovering this process */
  gap?: string | null;
}

/** An IT service a department's processes rely on: what the business needs and what IT can deliver. All times in hours. */
export interface ContinuityItDependency {
  no: number;
  name: string;
  desc: string;
  managedBy: string;
  poc: string;
  criticality: "High" | "Medium" | "Low";
  /** Recovery time the business needs */
  needRto: number | null;
  /** Recovery point (data loss) the business needs */
  needRpo: number | null;
  /** Recovery time IT can deliver */
  canRto: number | null;
  /** Recovery point IT can deliver */
  canRpo: number | null;
  /** The processes that rely on this service, and how much. */
  uses?: DependenceMap;
  /** What the processes do while the service is down. */
  workaround?: string;
  /** Corrective action raised for the gap, so it is raised once only */
  gapActionId?: string;
  gapActionAt?: string;
  gapActionBy?: string;
}

/** A continuity risk rated inside an impact analysis. */
export interface ContinuityRisk {
  id: string;
  /** Title of the process it threatens */
  process: string;
  category: "Business Continuity" | "Disaster Recovery";
  title: string;
  desc: string;
  likelihood: number;
  impact: number;
  /** Rating of the current controls, 1 (strongest) to 10 (weakest) */
  ctrl: number;
  treatment: string;
  owner: string;
  target: string;
  /** Enterprise risk it was promoted to (or is already covered by) */
  erm: string | null;
  promotedAt?: string;
  promotedBy?: string;
}

/** The part of an impact analysis that is versioned and approved. */
export interface AnalysisContent {
  processes: ContinuityProcess[];
  itDeps: ContinuityItDependency[];
  resDeps: BiaResourceDependency[];
}

/** A department's business impact analysis with its approval path, versions and history. */
export interface ImpactAnalysis extends AnalysisContent {
  id: string;
  dept: string;
  division: string;
  stage: ContinuityStage;
  /** Version being worked on, or in force when approved */
  version: number;
  /** What this version is for: "Initial analysis", "Yearly review" */
  nature: string;
  createdAt: string;
  preparedBy: string;
  submittedBy?: string;
  submittedAt?: string;
  headApprovedBy?: string;
  headApprovedAt?: string;
  returned?: ContinuityReturn;
  /** Set on approval: one year later */
  nextReview?: string;
  /** Approved versions, oldest first */
  versions: ContinuityVersion[];
  /** The approved version that stays in force while a new one is drafted */
  inForce?: AnalysisContent & { version: number };
  risks: ContinuityRisk[];
  history: ChangeEntry[];
}

export interface PlanStep {
  no: number;
  action: string;
  owner: string;
  /** Time the step takes, in minutes */
  minutes: number;
}

/** The part of a continuity plan that is versioned and approved. */
export interface PlanContent {
  title: string;
  /** Process ids (analysis id + "-P" + number) this plan recovers */
  covers: string[];
  /** Who can invoke the plan */
  invokers: string[];
  team: string[];
  scenarios: string[];
  steps: PlanStep[];
}

export interface ContinuityPlan extends PlanContent {
  id: string;
  dept: string;
  analysisId: string;
  /** Enterprise risk this plan answers, when there is one */
  riskId?: string | null;
  stage: ContinuityStage;
  version: number;
  createdAt: string;
  preparedBy: string;
  submittedBy?: string;
  submittedAt?: string;
  headApprovedBy?: string;
  headApprovedAt?: string;
  returned?: ContinuityReturn;
  nextReview?: string;
  versions: ContinuityVersion[];
  inForce?: PlanContent & { version: number };
  history: ChangeEntry[];
}

export type InvocationStatus = "Awaiting authorisation" | "Invoked" | "Stood down" | "Back to normal" | "Closed";

export interface InvocationStep extends PlanStep {
  doneAt?: string;
  doneBy?: string;
}

export interface ContinuityLesson {
  id: string;
  text: string;
  owner: string;
  due: string;
  actionId?: string;
}

/** A record that a continuity plan was used for a real disruption. */
export interface PlanInvocation {
  id: string;
  planId: string;
  planVersion: number;
  title: string;
  dept: string;
  /** 2 = department disruption, 3 = crisis */
  level: 2 | 3;
  status: InvocationStatus;
  reason: string;
  /** When the disruption began: the recovery clock starts here */
  startedAt: string;
  recordedBy: string;
  recordedAt: string;
  authorisations: { by: string; as: string; at: string }[];
  invokedAt?: string;
  /** Recovery time objective, in hours, when the plan was invoked */
  rto: number | null;
  steps: InvocationStep[];
  /** When the process was running again */
  recoveredAt?: string;
  standDownNote?: string;
  normalAt?: string;
  normalNote?: string;
  lessons: ContinuityLesson[];
  closedAt?: string;
  history: ChangeEntry[];
}

export type ExerciseType = "Tabletop" | "Walkthrough" | "Simulation" | "Technical recovery test" | "Call tree test";
export type ExerciseStatus = "Scheduled" | "Carried out" | "Closed" | "Cancelled";
export type ExerciseOutcome = "Passed" | "Passed with findings" | "Failed";

/** What an exercise showed for one process. Times in hours. */
export interface ExerciseMeasure {
  processId: string;
  process: string;
  /** Recovery time objective */
  rto: number | null;
  actualRto: number | null;
  /** Recovery point objective */
  rpo: number | null;
  /** How old the recovered data was */
  actualRpo: number | null;
  /** Share of normal capacity reached, 0 to 100 */
  capacityReached: number | null;
}

export interface ExerciseFinding {
  id: string;
  text: string;
  owner: string;
  due: string;
  actionId?: string;
}

export interface ContinuityExercise {
  id: string;
  planId: string;
  dept: string;
  type: ExerciseType;
  scope: string;
  /** Planned date */
  date: string;
  lead: string;
  /** Share of normal capacity the plan has to reach, 0 to 100 */
  capacityTarget: number;
  status: ExerciseStatus;
  scheduledBy: string;
  carriedOutOn?: string;
  notes?: string;
  measures: ExerciseMeasure[];
  findings: ExerciseFinding[];
  /** Enterprise risks asked to be reviewed because the exercise failed */
  riskFlagged?: string[];
  history: ChangeEntry[];
}

/* ─────────────────────────── Compliance ─────────────────────────── */

export interface StandardClause {
  ref: string;
  req: string;
  linked: string;
  role: string;
  status: "Compliant" | "Partial" | "Gap" | string;
  evidence: string;
  next: string;
}

export interface Standard {
  id: string;
  name: string;
  scope: string;
  /** Its requirements. The compliance score is worked out from these (see lib/compliance). */
  clauses: StandardClause[];
}

/* ─────────────────────────── Governance & org ─────────────────────────── */

export interface Person {
  name: string;
  title: string;
  role: string;
}

export interface GovernanceRole {
  id: string;
  role: string;
  person: Person;
  level: number;
  approves: string[];
  pending: number;
  overdue: number;
  owns: { risks: number; controls: number; assets: number; plans: number };
}

export interface StaffTask {
  t: string;
  due: string;
  status: string;
  go?: NavTarget;
}

export interface StaffMember {
  id: string;
  name: string;
  title: string;
  dept: string;
  role: string;
  tasks: StaffTask[];
  email?: string;
}

export interface OrgNode {
  id: string;
  type: "Division" | "Department" | "Section";
  name: string;
  head: string;
  dept?: string;
  children?: OrgNode[];
  staff?: StaffMember[];
}

/* ─────────────────────────── Activity / audit ─────────────────────────── */

export interface ActivityEntry {
  id?: string;
  ts: string;
  actor: string;
  role: string;
  dept: string;
  action: string;
  object: string;
  module: string;
  category: string;
  detail: string;
}

/* ─────────────────────────── Misc content ─────────────────────────── */

export interface LearnGuide {
  title: string;
  steps: string[];
  go: NavTarget;
}

export interface WorkItem {
  id: string;
  kind: string;
  title: string;
  sub: string;
  due: string;
  sev: "high" | "med" | "low";
  status: string;
  go: NavTarget;
}

export type ToastType = "success" | "info" | "warning" | "error";
export interface ToastDetail {
  msg: string;
  type: ToastType;
  id: number;
}

/* ─────────────────────────── Integrity overrides ─────────────────────────── */

export type AssetRatingField = "C" | "I" | "A" | "crit";

/** A logged decision to keep an asset rating below the minimum its links require. */
export interface RatingOverride {
  id: string;
  assetId: string;
  field: AssetRatingField;
  required: number | string;
  chosen: number | string;
  justification: string;
  actor: string;
  role: string;
  ts: string;
}

/* ─────────────────────────── Policies & procedures ─────────────────────────── */

export type PolicyDocType = "Policy" | "Procedure";
/** "ai" = read by the AI service · "basic" = keyword scan (AI not connected) · "sample" = illustrative demo data. */
export type PolicyReviewEngine = "ai" | "basic" | "sample";

export interface PolicyReviewInfo {
  at: string;
  engine: PolicyReviewEngine;
  summary: string;
  /** Weaknesses in the document itself. */
  gaps: string[];
}

export interface PolicyDoc {
  id: string;
  title: string;
  type: PolicyDocType;
  /** Owning department, or "Organization-wide". */
  dept: string;
  owner: string;
  version: string;
  reviewDate: string;
  fileName?: string;
  /** Document text (capped) so it can be reviewed again. */
  text: string;
  /** Length of the original text, before capping. */
  chars: number;
  added: string;
  review?: PolicyReviewInfo;
  /** Set when the document came through the drafting and approval workflow. Without it the document is "imported: not approved in this system". */
  approvedBy?: string;
  approvedOn?: string;
  draftId?: string;
  standards?: string[];
  /** Who brought an existing file into the library, and when (YYYY-MM-DD). */
  importedBy?: string;
  importedOn?: string;
  /** Set when the document was retired. A retired document stays in the library and is never deleted. */
  retired?: PolicyRetirement;
  /** One line per version, oldest first. Missing on documents saved before versions were kept. */
  versions?: PolicyVersion[];
  /** Dated change history. Missing on documents saved before it was kept. */
  history?: ChangeEntry[];
}

/** One version of a library document. Only this line is kept of an earlier version, not its text. */
export interface PolicyVersion {
  version: string;
  /** The day it was approved or imported, YYYY-MM-DD */
  date: string;
  /** Who approved it, or a note that it was imported without approval here */
  approvedBy: string;
  /** Short summary of what changed */
  summary: string;
}

export interface PolicyRetirement {
  by: string;
  role: string;
  /** YYYY-MM-DD */
  on: string;
  reason: string;
}

/** Someone who approves on a draft's route. */
export type PolicyApprover = "Department Head" | "Risk Specialist" | "Risk Committee";

/**
 * Where a draft is in its life: being written, with an approver, sent back, or published to the library.
 * "Final approval" is only found in data saved before the Risk Committee step existed; it is read as "Risk Specialist review".
 */
export type PolicyDraftStatus = "Drafting" | "Department review" | "Risk Specialist review" | "Risk Committee approval" | "Final approval" | "Changes requested" | "Published";
/** "ai" = written by the AI service · "template" = starter template (AI not connected) · "sample" = illustrative demo data · "existing" = the text of a library document, unchanged. */
export type PolicyDraftEngine = "ai" | "template" | "sample" | "existing";

export interface PolicyDraftSection {
  id: string;
  heading: string;
  body: string;
}

/** Something the owner must check or decide before the draft goes for approval. */
export interface PolicyDraftCheck {
  id: string;
  text: string;
  done: boolean;
}

export interface PolicyDraftReference {
  standard: string;
  clause: string;
  covers: string;
}

/** One line of a draft's history: a ChangeEntry, plus the two fields older saved drafts use. */
export interface PolicyDraftEvent extends ChangeEntry {
  note?: string;
  /** The approver step this line belongs to, for approvals and send-backs. */
  stage?: PolicyApprover;
}

/** Someone who wrote, edited or sent a draft. They can never approve it. */
export interface PolicyAuthor {
  name: string;
  /** Unknown for drafts saved before authors were recorded. */
  role?: Role;
  dept?: string;
}

export interface PolicyDraft {
  id: string;
  title: string;
  type: PolicyDocType;
  /** Owning department, or "Organization-wide". */
  dept: string;
  owner: string;
  /** What the document should achieve or cover, in the requester's words. */
  purpose: string;
  standards: string[];
  /** Notes for the writer: how things work today, limits, tools. */
  context: string;
  /** An existing document to build on. */
  sourceName?: string;
  sourceText?: string;
  /** The library document this draft revises, if any. */
  replacesId?: string;
  /** How the current text was produced; unset until a draft exists. */
  engine?: PolicyDraftEngine;
  summary?: string;
  sections: PolicyDraftSection[];
  checks: PolicyDraftCheck[];
  references: PolicyDraftReference[];
  version: string;
  reviewDate: string;
  status: PolicyDraftStatus;
  requestedBy: string;
  created: string;
  updated: string;
  history: PolicyDraftEvent[];
  /** The library document created when it was published. */
  publishedId?: string;
  /** Everyone who wrote, edited or sent this draft. Missing on drafts saved before authors were recorded. */
  authors?: PolicyAuthor[];
  /** For a new version of a library document: what changed, in a line or two. Kept in the document's version history. */
  changeSummary?: string;
}

export type SuggestionStatus = "new" | "added" | "dismissed";

/** A risk proposed from a policy or procedure, waiting for someone to accept or dismiss it. */
export interface PolicyRiskSuggestion {
  id: string;
  docId: string;
  /** Department it is offered to on Identify a Risk, or "Organization-wide". */
  dept: string;
  title: string;
  cause: string;
  event: string;
  impact: string;
  category: string;
  tier: RiskTier;
  source: string;
  why: string;
  status: SuggestionStatus;
  /** The register entry created from it, once added. */
  riskId?: string;
}

/* ─────────────────────────── Assurance: compliance assessments and governance records ─────────────────────────── */

/** The result of assessing one requirement of a standard. */
export type ClauseStatus = "Met" | "Partly met" | "Not met" | "Not applicable";

/** The assessment of one requirement, laid over the opening status the standard was loaded with. */
export interface ClauseAssessment {
  standardId: string;
  /** Clause reference within the standard, e.g. "8.5" */
  ref: string;
  status: ClauseStatus;
  /** Where the evidence is kept. Required when the requirement is met or partly met. */
  evidenceRef: string;
  note: string;
  assessedBy: string;
  /** Local date and time, YYYY-MM-DDTHH:mm */
  assessedAt: string;
  /** YYYY-MM-DD */
  nextReview: string;
  /** The corrective action raised for this gap. */
  actionId?: string;
  /** Loaded with the demonstration data, not entered by a user. */
  sample?: boolean;
  history: ChangeEntry[];
}

export type GovEventKind =
  | "Risk Committee meeting" | "Champions meeting" | "Champion reports" | "Consolidated report" | "Programme indicators"
  // Activities of the annual programme plan
  | "Management review" | "Training or awareness" | "Register and analysis review" | "Exercise or drill" | "Audit or inspection" | "Programme activity";
/** Overdue is never stored: it is worked out from the due date. */
export type GovEventStatus = "Planned" | "Held" | "Overdue";

/** One item of the governance calendar: a meeting or a report that the framework requires. */
export interface GovEvent {
  id: string;
  kind: GovEventKind;
  title: string;
  /** YYYY-MM-DD */
  due: string;
  /** Filled in once the meeting was held or the report delivered. */
  held?: { date: string; attendees: string; decisions: string; recordedBy: string; recordedAt: string };
  sample?: boolean;
  history: ChangeEntry[];
}

export type GovDecisionStatus = "Open" | "In progress" | "Completed" | "Withdrawn";

/** A decision of the Risk Committee or a governance meeting, followed until it is done. */
export interface GovDecision {
  id: string;
  /** Date the decision was taken, YYYY-MM-DD */
  date: string;
  decision: string;
  owner: string;
  due: string;
  /** The record it concerns, as free text: a risk, a policy, a meeting. */
  linked: string;
  status: GovDecisionStatus;
  /** The corrective action raised to follow it up. */
  actionId?: string;
  sample?: boolean;
  history: ChangeEntry[];
}

/** One management review: what was considered and what was decided. */
export interface ManagementReview {
  id: string;
  /** Date of the review, YYYY-MM-DD */
  date: string;
  /** The period it covers, e.g. "January to June 2026" */
  period: string;
  inputs: string;
  outputs: string;
  recordedBy: string;
  sample?: boolean;
  history: ChangeEntry[];
}
