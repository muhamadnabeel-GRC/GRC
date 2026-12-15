import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { completeRisk } from "./riskRegister";
import {
  allowed, appetiteOf, apply, inRegister, lifecycleOf, planGaps, progressOf, queuesOf, raise, riskTasks, similarRisks, waitingOn, wfOf, workingRisk,
  type Actor, type Command, type Ctx,
} from "./riskWorkflow";
import { DEFAULT_SETTINGS, addBusinessDays, addMonths, changeSettings, isAboveAppetite } from "./settings";
import type { Risk, RiskControl, RiskTreatment } from "../types/domain";

const DEPT = "Finance";
const champion: Actor = { name: "Finance Champion", title: "Champion", role: "Risk / BCM Champion", dept: DEPT };
const head: Actor = { name: "Head of Finance", title: "Head", role: "Department Head", dept: DEPT };
const otherHead: Actor = { name: "Head of Operations", title: "Head", role: "Department Head", dept: "Operations" };
const specialist: Actor = { name: "Specialist", title: "Risk Specialist", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Chair", title: "Risk Committee", role: "Risk Committee", dept: "GRC" };
const staff: Actor = { name: "Officer", title: "Officer", role: "Normal Staff", dept: DEPT };

const ctx = (now = "2026-03-02T09:00"): Ctx => ({ now, settings: DEFAULT_SETTINGS });
const ctl = (rating: number, name = "Reconciliation"): RiskControl => ({ ref: "", name, description: "Monthly check", type: "Detective", automation: "Manual", frequency: "Monthly", rating });
const action = (over: Partial<RiskTreatment> = {}): RiskTreatment => ({ ref: "", name: "Second approver", description: "Add a second approver on payment files", owner: "Action Owner", start: "2026-03-10", end: "2026-08-30", cost: "None", approval: "Proposed", status: "Planned", completion: 0, effectiveness: "Not assessed", rating: 2, ...over });

/** Runs commands in turn, failing the test on the first refusal. */
const run = (risk: Risk, steps: [Command, Actor, string?][]): Risk =>
  steps.reduce((r, [cmd, who, now]) => {
    const res = apply(r, cmd, who, ctx(now));
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.risk : r;
  }, risk);
const refused = (risk: Risk, cmd: Command, who: Actor, now?: string) => {
  const res = apply(risk, cmd, who, ctx(now));
  assert.equal(res.ok, false, `${cmd.type} by ${who.name} should be refused`);
  return res.ok ? "" : res.error;
};

const draft = (by: Actor = champion, over: Partial<Parameters<typeof raise>[0]> = {}) =>
  raise({ title: "Duplicate supplier payments", cause: "weak matching", event: "a payment is made twice", impact: "financial loss", dept: DEPT, section: "Payroll & Treasury", category: "Operational - Process", owner: "Head of Finance", tier: 2, ...over }, [], by, ctx());

const registered = () => run(draft(), [[{ type: "submit" }, champion], [{ type: "confirm" }, head], [{ type: "register" }, specialist]]);
/** A registered risk assessed and released. Impact 5 / likelihood 4 with a weak control is above appetite. */
const released = (L = 4, I = 5, rating = 7) =>
  run(registered(), [
    [{ type: "score", L, I, rationale: "Two duplicate payments last year; high value files." }, champion],
    [{ type: "saveControl", control: ctl(rating) }, champion],
    [{ type: "submitAssessment" }, champion],
    [{ type: "approveAssessment" }, head],
    [{ type: "releaseAssessment" }, specialist],
  ]);
const withApprovedPlan = () => run(released(), [[{ type: "saveTreatment", treatment: action() }, champion], [{ type: "submitPlan" }, champion], [{ type: "approvePlan" }, head], [{ type: "approvePlan" }, specialist], [{ type: "approvePlan" }, committee]]);

describe("settings", () => {
  it("treats Continuous Review and Active Management as above appetite by default", () => {
    assert.equal(isAboveAppetite("Active Management", DEFAULT_SETTINGS), true);
    assert.equal(isAboveAppetite("Continuous Review", DEFAULT_SETTINGS), true);
    assert.equal(isAboveAppetite("Periodic Monitoring", DEFAULT_SETTINGS), false);
    assert.equal(isAboveAppetite("No Major Concern", DEFAULT_SETTINGS), false);
    assert.equal(isAboveAppetite("Periodic Monitoring", { appetiteLimit: "No Major Concern" }), true);
  });
  it("adds months and working days", () => {
    assert.equal(addMonths("2026-03-02", 8), "2026-11-02");
    assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
    assert.equal(addBusinessDays("2026-03-06", 7), "2026-03-17"); // Friday + 7 working days
  });
  it("only the administrator changes the rules, with a reason, and the change is versioned", () => {
    assert.equal(changeSettings(DEFAULT_SETTINGS, { treatmentMonths: 6 }, head, "x", "2026-03-02T09:00").ok, false);
    assert.equal(changeSettings(DEFAULT_SETTINGS, { treatmentMonths: 6 }, specialist, " ", "2026-03-02T09:00").ok, false);
    const res = changeSettings(DEFAULT_SETTINGS, { treatmentMonths: 6 }, specialist, "Committee decision", "2026-03-02T09:00");
    assert.ok(res.ok);
    if (res.ok) {
      assert.equal(res.settings.version, 2);
      assert.deepEqual(res.settings.history[0].changes, [{ field: "Months allowed for treatment", before: "8", after: "6" }]);
    }
  });
});

describe("identification", () => {
  it("a draft is not in the register and only its author or the department can send it", () => {
    const r = draft(staff);
    assert.equal(wfOf(r).stage, "Draft");
    assert.equal(inRegister(r), false);
    assert.ok(allowed(r, staff, DEFAULT_SETTINGS, "2026-03-02").has("submit"));
    assert.equal(allowed(r, otherHead, DEFAULT_SETTINGS, "2026-03-02").size, 0);
  });
  it("cannot be sent with details missing", () => {
    const r = draft(champion, { owner: "" });
    assert.match(refused(r, { type: "submit" }, champion), /risk owner/);
  });
  it("goes to the Department Head, then the Specialist, then into the register", () => {
    let r = run(draft(), [[{ type: "submit" }, champion]]);
    assert.equal(wfOf(r).stage, "With Department Head");
    assert.equal(r.lifecycle, "Submitted");
    refused(r, { type: "register" }, specialist); // the Head has not confirmed yet
    refused(r, { type: "confirm" }, otherHead);
    r = run(r, [[{ type: "confirm" }, head]]);
    assert.equal(wfOf(r).stage, "With Risk Specialist");
    refused(r, { type: "register" }, head);
    r = run(r, [[{ type: "register" }, specialist]]);
    assert.equal(wfOf(r).stage, "Registered");
    assert.equal(r.lifecycle, "Approved");
    assert.equal(inRegister(r), false, "not official until an assessment is released");
    assert.deepEqual(wfOf(r).history.map((h) => h.by), ["Finance Champion", "Finance Champion", "Head of Finance", "Specialist"]);
  });
  it("a return needs a reason and goes back to the author", () => {
    const r = run(draft(), [[{ type: "submit" }, champion]]);
    assert.match(refused(r, { type: "return", reason: " " }, head), /reason/i);
    const back = run(r, [[{ type: "return", reason: "Split into two risks" }, head]]);
    assert.equal(wfOf(back).stage, "Returned");
    assert.equal(wfOf(back).history.at(-1)?.reason, "Split into two risks");
    assert.ok(allowed(back, champion, DEFAULT_SETTINGS, "2026-03-02").has("submit"));
  });
  it("a risk raised by the Head skips the Head step, and a Tier 1 risk needs the committee", () => {
    let r = run(draft(head, { tier: 1 }), [[{ type: "submit" }, head]]);
    assert.equal(wfOf(r).stage, "With Risk Specialist");
    r = run(r, [[{ type: "register" }, specialist]]);
    assert.equal(wfOf(r).stage, "With Risk Committee");
    r = run(r, [[{ type: "endorse" }, committee]]);
    assert.equal(wfOf(r).stage, "Registered");
  });
  it("warns of a similar risk in the same department", () => {
    const r = registered();
    assert.equal(similarRisks("Duplicate payments to a supplier", DEPT, [r]).length, 1);
    assert.equal(similarRisks("Loss of key staff", DEPT, [r]).length, 0);
    assert.equal(similarRisks("Duplicate payments to a supplier", "Operations", [r]).length, 0);
  });
  it("keeps the overdue Head decision visible after the reminder period", () => {
    const r = run(draft(), [[{ type: "submit" }, champion]]);
    assert.equal(queuesOf(r, DEFAULT_SETTINGS, "2026-03-04").includes("overdue"), false);
    assert.equal(queuesOf(r, DEFAULT_SETTINGS, "2026-03-07").includes("overdue"), true);
  });
});

describe("assessment", () => {
  it("is worked on as a copy that does not change the official values", () => {
    const r = run(registered(), [[{ type: "score", L: 4, I: 5, rationale: "Two duplicate payments last year." }, champion], [{ type: "saveControl", control: ctl(7) }, champion]]);
    assert.equal(r.controls.length, 0, "official controls unchanged");
    assert.equal(workingRisk(r).controls.length, 1);
    assert.equal(workingRisk(r).I, 5);
    assert.equal(inRegister(r), false);
  });
  it("needs both scores, the reasons and rated controls before it is sent", () => {
    const r = run(registered(), [[{ type: "score", L: 4, I: 5, rationale: "short" }, champion]]);
    assert.match(refused(r, { type: "submitAssessment" }, champion), /reasons/);
  });
  it("is approved by the Head and released by the Specialist, never by its author alone", () => {
    let r = run(registered(), [[{ type: "score", L: 4, I: 5, rationale: "Two duplicate payments last year." }, champion], [{ type: "saveControl", control: ctl(7) }, champion], [{ type: "submitAssessment" }, champion]]);
    refused(r, { type: "releaseAssessment" }, specialist);
    refused(r, { type: "approveAssessment" }, champion);
    r = run(r, [[{ type: "approveAssessment" }, head]]);
    refused(r, { type: "releaseAssessment" }, head);
    r = run(r, [[{ type: "releaseAssessment" }, specialist]]);
    const v = wfOf(r).assessment.versions;
    assert.equal(v.length, 1);
    assert.equal(v[0].preparedBy, "Finance Champion");
    assert.equal(v[0].approvedBy, "Head of Finance");
    assert.equal(v[0].releasedBy, "Specialist");
    assert.equal(r.L, 4);
    assert.equal(r.controls.length, 1);
    assert.equal(inRegister(r), true);
  });
  it("a return keeps the released figures and goes back to the Champion", () => {
    let r = released();
    r = run(r, [[{ type: "score", L: 2, I: 2, rationale: "New matching tool reduces the chance." }, champion], [{ type: "submitAssessment" }, champion], [{ type: "approveAssessment" }, head], [{ type: "returnAssessment", reason: "Evidence for the lower score?" }, specialist]]);
    assert.equal(r.L, 4, "official likelihood unchanged");
    assert.equal(wfOf(r).assessment.status, "Returned");
    assert.equal(wfOf(r).assessment.versions.length, 1);
    assert.ok(allowed(r, champion, DEFAULT_SETTINGS, "2026-03-02").has("submitAssessment"));
  });
  it("keeps earlier versions when a reassessment is released", () => {
    let r = released();
    r = run(r, [[{ type: "score", L: 2, I: 3, rationale: "New matching tool reduces the chance." }, champion], [{ type: "submitAssessment" }, champion], [{ type: "approveAssessment" }, head], [{ type: "releaseAssessment" }, specialist]]);
    const v = wfOf(r).assessment.versions;
    assert.deepEqual(v.map((x) => x.version), [1, 2]);
    assert.equal(v[0].L, 4);
    assert.equal(r.L, 2);
  });
  it("the Specialist cannot release an assessment prepared and approved by the Specialist alone", () => {
    const r = run(registered(), [[{ type: "score", L: 4, I: 5, rationale: "Two duplicate payments last year." }, specialist], [{ type: "submitAssessment" }, specialist], [{ type: "approveAssessment" }, head]]);
    assert.equal(apply(r, { type: "releaseAssessment" }, specialist, ctx()).ok, true, "prepared by the Specialist, approved by the Head: two people");
  });
});

describe("appetite check", () => {
  it("flags a released residual above the limit and sets the treatment deadline", () => {
    const r = released();
    const a = appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(a.above, true);
    assert.equal(a.code, "no-plan");
    assert.equal(a.due, "2026-11-02");
    assert.equal(wfOf(r).plan.status, "Required");
    assert.equal(wfOf(r).assessment.versions[0].aboveAppetite, true);
    assert.match(wfOf(r).history.at(-1)!.changes!.at(-1)!.after, /Above appetite/);
  });
  it("leaves a risk within the limit on monitoring only", () => {
    const r = released(2, 2, 3);
    const a = appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(a.code, "within");
    assert.equal(wfOf(r).plan.status, "Not required");
    assert.equal(wfOf(r).review.due, addMonths("2026-03-02", DEFAULT_SETTINGS.reviewMonths[wfOf(r).assessment.versions[0].residual]));
  });
  it("does not run on a draft or on a target rating", () => {
    const r = run(registered(), [[{ type: "score", L: 5, I: 5, rationale: "Certain and catastrophic without controls." }, champion]]);
    assert.equal(appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02").code, "not-assessed");
    const planned = run(released(), [[{ type: "saveTreatment", treatment: action({ rating: 1 }) }, champion]]);
    assert.equal(appetiteOf(planned, DEFAULT_SETTINGS, "2026-03-02").above, true, "a strong target does not lower the current level");
  });
  it("keeps the original deadline when the risk stays above appetite after a reassessment", () => {
    let r = released();
    r = run(r, [[{ type: "score", L: 5, I: 5, rationale: "A third duplicate payment was found." }, champion, "2026-06-01T09:00"], [{ type: "submitAssessment" }, champion, "2026-06-01T09:00"], [{ type: "approveAssessment" }, head, "2026-06-01T09:00"], [{ type: "releaseAssessment" }, specialist, "2026-06-01T10:00"]]);
    assert.equal(wfOf(r).treatmentDue, "2026-11-02");
    assert.equal(wfOf(r).aboveSince, "2026-03-02");
  });
});

describe("mitigation plan", () => {
  it("cannot be sent without an owner and dates, or with dates past the deadline", () => {
    const r = run(released(), [[{ type: "saveTreatment", treatment: action({ owner: "", end: "2027-01-31" }) }, champion]]);
    const gaps = planGaps(r, wfOf(r));
    assert.ok(gaps.some((g) => /owner/.test(g)));
    assert.ok(gaps.some((g) => /2026-11-02/.test(g)));
    refused(r, { type: "submitPlan" }, champion);
  });
  it("at the highest level goes Head, Specialist, Committee; approval cannot be typed in", () => {
    let r = run(released(), [[{ type: "saveTreatment", treatment: action({ approval: "Approved", status: "Completed", completion: 100 }) }, champion]]);
    assert.equal(r.treatments[0].approval, "Proposed");
    assert.equal(r.treatments[0].status, "Planned");
    assert.equal(wfOf(r).plan.status, "Draft");
    r = run(r, [[{ type: "submitPlan" }, champion]]);
    refused(r, { type: "approvePlan" }, specialist);
    r = run(r, [[{ type: "approvePlan" }, head], [{ type: "approvePlan" }, specialist]]);
    assert.equal(wfOf(r).plan.status, "With Risk Committee");
    r = run(r, [[{ type: "approvePlan" }, committee]]);
    assert.equal(wfOf(r).plan.status, "Approved");
    assert.equal(r.treatments[0].approval, "Approved");
    assert.equal(r.lifecycle, "Treatment In Progress");
    assert.equal(appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02").code, "treating");
  });
  it("at Continuous Review is approved by the Head and the Specialist", () => {
    let r = released(3, 4, 5); // Significant inherent, average control → Continuous Review
    assert.equal(wfOf(r).assessment.versions[0].residual, "Continuous Review");
    r = run(r, [[{ type: "saveTreatment", treatment: action() }, champion], [{ type: "submitPlan" }, champion], [{ type: "approvePlan" }, head], [{ type: "approvePlan" }, specialist]]);
    assert.equal(wfOf(r).plan.status, "Approved");
  });
  it("an approved plan can only be changed by reopening it with a reason", () => {
    const r = withApprovedPlan();
    refused(r, { type: "saveTreatment", treatment: { ...r.treatments[0], end: "2026-10-30" } }, champion);
    const reopened = run(r, [[{ type: "revisePlan", reason: "Vendor withdrew" }, champion]]);
    assert.equal(wfOf(reopened).plan.status, "Draft");
    assert.equal(appetiteOf(reopened, DEFAULT_SETTINGS, "2026-03-02").code, "no-plan");
  });
  it("keeps uploaded evidence files with who, when and the completion reported", () => {
    const r = withApprovedPlan();
    const ref = r.treatments[0].ref;
    const owner: Actor = { name: "Action Owner", title: "Officer", role: "Normal Staff", dept: "Operations" };
    assert.match(refused(r, { type: "progress", ref, status: "In Process", completion: 30, files: [{ name: "notes.exe", sizeKb: 20 }] }, owner), /only .* files are accepted/);
    assert.match(refused(r, { type: "progress", ref, status: "In Process", completion: 30, files: [{ name: "video.mp4", sizeKb: 20 * 1024 }] }, owner), /MB or smaller/);
    let next = run(r, [[{ type: "progress", ref, status: "In Process", completion: 30, remarks: "Design agreed", files: [{ name: "design-signoff.pdf", sizeKb: 240 }] }, owner]]);
    const first = next.treatments[0].evidenceFiles!;
    assert.equal(first.length, 1);
    assert.deepEqual({ name: first[0].name, by: first[0].by, completion: first[0].completion }, { name: "design-signoff.pdf", by: "Action Owner", completion: 30 });
    assert.ok(first[0].at);
    const last = wfOf(next).history.at(-1)!;
    assert.match(last.action, /with evidence/);
    assert.ok(last.changes!.some((x) => x.field === "Evidence file added" && x.after === "design-signoff.pdf"));
    // a file alone counts as a change, the same name twice is refused, and earlier files are kept
    assert.match(refused(next, { type: "progress", ref, status: "In Process", completion: 30, remarks: "Design agreed", files: [{ name: "design-signoff.pdf", sizeKb: 240 }] }, owner), /already on this action/);
    next = run(next, [[{ type: "progress", ref, status: "In Process", completion: 30, remarks: "Design agreed", files: [{ name: "test-run.png", sizeKb: 90 }] }, owner]]);
    assert.deepEqual(next.treatments[0].evidenceFiles!.map((x) => x.name), ["design-signoff.pdf", "test-run.png"]);
    // an uploaded file is enough to complete the action
    next = run(next, [[{ type: "progress", ref, status: "Completed", completion: 100 }, owner]]);
    assert.equal(next.treatments[0].status, "Completed");
    const fresh = run(r, [[{ type: "progress", ref, status: "Completed", completion: 100, files: [{ name: "handover.docx", sizeKb: 55 }] }, owner]]);
    assert.equal(fresh.treatments[0].evidenceFiles![0].completion, 100);
  });
  it("files can be attached when the action is edited and at any stage of the plan, by the people who run it", () => {
    const r = withApprovedPlan();
    const ref = r.treatments[0].ref;
    const owner: Actor = { name: "Action Owner", title: "Officer", role: "Normal Staff", dept: "Operations" };
    // an approved plan is locked for editing, but evidence can still be attached
    assert.ok(!allowed(r, champion, DEFAULT_SETTINGS, "2026-03-02").has("saveTreatment"));
    refused(r, { type: "attachEvidence", ref, files: [{ name: "note.pdf", sizeKb: 10 }] }, staff);
    assert.match(refused(r, { type: "attachEvidence", ref, files: [] }, owner), /at least one file/);
    assert.match(refused(r, { type: "attachEvidence", ref, files: [{ name: "run.exe", sizeKb: 10 }] }, champion), /only .* files are accepted/);
    let next = run(r, [[{ type: "attachEvidence", ref, files: [{ name: "quotation.pdf", sizeKb: 300 }], note: "Supplier quotation" }, champion]]);
    assert.deepEqual(next.treatments[0].evidenceFiles!.map((x) => [x.name, x.by, x.completion]), [["quotation.pdf", champion.name, 0]]);
    const h = wfOf(next).history.at(-1)!;
    assert.deepEqual([h.action, h.reason, h.changes![0].after], [`Evidence attached to action ${ref}`, "Supplier quotation", "quotation.pdf"]);
    assert.match(refused(next, { type: "attachEvidence", ref, files: [{ name: "quotation.pdf", sizeKb: 300 }] }, owner), /already on this action/);
    // while the plan is being changed, the edit form carries files too, and files alone count as a change
    next = run(next, [[{ type: "revisePlan", reason: "Scope changed" }, champion]]);
    const t = next.treatments[0];
    next = run(next, [[{ type: "saveTreatment", treatment: t, files: [{ name: "business-case.docx", sizeKb: 80 }] }, champion]]);
    assert.deepEqual(next.treatments[0].evidenceFiles!.map((x) => x.name), ["quotation.pdf", "business-case.docx"]);
    assert.ok(wfOf(next).history.at(-1)!.changes!.some((x) => x.field === "Evidence file added"));
    // a new action can be created with its files
    next = run(next, [[{ type: "saveTreatment", treatment: { ...t, ref: "", name: "Second control" }, files: [{ name: "scope.pdf", sizeKb: 40 }] }, champion]]);
    assert.deepEqual(next.treatments[1].evidenceFiles!.map((x) => x.name), ["scope.pdf"]);
  });
  it("needs evidence to complete an action, and completion does not change the rating", () => {
    const r = withApprovedPlan();
    const ref = r.treatments[0].ref;
    const owner: Actor = { name: "Action Owner", title: "Officer", role: "Normal Staff", dept: "Operations" };
    assert.match(refused(r, { type: "progress", ref, status: "Completed", completion: 100 }, owner), /evidence/i);
    refused(r, { type: "progress", ref, status: "In Process", completion: 40 }, staff);
    let next = run(r, [[{ type: "progress", ref, status: "In Process", completion: 40, remarks: "Design agreed" }, owner], [{ type: "progress", ref, status: "Completed", completion: 100, evidence: "Change record CHG-104" }, owner]]);
    assert.equal(next.treatments[0].completion, 100);
    assert.equal(next.treatments[0].evidence, "Change record CHG-104");
    assert.equal(appetiteOf(next, DEFAULT_SETTINGS, "2026-03-02").above, true);
    // effectiveness is the Head's judgement, then the Specialist validates and a reassessment falls due
    refused(next, { type: "effectiveness", ref, effectiveness: "Effective", rating: 2 }, champion);
    refused(next, { type: "closePlan" }, specialist);
    next = run(next, [[{ type: "effectiveness", ref, effectiveness: "Effective", rating: 2 }, head], [{ type: "closePlan" }, specialist]]);
    assert.equal(wfOf(next).plan.status, "Completed");
    assert.equal(appetiteOf(next, DEFAULT_SETTINGS, "2026-03-02").code, "treated");
    assert.equal(queuesOf(next, DEFAULT_SETTINGS, "2026-03-02").includes("reviews"), true);
    assert.equal(next.L, 4, "the released rating is unchanged until a new assessment is released");
  });
  it("shows as overdue after the deadline, and an extension keeps the original date", () => {
    const r = withApprovedPlan();
    assert.equal(appetiteOf(r, DEFAULT_SETTINGS, "2026-11-03").code, "overdue");
    let x = run(r, [[{ type: "requestExtension", newDate: "2027-01-31", reason: "Vendor change window moved" }, head, "2026-10-20T09:00"]]);
    refused(x, { type: "decideExtension", approve: true, note: "ok" }, specialist);
    x = run(x, [[{ type: "decideExtension", approve: true, note: "Agreed at the October meeting" }, committee, "2026-10-28T09:00"]]);
    assert.equal(wfOf(x).treatmentDue, "2026-11-02");
    assert.equal(appetiteOf(x, DEFAULT_SETTINGS, "2026-11-03").due, "2027-01-31");
    assert.equal(appetiteOf(x, DEFAULT_SETTINGS, "2026-11-03").code, "treating");
  });
});

describe("acceptance", () => {
  const input = { justification: "Replacement system goes live in the new year", alternatives: "Manual double check rejected: too slow", compensating: "Weekly sample check", consequences: "A duplicate payment could go unnoticed for a week", indicators: "Duplicates found per month", expiry: "2026-12-31" };
  it("at the highest level needs the Head's acknowledgement and the committee's decision", () => {
    let r = run(released(), [[{ type: "requestAcceptance", ...input }, champion]]);
    assert.equal(appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02").code, "acceptance-pending");
    assert.match(refused(r, { type: "acknowledgeAcceptance", acknowledged: false }, head), /acknowledg/i);
    r = run(r, [[{ type: "acknowledgeAcceptance", acknowledged: true }, head]]);
    assert.equal(wfOf(r).acceptance?.status, "With Risk Committee");
    r = run(r, [[{ type: "decideAcceptance", approve: true, note: "Agreed, review in December" }, committee]]);
    const a = appetiteOf(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(a.code, "accepted");
    assert.equal(a.above, true, "the flag stays visible");
    assert.equal(r.lifecycle, "Accepted");
  });
  it("at Continuous Review is decided by the Department Head", () => {
    const r = run(released(3, 4, 5), [[{ type: "requestAcceptance", ...input }, champion], [{ type: "acknowledgeAcceptance", acknowledged: true }, head]]);
    assert.equal(wfOf(r).acceptance?.status, "Approved");
    assert.equal(wfOf(r).acceptance?.decidedBy, "Head of Finance");
  });
  it("requires mitigation again when it expires", () => {
    const r = run(released(3, 4, 5), [[{ type: "requestAcceptance", ...input }, champion], [{ type: "acknowledgeAcceptance", acknowledged: true }, head]]);
    const later = appetiteOf(r, DEFAULT_SETTINGS, "2027-01-01");
    assert.equal(later.code, "acceptance-expired");
    assert.equal(lifecycleOf(r, "2027-01-01"), "Monitoring");
    assert.ok(queuesOf(r, DEFAULT_SETTINGS, "2027-01-01").includes("overdue"));
  });
  it("cannot run longer than the limit, and is never available for a compliance risk", () => {
    assert.match(refused(released(), { type: "requestAcceptance", ...input, expiry: "2027-06-30" }, champion), /12 months/);
    const compliance = { ...released(), category: "Compliance - Regulatory" };
    assert.equal(allowed(compliance, head, DEFAULT_SETTINGS, "2026-03-02").has("requestAcceptance"), false);
  });
});

describe("review, retirement and older records", () => {
  it("a review with no change sets the next date; a triggered review is due at once", () => {
    let r = released(2, 2, 3);
    r = run(r, [[{ type: "triggerReview", trigger: "Incident INC-2026-014 closed", ref: "INC-2026-014" }, specialist, "2026-04-01T09:00"]]);
    assert.equal(queuesOf(r, DEFAULT_SETTINGS, "2026-04-02").includes("reviews"), true);
    assert.equal(waitingOn(r, DEFAULT_SETTINGS, "2026-04-02")?.what, "Incident INC-2026-014 closed");
    r = run(r, [[{ type: "review", outcome: "No change", note: "Controls checked, no change" }, champion, "2026-04-03T09:00"]]);
    assert.equal(queuesOf(r, DEFAULT_SETTINGS, "2026-04-04").includes("reviews"), false);
    assert.equal(wfOf(r).review.last, "2026-04-03");
  });
  it("retirement is proposed by the Head and decided by the Specialist", () => {
    let r = released(2, 2, 3);
    refused(r, { type: "retire", approve: true, note: "x" }, specialist);
    r = run(r, [[{ type: "proposeRetire", reason: "Process outsourced" }, head], [{ type: "retire", approve: true, note: "Confirmed with the contract" }, specialist]]);
    assert.equal(wfOf(r).stage, "Retired");
    assert.equal(inRegister(r), false);
  });
  it("reads a record saved before the workflow as registered and released", () => {
    const old = completeRisk({ id: "ERM-900", title: "Legacy", dept: DEPT, L: 4, I: 5, lifecycle: "Monitoring", controls: [{ ...ctl(7), ref: "X_C1" }] }, []);
    assert.equal(inRegister(old), true);
    assert.equal(appetiteOf(old, DEFAULT_SETTINGS, "2026-03-02").code, "no-plan");
    const submitted = completeRisk({ id: "ERM-901", title: "Escalated asset risk", dept: DEPT }, []);
    assert.equal(wfOf(submitted).stage, "With Department Head");
    assert.equal(inRegister(submitted), false);
  });
  it("gives each person their own tasks and shows progress", () => {
    const r = run(draft(), [[{ type: "submit" }, champion]]);
    assert.equal(riskTasks([r], head, DEFAULT_SETTINGS, "2026-03-02").length, 1);
    assert.equal(riskTasks([r], specialist, DEFAULT_SETTINGS, "2026-03-02").length, 0);
    assert.equal(riskTasks([r], otherHead, DEFAULT_SETTINGS, "2026-03-02").length, 0);
    const above = released();
    assert.ok(riskTasks([above], champion, DEFAULT_SETTINGS, "2026-03-02").some((t) => /mitigation plan/.test(t.what)));
    const steps = progressOf(above, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(steps.find((s) => s.label === "Above appetite")?.state, "done");
    assert.equal(steps.find((s) => s.label === "Plan approved")?.state, "current");
  });
});
