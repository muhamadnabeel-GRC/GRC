import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, INCIDENTS } from "@/data/actions";
import { ASSETS, INFOSEC_RISKS } from "@/data/assets";
import { BCPS, BIA_RISK_LINKS, BIA_ROWS } from "@/data/bia";
import { KRIS, RISK_CONTROLS, seedRisks } from "@/data/risks";
import type { RatingOverride } from "@/types/domain";
import { allFindings, assetFloor, checkRatings, floorViolations, parseHours, riskLinkage, type LinkageContext } from "./linkage";

const ctx = (overrides: RatingOverride[] = []): LinkageContext => ({
  risks: seedRisks, assets: ASSETS, ismsRisks: INFOSEC_RISKS, processes: BIA_ROWS, bcps: BCPS,
  controls: RISK_CONTROLS, kris: KRIS, actions: ACTIONS, incidents: INCIDENTS, biaRiskLinks: BIA_RISK_LINKS, overrides,
});
const asset = (id: string) => ASSETS.find((a) => a.id === id)!;
const risk = (id: string) => seedRisks.find((r) => r.id === id)!;

test("parseHours", () => {
  assert.equal(parseHours("4h"), 4);
  assert.equal(parseHours("15m"), 0.25);
  assert.equal(parseHours("1 wk"), 168);
  assert.equal(parseHours("—"), null);
});

test("cyber risk ERM-001 spans all three domains", () => {
  const l = riskLinkage(risk("ERM-001"), ctx());
  assert.deepEqual(l.domains, ["ERM", "ISMS", "BCMS"]);
  assert.deepEqual(l.assets.map((a) => a.id).sort(), ["AST-01", "AST-02", "AST-04"]);
  assert.ok(l.criticalProcesses.some((p) => p.id === "BIA-IT-P4"));
  assert.ok(l.findings.some((f) => f.kind === "no-backup-control"), "no offline backup control flagged");
});

test("asset floor follows the fastest critical process it supports", () => {
  const f = assetFloor(asset("AST-04"), ctx()); // Primary Data Centre → Network Services, RTO 2h
  assert.equal(f.A, 5);
  assert.equal(f.crit, "Critical");
  assert.equal(f.I, 4);
});

test("CRM System is under-rated: supports critical processes but A=4, crit High", () => {
  const v = floorViolations(asset("AST-03"), ctx());
  assert.deepEqual(v.map((x) => x.field).sort(), ["A", "crit"]);
  assert.equal(v.find((x) => x.field === "A")!.required, 5);
});

test("lowering a critical asset's rating is caught; a logged override covers that exact value", () => {
  const erp = asset("AST-01");
  const proposed = { ...erp, A: 2, crit: "Medium" };
  assert.equal(checkRatings(erp, proposed, ctx()).length, 2);
  const o: RatingOverride = { id: "o1", assetId: "AST-01", field: "A", required: 5, chosen: 2, justification: "x", actor: "a", role: "r", ts: "t" };
  const v = checkRatings(erp, proposed, ctx([o]));
  assert.ok(v.find((x) => x.field === "A")!.override);
  assert.ok(!v.find((x) => x.field === "crit")!.override);
});

test("recovery gap: data centre RTO 8h vs Network Services 2h", () => {
  const fs = allFindings(ctx());
  const gap = fs.find((f) => f.id === "recovery-gap:AST-04");
  assert.ok(gap);
  assert.equal(gap!.severity, "high");
});

test("an unlinked asset has no floor beyond its classification", () => {
  const f = assetFloor(asset("AST-05"), ctx()); // HR Records, Restricted, supports nothing
  assert.equal(f.C, 5);
  assert.equal(f.A, 1);
  assert.equal(f.crit, "Low");
});

test("findings are de-duplicated and sorted high → low", () => {
  const fs = allFindings(ctx());
  assert.equal(new Set(fs.map((f) => f.id)).size, fs.length);
  const order = { high: 0, med: 1, low: 2 };
  for (let i = 1; i < fs.length; i++) assert.ok(order[fs[i - 1].severity] <= order[fs[i].severity]);
});

test("asset risks roll up only to the enterprise risk they are linked to", () => {
  const c = ctx();
  const l = riskLinkage(seedRisks.find((r) => r.id === "ERM-001")!, c);
  assert.deepEqual(l.ismsRisks.map((r) => r.id).sort(), ["IS-01", "IS-02", "IS-03"]);
});

test("a serious asset risk with no ERM link is raised as a gap; a minor one is not", () => {
  const base = ctx();
  // IS-05 (HR Records) is unlinked but minor → no finding
  assert.ok(!allFindings(base).some((f) => f.kind === "isms-risk-unlinked"));
  // Unlink IS-01 (Ransomware on ERP Core, needs Active Management) → finding
  const c = { ...base, ismsRisks: INFOSEC_RISKS.map((r) => (r.id === "IS-01" ? { ...r, erm: null } : r)) };
  const f = allFindings(c).find((x) => x.id === "isms-risk-unlinked:IS-01");
  assert.ok(f);
  assert.equal(f!.severity, "high");
});
