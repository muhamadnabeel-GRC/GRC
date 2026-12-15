/**
 * How compliance percentages are worked out, in one place.
 *
 * A standard is a list of requirements, each reviewed as met, partly met or not met.
 *   - A standard's score     = (met + half of partly met) ÷ requirements reviewed.
 *   - A system's score       = the average of its standards (business continuity follows two).
 *   - Integrated compliance  = the average of the three system scores.
 * Every step uses the rounded figure the screen shows, so a reader can check the sum by hand.
 *
 * Each requirement starts with the opening status the standard was loaded with. Once the
 * Risk Specialist assesses it, the assessment replaces that status in every figure. A
 * requirement assessed as not applicable is left out of the count altogether.
 */
import type { ClauseAssessment, ClauseStatus, Standard, StandardClause } from "@/types/domain";

export type RequirementState = "met" | "partly" | "notMet";

/** Stored status of a requirement that does not apply to the organisation. It is not counted. */
export const NOT_APPLICABLE = "Not applicable";

/** The stored review result, in plain words. Anything unrecognised counts as not met. */
export const requirementState = (status: StandardClause["status"]): RequirementState =>
  status === "Compliant" ? "met" : status === "Partial" ? "partly" : "notMet";

export const STATE_LABEL: Record<RequirementState, string> = { met: "Met", partly: "Partly met", notMet: "Not met" };

/* ─────────────────────────── Assessments laid over the opening status ─────────────────────────── */

/** Assessments by requirement, keyed with `clauseKey`. */
export type AssessmentOverlay = Record<string, Pick<ClauseAssessment, "status"> & Partial<Pick<ClauseAssessment, "nextReview">>>;

export const clauseKey = (standardId: string, ref: string): string => `${standardId}:${ref}`;

export const CLAUSE_STATUSES: readonly ClauseStatus[] = ["Met", "Partly met", "Not met", "Not applicable"];

const STORED: Record<ClauseStatus, StandardClause["status"]> = { Met: "Compliant", "Partly met": "Partial", "Not met": "Gap", "Not applicable": NOT_APPLICABLE };

/** The opening status of a requirement in the words used for an assessment. */
export const openingStatus = (c: Pick<StandardClause, "status">): ClauseStatus =>
  c.status === NOT_APPLICABLE ? "Not applicable" : c.status === "Compliant" ? "Met" : c.status === "Partial" ? "Partly met" : "Not met";

/** The status that counts now: the assessment when there is one, otherwise the opening status. */
export const currentStatus = (standardId: string, c: Pick<StandardClause, "ref" | "status">, overlay?: AssessmentOverlay): ClauseStatus =>
  overlay?.[clauseKey(standardId, c.ref)]?.status ?? openingStatus(c);

/** A gap is a requirement that is partly met or not met: it holds the score back. */
export const isGap = (status: ClauseStatus): boolean => status === "Partly met" || status === "Not met";

/** The standards with every assessment applied: status and next review date come from the assessment. */
export const withAssessments = (standards: Standard[], overlay?: AssessmentOverlay): Standard[] => {
  if (!overlay || !Object.keys(overlay).length) return standards;
  return standards.map((s) => ({
    ...s,
    clauses: s.clauses.map((c) => {
      const a = overlay[clauseKey(s.id, c.ref)];
      return a ? { ...c, status: STORED[a.status], next: a.nextReview || c.next } : c;
    }),
  }));
};

/* ─────────────────────────── Scores ─────────────────────────── */

export interface Tally {
  met: number;
  partly: number;
  notMet: number;
  /** Requirements reviewed. Those that do not apply are left out. */
  total: number;
  /** 0 to 100, whole number. */
  pct: number;
}

const applies = (c: Pick<StandardClause, "status">) => c.status !== NOT_APPLICABLE;

export const tally = (clauses: Pick<StandardClause, "status">[]): Tally => {
  const counted = clauses.filter(applies);
  const count = (s: RequirementState) => counted.filter((c) => requirementState(c.status) === s).length;
  const met = count("met"), partly = count("partly"), notMet = count("notMet");
  const total = counted.length;
  return { met, partly, notMet, total, pct: total ? Math.round(((met + partly / 2) / total) * 100) : 0 };
};

/** How many requirements of a standard were assessed as not applicable. */
export const notApplicableCount = (s: Pick<Standard, "id" | "clauses">, overlay?: AssessmentOverlay): number =>
  s.clauses.filter((c) => currentStatus(s.id, c, overlay) === "Not applicable").length;

/** A standard's score. Give the assessments to have them replace the opening statuses. */
export const standardCompliance = (s: Pick<Standard, "clauses"> & Partial<Pick<Standard, "id">>, overlay?: AssessmentOverlay): Tally =>
  tally(overlay && s.id ? s.clauses.map((c) => ({ status: STORED[currentStatus(s.id as string, c, overlay)] })) : s.clauses);

const mean = (xs: number[]): number => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

export type SystemId = "erm" | "bcms" | "isms";

/** The three management systems and the standards each one answers to. */
export const SYSTEMS: { id: SystemId; name: string; short: string; standards: string[] }[] = [
  { id: "erm", name: "Risk management", short: "ERM", standards: ["iso31000"] },
  { id: "bcms", name: "Business continuity", short: "BCMS", standards: ["iso22301", "ncema"] },
  { id: "isms", name: "Information security", short: "ISMS", standards: ["iso27001"] },
];

export interface SystemCompliance {
  id: SystemId;
  name: string;
  short: string;
  /** Average of its standards' scores. */
  pct: number;
  standards: { id: string; name: string; tally: Tally }[];
  /** Its requirements counted together, for the met / partly met / not met breakdown. */
  counts: Omit<Tally, "pct">;
}

export const systemCompliance = (standards: Standard[], overlay?: AssessmentOverlay): SystemCompliance[] =>
  SYSTEMS.map((sys) => {
    const own = sys.standards
      .map((id) => standards.find((s) => s.id === id))
      .filter((s): s is Standard => !!s)
      .map((s) => ({ id: s.id, name: s.name, tally: standardCompliance(s, overlay) }));
    const sum = (k: "met" | "partly" | "notMet" | "total") => own.reduce((n, s) => n + s.tally[k], 0);
    return { ...sys, standards: own, pct: mean(own.map((s) => s.tally.pct)), counts: { met: sum("met"), partly: sum("partly"), notMet: sum("notMet"), total: sum("total") } };
  });

export const integratedCompliance = (systems: Pick<SystemCompliance, "pct">[]): number => mean(systems.map((s) => s.pct));

export interface OpenRequirement {
  standardId: string;
  standard: string;
  ref: string;
  req: string;
  state: RequirementState;
  next: string;
}

/** Requirements that are holding the score back: not met first, then partly met. */
export const openRequirements = (standards: Standard[], overlay?: AssessmentOverlay): OpenRequirement[] =>
  withAssessments(standards, overlay)
    .flatMap((s) => s.clauses.filter(applies).map((c) => ({ standardId: s.id, standard: s.name, ref: c.ref, req: c.req, state: requirementState(c.status), next: c.next })))
    .filter((r) => r.state !== "met")
    .sort((a, b) => Number(a.state === "partly") - Number(b.state === "partly"));
