import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ACTIONS } from "../data/actions";
import { INCIDENT_EVENTS } from "../data/incidents";
import { seedRisks } from "../data/risks";
import {
  actionTasks, adopt, allowed, apply, canRaise, canRetest, dueDate, inScope, isExtended, isOpen, isOverdue, linkedRiskAppetite, needsRootCause, nextActionId, progressOf, raise,
  statusOf, trackerRows, trackerSummary, verifyBlock, waitingOn, withDept, type Actor, type Command, type RaiseInput,
} from "./actions";
import { blankIncident } from "./incidents";
import { appetiteOf } from "./riskWorkflow";
import { DEFAULT_SETTINGS } from "./settings";
import type { CorrectiveAction } from "../types/domain";
import type { IncidentAction, IncidentEvent } from "../types/incident";

const DEPT = "Finance";
const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Management Committee", role: "Risk Committee", dept: "GRC" };
const head: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: DEPT };
const champion: Actor = { name: "Finance Champion", title: "Risk / BCM Champion · Finance", role: "Risk / BCM Champion", dept: DEPT };
const otherHead: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const owner: Actor = { name: "Sara Lin", title: "Officer · Finance", role: "Normal Staff", dept: DEPT };
const staff: Actor = { name: "Alex Morgan", title: "Officer · Finance", role: "Normal Staff", dept: DEPT };

const TODAY = "2026-12-15";
const ctx = (now = `${TODAY}T09:00`) => ({ now });

const input = (over: Partial<RaiseInput> = {}): RaiseInput => ({ desc: "Add a second approver to payment files", source: "Audit finding", dept: DEPT, owner: owner.name, target: "2027-01-31", priority: "High", ...over });
const raised = (over: Partial<RaiseInput> = {}, by: Actor = specialist, existing: CorrectiveAction[] = []): CorrectiveAction => {
  const res = raise(input(over), existing, by, ctx());
  assert.ok(res.ok, res.ok ? "" : res.error);
  return res.ok ? res.action : (undefined as never);
};
/** Runs commands in turn, failing the test on the first refusal. */
const run = (x: CorrectiveAction, steps: [Command, Actor, string?][]): CorrectiveAction =>
  steps.reduce((acc, [cmd, who, now]) => {
    const res = apply(acc, cmd, who, ctx(now));
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.action : acc;
  }, x);
const refused = (x: CorrectiveAction, cmd: Command, who: Actor, now?: string): string => {
  const res = apply(x, cmd, who, ctx(now));
  assert.equal(res.ok, false, `${cmd.type} by ${who.name} should be refused`);
  return res.ok ? "" : res.error;
};
const last = (x: CorrectiveAction) => x.history![x.history!.length - 1];

const EVIDENCE: Command = { type: "submitEvidence", evidence: "Procedure FIN-PR-07 v3", rootCause: "No second check on payment files." };
const awaiting = (over: Partial<RaiseInput> = {}) => run(raised(over), [[{ type: "start" }, owner], [EVIDENCE, owner]]);

describe("raising an action", () => {
  it("the Risk Specialist, and the Head or Champion of the department, can raise; others cannot", () => {
    for (const who of [specialist, head, champion]) assert.equal(raise(input(), [], who, ctx()).ok, true, who.name);
    for (const who of [staff, committee]) assert.equal(raise(input(), [], who, ctx()).ok, false, who.name);
    const res = raise(input(), [], otherHead, ctx());
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /Operations only/);
    assert.equal(canRaise(otherHead, DEPT), false);
    assert.equal(canRaise(otherHead, "Operations"), true);
  });

  it("needs a description, source, department, owner, target date and priority", () => {
    const gaps: [Partial<RaiseInput>, RegExp][] = [
      [{ desc: " " }, /what has to be done/], [{ source: "" }, /where the finding came from/], [{ dept: "" }, /department/], [{ owner: "" }, /an owner/],
      [{ target: "" }, /target date/], [{ target: "2026-12-01" }, /not in the past/], [{ priority: "" }, /a priority/], [{ priority: "Urgent" }, /a priority/],
    ];
    for (const [over, what] of gaps) {
      const res = raise(input(over), [], specialist, ctx());
      assert.equal(res.ok, false);
      if (!res.ok) assert.match(res.error, what);
    }
  });

  it("starts open with the next id in sequence, who raised it and a first history line", () => {
    const first = raised({}, champion, [{ id: "CA-031" }, { id: "CA-007" }] as CorrectiveAction[]);
    assert.equal(first.id, "CA-032");
    assert.equal(first.status, "Open");
    assert.equal(first.raisedBy, champion.name);
    assert.equal(first.raisedAt, `${TODAY}T09:00`);
    assert.equal(first.history!.length, 1);
    assert.equal(first.history![0].action, "Raised");
    assert.equal(first.history![0].by, champion.name);
    assert.equal(raised({}, specialist, [first]).id, "CA-033");
    assert.equal(nextActionId([]), "CA-001");
  });

  it("the Risk Specialist cannot name themselves as the owner", () => {
    const res = raise(input({ owner: specialist.name }), [], specialist, ctx());
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /verifies actions/);
  });
});

describe("working an action", () => {
  it("the owner, the department's Champion and its Head can start it; nobody else", () => {
    const x = raised();
    for (const who of [owner, champion, head]) assert.ok(allowed(x, who).has("start"), who.name);
    for (const who of [staff, otherHead, committee, specialist]) assert.equal(allowed(x, who).has("start"), false, who.name);
    assert.match(refused(x, { type: "start" }, staff), /Only the action owner/);
    const started = run(x, [[{ type: "start" }, owner]]);
    assert.equal(started.status, "In progress");
    assert.deepEqual([last(started).from, last(started).to], ["Open", "In progress"]);
  });

  it("a progress update needs a note and is kept in the history", () => {
    const x = run(raised(), [[{ type: "start" }, owner]]);
    assert.match(refused(x, { type: "progress", note: " " }, owner), /required/);
    const y = run(x, [[{ type: "progress", note: "Draft procedure with the Head." }, champion]]);
    assert.equal(y.lastUpdate?.note, "Draft procedure with the Head.");
    assert.equal(y.lastUpdate?.by, champion.name);
    assert.equal(last(y).reason, "Draft procedure with the Head.");
    assert.equal(allowed(raised(), owner).has("progress"), false, "progress is for an action already started");
  });

  it("the root cause is recorded with a before and after", () => {
    const x = run(raised(), [[{ type: "rootCause", rootCause: "No second check." }, owner]]);
    assert.equal(x.rootCause, "No second check.");
    assert.deepEqual(last(x).changes, [{ field: "Root cause", before: "—", after: "No second check." }]);
    assert.match(refused(x, { type: "rootCause", rootCause: "No second check." }, owner), /Nothing was changed/);
    assert.match(refused(x, { type: "rootCause", rootCause: "" }, owner), /required/);
  });
});

describe("closure evidence", () => {
  it("evidence is required before the action can go for verification", () => {
    const x = run(raised(), [[{ type: "start" }, owner]]);
    assert.match(refused(x, { type: "submitEvidence", evidence: "  " }, owner), /closure evidence/);
    assert.equal(x.status, "In progress");
  });

  it("sources that analyse causes need the root cause first; others do not", () => {
    for (const s of ["Audit finding", "Incident root cause", "Incident RCA", "Exercise or test finding", "BCP Test Finding", "Control testing"]) assert.equal(needsRootCause(s), true, s);
    for (const s of ["Compliance gap", "Management review", "Indicator breach", "Integration finding"]) assert.equal(needsRootCause(s), false, s);
    const audit = run(raised(), [[{ type: "start" }, owner]]);
    assert.match(refused(audit, { type: "submitEvidence", evidence: "Report 12" }, owner), /root cause/i);
    // recorded earlier, or given with the evidence
    assert.equal(run(audit, [[{ type: "rootCause", rootCause: "No second check." }, owner], [{ type: "submitEvidence", evidence: "Report 12" }, owner]]).status, "Awaiting verification");
    assert.equal(run(audit, [[EVIDENCE, champion]]).rootCause, "No second check on payment files.");
    const gap = run(raised({ source: "Compliance gap" }), [[{ type: "submitEvidence", evidence: "Register extract" }, owner]]);
    assert.equal(gap.status, "Awaiting verification");
  });

  it("submitting records the evidence, who gave it and when, and sends it to the Risk Specialist", () => {
    const x = awaiting();
    assert.equal(x.status, "Awaiting verification");
    assert.equal(x.evidence, "Procedure FIN-PR-07 v3");
    assert.equal(x.evidenceBy, owner.name);
    assert.equal(x.evidenceAt, `${TODAY}T09:00`);
    assert.deepEqual([last(x).from, last(x).to], ["In progress", "Awaiting verification"]);
    assert.equal(waitingOn(x)?.who, "Risk Specialist");
    assert.match(refused(x, EVIDENCE, owner), /already with the Risk Specialist/);
  });
});

describe("verification (two-person rule)", () => {
  it("only the Risk Specialist verifies: not the owner, the Champion, the Head or the Risk Committee", () => {
    const x = awaiting();
    for (const who of [owner, champion, head, committee, staff]) {
      assert.equal(allowed(x, who).has("verify"), false, who.name);
      assert.match(refused(x, { type: "verify", note: "Checked." }, who), /Only the Risk Specialist/);
    }
    assert.ok(allowed(x, specialist).has("verify"));
    assert.ok(allowed(x, specialist).has("sendBack"));
  });

  it("an action is never verified by its own owner, even when that person is a Risk Specialist", () => {
    const x: CorrectiveAction = { ...awaiting(), owner: specialist.name };
    assert.equal(allowed(x, specialist).has("verify"), false);
    assert.match(refused(x, { type: "verify", note: "Checked." }, specialist), /You own this action/);
    assert.match(verifyBlock(x, specialist) ?? "", /Reassign/);
    const other: Actor = { ...specialist, name: "Second Specialist" };
    assert.ok(allowed(x, other).has("verify"), "another Risk Specialist can");
    // the person who supplied the evidence cannot verify it either
    const y: CorrectiveAction = { ...awaiting(), evidenceBy: specialist.name };
    assert.match(refused(y, { type: "verify", note: "Checked." }, specialist), /supplied the evidence/);
  });

  it("a Risk Specialist who owns an action cannot supply its evidence or ask for more time, and is told to reassign", () => {
    const x: CorrectiveAction = { ...raised(), owner: specialist.name };
    assert.ok(allowed(x, specialist).has("start"));
    assert.equal(allowed(x, specialist).has("submitEvidence"), false);
    assert.equal(allowed(x, specialist).has("requestExtension"), false);
    assert.match(refused(x, EVIDENCE, specialist), /Reassign/);
    assert.match(actionTasks([x], specialist, TODAY)[0].what, /Reassign/);
    const moved = run(x, [[{ type: "reassign", owner: owner.name, reason: "Sara does the work." }, specialist], [EVIDENCE, owner], [{ type: "verify", note: "Sampled five files." }, specialist]]);
    assert.equal(moved.status, "Closed");
  });

  it("verifying closes the action with the verification date and note", () => {
    const x = awaiting();
    assert.match(refused(x, { type: "verify", note: "" }, specialist), /what was checked/);
    const closed = run(x, [[{ type: "verify", note: "Sampled ten payment files: all have two approvers." }, specialist, "2026-12-18T10:00"]]);
    assert.equal(closed.status, "Closed");
    assert.deepEqual(closed.verification, { by: specialist.name, date: "2026-12-18", note: "Sampled ten payment files: all have two approvers." });
    assert.match(last(closed).action, /Verified: the action addressed the cause/);
    assert.deepEqual([last(closed).from, last(closed).to], ["Awaiting verification", "Closed"]);
  });

  it("sending back needs a reason and returns the action to the owner", () => {
    const x = awaiting();
    assert.match(refused(x, { type: "sendBack", reason: " " }, specialist), /reason/);
    const back = run(x, [[{ type: "sendBack", reason: "The log covers one week only." }, specialist]]);
    assert.equal(back.status, "In progress");
    assert.equal(last(back).reason, "The log covers one week only.");
    assert.ok(allowed(back, owner).has("submitEvidence"));
    assert.match(progressOf(back, TODAY)[2].note ?? "", /Sent back/);
  });

  it("there is nothing to verify before evidence is submitted", () => {
    assert.match(refused(raised(), { type: "verify", note: "Looks done." }, specialist), /no closure evidence/);
  });

  it("a retest date is optional and only for exercise and test findings", () => {
    assert.equal(canRetest("Exercise or test finding"), true);
    assert.equal(canRetest("BCP Test Finding"), true);
    assert.equal(canRetest("Audit finding"), false);
    assert.match(refused(awaiting(), { type: "verify", note: "Checked.", retestDate: "2027-03-01" }, specialist), /exercise and test findings only/);
    const test = awaiting({ source: "Exercise or test finding" });
    assert.match(refused(test, { type: "verify", note: "Checked.", retestDate: "2026-01-01" }, specialist), /from today/);
    assert.equal(run(test, [[{ type: "verify", note: "Checked.", retestDate: "2027-03-01" }, specialist]]).retestDate, "2027-03-01");
    assert.equal(run(test, [[{ type: "verify", note: "Checked." }, specialist]]).retestDate, undefined);
  });
});

describe("overdue is derived from the dates", () => {
  it("an open or in-progress action is overdue the day after its target date", () => {
    const x = raised({ target: "2026-12-20" });
    assert.equal(isOverdue(x, "2026-12-20"), false);
    assert.equal(isOverdue(x, "2026-12-21"), true);
    assert.equal(isOverdue(run(x, [[{ type: "start" }, owner]]), "2026-12-21"), true);
  });

  it("an action awaiting verification, closed or cancelled is not overdue", () => {
    const x = awaiting({ target: "2026-12-20" });
    assert.equal(isOverdue(x, "2027-02-01"), false);
    assert.equal(isOverdue(run(x, [[{ type: "verify", note: "Checked." }, specialist]]), "2027-02-01"), false);
    assert.equal(isOverdue(run(raised({ target: "2026-12-20" }), [[{ type: "cancel", reason: "Duplicate of CA-020." }, specialist]]), "2027-02-01"), false);
  });

  it("records saved with the old hand-set statuses are read as real statuses", () => {
    const old = (status: string): CorrectiveAction => ({ id: "CA-001", source: "Audit Finding", desc: "Old", risk: null, owner: "Jin Park", target: "2026-06-15", priority: "High", status, clause: "" });
    assert.equal(statusOf(old("Overdue")), "Open");
    assert.equal(isOverdue(old("Overdue"), TODAY), true);
    assert.equal(statusOf(old("In Progress")), "In progress");
    assert.equal(statusOf(old("Pending Validation")), "Awaiting verification");
    assert.equal(statusOf(old("Pending Verification")), "Awaiting verification");
    assert.equal(isOpen(old("Closed")), false);
  });

  it("a record saved without a department takes the one of its linked risk", () => {
    const old: CorrectiveAction = { id: "CA-001", source: "Audit Finding", desc: "Old", risk: "ERM-017", owner: "Jin Park", target: "2026-06-15", priority: "High", status: "In Progress", clause: "" };
    const risks = [{ id: "ERM-017", dept: DEPT }];
    assert.equal(allowed(old, head).size, 0, "nobody in the department can act while it has no department");
    const x = withDept(old, risks);
    assert.equal(x.dept, DEPT);
    assert.ok(allowed(x, head).has("reassign") && allowed(x, champion).has("submitEvidence"));
    assert.equal(withDept({ ...old, dept: "Legal" }, risks).dept, "Legal");
    assert.equal(withDept({ ...old, risk: null }, risks).dept, undefined);
    assert.equal(trackerRows([old], [], seedRisks, TODAY)[0].dept, seedRisks.find((r) => r.id === "ERM-017")!.dept);
  });
});

describe("extensions", () => {
  const late = () => run(raised({ target: "2026-12-20" }), [[{ type: "start" }, owner]]);

  it("the owner, Champion or Head asks with a new date and a reason", () => {
    const x = late();
    for (const who of [owner, champion, head]) assert.ok(allowed(x, who).has("requestExtension"), who.name);
    for (const who of [staff, otherHead, specialist, committee]) assert.equal(allowed(x, who).has("requestExtension"), false, who.name);
    assert.match(refused(x, { type: "requestExtension", newDate: "2027-02-28", reason: "" }, owner), /reason/);
    assert.match(refused(x, { type: "requestExtension", newDate: "", reason: "Vendor delay." }, owner), /new date/);
    assert.match(refused(x, { type: "requestExtension", newDate: "2026-12-20", reason: "Vendor delay." }, owner), /after the current date/);
    const asked = run(x, [[{ type: "requestExtension", newDate: "2027-02-28", reason: "Vendor delay." }, owner]]);
    assert.equal(asked.extension?.status, "Requested");
    assert.equal(dueDate(asked), "2026-12-20", "a request alone does not move the date");
    assert.match(refused(asked, { type: "requestExtension", newDate: "2027-03-31", reason: "More." }, owner), /already waiting/);
  });

  it("only the Risk Specialist decides, and an approval keeps the original target date", () => {
    const asked = run(late(), [[{ type: "requestExtension", newDate: "2027-02-28", reason: "Vendor delay." }, owner]]);
    for (const who of [owner, champion, head, committee]) assert.equal(allowed(asked, who).has("decideExtension"), false, who.name);
    const ok = run(asked, [[{ type: "decideExtension", approve: true, note: "" }, specialist, "2026-12-16T09:00"]]);
    assert.equal(ok.extension?.status, "Approved");
    assert.equal(ok.extension?.decidedBy, specialist.name);
    assert.equal(ok.target, "2026-12-20", "the original target date is kept");
    assert.equal(dueDate(ok), "2027-02-28");
    assert.equal(isExtended(ok), true);
    assert.match(last(ok).changes![0].after, /original 2026-12-20 kept on record/);
    assert.equal(isOverdue(ok, "2027-01-15"), false, "overdue follows the approved date");
    assert.equal(isOverdue(ok, "2027-03-01"), true);
  });

  it("declining needs a reason and leaves the date where it was", () => {
    const asked = run(late(), [[{ type: "requestExtension", newDate: "2027-02-28", reason: "Vendor delay." }, champion]]);
    assert.match(refused(asked, { type: "decideExtension", approve: false, note: " " }, specialist), /reason for declining/);
    const no = run(asked, [[{ type: "decideExtension", approve: false, note: "The fix does not depend on the vendor." }, specialist]]);
    assert.equal(no.extension?.status, "Declined");
    assert.equal(dueDate(no), "2026-12-20");
    assert.equal(isOverdue(no, "2026-12-21"), true);
    assert.ok(allowed(no, owner).has("requestExtension"), "a new request can follow a decision");
  });

  it("a second extension builds on the first and every request stays on record", () => {
    const twice = run(late(), [
      [{ type: "requestExtension", newDate: "2027-02-28", reason: "Vendor delay." }, owner],
      [{ type: "decideExtension", approve: true, note: "Agreed." }, specialist],
      [{ type: "requestExtension", newDate: "2027-04-30", reason: "Second vendor delay." }, owner],
    ]);
    assert.equal(twice.pastExtensions?.length, 1);
    assert.equal(dueDate(twice), "2027-02-28", "the earlier approval stands while the new request waits");
    assert.match(refused(twice, { type: "requestExtension", newDate: "2027-05-31", reason: "x" }, head), /already waiting/);
    const declined = run(twice, [[{ type: "decideExtension", approve: false, note: "No further time." }, specialist]]);
    assert.equal(dueDate(declined), "2027-02-28");
    assert.equal(declined.target, "2026-12-20");
  });
});

describe("reassign, priority and cancel", () => {
  it("the Head or the Risk Specialist changes the owner, with a reason", () => {
    const x = raised();
    for (const who of [owner, champion, staff, otherHead, committee]) assert.equal(allowed(x, who).has("reassign"), false, who.name);
    assert.match(refused(x, { type: "reassign", owner: "Noor Aldin", reason: "" }, head), /reason/);
    assert.match(refused(x, { type: "reassign", owner: owner.name, reason: "Same." }, head), /already owns/);
    assert.match(refused(x, { type: "reassign", owner: "", reason: "Left." }, head), /new owner/);
    assert.match(refused(x, { type: "reassign", owner: specialist.name, reason: "Mine." }, specialist), /Choose another owner/);
    const y = run(x, [[{ type: "reassign", owner: "Noor Aldin", reason: "Sara has moved team." }, head]]);
    assert.equal(y.owner, "Noor Aldin");
    assert.deepEqual(last(y).changes, [{ field: "Owner", before: owner.name, after: "Noor Aldin" }]);
    assert.equal(allowed(y, owner).has("start"), false, "the previous owner no longer works it");
  });

  it("the Head or the Risk Specialist changes the priority, with a reason", () => {
    const x = raised({ priority: "Medium" });
    assert.equal(allowed(x, champion).has("priority"), false);
    assert.match(refused(x, { type: "priority", priority: "High", reason: "" }, specialist), /reason/);
    assert.match(refused(x, { type: "priority", priority: "Medium", reason: "Same." }, specialist), /Nothing was changed/);
    const y = run(x, [[{ type: "priority", priority: "High", reason: "Linked risk is above appetite." }, head]]);
    assert.equal(y.priority, "High");
    assert.deepEqual(last(y).changes, [{ field: "Priority", before: "Medium", after: "High" }]);
  });

  it("only the Risk Specialist cancels, with a reason", () => {
    const x = raised();
    for (const who of [owner, champion, head, committee]) assert.match(refused(x, { type: "cancel", reason: "Not needed." }, who), /Only the Risk Specialist/);
    assert.match(refused(x, { type: "cancel", reason: "" }, specialist), /reason/);
    const gone = run(x, [[{ type: "cancel", reason: "Duplicate of CA-020." }, specialist]]);
    assert.equal(gone.status, "Cancelled");
    assert.equal(gone.cancelled?.reason, "Duplicate of CA-020.");
    assert.equal(progressOf(gone, TODAY)[3].note, "Cancelled");
  });

  it("a closed or cancelled action cannot be changed by anyone", () => {
    const closed = run(awaiting(), [[{ type: "verify", note: "Checked." }, specialist]]);
    const cancelled = run(raised(), [[{ type: "cancel", reason: "Duplicate." }, specialist]]);
    const cmds: Command[] = [
      { type: "start" }, { type: "progress", note: "x" }, { type: "rootCause", rootCause: "x" }, EVIDENCE, { type: "verify", note: "x" }, { type: "sendBack", reason: "x" },
      { type: "requestExtension", newDate: "2028-01-01", reason: "x" }, { type: "decideExtension", approve: true, note: "x" }, { type: "reassign", owner: "Noor Aldin", reason: "x" },
      { type: "priority", priority: "Low", reason: "x" }, { type: "cancel", reason: "x" },
    ];
    for (const x of [closed, cancelled]) {
      for (const who of [owner, champion, head, specialist, committee]) {
        assert.equal(allowed(x, who).size, 0, who.name);
        for (const cmd of cmds) assert.match(refused(x, cmd, who), /cannot be changed/);
      }
    }
  });

  it("every successful step adds one history line and a refusal adds none", () => {
    const x = awaiting();
    assert.equal(x.history!.length, 3);
    assert.deepEqual(x.history!.map((h) => h.action.split(".")[0]), ["Raised", "Work started", "Closure evidence submitted"]);
    assert.ok(x.history!.every((h) => h.at && h.by && h.role));
    const before = JSON.stringify(x);
    refused(x, { type: "verify", note: "Checked." }, owner);
    assert.equal(JSON.stringify(x), before);
  });
});

describe("actions handed over by other modules (addAction)", () => {
  const legacy = (over: Partial<CorrectiveAction> = {}): CorrectiveAction => ({ id: "CA-040", source: "Continuity exercise", desc: "Fix the call tree", risk: "ERM-005", owner: "Operations Champion", target: "2027-01-20", priority: "High", status: "Open", clause: "ISO 22301 · 8.5", ...over });

  it("the legacy shape becomes a full open record raised by the acting person", () => {
    const x = adopt(legacy(), [], champion, ctx());
    assert.equal(x.id, "CA-040");
    assert.equal(x.status, "Open");
    assert.equal(x.raisedBy, champion.name);
    assert.equal(x.history!.length, 1);
    assert.equal(x.history![0].action, "Raised");
    assert.match(x.history![0].reason ?? "", /Continuity exercise/);
    assert.deepEqual([x.source, x.desc, x.risk, x.owner, x.target, x.priority, x.clause], ["Continuity exercise", "Fix the call tree", "ERM-005", "Operations Champion", "2027-01-20", "High", "ISO 22301 · 8.5"]);
  });

  it("a missing or used id gets the next one in sequence", () => {
    const existing = [legacy({ id: "CA-040" }), legacy({ id: "CA-012" })];
    assert.equal(adopt(legacy({ id: "CA-040" }), existing, champion, ctx()).id, "CA-041");
    assert.equal(adopt({ desc: "No id given" }, existing, champion, ctx()).id, "CA-041");
    assert.equal(adopt(legacy({ id: "CA-" + "x7" }), existing, champion, ctx()).id, "CA-041");
    assert.equal(adopt(legacy({ id: "CA-050" }), existing, champion, ctx()).id, "CA-050");
  });

  it("an action cannot be handed over already closed, and the department is filled in", () => {
    const x = adopt(legacy({ status: "Closed" }), [], champion, ctx());
    assert.equal(x.status, "Open");
    assert.equal(x.dept, DEPT, "the acting person's department when none is given");
    assert.equal(adopt(legacy(), [], specialist, ctx(), "Operations").dept, "Operations", "the linked risk's department when the store passes it");
    assert.equal(adopt(legacy({ dept: "Legal" }), [], specialist, ctx(), "Operations").dept, "Legal");
  });

  it("an adopted action then follows the same rules", () => {
    const x = adopt(legacy({ dept: DEPT, owner: owner.name, source: "Compliance gap" }), [], champion, ctx());
    const closed = run(x, [[{ type: "start" }, owner], [{ type: "submitEvidence", evidence: "Call tree v4" }, owner], [{ type: "verify", note: "Called three numbers." }, specialist]]);
    assert.equal(closed.status, "Closed");
  });
});

describe("priority check against risk appetite", () => {
  const above = seedRisks.find((r) => appetiteOf(r, DEFAULT_SETTINGS, TODAY).above)!;
  const within = seedRisks.find((r) => appetiteOf(r, DEFAULT_SETTINGS, TODAY).code === "within")!;

  it("flags an action whose linked risk is above appetite, and a priority below High", () => {
    assert.ok(above && within, "the seed register has risks on both sides of the limit");
    const low = linkedRiskAppetite({ risk: above.id, priority: "Medium", status: "Open" }, seedRisks, DEFAULT_SETTINGS, TODAY)!;
    assert.equal(low.above, true);
    assert.equal(low.priorityLow, true);
    assert.match(low.message, /above appetite/);
    assert.match(low.message, /consider High or Critical/);
    const high = linkedRiskAppetite({ risk: above.id, priority: "Critical", status: "Open" }, seedRisks, DEFAULT_SETTINGS, TODAY)!;
    assert.equal(high.above, true);
    assert.equal(high.priorityLow, false);
    assert.equal(linkedRiskAppetite({ risk: above.id, priority: "Low", status: "Closed" }, seedRisks, DEFAULT_SETTINGS, TODAY)!.priorityLow, false, "nothing to raise on a closed action");
  });

  it("says within appetite, and nothing when no risk is linked", () => {
    const ok = linkedRiskAppetite({ risk: within.id, priority: "Low", status: "Open" }, seedRisks, DEFAULT_SETTINGS, TODAY)!;
    assert.equal(ok.above, false);
    assert.equal(ok.priorityLow, false);
    assert.match(ok.message, /within appetite/);
    assert.equal(linkedRiskAppetite({ risk: null, priority: "Low", status: "Open" }, seedRisks, DEFAULT_SETTINGS, TODAY), null);
    assert.equal(linkedRiskAppetite({ risk: "ERM-999", priority: "Low", status: "Open" }, seedRisks, DEFAULT_SETTINGS, TODAY), null);
  });

  it("follows the appetite limit in the rules", () => {
    const strict = { ...DEFAULT_SETTINGS, appetiteLimit: "No Major Concern" as const };
    const n = (s: typeof DEFAULT_SETTINGS) => seedRisks.filter((r) => linkedRiskAppetite({ risk: r.id, priority: "Low", status: "Open" }, seedRisks, s, TODAY)?.above).length;
    assert.ok(n(strict) > n(DEFAULT_SETTINGS));
  });
});

describe("progress view", () => {
  it("highlights the step the action is waiting at", () => {
    const states = (x: CorrectiveAction) => progressOf(x, TODAY).map((s) => s.state);
    const open = raised();
    assert.deepEqual(progressOf(open, TODAY).map((s) => s.label), ["Raised", "In progress", "Evidence submitted", "Verified and closed"]);
    assert.deepEqual(states(open), ["done", "current", "todo", "todo"]);
    assert.deepEqual(states(run(open, [[{ type: "start" }, owner]])), ["done", "done", "current", "todo"]);
    assert.deepEqual(states(awaiting()), ["done", "done", "done", "current"]);
    assert.deepEqual(states(run(awaiting(), [[{ type: "verify", note: "Checked." }, specialist]])), ["done", "done", "done", "done"]);
    assert.equal(progressOf(open, TODAY)[3].who, "Risk Specialist");
    assert.equal(progressOf(open, TODAY)[1].who, owner.name);
    assert.equal(progressOf(run(open, [[EVIDENCE, champion]]), TODAY)[2].who, champion.name, "the evidence step names who supplied it");
    assert.match(progressOf(run(raised({ target: "2026-12-20" }), [[{ type: "start" }, owner]]), "2027-01-05")[2].note ?? "", /Overdue: was due 2026-12-20/);
  });
});

describe("tasks waiting for one person", () => {
  const mine = raised({ target: "2026-12-20" });
  const started = { ...run(raised({ desc: "Second action", source: "Compliance gap" }), [[{ type: "start" }, owner]]), id: "CA-002" };
  const toVerify = { ...awaiting({ desc: "Third action" }), id: "CA-003" };
  const toDecide = { ...run(raised({ desc: "Fourth action", owner: "Noor Aldin" }), [[{ type: "requestExtension", newDate: "2027-03-31", reason: "Budget." }, head]]), id: "CA-004" };
  const all = [mine, started, toVerify, toDecide];

  it("the owner sees their open actions, overdue first", () => {
    const tasks = actionTasks(all, owner, "2026-12-22");
    assert.deepEqual(tasks.map((t) => t.id), [mine.id, "CA-002"]);
    assert.deepEqual(tasks[0], { id: mine.id, title: mine.desc, what: "Start your action", due: "2026-12-20", overdue: true, sev: "high" });
    assert.equal(tasks[1].what, "Finish your action and submit the closure evidence");
    assert.equal(tasks[1].overdue, false);
  });

  it("the Risk Specialist sees evidence to verify and extension requests to decide", () => {
    const tasks = actionTasks(all, specialist, TODAY);
    assert.deepEqual(tasks.map((t) => t.id).sort(), ["CA-003", "CA-004"]);
    assert.match(tasks.find((t) => t.id === "CA-003")!.what, /Verify the closure evidence/);
    assert.match(tasks.find((t) => t.id === "CA-004")!.what, /Decide the extension request \(new date 2027-03-31\)/);
  });

  it("people with nothing to do get an empty list, and closed actions are never tasks", () => {
    assert.deepEqual(actionTasks(all, staff, TODAY), []);
    assert.deepEqual(actionTasks(all, committee, TODAY), []);
    const closed = run(toVerify, [[{ type: "verify", note: "Checked." }, specialist]]);
    assert.deepEqual(actionTasks([closed], specialist, TODAY), []);
    assert.deepEqual(actionTasks([closed], owner, TODAY), []);
  });
});

describe("the one tracker", () => {
  const rows = trackerRows(ACTIONS, INCIDENT_EVENTS, seedRisks, TODAY);
  const of = (kind: string) => rows.filter((r) => r.kind === kind);

  it("lists corrective actions, incident actions and approved risk treatment actions, each once", () => {
    assert.equal(of("action").length, ACTIONS.length);
    const incidentActions = INCIDENT_EVENTS.filter((i) => i.ref && !["Draft", "Duplicate", "Not accepted"].includes(i.status)).reduce((n, i) => n + i.actions.length, 0);
    assert.equal(of("incident").length, incidentActions);
    const treatments = seedRisks.reduce((n, r) => n + (r.treatments ?? []).filter((t) => t.approval === "Approved").length, 0);
    assert.equal(of("treatment").length, treatments);
    assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, "no row appears twice");
    assert.equal(rows.length, ACTIONS.length + incidentActions + treatments);
  });

  it("says where each row lives and whether it can be worked on here", () => {
    for (const r of of("action")) assert.deepEqual([r.livesIn, r.editable, r.link], ["Corrective Actions", true, undefined]);
    for (const r of of("incident")) {
      assert.match(r.source, /^Incident INC-\d+$/);
      assert.deepEqual([r.livesIn, r.editable, r.sourceGroup], ["Incidents & Issues", false, "Incident"]);
      assert.deepEqual(r.link, { module: "Incidents & Issues", tab: "Cases", label: "Open in Incidents & Issues" });
    }
    for (const r of of("treatment")) {
      assert.match(r.source, /^Risk treatment ERM-\d+$/);
      assert.deepEqual([r.livesIn, r.editable, r.sourceGroup], ["Enterprise Risk", false, "Risk treatment"]);
      assert.deepEqual(r.link, { module: "Enterprise Risk", tab: "Treatment", label: "Open in Enterprise Risk → Treatment" });
      assert.equal(r.risk, r.source.replace("Risk treatment ", ""));
    }
  });

  it("leaves out drafts, cases that were not accepted and treatment actions still only proposed", () => {
    for (const draft of INCIDENT_EVENTS.filter((i) => i.status === "Draft")) assert.equal(rows.some((r) => r.key.startsWith(`I:${draft.id}:`)), false);
    const proposed = seedRisks.flatMap((r) => (r.treatments ?? []).filter((t) => t.approval !== "Approved").map((t) => `T:${r.id}:${t.ref}`));
    for (const key of proposed) assert.equal(rows.some((r) => r.key === key), false, key);
  });

  it("puts every row's status in the same words and works out overdue from the dates", () => {
    for (const r of rows) assert.ok(["Open", "In progress", "Awaiting verification", "Closed", "Cancelled"].includes(r.status), `${r.id}: ${r.status}`);
    for (const r of rows) if (r.overdue) assert.ok(r.open && r.due < TODAY, r.id);
    assert.ok(rows.findIndex((r) => !r.overdue) > rows.findIndex((r) => r.overdue), "overdue rows come first");
  });

  it("reads an incident action in the tracker's words without changing it", () => {
    const base = blankIncident("Risk", champion, "T-1", { email: "", mobile: "" });
    const act = (over: Partial<IncidentAction>): IncidentAction => ({ ref: "INC-090-A1", type: "Corrective Action", title: "Replace the shelf", details: "", owner: "Finance Champion", due: "2026-12-01", status: "Open", progress: 0, blocker: "", evidence: "", critical: false, ...over });
    const open: IncidentEvent = { ...base, ref: "INC-090", status: "In progress", actions: [
      act({ status: "In progress", critical: true }),
      act({ ref: "INC-090-A2", status: "Completed with evidence", evidence: "Photo 12" }),
      act({ ref: "INC-090-A3", status: "Blocked", due: "2027-03-01" }),
    ] };
    const closed: IncidentEvent = { ...base, id: "T-2", ref: "INC-091", status: "Closed", actions: [act({ ref: "INC-091-A1", status: "Completed with evidence" })], history: [{ at: "2026-10-29T14:15", by: "Amira Hassan", role: "GRC Director", action: "Verified and closed", before: "Head approved", after: "Closed" }] };
    const draft: IncidentEvent = { ...base, id: "T-3", actions: [act({ ref: "X" })] };
    const out = trackerRows([], [open, closed, draft], [], TODAY);
    const row = (id: string) => out.find((r) => r.id === id)!;
    assert.equal(out.length, 4, "the draft case is left out");
    assert.deepEqual([row("INC-090-A1").status, row("INC-090-A1").overdue, row("INC-090-A1").priority, row("INC-090-A1").source, row("INC-090-A1").dept], ["In progress", true, "Critical", "Incident INC-090", DEPT]);
    assert.deepEqual([row("INC-090-A2").status, row("INC-090-A2").statusLabel, row("INC-090-A2").overdue], ["Awaiting verification", "Completed with evidence", false]);
    assert.deepEqual([row("INC-090-A3").status, row("INC-090-A3").statusLabel, row("INC-090-A3").overdue], ["In progress", "Blocked", false]);
    assert.deepEqual([row("INC-091-A1").status, row("INC-091-A1").open, row("INC-091-A1").closedAt], ["Closed", false, "2026-10-29"]);
    assert.ok(out.every((r) => !r.editable && r.action === undefined));
  });

  it("reads a risk treatment action in the tracker's words without changing it", () => {
    const risk = seedRisks.find((r) => (r.treatments ?? []).some((t) => t.approval === "Approved"))!;
    const t0 = risk.treatments.find((t) => t.approval === "Approved")!;
    const mk = (over: Partial<typeof t0>) => ({ ...t0, ...over });
    const r = { ...risk, wf: undefined, treatments: [mk({ ref: "A1", status: "Planned", end: "2026-11-30" }), mk({ ref: "A2", status: "In Process", end: "2027-06-30" }), mk({ ref: "A3", status: "Completed", end: "2026-09-30", completedAt: "2026-09-20" }), mk({ ref: "A4", approval: "Proposed" })] };
    const out = trackerRows([], [], [r], TODAY);
    const row = (id: string) => out.find((x) => x.id === id)!;
    assert.deepEqual(out.map((x) => x.id).sort(), ["A1", "A2", "A3"], "the proposed action is left out");
    assert.deepEqual([row("A1").status, row("A1").overdue, row("A1").source], ["Open", true, `Risk treatment ${risk.id}`]);
    assert.deepEqual([row("A2").status, row("A2").overdue], ["In progress", false]);
    assert.deepEqual([row("A3").status, row("A3").statusLabel, row("A3").overdue], ["Awaiting verification", "Completed · validation due", false]);
    const allDone = { ...r, treatments: [mk({ ref: "A3", status: "Completed", completedAt: "2026-09-20" })] };
    const done = trackerRows([], [], [allDone], TODAY)[0];
    assert.deepEqual([done.status, done.open, done.closedAt], ["Closed", false, "2026-09-20"]);
  });

  it("an approved extension shows in the tracker beside the original date", () => {
    const x = rows.find((r) => r.id === "CA-028")!;
    assert.deepEqual([x.target, x.due, x.overdue], ["2026-10-31", "2027-01-15", false]);
  });

  it("department users see their department's rows and anything they own", () => {
    assert.equal(inScope({ dept: "Finance", owner: "Sara Lin" }, null), true);
    assert.equal(inScope({ dept: "Finance", owner: "Sara Lin" }, "Finance"), true);
    assert.equal(inScope({ dept: "Finance", owner: "Sara Lin" }, "Operations"), false);
    assert.equal(inScope({ dept: "Finance", owner: "Sara Lin" }, "Operations", "Sara Lin"), true);
    const ops = rows.filter((r) => inScope(r, "Operations"));
    assert.ok(ops.some((r) => r.id === "CA-028"), "an action with no linked risk is still seen by its department");
    assert.ok(ops.every((r) => r.dept === "Operations"));
  });

  it("the tile figures are counted from the same list", () => {
    const s = trackerSummary(rows, "2026");
    assert.equal(s.total, rows.length);
    assert.equal(s.open, rows.filter((r) => r.open).length);
    assert.equal(s.open + rows.filter((r) => !r.open).length, s.total);
    assert.equal(s.overdue, rows.filter((r) => r.overdue).length);
    assert.ok(s.overdue <= s.open && s.awaiting <= s.open);
    assert.ok(s.closedThisYear >= 1);
    assert.equal(trackerSummary(rows, "2031").closedThisYear, 0);
  });
});

describe("the sample actions", () => {
  it("each has a department, a real status and a first history line; none is hand-set to Overdue", () => {
    for (const x of ACTIONS) {
      assert.ok(x.dept, `${x.id} department`);
      assert.ok(["Open", "In progress", "Awaiting verification", "Closed", "Cancelled"].includes(x.status), `${x.id}: ${x.status}`);
      assert.equal(x.history?.[0].action, "Raised", x.id);
      assert.ok(x.raisedBy, x.id);
    }
    assert.equal(new Set(ACTIONS.map((x) => x.id)).size, ACTIONS.length);
  });

  it("show a mix in mid-December 2026: overdue, not overdue, awaiting verification with evidence, closed", () => {
    const overdue = ACTIONS.filter((x) => isOverdue(x, TODAY)).map((x) => x.id).sort();
    assert.deepEqual(overdue, ["CA-025", "CA-030"]);
    assert.ok(ACTIONS.some((x) => isOpen(x) && !isOverdue(x, TODAY)));
    const waiting = ACTIONS.filter((x) => statusOf(x) === "Awaiting verification");
    assert.equal(waiting.length, 1);
    assert.ok(waiting[0].evidence && waiting[0].evidenceBy && waiting[0].rootCause);
    assert.ok(allowed(waiting[0], specialist).has("verify"));
    const closed = ACTIONS.filter((x) => statusOf(x) === "Closed");
    assert.ok(closed.length >= 1 && closed.every((x) => x.verification && x.evidence));
    assert.ok(allowed(ACTIONS.find((x) => x.id === "CA-025")!, specialist).has("decideExtension"));
  });
});
