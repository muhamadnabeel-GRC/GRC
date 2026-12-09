// @ts-nocheck

/* ════════════════════════════ METHODOLOGY ════════════════════════════
   Scoring follows the uploaded templates:
   - Likelihood 1–5, Impact 1–5, Inherent score = L + I  (range 2–10)
   - Inherent rating: ≤5 Low · 6 Moderate · 7–8 Significant · 9–10 Extreme
   - Control rating 1–10 (lower = stronger):
       1–2 Adequate/Excellent · 3–4 Adequate/Good · 5–6 Inadequate/Fair
       7–8 Inadequate/Poor · 9–10 Inadequate/Unsatisfactory
   - Residual class: No Major Concern · Periodic Monitoring ·
       Continuous Review · Active Management
   ═════════════════════════════════════════════════════════════════════ */

export const inherentRating = (s) => (s >= 9 ? "Extreme" : s >= 7 ? "Significant" : s === 6 ? "Moderate" : "Low");

export const controlAdequacy = (r) =>
  r <= 2 ? "Adequate · Excellent" : r <= 4 ? "Adequate · Good" : r <= 6 ? "Inadequate · Fair" : r <= 8 ? "Inadequate · Poor" : "Inadequate · Unsatisfactory";

export const residualClass = (score, ctrl) => {
  const rating = inherentRating(score);
  const adequate = ctrl <= 4;
  if (rating === "Extreme") return "Active Management";
  if (rating === "Significant") return adequate ? "Continuous Review" : "Active Management";
  if (rating === "Moderate") return adequate ? "No Major Concern" : ctrl <= 6 ? "Periodic Monitoring" : "Continuous Review";
  return adequate ? "No Major Concern" : "Periodic Monitoring";
};


/* ════════════════════ COMPREHENSIVE BIA MODEL (per uploaded template) ════════════════════
   Tabs mirror the workbook: Document Control · Impact Assessment · Summary ·
   IT Dependencies · Resource Dependencies · Risk Assessment.
   Impact scale 1 Low / 2 Medium / 3 High across 6 categories and timeframes
   2,4,8,24,48,168 hrs. RTO tiers: Platinum ≤2h · Gold ≤4h · Silver ≤8h · Bronze >24h. */

export const BIA_IMPACT_CATS = ["Publicity & Reputational", "Service & Operational", "Financial Loss", "Legal/Regulatory & Compliance", "Health & Safety"];
export const BIA_TF = [2, 4, 8, 24, 48, 168];
export const tfLabel = (h) => (h === 168 ? "1 wk" : h + "h");
const rtoTier = (hrs) => hrs == null ? null : hrs <= 2 ? { t: "Platinum", c: "#22d3ee", d: "≤ 2 hrs" } : hrs <= 4 ? { t: "Gold", c: "#fbbf24", d: "≤ 4 hrs" } : hrs <= 8 ? { t: "Silver", c: "#64748b", d: "≤ 8 hrs" } : hrs <= 24 ? { t: "Bronze", c: "#b45309", d: "≤ 24 hrs" } : { t: "Bronze", c: "#b45309", d: "> 24 hrs" };
const criticalityOf = (mtpd) => mtpd == null ? "—" : mtpd <= 8 ? "Critical" : mtpd <= 24 ? "High" : mtpd <= 48 ? "Medium" : "Non-Critical";

export const riskVisible = (r, dept) => !dept || r.dept === dept || (r.sharedWith || []).includes("All") || (r.sharedWith || []).includes(dept);
export const isSharedView = (r, dept) => !!dept && r.dept !== dept;
export const BIA_STAGES = ["Draft", "Submitted", "BCM Review", "Approved"];

/* ════════════════════ FULL BIA MODULE (template-faithful, with workflow) ════════════════════
   Mirrors the BIA workbook exactly:
   · Impact Matrix (1 Low / 2 Medium / 3 High definitions per category)
   · Per category: RTO/CATEGORY = first timeframe impact ≥ 2 · MTPD/CATEGORY = first timeframe impact = 3
   · Calculated RTO = MIN of category RTOs · Criticality: RTO 2–8h Critical · >8–<48 High · ≥48 Non-Critical
   · RTO Prioritization: Platinum ≤2 · Gold ≤4 · Silver ≤8 · Bronze over 24 hrs                         */

export const BIA_MATRIX_DEFS = {
  "Publicity & Reputational": ["No public knowledge — internal concern", "Single adverse media coverage, and/or some loss of confidence by stakeholders / business parties", "Extended adverse media coverage. Significant / complete loss of confidence by stakeholders / business parties"],
  "Service & Operational": ["Non-critical service interruption not exceeding SLA", "Critical service interruption which does not exceed SLA OR non-critical service which exceeds the SLA", "Critical service interruption which exceeds the SLA"],
  "Financial Loss": ["0 to 20,000 AED", "20,000 AED to 250,000 AED", "250,000 AED to 1,000,000 AED"],
  "Legal/Regulatory & Compliance": ["Breach of contract or regulatory compliance failure resolved without material penalty or lawsuits OR isolated failure to meet internal policy & procedures", "Breach leading to low/moderate penalties and minor lawsuits OR repeated failure to meet internal policy & procedures", "Breach leading to significant penalties, major lawsuits with major risk to services OR critical non-compliances in an external audit"],
  "Health & Safety": ["Injury to personnel where hospitalization is not required", "Injury to personnel where hospitalization is required", "Fatality or major injury to internal or external stakeholders"],
};

/* template formulas */
export const catRTO = (vals) => { for (const t of BIA_TF) { const v = vals[t]; if (v && v >= 2) return t; } return null; };           // first tf ≥ 2 (R col)
export const catMTPD = (vals) => { for (const t of BIA_TF) { const v = vals[t]; if (v && v >= 3) return t; } return null; };          // first tf = 3 (Q col)
export const calcRTO = (impacts) => { const xs = BIA_IMPACT_CATS.map(c => catRTO(impacts[c] || {})).filter(x => x != null); return xs.length ? Math.min(...xs) : null; };
export const calcMTPD = (impacts) => { const xs = BIA_IMPACT_CATS.map(c => catMTPD(impacts[c] || {})).filter(x => x != null); return xs.length ? Math.min(...xs) : null; };
export const critFromRTO = (rto) => rto == null ? "—" : (rto >= 2 && rto <= 8) ? "Critical" : (rto > 8 && rto < 48) ? "High" : "Non-Critical";   // T col
export const RTO_PRIORITIZATION = [
  { t: "Platinum", label: "Platinum - Required within 2 Hours", max: 2, c: "#22d3ee" }, // cyan
  { t: "Gold", label: "Gold - Required within 4 Hours", max: 4, c: "#fbbf24" },
  { t: "Silver", label: "Silver - Required within 8Hrs", max: 8, c: "#94a3b8" },
  { t: "Bronze", label: "Bronze - Requirement is over 24 hrs", max: Infinity, c: "#c2855a" },
];
export const rtoPriority = (rto) => rto == null ? null : RTO_PRIORITIZATION.find(p => rto <= p.max) || RTO_PRIORITIZATION[3];

export const EMPTY_IMPACTS = () => BIA_IMPACT_CATS.reduce((m, c) => ((m[c] = {}), m), {});
