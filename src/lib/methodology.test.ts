/**
 * Locks the ISO methodology down. If one of these fails, a formula or a
 * threshold changed — that breaks every assessment in the system.
 * Run with: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AED_FINANCIAL_BANDS,
  averageControlRating,
  calcMTPD,
  calcRTO,
  catMTPD,
  catRTO,
  controlAdequacy,
  critFromRTO,
  financialImpactLevel,
  inherentRating,
  inherentScore,
  residualClass,
  riskVisible,
  rtoPriority,
  treatmentMandatory,
} from "./methodology";

test("inherent score is L + I in the range 2–10", () => {
  assert.equal(inherentScore(1, 1), 2);
  assert.equal(inherentScore(5, 5), 10);
  assert.equal(inherentScore(4, 5), 9);
});

test("inherent rating bands", () => {
  const expected: Record<number, string> = { 2: "Low", 3: "Low", 4: "Low", 5: "Low", 6: "Moderate", 7: "Significant", 8: "Significant", 9: "Extreme", 10: "Extreme" };
  for (const [s, r] of Object.entries(expected)) assert.equal(inherentRating(Number(s)), r, `score ${s}`);
});

test("control adequacy wording", () => {
  assert.equal(controlAdequacy(1), "Adequate · Excellent");
  assert.equal(controlAdequacy(4), "Adequate · Good");
  assert.equal(controlAdequacy(5), "Inadequate · Fair");
  assert.equal(controlAdequacy(8), "Inadequate · Poor");
  assert.equal(controlAdequacy(10), "Inadequate · Unsatisfactory");
});

test("average control rating", () => {
  assert.equal(averageControlRating([]), null);
  assert.equal(averageControlRating([6, 5, 4]), 5);
});

test("residual class matrix is exact", () => {
  // Extreme → always Active Management
  for (let c = 1; c <= 10; c++) assert.equal(residualClass(9, c), "Active Management");
  // Significant → Continuous Review only when controls adequate (≤4)
  assert.equal(residualClass(7, 4), "Continuous Review");
  assert.equal(residualClass(8, 5), "Active Management");
  // Moderate
  assert.equal(residualClass(6, 4), "No Major Concern");
  assert.equal(residualClass(6, 6), "Periodic Monitoring");
  assert.equal(residualClass(6, 7), "Continuous Review");
  // Low
  assert.equal(residualClass(5, 4), "No Major Concern");
  assert.equal(residualClass(2, 10), "Periodic Monitoring");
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
  assert.equal(rtoPriority(2)?.c, "#22d3ee");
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
