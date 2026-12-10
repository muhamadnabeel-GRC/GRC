import { test } from "node:test";
import assert from "node:assert/strict";
import { RISK_CYCLES, seedRisks } from "@/data/risks";
import { RISK_CATEGORIES } from "@/lib/riskTaxonomy";
import {
  REGISTER_COLUMNS,
  completeRisk,
  cycleFromRows,
  cycleRatios,
  deliveryLines,
  filterRows,
  interpretMovement,
  nextControlRef,
  nextRiskId,
  nextRiskRef,
  nextTreatmentRef,
  portfolioSummary,
  registerCsv,
  registerLines,
  registerRow,
  registerRows,
  sortRows,
  withControls,
} from "./riskRegister";

const rows = registerRows(seedRisks);
const row = (id: string) => rows.find((r) => r.id === id)!;

test("the register template has 42 columns in three groups", () => {
  assert.equal(REGISTER_COLUMNS.length, 42);
  assert.deepEqual([...new Set(REGISTER_COLUMNS.map((c) => c.group))], ["Risk register", "Current controls", "Risk treatment"]);
  assert.equal(REGISTER_COLUMNS.filter((c) => c.group === "Risk register").length, 13);
  assert.equal(REGISTER_COLUMNS.filter((c) => c.group === "Current controls").length, 13);
  assert.equal(REGISTER_COLUMNS.filter((c) => c.group === "Risk treatment").length, 16);
  assert.equal(new Set(REGISTER_COLUMNS.map((c) => c.key)).size, 42);
});

test("demo register: unique ids and references, valid categories, AI risks present", () => {
  assert.equal(new Set(seedRisks.map((r) => r.id)).size, seedRisks.length);
  assert.equal(new Set(seedRisks.map((r) => r.ref)).size, seedRisks.length);
  const refs = seedRisks.flatMap((r) => [...r.controls.map((c) => c.ref), ...r.treatments.map((t) => t.ref)]);
  assert.equal(new Set(refs).size, refs.length);
  for (const r of seedRisks) assert.ok((RISK_CATEGORIES as readonly string[]).includes(r.category), `${r.id}: ${r.category}`);
  assert.ok(seedRisks.filter((r) => r.category === "Artificial Intelligence").length >= 2);
});

test("a register row carries every calculated field", () => {
  const r = row("ERM-001"); // impact 5, likelihood 4, controls 6 / 5 / 4, one rated treatment (3)
  assert.equal(r.score, 9);
  assert.equal(r.inherent, "Extreme");
  assert.equal(r.ctrlRating, 5);
  assert.equal(r.adequacy, "Inadequate-Fair 5");
  assert.equal(r.residual, "Active Management");
  assert.equal(r.residualLevel, "Extreme");
  assert.equal(r.status, "Active");
  assert.equal(r.needsMitigation, true);
  assert.equal(r.addRating, 3);
  assert.equal(r.final, "Continuous Review");
  assert.equal(r.finalLevel, "Significant");
  assert.equal(r.awaiting, false);
  assert.equal(r.completion, 35);
});

test("the stored average stays in step with the controls", () => {
  for (const r of seedRisks) assert.equal(r.ctrl, registerRow(r).ctrlRating, r.id);
  const r = seedRisks[0];
  assert.equal(withControls(r, []).ctrl, 9);
  assert.equal(withControls(r, [{ ...r.controls[0], rating: 2 }]).ctrl, 2);
});

test("an explicit answer to 'additional mitigation needed' overrides the default", () => {
  const base = seedRisks.find((r) => r.id === "ERM-001")!;
  assert.equal(registerRow({ ...base, mitigationNeeded: false }).needsMitigation, false);
});

test("references follow the section code", () => {
  assert.equal(nextRiskId(seedRisks), `ERM-${String(seedRisks.length + 1).padStart(3, "0")}`);
  const pt = seedRisks.filter((r) => r.section === "Payroll & Treasury").length;
  assert.equal(nextRiskRef(seedRisks, "Payroll & Treasury"), `PT_R${pt + 1}`);
  assert.equal(nextRiskRef(seedRisks, "A Brand New Team"), "ABNT_R1");
  const one = { ref: "PT_R3", controls: [], treatments: [] };
  assert.equal(nextControlRef(one), "PT_C3");
  assert.equal(nextControlRef({ ...one, controls: [{ ...seedRisks[0].controls[0], ref: "PT_C3" }] }), "PT_C3.2");
  assert.equal(nextTreatmentRef(one), "PT_AC3");
});

test("a risk raised elsewhere is completed with register fields", () => {
  const r = completeRisk({ id: "ERM-900", title: "Escalated asset risk", dept: "Information Technology", ctrl: 6 }, seedRisks);
  assert.equal(r.section, "Infrastructure & Operations");
  assert.match(r.ref, /^IO_R\d+$/);
  assert.equal(r.controls.length, 1);
  assert.equal(r.controls[0].rating, 6);
  assert.equal(r.ctrl, 6);
  assert.deepEqual(r.treatments, []);
  const bare = completeRisk({ id: "ERM-901", title: "New", dept: "Finance" }, seedRisks);
  assert.equal(bare.controls.length, 0);
  assert.equal(bare.ctrl, 9);
});

test("filters", () => {
  assert.ok(filterRows(rows, { dept: "Finance" }).every((r) => r.dept === "Finance"));
  assert.ok(filterRows(rows, { category: "Operational" }).every((r) => r.category.startsWith("Operational - ")));
  assert.ok(filterRows(rows, { category: "Artificial Intelligence" }).length >= 2);
  assert.equal(filterRows(rows, { noControls: true }).length, rows.filter((r) => r.controls.length === 0).length);
  assert.ok(filterRows(rows, { scope: "Finance" }).every((r) => r.dept === "Finance" || (r.sharedWith || []).some((d) => d === "All" || d === "Finance")));
  assert.ok(filterRows(rows, { scope: "Finance" }).length >= filterRows(rows, { dept: "Finance" }).length);
  assert.ok(filterRows(rows, { priority: true }).every((r) => r.residual === "Active Management" || r.residual === "Continuous Review"));
  assert.ok(filterRows(rows, { status: "Inactive" }).every((r) => r.residual === "No Major Concern"));
  assert.deepEqual(filterRows(rows, { q: "erm-016" }).map((r) => r.id), ["ERM-016"]);
  assert.ok(filterRows(rows, { L: 4, I: 5 }).some((r) => r.id === "ERM-001"));
  assert.equal(filterRows(rows, {}).length, rows.length);
});

test("sorting by residual puts Active Management first", () => {
  const s = sortRows(rows, "residual", "desc");
  const rank = { "Active Management": 4, "Continuous Review": 3, "Periodic Monitoring": 2, "No Major Concern": 1 };
  for (let i = 1; i < s.length; i++) assert.ok(rank[s[i - 1].residual] >= rank[s[i].residual]);
  assert.equal(sortRows(rows, "ref", "asc")[0].id, "ERM-001");
});

test("full register: one line per control, every column filled from the template", () => {
  const lines = registerLines([row("ERM-001")]);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map((l) => l.cRef), ["SEC_C1.1", "SEC_C1.2", "SEC_C1.3"]);
  assert.equal(lines[0].tRef, "SEC_AC1.1");
  assert.equal(lines[2].tRef, "");
  for (const c of REGISTER_COLUMNS) assert.ok(c.key in lines[0], c.key);
  assert.equal(registerLines(rows).length, rows.reduce((a, r) => a + Math.max(1, r.controls.length, r.treatments.length), 0));
});

test("CSV export has a header and quotes text safely", () => {
  const csv = registerCsv([row("ERM-016")]).split("\r\n");
  assert.equal(csv.length, 2);
  assert.equal(csv[0].split(",").length, 42);
  assert.ok(csv[0].startsWith("Risk ID,Dept. Risk Ref.,Risk Category"));
  assert.ok(csv[1].includes('"Because unpaid leave and allowances are keyed manually, '));
  const formula = registerCsv([{ ...row("ERM-016"), title: "=HYPERLINK(1)" }]);
  assert.ok(formula.includes("'=HYPERLINK(1)"));
});

test("portfolio summary adds up", () => {
  const s = portfolioSummary(rows);
  assert.equal(s.total, rows.length);
  for (const st of s.stages) assert.equal(st.Extreme + st.Significant + st.Moderate + st.Low, rows.length, st.stage);
  assert.equal(s.targets.lower + s.targets.same + s.targets.higher + s.targets.awaiting, s.residualPriorities);
  assert.equal(s.targetsAssessed, s.residualPriorities - s.targets.awaiting);
  assert.equal(s.bySection.reduce((a, x) => a + x.total, 0), s.residualPriorities);
  assert.equal(s.attention.length, s.residualPriorities);
  assert.ok(s.projectedPriorities <= s.residualPriorities);
  assert.equal(s.controlEntries, seedRisks.reduce((a, r) => a + r.controls.length, 0));
});

test("cycle summaries are internally consistent", () => {
  const now = cycleFromRows("2026", rows);
  for (const c of [...RISK_CYCLES, now]) {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    assert.equal(sum(c.inherent), c.total, `${c.cycle} inherent`);
    assert.equal(sum(c.residual), c.total, `${c.cycle} residual`);
    assert.equal(sum(c.byDept), c.total, `${c.cycle} departments`);
    assert.equal(sum(c.heat), c.total, `${c.cycle} heat map`);
    assert.equal(c.active, c.total - (c.residual["No Major Concern"] || 0), `${c.cycle} active`);
    const r = cycleRatios(c);
    assert.equal(r.attention, r.am + r.cr);
  }
  assert.ok(interpretMovement([...RISK_CYCLES, now]).length >= 3);
  assert.equal(interpretMovement([now]).length, 1);
});

test("delivery lines flag overdue work and put completed last", () => {
  const lines = deliveryLines(rows, "2026-12-09");
  assert.equal(lines.length, seedRisks.reduce((a, r) => a + r.treatments.length, 0));
  assert.ok(lines.some((l) => l.overdue));
  assert.ok(lines.filter((l) => l.status === "Completed").every((l) => !l.overdue));
  assert.equal(lines[lines.length - 1].status, "Completed");
});
