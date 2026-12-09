/**
 * Policies & procedures → drafting and approval workflow.
 *
 *   1 Request → 2 Draft → 3 Finalize → 4 Approval → 5 Published
 *
 * A draft is written by the AI service (see /api/ai/policy-draft) or, when that
 * is not connected, started from a clearly-labelled template. The owner
 * finalizes it, it goes through department review and final approval, and on
 * approval it is published to the document library.
 *
 * Everything here is a pure function so the rules can be tested on their own.
 */
import { MAX_STORED_CHARS, ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyDocType, PolicyDraft, PolicyDraftEngine, PolicyDraftEvent, PolicyDraftReference, PolicyDraftStatus, Role } from "@/types/domain";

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
  { n: 2, label: "Draft", text: "A full first draft is written for you." },
  { n: 3, label: "Finalize", text: "Edit it, and settle the points to confirm." },
  { n: 4, label: "Approval", text: "Department review, then final approval." },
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

/** The person acting; matches the app's current user. */
export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

export const ACTIONS = {
  requested: "Requested",
  drafted: "Draft written",
  submitted: "Sent for approval",
  deptApproved: "Department review approved",
  finalApproved: "Final approval given",
  returned: "Sent back for changes",
  withdrawn: "Withdrawn for editing",
  published: "Published to the library",
} as const;

export const ENGINE_TEXT: Record<PolicyDraftEngine, string> = {
  ai: "Drafted by AI",
  template: "Starter template · AI not connected",
  sample: "Sample draft (demo data)",
};

const event = (actor: Actor, at: string, action: string, note?: string): PolicyDraftEvent => ({ at, by: actor.name, role: actor.title, action, ...(note ? { note } : {}) });

export const nextDraftId = (drafts: Pick<PolicyDraft, "id">[]): string =>
  `DRF-${String(Math.max(0, ...drafts.map((d) => parseInt(d.id.replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0")}`;

/** "2.0" → "3.0"; anything unexpected is left alone. */
export const bumpVersion = (v: string): string => {
  const m = /^(\d+)(?:\.\d+)*$/.exec(v.trim());
  return m ? `${Number(m[1]) + 1}.0` : v;
};

const inOneYear = (today: string) => `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;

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
  reviewDate: inOneYear(now.slice(0, 10)),
  status: "Drafting",
  requestedBy: actor.name,
  created: now,
  updated: now,
  history: [event(actor, now, ACTIONS.requested)],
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
  history: [...d.history, event(actor, now, ACTIONS.drafted, engine === "ai" ? "Written by the AI service" : "Started from the template because AI is not connected")],
});

/** Which of the five steps the draft is on. */
export const draftStep = (d: Pick<PolicyDraft, "status" | "sections">): number => {
  if (d.status === "Published") return 5;
  if (d.status === "Department review" || d.status === "Final approval") return 4;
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
  const open = d.checks.filter((c) => !c.done).length;
  if (open) blockers.push(`${open} point${open === 1 ? "" : "s"} to confirm ${open === 1 ? "is" : "are"} still open.`);
  const ph = placeholderCount(d);
  if (ph) warnings.push(`${ph} placeholder${ph === 1 ? "" : "s"} in [square brackets] still in the text.`);
  return { blockers, warnings };
};

/** A department's own document is reviewed by its head first, unless the head is the one sending it. */
export const needsDeptReview = (d: Pick<PolicyDraft, "dept">, actor: Actor): boolean => d.dept !== ORG_WIDE && !(actor.role === "Department Head" && actor.dept === d.dept);

export const canSee = (d: Pick<PolicyDraft, "dept">, actor: Actor): boolean => actor.role === "GRC Administrator" || d.dept === actor.dept || d.dept === ORG_WIDE;

export const canEdit = (d: PolicyDraft, actor: Actor): boolean =>
  (d.status === "Drafting" || d.status === "Changes requested") && (actor.role === "GRC Administrator" || d.dept === actor.dept || (d.dept === ORG_WIDE && d.requestedBy === actor.name));

/** Whether this person can approve or send back at the current stage. `onBehalf` = an administrator standing in for the department head. */
export const canDecide = (d: Pick<PolicyDraft, "status" | "dept">, actor: Actor): { onBehalf: boolean } | null => {
  if (d.status === "Department review") {
    if (actor.role === "Department Head" && actor.dept === d.dept) return { onBehalf: false };
    if (actor.role === "GRC Administrator") return { onBehalf: true };
  }
  if (d.status === "Final approval" && actor.role === "GRC Administrator") return { onBehalf: false };
  return null;
};

/**
 * Whether the draft is waiting on this person: an approval that is theirs to
 * give, or a draft sent back to them. An administrator standing in for a
 * department head, or able to edit another department's draft, does not count.
 */
export const needsMe = (d: PolicyDraft, actor: Actor): boolean => {
  if (!canSee(d, actor)) return false;
  const who = canDecide(d, actor);
  if (who) return !who.onBehalf;
  if (d.status !== "Changes requested") return false;
  return actor.role === "GRC Administrator" ? d.requestedBy === actor.name || d.dept === ORG_WIDE : d.dept === actor.dept;
};

export const submit = (d: PolicyDraft, actor: Actor, now: string): PolicyDraft => {
  if (!canEdit(d, actor) || readiness(d).blockers.length) return d;
  const dept = needsDeptReview(d, actor);
  const status: PolicyDraftStatus = dept ? "Department review" : "Final approval";
  const note = dept ? undefined : d.dept === ORG_WIDE ? "Applies to every department, so it goes straight to final approval" : "Sent by the department head, so department review is not needed";
  return { ...d, status, updated: now, history: [...d.history, event(actor, now, ACTIONS.submitted, note)] };
};

export const withdraw = (d: PolicyDraft, actor: Actor, now: string): PolicyDraft =>
  d.status === "Department review" || d.status === "Final approval" ? { ...d, status: "Drafting", updated: now, history: [...d.history, event(actor, now, ACTIONS.withdrawn)] } : d;

/**
 * Approve or send back at the current stage. Sending back needs a comment so
 * the author knows what to change. `publish` is true when final approval was
 * just given and the document should go to the library.
 */
export const decide = (d: PolicyDraft, decision: "approve" | "return", actor: Actor, note: string, now: string): { draft: PolicyDraft; publish: boolean } => {
  const who = canDecide(d, actor);
  const comment = note.trim();
  if (!who || (decision === "return" && !comment)) return { draft: d, publish: false };
  if (decision === "return") return { draft: { ...d, status: "Changes requested", updated: now, history: [...d.history, event(actor, now, ACTIONS.returned, comment)] }, publish: false };
  if (d.status === "Department review") {
    const text = [who.onBehalf ? "Approved on behalf of the department head" : "", comment].filter(Boolean).join(" · ");
    return { draft: { ...d, status: "Final approval", updated: now, history: [...d.history, event(actor, now, ACTIONS.deptApproved, text || undefined)] }, publish: false };
  }
  return { draft: { ...d, updated: now, history: [...d.history, event(actor, now, ACTIONS.finalApproved, comment || undefined)] }, publish: true };
};

export type StageState = "done" | "current" | "upcoming" | "skipped";
export interface Stage {
  key: "Department review" | "Final approval";
  state: StageState;
  /** The approval event, when done. */
  event?: PolicyDraftEvent;
}

/** The two approval stages and where each stands for the current round. */
export const approvalStages = (d: PolicyDraft): Stage[] => {
  const from = d.history.map((h) => h.action).lastIndexOf(ACTIONS.submitted);
  const round = from < 0 ? [] : d.history.slice(from);
  const find = (action: string) => round.find((h) => h.action === action);
  const inFlow = d.status === "Final approval" || d.status === "Published";
  const deptDone = find(ACTIONS.deptApproved);
  const finalDone = find(ACTIONS.finalApproved);
  return [
    { key: "Department review", state: d.status === "Department review" ? "current" : inFlow ? (deptDone ? "done" : "skipped") : "upcoming", event: inFlow ? deptDone : undefined },
    { key: "Final approval", state: d.status === "Final approval" ? "current" : d.status === "Published" ? "done" : "upcoming", event: d.status === "Published" ? finalDone : undefined },
  ];
};

/** The reviewer's comment the author needs to act on, if the draft was sent back. */
export const returnNote = (d: PolicyDraft): PolicyDraftEvent | undefined => (d.status === "Changes requested" ? [...d.history].reverse().find((h) => h.action === ACTIONS.returned) : undefined);

/** The document as plain text, with numbered headings. */
export const draftText = (d: Pick<PolicyDraft, "sections">): string => d.sections.map((s, i) => `${i + 1}. ${s.heading.trim()}\n${s.body.trim()}`).join("\n\n");

/** The library record for an approved draft. A revision replaces the document it revises. */
export const toPolicyDoc = (d: PolicyDraft, policies: PolicyDoc[], actor: Actor, today: string): PolicyDoc => {
  const replaced = d.replacesId ? policies.find((p) => p.id === d.replacesId) : undefined;
  const text = draftText(d);
  const n = Math.max(0, ...policies.map((p) => parseInt(p.id.replace(/\D/g, ""), 10) || 0)) + 1;
  return {
    id: replaced?.id ?? `POL-${String(n).padStart(3, "0")}`,
    title: d.title.trim(),
    type: d.type,
    dept: d.dept,
    owner: d.owner.trim() || "To be assigned",
    version: d.version.trim() || "1.0",
    reviewDate: d.reviewDate,
    text: text.slice(0, MAX_STORED_CHARS),
    chars: text.length,
    added: replaced?.added ?? today,
    approvedBy: `${actor.name}, ${actor.title}`,
    approvedOn: today,
    draftId: d.id,
    ...(d.standards.length ? { standards: d.standards } : {}),
  };
};

export const markPublished = (d: PolicyDraft, docId: string, actor: Actor, now: string): PolicyDraft => ({
  ...d,
  status: "Published",
  publishedId: docId,
  updated: now,
  history: [...d.history, event(actor, now, ACTIONS.published, `${docId} · version ${d.version}`)],
});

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
  const review = `This ${thing} is reviewed at least once a year, and sooner after a significant change or incident. ${owner} is responsible for the review.`;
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
    ["Status", d.status === "Published" ? "Approved" : `Draft (${d.status.toLowerCase()})`],
    ["Next review", d.reviewDate || "Not set"],
    ...(d.standards.length ? ([["Aligned with", d.standards.join(", ")]] as [string, string][]) : []),
  ];
  const body = d.sections
    .map((s, i) => `<h2>${i + 1}. ${esc(s.heading)}</h2>${s.body.trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}`)
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:20pt}h2{font-size:13pt;margin-top:18pt}table{border-collapse:collapse;margin:10pt 0 16pt}td{border:1px solid #999;padding:4pt 8pt;font-size:10pt}td:first-child{font-weight:bold;background:#f0f0f0}</style></head><body><h1>${esc(d.title)}</h1><table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>${body}</body></html>`;
};
