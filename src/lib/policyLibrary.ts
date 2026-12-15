/**
 * Policies & procedures → the document library.
 *
 * A library document is one of three things: approved here (it came through
 * the drafting and approval path), imported (an existing file brought in, not
 * yet approved in this system) or retired. Nothing in the library is deleted:
 * a document is retired with a reason and stays on record, and when a new
 * version is approved the earlier one stays as a line in the version history.
 *
 * Review dates are worked out from the date, never stored as "overdue".
 *
 * Pure rules, no screen or storage code.
 */
import { MAX_STORED_CHARS, ORG_WIDE } from "@/lib/policyReview";
import type { ChangeEntry, PolicyDoc, PolicyDocType, PolicyRiskSuggestion, PolicyVersion, Role } from "@/types/domain";

/** The person acting; matches the app's current user. */
export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

export type DocResult = { ok: true; doc: PolicyDoc } | { ok: false; error: string };

export const isSpecialist = (a: Pick<Actor, "role">): boolean => a.role === "GRC Administrator";

/** "Amira Hassan, GRC Director"; just the name when the title adds nothing. */
export const signature = (name: string, title?: string): string => (!title || title === name ? name : `${name}, ${title}`);

/* ─────────────────────────── State of a document ─────────────────────────── */

export type DocState = "Approved" | "Imported" | "Retired";

export const docState = (p: Pick<PolicyDoc, "retired" | "approvedOn">): DocState => (p.retired ? "Retired" : p.approvedOn ? "Approved" : "Imported");

export const DOC_STATE_TEXT: Record<DocState, string> = {
  Approved: "Approved",
  Imported: "Imported: not approved in this system",
  Retired: "Retired",
};

/** A document still in use: approved or imported, and not retired. */
export const isCurrent = (p: Pick<PolicyDoc, "retired">): boolean => !p.retired;

export const nextPolicyId = (policies: Pick<PolicyDoc, "id">[]): string =>
  `POL-${String(Math.max(0, ...policies.map((p) => parseInt(p.id.replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0")}`;

/* ─────────────────────────── Review dates ─────────────────────────── */

/** Years between reviews, unless the document sets its own date. */
export const REVIEW_YEARS: Record<PolicyDocType, number> = { Policy: 2, Procedure: 1 };
/** A review counts as "due" this many days before its date. */
export const REVIEW_DUE_DAYS = 60;

const isDate = (s: string | undefined): s is string => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
const utc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));

/** The same day a number of years later (29 February becomes 28 February). */
export const addYears = (date: string, years: number): string => {
  const month = Number(date.slice(5, 7)) - 1;
  const d = new Date(Date.UTC(Number(date.slice(0, 4)) + years, month, Number(date.slice(8, 10))));
  if (d.getUTCMonth() !== month) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / 86_400_000);

/** The review date a document gets when none is chosen: two years for a policy, one for a procedure. */
export const defaultReviewDate = (type: PolicyDocType, from: string): string => addYears(from.slice(0, 10), REVIEW_YEARS[type] ?? 1);

/** The document's own review date, or the standard interval from when it was approved or brought in. */
export const nextReviewDate = (p: Pick<PolicyDoc, "reviewDate" | "type" | "approvedOn" | "importedOn" | "added">): string => {
  if (isDate(p.reviewDate)) return p.reviewDate;
  const from = [p.approvedOn, p.importedOn, p.added].find(isDate);
  return from ? defaultReviewDate(p.type, from) : "";
};

export interface ReviewStatus {
  /** Next review date, or "" when there is none to work from. */
  date: string;
  /** Days until the review; negative once it is overdue. */
  days: number;
  state: "overdue" | "due" | "ok" | "none";
  /** "review overdue by 15 days" · "review due in 40 days" */
  label: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where a document stands against its review date today. A retired document has no review. */
export const reviewStatus = (p: Pick<PolicyDoc, "reviewDate" | "type" | "approvedOn" | "importedOn" | "added" | "retired">, today: string): ReviewStatus => {
  const date = p.retired ? "" : nextReviewDate(p);
  if (!date) return { date: "", days: 0, state: "none", label: "" };
  const days = daysBetween(today.slice(0, 10), date);
  if (days < 0) return { date, days, state: "overdue", label: `review overdue by ${plural(-days, "day")}` };
  const label = days === 0 ? "review due today" : `review due in ${plural(days, "day")}`;
  return { date, days, state: days <= REVIEW_DUE_DAYS ? "due" : "ok", label };
};

/* ─────────────────────────── Ownership ─────────────────────────── */

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const unassigned = (owner: string) => !owner.trim() || same(owner, "To be assigned");

/**
 * Whether the document's review falls to this person: they are named as its
 * owner (by name or job title). A document with no owner falls to the head of
 * its department, or to the Risk Specialist when it applies to everyone.
 */
export const ownsDoc = (p: Pick<PolicyDoc, "owner" | "dept">, actor: Actor): boolean => {
  if (unassigned(p.owner)) return p.dept === ORG_WIDE ? isSpecialist(actor) : actor.role === "Department Head" && actor.dept === p.dept;
  return (!!actor.name && same(p.owner, actor.name)) || (!!actor.title && same(p.owner, actor.title));
};

/* ─────────────────────────── History and versions ─────────────────────────── */

export const NOT_APPROVED_HERE = "Not approved in this system (imported)";

/** The document's change history. One is read from its dates when it was saved before history was kept. */
export const docHistory = (p: PolicyDoc): ChangeEntry[] => {
  if (p.history) return p.history;
  const lines: ChangeEntry[] = [{ at: p.importedOn ?? p.added ?? "", by: p.importedBy ?? "Not recorded", role: "", action: "Added to the library, before change history was kept" }];
  if (p.approvedOn) lines.push({ at: p.approvedOn, by: p.approvedBy ?? "Not recorded", role: "", action: `Version ${p.version} approved and published` });
  if (p.retired) lines.push({ at: p.retired.on, by: p.retired.by, role: p.retired.role, action: "Retired", reason: p.retired.reason });
  return lines;
};

/** One line per version, oldest first. The last line is the version in the library now. */
export const versionsOf = (p: PolicyDoc): PolicyVersion[] =>
  p.versions?.length
    ? p.versions
    : [{ version: p.version, date: p.approvedOn ?? p.importedOn ?? p.added ?? "", approvedBy: p.approvedBy ?? NOT_APPROVED_HERE, summary: p.approvedOn ? "Approved version" : "Brought in as an existing document" }];

/* ─────────────────────────── Import ─────────────────────────── */

export interface ImportInput {
  title: string;
  type: PolicyDocType;
  dept: string;
  owner: string;
  version: string;
  /** Leave blank to use the standard interval. */
  reviewDate: string;
  text: string;
  fileName?: string;
}

/** Why this person cannot import a document for this department, or null when they can. Leave the department out to ask "can they import at all". */
export const importRefusal = (actor: Actor, dept?: string): string | null => {
  if (isSpecialist(actor)) return null;
  if (actor.role !== "Department Head" && actor.role !== "Risk / BCM Champion") return "Only the Risk Specialist, a Department Head or a department's Champion can import a document. You can start a draft instead.";
  if (dept !== undefined && dept !== actor.dept) return `You can import documents for ${actor.dept} only.`;
  return null;
};

export const canImport = (actor: Actor, dept?: string): boolean => importRefusal(actor, dept) === null;

/**
 * Bring an existing document into the library. It is kept as "imported: not
 * approved in this system" until it goes through approval here.
 */
export const importDoc = (input: ImportInput, policies: Pick<PolicyDoc, "id">[], actor: Actor, now: string): DocResult => {
  const refused = importRefusal(actor, input.dept);
  if (refused) return { ok: false, error: refused };
  const title = input.title.trim();
  const text = input.text.trim();
  if (!title) return { ok: false, error: "Give the document a title." };
  if (text.length < 80) return { ok: false, error: "Add the document's text: upload the file or paste it in. A sentence or two is not enough." };
  const today = now.slice(0, 10);
  const version = input.version.trim() || "1.0";
  const by = signature(actor.name, actor.title);
  return {
    ok: true,
    doc: {
      id: nextPolicyId(policies),
      title,
      type: input.type,
      dept: input.dept,
      owner: input.owner.trim() || "To be assigned",
      version,
      reviewDate: isDate(input.reviewDate) ? input.reviewDate : defaultReviewDate(input.type, today),
      ...(input.fileName ? { fileName: input.fileName } : {}),
      text: text.slice(0, MAX_STORED_CHARS),
      chars: text.length,
      added: today,
      importedBy: by,
      importedOn: today,
      versions: [{ version, date: today, approvedBy: NOT_APPROVED_HERE, summary: "Brought in as an existing document" }],
      history: [{ at: now, by: actor.name, role: actor.title, action: "Imported as an existing document", to: DOC_STATE_TEXT.Imported }],
    },
  };
};

/* ─────────────────────────── Retire ─────────────────────────── */

/** Why this person cannot retire this document, or null when they can. */
export const retireRefusal = (p: Pick<PolicyDoc, "retired">, actor: Actor): string | null => {
  if (p.retired) return "This document is already retired.";
  if (!isSpecialist(actor)) return "Only the Risk Specialist can retire a document.";
  return null;
};

/** Take a document out of use. It stays in the library with who retired it, when and why. */
export const retireDoc = (p: PolicyDoc, actor: Actor, reason: string, now: string): DocResult => {
  const refused = retireRefusal(p, actor);
  if (refused) return { ok: false, error: refused };
  const why = reason.trim();
  if (!why) return { ok: false, error: "Say why this document is being retired." };
  return {
    ok: true,
    doc: {
      ...p,
      retired: { by: actor.name, role: actor.title, on: now.slice(0, 10), reason: why },
      history: [...docHistory(p), { at: now, by: actor.name, role: actor.title, action: "Retired", from: DOC_STATE_TEXT[docState(p)], to: DOC_STATE_TEXT.Retired, reason: why }],
    },
  };
};

/** Close a document's open risk suggestions. Those already turned into risks stay as they are. */
export const closeSuggestions = (docId: string, list: PolicyRiskSuggestion[]): PolicyRiskSuggestion[] =>
  list.map((s) => (s.docId === docId && s.status === "new" ? { ...s, status: "dismissed" as const } : s));
