/**
 * Policies & procedures → drafting and approval workflow.
 *
 *   1 Request → 2 Draft → 3 Finalize → 4 Approval → 5 Published
 *
 * A draft is written by the AI service (see /api/ai/policy-draft) or, when that
 * is not connected, started from a clearly-labelled template. The owner
 * finalizes it and it goes along its approval route:
 *
 *   a department's procedure   Department Head → Risk Specialist
 *   a department's policy      Department Head → Risk Specialist → Risk Committee
 *   an organization-wide policy                  Risk Specialist → Risk Committee
 *
 * Two-person rule: nobody who wrote, edited or sent a draft can approve it at
 * any step. Their step is left out when another approver remains; when none
 * does, the Risk Committee decides. On the last approval the document is
 * published to the library, and every step adds a dated line to the draft's
 * history.
 *
 * Everything here is a pure function so the rules can be tested on their own.
 */
import { DOC_STATE_TEXT, defaultReviewDate, docHistory, docState, nextPolicyId, ownsDoc, retireRefusal, reviewStatus, signature, versionsOf, type Actor } from "@/lib/policyLibrary";
import { MAX_STORED_CHARS, ORG_WIDE } from "@/lib/policyReview";
import type { ChangeEntry, PolicyApprover, PolicyAuthor, PolicyDoc, PolicyDocType, PolicyDraft, PolicyDraftEngine, PolicyDraftEvent, PolicyDraftReference, PolicyDraftSection, PolicyDraftStatus } from "@/types/domain";

/** Standards a draft can be aligned with. `about` is shown next to the name. */
export const STANDARDS: { id: string; about: string }[] = [
  { id: "ISO 27001", about: "Information security" },
  { id: "ISO 22301", about: "Business continuity" },
  { id: "ISO 31000", about: "Risk management" },
  { id: "ISO 9001", about: "Quality management" },
  { id: "ISO/IEC 42001", about: "Governance and use of AI" },
  { id: "NCEMA 7000", about: "Business continuity (UAE)" },
];

export const DRAFT_STEPS: { n: number; label: string; text: string }[] = [
  { n: 1, label: "Request", text: "Say what you need and add anything to build on." },
  { n: 2, label: "Draft", text: "A first draft is written, or a template to fill in." },
  { n: 3, label: "Finalize", text: "Edit it, and settle the points to confirm." },
  { n: 4, label: "Approval", text: "Each approver on its route decides. The writer never approves." },
  { n: 5, label: "Published", text: "It joins the library and is read for risks." },
];

/** Common requests, to get someone started quickly. */
export const QUICK_STARTS: { title: string; type: PolicyDocType; standards: string[]; purpose: string }[] = [
  { title: "Use of AI Tools Policy", type: "Policy", standards: ["ISO/IEC 42001", "ISO 27001"], purpose: "Set the rules for using AI tools at work: which tools are allowed, what information must never be entered, who approves new tools, and how AI-produced work is checked before it is relied on." },
  { title: "Information Security Policy", type: "Policy", standards: ["ISO 27001"], purpose: "State management's commitment to protecting information, the objectives, and everyone's responsibilities for keeping information confidential, accurate and available." },
  { title: "Business Continuity Policy", type: "Policy", standards: ["ISO 22301", "NCEMA 7000"], purpose: "Commit the organization to keeping its critical services running through a disruption, and set out who is responsible for plans, exercises and review." },
  { title: "Risk Management Policy", type: "Policy", standards: ["ISO 31000"], purpose: "Explain how risks are identified, assessed, treated and reported, who owns them, and how much risk the organization is prepared to accept." },
  { title: "Access Control Procedure", type: "Procedure", standards: ["ISO 27001"], purpose: "Describe step by step how access to systems is requested, approved, granted, reviewed and removed, including for joiners, movers and leavers." },
  { title: "Incident Reporting Procedure", type: "Procedure", standards: ["ISO 27001", "ISO 22301"], purpose: "Describe how staff report an incident, how it is assessed and escalated, who is told, and what records are kept." },
];

export interface DraftRequest {
  title: string;
  type: PolicyDocType;
  dept: string;
  owner: string;
  purpose: string;
  standards: string[];
  context: string;
  sourceName?: string;
  sourceText?: string;
  replacesId?: string;
  version?: string;
}

/** What a writer (AI or template) hands back. */
export interface DraftResult {
  title: string;
  summary: string;
  sections: { heading: string; body: string }[];
  toConfirm: string[];
  references: PolicyDraftReference[];
}

export type { Actor };

/** What happens to a draft. The wording of the first eight is also found in saved history, so it does not change. */
export const ACTIONS = {
  requested: "Requested",
  drafted: "Draft written",
  submitted: "Sent for approval",
  deptApproved: "Department review approved",
  /** Saved data only: the single last approval, before the Risk Committee step existed. */
  finalApproved: "Final approval given",
  returned: "Sent back for changes",
  withdrawn: "Withdrawn for editing",
  published: "Published to the library",
  specialistApproved: "Risk Specialist review approved",
  committeeApproved: "Risk Committee approval given",
  /** A draft started from the text of a library document, unchanged. */
  started: "Started from the library document",
} as const;

export const ENGINE_TEXT: Record<PolicyDraftEngine, string> = {
  ai: "Drafted by AI",
  template: "Starter template · AI not connected",
  sample: "Sample draft (demo data)",
  existing: "Text of the library document, unchanged",
};

const event = (actor: Actor, at: string, action: string, more: Partial<PolicyDraftEvent> = {}): PolicyDraftEvent => {
  const { note, ...rest } = more;
  return { at, by: actor.name, role: actor.title, action, ...rest, ...(note ? { note } : {}) };
};

export const nextDraftId = (drafts: Pick<PolicyDraft, "id">[]): string =>
  `DRF-${String(Math.max(0, ...drafts.map((d) => parseInt(d.id.replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0")}`;

/** "2.0" → "3.0"; anything unexpected is left alone. */
export const bumpVersion = (v: string): string => {
  const m = /^(\d+)(?:\.\d+)*$/.exec(v.trim());
  return m ? `${Number(m[1]) + 1}.0` : v;
};

const asAuthor = (a: Actor): PolicyAuthor => ({ name: a.name, role: a.role, dept: a.dept });

export const newDraft = (req: DraftRequest, drafts: Pick<PolicyDraft, "id">[], actor: Actor, now: string): PolicyDraft => ({
  id: nextDraftId(drafts),
  title: req.title.trim(),
  type: req.type,
  dept: req.dept,
  owner: req.owner.trim(),
  purpose: req.purpose.trim(),
  standards: req.standards,
  context: req.context.trim(),
  ...(req.sourceText?.trim() ? { sourceName: req.sourceName, sourceText: req.sourceText.trim().slice(0, MAX_STORED_CHARS) } : {}),
  ...(req.replacesId ? { replacesId: req.replacesId } : {}),
  sections: [],
  checks: [],
  references: [],
  version: req.version?.trim() || "1.0",
  // Policies are reviewed every two years and procedures every year, unless the owner sets another date.
  reviewDate: defaultReviewDate(req.type, now),
  status: "Drafting",
  requestedBy: actor.name,
  created: now,
  updated: now,
  history: [event(actor, now, ACTIONS.requested)],
  authors: [asAuthor(actor)],
});

/** Put a written draft into the record. The requester's own title is kept. */
export const applyResult = (d: PolicyDraft, engine: PolicyDraftEngine, r: DraftResult, actor: Actor, now: string): PolicyDraft => ({
  ...d,
  title: d.title || r.title.trim(),
  engine,
  summary: r.summary.trim(),
  sections: r.sections.filter((s) => s.heading.trim() || s.body.trim()).map((s, i) => ({ id: `s${i + 1}`, heading: s.heading.trim(), body: s.body.trim() })),
  checks: r.toConfirm.map((t) => t.trim()).filter(Boolean).map((text, i) => ({ id: `c${i + 1}`, text, done: false })),
  references: r.references.filter((x) => x.standard.trim() && (x.clause.trim() || x.covers.trim())),
  updated: now,
  history: [...hist(d), event(actor, now, ACTIONS.drafted, { note: engine === "ai" ? "Written by the AI service" : "Started from the template because AI is not connected" })],
});

/* ─────────────────────────── Reading a draft ─────────────────────────── */

/** A draft's history; drafts saved without one read as empty. */
const hist = (d: Pick<PolicyDraft, "history">): PolicyDraftEvent[] => d.history ?? [];

const STAGE_STATUS: Record<PolicyApprover, PolicyDraftStatus> = {
  "Department Head": "Department review",
  "Risk Specialist": "Risk Specialist review",
  "Risk Committee": "Risk Committee approval",
};
const ORDER: Record<PolicyApprover, number> = { "Department Head": 0, "Risk Specialist": 1, "Risk Committee": 2 };

/** The approver a status is waiting for. Saved "Final approval" was the administrator's step, so it reads as the Risk Specialist's. */
export const stageOf = (status: PolicyDraftStatus): PolicyApprover | null =>
  status === "Department review" ? "Department Head" : status === "Risk Specialist review" || status === "Final approval" ? "Risk Specialist" : status === "Risk Committee approval" ? "Risk Committee" : null;

/** The status as shown on screen. */
export const statusLabel = (status: PolicyDraftStatus): string => (status === "Final approval" ? "Risk Specialist review" : status);

export const inApproval = (d: Pick<PolicyDraft, "status">): boolean => stageOf(d.status) !== null;

/** Which of the five steps the draft is on. */
export const draftStep = (d: Pick<PolicyDraft, "status" | "sections">): number => {
  if (d.status === "Published") return 5;
  if (inApproval(d)) return 4;
  return d.sections.length ? 3 : 2;
};

const PLACEHOLDER = /\[[^\]\n]{2,}\]/g;
export const placeholderCount = (d: Pick<PolicyDraft, "sections">): number => d.sections.reduce((n, s) => n + (s.body.match(PLACEHOLDER)?.length ?? 0) + (s.heading.match(PLACEHOLDER)?.length ?? 0), 0);

/** What stops a draft going for approval (blockers) and what the owner should look at first (warnings). */
export const readiness = (d: PolicyDraft): { blockers: string[]; warnings: string[] } => {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!d.title.trim()) blockers.push("Give the document a title.");
  if (!d.sections.length) blockers.push("There is no draft text yet.");
  const empty = d.sections.filter((s) => !s.heading.trim() || !s.body.trim()).length;
  if (empty) blockers.push(`${empty} section${empty === 1 ? " is" : "s are"} missing a heading or text.`);
  if (!d.owner.trim()) blockers.push("Name the document owner.");
  if (!d.reviewDate) blockers.push("Set the next review date.");
  if (d.replacesId && !d.changeSummary?.trim()) blockers.push("Say what changed in this version.");
  const open = d.checks.filter((c) => !c.done).length;
  if (open) blockers.push(`${open} point${open === 1 ? "" : "s"} to confirm ${open === 1 ? "is" : "are"} still open.`);
  const ph = placeholderCount(d);
  if (ph) warnings.push(`${ph} placeholder${ph === 1 ? "" : "s"} in [square brackets] still in the text.`);
  return { blockers, warnings };
};

/* ─────────────────────────── Authors: the two-person rule ─────────────────────────── */

const WROTE: string[] = [ACTIONS.requested, ACTIONS.drafted, ACTIONS.submitted, ACTIONS.started];

/** Job titles the demo people carried before authors were recorded with their role. */
const seatFromTitle = (title: string): Pick<PolicyAuthor, "role" | "dept"> => {
  const head = /^Head of (.+)$/.exec(title ?? "");
  if (head) return { role: "Department Head", dept: head[1] };
  if (title === "GRC Director") return { role: "GRC Administrator" };
  return {};
};

/**
 * Everyone who wrote, edited or sent the draft. None of them can approve it.
 * Drafts saved before authors were recorded are read from who requested them
 * and from their history.
 */
export const authorsOf = (d: Pick<PolicyDraft, "authors" | "requestedBy" | "history">): PolicyAuthor[] => {
  const out: PolicyAuthor[] = [];
  const add = (a: PolicyAuthor) => {
    if (a.name && !out.some((x) => x.name === a.name)) out.push(a);
  };
  (d.authors ?? []).forEach(add);
  const first = hist(d).find((h) => h.by === d.requestedBy);
  add({ name: d.requestedBy, ...(first ? seatFromTitle(first.role) : {}) });
  hist(d).filter((h) => WROTE.includes(h.action)).forEach((h) => add({ name: h.by, ...seatFromTitle(h.role) }));
  return out;
};

export const isAuthor = (d: Pick<PolicyDraft, "authors" | "requestedBy" | "history">, actor: Pick<Actor, "name">): boolean => !!actor.name && authorsOf(d).some((a) => a.name === actor.name);

const withAuthor = (d: Pick<PolicyDraft, "authors" | "requestedBy" | "history">, actor: Actor): PolicyAuthor[] => (isAuthor(d, actor) ? authorsOf(d) : [...authorsOf(d), asAuthor(actor)]);

/* ─────────────────────────── Approval route ─────────────────────────── */

const holds = (a: Pick<PolicyAuthor, "role" | "dept">, key: PolicyApprover, d: Pick<PolicyDraft, "dept">): boolean =>
  key === "Department Head" ? a.role === "Department Head" && a.dept === d.dept : key === "Risk Specialist" ? a.role === "GRC Administrator" : a.role === "Risk Committee";

interface Planned {
  key: PolicyApprover;
  /** Left out because the person who holds it wrote or sent the draft. */
  skipped: boolean;
  /** Added because every other approver wrote or sent the draft. */
  fallback?: boolean;
}

type RouteInput = Pick<PolicyDraft, "type" | "dept">;

/**
 * Who approves, in order:
 *   a department's document starts with its Department Head;
 *   every document is reviewed by the Risk Specialist;
 *   a policy is approved by the Risk Committee last.
 * A step whose holder wrote or sent the draft is left out. If that leaves no
 * one, the Risk Committee decides.
 */
const plan = (d: RouteInput, authors: PolicyAuthor[]): Planned[] => {
  const keys: PolicyApprover[] = [...(d.dept !== ORG_WIDE ? (["Department Head"] as const) : []), "Risk Specialist", ...(d.type === "Policy" ? (["Risk Committee"] as const) : [])];
  const steps: Planned[] = keys.map((key) => ({ key, skipped: authors.some((a) => holds(a, key, d)) }));
  if (steps.every((s) => s.skipped)) {
    const committee = steps.find((s) => s.key === "Risk Committee");
    if (committee) committee.skipped = false;
    else steps.push({ key: "Risk Committee", skipped: false, fallback: true });
  }
  return steps;
};

type DraftLike = Pick<PolicyDraft, "type" | "dept" | "status" | "authors" | "requestedBy" | "history">;

/** The approver the draft is waiting for now, or null when it is not with one. */
export const currentApprover = (d: DraftLike): PolicyApprover | null => {
  const want = stageOf(d.status);
  if (!want) return null;
  const live = plan(d, authorsOf(d)).filter((s) => !s.skipped);
  return (live.find((s) => ORDER[s.key] >= ORDER[want]) ?? live[live.length - 1]).key;
};

/** The history since the draft was last sent for approval. */
const roundOf = (d: Pick<PolicyDraft, "history">): PolicyDraftEvent[] => {
  const h = hist(d);
  const from = h.map((x) => x.action).lastIndexOf(ACTIONS.submitted);
  return from < 0 ? [] : h.slice(from);
};

/** The approver step an approval line belongs to; null for any other line. */
const approvalOf = (e: PolicyDraftEvent): PolicyApprover | null =>
  e.action === ACTIONS.deptApproved ? "Department Head" : e.action === ACTIONS.specialistApproved || e.action === ACTIONS.finalApproved ? "Risk Specialist" : e.action === ACTIONS.committeeApproved ? "Risk Committee" : null;

const APPROVED: Record<PolicyApprover, string> = { "Department Head": ACTIONS.deptApproved, "Risk Specialist": ACTIONS.specialistApproved, "Risk Committee": ACTIONS.committeeApproved };
const STEP_LABEL: Record<PolicyApprover, string> = { "Department Head": "Department Head review", "Risk Specialist": "Risk Specialist review", "Risk Committee": "Risk Committee approval" };

/** Who holds an approver step, in words. */
export const approverName = (key: PolicyApprover, dept: string): string => (key === "Department Head" ? `Head of ${dept}` : key);

export interface RouteStep {
  key: PolicyApprover;
  /** "Department Head review" */
  label: string;
  /** "Head of Finance" */
  who: string;
  state: "done" | "current" | "todo" | "skipped";
  /** Who approved at this step, and when, once it is done. */
  by?: string;
  at?: string;
  /** Why the step is skipped, or why the Risk Committee was added. */
  note?: string;
}

const SKIP_AUTHOR = "Wrote or sent the draft, so cannot approve it";

/**
 * The draft's approval route as data: each approver in order and where each
 * stands. While the draft is still being written, pass the person about to
 * send it to see the route it would take.
 */
export const approvalRoute = (d: DraftLike, sender?: Actor): RouteStep[] => {
  const waiting = currentApprover(d);
  const published = d.status === "Published";
  const authors = sender && !waiting && !published ? withAuthor(d, sender) : authorsOf(d);
  const round = roundOf(d);
  const approved = (key: PolicyApprover) => round.find((e) => approvalOf(e) === key);
  const step = (s: Planned, state: RouteStep["state"], note?: string): RouteStep => {
    const e = state === "done" ? approved(s.key) : undefined;
    const why = note ?? (s.fallback ? "Decides because every other approver wrote or sent the draft" : undefined);
    return { key: s.key, label: STEP_LABEL[s.key], who: approverName(s.key, d.dept), state, ...(e ? { by: e.by, at: e.at } : {}), ...(why ? { note: why } : {}) };
  };
  const steps = plan(d, authors);
  // Once published, show what happened: the approvals on record, and the steps left out because of who wrote it.
  if (published) return steps.filter((s) => approved(s.key) || s.skipped).map((s) => (approved(s.key) ? step(s, "done") : step(s, "skipped", SKIP_AUTHOR)));
  return steps.map((s) => {
    if (s.skipped) return step(s, "skipped", SKIP_AUTHOR);
    if (!waiting || ORDER[s.key] > ORDER[waiting]) return step(s, "todo");
    if (s.key === waiting) return step(s, "current");
    return approved(s.key) ? step(s, "done") : step(s, "skipped", "Not needed when this was sent");
  });
};

/** One step of a progress line; the shape the shared ProgressTrack draws. */
export interface TrackStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  who?: string;
  note?: string;
}

/** Draft → each approver on its route → Published, with the step the draft is waiting at marked. */
export const draftTrack = (d: PolicyDraft, sender?: Actor): TrackStep[] => {
  const writing = !inApproval(d) && d.status !== "Published";
  return [
    { label: "Draft", who: d.requestedBy, state: writing ? "current" : "done", ...(d.status === "Changes requested" ? { note: "Sent back for changes" } : {}) },
    ...approvalRoute(d, sender).map((s): TrackStep => ({
      label: s.key,
      state: s.state,
      ...(s.who !== s.key ? { who: s.who } : {}),
      note: s.state === "done" ? (s.by ? `${s.by} · ${(s.at ?? "").slice(0, 10)}` : "Approved") : s.state === "current" ? "Waiting for a decision" : s.state === "skipped" ? "Not needed" : undefined,
    })),
    { label: "Published", state: d.status === "Published" ? "done" : "todo", ...(d.publishedId ? { note: d.publishedId } : {}) },
  ];
};

/** In one sentence, where a draft will go: "Head of Finance, then Risk Specialist". */
export const routeText = (route: RouteStep[]): string => route.filter((s) => s.state !== "skipped").map((s) => s.who).join(", then ");

/* ─────────────────────────── Who may do what ─────────────────────────── */

const sees = (actor: Pick<Actor, "role">) => actor.role === "GRC Administrator" || actor.role === "Risk Committee";

export const canSee = (d: Pick<PolicyDraft, "dept">, actor: Actor): boolean => sees(actor) || d.dept === actor.dept || d.dept === ORG_WIDE;

/** Whether this person may start a draft for this department. The Risk Committee approves, so it does not write. */
export const canStartDraft = (actor: Actor, dept?: string): boolean => actor.role !== "Risk Committee" && (dept === undefined || actor.role === "GRC Administrator" || dept === actor.dept);

export const canEdit = (d: PolicyDraft, actor: Actor): boolean =>
  (d.status === "Drafting" || d.status === "Changes requested") && actor.role !== "Risk Committee" && (actor.role === "GRC Administrator" || d.dept === actor.dept || (d.dept === ORG_WIDE && d.requestedBy === actor.name));

/**
 * Whether this person can approve or send back at the current step. Nobody who
 * wrote, edited or sent the draft can. `onBehalf` = the Risk Specialist
 * standing in for the department head, which needs a reason.
 */
export const canDecide = (d: DraftLike, actor: Pick<Actor, "role" | "dept"> & Partial<Pick<Actor, "name">>): { onBehalf: boolean } | null => {
  const key = currentApprover(d);
  if (!key || isAuthor(d, { name: actor.name ?? "" })) return null;
  if (key === "Department Head") {
    if (actor.role === "Department Head" && actor.dept === d.dept) return { onBehalf: false };
    if (actor.role === "GRC Administrator") return { onBehalf: true };
  }
  if (key === "Risk Specialist" && actor.role === "GRC Administrator") return { onBehalf: false };
  if (key === "Risk Committee" && actor.role === "Risk Committee") return { onBehalf: false };
  return null;
};

/** Why this person cannot decide on the draft now, in plain words. */
export const decideRefusal = (d: DraftLike, actor: Actor): string | null => {
  if (canDecide(d, actor)) return null;
  const key = currentApprover(d);
  if (!key) return "This draft is not waiting for approval.";
  const who = approverName(key, d.dept);
  return isAuthor(d, actor) ? `You wrote or sent this draft, so you cannot approve it or send it back. It is with the ${who}.` : `This is waiting for the ${who}.`;
};

/**
 * Whether the draft is waiting on this person: an approval that is theirs to
 * give, or their own draft sent back to them. The Risk Specialist standing in
 * for a department head does not count.
 */
export const needsMe = (d: PolicyDraft, actor: Actor): boolean => {
  if (!canSee(d, actor)) return false;
  const who = canDecide(d, actor);
  if (who) return !who.onBehalf;
  return d.status === "Changes requested" && isAuthor(d, actor);
};

export const canWithdraw = (d: PolicyDraft, actor: Actor): boolean => inApproval(d) && (isAuthor(d, actor) || actor.role === "GRC Administrator" || d.dept === actor.dept);

const wasSent = (d: PolicyDraft): boolean => d.status !== "Drafting" || hist(d).some((h) => h.action === ACTIONS.submitted);

/** Why this draft cannot be deleted by this person, or null when it can. Only a draft that was never sent can be, and only by someone who wrote it. */
export const removeRefusal = (d: PolicyDraft, actor: Actor): string | null => {
  if (wasSent(d)) return "This draft has been sent for approval, so it is kept as a record and cannot be deleted.";
  if (!isAuthor(d, actor)) return "Only the person who wrote this draft can delete it.";
  return null;
};

/* ─────────────────────────── Steps ─────────────────────────── */

export type DraftCommand = { type: "submit" } | { type: "withdraw" } | { type: "approve"; note?: string } | { type: "return"; reason: string };
/** `publish` is true when the last approval was just given and the document should go to the library. */
export type DraftOutcome = { ok: true; draft: PolicyDraft; publish: boolean } | { ok: false; error: string };

/** What this person may do with the draft now. The screens show a button only when its name is in here. */
export const draftAllowed = (d: PolicyDraft, actor: Actor): Set<"edit" | "submit" | "withdraw" | "approve" | "return" | "remove"> => {
  const out = new Set<"edit" | "submit" | "withdraw" | "approve" | "return" | "remove">();
  if (canEdit(d, actor)) out.add("edit").add("submit");
  if (canWithdraw(d, actor)) out.add("withdraw");
  if (canDecide(d, actor)) out.add("approve").add("return");
  if (!removeRefusal(d, actor)) out.add("remove");
  return out;
};

const submitStep = (d: PolicyDraft, actor: Actor, now: string): DraftOutcome => {
  if (!canEdit(d, actor)) {
    if (inApproval(d)) return { ok: false, error: "This draft is already with an approver." };
    if (d.status === "Published") return { ok: false, error: "This draft is already published." };
    if (actor.role === "Risk Committee") return { ok: false, error: "The Risk Committee approves documents, so it does not write or send drafts." };
    return { ok: false, error: `Only the Risk Specialist or ${d.dept === ORG_WIDE ? "the person who requested it" : `someone in ${d.dept}`} can send this draft.` };
  }
  const { blockers } = readiness(d);
  if (blockers.length) return { ok: false, error: `Not ready to send. ${blockers[0]}` };
  const authors = withAuthor(d, actor);
  const steps = plan(d, authors);
  const first = steps.find((s) => !s.skipped) ?? steps[steps.length - 1];
  const left = steps.filter((s) => s.skipped).map((s) => approverName(s.key, d.dept));
  const note = [
    left.length ? `${left.join(" and ")} wrote or sent it, so ${left.length === 1 ? "that step is" : "those steps are"} left out` : "",
    first.fallback ? "The Risk Committee decides because no other approver is left" : "",
  ].filter(Boolean).join(". ");
  const status = STAGE_STATUS[first.key];
  return { ok: true, publish: false, draft: { ...d, status, authors, updated: now, history: [...hist(d), event(actor, now, ACTIONS.submitted, { from: statusLabel(d.status), to: status, note })] } };
};

const withdrawStep = (d: PolicyDraft, actor: Actor, now: string): DraftOutcome => {
  if (!inApproval(d)) return { ok: false, error: "Only a draft that is with an approver can be withdrawn." };
  if (!canWithdraw(d, actor)) return { ok: false, error: "Only the people who wrote this draft, its department or the Risk Specialist can withdraw it." };
  return { ok: true, publish: false, draft: { ...d, status: "Drafting", updated: now, history: [...hist(d), event(actor, now, ACTIONS.withdrawn, { from: statusLabel(d.status), to: "Drafting" })] } };
};

const decideStep = (d: PolicyDraft, decision: "approve" | "return", actor: Actor, note: string, now: string): DraftOutcome => {
  const who = canDecide(d, actor);
  const key = currentApprover(d);
  if (!who || !key) return { ok: false, error: decideRefusal(d, actor) ?? "This draft is not waiting for approval." };
  const comment = note.trim();
  const from = STAGE_STATUS[key];
  if (decision === "return") {
    if (!comment) return { ok: false, error: "Say what needs to change, so the author knows what to do." };
    return { ok: true, publish: false, draft: { ...d, status: "Changes requested", updated: now, history: [...hist(d), event(actor, now, ACTIONS.returned, { from, to: "Changes requested", reason: comment, note: comment, stage: key })] } };
  }
  if (who.onBehalf && !comment) return { ok: false, error: `Say why you are deciding in place of the Head of ${d.dept}.` };
  const live = plan(d, authorsOf(d)).filter((s) => !s.skipped);
  const next = live.find((s) => ORDER[s.key] > ORDER[key]);
  const line = event(actor, now, APPROVED[key], {
    from,
    ...(next ? { to: STAGE_STATUS[next.key] } : {}),
    stage: key,
    ...(who.onBehalf ? { note: "Approved on behalf of the department head", reason: comment } : comment ? { note: comment } : {}),
  });
  // The last approval leaves the status alone: publishing moves it on (see markPublished).
  return { ok: true, publish: !next, draft: { ...d, status: next ? STAGE_STATUS[next.key] : from, updated: now, history: [...hist(d), line] } };
};

/** Apply one step as this person. Nothing changes when it is refused; the reason is in `error`. */
export const draftCommand = (d: PolicyDraft, cmd: DraftCommand, actor: Actor, now: string): DraftOutcome => {
  switch (cmd.type) {
    case "submit": return submitStep(d, actor, now);
    case "withdraw": return withdrawStep(d, actor, now);
    case "approve": return decideStep(d, "approve", actor, cmd.note ?? "", now);
    case "return": return decideStep(d, "return", actor, cmd.reason, now);
  }
};

/** Send for approval. The draft comes back unchanged when that is refused. */
export const submit = (d: PolicyDraft, actor: Actor, now: string): PolicyDraft => {
  const res = submitStep(d, actor, now);
  return res.ok ? res.draft : d;
};

export const withdraw = (d: PolicyDraft, actor: Actor, now: string): PolicyDraft => {
  const res = withdrawStep(d, actor, now);
  return res.ok ? res.draft : d;
};

/**
 * Approve or send back at the current step. Sending back needs a comment so
 * the author knows what to change. `publish` is true when the last approval
 * was just given and the document should go to the library. The draft comes
 * back unchanged when the decision is refused.
 */
export const decide = (d: PolicyDraft, decision: "approve" | "return", actor: Actor, note: string, now: string): { draft: PolicyDraft; publish: boolean } => {
  const res = decideStep(d, decision, actor, note, now);
  return res.ok ? { draft: res.draft, publish: res.publish } : { draft: d, publish: false };
};

/**
 * Save an edit as this person. Only the text and document details change: the
 * status, who requested it and its history stay as they are, and the editor is
 * recorded as an author, so they cannot approve it later.
 */
export const editDraft = (existing: PolicyDraft | undefined, next: PolicyDraft, actor: Actor): { ok: true; draft: PolicyDraft } | { ok: false; error: string } => {
  if (!existing) {
    if (!canStartDraft(actor, next.dept)) return { ok: false, error: actor.role === "Risk Committee" ? "The Risk Committee approves documents, so it does not write drafts." : `You can start drafts for ${actor.dept} only.` };
    return { ok: true, draft: { ...next, status: "Drafting", requestedBy: actor.name, authors: withAuthor({ ...next, requestedBy: actor.name }, actor) } };
  }
  if (!canEdit(existing, actor)) return { ok: false, error: inApproval(existing) ? "This draft is with an approver. Withdraw it to edit it." : "You cannot edit this draft." };
  return {
    ok: true,
    draft: {
      ...next,
      id: existing.id,
      publishedId: existing.publishedId,
      status: existing.status,
      requestedBy: existing.requestedBy,
      created: existing.created,
      ...(existing.replacesId ? { replacesId: existing.replacesId } : {}),
      history: hist(next).length >= hist(existing).length ? hist(next) : hist(existing),
      authors: withAuthor(existing, actor),
    },
  };
};

/** The reviewer's comment the author needs to act on, if the draft was sent back. */
export const returnNote = (d: PolicyDraft): PolicyDraftEvent | undefined => (d.status === "Changes requested" ? [...hist(d)].reverse().find((h) => h.action === ACTIONS.returned) : undefined);

/** The draft's history in the shape the shared change-history list shows. Works for lines saved before reasons were kept apart. */
export const draftHistory = (d: Pick<PolicyDraft, "history">): ChangeEntry[] =>
  hist(d).map((h) => {
    const reason = h.reason ?? (h.action === ACTIONS.returned ? h.note : undefined);
    const extra = h.note && h.note !== reason ? h.note : "";
    return { at: h.at, by: h.by, role: h.role, action: extra ? `${h.action}. ${extra}` : h.action, ...(h.from ? { from: h.from } : {}), ...(h.to ? { to: h.to } : {}), ...(reason ? { reason } : {}), ...(h.changes ? { changes: h.changes } : {}) };
  });

/** The document as plain text, with numbered headings. */
export const draftText = (d: Pick<PolicyDraft, "sections">): string => d.sections.map((s, i) => `${i + 1}. ${s.heading.trim()}\n${s.body.trim()}`).join("\n\n");

/* ─────────────────────────── From a draft to the library, and back ─────────────────────────── */

/**
 * The library record for an approved draft. A new version takes the place of
 * the document it revises, and the earlier version stays as a line in the
 * version history. `now` is the date and time for the history line.
 */
export const toPolicyDoc = (d: PolicyDraft, policies: PolicyDoc[], actor: Actor, today: string, now: string = today): PolicyDoc => {
  const found = d.replacesId ? policies.find((p) => p.id === d.replacesId) : undefined;
  // A document retired while its new version was being approved stays retired; the draft is published as a new document.
  const replaced = found && !found.retired ? found : undefined;
  const text = draftText(d);
  const stored = text.slice(0, MAX_STORED_CHARS);
  const sameText = !!replaced && replaced.text === stored;
  const approvers = roundOf(d).filter((e) => approvalOf(e)).map((e) => signature(e.by, e.role));
  const me = signature(actor.name, actor.title);
  const approvedBy = [...new Set([...approvers, me])].join("; ");
  const version = d.version.trim() || "1.0";
  const summary = d.changeSummary?.trim() || (replaced ? "New version" : "First version");
  return {
    id: replaced?.id ?? nextPolicyId(policies),
    title: d.title.trim(),
    type: d.type,
    dept: d.dept,
    owner: d.owner.trim() || "To be assigned",
    version,
    reviewDate: d.reviewDate || defaultReviewDate(d.type, today),
    ...(sameText && replaced?.fileName ? { fileName: replaced.fileName } : {}),
    text: stored,
    chars: text.length,
    added: replaced?.added ?? today,
    // What was read from the earlier text still holds only when the text has not changed.
    ...(sameText && replaced?.review ? { review: replaced.review } : {}),
    approvedBy,
    approvedOn: today,
    draftId: d.id,
    ...(d.standards.length ? { standards: d.standards } : {}),
    ...(replaced?.importedBy ? { importedBy: replaced.importedBy } : {}),
    ...(replaced?.importedOn ? { importedOn: replaced.importedOn } : {}),
    versions: [...(replaced ? versionsOf(replaced) : []), { version, date: today, approvedBy, summary }],
    history: [
      ...(replaced ? docHistory(replaced) : []),
      {
        at: now,
        by: actor.name,
        role: actor.title,
        action: `Version ${version} approved and published. ${summary}`,
        ...(replaced ? { from: `${DOC_STATE_TEXT[docState(replaced)]}, version ${replaced.version}` } : {}),
        to: `Approved, version ${version}`,
      },
    ],
  };
};

export const markPublished = (d: PolicyDraft, docId: string, actor: Actor, now: string): PolicyDraft => ({
  ...d,
  status: "Published",
  publishedId: docId,
  updated: now,
  history: [...hist(d), event(actor, now, ACTIONS.published, { from: statusLabel(d.status), to: "Published", note: `${docId} · version ${d.version}` })],
});

/**
 * Split a document's text into sections at its numbered headings ("1. Purpose",
 * "2. Scope", … each on its own line after a blank line). Text without them
 * becomes one section. Putting the sections back together gives the same text.
 */
export const sectionsFromText = (text: string): PolicyDraftSection[] => {
  const blocks = text.trim().split(/\n\s*\n/);
  const out: { heading: string; body: string[] }[] = [];
  for (const block of blocks) {
    const m = /^(\d+)\.[ \t]+(\S[^\n]*)(?:\n([\s\S]*))?$/.exec(block);
    if (m && Number(m[1]) === out.length + 1) out.push({ heading: m[2].trim(), body: m[3] ? [m[3]] : [] });
    else if (out.length) out[out.length - 1].body.push(block);
    else return [{ id: "s1", heading: "Document text", body: text.trim() }];
  }
  return out.map((s, i) => ({ id: `s${i + 1}`, heading: s.heading, body: s.body.join("\n\n").trim() }));
};

/** The draft, still being written or with an approver, that would replace this document. */
export const openDraftFor = (docId: string, drafts: PolicyDraft[]): PolicyDraft | undefined => drafts.find((d) => d.replacesId === docId && d.status !== "Published");

export type DocAction = "approve" | "review" | "revise" | "read" | "retire";

/**
 * What this person may do with a library document now:
 *   approve → send an imported document for approval, text unchanged
 *   review  → start the periodic review of an approved document, text unchanged
 *   revise  → draft a new version
 *   read    → have it read for the risks it raises
 *   retire  → take it out of use
 */
export const docAllowed = (p: PolicyDoc, actor: Actor, drafts: PolicyDraft[]): Set<DocAction> => {
  const out = new Set<DocAction>();
  if (p.retired) return out;
  if (!retireRefusal(p, actor)) out.add("retire");
  if (actor.role !== "Risk Committee" && (actor.role === "GRC Administrator" || p.dept === actor.dept || p.dept === ORG_WIDE)) out.add("read");
  if (!canStartDraft(actor, p.dept) || openDraftFor(p.id, drafts)) return out;
  out.add("revise").add(docState(p) === "Imported" ? "approve" : "review");
  return out;
};

/**
 * Start a draft from a library document with its text unchanged: to put an
 * imported document through approval here, or for the periodic review of an
 * approved one. It follows the normal approval route from there.
 */
export const draftFromDocument = (p: PolicyDoc, drafts: PolicyDraft[], actor: Actor, now: string): { ok: true; draft: PolicyDraft } | { ok: false; error: string } => {
  if (p.retired) return { ok: false, error: "This document is retired." };
  const open = openDraftFor(p.id, drafts);
  if (open) return { ok: false, error: `${open.id} is already in progress for this document.` };
  if (!canStartDraft(actor, p.dept)) return { ok: false, error: actor.role === "Risk Committee" ? "The Risk Committee approves documents, so it does not send them for approval." : p.dept === ORG_WIDE ? "Only the Risk Specialist can send a document that applies to every department for approval." : `Only the Risk Specialist or someone in ${p.dept} can send this document for approval.` };
  const imported = docState(p) === "Imported";
  const today = now.slice(0, 10);
  const cut = p.chars > p.text.length ? " Only the first part of this long document is kept here." : "";
  const kept = imported ? reviewStatus(p, today) : undefined;
  return {
    ok: true,
    draft: {
      id: nextDraftId(drafts),
      title: p.title,
      type: p.type,
      dept: p.dept,
      owner: unassignedOwner(p.owner) ? "" : p.owner,
      purpose: imported ? "Approve this imported document in this system." : "Periodic review of the current version.",
      standards: p.standards ?? [],
      context: "",
      replacesId: p.id,
      engine: "existing",
      summary: `${imported ? "This is the imported text, unchanged. Read it through, correct anything that is out of date, then send it for approval." : "This is the current text, unchanged. Read it through, update anything that is out of date, then send it for approval."}${cut}`,
      sections: sectionsFromText(p.text),
      checks: [],
      references: [],
      version: p.version,
      // An imported document keeps its own review date while that is still ahead; otherwise the standard interval starts today.
      reviewDate: kept && kept.days > 0 ? kept.date : defaultReviewDate(p.type, today),
      changeSummary: imported ? "Imported document approved in this system. No change to the text." : "Periodic review. No change to the text.",
      status: "Drafting",
      requestedBy: actor.name,
      created: now,
      updated: now,
      history: [event(actor, now, ACTIONS.started, { note: `${p.id} · version ${p.version}` })],
      authors: [asAuthor(actor)],
    },
  };
};

const unassignedOwner = (owner: string) => !owner.trim() || owner.trim().toLowerCase() === "to be assigned";

/* ─────────────────────────── Work waiting for one person ─────────────────────────── */

export interface PolicyTask {
  /** The draft (DRF-…) or document (POL-…) the work is on. */
  id: string;
  title: string;
  /** What this person needs to do, in plain words. */
  what: string;
  /** YYYY-MM-DD, when the work has a date. */
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
}

/**
 * The policy work waiting for one person today: approvals that are theirs to
 * give, their own drafts sent back to them, and documents they own that are
 * due for review (within 60 days) or overdue. Most urgent first.
 */
export const policyTasks = (policies: PolicyDoc[], drafts: PolicyDraft[], actor: Actor, today: string): PolicyTask[] => {
  const out: PolicyTask[] = [];
  for (const d of drafts) {
    if (!canSee(d, actor)) continue;
    const who = canDecide(d, actor);
    const key = currentApprover(d);
    if (who && !who.onBehalf && key) {
      out.push({ id: d.id, title: d.title, what: `Approve or send back (${STEP_LABEL[key]}). Requested by ${d.requestedBy}.`, overdue: false, sev: "med" });
    } else if (d.status === "Changes requested" && isAuthor(d, actor)) {
      const back = returnNote(d);
      out.push({ id: d.id, title: d.title, what: `Sent back for changes${back ? ` by ${back.by}` : ""}. Make the changes and send it again.`, overdue: false, sev: "med" });
    }
  }
  for (const p of policies) {
    if (p.retired || !ownsDoc(p, actor)) continue;
    const r = reviewStatus(p, today);
    if (r.state !== "overdue" && r.state !== "due") continue;
    const open = openDraftFor(p.id, drafts);
    const label = r.label.charAt(0).toUpperCase() + r.label.slice(1);
    out.push({
      id: p.id,
      title: p.title,
      what: `${label}.${open ? ` ${open.id} is in progress.` : docState(p) === "Imported" ? " It is not approved in this system yet: send it for approval from the document library." : " Start the review from the document library."}`,
      due: r.date,
      overdue: r.state === "overdue",
      sev: r.state === "overdue" ? "high" : r.days <= 30 ? "med" : "low",
    });
  }
  const rank = { high: 0, med: 1, low: 2 };
  return out.sort((a, b) => rank[a.sev] - rank[b.sev] || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
};

/* ─────────────────────────── Starter template (AI not connected) ─────────────────────────── */

/**
 * A plain, good-practice outline for the owner to fill in. It does not write
 * the rules or map the document to a standard, and says so.
 */
export const starterDraft = (r: DraftRequest): DraftResult => {
  const owner = r.owner.trim() || "[document owner]";
  const who = r.dept === ORG_WIDE ? "all departments, staff and contractors" : `all staff and contractors in ${r.dept}, and anyone who carries out its work`;
  const thing = r.type === "Policy" ? "policy" : "procedure";
  const purpose = r.purpose.trim() || `[Say in one or two sentences what this ${thing} is for.]`;
  const related = [...r.standards.map((s) => `- ${s}`), "- [List the related policies and procedures.]"].join("\n");
  const review = `This ${thing} is reviewed at least ${r.type === "Policy" ? "every two years" : "once a year"}, and sooner after a significant change or incident. ${owner} is responsible for the review.`;
  const sections =
    r.type === "Policy"
      ? [
          { heading: "Purpose", body: purpose },
          { heading: "Scope", body: `This policy applies to ${who}.\n\n[Say what is deliberately left out, if anything.]` },
          { heading: "Definitions", body: "[Explain any term a new member of staff would not know. Remove this section if none are needed.]" },
          { heading: "Policy statements", body: "1. [State the first rule: what must be done, and by whom.]\n2. [State the next rule.]\n3. [Add the rest, one rule per line.]" },
          { heading: "Roles and responsibilities", body: `- ${owner}: owns this policy, keeps it up to date and reports on how well it is followed.\n- Department heads: make sure their staff know and follow this policy.\n- All staff: follow this policy and report anything that stops them from doing so.` },
          { heading: "Exceptions", body: `Any exception must be requested in writing, approved by ${owner} and recorded with an end date.` },
          { heading: "Compliance and monitoring", body: `[Say how compliance will be checked, how often and by whom.]\n\nBreaches are reported to ${owner}.` },
          { heading: "Related documents", body: related },
          { heading: "Review", body: review },
        ]
      : [
          { heading: "Purpose", body: purpose },
          { heading: "Scope", body: `This procedure applies to ${who}.\n\n[Say when this procedure starts and when it ends.]` },
          { heading: "Roles and responsibilities", body: `- ${owner}: owns this procedure and keeps it up to date.\n- [Role]: [what they do in this procedure].` },
          { heading: "What you need before you start", body: "- [Forms, system access, approvals or information needed.]" },
          { heading: "Steps", body: "1. [Who] [does what].\n2. [Who] [does what next].\n3. [Add the rest, one action per step.]" },
          { heading: "Records to keep", body: "- [Record], kept by [role] for [how long]." },
          { heading: "Exceptions and escalation", body: `If a step cannot be followed, stop and tell ${owner}. [Say who decides what happens next and how quickly.]` },
          { heading: "Related documents", body: related },
          { heading: "Review", body: review },
        ];
  const source = r.sourceText?.trim();
  if (source) sections.push({ heading: "Content from the existing document", body: source.slice(0, 8000) });
  return {
    title: r.title.trim(),
    summary: `A starter outline for this ${thing}. The AI service is not connected, so the rules themselves have not been written and nothing has been checked against a standard.`,
    sections,
    toConfirm: [
      "Replace every item in [square brackets] with your organization's details.",
      r.type === "Policy" ? "Write the policy statements: the starter template cannot write them for you." : "Write the steps: the starter template cannot write them for you.",
      ...(source ? ["Move the content from the existing document into the right sections, then remove that last section."] : []),
      ...(r.standards.length ? [`Check the document against ${r.standards.join(", ")}: the starter template does not do this.`] : []),
    ],
    references: [],
  };
};

/* ─────────────────────────── Download ─────────────────────────── */

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The document as a simple web page that Word opens as a document. */
export const draftWordHtml = (d: PolicyDraft, deptLabel: string): string => {
  const rows: [string, string][] = [
    ["Document type", d.type],
    ["Applies to", deptLabel],
    ["Owner", d.owner || "To be assigned"],
    ["Version", d.version],
    ["Status", d.status === "Published" ? "Approved" : `Draft (${statusLabel(d.status).toLowerCase()})`],
    ["Next review", d.reviewDate || "Not set"],
    ...(d.standards.length ? ([["Aligned with", d.standards.join(", ")]] as [string, string][]) : []),
  ];
  const body = d.sections
    .map((s, i) => `<h2>${i + 1}. ${esc(s.heading)}</h2>${s.body.trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}`)
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:20pt}h2{font-size:13pt;margin-top:18pt}table{border-collapse:collapse;margin:10pt 0 16pt}td{border:1px solid #999;padding:4pt 8pt;font-size:10pt}td:first-child{font-weight:bold;background:#f0f0f0}</style></head><body><h1>${esc(d.title)}</h1><table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>${body}</body></html>`;
};
