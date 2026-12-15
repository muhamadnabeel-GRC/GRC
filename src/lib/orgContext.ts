/**
 * Context of the organization: one living record of who the organization is,
 * what is in scope, who has a stake in it, the issues it faces and the
 * requirements it must meet.
 *
 * The standards ask for this before any risk is assessed (ISO 31000 5.4.1,
 * ISO 22301 4.1 to 4.3, ISO/IEC 27001 4.1 to 4.3). Here it is held as a record
 * rather than a document, so that each issue can point at the risks that answer
 * it, the approved wording is versioned, and the review falls due on a date.
 *
 * The rules are pure: each takes the record and the person acting, and returns
 * either the changed record or the reason the step was refused.
 */
import type { ChangeEntry, Role } from "@/types/domain";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

export type Side = "Internal" | "External";
export type SystemTag = "ERM" | "BCMS" | "ISMS";
export type ContextStatus = "Draft" | "With Risk Committee" | "Approved";
export type RequirementKind = "Law" | "Regulation" | "Standard" | "Contract";

export const SIDES: readonly Side[] = ["Internal", "External"];
export const SYSTEMS: readonly SystemTag[] = ["ERM", "BCMS", "ISMS"];
export const SYSTEM_NAME: Record<SystemTag, string> = { ERM: "Enterprise risk", BCMS: "Business continuity", ISMS: "Information security" };
export const REQUIREMENT_KINDS: readonly RequirementKind[] = ["Law", "Regulation", "Standard", "Contract"];
/** Themes an issue is filed under, so the list can be read by subject. */
export const ISSUE_THEMES: readonly string[] = ["Strategy and governance", "People and skills", "Technology and data", "Suppliers and partners", "Finance and resources", "Legal and regulatory", "Customers and reputation", "Premises and environment"];

/** Months between reviews of the approved context. A significant change calls for one sooner. */
export const REVIEW_MONTHS = 24;
/** Days before the review date at which the review starts to show as due. */
export const REVIEW_NOTICE_DAYS = 90;

export interface ContextExclusion { id: string; what: string; why: string }
export interface ContextParty { id: string; name: string; side: Side; needs: string[] }
export interface ContextIssue { id: string; side: Side; theme: string; text: string; systems: SystemTag[] }
export interface ContextRequirement { id: string; name: string; kind: RequirementKind; applies: string; owner: string }

/** The wording that is approved and versioned. */
export interface ContextContent {
  /** Who the organization is and what it exists to do */
  mandate: string;
  activities: string[];
  services: string[];
  /** In scope */
  locations: string[];
  departments: string[];
  people: string;
  /** Out of scope, each with the reason */
  exclusions: ContextExclusion[];
  parties: ContextParty[];
  issues: ContextIssue[];
  requirements: ContextRequirement[];
  /** The organization's attitude to risk, in a sentence or two. The appetite limit itself is set in Administration. */
  riskAttitude: string;
  /** Reference of the signed document this record was taken from, if there is one */
  sourceRef: string;
}

export interface ContextVersion {
  version: number;
  approvedAt: string;
  approvedBy: string;
  reviewDue: string;
  /** Why this version was opened */
  reason?: string;
  content: ContextContent;
}

export interface OrgContextRecord {
  status: ContextStatus;
  /** Version of the working copy. While the status is Approved it is the version in force. */
  version: number;
  content: ContextContent;
  /** Why the working copy was opened */
  revisionReason?: string;
  submitted?: { by: string; at: string };
  returned?: { by: string; at: string; reason: string };
  /** Approved versions, oldest first. The last one is in force. */
  versions: ContextVersion[];
  /** Risks that answer each issue: issue id → risk ids. Kept outside the versioned wording, because it changes as the register does. */
  links: Record<string, string[]>;
  /** Issues judged not to need a risk: issue id → the reason. */
  noRisk: Record<string, string>;
  /** The last review that confirmed the approved wording without change */
  confirmed?: { at: string; by: string; note: string };
  history: ChangeEntry[];
}

export type Command =
  | { type: "revise"; reason: string }
  | { type: "edit"; content: ContextContent }
  | { type: "discard" }
  | { type: "submit" }
  | { type: "approve"; reviewDue?: string }
  | { type: "sendBack"; reason: string }
  | { type: "confirm"; note: string }
  | { type: "link"; issueId: string; riskId: string }
  | { type: "unlink"; issueId: string; riskId: string }
  | { type: "noRisk"; issueId: string; reason: string };

export type Result = { ok: true; record: OrgContextRecord } | { ok: false; error: string };

export const isSpecialist = (a: Actor): boolean => a.role === "GRC Administrator";
export const isCommittee = (a: Actor): boolean => a.role === "Risk Committee";

const refuse = (error: string): Result => ({ ok: false, error });
const line = (a: Actor, now: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: now, by: a.name, role: a.title, action, ...extra });
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

/** The date `months` after an ISO date, kept inside the month when the day does not exist (31 January + 1 month → 28 February). */
export const addMonths = (iso: string, months: number): string => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 864e5);

/** The approved version in force, if any. */
export const inForce = (r: OrgContextRecord): ContextVersion | undefined => r.versions[r.versions.length - 1];

/** The next free id for a list item: IS-07 after IS-06. */
export const nextItemId = (prefix: string, ids: string[]): string => {
  const max = ids.reduce((m, id) => Math.max(m, id.startsWith(prefix + "-") ? Number(id.slice(prefix.length + 1)) || 0 : 0), 0);
  return `${prefix}-${String(max + 1).padStart(2, "0")}`;
};

/* ─────────────────────────── What a complete context holds ─────────────────────────── */

export interface SectionCheck {
  key: "mandate" | "scope" | "parties" | "issues" | "requirements" | "attitude";
  label: string;
  done: boolean;
  /** What is still missing, when it is not done */
  need: string;
  /** The clauses this section answers */
  clauses: string[];
}

export const sectionChecks = (c: ContextContent): SectionCheck[] => {
  const internal = c.issues.filter((i) => i.side === "Internal").length, external = c.issues.length - internal;
  return [
    { key: "mandate", label: "Mandate and core activities", done: !!c.mandate.trim() && c.activities.length > 0, need: "Describe the mandate and list at least one core activity.", clauses: ["ISO 31000 · 5.4.1", "ISO 22301 · 4.1", "ISO/IEC 27001 · 4.1"] },
    { key: "scope", label: "Scope and exclusions", done: c.locations.length > 0 && c.departments.length > 0 && c.exclusions.every((x) => !!x.why.trim()), need: "Name the locations and departments in scope, and give a reason for every exclusion.", clauses: ["ISO 22301 · 4.3", "ISO/IEC 27001 · 4.3", "ISO 31000 · 6.3.2"] },
    { key: "parties", label: "Interested parties and their needs", done: c.parties.length > 0 && c.parties.every((p) => p.needs.length > 0), need: "List the interested parties, each with at least one need or expectation.", clauses: ["ISO 22301 · 4.2.1", "ISO/IEC 27001 · 4.2"] },
    { key: "issues", label: "Internal and external issues", done: internal > 0 && external > 0, need: "Record at least one internal and one external issue.", clauses: ["ISO 31000 · 5.4.1", "ISO 22301 · 4.1", "ISO/IEC 27001 · 4.1"] },
    { key: "requirements", label: "Legal and regulatory requirements", done: c.requirements.length > 0, need: "List the laws, regulations, standards and contracts that apply.", clauses: ["ISO 22301 · 4.2.2", "ISO/IEC 27001 · 4.2", "ISO/IEC 27001 · A.5.31"] },
    { key: "attitude", label: "Attitude to risk", done: !!c.riskAttitude.trim(), need: "Say in a sentence or two how the organization regards risk.", clauses: ["ISO 31000 · 6.3.4"] },
  ];
};

/* ─────────────────────────── What changed between two wordings ─────────────────────────── */

type Change = { field: string; before: string; after: string };

const listChange = (field: string, before: string[], after: string[]): Change[] => {
  const added = after.filter((x) => !before.includes(x)), removed = before.filter((x) => !after.includes(x));
  return [...added.map((x) => ({ field, before: "—", after: x })), ...removed.map((x) => ({ field, before: x, after: "Removed" }))];
};

const itemChange = <T extends { id: string }>(field: string, before: T[], after: T[], show: (x: T) => string): Change[] => {
  const out: Change[] = [];
  for (const a of after) {
    const b = before.find((x) => x.id === a.id);
    if (!b) out.push({ field: `${field} added`, before: "—", after: show(a) });
    else if (show(b) !== show(a)) out.push({ field: `${field} changed`, before: show(b), after: show(a) });
  }
  for (const b of before) if (!after.some((x) => x.id === b.id)) out.push({ field: `${field} removed`, before: show(b), after: "Removed" });
  return out;
};

const showParty = (p: ContextParty) => `${p.name} (${p.side.toLowerCase()}): ${p.needs.join("; ")}`;
const showIssue = (i: ContextIssue) => `${i.text} (${i.side.toLowerCase()}, ${i.theme}${i.systems.length ? `, ${i.systems.join(" + ")}` : ""})`;
const showRequirement = (q: ContextRequirement) => `${q.name} (${q.kind.toLowerCase()}): ${q.applies}${q.owner ? ` · ${q.owner}` : ""}`;
const showExclusion = (x: ContextExclusion) => `${x.what}: ${x.why}`;

/** Every difference between two wordings, in the words a reader of the history needs. */
export const diffContent = (b: ContextContent, a: ContextContent): Change[] => [
  ...(b.mandate !== a.mandate ? [{ field: "Mandate", before: b.mandate || "—", after: a.mandate || "—" }] : []),
  ...listChange("Core activity", b.activities, a.activities),
  ...listChange("Service", b.services, a.services),
  ...listChange("Location in scope", b.locations, a.locations),
  ...listChange("Department in scope", b.departments, a.departments),
  ...(b.people !== a.people ? [{ field: "People in scope", before: b.people || "—", after: a.people || "—" }] : []),
  ...itemChange("Exclusion", b.exclusions, a.exclusions, showExclusion),
  ...itemChange("Interested party", b.parties, a.parties, showParty),
  ...itemChange("Issue", b.issues, a.issues, showIssue),
  ...itemChange("Requirement", b.requirements, a.requirements, showRequirement),
  ...(b.riskAttitude !== a.riskAttitude ? [{ field: "Attitude to risk", before: b.riskAttitude || "—", after: a.riskAttitude || "—" }] : []),
  ...(b.sourceRef !== a.sourceRef ? [{ field: "Source document", before: b.sourceRef || "—", after: a.sourceRef || "—" }] : []),
];

/** Tidy what was typed: trimmed text, no blank list lines, no duplicate lines. */
export const tidy = (c: ContextContent): ContextContent => {
  const lines = (xs: string[]) => [...new Set(xs.map(clean).filter(Boolean))];
  return {
    mandate: c.mandate.trim(),
    activities: lines(c.activities),
    services: lines(c.services),
    locations: lines(c.locations),
    departments: lines(c.departments),
    people: c.people.trim(),
    exclusions: c.exclusions.map((x) => ({ ...x, what: clean(x.what), why: x.why.trim() })).filter((x) => x.what),
    parties: c.parties.map((p) => ({ ...p, name: clean(p.name), needs: lines(p.needs) })).filter((p) => p.name),
    issues: c.issues.map((i) => ({ ...i, text: i.text.trim(), systems: SYSTEMS.filter((s) => i.systems.includes(s)) })).filter((i) => i.text),
    requirements: c.requirements.map((q) => ({ ...q, name: clean(q.name), applies: q.applies.trim(), owner: clean(q.owner) })).filter((q) => q.name),
    riskAttitude: c.riskAttitude.trim(),
    sourceRef: clean(c.sourceRef),
  };
};

/* ─────────────────────────── Who may do what ─────────────────────────── */

/** Whether the person may take the step now. The screens show a button only when this is true. */
export const allowed = (r: OrgContextRecord, a: Actor, type: Command["type"]): boolean => {
  switch (type) {
    case "revise":
    case "confirm":
      return isSpecialist(a) && r.status === "Approved";
    case "edit":
    case "submit":
      return isSpecialist(a) && r.status === "Draft";
    case "discard":
      return isSpecialist(a) && r.status === "Draft" && r.versions.length > 0;
    case "approve":
    case "sendBack":
      return isCommittee(a) && r.status === "With Risk Committee";
    case "link":
    case "unlink":
    case "noRisk":
      return isSpecialist(a);
  }
};

const WHO: Record<Command["type"], string> = {
  revise: "Only the Risk Specialist can open a new version, and only while the context is approved.",
  confirm: "Only the Risk Specialist can record a review, and only while the context is approved.",
  edit: "Only the Risk Specialist can change the wording, and only while it is a draft.",
  submit: "Only the Risk Specialist can send the draft for approval.",
  discard: "Only the Risk Specialist can discard a draft, and only when an approved version exists to go back to.",
  approve: "Only the Risk Committee can approve the context, once it has been sent to them.",
  sendBack: "Only the Risk Committee can send the context back, once it has been sent to them.",
  link: "Only the Risk Specialist can link an issue to a risk.",
  unlink: "Only the Risk Specialist can remove a link.",
  noRisk: "Only the Risk Specialist can record that an issue needs no risk.",
};

/** Apply one step. Nothing changes when it is refused. */
export const apply = (r: OrgContextRecord, cmd: Command, a: Actor, ctx: { now: string; riskIds?: string[] }): Result => {
  if (!allowed(r, a, cmd.type)) return refuse(WHO[cmd.type]);
  const { now } = ctx, today = now.slice(0, 10);
  const issue = (id: string) => r.content.issues.find((i) => i.id === id);

  switch (cmd.type) {
    case "revise": {
      const reason = cmd.reason.trim();
      if (!reason) return refuse("Say why a new version is needed: the scheduled review, or the change that calls for it.");
      const version = r.version + 1;
      return { ok: true, record: { ...r, status: "Draft", version, revisionReason: reason, submitted: undefined, returned: undefined, history: [...r.history, line(a, now, `Version ${version} opened for revision`, { from: "Approved", to: "Draft", reason })] } };
    }
    case "edit": {
      const content = tidy(cmd.content);
      const changes = diffContent(r.content, content);
      if (!changes.length) return refuse("Nothing was changed.");
      const what = changes.length === 1 ? changes[0].field : `${changes.length} changes`;
      return { ok: true, record: { ...r, content, history: [...r.history, line(a, now, `Draft version ${r.version} updated: ${what}`, { changes })] } };
    }
    case "discard": {
      const current = inForce(r)!;
      return { ok: true, record: { ...r, status: "Approved", version: current.version, content: current.content, revisionReason: undefined, submitted: undefined, returned: undefined, history: [...r.history, line(a, now, `Draft version ${r.version} discarded. Version ${current.version} stays in force`, { from: "Draft", to: "Approved" })] } };
    }
    case "submit": {
      const missing = sectionChecks(r.content).filter((s) => !s.done);
      if (missing.length) return refuse(`The draft is not complete. ${missing.map((s) => s.need).join(" ")}`);
      return { ok: true, record: { ...r, status: "With Risk Committee", submitted: { by: a.name, at: now }, returned: undefined, history: [...r.history, line(a, now, `Version ${r.version} sent to the Risk Committee for approval`, { from: "Draft", to: "With Risk Committee" })] } };
    }
    case "approve": {
      const latest = addMonths(today, REVIEW_MONTHS);
      const reviewDue = cmd.reviewDue || latest;
      if (reviewDue <= today) return refuse("The next review date must be in the future.");
      if (reviewDue > latest) return refuse(`The next review can be no later than ${latest}: the context is reviewed at least every ${REVIEW_MONTHS} months.`);
      const version: ContextVersion = { version: r.version, approvedAt: today, approvedBy: a.name, reviewDue, reason: r.revisionReason, content: r.content };
      return { ok: true, record: { ...r, status: "Approved", versions: [...r.versions, version], revisionReason: undefined, returned: undefined, confirmed: undefined, history: [...r.history, line(a, now, `Version ${r.version} approved. Next review due ${reviewDue}`, { from: "With Risk Committee", to: "Approved" })] } };
    }
    case "sendBack": {
      const reason = cmd.reason.trim();
      if (!reason) return refuse("Say what needs to change before the context can be approved.");
      return { ok: true, record: { ...r, status: "Draft", returned: { by: a.name, at: now, reason }, history: [...r.history, line(a, now, `Version ${r.version} sent back to the Risk Specialist`, { from: "With Risk Committee", to: "Draft", reason })] } };
    }
    case "confirm": {
      const note = cmd.note.trim();
      if (!note) return refuse("Say what was looked at and why no change is needed.");
      const current = inForce(r);
      if (!current) return refuse("There is no approved version to review.");
      const reviewDue = addMonths(today, REVIEW_MONTHS);
      const versions = [...r.versions.slice(0, -1), { ...current, reviewDue }];
      return { ok: true, record: { ...r, versions, confirmed: { at: today, by: a.name, note }, history: [...r.history, line(a, now, `Reviewed with no change needed. Next review due ${reviewDue}`, { reason: note })] } };
    }
    case "link": {
      const i = issue(cmd.issueId);
      if (!i) return refuse("That issue is not in the context.");
      if (ctx.riskIds && !ctx.riskIds.includes(cmd.riskId)) return refuse("That risk is not in the register.");
      const have = r.links[i.id] ?? [];
      if (have.includes(cmd.riskId)) return refuse(`${cmd.riskId} is already linked to this issue.`);
      const noRisk = { ...r.noRisk };
      delete noRisk[i.id];
      return { ok: true, record: { ...r, links: { ...r.links, [i.id]: [...have, cmd.riskId] }, noRisk, history: [...r.history, line(a, now, `Issue ${i.id} linked to ${cmd.riskId}`)] } };
    }
    case "unlink": {
      const have = r.links[cmd.issueId] ?? [];
      if (!have.includes(cmd.riskId)) return refuse("That link does not exist.");
      return { ok: true, record: { ...r, links: { ...r.links, [cmd.issueId]: have.filter((x) => x !== cmd.riskId) }, history: [...r.history, line(a, now, `Link between issue ${cmd.issueId} and ${cmd.riskId} removed`)] } };
    }
    case "noRisk": {
      const i = issue(cmd.issueId);
      if (!i) return refuse("That issue is not in the context.");
      const reason = cmd.reason.trim();
      if (!reason) return refuse("Say why this issue needs no risk in the register.");
      if ((r.links[i.id] ?? []).length) return refuse("This issue already has a linked risk. Remove the link first.");
      return { ok: true, record: { ...r, noRisk: { ...r.noRisk, [i.id]: reason }, history: [...r.history, line(a, now, `Issue ${i.id} recorded as needing no risk`, { reason })] } };
    }
  }
};

/* ─────────────────────────── What the record shows ─────────────────────────── */

export type IssueCover = "linked" | "none-needed" | "open";

/** Whether an issue is answered by a risk, judged not to need one, or still undecided. Links to risks that no longer exist do not count. */
export const issueCover = (r: OrgContextRecord, issueId: string, riskIds?: string[]): IssueCover => {
  const linked = (r.links[issueId] ?? []).filter((id) => !riskIds || riskIds.includes(id));
  return linked.length ? "linked" : r.noRisk[issueId] ? "none-needed" : "open";
};

export interface ReviewState {
  state: "not approved" | "current" | "due soon" | "overdue";
  due?: string;
  /** Days until the review is due; negative when it is late */
  days?: number;
}

export const reviewState = (r: OrgContextRecord, today: string): ReviewState => {
  const v = inForce(r);
  if (!v) return { state: "not approved" };
  const days = daysBetween(today, v.reviewDue);
  return { state: days < 0 ? "overdue" : days <= REVIEW_NOTICE_DAYS ? "due soon" : "current", due: v.reviewDue, days };
};

export interface ContextSummary {
  status: ContextStatus;
  version: number;
  /** Version in force, 0 when none has been approved */
  inForce: number;
  sections: number;
  sectionsDone: number;
  parties: number;
  issues: number;
  issuesLinked: number;
  issuesNoneNeeded: number;
  issuesOpen: number;
  requirements: number;
  review: ReviewState;
}

export const contextSummary = (r: OrgContextRecord, today: string, riskIds?: string[]): ContextSummary => {
  const checks = sectionChecks(r.content);
  const cover = r.content.issues.map((i) => issueCover(r, i.id, riskIds));
  return {
    status: r.status, version: r.version, inForce: inForce(r)?.version ?? 0,
    sections: checks.length, sectionsDone: checks.filter((s) => s.done).length,
    parties: r.content.parties.length, issues: cover.length,
    issuesLinked: cover.filter((c) => c === "linked").length, issuesNoneNeeded: cover.filter((c) => c === "none-needed").length, issuesOpen: cover.filter((c) => c === "open").length,
    requirements: r.content.requirements.length, review: reviewState(r, today),
  };
};

/** Where the record stands on its path, for the progress strip. */
export const progressSteps = (r: OrgContextRecord): { label: string; state: "done" | "current" | "todo"; who: string; note?: string }[] => {
  const at = r.status === "Draft" ? 0 : r.status === "With Risk Committee" ? 1 : 2;
  const v = inForce(r);
  const st = (i: number) => (r.status === "Approved" ? "done" : i < at ? "done" : i === at ? "current" : "todo");
  return [
    { label: "Draft", who: "Risk Specialist", state: st(0), note: r.status === "Draft" && r.returned ? "Sent back" : undefined },
    { label: "Approval", who: "Risk Committee", state: st(1), note: r.status === "With Risk Committee" && r.submitted ? `Sent ${r.submitted.at.slice(0, 10)}` : undefined },
    { label: "In force", who: "Reviewed every two years", state: r.status === "Approved" ? "done" : "todo", note: r.status === "Approved" && v ? `Review due ${v.reviewDue}` : undefined },
  ];
};

/* ─────────────────────────── My Work ─────────────────────────── */

export interface ContextTask {
  id: string;
  title: string;
  what: string;
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
}

const TITLE = "Context of the organization";

/** What the organization context is waiting for from this person. */
export const contextTasks = (r: OrgContextRecord, a: Actor, today: string, riskIds?: string[]): ContextTask[] => {
  const out: ContextTask[] = [];
  if (isCommittee(a) && r.status === "With Risk Committee") out.push({ id: `CTX-v${r.version}`, title: TITLE, what: `Approve version ${r.version} or send it back`, overdue: false, sev: "high" });
  if (!isSpecialist(a)) return out;
  if (r.status === "Draft") out.push({ id: `CTX-v${r.version}`, title: TITLE, what: r.returned ? `Answer the Risk Committee's comments on version ${r.version} and send it again` : `Finish draft version ${r.version} and send it for approval`, overdue: false, sev: r.returned ? "high" : "med" });
  if (r.status === "Approved") {
    const rv = reviewState(r, today);
    if (rv.state === "overdue" || rv.state === "due soon") out.push({ id: `CTX-v${r.version}`, title: TITLE, what: rv.state === "overdue" ? "Carry out the review, which is past its date" : "Carry out the two-yearly review", due: rv.due, overdue: rv.state === "overdue", sev: rv.state === "overdue" ? "high" : "med" });
  }
  const open = r.content.issues.filter((i) => issueCover(r, i.id, riskIds) === "open").length;
  if (open) out.push({ id: "CTX-issues", title: TITLE, what: `Decide whether ${open === 1 ? "1 issue needs" : `${open} issues need`} a risk in the register`, overdue: false, sev: "low" });
  return out;
};

/* ─────────────────────────── For the AI assistant ─────────────────────────── */

const some = (xs: string[], n: number) => (xs.length > n ? `${xs.slice(0, n).join("; ")}; and ${xs.length - n} more` : xs.join("; "));

/**
 * The context in a few lines, for the assistant to reason from. It uses the
 * approved wording when there is one, and says so when only a draft exists.
 */
export const contextBrief = (r: OrgContextRecord, riskIds?: string[]): string => {
  const v = inForce(r);
  const c = v?.content ?? r.content;
  if (!c.mandate && !c.issues.length && !c.parties.length) return "Organization context: not recorded yet.";
  const open = c.issues.filter((i) => issueCover(r, i.id, riskIds) === "open");
  return [
    `Organization context (${v ? `version ${v.version}, approved ${v.approvedAt}, review due ${v.reviewDue}` : "draft, not yet approved"}).`,
    c.mandate && `Mandate: ${c.mandate}`,
    c.activities.length > 0 && `Core activities: ${some(c.activities, 6)}.`,
    c.services.length > 0 && `Services: ${some(c.services, 6)}.`,
    (c.locations.length > 0 || c.departments.length > 0) && `In scope: ${some([...c.locations, ...c.departments], 10)}.`,
    c.exclusions.length > 0 && `Out of scope: ${some(c.exclusions.map((x) => x.what), 5)}.`,
    c.parties.length > 0 && `Interested parties: ${c.parties.map((p) => `${p.name} (${p.side.toLowerCase()}; expects ${some(p.needs, 2)})`).join(" | ")}.`,
    c.issues.length > 0 && `Issues: ${c.issues.map((i) => `${i.id} ${i.text} [${i.side.toLowerCase()}${i.systems.length ? `, ${i.systems.join("+")}` : ""}${(r.links[i.id] ?? []).length ? `, risks ${r.links[i.id].join(", ")}` : ""}]`).join(" | ")}.`,
    open.length > 0 && `Issues with no risk decided yet: ${open.map((i) => i.id).join(", ")}.`,
    c.requirements.length > 0 && `Requirements that apply: ${some(c.requirements.map((q) => q.name), 8)}.`,
    c.riskAttitude && `Attitude to risk: ${c.riskAttitude}`,
  ].filter(Boolean).join(" ");
};

/** An empty record, for an organization that has not written its context yet. */
export const emptyContext = (): OrgContextRecord => ({
  status: "Draft", version: 1,
  content: { mandate: "", activities: [], services: [], locations: [], departments: [], people: "", exclusions: [], parties: [], issues: [], requirements: [], riskAttitude: "", sourceRef: "" },
  versions: [], links: {}, noRisk: {}, history: [],
});
