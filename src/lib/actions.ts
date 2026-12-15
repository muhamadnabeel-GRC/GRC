/**
 * Corrective actions: who may do what to an action, and what each step changes.
 *
 * An action is raised against a finding, worked by its owner, and closed only
 * after the Risk Specialist has verified the owner's evidence: the person who
 * did the work never closes it. "Overdue" is not a status; it is worked out
 * from the target date (or the approved extension). Every step adds a dated
 * line to the action's history.
 *
 * Pure rules, no screen or storage code: the store applies them and the screen
 * asks `allowed()` which buttons to show.
 */
import { actionOverdue } from "@/lib/incidents";
import { appetiteOf, wfOf, type Actor, type AppetiteState } from "@/lib/riskWorkflow";
import type { ActionExtension, ActionPriority, ActionStatus, ChangeEntry, CorrectiveAction, GrcSettings, Risk } from "@/types/domain";
import type { IncidentEvent } from "@/types/incident";

export type { Actor };

export interface Ctx {
  /** Local date and time, YYYY-MM-DDTHH:mm */
  now: string;
}

export type Result = { ok: true; action: CorrectiveAction } | { ok: false; error: string };

export const ACTION_MODULE = "Corrective Actions";
export const ACTION_STATUSES: ActionStatus[] = ["Open", "In progress", "Awaiting verification", "Closed", "Cancelled"];
export const ACTION_PRIORITIES: ActionPriority[] = ["Critical", "High", "Medium", "Low"];
/** Where a finding can come from when it is raised on this screen. Other modules raise actions with their own source text. */
export const ACTION_SOURCES = ["Audit finding", "Incident root cause", "Exercise or test finding", "Control testing", "Indicator breach", "Compliance gap", "Management review", "Integration finding"];

/* ─────────────────────────── Reading a record ─────────────────────────── */

const OLD_STATUS: Record<string, ActionStatus> = {
  open: "Open", "in progress": "In progress", overdue: "Open", "pending validation": "Awaiting verification", "pending verification": "Awaiting verification",
  "awaiting verification": "Awaiting verification", closed: "Closed", cancelled: "Cancelled",
};

/** The status of an action. Records saved before the workflow existed used other words ("Overdue", "Pending Validation"); they are read here. */
export const statusOf = (x: Pick<CorrectiveAction, "status">): ActionStatus => OLD_STATUS[String(x.status ?? "").trim().toLowerCase()] ?? "Open";

/**
 * An action saved before departments were recorded takes the department of its linked risk,
 * so that department's Champion and Head can see it and work on it.
 */
export const withDept = (x: CorrectiveAction, risks: Pick<Risk, "id" | "dept">[]): CorrectiveAction => {
  if (x.dept) return x;
  const dept = x.risk ? risks.find((r) => r.id === x.risk)?.dept : undefined;
  return dept ? { ...x, dept } : x;
};

/** True while the action still needs work or a decision. */
export const isOpen = (x: Pick<CorrectiveAction, "status">) => {
  const s = statusOf(x);
  return s !== "Closed" && s !== "Cancelled";
};

const extensionsOf = (x: CorrectiveAction): ActionExtension[] => [...(x.pastExtensions ?? []), ...(x.extension ? [x.extension] : [])];

/** The date in force: the latest approved extension, or the original target date. */
export const dueDate = (x: CorrectiveAction): string => {
  const approved = extensionsOf(x).filter((e) => e.status === "Approved");
  return approved.length ? approved[approved.length - 1].newDate : x.target;
};

/** True when an approved extension has moved the date; the original target stays on record. */
export const isExtended = (x: CorrectiveAction) => dueDate(x) !== x.target;

/**
 * Overdue is derived, never chosen: the owner still has work to do and the date in force has passed.
 * An action waiting for verification is not overdue: the evidence is in and the next step is the Risk Specialist's.
 */
export const isOverdue = (x: CorrectiveAction, today: string): boolean => {
  const s = statusOf(x);
  const due = dueDate(x);
  return (s === "Open" || s === "In progress") && !!due && due < today;
};

/** Sources that analyse why something happened: the root cause has to be on record before closure. */
export const needsRootCause = (source: string) => /\b(incident|audit|exercise|test(ing|s)?|drill|rca)\b/i.test(source);
/** Exercise and test findings can carry a date for testing the fix again. */
export const canRetest = (source: string) => /\b(exercise|test(ing|s)?|drill)\b/i.test(source);

/** Next free corrective-action id (CA-032, CA-033, …). */
export const nextActionId = (rows: Pick<CorrectiveAction, "id">[]): string => {
  const n = Math.max(0, ...rows.map((a) => parseInt(String(a.id ?? "").replace(/\D/g, ""), 10) || 0)) + 1;
  return `CA-${String(n).padStart(3, "0")}`;
};

/* ─────────────────────────── Roles ─────────────────────────── */

type Dept = Pick<CorrectiveAction, "dept">;
export const isSpecialist = (a: Actor) => a.role === "GRC Administrator";
export const isHeadOf = (a: Actor, x: Dept) => a.role === "Department Head" && !!x.dept && a.dept === x.dept;
export const isChampionOf = (a: Actor, x: Dept) => a.role === "Risk / BCM Champion" && !!x.dept && a.dept === x.dept;
export const isOwner = (a: Actor, x: Pick<CorrectiveAction, "owner">) => !!x.owner && x.owner === a.name;
/** People who deliver an action: its owner, and the Champion and Head of its department. */
const delivers = (a: Actor, x: CorrectiveAction) => isOwner(a, x) || isChampionOf(a, x) || isHeadOf(a, x);

/**
 * Why this Risk Specialist cannot verify this action, or null when they can.
 * The person who owns the action, or who supplied its evidence, never verifies it.
 */
export const verifyBlock = (x: CorrectiveAction, a: Actor): string | null => {
  if (isOwner(a, x)) return "You own this action, so you cannot verify it. Reassign it to the person doing the work; they submit the evidence and you verify it.";
  if (x.evidenceBy && x.evidenceBy === a.name) return "You supplied the evidence for this action, so someone else has to verify it.";
  return null;
};

/* ─────────────────────────── Commands ─────────────────────────── */

export type Command =
  | { type: "start"; note?: string }
  | { type: "progress"; note: string }
  | { type: "rootCause"; rootCause: string }
  | { type: "submitEvidence"; evidence: string; rootCause?: string; note?: string }
  | { type: "verify"; note: string; retestDate?: string }
  | { type: "sendBack"; reason: string }
  | { type: "requestExtension"; newDate: string; reason: string }
  | { type: "decideExtension"; approve: boolean; note: string }
  | { type: "reassign"; owner: string; reason: string }
  | { type: "priority"; priority: ActionPriority; reason: string }
  | { type: "cancel"; reason: string };

export type CommandType = Command["type"];

/** The commands this person may use on this action right now. The screen shows a button only when its command is here. */
export const allowed = (x: CorrectiveAction, a: Actor): Set<CommandType> => {
  const out = new Set<CommandType>();
  const s = statusOf(x);
  if (s === "Closed" || s === "Cancelled") return out;
  const spec = isSpecialist(a), head = isHeadOf(a, x), does = delivers(a, x);

  if (s === "Open" && does) out.add("start");
  if (s === "In progress" && does) out.add("progress");
  if ((s === "Open" || s === "In progress") && does) {
    out.add("rootCause");
    // The Risk Specialist verifies evidence and decides extensions, so never supplies or asks for them.
    if (!spec) {
      out.add("submitEvidence");
      if (x.extension?.status !== "Requested") out.add("requestExtension");
    }
  }
  if (s === "Awaiting verification" && spec && !verifyBlock(x, a)) { out.add("verify"); out.add("sendBack"); }
  if (x.extension?.status === "Requested" && spec && x.extension.requestedBy !== a.name) out.add("decideExtension");
  if (head || spec) { out.add("reassign"); out.add("priority"); }
  if (spec) out.add("cancel");
  return out;
};

/* ─────────────────────────── Applying a command ─────────────────────────── */

const fail = (error: string): Result => ({ ok: false, error });
const need = (v: string | undefined, what: string): string | null => (v && v.trim() ? null : `${what} is required.`);
const isDate = (d: string | undefined): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const entry = (a: Actor, c: Ctx, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: c.now, by: a.name, role: a.title, action, ...extra });
const done = (x: CorrectiveAction, patch: Partial<CorrectiveAction>, h: ChangeEntry): Result => ({ ok: true, action: { ...x, ...patch, history: [...(x.history ?? []), h] } });

/** The plain reason a command is refused for this person at this stage. */
const refusal = (x: CorrectiveAction, type: CommandType, a: Actor): string => {
  const s = statusOf(x);
  if (s === "Closed") return "This action is closed, so it cannot be changed. Raise a new action if more work is needed.";
  if (s === "Cancelled") return "This action was cancelled, so it cannot be changed.";
  switch (type) {
    case "verify": case "sendBack":
      if (!isSpecialist(a)) return "Only the Risk Specialist verifies an action. The owner supplies the evidence; someone else confirms it worked.";
      if (s !== "Awaiting verification") return "There is no closure evidence to verify yet. The owner submits it first.";
      return verifyBlock(x, a) ?? "You cannot verify this action.";
    case "submitEvidence":
      if (isSpecialist(a)) return "The Risk Specialist verifies actions, so cannot supply the evidence as well. Reassign the action to the person doing the work.";
      if (s === "Awaiting verification") return "The evidence is already with the Risk Specialist for verification.";
      return "Only the action owner, or the Champion or Head of its department, can submit the closure evidence.";
    case "requestExtension":
      if (isSpecialist(a)) return "The Risk Specialist decides extensions, so cannot ask for one. Reassign the action or let its department ask.";
      if (x.extension?.status === "Requested") return "An extension request is already waiting for a decision.";
      if (s === "Awaiting verification") return "The evidence is already submitted, so there is no date to extend.";
      return "Only the action owner, or the Champion or Head of its department, can ask for an extension.";
    case "decideExtension":
      if (!isSpecialist(a)) return "Only the Risk Specialist decides an extension request.";
      if (x.extension?.status !== "Requested") return "There is no extension request waiting for a decision.";
      return "You asked for this extension yourself, so someone else has to decide it.";
    case "reassign": return "Only the Department Head or the Risk Specialist can change the owner.";
    case "priority": return "Only the Department Head or the Risk Specialist can change the priority.";
    case "cancel": return "Only the Risk Specialist can cancel an action.";
    default:
      return "You cannot do that at this stage. Only the action owner, or the Champion or Head of its department, works on the action.";
  }
};

/** Applies one command as one person. Nothing changes when it is refused. */
export const apply = (x: CorrectiveAction, cmd: Command, a: Actor, c: Ctx): Result => {
  if (!allowed(x, a).has(cmd.type)) return fail(refusal(x, cmd.type, a));
  const today = c.now.slice(0, 10);
  const s = statusOf(x);
  const due = dueDate(x);

  switch (cmd.type) {
    case "start":
      return done(x, { status: "In progress" }, entry(a, c, "Work started", { from: s, to: "In progress", reason: cmd.note?.trim() || undefined }));
    case "progress": {
      const e = need(cmd.note, "A note on what has been done");
      if (e) return fail(e);
      return done(x, { status: "In progress", lastUpdate: { at: c.now, by: a.name, note: cmd.note.trim() } }, entry(a, c, "Progress updated", { reason: cmd.note.trim() }));
    }
    case "rootCause": {
      const e = need(cmd.rootCause, "The root cause");
      if (e) return fail(e);
      const next = cmd.rootCause.trim();
      if (next === (x.rootCause ?? "")) return fail("Nothing was changed.");
      return done(x, { status: s, rootCause: next }, entry(a, c, "Root cause recorded", { changes: [{ field: "Root cause", before: x.rootCause || "—", after: next }] }));
    }
    case "submitEvidence": {
      const e = need(cmd.evidence, "The closure evidence (a file name, record number or link)");
      if (e) return fail(e);
      const rootCause = cmd.rootCause?.trim() || x.rootCause;
      if (needsRootCause(x.source) && !rootCause) return fail(`Record the root cause first. This finding came from "${x.source}", so the cause has to be on record before the action can be closed.`);
      const evidence = cmd.evidence.trim();
      const changes = [{ field: "Closure evidence", before: x.evidence || "—", after: evidence }];
      if (rootCause && rootCause !== (x.rootCause ?? "")) changes.push({ field: "Root cause", before: x.rootCause || "—", after: rootCause });
      return done(
        x, { status: "Awaiting verification", evidence, evidenceBy: a.name, evidenceAt: c.now, rootCause },
        entry(a, c, "Closure evidence submitted. Sent to the Risk Specialist to verify", { from: s, to: "Awaiting verification", reason: cmd.note?.trim() || undefined, changes }),
      );
    }
    case "verify": {
      const e = need(cmd.note, "A note on what was checked");
      if (e) return fail(e);
      const retest = cmd.retestDate?.trim() || undefined;
      if (retest) {
        if (!canRetest(x.source)) return fail("A retest date applies to exercise and test findings only.");
        if (!isDate(retest) || retest < today) return fail("Choose a retest date from today onwards.");
      }
      const changes = [{ field: "Verification date", before: "—", after: today }];
      if (retest) changes.push({ field: "Retest date", before: x.retestDate || "—", after: retest });
      return done(
        x, { status: "Closed", verification: { by: a.name, date: today, note: cmd.note.trim() }, retestDate: retest ?? x.retestDate },
        entry(a, c, "Verified: the action addressed the cause. Closed", { from: s, to: "Closed", reason: cmd.note.trim(), changes }),
      );
    }
    case "sendBack": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(x, { status: "In progress" }, entry(a, c, "Sent back: more work or better evidence is needed", { from: s, to: "In progress", reason: cmd.reason.trim() }));
    }
    case "requestExtension": {
      const e = need(cmd.reason, "A reason for the extension");
      if (e) return fail(e);
      if (!isDate(cmd.newDate)) return fail("Choose the new date.");
      if (due && cmd.newDate <= due) return fail(`The new date has to be after the current date (${due}).`);
      const extension: ActionExtension = { status: "Requested", newDate: cmd.newDate, reason: cmd.reason.trim(), requestedBy: a.name, requestedAt: c.now };
      return done(
        x, { status: s, extension, pastExtensions: x.extension ? [...(x.pastExtensions ?? []), x.extension] : x.pastExtensions },
        entry(a, c, "Extension requested from the Risk Specialist", { reason: cmd.reason.trim(), changes: [{ field: "Target date", before: due || "—", after: `${cmd.newDate} (requested)` }] }),
      );
    }
    case "decideExtension": {
      const req = x.extension!;
      const note = cmd.note?.trim() ?? "";
      if (!cmd.approve && !note) return fail("A reason for declining the extension is required.");
      const extension: ActionExtension = { ...req, status: cmd.approve ? "Approved" : "Declined", decidedBy: a.name, decidedAt: c.now, note: note || undefined };
      return done(
        x, { status: s, extension },
        entry(a, c, cmd.approve ? "Extension approved by the Risk Specialist" : "Extension declined by the Risk Specialist", {
          reason: note || undefined,
          changes: [{ field: "Target date", before: due || "—", after: cmd.approve ? `${req.newDate} (original ${x.target || "—"} kept on record)` : `${due || "—"} (unchanged)` }],
        }),
      );
    }
    case "reassign": {
      const owner = cmd.owner?.trim() ?? "";
      if (!owner) return fail("The new owner is required.");
      if (owner === x.owner) return fail("That person already owns the action.");
      if (isSpecialist(a) && owner === a.name) return fail("Choose another owner. The Risk Specialist verifies actions, so cannot own one.");
      const e = need(cmd.reason, "A reason for changing the owner");
      if (e) return fail(e);
      return done(x, { status: s, owner }, entry(a, c, "Owner changed", { reason: cmd.reason.trim(), changes: [{ field: "Owner", before: x.owner || "—", after: owner }] }));
    }
    case "priority": {
      if (!ACTION_PRIORITIES.includes(cmd.priority)) return fail("Choose a priority.");
      if (cmd.priority === x.priority) return fail("Nothing was changed.");
      const e = need(cmd.reason, "A reason for changing the priority");
      if (e) return fail(e);
      return done(x, { status: s, priority: cmd.priority }, entry(a, c, "Priority changed", { reason: cmd.reason.trim(), changes: [{ field: "Priority", before: String(x.priority || "—"), after: cmd.priority }] }));
    }
    case "cancel": {
      const e = need(cmd.reason, "A reason for cancelling the action");
      if (e) return fail(e);
      return done(x, { status: "Cancelled", cancelled: { by: a.name, at: c.now, reason: cmd.reason.trim() } }, entry(a, c, "Cancelled by the Risk Specialist", { from: s, to: "Cancelled", reason: cmd.reason.trim() }));
    }
  }
};

/* ─────────────────────────── Raising an action ─────────────────────────── */

export interface RaiseInput {
  desc: string;
  source: string;
  dept: string;
  owner: string;
  target: string;
  priority: ActionPriority | string;
  risk?: string | null;
  clause?: string;
  note?: string;
  findingId?: string;
}

/** True when this person may raise an action for the department: the Risk Specialist, or its Head or Champion. */
export const canRaise = (a: Actor, dept?: string): boolean =>
  isSpecialist(a) || ((a.role === "Department Head" || a.role === "Risk / BCM Champion") && (!dept || a.dept === dept));

/** What is missing before an action can be raised. */
export const raiseGaps = (i: RaiseInput, today: string): string[] => {
  const gaps: string[] = [];
  if (!i.desc?.trim()) gaps.push("what has to be done");
  if (!i.source?.trim()) gaps.push("where the finding came from");
  if (!i.dept?.trim()) gaps.push("the department");
  if (!i.owner?.trim()) gaps.push("an owner");
  if (!isDate(i.target)) gaps.push("a target date");
  else if (i.target < today) gaps.push("a target date that is not in the past");
  if (!ACTION_PRIORITIES.includes(i.priority as ActionPriority)) gaps.push("a priority");
  return gaps;
};

/** A new action, open, with the next id in sequence and its first history line. */
export const raise = (i: RaiseInput, existing: CorrectiveAction[], a: Actor, c: Ctx): Result => {
  if (!canRaise(a)) return fail("Only the Risk Specialist, a Department Head or a Champion can raise a corrective action.");
  const gaps = raiseGaps(i, c.now.slice(0, 10));
  if (gaps.length) return fail(`Before raising the action, add ${gaps.join(", ")}.`);
  if (!canRaise(a, i.dept)) return fail(`You can raise actions for ${a.dept} only. An action for ${i.dept} is raised by its Head or Champion, or by the Risk Specialist.`);
  if (isSpecialist(a) && i.owner.trim() === a.name) return fail("Choose another owner. The Risk Specialist verifies actions, so cannot own one.");
  const action: CorrectiveAction = {
    id: nextActionId(existing), source: i.source.trim(), desc: i.desc.trim(), risk: i.risk || null, owner: i.owner.trim(), target: i.target, priority: i.priority,
    status: "Open", clause: i.clause?.trim() ?? "", dept: i.dept, note: i.note?.trim() || undefined, findingId: i.findingId, raisedBy: a.name, raisedAt: c.now,
    history: [entry(a, c, "Raised", { to: "Open", reason: `Source: ${i.source.trim()}` })],
  };
  return { ok: true, action };
};

/** An action as another module hands it over: only `desc` is certain to be there. */
export type HandedAction = Partial<CorrectiveAction> & Pick<CorrectiveAction, "desc">;

/**
 * Takes an action handed over by another module (a continuity exercise, a compliance gap, an
 * information-security finding) and makes it a full record: open, raised by the acting person,
 * with a first history line, a department, and the next id when the one given is missing or taken.
 */
export const adopt = (x: HandedAction, existing: CorrectiveAction[], a: Actor, c: Ctx, fallbackDept?: string): CorrectiveAction => {
  const id = x.id && /^CA-\d+$/.test(x.id) && !existing.some((e) => e.id === x.id) ? x.id : nextActionId(existing);
  const source = x.source?.trim() || "Finding";
  return {
    id, source, desc: x.desc, risk: x.risk || null, owner: x.owner?.trim() || "To be assigned", target: x.target ?? "", priority: x.priority || "Medium",
    status: "Open", clause: x.clause ?? "", dept: x.dept || fallbackDept || a.dept, note: x.note, findingId: x.findingId, raisedBy: a.name, raisedAt: c.now,
    history: [entry(a, c, "Raised", { to: "Open", reason: `Source: ${source}` })],
  };
};

/* ─────────────────────────── Appetite check ─────────────────────────── */

export interface LinkedAppetite {
  risk: Risk;
  state: AppetiteState;
  above: boolean;
  /** The linked risk is above appetite but the action is Medium or Low priority. */
  priorityLow: boolean;
  /** One line for the screen. */
  message: string;
}

/** Compares the enterprise risk an action is linked to with the appetite limit, so the screen can flag it. Null when no risk is linked. */
export const linkedRiskAppetite = (x: Pick<CorrectiveAction, "risk" | "priority" | "status">, risks: Risk[], s: GrcSettings, today: string): LinkedAppetite | null => {
  const risk = x.risk ? risks.find((r) => r.id === x.risk) : undefined;
  if (!risk) return null;
  const state = appetiteOf(risk, s, today);
  const priorityLow = state.above && isOpen(x) && x.priority !== "Critical" && x.priority !== "High";
  const message = state.above
    ? `Linked risk ${risk.id} is above appetite.${priorityLow ? ` This action is ${x.priority || "not given a"} priority: consider High or Critical.` : ""}`
    : state.code === "not-assessed" ? `Linked risk ${risk.id} has not been assessed yet.` : `Linked risk ${risk.id} is within appetite.`;
  return { risk, state, above: state.above, priorityLow, message };
};

/* ─────────────────────────── Progress ─────────────────────────── */

export interface ProgressStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  /** Who acts at this step */
  who: string;
  note?: string;
}

/** The path of an action as a row of steps. The highlighted step is the one it is waiting at. */
export const progressOf = (x: CorrectiveAction, today: string): ProgressStep[] => {
  const s = statusOf(x);
  const k = { Open: 1, "In progress": 2, "Awaiting verification": 3, Closed: 4, Cancelled: 0 }[s];
  const due = dueDate(x);
  const late = isOverdue(x, today);
  const dueNote = late ? `Overdue: was due ${due}` : due ? `Due ${due}` : undefined;
  const h = x.history ?? [];
  const sentBack = s === "In progress" && [...h].reverse().find((e) => e.to === "In progress" || e.to === "Awaiting verification")?.from === "Awaiting verification";
  if (s === "Cancelled") {
    const reached = x.evidenceAt ? 3 : h.some((e) => e.to === "In progress") ? 2 : 1;
    const st = (n: number): ProgressStep["state"] => (n < reached ? "done" : "skipped");
    return [
      { label: "Raised", who: x.raisedBy || "—", state: "done" },
      { label: "In progress", who: x.owner || "Owner", state: st(1) },
      { label: "Evidence submitted", who: x.owner || "Owner", state: st(2) },
      { label: "Verified and closed", who: "Risk Specialist", state: "skipped", note: "Cancelled" },
    ];
  }
  const st = (n: number): ProgressStep["state"] => (k > n ? "done" : k === n ? "current" : "todo");
  return [
    { label: "Raised", who: x.raisedBy || "—", state: "done", note: x.raisedAt ? x.raisedAt.slice(0, 10) : undefined },
    { label: "In progress", who: x.owner || "Owner", state: st(1), note: s === "Open" ? (late ? dueNote : "Not started yet") : undefined },
    { label: "Evidence submitted", who: (k > 2 && x.evidenceBy) || x.owner || "Owner", state: st(2), note: s === "In progress" ? (sentBack ? `Sent back for more work${late ? ` · overdue, was due ${due}` : ""}` : dueNote) : x.evidenceAt && k > 2 ? x.evidenceAt.slice(0, 10) : undefined },
    { label: "Verified and closed", who: "Risk Specialist", state: st(3), note: x.verification ? x.verification.date : undefined },
  ];
};

/** Who the action is waiting for, in a few words. Null once it is closed or cancelled. */
export const waitingOn = (x: CorrectiveAction): { who: string; what: string } | null => {
  const owner = x.owner || "The owner";
  switch (statusOf(x)) {
    case "Open": return { who: owner, what: "Start the work" };
    case "In progress": return { who: owner, what: needsRootCause(x.source) && !x.rootCause ? "Record the root cause, finish the work and submit the closure evidence" : "Finish the work and submit the closure evidence" };
    case "Awaiting verification": return { who: "Risk Specialist", what: "Check the evidence and verify that the action addressed the cause" };
    default: return null;
  }
};

/* ─────────────────────────── Tasks ─────────────────────────── */

export interface ActionTask {
  /** The action id, e.g. CA-031 */
  id: string;
  title: string;
  /** What this person is asked to do */
  what: string;
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
}

/** The action work waiting for one person: their own open actions, evidence to verify and extension requests to decide. */
export const actionTasks = (actions: CorrectiveAction[], a: Actor, today: string): ActionTask[] => {
  const out: ActionTask[] = [];
  for (const x of actions) {
    if (!isOpen(x)) continue;
    const can = allowed(x, a);
    const s = statusOf(x);
    const due = dueDate(x) || undefined;
    const overdue = isOverdue(x, today);
    const sev: ActionTask["sev"] = overdue || x.priority === "Critical" ? "high" : x.priority === "Low" ? "low" : "med";
    const push = (what: string, o: Partial<ActionTask> = {}) => out.push({ id: x.id, title: x.desc, what, due, overdue, sev, ...o });
    if (can.has("verify")) push("Verify the closure evidence, or send the action back", { due: undefined, overdue: false, sev: x.priority === "Critical" ? "high" : "med" });
    if (can.has("decideExtension")) push(`Decide the extension request (new date ${x.extension!.newDate})`, { sev: sev === "low" ? "med" : sev });
    if (isOwner(a, x) && (s === "Open" || s === "In progress")) {
      if (isSpecialist(a)) push("Reassign this action: you verify actions, so someone else has to own it");
      else push(s === "Open" ? "Start your action" : needsRootCause(x.source) && !x.rootCause ? "Record the root cause, then submit your closure evidence" : "Finish your action and submit the closure evidence");
    }
  }
  const order = { high: 0, med: 1, low: 2 };
  return out.sort((p, q) => Number(q.overdue) - Number(p.overdue) || order[p.sev] - order[q.sev] || (p.due ?? "9999").localeCompare(q.due ?? "9999"));
};

/* ─────────────────────────── The one tracker ─────────────────────────── */

export type TrackerKind = "action" | "incident" | "treatment";

export interface TrackerRow {
  /** Unique across the list */
  key: string;
  kind: TrackerKind;
  /** CA-031, INC-016-A1, FIN_AC1 */
  id: string;
  /** "Audit finding", "Incident INC-016", "Risk treatment ERM-005" */
  source: string;
  /** The source without its reference, for filtering: "Incident", "Risk treatment" */
  sourceGroup: string;
  desc: string;
  dept: string;
  owner: string;
  /** The original target date */
  target: string;
  /** The date in force (an approved extension replaces the original) */
  due: string;
  priority: string;
  /** Status in the tracker's own words, the same for every kind of row */
  status: ActionStatus;
  /** Status as the module that holds the record words it */
  statusLabel: string;
  open: boolean;
  overdue: boolean;
  /** The date it was closed, when the record has one */
  closedAt?: string;
  /** Linked enterprise risk */
  risk: string | null;
  /** The module that holds the record */
  livesIn: string;
  /** True when the action is worked on in this tracker; false when it must be opened in its own module */
  editable: boolean;
  /** Where to open a read-only row */
  link?: { module: string; tab: string; label: string };
  /** The corrective action itself, for rows of kind "action" */
  action?: CorrectiveAction;
}

const rank = (r: TrackerRow) => (r.overdue ? 0 : r.open ? 1 : 2);

/**
 * One list of every action in the organisation: corrective actions (worked on here), the actions
 * inside incident cases and risk treatment actions (listed here, worked on in their own module).
 * Each record appears once: an incident action or a treatment action is never copied into a corrective action.
 */
export const trackerRows = (actions: CorrectiveAction[], incidents: IncidentEvent[], risks: Risk[], today: string): TrackerRow[] => {
  const rows: TrackerRow[] = [];

  for (const saved of actions) {
    const x = withDept(saved, risks);
    const status = statusOf(x);
    rows.push({
      key: `A:${x.id}`, kind: "action", id: x.id, source: x.source, sourceGroup: x.source, desc: x.desc, dept: x.dept ?? "", owner: x.owner, target: x.target, due: dueDate(x),
      priority: String(x.priority ?? ""), status, statusLabel: status, open: isOpen(x), overdue: isOverdue(x, today),
      closedAt: status === "Closed" ? x.verification?.date : status === "Cancelled" ? x.cancelled?.at.slice(0, 10) : undefined,
      risk: x.risk, livesIn: ACTION_MODULE, editable: true, action: x,
    });
  }

  for (const inc of incidents) {
    if (!inc.ref || inc.status === "Draft" || inc.status === "Duplicate" || inc.status === "Not accepted") continue;
    const caseClosed = inc.status === "Closed";
    const closedOn = caseClosed ? [...inc.history].reverse().find((h) => h.after === "Closed" || /closed/i.test(h.action))?.at.slice(0, 10) : undefined;
    inc.actions.forEach((t, i) => {
      const status: ActionStatus = t.status === "Open" ? "Open" : t.status === "Closed" ? "Closed" : t.status === "Completed with evidence" ? (caseClosed ? "Closed" : "Awaiting verification") : "In progress";
      rows.push({
        key: `I:${inc.id}:${t.ref || i}`, kind: "incident", id: t.ref || `${inc.ref}-A${i + 1}`, source: `Incident ${inc.ref}`, sourceGroup: "Incident", desc: t.title, dept: inc.dept, owner: t.owner, target: t.due, due: t.due,
        priority: t.critical ? "Critical" : "", status, statusLabel: t.status, open: status !== "Closed", overdue: status !== "Closed" && actionOverdue(t, today),
        closedAt: status === "Closed" ? closedOn : undefined, risk: inc.risk.riskId ?? inc.riskReview?.riskId ?? null,
        livesIn: "Incidents & Issues", editable: false, link: { module: "Incidents & Issues", tab: "Cases", label: "Open in Incidents & Issues" },
      });
    });
  }

  for (const r of risks) {
    const w = wfOf(r);
    if (w.stage === "Rejected" || w.stage === "Retired") continue;
    (r.treatments ?? []).forEach((t, i) => {
      // A proposed action is still a plan; it becomes work to track once the plan is approved.
      if (t.approval !== "Approved") return;
      const validated = w.plan.status === "Completed";
      const status: ActionStatus = t.status === "Planned" ? "Open" : t.status === "In Process" ? "In progress" : validated ? "Closed" : "Awaiting verification";
      rows.push({
        key: `T:${r.id}:${t.ref || i}`, kind: "treatment", id: t.ref || `${r.id}-T${i + 1}`, source: `Risk treatment ${r.id}`, sourceGroup: "Risk treatment", desc: t.name, dept: r.dept, owner: t.owner, target: t.end, due: t.end,
        priority: "", status, statusLabel: t.status === "Completed" && !validated ? "Completed · validation due" : t.status, open: status !== "Closed", overdue: t.status !== "Completed" && !!t.end && t.end < today,
        closedAt: status === "Closed" ? t.completedAt : undefined, risk: r.id,
        livesIn: "Enterprise Risk", editable: false, link: { module: "Enterprise Risk", tab: "Treatment", label: "Open in Enterprise Risk → Treatment" },
      });
    });
  }

  return rows.sort((p, q) => rank(p) - rank(q) || (p.due || "9999").localeCompare(q.due || "9999") || p.id.localeCompare(q.id));
};

/** True when a row belongs in a department's view: its own department's actions, and any action the person owns. */
export const inScope = (row: Pick<TrackerRow, "dept" | "owner">, dept: string | null | undefined, name?: string): boolean => !dept || row.dept === dept || (!!name && row.owner === name);

export interface TrackerSummary {
  total: number;
  open: number;
  overdue: number;
  awaiting: number;
  /** Closed with a date in the year given */
  closedThisYear: number;
}

/** The tile figures, all counted from the same list the table shows. */
export const trackerSummary = (rows: TrackerRow[], year: string): TrackerSummary => ({
  total: rows.length,
  open: rows.filter((r) => r.open).length,
  overdue: rows.filter((r) => r.overdue).length,
  awaiting: rows.filter((r) => r.status === "Awaiting verification").length,
  closedThisYear: rows.filter((r) => r.status === "Closed" && !!r.closedAt && r.closedAt.startsWith(year)).length,
});
