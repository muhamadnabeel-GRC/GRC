/**
 * Keystone GRC assessment methodology.
 *
 * These functions encode the organization's approved risk methodology (the
 * "Method" sheet of the 2026 risk register) and the ISO 22301 BIA rules.
 * Changing a formula or a matrix changes every rating in the system; they are
 * covered by src/lib/methodology.test.ts.
 */
import type { ImpactMatrix, ImpactSeries, InherentRating, ResidualClass, Risk, RiskLevel, RiskStatus } from "@/types/domain";

/* ════════════════════════════ ERM (ISO 31000) ════════════════════════════
   1. Inherent  — Likelihood 1–5 and Impact 1–5 are read off the
                  impact-weighted matrix. The score (L + I) is kept for
                  reference only.
   2. Controls  — each current control is rated 1–10 (lower = stronger);
                  the risk takes the rounded average.
   3. Residual  — inherent rating × control rating band → management
                  attention level, which maps to a residual risk level.
   4. Final     — the same matrix read with the rating of the additional
                  (treatment) controls, when one has been given.
   ═════════════════════════════════════════════════════════════════════════ */

export const LIKELIHOOD_SCALE = [
  { v: 1, label: "Rare", text: "The event may occur in some exceptional circumstances" },
  { v: 2, label: "Unlikely", text: "The event could occur in some circumstances" },
  { v: 3, label: "Possible", text: "The event should occur in some circumstances" },
  { v: 4, label: "Likely", text: "The event will probably occur in most circumstances" },
  { v: 5, label: "Almost Certain", text: "The event will occur in most circumstances" },
] as const;

export const IMPACT_SCALE = [
  { v: 1, label: "Notable" },
  { v: 2, label: "Minor" },
  { v: 3, label: "Moderate" },
  { v: 4, label: "Major" },
  { v: 5, label: "Catastrophic" },
] as const;

/** What to think about when judging likelihood. */
export const LIKELIHOOD_FACTORS = [
  { k: "Complexity", text: "How complex is the process in terms of multiple tasks or technologies?" },
  { k: "Susceptibility", text: "How vulnerable is the process or function to the risk? Consider how many people or stakeholders would be affected." },
  { k: "History", text: "To what extent is the risk known to have occurred before?" },
] as const;

export const likelihoodLabel = (v: number): string => LIKELIHOOD_SCALE.find((x) => x.v === v)?.label ?? "—";
export const impactLabel = (v: number): string => IMPACT_SCALE.find((x) => x.v === v)?.label ?? "—";

/** Inherent score = Likelihood + Impact (2–10). Kept for reference; the rating comes from the matrix. */
export const inherentScore = (likelihood: number, impact: number): number => likelihood + impact;

const L: InherentRating = "Low", M: InherentRating = "Moderate", S: InherentRating = "Significant", E: InherentRating = "Extreme";
/** Impact-weighted inherent matrix: INHERENT_MATRIX[likelihood][impact]. */
export const INHERENT_MATRIX: Record<number, Record<number, InherentRating>> = {
  5: { 1: M, 2: S, 3: S, 4: E, 5: E },
  4: { 1: M, 2: M, 3: S, 4: E, 5: E },
  3: { 1: L, 2: M, 3: M, 4: S, 5: E },
  2: { 1: L, 2: L, 3: M, 4: S, 5: S },
  1: { 1: L, 2: L, 3: M, 4: M, 5: S },
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || lo));

/** Inherent rating read from the impact-weighted matrix. */
export const matrixRating = (likelihood: number, impact: number): InherentRating => INHERENT_MATRIX[clamp(likelihood, 1, 5)][clamp(impact, 1, 5)];

/**
 * Rating band for a record that carries only a score (information-asset
 * risks). Enterprise risks use `matrixRating`.
 */
export const inherentRating = (s: number): InherentRating => (s >= 9 ? "Extreme" : s >= 7 ? "Significant" : s === 6 ? "Moderate" : "Low");

/* ── Control ratings (1–10, lower = stronger) ── */

export const CONTROL_BANDS = [
  { from: 1, to: 2, adequacy: "Adequate-Excellent", adequate: true, text: "Systems and processes exist to manage the risk and management accountability is assigned. They are well documented, and regular monitoring or management review shows high compliance and that the system is effective." },
  { from: 3, to: 4, adequacy: "Adequate-Good", adequate: true, text: "Systems and processes exist which manage the risk. Minor improvement opportunities have been identified but not yet actioned." },
  { from: 5, to: 6, adequacy: "Inadequate-Fair", adequate: false, text: "Some systems and processes exist to manage the risk. Recent changes in operations require confirmation that accountabilities are in place and understood, and that the risk is being actively managed." },
  { from: 7, to: 8, adequacy: "Inadequate-Poor", adequate: false, text: "Systems and processes for managing the risk have been subject to major change or are being implemented, and their effectiveness cannot be confirmed." },
  { from: 9, to: 10, adequacy: "Inadequate-Unsatisfactory", adequate: false, text: "No systems and processes exist to manage the risk." },
] as const;

/** Rating counted for a risk that has no controls recorded: "no systems and processes exist". */
export const NO_CONTROL_RATING = 9;

const band = (r: number) => CONTROL_BANDS[Math.floor((clamp(r, 1, 10) - 1) / 2)];

/** Adequacy wording for a control rating, e.g. "Adequate-Good". */
export const controlAdequacy = (r: number): string => band(r).adequacy;
/** Short quality word for a control rating, e.g. "Good". */
export const controlQuality = (r: number): string => band(r).adequacy.split("-")[1];
/** Wording with the rating, as the register shows it, e.g. "Adequate-Good 4". */
export const controlAdequacyLabel = (r: number): string => `${band(r).adequacy} ${clamp(r, 1, 10)}`;
/** Ratings 1–4 are adequate; 5 and above are not. */
export const controlIsAdequate = (r: number): boolean => band(r).adequate;

/** Average of the control ratings, rounded to a whole rating. null when there are none. */
export const averageControlRating = (ratings: number[]): number | null => {
  const rated = ratings.filter((r) => r > 0);
  return rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null;
};

/* ── Residual and final ── */

const NMC: ResidualClass = "No Major Concern", PM: ResidualClass = "Periodic Monitoring", CR: ResidualClass = "Continuous Review", AM: ResidualClass = "Active Management";
/** Residual matrix: RESIDUAL_MATRIX[inherent rating][control band 0–4]. */
export const RESIDUAL_MATRIX: Record<InherentRating, readonly ResidualClass[]> = {
  Extreme: [CR, CR, AM, AM, AM],
  Significant: [NMC, PM, CR, AM, AM],
  Moderate: [NMC, NMC, PM, CR, AM],
  Low: [NMC, NMC, NMC, PM, CR],
};

export const ATTENTION_LEVELS: readonly ResidualClass[] = [AM, CR, PM, NMC];
export const ATTENTION_TEXT: Record<ResidualClass, string> = {
  "Active Management": "Needs immediate or active management attention because of high residual exposure, weak controls, or the need for further treatment.",
  "Continuous Review": "Needs regular review of controls, exposure and treatment effectiveness to confirm it stays within acceptable limits.",
  "Periodic Monitoring": "Needs scheduled monitoring: exposure is manageable, but controls, impact or likelihood may need improvement over time.",
  "No Major Concern": "Adequately managed by existing controls; routine monitoring through normal business processes is enough.",
};

/** Management attention level from an inherent rating and a control rating (1–10). */
export const residualLevel = (inherent: InherentRating, ctrl: number): ResidualClass => RESIDUAL_MATRIX[inherent][Math.floor((clamp(ctrl, 1, 10) - 1) / 2)];

/** For records that carry only an inherent score (information-asset risks). */
export const residualClass = (score: number, ctrl: number): ResidualClass => residualLevel(inherentRating(score), ctrl);

/** Residual risk level that each management attention level stands for. */
export const RESIDUAL_RISK_LEVEL: Record<ResidualClass, RiskLevel> = {
  "Active Management": "Extreme",
  "Continuous Review": "Significant",
  "Periodic Monitoring": "Moderate",
  "No Major Concern": "Low",
};

/** Active Management and Continuous Review are the priority set: they call for additional mitigation. */
export const treatmentMandatory = (res: ResidualClass): boolean => res === "Active Management" || res === "Continuous Review";

/* ── Convenience for a risk record ── */

type Rated = Pick<Risk, "L" | "I" | "ctrl">;

export const riskInherent = (r: Pick<Risk, "L" | "I">): InherentRating => matrixRating(r.L, r.I);

/** Control rating that counts for the risk: the average of its controls, or "no controls" when none are recorded. */
export const riskControlRating = (r: Pick<Risk, "ctrl" | "controls">): number =>
  r.controls ? (averageControlRating(r.controls.map((c) => c.rating)) ?? NO_CONTROL_RATING) : r.ctrl;

export const riskResidual = (r: Rated & Pick<Risk, "controls">): ResidualClass => residualLevel(riskInherent(r), riskControlRating(r));

/** Rating of the additional (treatment) controls, when at least one has been rated. */
export const additionalControlRating = (r: Pick<Risk, "treatments">): number | null =>
  averageControlRating((r.treatments ?? []).map((t) => t.rating ?? 0).filter((x) => x >= 1 && x <= 10));

/** Final (target) attention level: residual re-read with the additional control rating. Falls back to residual. */
export const riskFinal = (r: Rated & Pick<Risk, "controls" | "treatments">): ResidualClass => {
  const add = additionalControlRating(r);
  return add === null ? riskResidual(r) : residualLevel(riskInherent(r), add);
};

/** True when a treatment exists but its target has not been rated yet. */
export const awaitingTarget = (r: Rated & Pick<Risk, "controls" | "treatments">): boolean =>
  treatmentMandatory(riskResidual(r)) && additionalControlRating(r) === null;

/** Register convention: a risk of No Major Concern is Inactive (routine monitoring only); all others are Active. */
export const riskStatus = (r: Rated & Pick<Risk, "controls">): RiskStatus => (riskResidual(r) === "No Major Concern" ? "Inactive" : "Active");

/* ─────────────────── Two-tier visibility ─────────────────── */

/** A department sees its own risks plus those shared with it (or with "All"). A null dept sees everything. */
export const riskVisible = (r: Pick<Risk, "dept" | "sharedWith">, dept: string | null | undefined): boolean =>
  !dept || r.dept === dept || (r.sharedWith || []).includes("All") || (r.sharedWith || []).includes(dept);

/** True when a department is looking at a risk another department owns. */
export const isSharedView = (r: Pick<Risk, "dept">, dept: string | null | undefined): boolean => !!dept && r.dept !== dept;

/* ════════════════════════════ BIA (ISO 22301) ════════════════════════════
   Mirrors the BIA workbook:
   · Impact matrix: 1 Low / 2 Medium / 3 High definitions per category
   · Per category: RTO = first timeframe impact ≥ 2 · MTPD = first timeframe impact = 3
   · Organisation RTO = MIN of category RTOs (same for MTPD)
   · Criticality: RTO 2–8h Critical · >8–<48h High · ≥48h Non-Critical
   · RTO prioritisation: Platinum ≤2h · Gold ≤4h · Silver ≤8h · Bronze >8h
   ═════════════════════════════════════════════════════════════════════════ */

export const BIA_IMPACT_CATS = [
  "Publicity & Reputational",
  "Service & Operational",
  "Financial Loss",
  "Legal/Regulatory & Compliance",
  "Health & Safety",
] as const;
export type BiaImpactCategory = (typeof BIA_IMPACT_CATS)[number];

/** Assessment timeframes in hours: 2h, 4h, 8h, 24h, 48h, 1 week. */
export const BIA_TF = [2, 4, 8, 24, 48, 168] as const;
export type BiaTimeframe = (typeof BIA_TF)[number];

export const tfLabel = (h: number): string => (h === 168 ? "1 wk" : h + "h");

export const BIA_STAGES = ["Draft", "Submitted", "BCM Review", "Approved"] as const;

/**
 * AED financial impact bands — exact from the BIA template (handover §5.3):
 * 1-Low < 100K · 2-Medium 100K–1M · 3-High > 1M.
 */
export const AED_FINANCIAL_BANDS = [
  { level: 1, label: "Low", min: 0, max: 100_000, text: "Less than 100,000 AED" },
  { level: 2, label: "Medium", min: 100_000, max: 1_000_000, text: "100,000 AED to 1,000,000 AED" },
  { level: 3, label: "High", min: 1_000_000, max: Infinity, text: "More than 1,000,000 AED" },
] as const;

/** Financial impact level (1–3) for a loss in AED. */
export const financialImpactLevel = (aed: number): 1 | 2 | 3 => (aed < 100_000 ? 1 : aed <= 1_000_000 ? 2 : 3);

/** Impact-level definitions (index 0 = 1 Low, 1 = 2 Medium, 2 = 3 High) per category. */
export const BIA_MATRIX_DEFS: Record<BiaImpactCategory, [string, string, string]> = {
  "Publicity & Reputational": [
    "No public knowledge — internal concern",
    "Single adverse media coverage, and/or some loss of confidence by stakeholders / business parties",
    "Extended adverse media coverage. Significant / complete loss of confidence by stakeholders / business parties",
  ],
  "Service & Operational": [
    "Non-critical service interruption not exceeding SLA",
    "Critical service interruption which does not exceed SLA OR non-critical service which exceeds the SLA",
    "Critical service interruption which exceeds the SLA",
  ],
  "Financial Loss": [AED_FINANCIAL_BANDS[0].text, AED_FINANCIAL_BANDS[1].text, AED_FINANCIAL_BANDS[2].text],
  "Legal/Regulatory & Compliance": [
    "Breach of contract or regulatory compliance failure resolved without material penalty or lawsuits OR isolated failure to meet internal policy & procedures",
    "Breach leading to low/moderate penalties and minor lawsuits OR repeated failure to meet internal policy & procedures",
    "Breach leading to significant penalties, major lawsuits with major risk to services OR critical non-compliances in an external audit",
  ],
  "Health & Safety": [
    "Injury to personnel where hospitalization is not required",
    "Injury to personnel where hospitalization is required",
    "Fatality or major injury to internal or external stakeholders",
  ],
};

/** Category RTO: first timeframe where impact ≥ 2. */
export const catRTO = (vals: ImpactSeries): number | null => {
  for (const t of BIA_TF) {
    const v = vals[t];
    if (v && v >= 2) return t;
  }
  return null;
};

/** Category MTPD: first timeframe where impact = 3. */
export const catMTPD = (vals: ImpactSeries): number | null => {
  for (const t of BIA_TF) {
    const v = vals[t];
    if (v && v >= 3) return t;
  }
  return null;
};

const minOrNull = (xs: (number | null)[]): number | null => {
  const ys = xs.filter((x): x is number => x != null);
  return ys.length ? Math.min(...ys) : null;
};

/** Organisation RTO: MIN across all categories. */
export const calcRTO = (impacts: ImpactMatrix): number | null => minOrNull(BIA_IMPACT_CATS.map((c) => catRTO(impacts[c] || {})));

/** Organisation MTPD: MIN across all categories. */
export const calcMTPD = (impacts: ImpactMatrix): number | null => minOrNull(BIA_IMPACT_CATS.map((c) => catMTPD(impacts[c] || {})));

export type Criticality = "Critical" | "High" | "Non-Critical" | "—";

/** Process criticality from RTO: 2–8h Critical · >8–<48h High · ≥48h Non-Critical. */
export const critFromRTO = (rto: number | null): Criticality =>
  rto == null ? "—" : rto >= 2 && rto <= 8 ? "Critical" : rto > 8 && rto < 48 ? "High" : "Non-Critical";

export interface RtoTier {
  t: "Platinum" | "Gold" | "Silver" | "Bronze";
  label: string;
  max: number;
  c: string;
}

/** RTO tiers: Platinum ≤2h (cyan) · Gold ≤4h (amber) · Silver ≤8h (slate) · Bronze >8h (bronze). */
export const RTO_PRIORITIZATION: readonly RtoTier[] = [
  { t: "Platinum", label: "Platinum - Required within 2 Hours", max: 2, c: "#22d3ee" },
  { t: "Gold", label: "Gold - Required within 4 Hours", max: 4, c: "#fbbf24" },
  { t: "Silver", label: "Silver - Required within 8Hrs", max: 8, c: "#94a3b8" },
  { t: "Bronze", label: "Bronze - Requirement is over 8 hrs", max: Infinity, c: "#c2855a" },
];

export const rtoPriority = (rto: number | null | undefined): RtoTier | null =>
  rto == null ? null : RTO_PRIORITIZATION.find((p) => rto <= p.max) || RTO_PRIORITIZATION[3];

/** A fresh, empty impact matrix with every category present. */
export const EMPTY_IMPACTS = (): ImpactMatrix =>
  BIA_IMPACT_CATS.reduce<ImpactMatrix>((m, c) => {
    m[c] = {};
    return m;
  }, {});
