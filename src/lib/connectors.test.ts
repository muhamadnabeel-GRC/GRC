import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ASSETS, INFOSEC_RISKS } from "../data/assets";
import { SEED_ANALYSES } from "../data/bia";
import { sampleCompetence } from "../data/competence";
import { CMDB_FEED, DMS_FEED, HEALTH_FEED, HR_FEED } from "../data/connectorFeeds";
import { POLICY_DOCS } from "../data/policies";
import { seedRisks } from "../data/risks";
import { assetLifecycle, canManageConnectors, closeFinding, compareVersions, healthStatus, kriName, supportRiskDraft, syncCmdb, syncDms, syncHealth, syncHr, type Finding } from "./connectors";
import { toBiaRows } from "./continuity";

const admin = { name: "Amira Hassan", title: "Risk Specialist", role: "GRC Administrator" };
const NOW = "2026-12-16T09:00";
const cmdbCtx = (assets = ASSETS, known: Finding[] = []) => ({ assets, ismsRisks: INFOSEC_RISKS, risks: seedRisks, processes: toBiaRows(SEED_ANALYSES), known });
const byId = (fs: Finding[], start: string) => fs.find((f) => f.id.startsWith(start));

describe("connectors: only the administrator runs them", () => {
  it("lets the Risk Specialist manage connections and nobody else", () => {
    assert.equal(canManageConnectors(admin), true);
    assert.equal(canManageConnectors({ role: "Department Head" }), false);
    assert.equal(canManageConnectors({ role: "Risk / BCM Champion" }), false);
  });
});

describe("asset inventory connector", () => {
  const first = syncCmdb(CMDB_FEED, cmdbCtx(), admin, NOW);

  it("adds an asset that is new at the source, for its department to classify", () => {
    const added = first.assets.filter((a) => a.cmdb?.added);
    assert.deepEqual(added.map((a) => a.name), ["Document Management Platform", "Examination Scheduling Service"]);
    assert.equal(added[0].cls?.status, "Not proposed");
    assert.equal(new Set(first.assets.map((a) => a.id)).size, first.assets.length, "every asset keeps a unique id");
    assert.equal(byId(first.findings, "cmdb:new:CI-1006")!.status, "Applied");
  });

  it("carries a changed owner over and says so", () => {
    assert.equal(first.assets.find((a) => a.name === "HR Records Database")!.owner, "Hana Yusuf");
    assert.match(byId(first.findings, "cmdb:owner:CI-1005")!.detail, /owner Head of HC to Hana Yusuf/);
  });

  it("marks a retired asset, keeps it, and names what still depends on it", () => {
    const crm = first.assets.find((a) => a.name === "CRM System")!;
    assert.equal(crm.cmdb?.status, "Retired");
    assert.equal(first.assets.length, ASSETS.length + 2, "nothing is removed from the register");
    const f = byId(first.findings, "cmdb:retired:CI-1003")!;
    assert.equal(f.status, "To decide");
    assert.ok(f.affects.some((x) => x.type === "asset risk" && x.id === "IS-04"));
    assert.ok(f.affects.some((x) => x.type === "risk" && x.id === "ERM-007"));
    assert.ok(f.affects.some((x) => x.type === "process"), "the processes that depend on it are listed");
    assert.deepEqual(first.reviewRisks.map((r) => r.id), ["ERM-007"], "the linked enterprise risk is made due for review");
    assert.equal(assetLifecycle(crm, "2026-12-16")!.tone, "bad");
  });

  it("flags an asset that is out of support, and one that soon will be", () => {
    const out = byId(first.findings, "cmdb:support:CI-1005")!;
    assert.equal(out.tone, "bad");
    assert.equal(out.action, "raiseRisk");
    const soon = byId(first.findings, "cmdb:support:CI-1001")!;
    assert.equal(soon.tone, "warn");
    assert.match(soon.title, /supplier support ends on 31 Mar 2027/);
    assert.equal(byId(first.findings, "cmdb:support:CI-1002"), undefined, "support that ends years away is not flagged");
    const erp = first.assets.find((a) => a.name === "ERP Core")!;
    assert.match(assetLifecycle(erp, "2026-12-16")!.text, /Support ends in 105 days/);
    assert.equal(assetLifecycle(erp, "2026-01-01"), null);
  });

  it("changes nothing on a second run", () => {
    const again = syncCmdb(CMDB_FEED, cmdbCtx(first.assets, first.findings), admin, "2026-12-17T09:00");
    assert.equal(again.findings.length, 0);
    assert.equal(again.reviewRisks.length, 0);
    assert.equal(again.assets.length, first.assets.length);
    assert.equal(again.run.summary, "No change since the last run");
  });

  it("treats an asset the source stops listing as retired, and one the source never listed as to be checked", () => {
    const gone = syncCmdb(CMDB_FEED.filter((i) => i.ci !== "CI-1001"), cmdbCtx(first.assets, first.findings), admin, NOW);
    assert.equal(gone.assets.find((a) => a.name === "ERP Core")!.cmdb?.status, "Retired");
    assert.ok(byId(gone.findings, "cmdb:removed:CI-1001"));
    const local = syncCmdb(CMDB_FEED.filter((i) => i.ci !== "CI-1004"), cmdbCtx(), admin, NOW);
    assert.equal(byId(local.findings, "cmdb:unknown:AST-04")!.status, "To decide");
  });

  it("proposes an asset risk for a support finding, rated harder once support has ended", () => {
    const hr = first.assets.find((a) => a.name === "HR Records Database")!;
    const d = supportRiskDraft(hr, "2026-12-16");
    assert.equal(d.asset, "HR Records Database");
    assert.equal(d.likelihood, 4);
    assert.match(d.vuln, /Out of supplier support since 30 Sep 2026/);
    assert.equal(supportRiskDraft(first.assets.find((a) => a.name === "ERP Core")!, "2026-12-16").likelihood, 3);
  });
});

describe("service health connector", () => {
  const assets = syncCmdb(CMDB_FEED, cmdbCtx(), admin, NOW).assets;
  const res = syncHealth(HEALTH_FEED, { assets, kris: [], known: [] }, admin, NOW);

  it("rates availability against the target", () => {
    assert.equal(healthStatus(99.9, 99.9), "Green");
    assert.equal(healthStatus(99.5, 99.9), "Amber");
    assert.equal(healthStatus(99.39, 99.9), "Red");
  });

  it("keeps one indicator per monitored service, linked to the asset's enterprise risk", () => {
    assert.equal(res.kris.length, HEALTH_FEED.length);
    const dc = res.kris.find((k) => k.name === kriName("Primary Data Centre"))!;
    assert.deepEqual([dc.status, dc.risk, dc.value], ["Red", "ERM-010", 98.2]);
    assert.equal(res.kris.find((k) => k.asset === "ERP Core")!.status, "Amber");
    assert.equal(res.kris.find((k) => k.asset === "Identity & Access Service")!.status, "Green");
  });

  it("calls a review of the linked risk when an indicator turns red, once", () => {
    assert.deepEqual(res.reviewRisks.map((r) => r.id), ["ERM-010"]);
    const again = syncHealth(HEALTH_FEED, { assets, kris: res.kris, known: res.findings }, admin, NOW);
    assert.equal(again.reviewRisks.length, 0);
    assert.equal(again.findings.length, 0);
    assert.equal(again.kris.length, res.kris.length, "the readings are still refreshed");
  });
});

describe("staff records connector", () => {
  const comp = sampleCompetence();
  const res = syncHr(HR_FEED, { risks: seedRisks, assets: ASSETS, competence: comp, staff: [], known: [] }, admin, NOW);

  it("lists what is still in the name of someone who left", () => {
    const f = byId(res.findings, "hr:left:S-0061")!;
    assert.equal(f.status, "To decide");
    assert.equal(f.affects.filter((x) => x.type === "risk").length, seedRisks.filter((r) => [r.owner, r.controlOwner, r.mitOwner].includes("Khalid Rahman")).length);
    assert.ok(f.affects.some((x) => x.type === "asset" && x.label === "CRM System"));
  });

  it("flags a champion role still held after a move to another department", () => {
    const f = byId(res.findings, "hr:moved:S-0107")!;
    assert.match(f.title, /Tomas Reyes moved to Quality Assurance and is still Backup champion of Operations/);
  });

  it("adds a joiner to the staff list once", () => {
    assert.equal(byId(res.findings, "hr:joined:S-0190")!.status, "Applied");
    assert.equal(res.staff.length, HR_FEED.length);
    const again = syncHr(HR_FEED, { risks: seedRisks, assets: ASSETS, competence: comp, staff: res.staff, known: res.findings }, admin, NOW);
    assert.equal(again.findings.length, 0);
  });
});

describe("document library connector", () => {
  const res = syncDms(DMS_FEED, { policies: POLICY_DOCS, known: [] }, admin, NOW);

  it("compares version numbers as numbers", () => {
    assert.ok(compareVersions("1.9", "1.10") < 0);
    assert.ok(compareVersions("2.0", "1.10") > 0);
    assert.equal(compareVersions("3", "3.0"), 0);
  });

  it("flags a published copy that is behind, a document never published, and one the library does not hold", () => {
    assert.equal(byId(res.findings, "dms:behind:POL-001")!.action, "publish");
    assert.equal(byId(res.findings, "dms:missing:POL-003")!.action, "publish");
    assert.equal(byId(res.findings, "dms:unknown:DMS-0412")!.status, "To decide");
    assert.equal(res.findings.some((f) => f.id.includes("POL-002")), false, "a document in step raises nothing");
    assert.equal(res.inStep, 1);
  });

  it("is in step once the approved version is published", () => {
    const published = [...DMS_FEED.filter((d) => d.ref !== "POL-001"), { ref: "POL-001", title: "x", version: POLICY_DOCS.find((p) => p.id === "POL-001")!.version, published: "2026-12-16" }];
    const again = syncDms(published, { policies: POLICY_DOCS, known: res.findings }, admin, NOW);
    assert.equal(again.inStep, 2);
    assert.equal(again.findings.length, 0);
  });
});

describe("closing a finding", () => {
  const f = syncDms(DMS_FEED, { policies: POLICY_DOCS, known: [] }, admin, NOW).findings[0];
  it("needs the administrator and a note, and happens once", () => {
    assert.equal(closeFinding(f, "Done", "Published", { name: "x", title: "x", role: "Department Head" }, NOW).ok, false);
    assert.equal(closeFinding(f, "Done", "  ", admin, NOW).ok, false);
    const done = closeFinding(f, "Dismissed", "Kept on paper only", admin, NOW);
    assert.ok(done.ok);
    assert.deepEqual([done.finding.status, done.finding.outcome, done.finding.closedBy], ["Dismissed", "Kept on paper only", "Amira Hassan"]);
    assert.equal(closeFinding(done.finding, "Done", "again", admin, NOW).ok, false);
  });
});
