/**
 * How compliance percentages are worked out, in one place.
 *
 * A standard is a list of requirements, each reviewed as met, partly met or not met.
 *   - A standard's score     = (met + half of partly met) ÷ requirements reviewed.
 *   - A system's score       = the average of its standards (business continuity follows two).
 *   - Integrated compliance  = the average of the three system scores.
 * Every step uses the rounded figure the screen shows, so a reader can check the sum by hand.
 */
import type { Standard, StandardClause } from "@/types/domain";

export type RequirementState = "met" | "partly" | "notMet";

/** The stored review result, in plain words. Anything unrecognised counts as not met. */
export const requirementState = (status: StandardClause["status"]): RequirementState =>
  status === "Compliant" ? "met" : status === "Partial" ? "partly" : "notMet";

export const STATE_LABEL: Record<RequirementState, string> = { met: "Met", partly: "Partly met", notMet: "Not met" };

export interface Tally {
  met: number;
  partly: number;
  notMet: number;
  total: number;
  /** 0 to 100, whole number. */
  pct: number;
}

export const tally = (clauses: Pick<StandardClause, "status">[]): Tally => {
  const count = (s: RequirementState) => clauses.filter((c) => requirementState(c.status) === s).length;
  const met = count("met"), partly = count("partly"), notMet = count("notMet");
  const total = clauses.length;
  return { met, partly, notMet, total, pct: total ? Math.round(((met + partly / 2) / total) * 100) : 0 };
};

export const standardCompliance = (s: Pick<Standard, "clauses">): Tally => tally(s.clauses);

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

export const systemCompliance = (standards: Standard[]): SystemCompliance[] =>
  SYSTEMS.map((sys) => {
    const own = sys.standards
      .map((id) => standards.find((s) => s.id === id))
      .filter((s): s is Standard => !!s)
      .map((s) => ({ id: s.id, name: s.name, tally: standardCompliance(s) }));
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
export const openRequirements = (standards: Standard[]): OpenRequirement[] =>
  standards
    .flatMap((s) => s.clauses.map((c) => ({ standardId: s.id, standard: s.name, ref: c.ref, req: c.req, state: requirementState(c.status), next: c.next })))
    .filter((r) => r.state !== "met")
    .sort((a, b) => Number(a.state === "partly") - Number(b.state === "partly"));
