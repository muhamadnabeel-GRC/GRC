/**
 * The risk workflow: who may do what to a risk, and what each step changes.
 *
 * A risk is raised and confirmed (Department Head, then Risk Specialist) before
 * it enters the register. Its assessment is worked on as a copy and only
 * becomes official when the Specialist releases it. On release the residual
 * level is compared with the appetite limit: a risk above it needs an approved
 * mitigation plan within the time allowed, or an approved acceptance. Every
 * step adds a dated line to the risk's history.
 *
 * Pure rules, no screen or storage code: the store applies them and the
 * screens ask `allowed()` which buttons to show.
 */
import { evidenceProblem } from "@/lib/incidents";
import { NO_CONTROL_RATING, RESIDUAL_RISK_LEVEL, averageControlRating, matrixRating, residualLevel, riskFinal, riskInherent, riskResidual } from "@/lib/methodology";
import { completeRisk, nextControlRef, nextRiskId, nextRiskRef, nextTreatmentRef } from "@/lib/riskRegister";
import { categoryGroup } from "@/lib/riskTaxonomy";
import { addMonths, daysBetween, isAboveAppetite } from "@/lib/settings";
import type {
  AcceptanceStatus, AssessmentCopy, AssessmentVersion, ChangeEntry, GrcSettings, PlanStatus, ResidualClass, Risk, RiskControl, RiskStage,
  RiskTier, RiskTreatment, RiskWorkflow, Role, TreatmentEffectiveness, TreatmentStatus,
} from "@/types/domain";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

export interface Ctx {
  /** Local date and time, YYYY-MM-DDTHH:mm */
  now: string;
  settings: GrcSettings;
}

export type Result = { ok: true; risk: Risk } | { ok: false; error: string };

/* ─────────────────────────── Roles ─────────────────────────── */

export const isSpecialist = (a: Actor) => a.role === "GRC Administrator";
export const isCommittee = (a: Actor) => a.role === "Risk Committee";
export const isHeadOf = (a: Actor, r: Pick<Risk, "dept">) => a.role === "Department Head" && a.dept === r.dept;
export const isChampionOf = (a: Actor, r: Pick<Risk, "dept">) => a.role === "Risk / BCM Champion" && a.dept === r.dept;
/** People who prepare a department's risk work: its Champion and its Head, and the Specialist for any department. */
const prepares = (a: Actor, r: Pick<Risk, "dept">) => isChampionOf(a, r) || isHeadOf(a, r) || isSpecialist(a);

/* ─────────────────────────── Reading a record ─────────────────────────── */

const LEGACY_RELEASE = "Carried over from the previous register";

/**
 * The workflow record of a risk. Risks saved before the workflow existed (and
 * risks raised by other modules) have none, so one is read from their status.
 */
export const wfOf = (r: Risk, s?: GrcSettings): RiskWorkflow => {
  if (r.wf) return r.wf;
  const base = { raisedBy: r.owner || "—", raisedAt: "", review: { due: /^\d{4}-\d{2}-\d{2}$/.test(r.review) ? r.review : undefined }, history: [] as ChangeEntry[] };
  const notStarted = { status: "Not started" as const, versions: [] as AssessmentVersion[] };
  const none = { status: "Not required" as PlanStatus };
  switch (r.lifecycle) {
    case "Draft": return { ...base, stage: "Draft", assessment: notStarted, plan: none };
    case "Returned": return { ...base, stage: "Returned", assessment: notStarted, plan: none };
    case "Submitted": return { ...base, stage: "With Department Head", submittedBy: base.raisedBy, assessment: notStarted, plan: none };
    case "Under Review": return { ...base, stage: "With Risk Specialist", submittedBy: base.raisedBy, assessment: notStarted, plan: none };
    case "Rejected": return { ...base, stage: "Rejected", assessment: notStarted, plan: none };
    case "Closed": return { ...base, stage: "Retired", assessment: notStarted, plan: none };
    case "Approved":
      // Confirmed and in the department's list, but its assessment has not been released yet.
      return { ...base, stage: "Registered", assessment: { status: "Draft", versions: [], pending: { L: r.L, I: r.I, rationale: "", controls: r.controls ?? [], by: r.owner, at: "", trigger: "First assessment" } }, plan: none };
  }
  const residual = riskResidual(r);
  const limit = s?.appetiteLimit ?? "Periodic Monitoring";
  const above = isAboveAppetite(residual, { appetiteLimit: limit });
  const v1: AssessmentVersion = {
    version: 1, L: r.L, I: r.I, ctrl: r.ctrl, controlCount: (r.controls ?? []).length, inherent: riskInherent(r), residual, aboveAppetite: above, appetiteLimit: limit,
    rationale: "", trigger: "Register review", preparedBy: r.owner, approvedBy: LEGACY_RELEASE, releasedBy: LEGACY_RELEASE, releasedAt: "",
  };
  const ts = r.treatments ?? [];
  const starts = ts.map((t) => t.start).filter(Boolean).sort();
  const aboveSince = above ? starts[0] || undefined : undefined;
  const plan: PlanStatus = !above
    ? (ts.length ? "Approved" : "Not required")
    : !ts.length ? "Required" : ts.every((t) => t.approval === "Approved") ? (ts.every((t) => t.status === "Completed") ? "Completed" : "Approved") : "Draft";
  return {
    ...base, stage: "Registered", assessment: { status: "Released", versions: [v1] }, plan: { status: plan },
    aboveSince, treatmentDue: aboveSince && s ? addMonths(aboveSince, s.treatmentMonths) : undefined,
  };
};

/** True once the Specialist has approved the risk into the register. */
export const isRegistered = (r: Risk) => wfOf(r).stage === "Registered";
/** True when the risk has a released assessment: only these count in the official register, dashboards and reports. */
export const inRegister = (r: Risk) => {
  const w = wfOf(r);
  return w.stage === "Registered" && w.assessment.versions.length > 0;
};
export const officialRisks = (risks: Risk[]) => risks.filter(inRegister);

/** The risk as it is being worked on: the assessment copy laid over the official values. */
export const workingRisk = (r: Risk): Risk => {
  const p = wfOf(r).assessment.pending;
  if (!p) return r;
  return { ...r, L: p.L || r.L, I: p.I || r.I, controls: p.controls, ctrl: averageControlRating(p.controls.map((c) => c.rating)) ?? NO_CONTROL_RATING };
};

export const currentVersion = (r: Risk): AssessmentVersion | null => {
  const v = wfOf(r).assessment.versions;
  return v.length ? v[v.length - 1] : null;
};

/** Status shown across the system for a risk with a workflow record. */
export const lifecycleOf = (r: Risk, today: string): string => {
  if (!r.wf) return r.lifecycle;
  const w = r.wf;
  switch (w.stage) {
    case "Draft": return "Draft";
    case "Returned": return "Returned";
    case "With Department Head": return "Submitted";
    case "With Risk Specialist": case "With Risk Committee": return "Under Review";
    case "Rejected": return "Rejected";
    case "Retired": return "Closed";
  }
  if (!w.assessment.versions.length) return "Approved";
  if (w.acceptance?.status === "Approved" && w.acceptance.expiry >= today) return "Accepted";
  if (w.plan.status === "Approved") return "Treatment In Progress";
  return "Monitoring";
};

/* ─────────────────────────── Appetite ─────────────────────────── */

export type AppetiteCode = "not-assessed" | "within" | "no-plan" | "plan-in-approval" | "treating" | "overdue" | "treated" | "accepted" | "acceptance-pending" | "acceptance-expired";

export interface AppetiteState {
  code: AppetiteCode;
  above: boolean;
  /** Short label for a pill: "Above appetite" */
  label: string;
  /** What that means for this risk right now */
  detail: string;
  tone: "ok" | "warn" | "bad" | "muted";
  /** Treatment deadline in force (an approved extension replaces the original) */
  due?: string;
  originalDue?: string;
  /** Something must be done now (no plan, overdue, expired) */
  actionNeeded: boolean;
}

/** The treatment deadline in force: the original, or the approved extension. */
export const effectiveDue = (w: RiskWorkflow): string | undefined => (w.extension?.status === "Approved" ? w.extension.newDate : w.treatmentDue);

export const acceptanceActive = (w: RiskWorkflow, today: string) => w.acceptance?.status === "Approved" && w.acceptance.expiry >= today;

/** Compares the released residual level with the appetite limit and says what follows from it. */
export const appetiteOf = (r: Risk, s: GrcSettings, today: string): AppetiteState => {
  const w = wfOf(r, s);
  if (w.stage !== "Registered" || !w.assessment.versions.length) return { code: "not-assessed", above: false, label: "Not assessed yet", detail: "The appetite check runs when the first assessment is released.", tone: "muted", actionNeeded: false };
  const residual = riskResidual(r);
  if (!isAboveAppetite(residual, s)) return { code: "within", above: false, label: "Within appetite", detail: `${residual} is within the appetite limit (${s.appetiteLimit}). Monitoring only.`, tone: "ok", actionNeeded: false };
  const due = effectiveDue(w), originalDue = w.treatmentDue;
  const a = w.acceptance;
  const base = { above: true, due, originalDue };
  if (a?.status === "Approved") {
    if (a.expiry >= today) return { ...base, code: "accepted", label: "Above appetite · accepted", detail: `Accepted by ${a.decidedBy} until ${a.expiry}. The rating and the flag stay visible.`, tone: "warn", actionNeeded: false };
    if (w.plan.status !== "Approved" && w.plan.status !== "Completed") return { ...base, code: "acceptance-expired", label: "Above appetite · acceptance expired", detail: `The acceptance ended on ${a.expiry}. A mitigation plan or a new acceptance is required.`, tone: "bad", actionNeeded: true };
  }
  if (a && (a.status === "With Department Head" || a.status === "With Risk Committee")) return { ...base, code: "acceptance-pending", label: "Above appetite · acceptance requested", detail: `Acceptance is ${a.status.toLowerCase()}. Mitigation stays required until it is approved.`, tone: "bad", actionNeeded: true };
  const ts = r.treatments ?? [];
  if (w.plan.status === "Completed") return { ...base, code: "treated", label: "Above appetite · treatment completed", detail: "All actions are completed. The residual level changes only when a new assessment is released.", tone: "warn", actionNeeded: true };
  if (w.plan.status === "Approved") {
    const open = ts.some((t) => t.status !== "Completed");
    if (open && due && due < today) return { ...base, code: "overdue", label: "Above appetite · treatment overdue", detail: `Treatment was due by ${due}. Ask for an extension or complete the actions.`, tone: "bad", actionNeeded: true };
    return { ...base, code: "treating", label: "Above appetite · being treated", detail: due ? `Approved plan in progress, due by ${due}.` : "Approved plan in progress.", tone: "warn", actionNeeded: false };
  }
  if (w.plan.status === "With Department Head" || w.plan.status === "With Risk Specialist" || w.plan.status === "With Risk Committee") return { ...base, code: "plan-in-approval", label: "Above appetite · plan awaiting approval", detail: `The mitigation plan is ${w.plan.status.toLowerCase()}.`, tone: "bad", actionNeeded: true };
  return { ...base, code: "no-plan", label: "Above appetite · no approved plan", detail: due ? `A mitigation plan or an approved acceptance is required. Treatment is due by ${due}.` : "A mitigation plan or an approved acceptance is required.", tone: "bad", actionNeeded: true };
};

/** True when the category can never be accepted above appetite (for example Compliance). */
export const acceptanceBarred = (r: Pick<Risk, "category">, s: GrcSettings) => s.noAcceptanceGroups.includes(categoryGroup(r.category));

/** Who decides an acceptance: the Department Head, and the Risk Committee as well at the highest level. */
export const acceptanceRoute = (residual: ResidualClass): string[] => (residual === "Active Management" ? ["Department Head", "Risk Committee"] : ["Department Head"]);
/** Who approves a mitigation plan. */
export const planRoute = (residual: ResidualClass): string[] => (residual === "Active Management" ? ["Department Head", "Risk Specialist", "Risk Committee"] : ["Department Head", "Risk Specialist"]);

/** When the review is due and whether it is late. */
export const reviewOf = (r: Risk, today: string): { due?: string; overdue: boolean; trigger?: string; dueInDays?: number } => {
  const w = wfOf(r);
  const due = w.review.due;
  return { due, trigger: w.review.trigger, overdue: !!due && due < today && w.stage === "Registered", dueInDays: due ? daysBetween(today, due) : undefined };
};

/* ─────────────────────────── Commands ─────────────────────────── */

export type IdentityPatch = Partial<Pick<Risk, "title" | "statement" | "cause" | "event" | "impact" | "section" | "process" | "category" | "owner" | "tier">>;

export interface AcceptanceInput {
  justification: string;
  alternatives: string;
  compensating: string;
  consequences: string;
  indicators: string;
  expiry: string;
}

export type Command =
  /* identification */
  | { type: "edit"; patch: IdentityPatch }
  | { type: "submit" }
  | { type: "withdraw" }
  | { type: "confirm"; note?: string }
  | { type: "register"; note?: string }
  | { type: "endorse"; note?: string }
  | { type: "return"; reason: string }
  | { type: "reject"; reason: string }
  /* assessment */
  | { type: "score"; L: number; I: number; rationale: string }
  | { type: "saveControl"; control: RiskControl }
  | { type: "removeControl"; ref: string }
  | { type: "submitAssessment" }
  | { type: "approveAssessment"; note?: string }
  | { type: "releaseAssessment"; note?: string }
  | { type: "returnAssessment"; reason: string }
  | { type: "discardAssessment" }
  /* treatment */
  | { type: "strategy"; treatment: string }
  | { type: "saveTreatment"; treatment: RiskTreatment; files?: { name: string; sizeKb: number }[] }
  /** Add supporting documents or evidence to an action, at any stage of the plan. */
  | { type: "attachEvidence"; ref: string; files: { name: string; sizeKb: number }[]; note?: string }
  | { type: "removeTreatment"; ref: string }
  | { type: "submitPlan" }
  | { type: "approvePlan"; note?: string }
  | { type: "returnPlan"; reason: string }
  | { type: "revisePlan"; reason: string }
  | { type: "progress"; ref: string; status: TreatmentStatus; completion: number; remarks?: string; evidence?: string; files?: { name: string; sizeKb: number }[] }
  | { type: "effectiveness"; ref: string; effectiveness: TreatmentEffectiveness; rating: number | null }
  | { type: "closePlan"; note?: string }
  | { type: "requestExtension"; newDate: string; reason: string }
  | { type: "decideExtension"; approve: boolean; note: string }
  /* acceptance */
  | ({ type: "requestAcceptance" } & AcceptanceInput)
  | { type: "acknowledgeAcceptance"; acknowledged: boolean; note?: string }
  | { type: "decideAcceptance"; approve: boolean; note: string }
  | { type: "withdrawAcceptance"; reason: string }
  /* review and retirement */
  | { type: "review"; outcome: "No change" | "Reassess"; note: string }
  | { type: "triggerReview"; trigger: string; ref?: string }
  | { type: "proposeRetire"; reason: string }
  | { type: "retire"; approve: boolean; note: string };

export type CommandType = Command["type"];

const IN_APPROVAL: RiskStage[] = ["With Department Head", "With Risk Specialist", "With Risk Committee"];
const PLAN_OPEN: PlanStatus[] = ["Not required", "Required", "Draft", "Returned"];
const PLAN_IN_APPROVAL: PlanStatus[] = ["With Department Head", "With Risk Specialist", "With Risk Committee"];

/** The commands this person may use on this risk right now. Screens show a button only when its command is here. */
export const allowed = (r: Risk, a: Actor, s: GrcSettings, today: string): Set<CommandType> => {
  const w = wfOf(r, s);
  const out = new Set<CommandType>();
  const head = isHeadOf(a, r), spec = isSpecialist(a), committee = isCommittee(a), prep = prepares(a, r);
  const mine = w.raisedBy === a.name;

  /* identification */
  if (w.stage === "Draft" || w.stage === "Returned") {
    if (mine || prep) { out.add("edit"); out.add("submit"); }
    return out;
  }
  if (IN_APPROVAL.includes(w.stage)) {
    if ((mine || w.submittedBy === a.name) && w.stage === "With Department Head") out.add("withdraw");
    if (w.stage === "With Department Head" && head) { out.add("confirm"); out.add("return"); out.add("reject"); }
    if (w.stage === "With Risk Specialist" && spec) { out.add("register"); out.add("return"); out.add("reject"); out.add("edit"); }
    if (w.stage === "With Risk Committee" && committee) { out.add("endorse"); out.add("return"); }
    return out;
  }
  if (w.stage !== "Registered") return out;

  /* assessment */
  const as = w.assessment.status;
  if (["Not started", "Draft", "Returned", "Released"].includes(as) && prep) { out.add("score"); out.add("saveControl"); out.add("removeControl"); }
  if ((as === "Draft" || as === "Returned") && w.assessment.pending && prep) { out.add("submitAssessment"); if (w.assessment.versions.length) out.add("discardAssessment"); }
  if (as === "With Department Head" && head) { out.add("approveAssessment"); out.add("returnAssessment"); }
  if (as === "With Risk Specialist" && spec) { out.add("releaseAssessment"); out.add("returnAssessment"); }

  if (!w.assessment.versions.length) return out;

  /* treatment */
  const ps = w.plan.status;
  const ap = appetiteOf(r, s, today);
  if ((r.treatments ?? []).length && (prep || (r.treatments ?? []).some((t) => t.owner === a.name))) out.add("attachEvidence");
  if (PLAN_OPEN.includes(ps) && prep) { out.add("strategy"); out.add("saveTreatment"); out.add("removeTreatment"); if ((r.treatments ?? []).length && ps !== "Not required") out.add("submitPlan"); }
  if (ps === "Not required" && prep && (r.treatments ?? []).some((t) => t.approval !== "Approved")) out.add("submitPlan");
  if (ps === "With Department Head" && head) { out.add("approvePlan"); out.add("returnPlan"); }
  if (ps === "With Risk Specialist" && spec) { out.add("approvePlan"); out.add("returnPlan"); }
  if (ps === "With Risk Committee" && committee) { out.add("approvePlan"); out.add("returnPlan"); }
  if (ps === "Approved") {
    if (prep) out.add("revisePlan");
    if (prep || (r.treatments ?? []).some((t) => t.owner === a.name)) out.add("progress");
    if (head) out.add("effectiveness");
    if (spec && (r.treatments ?? []).length > 0 && (r.treatments ?? []).every((t) => t.status === "Completed" && t.effectiveness !== "Not assessed")) out.add("closePlan");
  }
  if (ps === "Completed" && head) out.add("effectiveness");
  if (ap.above && w.treatmentDue && w.extension?.status !== "Requested" && (head || isChampionOf(a, r))) out.add("requestExtension");
  if (w.extension?.status === "Requested" && committee) out.add("decideExtension");

  /* acceptance */
  const acc = w.acceptance;
  const accOpen = acc && (acc.status === "With Department Head" || acc.status === "With Risk Committee");
  if (ap.above && !accOpen && !acceptanceActive(w, today) && !acceptanceBarred(r, s) && (head || isChampionOf(a, r))) out.add("requestAcceptance");
  if (acc?.status === "With Department Head" && head) out.add("acknowledgeAcceptance");
  if (acc?.status === "With Risk Committee" && committee) out.add("decideAcceptance");
  if (acc && (accOpen || acceptanceActive(w, today)) && (head || spec)) out.add("withdrawAcceptance");

  /* review and retirement */
  if (prep && as !== "With Department Head" && as !== "With Risk Specialist") out.add("review");
  if (spec) out.add("triggerReview");
  if (head && !w.retire) out.add("proposeRetire");
  if (spec && w.retire) out.add("retire");
  return out;
};

/* ─────────────────────────── Applying a command ─────────────────────────── */

const fail = (error: string): Result => ({ ok: false, error });
const need = (v: string | undefined, what: string): string | null => (v && v.trim() ? null : `${what} is required.`);
const date = (now: string) => now.slice(0, 10);
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

const entry = (a: Actor, c: Ctx, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: c.now, by: a.name, role: a.title, action, ...extra });

/** Saves the workflow back onto the risk with a history line and the status the rest of the system reads. */
const done = (r: Risk, w: RiskWorkflow, h: ChangeEntry, c: Ctx, patch: Partial<Risk> = {}): Result => {
  const risk: Risk = { ...r, ...patch, wf: { ...w, history: [...w.history, h] } };
  return { ok: true, risk: { ...risk, lifecycle: lifecycleOf(risk, date(c.now)), review: risk.wf!.review.due ?? risk.review } };
};

const diff = (before: Record<string, unknown>, after: Record<string, unknown>, labels: Record<string, string>) =>
  Object.keys(labels)
    .filter((k) => after[k] !== undefined && String(after[k] ?? "") !== String(before[k] ?? ""))
    .map((k) => ({ field: labels[k], before: String(before[k] ?? "—") || "—", after: String(after[k] ?? "—") || "—" }));

const ID_LABELS: Record<string, string> = { title: "Title", statement: "Description", cause: "Cause", event: "Event", impact: "Impact", section: "Section", process: "Process", category: "Category", owner: "Risk owner", tier: "Tier" };
const TREATMENT_LABELS: Record<string, string> = { name: "Name", description: "Description", owner: "Owner", start: "Start", end: "End", cost: "Cost", rating: "Target rating" };

/** What is missing before a risk can be sent for confirmation. */
export const identificationGaps = (r: Pick<Risk, "title" | "statement" | "category" | "section" | "owner" | "event">): string[] => {
  const gaps: string[] = [];
  if (!r.title?.trim() || r.title.trim().length < 5) gaps.push("a clear title");
  if (!(r.event?.trim() || (r.statement?.trim().length ?? 0) > 20)) gaps.push("what could happen (the event)");
  if (!r.category) gaps.push("a risk category");
  if (!r.section || r.section === "—") gaps.push("the section");
  if (!r.owner?.trim() || r.owner === "To be assigned") gaps.push("a risk owner");
  return gaps;
};

/** What is missing before an assessment can be sent for approval. */
export const assessmentGaps = (p: AssessmentCopy | undefined): string[] => {
  if (!p) return ["impact and likelihood"];
  const gaps: string[] = [];
  if (!(p.I >= 1 && p.I <= 5)) gaps.push("the inherent impact");
  if (!(p.L >= 1 && p.L <= 5)) gaps.push("the inherent likelihood");
  if (p.rationale.trim().length < 10) gaps.push("the reasons for the two scores");
  if (p.controls.some((c) => !(c.rating >= 1 && c.rating <= 10))) gaps.push("a rating for every control");
  return gaps;
};

/** What is missing before a mitigation plan can be sent for approval. */
export const planGaps = (r: Risk, w: RiskWorkflow): string[] => {
  const ts = r.treatments ?? [];
  const gaps: string[] = [];
  if (!ts.length) return ["at least one action"];
  const due = effectiveDue(w);
  for (const t of ts) {
    if (!t.description.trim()) gaps.push(`${t.ref}: what will be done`);
    if (!t.owner.trim() || t.owner === "To be assigned") gaps.push(`${t.ref}: an owner`);
    if (!isDate(t.end)) gaps.push(`${t.ref}: an end date`);
    else if (due && t.end > due && t.status !== "Completed") gaps.push(`${t.ref}: an end date on or before ${due} (or an approved extension)`);
    if (isDate(t.start) && isDate(t.end) && t.start > t.end) gaps.push(`${t.ref}: an end date after its start date`);
  }
  return gaps;
};

const snapshot = (r: Risk, w: RiskWorkflow, p: AssessmentCopy, a: Actor, c: Ctx): { version: AssessmentVersion; risk: Partial<Risk> } => {
  const ctrl = averageControlRating(p.controls.map((x) => x.rating)) ?? NO_CONTROL_RATING;
  const inherent = matrixRating(p.L, p.I);
  const residual = residualLevel(inherent, ctrl);
  return {
    version: {
      version: w.assessment.versions.length + 1, L: p.L, I: p.I, ctrl, controlCount: p.controls.length, inherent, residual,
      aboveAppetite: isAboveAppetite(residual, c.settings), appetiteLimit: c.settings.appetiteLimit, rationale: p.rationale, trigger: p.trigger,
      preparedBy: w.assessment.submittedBy ?? p.by, approvedBy: w.assessment.approvedBy ?? "—", releasedBy: a.name, releasedAt: c.now,
    },
    risk: { L: p.L, I: p.I, controls: p.controls, ctrl },
  };
};

const openCopy = (r: Risk, w: RiskWorkflow, a: Actor, c: Ctx): AssessmentCopy =>
  w.assessment.pending ?? {
    L: w.assessment.versions.length ? r.L : 0, I: w.assessment.versions.length ? r.I : 0, rationale: "", controls: r.controls ?? [], by: a.name, at: c.now,
    trigger: w.assessment.versions.length ? (w.review.trigger ?? "Reassessment") : "First assessment",
  };

/** Applies one command as one person. Nothing changes when it is refused. */
/** Checks new evidence files against the ones already on an action. Returns the problem, or the files stamped with who, when and the completion. */
const stampFiles = (t: Pick<RiskTreatment, "evidenceFiles" | "completion"> | undefined, added: { name: string; sizeKb: number }[], a: Actor, c: Ctx, completion = t?.completion ?? 0): { error: string } | { files: NonNullable<RiskTreatment["evidenceFiles"]> } => {
  const kept = t?.evidenceFiles ?? [];
  for (const f of added) { const problem = evidenceProblem(f.name, f.sizeKb); if (problem) return { error: problem }; }
  const repeat = added.find((f, i) => kept.some((k) => k.name === f.name) || added.findIndex((x) => x.name === f.name) !== i);
  if (repeat) return { error: `A file called “${repeat.name}” is already on this action. Rename the new one so both can be told apart.` };
  return { files: added.map((f) => ({ name: f.name, sizeKb: f.sizeKb, by: a.name, at: c.now, completion })) };
};
const filesChange = (kept: number, added: { name: string }[]) => ({ field: added.length === 1 ? "Evidence file added" : "Evidence files added", before: kept ? `${kept} on file` : "—", after: added.map((f) => f.name).join(", ") });

export const apply = (r: Risk, cmd: Command, a: Actor, c: Ctx): Result => {
  const today = date(c.now);
  const s = c.settings;
  if (!allowed(r, a, s, today).has(cmd.type)) return fail("You cannot do that at this stage. Check who the risk is with.");
  const w = wfOf(r, s);
  const residual = riskResidual(r);

  switch (cmd.type) {
    /* ───── identification ───── */
    case "edit": {
      const changes = diff(r as unknown as Record<string, unknown>, cmd.patch as Record<string, unknown>, ID_LABELS);
      if (!changes.length) return fail("Nothing was changed.");
      return done(r, w, entry(a, c, "Details changed", { changes }), c, cmd.patch);
    }
    case "submit": {
      const gaps = identificationGaps(r);
      if (gaps.length) return fail(`Before sending, add ${gaps.join(", ")}.`);
      // A Department Head who raises a risk has already confirmed it; it goes straight to the Specialist.
      const direct = isHeadOf(a, r);
      const to: RiskStage = direct ? "With Risk Specialist" : "With Department Head";
      return done(r, { ...w, stage: to, submittedBy: a.name, submittedAt: c.now, confirmedBy: direct ? a.name : undefined }, entry(a, c, direct ? "Raised and confirmed; sent to the Risk Specialist" : "Sent to the Department Head for confirmation", { from: w.stage, to }), c);
    }
    case "withdraw":
      return done(r, { ...w, stage: "Draft", submittedBy: undefined }, entry(a, c, "Taken back to edit", { from: w.stage, to: "Draft" }), c);
    case "confirm":
      if (w.submittedBy === a.name) return fail("You sent this risk yourself, so someone else has to confirm it.");
      return done(r, { ...w, stage: "With Risk Specialist", confirmedBy: a.name }, entry(a, c, "Confirmed by the Department Head", { from: w.stage, to: "With Risk Specialist", reason: cmd.note?.trim() || undefined }), c);
    case "register": {
      if (w.submittedBy === a.name && w.confirmedBy === a.name) return fail("You raised and confirmed this risk yourself, so someone else has to approve it.");
      if (r.tier === 1) return done(r, { ...w, stage: "With Risk Committee" }, entry(a, c, "Approved by the Risk Specialist; sent to the Risk Committee to endorse as a Tier 1 risk", { from: w.stage, to: "With Risk Committee", reason: cmd.note?.trim() || undefined }), c);
      return done(r, { ...w, stage: "Registered", review: { ...w.review, trigger: "First assessment" } }, entry(a, c, "Approved into the register. Assessment is due", { from: w.stage, to: "Registered", reason: cmd.note?.trim() || undefined }), c);
    }
    case "endorse":
      return done(r, { ...w, stage: "Registered", review: { ...w.review, trigger: "First assessment" } }, entry(a, c, "Endorsed as a Tier 1 risk by the Risk Committee. Assessment is due", { from: w.stage, to: "Registered", reason: cmd.note?.trim() || undefined }), c);
    case "return": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(r, { ...w, stage: "Returned", confirmedBy: undefined }, entry(a, c, "Sent back for changes", { from: w.stage, to: "Returned", reason: cmd.reason.trim() }), c);
    }
    case "reject": {
      const e = need(cmd.reason, "A reason for not accepting the risk");
      if (e) return fail(e);
      return done(r, { ...w, stage: "Rejected" }, entry(a, c, "Not accepted into the register", { from: w.stage, to: "Rejected", reason: cmd.reason.trim() }), c);
    }

    /* ───── assessment ───── */
    case "score": {
      if (![1, 2, 3, 4, 5].includes(cmd.L) || ![1, 2, 3, 4, 5].includes(cmd.I)) return fail("Choose an impact and a likelihood from 1 to 5.");
      const p = openCopy(r, w, a, c);
      const changes = diff({ I: p.I || "—", L: p.L || "—", rationale: p.rationale }, { I: cmd.I, L: cmd.L, rationale: cmd.rationale.trim() }, { I: "Inherent impact", L: "Inherent likelihood", rationale: "Reasons" });
      if (!changes.length && w.assessment.pending) return fail("Nothing was changed.");
      const pending = { ...p, L: cmd.L, I: cmd.I, rationale: cmd.rationale.trim(), by: a.name, at: c.now };
      return done(r, { ...w, assessment: { ...w.assessment, status: w.assessment.status === "Returned" ? "Returned" : "Draft", pending } }, entry(a, c, w.assessment.pending ? "Assessment draft changed" : `Assessment opened (${p.trigger})`, { changes }), c);
    }
    case "saveControl": {
      if (!cmd.control.name.trim()) return fail("Give the control a name.");
      if (!(cmd.control.rating >= 1 && cmd.control.rating <= 10)) return fail("Rate the control from 1 (strongest) to 10 (weakest).");
      const p = openCopy(r, w, a, c);
      const exists = !!cmd.control.ref && p.controls.some((x) => x.ref === cmd.control.ref);
      const before = p.controls.find((x) => x.ref === cmd.control.ref);
      const control = exists ? cmd.control : { ...cmd.control, ref: nextControlRef({ ref: r.ref, controls: p.controls }) };
      const controls = exists ? p.controls.map((x) => (x.ref === control.ref ? control : x)) : [...p.controls, control];
      const changes = exists && before
        ? diff(before as unknown as Record<string, unknown>, control as unknown as Record<string, unknown>, { name: "Name", description: "Description", type: "Type", automation: "Automation", frequency: "Frequency", rating: "Rating", owner: "Owner" })
        : [{ field: "Control added", before: "—", after: `${control.ref} ${control.name} (rating ${control.rating})` }];
      return done(r, { ...w, assessment: { ...w.assessment, status: w.assessment.status === "Returned" ? "Returned" : "Draft", pending: { ...p, controls, by: a.name, at: c.now } } }, entry(a, c, exists ? `Control ${control.ref} changed in the assessment draft` : `Control ${control.ref} added to the assessment draft`, { changes }), c);
    }
    case "removeControl": {
      const p = openCopy(r, w, a, c);
      const gone = p.controls.find((x) => x.ref === cmd.ref);
      if (!gone) return fail("That control is not on this risk.");
      return done(r, { ...w, assessment: { ...w.assessment, status: w.assessment.status === "Returned" ? "Returned" : "Draft", pending: { ...p, controls: p.controls.filter((x) => x.ref !== cmd.ref), by: a.name, at: c.now } } }, entry(a, c, `Control ${cmd.ref} removed from the assessment draft`, { changes: [{ field: "Control removed", before: `${gone.ref} ${gone.name} (rating ${gone.rating})`, after: "—" }] }), c);
    }
    case "submitAssessment": {
      const gaps = assessmentGaps(w.assessment.pending);
      if (gaps.length) return fail(`Before sending, add ${gaps.join(", ")}.`);
      const direct = isHeadOf(a, r);
      const to = direct ? "With Risk Specialist" : "With Department Head";
      return done(r, { ...w, assessment: { ...w.assessment, status: to, submittedBy: a.name, approvedBy: direct ? a.name : undefined } }, entry(a, c, direct ? "Assessment prepared and approved by the Department Head; sent to the Risk Specialist" : "Assessment sent to the Department Head", { from: w.assessment.status, to }), c);
    }
    case "approveAssessment":
      if (w.assessment.submittedBy === a.name) return fail("You prepared this assessment, so someone else has to approve it.");
      return done(r, { ...w, assessment: { ...w.assessment, status: "With Risk Specialist", approvedBy: a.name } }, entry(a, c, "Assessment approved by the Department Head", { from: w.assessment.status, to: "With Risk Specialist", reason: cmd.note?.trim() || undefined }), c);
    case "returnAssessment": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(r, { ...w, assessment: { ...w.assessment, status: "Returned", approvedBy: undefined } }, entry(a, c, "Assessment sent back for changes", { from: w.assessment.status, to: "Returned", reason: cmd.reason.trim() }), c);
    }
    case "discardAssessment":
      return done(r, { ...w, assessment: { ...w.assessment, status: "Released", pending: undefined, submittedBy: undefined, approvedBy: undefined } }, entry(a, c, "Assessment draft discarded. The released assessment stands", { from: w.assessment.status, to: "Released" }), c);
    case "releaseAssessment": {
      const p = w.assessment.pending;
      const gaps = assessmentGaps(p);
      if (!p || gaps.length) return fail(`The assessment is incomplete: ${gaps.join(", ")}.`);
      if (w.assessment.submittedBy === a.name && w.assessment.approvedBy === a.name) return fail("You prepared and approved this assessment yourself, so someone else has to release it.");
      const prev = currentVersion(r);
      const { version, risk } = snapshot(r, w, p, a, c);
      const wasAbove = !!prev?.aboveAppetite;
      const nowAbove = version.aboveAppetite;
      const aboveSince = nowAbove ? (wasAbove && w.aboveSince ? w.aboveSince : today) : undefined;
      const treatmentDue = aboveSince ? (wasAbove && w.treatmentDue ? w.treatmentDue : addMonths(aboveSince, s.treatmentMonths)) : undefined;
      // A plan already approved stays approved; otherwise the appetite check decides whether one is required.
      const keepPlan = w.plan.status === "Approved" || PLAN_IN_APPROVAL.includes(w.plan.status) || w.plan.status === "Draft" || w.plan.status === "Returned";
      const planStatus: PlanStatus = nowAbove ? (keepPlan ? w.plan.status : "Required") : keepPlan && w.plan.status === "Approved" ? "Approved" : "Not required";
      const changes = [
        { field: "Inherent rating", before: prev ? `${prev.inherent} (impact ${prev.I}, likelihood ${prev.L})` : "—", after: `${version.inherent} (impact ${version.I}, likelihood ${version.L})` },
        { field: "Average control rating", before: prev ? String(prev.ctrl) : "—", after: String(version.ctrl) },
        { field: "Residual level", before: prev ? `${prev.residual} · ${RESIDUAL_RISK_LEVEL[prev.residual]}` : "—", after: `${version.residual} · ${RESIDUAL_RISK_LEVEL[version.residual]}` },
        { field: "Appetite check", before: prev ? (prev.aboveAppetite ? "Above appetite" : "Within appetite") : "—", after: nowAbove ? `Above appetite: plan or acceptance required by ${treatmentDue}` : "Within appetite" },
      ];
      const next: RiskWorkflow = {
        ...w,
        assessment: { status: "Released", versions: [...w.assessment.versions, version], pending: undefined, submittedBy: undefined, approvedBy: undefined },
        plan: { ...w.plan, status: planStatus },
        aboveSince, treatmentDue, extension: nowAbove ? w.extension : undefined,
        review: { last: today, due: addMonths(today, s.reviewMonths[version.residual]), trigger: undefined, ref: undefined },
      };
      return done(r, next, entry(a, c, `Assessment version ${version.version} released to the register`, { from: w.assessment.status, to: "Released", reason: cmd.note?.trim() || undefined, changes }), c, risk);
    }

    /* ───── treatment ───── */
    case "strategy": {
      if (!["Reduce", "Transfer", "Avoid"].includes(cmd.treatment)) return fail("Choose Reduce, Transfer or Avoid. Accepting a risk has its own approval.");
      if (cmd.treatment === r.treatment) return fail("Nothing was changed.");
      return done(r, w, entry(a, c, "Treatment decision changed", { changes: [{ field: "Treatment decision", before: r.treatment, after: cmd.treatment }] }), c, { treatment: cmd.treatment });
    }
    case "saveTreatment": {
      const t = cmd.treatment;
      if (!t.name.trim()) return fail("Give the action a name.");
      const list = r.treatments ?? [];
      const before = list.find((x) => x.ref === t.ref);
      // Approval, progress and effectiveness are set by their own steps, never typed in.
      const clean: RiskTreatment = before
        ? { ...before, name: t.name.trim(), description: t.description, owner: t.owner, start: t.start, end: t.end, cost: t.cost, rating: t.rating, remarks: t.remarks }
        : { ...t, name: t.name.trim(), ref: nextTreatmentRef(r), approval: "Proposed", status: "Planned", completion: 0, effectiveness: "Not assessed", evidence: undefined, evidenceFiles: undefined, completedAt: undefined, effectivenessBy: undefined };
      const added = cmd.files ?? [];
      const stamped = stampFiles(before, added, a, c);
      if ("error" in stamped) return fail(stamped.error);
      if (added.length) clean.evidenceFiles = [...(before?.evidenceFiles ?? []), ...stamped.files];
      const treatments = before ? list.map((x) => (x.ref === clean.ref ? clean : x)) : [...list, clean];
      const changes = before ? diff(before as unknown as Record<string, unknown>, clean as unknown as Record<string, unknown>, TREATMENT_LABELS) : [{ field: "Action added", before: "—", after: `${clean.ref} ${clean.name}` }];
      if (added.length) changes.push(filesChange(before?.evidenceFiles?.length ?? 0, added));
      if (before && !changes.length && (before.remarks ?? "") === (clean.remarks ?? "")) return fail("Nothing was changed.");
      const status: PlanStatus = w.plan.status === "Not required" || w.plan.status === "Required" ? (w.plan.status === "Required" ? "Draft" : "Not required") : w.plan.status;
      return done(r, { ...w, plan: { ...w.plan, status } }, entry(a, c, before ? `Action ${clean.ref} changed` : `Action ${clean.ref} added to the plan`, { changes }), c, { treatments, mitOwner: treatments[0]?.owner || r.mitOwner, treatment: r.treatment === "—" || r.treatment === "Accept" ? "Reduce" : r.treatment });
    }
    case "removeTreatment": {
      const gone = (r.treatments ?? []).find((x) => x.ref === cmd.ref);
      if (!gone) return fail("That action is not on this risk.");
      const treatments = (r.treatments ?? []).filter((x) => x.ref !== cmd.ref);
      const status: PlanStatus = !treatments.length && w.plan.status === "Draft" ? "Required" : w.plan.status;
      return done(r, { ...w, plan: { ...w.plan, status } }, entry(a, c, `Action ${cmd.ref} removed from the plan`, { changes: [{ field: "Action removed", before: `${gone.ref} ${gone.name}`, after: "—" }] }), c, { treatments });
    }
    case "submitPlan": {
      const gaps = planGaps(r, w);
      if (gaps.length) return fail(`Before sending, add ${gaps.join("; ")}.`);
      const direct = isHeadOf(a, r);
      const to: PlanStatus = direct ? "With Risk Specialist" : "With Department Head";
      const final = riskFinal(r);
      const note = isAboveAppetite(residual, s) && isAboveAppetite(final, s) ? `Projected level once complete: ${final}, still above appetite` : `Projected level once complete: ${final}`;
      return done(r, { ...w, plan: { status: to, submittedBy: a.name, headApprovedBy: direct ? a.name : undefined } }, entry(a, c, direct ? "Mitigation plan prepared and approved by the Department Head; sent to the Risk Specialist" : "Mitigation plan sent to the Department Head", { from: w.plan.status, to, reason: note }), c);
    }
    case "approvePlan": {
      const note = cmd.note?.trim() || undefined;
      if (w.plan.status === "With Department Head") {
        if (w.plan.submittedBy === a.name) return fail("You prepared this plan, so someone else has to approve it.");
        return done(r, { ...w, plan: { ...w.plan, status: "With Risk Specialist", headApprovedBy: a.name } }, entry(a, c, "Mitigation plan approved by the Department Head", { from: w.plan.status, to: "With Risk Specialist", reason: note }), c);
      }
      const approve = (by: string): Result => {
        const treatments = (r.treatments ?? []).map((t) => ({ ...t, approval: "Approved" as const }));
        return done(r, { ...w, plan: { ...w.plan, status: "Approved", approvedBy: a.name, approvedAt: c.now, specialistApprovedBy: w.plan.specialistApprovedBy ?? (isSpecialist(a) ? a.name : undefined) } }, entry(a, c, `Mitigation plan approved by the ${by}. Action owners can start`, { from: w.plan.status, to: "Approved", reason: note }), c, { treatments });
      };
      if (w.plan.status === "With Risk Specialist") {
        if (w.plan.submittedBy === a.name && w.plan.headApprovedBy === a.name) return fail("You prepared and approved this plan yourself, so someone else has to confirm it.");
        // The highest level also needs the Risk Committee.
        if (residual === "Active Management") return done(r, { ...w, plan: { ...w.plan, status: "With Risk Committee", specialistApprovedBy: a.name } }, entry(a, c, "Mitigation plan confirmed by the Risk Specialist; sent to the Risk Committee", { from: w.plan.status, to: "With Risk Committee", reason: note }), c);
        return approve("Risk Specialist");
      }
      return approve("Risk Committee");
    }
    case "returnPlan": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(r, { ...w, plan: { ...w.plan, status: "Returned", headApprovedBy: undefined, specialistApprovedBy: undefined } }, entry(a, c, "Mitigation plan sent back for changes", { from: w.plan.status, to: "Returned", reason: cmd.reason.trim() }), c);
    }
    case "revisePlan": {
      const e = need(cmd.reason, "A reason for changing an approved plan");
      if (e) return fail(e);
      return done(r, { ...w, plan: { status: "Draft" } }, entry(a, c, "Approved plan reopened for a material change. It needs approval again", { from: "Approved", to: "Draft", reason: cmd.reason.trim() }), c);
    }
    case "progress": {
      const t = (r.treatments ?? []).find((x) => x.ref === cmd.ref);
      if (!t) return fail("That action is not on this risk.");
      if (!prepares(a, r) && t.owner !== a.name) return fail("Only the action owner, the Champion or the Department Head can update this action.");
      const completing = cmd.status === "Completed";
      const evidence = (cmd.evidence ?? t.evidence ?? "").trim();
      const added = cmd.files ?? [];
      const kept = t.evidenceFiles ?? [];
      if (completing && !evidence && kept.length + added.length === 0) return fail("Add the evidence that shows the action is done before completing it: upload a file or write where the record is kept.");
      const completion = completing ? 100 : Math.min(99, Math.max(0, Math.round(cmd.completion) || 0));
      const stamped = stampFiles(t, added, a, c, completion);
      if ("error" in stamped) return fail(stamped.error);
      const evidenceFiles = added.length ? [...kept, ...stamped.files] : t.evidenceFiles;
      const next: RiskTreatment = { ...t, status: cmd.status, completion, remarks: cmd.remarks ?? t.remarks, evidence: evidence || undefined, evidenceFiles, completedAt: completing ? (t.completedAt ?? today) : undefined };
      const changes = diff(t as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>, { status: "Status", completion: "Completion %", evidence: "Evidence", remarks: "Remarks" });
      if (added.length) changes.push(filesChange(kept.length, added));
      if (!changes.length) return fail("Nothing was changed.");
      return done(r, w, entry(a, c, completing ? `Action ${t.ref} completed with evidence` : added.length ? `Progress updated on action ${t.ref}, with evidence` : `Progress updated on action ${t.ref}`, { changes }), c, { treatments: (r.treatments ?? []).map((x) => (x.ref === t.ref ? next : x)) });
    }
    case "attachEvidence": {
      const t = (r.treatments ?? []).find((x) => x.ref === cmd.ref);
      if (!t) return fail("That action is not on this risk.");
      if (!prepares(a, r) && t.owner !== a.name) return fail("Only the action owner, the Champion or the Department Head can add evidence to this action.");
      if (!cmd.files.length) return fail("Choose at least one file to attach.");
      const stamped = stampFiles(t, cmd.files, a, c);
      if ("error" in stamped) return fail(stamped.error);
      const next: RiskTreatment = { ...t, evidenceFiles: [...(t.evidenceFiles ?? []), ...stamped.files] };
      return done(r, w, entry(a, c, `Evidence attached to action ${t.ref}`, { changes: [filesChange(t.evidenceFiles?.length ?? 0, cmd.files)], reason: cmd.note?.trim() || undefined }), c, { treatments: (r.treatments ?? []).map((x) => (x.ref === t.ref ? next : x)) });
    }
    case "effectiveness": {
      const t = (r.treatments ?? []).find((x) => x.ref === cmd.ref);
      if (!t) return fail("That action is not on this risk.");
      if (t.status !== "Completed") return fail("Effectiveness is judged once the action is completed.");
      if (cmd.effectiveness === "Not assessed") return fail("Choose how effective the action has been.");
      if (cmd.rating !== null && !(cmd.rating >= 1 && cmd.rating <= 10)) return fail("Rate the control from 1 (strongest) to 10 (weakest).");
      const next: RiskTreatment = { ...t, effectiveness: cmd.effectiveness, rating: cmd.rating ?? t.rating, effectivenessBy: a.name };
      const changes = diff(t as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>, { effectiveness: "Effectiveness", rating: "Control rating" });
      return done(r, w, entry(a, c, `Effectiveness of action ${t.ref} reviewed by the Department Head`, { changes }), c, { treatments: (r.treatments ?? []).map((x) => (x.ref === t.ref ? next : x)) });
    }
    case "closePlan":
      // Completing actions never changes the rating by itself: a reassessment is opened instead.
      return done(r, { ...w, plan: { ...w.plan, status: "Completed" }, review: { ...w.review, due: today, trigger: "Treatment completed: reassess to confirm the residual level" } }, entry(a, c, "Treatment validated by the Risk Specialist. Reassessment is due to confirm the residual level", { from: "Approved", to: "Completed", reason: cmd.note?.trim() || undefined }), c);
    case "requestExtension": {
      const e = need(cmd.reason, "A reason for the extension");
      if (e) return fail(e);
      if (!isDate(cmd.newDate)) return fail("Choose the new date.");
      const due = effectiveDue(w);
      if (due && cmd.newDate <= due) return fail(`The new date has to be after the current deadline (${due}).`);
      return done(r, { ...w, extension: { status: "Requested", newDate: cmd.newDate, reason: cmd.reason.trim(), requestedBy: a.name, requestedAt: c.now } }, entry(a, c, "Extension requested from the Risk Committee", { changes: [{ field: "Treatment deadline", before: due ?? "—", after: `${cmd.newDate} (requested)` }], reason: cmd.reason.trim() }), c);
    }
    case "decideExtension": {
      const x = w.extension!;
      const e = need(cmd.note, "A note on the decision");
      if (e) return fail(e);
      const status = cmd.approve ? "Approved" as const : "Declined" as const;
      return done(r, { ...w, extension: { ...x, status, decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() } }, entry(a, c, cmd.approve ? "Extension approved by the Risk Committee" : "Extension declined by the Risk Committee", { changes: [{ field: "Treatment deadline", before: w.treatmentDue ?? "—", after: cmd.approve ? `${x.newDate} (original ${w.treatmentDue ?? "—"} kept on record)` : (w.treatmentDue ?? "—") }], reason: cmd.note.trim() }), c);
    }

    /* ───── acceptance ───── */
    case "requestAcceptance": {
      if (acceptanceBarred(r, s)) return fail("A compliance risk cannot be accepted above appetite. It has to be treated or escalated.");
      for (const [v, what] of [[cmd.justification, "Why the risk should be accepted"], [cmd.consequences, "What could happen while it is accepted"], [cmd.indicators, "What will be watched"]] as const) {
        const e = need(v, what);
        if (e) return fail(e);
      }
      if (!isDate(cmd.expiry) || cmd.expiry <= today) return fail("Choose a review date in the future.");
      const max = addMonths(today, s.acceptanceMaxMonths);
      if (cmd.expiry > max) return fail(`An acceptance can run for ${s.acceptanceMaxMonths} months at most (until ${max}).`);
      const past = w.acceptance ? [...(w.pastAcceptances ?? []), w.acceptance] : w.pastAcceptances;
      const acceptance = {
        status: "With Department Head" as AcceptanceStatus, residual, justification: cmd.justification.trim(), alternatives: cmd.alternatives.trim(), compensating: cmd.compensating.trim(),
        consequences: cmd.consequences.trim(), indicators: cmd.indicators.trim(), expiry: cmd.expiry, requestedBy: a.name, requestedAt: c.now,
      };
      return done(r, { ...w, acceptance, pastAcceptances: past }, entry(a, c, "Acceptance of the risk above appetite requested", { to: "With Department Head", reason: cmd.justification.trim() }), c);
    }
    case "acknowledgeAcceptance": {
      const acc = w.acceptance!;
      if (!cmd.acknowledged) return fail("Tick the acknowledgement: the Department Head accepts the exposure and takes responsibility for it.");
      const ack = { ...acc, acknowledgedBy: a.name, acknowledgedAt: c.now };
      if (acc.residual === "Active Management")
        return done(r, { ...w, acceptance: { ...ack, status: "With Risk Committee" } }, entry(a, c, "Exposure acknowledged by the Department Head; sent to the Risk Committee to decide", { from: acc.status, to: "With Risk Committee", reason: cmd.note?.trim() || undefined }), c);
      return done(r, { ...w, acceptance: { ...ack, status: "Approved", decidedBy: a.name, decidedAt: c.now, note: cmd.note?.trim() || undefined } }, entry(a, c, `Risk accepted above appetite by the Department Head until ${acc.expiry}`, { from: acc.status, to: "Approved", reason: cmd.note?.trim() || undefined }), c, { treatment: "Accept" });
    }
    case "decideAcceptance": {
      const acc = w.acceptance!;
      const e = need(cmd.note, "A note on the decision");
      if (e) return fail(e);
      if (cmd.approve) return done(r, { ...w, acceptance: { ...acc, status: "Approved", decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() } }, entry(a, c, `Risk accepted above appetite by the Risk Committee until ${acc.expiry}`, { from: acc.status, to: "Approved", reason: cmd.note.trim() }), c, { treatment: "Accept" });
      return done(r, { ...w, acceptance: { ...acc, status: "Declined", decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() } }, entry(a, c, "Acceptance declined by the Risk Committee. Mitigation is required", { from: acc.status, to: "Declined", reason: cmd.note.trim() }), c);
    }
    case "withdrawAcceptance": {
      const acc = w.acceptance!;
      const e = need(cmd.reason, "A reason");
      if (e) return fail(e);
      return done(r, { ...w, acceptance: { ...acc, status: "Withdrawn", decidedBy: a.name, decidedAt: c.now, note: cmd.reason.trim() } }, entry(a, c, acc.status === "Approved" ? "Acceptance ended early. Mitigation is required" : "Acceptance request closed. Mitigation is required", { from: acc.status, reason: cmd.reason.trim() }), c, r.treatment === "Accept" ? { treatment: (r.treatments ?? []).length ? "Reduce" : "—" } : {});
    }

    /* ───── review and retirement ───── */
    case "review": {
      const e = need(cmd.note, "A note on what was checked");
      if (e) return fail(e);
      if (cmd.outcome === "No change") {
        const due = addMonths(today, s.reviewMonths[residual]);
        return done(r, { ...w, review: { last: today, due, trigger: undefined, ref: undefined } }, entry(a, c, "Review completed: no change to the assessment", { changes: [{ field: "Next review", before: w.review.due ?? "—", after: due }], reason: cmd.note.trim() }), c);
      }
      const pending = { ...openCopy(r, w, a, c), trigger: w.review.trigger ?? "Review found a change" };
      return done(r, { ...w, assessment: { ...w.assessment, status: "Draft", pending }, review: { ...w.review, last: today } }, entry(a, c, "Review completed: reassessment opened", { reason: cmd.note.trim() }), c);
    }
    case "triggerReview": {
      const e = need(cmd.trigger, "What triggered the review");
      if (e) return fail(e);
      return done(r, { ...w, review: { ...w.review, due: today, trigger: cmd.trigger.trim(), ref: cmd.ref } }, entry(a, c, "Review called for", { changes: [{ field: "Review due", before: w.review.due ?? "—", after: today }], reason: cmd.trigger.trim() }), c);
    }
    case "proposeRetire": {
      const e = need(cmd.reason, "A reason for retiring the risk");
      if (e) return fail(e);
      return done(r, { ...w, retire: { proposedBy: a.name, reason: cmd.reason.trim(), at: c.now } }, entry(a, c, "Retirement proposed to the Risk Specialist", { reason: cmd.reason.trim() }), c);
    }
    case "retire": {
      const e = need(cmd.note, "A note on the decision");
      if (e) return fail(e);
      if (!cmd.approve) return done(r, { ...w, retire: undefined }, entry(a, c, "Retirement declined. The risk stays on the register", { reason: cmd.note.trim() }), c);
      return done(r, { ...w, stage: "Retired", retire: undefined }, entry(a, c, "Risk retired from the register", { from: "Registered", to: "Retired", reason: cmd.note.trim() }), c);
    }
  }
};

/**
 * A review called for by the system itself (a closed incident, a failed exercise,
 * a worsened asset risk). The risk is unchanged when it is not in the register.
 */
export const flagReview = (r: Risk, trigger: string, ref: string | undefined, c: Ctx): Risk => {
  const w = wfOf(r, c.settings);
  if (w.stage !== "Registered" || !w.assessment.versions.length) return r;
  const today = c.now.slice(0, 10);
  const h: ChangeEntry = { at: c.now, by: "System", role: "Automatic hand-off", action: "Review called for", reason: trigger, changes: [{ field: "Review due", before: w.review.due ?? "—", after: today }] };
  const risk: Risk = { ...r, wf: { ...w, review: { ...w.review, due: today, trigger, ref }, history: [...w.history, h] } };
  return { ...risk, lifecycle: lifecycleOf(risk, today), review: today };
};

/* ─────────────────────────── Raising a risk ─────────────────────────── */

export interface RaiseInput {
  title: string;
  cause?: string;
  event?: string;
  impact?: string;
  dept: string;
  section: string;
  process?: string;
  category: string;
  owner?: string;
  tier: RiskTier;
  source?: string;
}

/** Possible duplicates: registered or pending risks in the same department with a very similar title. */
export const similarRisks = (title: string, dept: string, risks: Risk[]): Risk[] => {
  const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((x) => x.length > 3));
  const mine = words(title);
  if (mine.size < 2) return [];
  return risks.filter((r) => {
    if (r.dept !== dept || ["Rejected", "Retired"].includes(wfOf(r).stage)) return false;
    const theirs = words(r.title);
    const shared = [...mine].filter((x) => theirs.has(x)).length;
    return shared / Math.min(mine.size, theirs.size || 1) >= 0.6;
  });
};

/** A new risk as a draft owned by the person raising it. It is not in the register until it is approved. */
export const raise = (input: RaiseInput, existing: Risk[], a: Actor, c: Ctx): Risk => {
  const id = nextRiskId(existing);
  const statement = `Because ${input.cause?.trim() || "…"}, ${input.event?.trim() || "…"} may occur, resulting in ${input.impact?.trim() || "…"}.`;
  const base = completeRisk(
    {
      id, title: input.title.trim(), statement, cause: input.cause, event: input.event, impact: input.impact, dept: input.dept, section: input.section, ref: nextRiskRef(existing, input.section),
      process: input.process?.trim() || "—", category: input.category, owner: input.owner?.trim() || "To be assigned", tier: input.tier, sharedWith: input.tier === 1 ? ["All"] : [],
      controls: [], treatments: [], lifecycle: "Draft",
    },
    existing,
  );
  const wf: RiskWorkflow = {
    stage: "Draft", raisedBy: a.name, raisedAt: c.now, source: input.source ?? "Department", assessment: { status: "Not started", versions: [] }, plan: { status: "Not required" }, review: {},
    history: [entry(a, c, "Risk drafted", { to: "Draft", reason: input.source && input.source !== "Department" ? `Source: ${input.source}` : undefined })],
  };
  return { ...base, wf };
};

/* ─────────────────────────── Progress ─────────────────────────── */

export interface ProgressStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  /** Who acts at this step */
  who: string;
  note?: string;
}

/** The whole path of a risk as a row of steps, with where it stands now. */
export const progressOf = (r: Risk, s: GrcSettings, today: string): ProgressStep[] => {
  const w = wfOf(r, s);
  const ap = appetiteOf(r, s, today);
  const stageRank: Record<RiskStage, number> = { Draft: 0, Returned: 0, "With Department Head": 1, "With Risk Specialist": 2, "With Risk Committee": 2, Registered: 3, Rejected: -1, Retired: 9 };
  const k = stageRank[w.stage];
  const st = (doneWhen: boolean, currentWhen: boolean): ProgressStep["state"] => (doneWhen ? "done" : currentWhen ? "current" : "todo");
  const as = w.assessment.status;
  const released = w.assessment.versions.length > 0;
  const reassessing = released && as !== "Released";
  const steps: ProgressStep[] = [
    { label: "Raised", who: "Champion or staff", state: st(k >= 1, k === 0), note: w.stage === "Returned" ? "Sent back for changes" : undefined },
    { label: "Confirmed", who: "Department Head", state: st(k >= 2, k === 1) },
    { label: "In the register", who: w.stage === "With Risk Committee" ? "Risk Committee" : "Risk Specialist", state: st(k >= 3, k === 2) },
    { label: "Assessed", who: "Champion", state: st(k >= 3 && (released || as === "With Department Head" || as === "With Risk Specialist"), k >= 3 && ["Not started", "Draft", "Returned"].includes(as)), note: as === "Returned" ? "Sent back for changes" : undefined },
    { label: "Approved", who: "Department Head", state: st(k >= 3 && (released || as === "With Risk Specialist"), as === "With Department Head") },
    { label: "Released", who: "Risk Specialist", state: st(released && !reassessing, as === "With Risk Specialist"), note: released ? `Version ${w.assessment.versions.length}` : undefined },
  ];
  if (!released || reassessing) {
    steps.push({ label: "Appetite check", who: "System", state: "todo", note: reassessing ? "Runs again on release" : undefined });
    return steps;
  }
  steps.push({ label: ap.above ? "Above appetite" : "Within appetite", who: "System", state: "done", note: ap.above ? undefined : "Monitoring only" });
  if (ap.above) {
    if (ap.code === "accepted" || ap.code === "acceptance-pending") {
      steps.push({ label: "Acceptance", who: w.acceptance?.status === "With Risk Committee" ? "Risk Committee" : "Department Head", state: ap.code === "accepted" ? "done" : "current", note: ap.code === "accepted" ? `Until ${w.acceptance?.expiry}` : undefined });
    } else {
      const ps = w.plan.status;
      steps.push({ label: "Plan approved", who: ps === "With Risk Committee" ? "Risk Committee" : ps === "With Risk Specialist" ? "Risk Specialist" : ps === "With Department Head" ? "Department Head" : "Champion", state: st(ps === "Approved" || ps === "Completed", true), note: ps === "Returned" ? "Sent back for changes" : undefined });
      steps.push({ label: "Treated", who: "Action owners", state: st(ps === "Completed", ps === "Approved"), note: ap.code === "overdue" ? "Overdue" : ap.due ? `Due ${ap.due}` : undefined });
    }
  }
  const rv = reviewOf(r, today);
  steps.push({ label: "Review", who: "Champion", state: rv.overdue || ap.code === "treated" ? "current" : "todo", note: rv.due ? (rv.overdue ? `Was due ${rv.due}` : `Due ${rv.due}`) : undefined });
  return steps;
};

/** Who the risk is waiting for, in a few words. */
export const waitingOn = (r: Risk, s: GrcSettings, today: string): { who: string; what: string } | null => {
  const w = wfOf(r, s);
  switch (w.stage) {
    case "Draft": return { who: w.raisedBy, what: "Finish the draft and send it for confirmation" };
    case "Returned": return { who: w.raisedBy, what: "Make the changes asked for and send it again" };
    case "With Department Head": return { who: "Department Head", what: "Confirm the new risk or send it back" };
    case "With Risk Specialist": return { who: "Risk Specialist", what: "Approve the risk into the register or send it back" };
    case "With Risk Committee": return { who: "Risk Committee", what: "Endorse the Tier 1 risk" };
    case "Rejected": case "Retired": return null;
  }
  switch (w.assessment.status) {
    case "Not started": return { who: "Champion", what: "Assess the impact and likelihood, and rate the controls" };
    case "Draft": return { who: "Champion", what: "Finish the assessment and send it for approval" };
    case "Returned": return { who: "Champion", what: "Change the assessment as asked and send it again" };
    case "With Department Head": return { who: "Department Head", what: "Approve the assessment or send it back" };
    case "With Risk Specialist": return { who: "Risk Specialist", what: "Validate and release the assessment" };
  }
  if (w.retire) return { who: "Risk Specialist", what: "Decide the proposal to retire the risk" };
  if (w.extension?.status === "Requested") return { who: "Risk Committee", what: "Decide the extension request" };
  const acc = w.acceptance;
  if (acc?.status === "With Department Head") return { who: "Department Head", what: "Acknowledge the exposure and decide the acceptance" };
  if (acc?.status === "With Risk Committee") return { who: "Risk Committee", what: "Decide the acceptance" };
  const ap = appetiteOf(r, s, today);
  switch (ap.code) {
    case "no-plan": case "acceptance-expired": return { who: "Champion", what: w.plan.status === "Returned" ? "Change the mitigation plan as asked and send it again" : "Prepare a mitigation plan, or ask the Department Head to accept the risk" };
    case "plan-in-approval": return { who: w.plan.status.replace("With ", ""), what: "Approve the mitigation plan or send it back" };
    case "overdue": return { who: "Action owners", what: "Complete the overdue actions or ask for an extension" };
    case "treated": return { who: "Champion", what: "Reassess the risk to confirm the residual level" };
    case "treating": {
      const ts = r.treatments ?? [];
      if (ts.length && ts.every((t) => t.status === "Completed")) return ts.some((t) => t.effectiveness === "Not assessed") ? { who: "Department Head", what: "Review how effective the completed actions are" } : { who: "Risk Specialist", what: "Validate the completed treatment" };
      return { who: "Action owners", what: "Deliver the approved actions and add evidence" };
    }
  }
  if (reviewOf(r, today).overdue) return { who: "Champion", what: w.review.trigger ?? "Carry out the scheduled review" };
  return null;
};

/* ─────────────────────────── Queues and tasks ─────────────────────────── */

export type QueueKey = "drafts" | "returned" | "head" | "specialist" | "committee" | "assess" | "above" | "overdue" | "reviews";

export const QUEUES: { key: QueueKey; label: string; hint: string }[] = [
  { key: "drafts", label: "Drafts", hint: "Risks and assessments still being written." },
  { key: "returned", label: "Sent back", hint: "Returned with a reason. Change and send again." },
  { key: "head", label: "With the Department Head", hint: "New risks, assessments, plans and acceptances waiting for the Head." },
  { key: "specialist", label: "With the Risk Specialist", hint: "Waiting for approval into the register, release or validation." },
  { key: "committee", label: "With the Risk Committee", hint: "Tier 1 risks, top-level plans and acceptances, and extensions." },
  { key: "assess", label: "Assessment due", hint: "In the register but not assessed yet." },
  { key: "above", label: "Above appetite", hint: "Released residual level above the appetite limit, most serious first." },
  { key: "overdue", label: "Overdue", hint: "Late decisions, late treatment and expired acceptances." },
  { key: "reviews", label: "Reviews due", hint: "Scheduled or triggered reviews that are due." },
];

/** Which queues a risk sits in today. */
export const queuesOf = (r: Risk, s: GrcSettings, today: string): QueueKey[] => {
  const w = wfOf(r, s);
  const q = new Set<QueueKey>();
  if (w.stage === "Rejected" || w.stage === "Retired") return [];
  const as = w.assessment.status, ps = w.plan.status, acc = w.acceptance?.status;
  if (w.stage === "Draft" || (w.stage === "Registered" && as === "Draft" && w.assessment.versions.length > 0) || ps === "Draft") q.add("drafts");
  if (w.stage === "Returned" || as === "Returned" || ps === "Returned") q.add("returned");
  if (w.stage === "With Department Head" || as === "With Department Head" || ps === "With Department Head" || acc === "With Department Head") q.add("head");
  if (w.stage === "With Risk Specialist" || as === "With Risk Specialist" || ps === "With Risk Specialist" || !!w.retire) q.add("specialist");
  if (w.stage === "With Risk Committee" || ps === "With Risk Committee" || acc === "With Risk Committee" || w.extension?.status === "Requested") q.add("committee");
  if (w.stage === "Registered" && !w.assessment.versions.length && (as === "Not started" || as === "Draft")) q.add("assess");
  if (w.stage !== "Registered") {
    if (w.stage === "With Department Head" && w.submittedAt && daysBetween(w.submittedAt, today) > s.headReminderDays) q.add("overdue");
    return [...q];
  }
  const ap = appetiteOf(r, s, today);
  if (ap.above) q.add("above");
  if (ap.code === "overdue" || ap.code === "acceptance-expired" || (ap.code === "no-plan" && ap.due && ap.due < today)) q.add("overdue");
  const waiting = waitingOn(r, s, today);
  if (ap.code === "treating" && waiting?.who === "Risk Specialist") q.add("specialist");
  if (ap.code === "treating" && waiting?.who === "Department Head") q.add("head");
  if (reviewOf(r, today).overdue || ap.code === "treated") q.add("reviews");
  return [...q];
};

export interface RiskTask {
  riskId: string;
  title: string;
  /** What this person is asked to do */
  what: string;
  /** Where in Enterprise Risk to do it */
  tab: "Identify a Risk" | "Assessment Workshop" | "Controls & Reassessment" | "Treatment" | "Approvals & Reviews";
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
}

const TASK_TEXT: Partial<Record<CommandType, [string, RiskTask["tab"]]>> = {
  confirm: ["Confirm the new risk or send it back", "Approvals & Reviews"],
  register: ["Approve the risk into the register", "Approvals & Reviews"],
  endorse: ["Endorse the Tier 1 risk", "Approvals & Reviews"],
  approveAssessment: ["Approve the assessment or send it back", "Approvals & Reviews"],
  releaseAssessment: ["Validate and release the assessment", "Approvals & Reviews"],
  approvePlan: ["Approve the mitigation plan or send it back", "Approvals & Reviews"],
  decideExtension: ["Decide the extension request", "Approvals & Reviews"],
  acknowledgeAcceptance: ["Acknowledge the exposure and decide the acceptance", "Approvals & Reviews"],
  decideAcceptance: ["Decide the acceptance", "Approvals & Reviews"],
  closePlan: ["Validate the completed treatment", "Approvals & Reviews"],
  retire: ["Decide the proposal to retire the risk", "Approvals & Reviews"],
};

/** The risk work waiting for one person: decisions they can take and work that is theirs to do. */
export const riskTasks = (risks: Risk[], a: Actor, s: GrcSettings, today: string): RiskTask[] => {
  const out: RiskTask[] = [];
  for (const r of risks) {
    const w = wfOf(r, s);
    if (w.stage === "Rejected" || w.stage === "Retired") continue;
    const can = allowed(r, a, s, today);
    const ap = appetiteOf(r, s, today);
    const sev: RiskTask["sev"] = ap.above ? "high" : "med";
    const push = (what: string, tab: RiskTask["tab"], due?: string, overdue = false) => out.push({ riskId: r.id, title: r.title, what, tab, due, overdue, sev: overdue ? "high" : sev });
    // decisions
    for (const k of Object.keys(TASK_TEXT) as CommandType[]) if (can.has(k)) push(TASK_TEXT[k]![0], TASK_TEXT[k]![1], undefined, k === "confirm" && queuesOf(r, s, today).includes("overdue"));
    // work to prepare (Champion, and the person who raised a draft)
    const mine = w.raisedBy === a.name;
    if (can.has("submit") && (mine || isChampionOf(a, r))) push(w.stage === "Returned" ? "Change the returned risk and send it again" : "Finish the draft risk and send it for confirmation", "Identify a Risk");
    if (isChampionOf(a, r) && w.stage === "Registered") {
      const as = w.assessment.status;
      if (!w.assessment.versions.length && (as === "Not started" || as === "Draft")) push("Assess the risk and send it for approval", "Assessment Workshop");
      else if (as === "Returned") push("Change the returned assessment and send it again", "Assessment Workshop");
      else if (as === "Draft") push("Finish the reassessment and send it for approval", "Assessment Workshop");
      if (as === "Released") {
        if (ap.code === "no-plan" || ap.code === "acceptance-expired") push(w.plan.status === "Returned" ? "Change the returned mitigation plan and send it again" : "Prepare the mitigation plan (above appetite)", "Treatment", ap.due, !!ap.due && ap.due < today);
        if (ap.code === "treated" || reviewOf(r, today).overdue) push(w.review.trigger ?? "Carry out the scheduled review", "Approvals & Reviews", w.review.due, true);
      }
    }
    if (isHeadOf(a, r) && can.has("effectiveness") && (r.treatments ?? []).some((t) => t.status === "Completed" && t.effectiveness === "Not assessed")) push("Review how effective the completed actions are", "Treatment");
    // actions owned by this person
    if (w.plan.status === "Approved") for (const t of r.treatments ?? []) if (t.owner === a.name && t.status !== "Completed") push(`Deliver action ${t.ref}: ${t.name}`, "Treatment", t.end, !!t.end && t.end < today);
  }
  const order = { high: 0, med: 1, low: 2 };
  return out.sort((x, y) => Number(y.overdue) - Number(x.overdue) || order[x.sev] - order[y.sev] || (x.due ?? "9999").localeCompare(y.due ?? "9999"));
};

/** Above-appetite risks for the Specialist's treatment list, most serious and most urgent first. */
export const aboveAppetiteList = (risks: Risk[], s: GrcSettings, today: string): { risk: Risk; state: AppetiteState; residual: ResidualClass }[] => {
  const rank: Record<ResidualClass, number> = { "Active Management": 0, "Continuous Review": 1, "Periodic Monitoring": 2, "No Major Concern": 3 };
  return officialRisks(risks)
    .map((risk) => ({ risk, state: appetiteOf(risk, s, today), residual: riskResidual(risk) }))
    .filter((x) => x.state.above)
    .sort((x, y) => Number(y.state.actionNeeded) - Number(x.state.actionNeeded) || rank[x.residual] - rank[y.residual] || (x.state.due ?? "9999").localeCompare(y.state.due ?? "9999"));
};

/** Counts for the appetite summary on dashboards and reports. */
export const appetiteSummary = (risks: Risk[], s: GrcSettings, today: string) => {
  const list = officialRisks(risks).map((r) => appetiteOf(r, s, today));
  const n = (codes: AppetiteCode[]) => list.filter((x) => codes.includes(x.code)).length;
  return {
    assessed: list.length,
    within: n(["within"]),
    above: list.filter((x) => x.above).length,
    noPlan: n(["no-plan", "plan-in-approval", "acceptance-pending", "acceptance-expired"]),
    treating: n(["treating", "treated"]),
    overdue: n(["overdue"]),
    accepted: n(["accepted"]),
  };
};

