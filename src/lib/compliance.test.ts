import assert from "node:assert/strict";
import { test } from "node:test";
import { STANDARDS } from "@/data/constants";
import { clauseKey, currentStatus, integratedCompliance, isGap, notApplicableCount, openRequirements, openingStatus, requirementState, standardCompliance, systemCompliance, tally, withAssessments } from "@/lib/compliance";

const clauses = (...s: string[]) => s.map((status) => ({ status }));

test("a requirement is met, partly met or not met", () => {
  assert.equal(requirementState("Compliant"), "met");
  assert.equal(requirementState("Partial"), "partly");
  assert.equal(requirementState("Gap"), "notMet");
  assert.equal(requirementState("Something else"), "notMet");
});

test("a standard's score counts partly met as half", () => {
  assert.deepEqual(tally(clauses("Compliant", "Compliant", "Compliant", "Partial", "Partial")), { met: 3, partly: 2, notMet: 0, total: 5, pct: 80 });
  assert.equal(tally(clauses("Compliant", "Gap")).pct, 50);
  assert.equal(tally(clauses("Gap", "Gap")).pct, 0);
  assert.equal(tally(clauses("Compliant")).pct, 100);
  assert.equal(tally([]).pct, 0);
});

test("a system's score is the average of its standards", () => {
  const systems = systemCompliance(STANDARDS);
  assert.deepEqual(systems.map((s) => s.id), ["erm", "bcms", "isms"]);
  for (const sys of systems) {
    assert.ok(sys.standards.length >= 1);
    assert.equal(sys.pct, Math.round(sys.standards.reduce((n, s) => n + s.tally.pct, 0) / sys.standards.length));
    assert.equal(sys.counts.total, sys.counts.met + sys.counts.partly + sys.counts.notMet);
  }
  assert.equal(systems.find((s) => s.id === "bcms")?.standards.length, 2);
});

test("integrated compliance is the average of the three systems", () => {
  assert.equal(integratedCompliance([{ pct: 80 }, { pct: 68 }, { pct: 50 }]), 66);
  const systems = systemCompliance(STANDARDS);
  assert.equal(integratedCompliance(systems), Math.round(systems.reduce((n, s) => n + s.pct, 0) / 3));
  assert.equal(integratedCompliance([]), 0);
});

test("every standard is scored from its own requirements", () => {
  for (const s of STANDARDS) {
    const t = standardCompliance(s);
    assert.equal(t.total, s.clauses.length);
    assert.ok(t.pct >= 0 && t.pct <= 100);
  }
});

test("open requirements list what is not met first, and nothing that is met", () => {
  const open = openRequirements(STANDARDS);
  assert.ok(open.length > 0);
  assert.ok(open.every((r) => r.state !== "met"));
  const firstPartly = open.findIndex((r) => r.state === "partly");
  assert.ok(open.slice(firstPartly).every((r) => r.state === "partly"));
  const all = STANDARDS.flatMap((s) => s.clauses).filter((c) => c.status !== "Compliant").length;
  assert.equal(open.length, all);
});

/* ── Assessments laid over the opening statuses ── */

const std = (id: string, ...statuses: string[]) => ({ id, name: id, scope: "", clauses: statuses.map((status, i) => ({ ref: `${i + 1}`, req: `Requirement ${i + 1}`, linked: "", role: "", status, evidence: "", next: "2026-12-01" })) });

test("without assessments every figure is the opening figure", () => {
  for (const s of STANDARDS) assert.deepEqual(standardCompliance(s, {}), standardCompliance(s));
  assert.deepEqual(systemCompliance(STANDARDS, {}), systemCompliance(STANDARDS));
  assert.equal(withAssessments(STANDARDS, {}), STANDARDS);
  assert.equal(withAssessments(STANDARDS), STANDARDS);
});

test("an assessment replaces the opening status in the standard's score", () => {
  const s = std("s1", "Compliant", "Partial", "Gap", "Gap");
  assert.equal(standardCompliance(s).pct, 38); // (1 + 0.5) / 4
  const overlay = { [clauseKey("s1", "3")]: { status: "Met" as const }, [clauseKey("s1", "4")]: { status: "Partly met" as const } };
  assert.deepEqual(standardCompliance(s, overlay), { met: 2, partly: 2, notMet: 0, total: 4, pct: 75 }); // (2 + 1) / 4
  assert.deepEqual(standardCompliance(withAssessments([s], overlay)[0]), standardCompliance(s, overlay));
  // An assessment can also lower the score.
  assert.equal(standardCompliance(s, { [clauseKey("s1", "1")]: { status: "Not met" } }).pct, 13); // 0.5 / 4
});

test("an assessment for another standard with the same clause number is not applied", () => {
  const s = std("s1", "Gap");
  assert.equal(standardCompliance(s, { [clauseKey("s2", "1")]: { status: "Met" } }).pct, 0);
});

test("a requirement that does not apply is left out of the count", () => {
  const s = std("s1", "Compliant", "Gap", "Gap");
  const overlay = { [clauseKey("s1", "3")]: { status: "Not applicable" as const } };
  assert.deepEqual(standardCompliance(s, overlay), { met: 1, partly: 0, notMet: 1, total: 2, pct: 50 });
  assert.equal(notApplicableCount(s, overlay), 1);
  assert.equal(notApplicableCount(s), 0);
  assert.equal(openRequirements([s], overlay).length, 1);
  // Every requirement not applicable: nothing to score.
  assert.equal(standardCompliance(std("s1", "Gap"), { [clauseKey("s1", "1")]: { status: "Not applicable" } }).pct, 0);
});

test("system and integrated figures follow the assessments", () => {
  const before = systemCompliance(STANDARDS);
  const erm = STANDARDS.find((s) => s.id === "iso31000")!;
  const overlay = Object.fromEntries(erm.clauses.map((c) => [clauseKey(erm.id, c.ref), { status: "Met" as const }]));
  const after = systemCompliance(STANDARDS, overlay);
  assert.equal(after.find((s) => s.id === "erm")?.pct, 100);
  assert.equal(after.find((s) => s.id === "bcms")?.pct, before.find((s) => s.id === "bcms")?.pct);
  assert.ok(integratedCompliance(after) > integratedCompliance(before));
  assert.deepEqual(systemCompliance(withAssessments(STANDARDS, overlay)), after);
});

test("open requirements follow the assessments and take the assessment's next review date", () => {
  const s = std("s1", "Compliant", "Gap");
  assert.deepEqual(openRequirements([s]).map((r) => r.ref), ["2"]);
  assert.deepEqual(openRequirements([s], { [clauseKey("s1", "2")]: { status: "Met" } }), []);
  const open = openRequirements([s], { [clauseKey("s1", "1")]: { status: "Partly met", nextReview: "2027-03-01" } });
  assert.deepEqual(open.map((r) => [r.ref, r.state, r.next]), [["2", "notMet", "2026-12-01"], ["1", "partly", "2027-03-01"]]);
});

test("the current status is the assessment when there is one, otherwise the opening status", () => {
  const c = { ref: "1", status: "Partial" };
  assert.equal(openingStatus(c), "Partly met");
  assert.equal(currentStatus("s1", c), "Partly met");
  assert.equal(currentStatus("s1", c, { [clauseKey("s1", "1")]: { status: "Met" } }), "Met");
  assert.equal(openingStatus({ status: "Compliant" }), "Met");
  assert.equal(openingStatus({ status: "Gap" }), "Not met");
  assert.equal(openingStatus({ status: "Something else" }), "Not met");
  assert.ok(isGap("Partly met") && isGap("Not met") && !isGap("Met") && !isGap("Not applicable"));
});
