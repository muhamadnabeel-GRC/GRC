import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SEED_ANALYSES } from "../data/bia";
import { sampleCompetence } from "../data/competence";
import { DEPTS } from "../data/org";
import { seedRisks } from "../data/risks";
import { ACTIVITIES, annualBia, annualChampion, annualCsv, annualProgramme, annualRegister, annualTotals, annualTraining, programmeYears } from "./annual";
import type { ImpactAnalysis, Risk } from "../types/domain";

const TODAY = "2026-12-15";
const input = () => ({ depts: DEPTS, risks: seedRisks, continuity: { analyses: SEED_ANALYSES }, competence: sampleCompetence() });
const row = (year: number, dept: string) => annualProgramme(input(), year, TODAY).find((r) => r.dept === dept)!;

describe("annual programme: the impact analysis of each department, year by year", () => {
  it("is completed for the year in which a version was approved, and stays so when the year is looked at later", () => {
    const it2026 = row(2026, "Information Technology").bia;
    assert.deepEqual([it2026.state, it2026.when, it2026.whenLabel], ["Completed", "2026-05-22", "Done"]);
    assert.match(it2026.detail, /version 2 was approved on 22 May 2026/);
    assert.equal(row(2025, "Information Technology").bia.when, "2025-11-20", "last year's approval is last year's record");
    assert.equal(row(2025, "Operations").bia.state, "Completed");
  });

  it("an analysis approved last year is due this year by its review date, and overdue once that date has passed", () => {
    const ops = row(2026, "Operations").bia;
    assert.deepEqual([ops.state, ops.when, ops.whenLabel], ["Due", "2026-12-20", "Due"]);
    const late = annualBia(SEED_ANALYSES, "Operations", 2026, "2026-12-28");
    assert.deepEqual([late.state, late.tone, late.when], ["Overdue", "bad", "2026-12-20"]);
  });

  it("a draft or an analysis waiting for approval is in progress; a department with none has not started", () => {
    assert.equal(row(2026, "Human Capital").bia.text, "In progress: draft");
    assert.equal(row(2026, "Finance").bia.text, "In progress: with Head");
    const legal = row(2026, "Legal").bia;
    assert.deepEqual([legal.state, legal.tone, legal.when], ["Not started", "bad", "2026-12-31"]);
  });

  it("a new version opened for the yearly review counts only once it is approved", () => {
    const ops = SEED_ANALYSES.find((a) => a.id === "BIA-OPS")!;
    const reopened: ImpactAnalysis = { ...ops, stage: "Draft", version: 2 };
    const during = annualBia([reopened], "Operations", 2026, TODAY);
    assert.equal(during.state, "In progress");
    assert.match(during.detail, /version 1, approved on 20 Dec 2025, stays in force/);
    const approved: ImpactAnalysis = { ...ops, version: 2, nextReview: "2027-12-18", versions: [...ops.versions, { version: 2, approvedAt: "2026-12-18", approvedBy: "Amira Hassan", note: "Yearly review" }] };
    assert.deepEqual([annualBia([approved], "Operations", 2026, "2026-12-19").state, annualBia([approved], "Operations", 2027, "2026-12-19").when], ["Completed", "2027-12-18"]);
  });

  it("next year shows what is planned, and a past year with nothing on record says so", () => {
    const next = row(2027, "Information Technology").bia;
    assert.deepEqual([next.state, next.when], ["Planned", "2027-05-22"]);
    assert.equal(row(2025, "Legal").bia.state, "No record");
    assert.deepEqual(programmeYears(TODAY), [2025, 2026, 2027]);
  });
});

describe("annual programme: register review, champion review and training", () => {
  it("the register review counts the risks reviewed in the year and names the ones that are late", () => {
    assert.equal(row(2026, "Operations").register.state, "Completed");
    const hc = row(2026, "Human Capital").register;
    assert.deepEqual([hc.state, hc.text], ["Overdue", "5 of 6 reviewed"]);
    assert.match(hc.detail, /1 review past the due date: ERM-030/);
    assert.equal(row(2025, "Human Capital").register.state, "No record", "a past year is never inferred");
    assert.equal(annualRegister([], "Legal", 2026, TODAY).text, "No risks registered");
  });

  it("a dated review moves a risk into the year it was done", () => {
    const r = seedRisks.find((x) => x.id === "ERM-030")!;
    const reviewed = { ...r, wf: { ...(r.wf ?? { stage: "Registered", raisedBy: "", raisedAt: "", assessment: { status: "Released", versions: [] }, plan: { status: "Not required" }, history: [] }), review: { last: "2026-12-10", due: "2027-06-10" } } } as Risk;
    const others = seedRisks.filter((x) => x.dept === "Human Capital" && x.id !== "ERM-030");
    assert.equal(annualRegister([...others, reviewed], "Human Capital", 2026, TODAY).state, "Completed");
  });

  it("the champion review needs an assessment of each confirmed champion in the year", () => {
    const ops = row(2026, "Operations").champion;
    assert.deepEqual([ops.state, ops.when], ["Completed", "2026-12-04"]);
    const legal = row(2026, "Legal").champion;
    assert.deepEqual([legal.state, legal.when], ["Due", "2026-12-31"]);
    assert.match(legal.detail, /not assessed in 2026/);
    const c = sampleCompetence();
    assert.equal(annualChampion({ ...c, roles: c.roles.map((r) => (r.dept === "Legal" ? { ...r, primary: {} } : r)) }, "Legal", 2026, TODAY).text, "No champion");
  });

  it("the training cycle needs attendance and the quizzes finished; next year shows the session already planned", () => {
    assert.equal(row(2026, "Operations").training.state, "Completed");
    const hc = row(2026, "Human Capital").training;
    assert.deepEqual([hc.state, hc.text], ["In progress", "1 quiz to finish"]);
    const next = annualTraining(sampleCompetence(), "Operations", 2027, TODAY);
    assert.deepEqual([next.state, next.text, next.when], ["Planned", "Session planned", "2027-01-20"]);
  });

  it("totals and the download agree with the rows", () => {
    const rows = annualProgramme(input(), 2026, TODAY);
    const t = annualTotals(rows);
    assert.deepEqual(t.map((x) => [x.key, x.completed, x.of]), [["bia", 1, 7], ["register", 6, 7], ["champion", 6, 7], ["training", 5, 7]]);
    for (const r of rows) assert.equal(r.done, ACTIVITIES.filter((a) => r[a.key].state === "Completed").length);
    const csv = annualCsv(rows, 2026).split("\r\n");
    assert.equal(csv.length, 8);
    assert.match(csv[0], /Business impact analysis 2026/);
    assert.match(csv.find((l) => l.startsWith("Operations"))!, /Due \(due 2026-12-20\)/);
  });
});
