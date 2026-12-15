import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actionsCsv, activityCsv, addCycle, addDecision, amendReview, approvalRules, assessClause, calendarSummary, complianceCsv, correctHeld, cycleFor, decisionOverdue, eventStatus,
  eventStatusLabel, isAssessed, nextRef, raiseDecisionAction, raiseGapAction, recordHeld, recordReview, rescheduleEvent, scheduleEvent, toCsv, updateDecision,
  type Actor, type AssessInput,
} from "./assurance";
import { clauseKey, standardCompliance } from "./compliance";
import { DEFAULT_SETTINGS } from "./settings";
import type { ClauseAssessment, GovDecision, GovEvent, ManagementReview, StandardClause } from "../types/domain";

const specialist: Actor = { name: "Amira Hassan", title: "Risk Specialist", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Committee", role: "Risk Committee", dept: "GRC" };
const head: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const champion: Actor = { name: "Finance Champion", title: "Champion", role: "Risk / BCM Champion", dept: "Finance" };

const NOW = "2026-12-15T10:00";
const STD = { id: "s1", name: "Standard One" };
const clause = (status = "Gap"): StandardClause => ({ ref: "8.5", req: "Exercise programme", linked: "", role: "", status, evidence: "Missing", next: "2026-06-20" });
const input = (over: Partial<AssessInput> = {}): AssessInput => ({ status: "Met", evidenceRef: "Exercise report 2026, shared drive", note: "Programme run and reported.", nextReview: "2027-06-01", ...over });

const assessed = (c = clause(), over: Partial<AssessInput> = {}): ClauseAssessment => {
  const res = assessClause(STD.id, c, undefined, input(over), specialist, NOW);
  assert.ok(res.ok, res.ok ? "" : res.error);
  return res.ok ? res.assessment : (undefined as never);
};
const errorOf = (res: { ok: boolean; error?: string }): string => {
  assert.equal(res.ok, false, "should be refused");
  return res.error ?? "";
};

describe("assessing a requirement", () => {
  it("only the Risk Specialist can assess", () => {
    for (const who of [committee, head, champion]) assert.match(errorOf(assessClause(STD.id, clause(), undefined, input(), who, NOW)), /Only the Risk Specialist/);
  });

  it("records status, evidence, note, assessor, date and next review, with a history line", () => {
    const a = assessed();
    assert.equal(a.status, "Met");
    assert.equal(a.evidenceRef, "Exercise report 2026, shared drive");
    assert.equal(a.assessedBy, "Amira Hassan");
    assert.equal(a.assessedAt, NOW);
    assert.equal(a.nextReview, "2027-06-01");
    assert.ok(isAssessed(a));
    assert.equal(a.history.length, 1);
    assert.deepEqual([a.history[0].from, a.history[0].to, a.history[0].reason], ["Not met", "Met", "Programme run and reported."]);
    assert.deepEqual(a.history[0].changes?.find((c) => c.field === "Next review"), { field: "Next review", before: "2026-06-20", after: "2027-06-01" });
  });

  it("needs an evidence reference for met and partly met, but not for not met", () => {
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ evidenceRef: " " }), specialist, NOW)), /evidence reference/);
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ status: "Partly met", evidenceRef: "" }), specialist, NOW)), /evidence reference/);
    assert.ok(assessClause(STD.id, clause("Compliant"), undefined, input({ status: "Not met", evidenceRef: "" }), specialist, NOW).ok);
  });

  it("needs a note whenever the status changes", () => {
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ note: "" }), specialist, NOW)), /why the status changes from Not met to Met/);
    const a = assessed();
    assert.match(errorOf(assessClause(STD.id, clause(), a, input({ status: "Partly met", note: " " }), specialist, NOW)), /from Met to Partly met/);
    // Confirming the opening status needs no note.
    assert.ok(assessClause(STD.id, clause("Compliant"), undefined, input({ note: "" }), specialist, NOW).ok);
  });

  it("needs a next review date that is not in the past, except when the requirement does not apply", () => {
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ nextReview: "" }), specialist, NOW)), /next review/);
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ nextReview: "2026-12-14" }), specialist, NOW)), /in the past/);
    assert.ok(assessClause(STD.id, clause(), undefined, input({ nextReview: "2026-12-15" }), specialist, NOW).ok);
    assert.match(errorOf(assessClause(STD.id, clause(), undefined, input({ status: "Not applicable", note: "", nextReview: "" }), specialist, NOW)), /does not apply|why the status/);
    const na = assessClause(STD.id, clause(), undefined, input({ status: "Not applicable", evidenceRef: "", nextReview: "", note: "No exercises are in scope." }), specialist, NOW);
    assert.ok(na.ok);
  });

  it("refuses a save that changes nothing, and adds a line for each real change", () => {
    const a = assessed();
    assert.match(errorOf(assessClause(STD.id, clause(), a, input(), specialist, NOW)), /Nothing was changed/);
    const res = assessClause(STD.id, clause(), a, input({ evidenceRef: "Exercise report 2026, version 2" }), specialist, "2026-12-16T09:00");
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.assessment.history.length, 2);
    assert.equal(res.assessment.history[1].action, "Assessment updated");
    assert.equal(res.assessment.history[1].from, undefined);
  });

  it("feeds the standard's score", () => {
    const s = { id: STD.id, clauses: [clause(), { ...clause("Compliant"), ref: "8.4" }] };
    assert.equal(standardCompliance(s).pct, 50);
    assert.equal(standardCompliance(s, { [clauseKey(STD.id, "8.5")]: assessed() }).pct, 100);
  });
});

describe("corrective action for a gap", () => {
  const act = { desc: "Schedule the exercise programme", owner: "Lena Kovac", target: "2027-02-01", priority: "High" as const };

  it("is raised on a gap in the shape the action register expects, and remembered on the requirement", () => {
    const res = raiseGapAction(STD, clause(), undefined, undefined, act, "CA-032", specialist, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.deepEqual(res.action, { id: "CA-032", source: "Compliance gap", desc: "Schedule the exercise programme", risk: null, owner: "Lena Kovac", target: "2027-02-01", priority: "High", status: "Open", clause: "Standard One · 8.5", dept: "GRC" });
    assert.equal(res.assessment.actionId, "CA-032");
    assert.equal(res.assessment.status, "Not met");
    assert.equal(isAssessed(res.assessment), false); // raising the action is not an assessment
    assert.match(res.assessment.history[0].action, /CA-032 raised/);
  });

  it("cannot be raised twice while the first is open, but can once it is closed", () => {
    const first = raiseGapAction(STD, clause(), undefined, undefined, act, "CA-032", specialist, NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    assert.match(errorOf(raiseGapAction(STD, clause(), first.assessment, "Open", act, "CA-033", specialist, NOW)), /CA-032 is already open/);
    assert.match(errorOf(raiseGapAction(STD, clause(), first.assessment, "Awaiting verification", act, "CA-033", specialist, NOW)), /already open/);
    assert.ok(raiseGapAction(STD, clause(), first.assessment, "Cancelled", act, "CA-033", specialist, NOW).ok);
    const again = raiseGapAction(STD, clause(), first.assessment, "Closed", act, "CA-033", specialist, NOW);
    assert.ok(again.ok);
    if (again.ok) assert.equal(again.assessment.actionId, "CA-033");
  });

  it("is refused for a requirement that is met, for other roles and for an incomplete action", () => {
    assert.match(errorOf(raiseGapAction(STD, clause("Compliant"), undefined, undefined, act, "CA-032", specialist, NOW)), /partly met or not met/);
    assert.match(errorOf(raiseGapAction(STD, clause(), assessed(), undefined, act, "CA-032", specialist, NOW)), /partly met or not met/);
    assert.match(errorOf(raiseGapAction(STD, clause(), undefined, undefined, act, "CA-032", committee, NOW)), /Only the Risk Specialist/);
    assert.match(errorOf(raiseGapAction(STD, clause(), undefined, undefined, { ...act, owner: "" }, "CA-032", specialist, NOW)), /owns the action/);
    assert.match(errorOf(raiseGapAction(STD, clause(), undefined, undefined, { ...act, target: "2026-12-01" }, "CA-032", specialist, NOW)), /in the past/);
    assert.match(errorOf(raiseGapAction(STD, clause(), undefined, undefined, { ...act, desc: " " }, "CA-032", specialist, NOW)), /what has to be done/);
  });
});

describe("governance calendar", () => {
  const meeting = (over: Partial<GovEvent> = {}): GovEvent => ({ id: "GC-001", kind: "Risk Committee meeting", title: "Risk Committee meeting, second half", due: "2026-12-10", history: [], ...over });
  const report = (over: Partial<GovEvent> = {}): GovEvent => ({ id: "GC-002", kind: "Programme indicators", title: "Programme indicators, fourth quarter", due: "2026-12-31", history: [], ...over });
  const held = { date: "2026-12-12", attendees: "Chair, members, Risk Specialist", decisions: "Appetite limit kept." };

  it("the framework cycle has two committee meetings, two champion meetings, two champion reports, one consolidated report and four quarterly indicator reports", () => {
    const count = (k: string) => cycleFor(2027).filter((c) => c.kind === k).length;
    assert.deepEqual(["Risk Committee meeting", "Champions meeting", "Champion reports", "Consolidated report", "Programme indicators"].map(count), [2, 2, 2, 1, 4]);
    assert.ok(cycleFor(2027).every((c) => c.due.startsWith("2027-")));
  });

  it("status is worked out from the date: planned, overdue once the date has passed, held once recorded", () => {
    assert.equal(eventStatus(meeting(), "2026-12-10"), "Planned");
    assert.equal(eventStatus(meeting(), "2026-12-11"), "Overdue");
    const res = recordHeld(meeting(), held, committee, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(eventStatus(res.event, "2027-01-01"), "Held");
    assert.deepEqual([res.event.history[0].from, res.event.history[0].to], ["Overdue", "Held"]);
    assert.equal(res.event.held?.recordedBy, "Risk Committee Chair");
    assert.equal(eventStatusLabel(res.event, "2027-01-01"), "Held");
    assert.deepEqual(calendarSummary([meeting(), report(), res.event], "2026-12-15"), { Planned: 1, Held: 1, Overdue: 1 });
  });

  it("a meeting needs its date, attendees and decisions; a report needs only its date", () => {
    assert.match(errorOf(recordHeld(meeting(), { ...held, attendees: "" }, specialist, NOW)), /who attended/);
    assert.match(errorOf(recordHeld(meeting(), { ...held, decisions: "" }, specialist, NOW)), /decisions/);
    assert.match(errorOf(recordHeld(meeting(), { ...held, date: "2026-12-16" }, specialist, NOW)), /future/);
    const r = recordHeld(report({ due: "2026-09-30" }), { date: "2026-10-02", attendees: "", decisions: "" }, specialist, NOW);
    assert.ok(r.ok);
    if (r.ok) assert.equal(eventStatusLabel(r.event, "2026-12-15"), "Delivered");
    assert.match(errorOf(recordHeld(meeting({ held: { ...held, recordedBy: "x", recordedAt: NOW } }), held, specialist, NOW)), /already recorded/);
  });

  it("only the Risk Specialist and the Risk Committee can record", () => {
    for (const who of [head, champion]) {
      assert.match(errorOf(recordHeld(meeting(), held, who, NOW)), /Only the Risk Specialist and the Risk Committee/);
      assert.match(errorOf(scheduleEvent({ kind: "Champions meeting", title: "Extra meeting", due: "2027-01-10" }, "GC-009", who, NOW)), /Only the Risk Specialist and the Risk Committee/);
      assert.match(errorOf(rescheduleEvent(meeting(), "2026-12-20", "Chair unavailable", who, NOW)), /Only/);
      assert.match(errorOf(addCycle(2027, [], who, NOW)), /Only/);
    }
    assert.ok(scheduleEvent({ kind: "Champions meeting", title: "Extra meeting", due: "2027-01-10" }, "GC-009", specialist, NOW).ok);
  });

  it("moving a due date needs a reason and keeps the old date in the history", () => {
    assert.match(errorOf(rescheduleEvent(meeting(), "2026-12-20", " ", specialist, NOW)), /reason/);
    assert.match(errorOf(rescheduleEvent(meeting(), "2026-12-10", "Same", specialist, NOW)), /already has/);
    const res = rescheduleEvent(meeting(), "2026-12-20", "Chair unavailable", specialist, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.event.due, "2026-12-20");
    assert.deepEqual(res.event.history[0].changes, [{ field: "Due date", before: "2026-12-10", after: "2026-12-20" }]);
    assert.equal(eventStatus(res.event, "2026-12-15"), "Planned");
  });

  it("a held record is corrected with a reason, never silently", () => {
    const done = recordHeld(meeting(), held, specialist, NOW);
    assert.ok(done.ok);
    if (!done.ok) return;
    assert.match(errorOf(correctHeld(done.event, held, "Typo", specialist, NOW)), /Nothing was changed/);
    assert.match(errorOf(correctHeld(done.event, { ...held, attendees: "Chair and members" }, "", specialist, NOW)), /reason/);
    assert.match(errorOf(rescheduleEvent(done.event, "2026-12-20", "Late", specialist, NOW)), /already recorded as done/);
    const fixed = correctHeld(done.event, { ...held, attendees: "Chair and members" }, "One attendee was missing", specialist, NOW);
    assert.ok(fixed.ok);
    if (fixed.ok) assert.deepEqual(fixed.event.history[1].changes, [{ field: "Attendees", before: "Chair, members, Risk Specialist", after: "Chair and members" }]);
  });

  it("adding a year's cycle adds only what is missing, with fresh references", () => {
    const first = addCycle(2027, [meeting()], specialist, NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    assert.equal(first.events.length, 11);
    assert.equal(first.events[0].id, "GC-002");
    assert.equal(new Set(first.events.map((e) => e.id)).size, 11);
    assert.match(errorOf(addCycle(2027, first.events, specialist, NOW)), /already on the calendar/);
    const partial = addCycle(2027, first.events.slice(0, 9), specialist, NOW);
    assert.ok(partial.ok);
    if (partial.ok) assert.equal(partial.events.length, 2);
  });

  it("references count up from the highest in use", () => {
    assert.equal(nextRef("GC", []), "GC-001");
    assert.equal(nextRef("DEC", ["DEC-001", "DEC-007", "GC-020"]), "DEC-008");
  });
});

describe("decisions log", () => {
  const draft = { date: "2026-12-10", decision: "Report the appetite position at every meeting.", owner: "Amira Hassan", due: "2027-03-31", linked: "Risk Committee meeting" };
  const made = (): GovDecision => {
    const res = addDecision(draft, "DEC-001", committee, NOW);
    assert.ok(res.ok, res.ok ? "" : res.error);
    return res.ok ? res.decision : (undefined as never);
  };
  const act = { desc: "Add the appetite position to the committee report", owner: "Amira Hassan", target: "2027-01-31", priority: "Medium" as const };

  it("a decision needs its date, wording, owner and due date, and starts open", () => {
    const d = made();
    assert.equal(d.status, "Open");
    assert.equal(d.history[0].by, "Risk Committee Chair");
    assert.match(errorOf(addDecision({ ...draft, decision: " " }, "DEC-002", specialist, NOW)), /Write the decision/);
    assert.match(errorOf(addDecision({ ...draft, owner: "" }, "DEC-002", specialist, NOW)), /owns the decision/);
    assert.match(errorOf(addDecision({ ...draft, due: "2026-12-01" }, "DEC-002", specialist, NOW)), /before the decision date/);
    assert.match(errorOf(addDecision({ ...draft, date: "2026-12-20" }, "DEC-002", specialist, NOW)), /future/);
    assert.match(errorOf(addDecision(draft, "DEC-002", head, NOW)), /Only the Risk Specialist and the Risk Committee/);
  });

  it("is overdue when still open after its due date", () => {
    assert.equal(decisionOverdue(made(), "2027-03-31"), false);
    assert.equal(decisionOverdue(made(), "2027-04-01"), true);
    assert.equal(decisionOverdue({ ...made(), status: "Completed" }, "2027-04-01"), false);
  });

  it("status changes are recorded; withdrawing, reopening and a later due date need a reason", () => {
    const d = made();
    const started = updateDecision(d, { status: "In progress" }, "", specialist, NOW);
    assert.ok(started.ok);
    if (!started.ok) return;
    assert.deepEqual([started.decision.history[1].from, started.decision.history[1].to], ["Open", "In progress"]);
    assert.match(errorOf(updateDecision(d, { status: "Withdrawn" }, "", specialist, NOW)), /reason for withdrawing/);
    assert.match(errorOf(updateDecision(d, { due: "2027-06-30" }, " ", specialist, NOW)), /moving the due date later/);
    assert.ok(updateDecision(d, { due: "2027-02-28" }, "", specialist, NOW).ok);
    const done = updateDecision(d, { status: "Completed" }, "", specialist, NOW);
    assert.ok(done.ok);
    if (!done.ok) return;
    assert.match(errorOf(updateDecision(done.decision, { status: "Open" }, "", specialist, NOW)), /reopening/);
    assert.ok(updateDecision(done.decision, { status: "Open" }, "Not finished after all", specialist, NOW).ok);
    assert.match(errorOf(updateDecision(d, {}, "", specialist, NOW)), /Nothing was changed/);
    assert.match(errorOf(updateDecision(d, { status: "Completed" }, "", champion, NOW)), /Only/);
  });

  it("can be raised as a corrective action once, with the management review source", () => {
    const d = made();
    const res = raiseDecisionAction(d, undefined, act, "CA-040", specialist, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.deepEqual(res.action, { id: "CA-040", source: "Management review", desc: act.desc, risk: null, owner: "Amira Hassan", target: "2027-01-31", priority: "Medium", status: "Open", clause: "Decision DEC-001", dept: "GRC" });
    assert.equal(res.decision.actionId, "CA-040");
    assert.match(errorOf(raiseDecisionAction(res.decision, "In progress", act, "CA-041", specialist, NOW)), /CA-040 is already open/);
    assert.match(errorOf(raiseDecisionAction({ ...d, status: "Completed" }, undefined, act, "CA-041", specialist, NOW)), /completed/);
    assert.match(errorOf(raiseDecisionAction(d, undefined, act, "CA-041", head, NOW)), /Only/);
  });
});

describe("management reviews", () => {
  const draft = { date: "2026-12-10", period: "July to December 2026", inputs: "Risk profile; incidents; compliance results.", outputs: "Appetite limit kept; two actions agreed." };
  const made = (): ManagementReview => {
    const res = recordReview(draft, "MR-001", [], specialist, NOW);
    assert.ok(res.ok, res.ok ? "" : res.error);
    return res.ok ? res.review : (undefined as never);
  };

  it("records inputs and outputs, one record per review", () => {
    const r = made();
    assert.equal(r.recordedBy, "Amira Hassan");
    assert.equal(r.history.length, 1);
    assert.match(errorOf(recordReview(draft, "MR-002", [r], committee, NOW)), /already recorded for 2026-12-10 \(MR-001\)/);
    assert.ok(recordReview({ ...draft, date: "2026-12-11" }, "MR-002", [r], committee, NOW).ok);
    assert.match(errorOf(recordReview({ ...draft, inputs: "" }, "MR-002", [], specialist, NOW)), /inputs/);
    assert.match(errorOf(recordReview({ ...draft, outputs: " " }, "MR-002", [], specialist, NOW)), /outputs/);
    assert.match(errorOf(recordReview({ ...draft, date: "2027-01-01" }, "MR-002", [], specialist, NOW)), /future/);
    assert.match(errorOf(recordReview(draft, "MR-002", [], head, NOW)), /Only the Risk Specialist and the Risk Committee/);
  });

  it("is amended only with a reason, and the earlier wording stays in the history", () => {
    const r = made();
    const next = { ...draft, outputs: "Appetite limit kept; three actions agreed." };
    assert.match(errorOf(amendReview(r, next, "", [r], specialist, NOW)), /reason/);
    assert.match(errorOf(amendReview(r, draft, "No change", [r], specialist, NOW)), /Nothing was changed/);
    const res = amendReview(r, next, "One action was left out", [r], specialist, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.review.outputs, next.outputs);
    assert.deepEqual(res.review.history[1].changes, [{ field: "Outputs and decisions", before: draft.outputs, after: next.outputs }]);
    assert.equal(res.review.history[1].reason, "One action was left out");
  });
});

describe("who approves what", () => {
  const find = (item: string, when?: RegExp) => approvalRules(DEFAULT_SETTINGS).filter((r) => r.item === item && (!when || when.test(r.when ?? "")));

  it("is read from the workflow rules: the top level goes to the Risk Committee", () => {
    const top = find("Mitigation plan", /Active Management/)[0];
    assert.deepEqual(top.steps.map((s) => s.who), ["Department Head", "Risk Specialist", "Risk Committee"]);
    const next = find("Mitigation plan", /Continuous Review/)[0];
    assert.deepEqual(next.steps.map((s) => s.who), ["Department Head", "Risk Specialist"]);
    assert.deepEqual(find("Risk acceptance", /Active Management/)[0].steps.map((s) => s.who), ["Department Head", "Risk Committee"]);
    assert.deepEqual(find("Risk acceptance", /Continuous Review/)[0].steps.map((s) => s.who), ["Department Head"]);
    assert.deepEqual(find("Extension beyond the time limit")[0].steps.map((s) => s.who), ["Risk Committee"]);
    assert.deepEqual(find("New risk")[0].steps.map((s) => s.who), ["Department Head", "Risk Specialist", "Risk Committee"]);
    assert.deepEqual(find("Risk assessment")[0].steps.map((s) => `${s.who} ${s.does}`), ["Department Head approves", "Risk Specialist releases"]);
    assert.deepEqual(find("Corrective action closure")[0].steps.map((s) => s.who), ["Risk Specialist"]);
    assert.deepEqual(find("Policy or procedure").map((r) => r.steps.map((s) => s.who)), [["Department Head", "Risk Specialist"], ["Risk Specialist", "Risk Committee"]]);
  });

  it("follows the rules an administrator has changed", () => {
    const rules = approvalRules({ ...DEFAULT_SETTINGS, treatmentMonths: 6, acceptanceMaxMonths: 9, noAcceptanceGroups: ["Compliance", "Financial"], appetiteLimit: "Continuous Review" });
    const plans = rules.filter((r) => r.item === "Mitigation plan");
    assert.equal(plans.length, 1); // only Active Management is above appetite now
    assert.match(plans[0].when ?? "", /^Residual level Active Management$/);
    assert.match(plans[0].note ?? "", /within 6 months/);
    assert.match(rules.find((r) => r.item === "Risk acceptance")?.note ?? "", /9 months at most\. Never possible for Compliance, Financial risks/);
  });
});

describe("exports", () => {
  it("quotes commas, quotes and line breaks, and stops a cell being run as a formula", () => {
    assert.equal(toCsv(["A", "B"], [["x, y", 'say "hi"'], ["=SUM(A1)", "line\nbreak"], [null, 3]]), 'A,B\r\n"x, y","say ""hi"""\r\n\'=SUM(A1),"line\nbreak"\r\n,3');
  });

  it("the activity export has one line per entry", () => {
    const out = activityCsv([{ ts: "2026-12-15T10:00", actor: "Amira Hassan", role: "GRC Director", dept: "GRC", action: "changed the rules", object: "Rules version 2", module: "Administration", category: "Configuration", detail: "Months allowed for treatment: 8 → 6" }]);
    const lines = out.split("\r\n");
    assert.equal(lines.length, 2);
    assert.equal(lines[1], "2026-12-15 10:00,Amira Hassan,GRC Director,GRC,Administration,Configuration,changed the rules,Rules version 2,Months allowed for treatment: 8 → 6");
  });

  it("the corrective action export carries the date in force and the overdue flag it is given", () => {
    const action = { id: "CA-040", source: "Compliance gap", desc: "Schedule the programme", risk: null, owner: "Lena Kovac", target: "2026-10-31", priority: "High", status: "In progress", clause: "Standard One · 8.5", dept: "GRC" };
    const lines = actionsCsv([action], () => ({ status: "In progress", due: "2027-01-15", overdue: false })).split("\r\n");
    assert.equal(lines.length, 2);
    assert.match(lines[1], /^CA-040,Compliance gap,Schedule the programme,,Lena Kovac,GRC,High,In progress,2026-10-31,2027-01-15,No,Standard One · 8\.5,/);
    assert.match(actionsCsv([action]).split("\r\n")[1], /,In progress,2026-10-31,2026-10-31,,Standard One/);
  });

  it("the compliance export says whether a status was assessed or is the opening status", () => {
    const std = { id: STD.id, name: STD.name, scope: "", clauses: [clause(), { ...clause("Compliant"), ref: "8.4" }] };
    const lines = complianceCsv([std], { [clauseKey(STD.id, "8.5")]: assessed() }).split("\r\n");
    assert.match(lines[1], /^Standard One,8\.5,Exercise programme,Met,Assessed,"Exercise report 2026, shared drive"/);
    assert.match(lines[2], /^Standard One,8\.4,Exercise programme,Met,Opening status \(sample\)/);
  });
});
