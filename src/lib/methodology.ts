/**
 * Keystone GRC assessment methodology.
 *
 * NON-NEGOTIABLE: these functions encode the ISO methodology the platform is
 * built on. The formulas and thresholds are preserved exactly from the
 * prototype and the handover; changing any of them changes every score in the
 * system. They are covered by src/lib/methodology.test.ts.
 */
import type { ImpactMatrix, ImpactSeries, InherentRating, ResidualClass, Risk } from "@/types/domain";

/* ════════════════════════════ ERM (ISO 31000) ════════════════════════════
   - Likelihood 1–5, Impact 1–5, Inherent score = L + I  (range 2–10)
   - Inherent rating: ≤5 Low · 6 Moderate · 7–8 Significant · 9–10 Extreme
   - Control rating 1–10 (lower = stronger):
       1–2 Adequate/Excellent · 3–4 Adequate/Good · 5–6 Inadequate/Fair
       7–8 Inadequate/Poor · 9–10 Inadequate/Unsatisfactory
   - Residual class: No Major Concern · Periodic Monitoring ·
       Continuous Review · Active Management
   ═════════════════════════════════════════════════════════════════════════ */

/** Inherent score = Likelihood + Impact (2–10). NEVER change this formula. */
export const inherentScore = (likelihood: number, impact: number): number => likelihood + impact;

/** Rating band for an inherent score (2–10). */
export const inherentRating = (s: number): InherentRating =>
  s >= 9 ? "Extreme" : s >= 7 ? "Significant" : s === 6 ? "Moderate" : "Low";

/** Adequacy wording for a control rating (1–10, lower = stronger). */
export const controlAdequacy = (r: number): string =>
  r <= 2
    ? "Adequate · Excellent"
    : r <= 4
      ? "Adequate · Good"
      : r <= 6
        ? "Inadequate · Fair"
        : r <= 8
          ? "Inadequate · Poor"
          : "Inadequate · Unsatisfactory";

/** Average of individual control ratings, rounded to the nearest whole rating. null when there are none. */
export const averageControlRating = (ratings: number[]): number | null =>
  ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null;

/**
 * Residual class from inherent score and control rating.
 * Thresholds are exact — do not round or adjust.
 */
export const residualClass = (score: number, ctrl: number): ResidualClass => {
  const rating = inherentRating(score);
  const adequate = ctrl <= 4;
  if (rating === "Extreme") return "Active Management";
  if (rating === "Significant") return adequate ? "Continuous Review" : "Active Management";
  if (rating === "Moderate") return adequate ? "No Major Concern" : ctrl <= 6 ? "Periodic Monitoring" : "Continuous Review";
  return adequate ? "No Major Concern" : "Periodic Monitoring";
};

/** Active Management and Continuous Review mandate treatment — it is not optional. */
export const treatmentMandatory = (res: ResidualClass): boolean =>
  res === "Active Management" || res === "Continuous Review";

/** Convenience: residual class for a risk record. */
export const riskResidual = (r: Pick<Risk, "L" | "I" | "ctrl">): ResidualClass => residualClass(inherentScore(r.L, r.I), r.ctrl);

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
