/**
 * Locks the ISO methodology down. If one of these fails, a formula or a
 * threshold changed — that breaks every assessment in the system.
 * Run with: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AED_FINANCIAL_BANDS,
  additionalControlRating,
  averageControlRating,
  awaitingTarget,
  calcMTPD,
  calcRTO,
  catMTPD,
  catRTO,
  controlAdequacy,
  controlAdequacyLabel,
  controlIsAdequate,
  controlQuality,
  critFromRTO,
  financialImpactLevel,
  inherentRating,
  inherentScore,
  matrixRating,
  residualClass,
  residualLevel,
  riskFinal,
  riskInherent,
  riskResidual,
  riskStatus,
  riskVisible,
  rtoPriority,
  treatmentMandatory,
} from "./methodology";
import type { Risk, RiskControl, RiskTreatment } from "@/types/domain";

test("inherent score is L + I in the range 2–10", () => {
  assert.equal(inherentScore(1, 1), 2);
  assert.equal(inherentScore(5, 5), 10);
  assert.equal(inherentScore(4, 5), 9);
});

test("inherent rating is read from the impact-weighted matrix", () => {
  // Rows: likelihood 5 → 1. Columns: impact 1 → 5. L Low, M Moderate, S Significant, E Extreme.
  const grid: Record<number, string> = { 5: "MSSEE", 4: "MMSEE", 3: "LMMSE", 2: "LLMSS", 1: "LLMMS" };
  const name: Record<string, string> = { L: "Low", M: "Moderate", S: "Significant", E: "Extreme" };
  for (let l = 1; l <= 5; l++) for (let i = 1; i <= 5; i++) assert.equal(matrixRating(l, i), name[grid[l][i - 1]], `likelihood ${l}, impact ${i}`);
});

test("impact outweighs likelihood: the same score can rate differently", () => {
  assert.equal(inherentScore(5, 2), inherentScore(2, 5));
  assert.equal(matrixRating(1, 5), "Significant"); // rare but catastrophic
  assert.equal(matrixRating(5, 1), "Moderate"); // almost certain but notable
  assert.equal(matrixRating(3, 4), "Significant");
  assert.equal(matrixRating(4, 3), "Significant");
  assert.equal(matrixRating(2, 4), "Significant");
  assert.equal(matrixRating(4, 2), "Moderate");
});

test("score bands remain for asset risks that carry only a score", () => {
  const expected: Record<number, string> = { 2: "Low", 5: "Low", 6: "Moderate", 7: "Significant", 8: "Significant", 9: "Extreme", 10: "Extreme" };
  for (const [s, r] of Object.entries(expected)) assert.equal(inherentRating(Number(s)), r, `score ${s}`);
});

test("control adequacy wording", () => {
  assert.equal(controlAdequacy(1), "Adequate-Excellent");
  assert.equal(controlAdequacy(4), "Adequate-Good");
  assert.equal(controlAdequacy(5), "Inadequate-Fair");
  assert.equal(controlAdequacy(8), "Inadequate-Poor");
  assert.equal(controlAdequacy(10), "Inadequate-Unsatisfactory");
  assert.equal(controlAdequacyLabel(4), "Adequate-Good 4");
  assert.equal(controlQuality(6), "Fair");
  assert.equal(controlIsAdequate(4), true);
  assert.equal(controlIsAdequate(5), false);
});

test("average control rating is rounded and ignores unrated controls", () => {
  assert.equal(averageControlRating([]), null);
  assert.equal(averageControlRating([6, 5, 4]), 5);
  assert.equal(averageControlRating([4, 5]), 5);
  assert.equal(averageControlRating([4, 0]), 4);
});

test("residual matrix is exact", () => {
  const AM = "Active Management", CR = "Continuous Review", PM = "Periodic Monitoring", NMC = "No Major Concern";
  // Columns: control rating 1–2, 3–4, 5–6, 7–8, 9–10
  const expected = {
    Extreme: [CR, CR, AM, AM, AM],
    Significant: [NMC, PM, CR, AM, AM],
    Moderate: [NMC, NMC, PM, CR, AM],
    Low: [NMC, NMC, NMC, PM, CR],
  } as const;
  for (const [inherent, row] of Object.entries(expected))
    for (let c = 1; c <= 10; c++) assert.equal(residualLevel(inherent as keyof typeof expected, c), row[Math.floor((c - 1) / 2)], `${inherent}, control ${c}`);
  // The score-based form used by asset risks reads the same table.
  assert.equal(residualClass(9, 4), CR);
  assert.equal(residualClass(7, 5), CR);
  assert.equal(residualClass(6, 4), NMC);
});

const control = (rating: number): RiskControl => ({ ref: "X_C1", name: "c", description: "", type: "Preventive", automation: "Manual", frequency: "Monthly", rating });
const treatment = (rating: number | null): RiskTreatment => ({ ref: "X_AC1", name: "t", description: "", owner: "o", start: "", end: "", cost: "", approval: "Proposed", status: "Planned", completion: 0, effectiveness: "Not assessed", rating });
const risk = (L: number, I: number, controls: number[], treatments: (number | null)[] = []): Pick<Risk, "L" | "I" | "ctrl" | "controls" | "treatments"> => ({ L, I, ctrl: 5, controls: controls.map(control), treatments: treatments.map(treatment) });

test("a risk's residual follows the average of its controls", () => {
  const r = risk(4, 5, [6, 5, 4]); // Extreme, average 5
  assert.equal(riskInherent(r), "Extreme");
  assert.equal(riskResidual(r), "Active Management");
  assert.equal(riskResidual(risk(4, 5, [3, 4])), "Continuous Review");
  assert.equal(riskResidual(risk(3, 3, [4])), "No Major Concern");
});

test("a risk with no controls is treated as having none in place", () => {
  assert.equal(riskResidual(risk(3, 3, [])), "Active Management"); // Moderate, rating 9
  assert.equal(riskResidual(risk(1, 1, [])), "Continuous Review"); // Low, rating 9
});

test("final level uses the additional control rating, else equals residual", () => {
  const untreated = risk(3, 5, [6]);
  assert.equal(additionalControlRating(untreated), null);
  assert.equal(riskFinal(untreated), riskResidual(untreated));
  assert.equal(awaitingTarget(untreated), true);

  const unrated = risk(3, 5, [6], [null]);
  assert.equal(riskFinal(unrated), "Active Management");
  assert.equal(awaitingTarget(unrated), true);

  const rated = risk(3, 5, [6], [4]);
  assert.equal(riskFinal(rated), "Continuous Review");
  assert.equal(awaitingTarget(rated), false);
  assert.equal(riskFinal(risk(3, 4, [5], [3])), "Periodic Monitoring");
});

test("risk status: No Major Concern is Inactive, everything else Active", () => {
  assert.equal(riskStatus(risk(2, 2, [4])), "Inactive");
  assert.equal(riskStatus(risk(3, 4, [4])), "Active");
});

test("Active Management and Continuous Review mandate treatment", () => {
  assert.equal(treatmentMandatory("Active Management"), true);
  assert.equal(treatmentMandatory("Continuous Review"), true);
  assert.equal(treatmentMandatory("Periodic Monitoring"), false);
  assert.equal(treatmentMandatory("No Major Concern"), false);
});

test("BIA category RTO = first timeframe with impact ≥ 2, MTPD = first with impact 3", () => {
  const series = { 2: 1, 4: 1, 8: 2, 24: 2, 48: 3, 168: 3 };
  assert.equal(catRTO(series), 8);
  assert.equal(catMTPD(series), 48);
  assert.equal(catRTO({}), null);
  assert.equal(catMTPD({ 2: 2 }), null);
});

test("organisation RTO/MTPD = MIN across categories", () => {
  const impacts = {
    "Publicity & Reputational": { 8: 2, 24: 3 },
    "Service & Operational": { 4: 2, 8: 3 },
    "Financial Loss": { 24: 2, 48: 3 },
    "Legal/Regulatory & Compliance": { 48: 2 },
    "Health & Safety": {},
  };
  assert.equal(calcRTO(impacts), 4);
  assert.equal(calcMTPD(impacts), 8);
  assert.equal(calcRTO({}), null);
});

test("criticality from RTO", () => {
  assert.equal(critFromRTO(null), "—");
  assert.equal(critFromRTO(2), "Critical");
  assert.equal(critFromRTO(8), "Critical");
  assert.equal(critFromRTO(24), "High");
  assert.equal(critFromRTO(48), "Non-Critical");
  assert.equal(critFromRTO(168), "Non-Critical");
});

test("RTO tiers: Platinum ≤2h, Gold ≤4h, Silver ≤8h, Bronze >8h", () => {
  assert.equal(rtoPriority(null), null);
  assert.equal(rtoPriority(2)?.t, "Platinum");
  assert.equal(rtoPriority(4)?.t, "Gold");
  assert.equal(rtoPriority(8)?.t, "Silver");
  assert.equal(rtoPriority(24)?.t, "Bronze");
  assert.equal(rtoPriority(2)?.c, "#1987a1");
});

test("AED financial bands: Low <100K, Medium 100K–1M, High >1M", () => {
  assert.equal(financialImpactLevel(99_999), 1);
  assert.equal(financialImpactLevel(100_000), 2);
  assert.equal(financialImpactLevel(1_000_000), 2);
  assert.equal(financialImpactLevel(1_000_001), 3);
  assert.deepEqual(AED_FINANCIAL_BANDS.map((b) => b.level), [1, 2, 3]);
});

test("two-tier visibility", () => {
  const own = { dept: "Finance", sharedWith: [] };
  const all = { dept: "IT", sharedWith: ["All"] };
  const ops = { dept: "IT", sharedWith: ["Operations"] };
  assert.equal(riskVisible(own, null), true);
  assert.equal(riskVisible(own, "Finance"), true);
  assert.equal(riskVisible(own, "Operations"), false);
  assert.equal(riskVisible(all, "Finance"), true);
  assert.equal(riskVisible(ops, "Operations"), true);
  assert.equal(riskVisible(ops, "Finance"), false);
});
