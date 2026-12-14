import assert from "node:assert/strict";
import { test } from "node:test";
import { STANDARDS } from "@/data/constants";
import { integratedCompliance, openRequirements, requirementState, standardCompliance, systemCompliance, tally } from "@/lib/compliance";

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
