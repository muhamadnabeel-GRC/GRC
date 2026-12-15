import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleOrgContext } from "@/data/orgContext";
import {
  addMonths, allowed, apply, contextBrief, contextSummary, contextTasks, diffContent, emptyContext, inForce, issueCover, nextItemId, progressSteps, reviewState, sectionChecks, tidy,
  type Actor, type Command, type OrgContextRecord,
} from "@/lib/orgContext";

const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Management Committee", role: "Risk Committee", dept: "GRC" };
const head: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const NOW = "2026-12-15T10:00", TODAY = "2026-12-15";
const RISKS = ["ERM-001", "ERM-004", "ERM-005", "ERM-006", "ERM-007", "ERM-008", "ERM-009", "ERM-010", "ERM-011", "ERM-013", "ERM-014", "ERM-021", "ERM-022", "ERM-023", "ERM-024", "ERM-029", "ERM-039", "ERM-040"];

const run = (r: OrgContextRecord, cmd: Command, a: Actor, now = NOW): OrgContextRecord => {
  const res = apply(r, cmd, a, { now, riskIds: RISKS });
  assert.ok(res.ok, res.ok ? "" : res.error);
  return res.record;
};
const refused = (r: OrgContextRecord, cmd: Command, a: Actor): string => {
  const res = apply(r, cmd, a, { now: NOW, riskIds: RISKS });
  assert.equal(res.ok, false);
  return res.ok ? "" : res.error;
};

describe("dates", () => {
  it("adds months and stays inside the month", () => {
    assert.equal(addMonths("2026-12-15", 24), "2028-12-15");
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2024-02-29", 24), "2026-02-28");
  });
  it("numbers the next list item", () => {
    assert.equal(nextItemId("IS", ["IS-01", "IS-12", "IP-30"]), "IS-13");
    assert.equal(nextItemId("EX", []), "EX-01");
  });
});

describe("the sample context", () => {
  const r = sampleOrgContext();
  it("is approved, complete and due for its review soon", () => {
    assert.equal(r.status, "Approved");
    assert.ok(sectionChecks(r.content).every((s) => s.done));
    assert.deepEqual(reviewState(r, TODAY), { state: "due soon", due: "2027-02-10", days: 57 });
  });
  it("links only to risks that exist in the sample register", () => {
    for (const ids of Object.values(r.links)) for (const id of ids) assert.ok(RISKS.includes(id), id);
  });
  it("counts issues by how they are answered", () => {
    const s = contextSummary(r, TODAY, RISKS);
    assert.equal(s.issues, 12);
    assert.equal(s.issuesLinked, 10);
    assert.equal(s.issuesNoneNeeded, 1);
    assert.equal(s.issuesOpen, 1);
    assert.equal(s.issuesLinked + s.issuesNoneNeeded + s.issuesOpen, s.issues);
  });
  it("does not count a link to a risk that has gone", () => {
    assert.equal(issueCover(r, "IS-06", RISKS), "linked");
    assert.equal(issueCover(r, "IS-06", ["ERM-999"]), "open");
  });
});

describe("the version path", () => {
  it("an approved context cannot be edited until a version is opened with a reason", () => {
    const r = sampleOrgContext();
    assert.match(refused(r, { type: "edit", content: { ...r.content, mandate: "New" } }, specialist), /only while it is a draft/);
    assert.match(refused(r, { type: "revise", reason: " " }, specialist), /why a new version/);
    const d = run(r, { type: "revise", reason: "Two-yearly review" }, specialist);
    assert.equal(d.status, "Draft");
    assert.equal(d.version, 2);
    assert.equal(inForce(d)?.version, 1, "version 1 stays in force while 2 is drafted");
  });

  it("records what an edit changed and refuses an edit that changes nothing", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Head office move" }, specialist);
    assert.match(refused(r, { type: "edit", content: r.content }, specialist), /Nothing was changed/);
    const content = { ...r.content, locations: [...r.content.locations, "  Second office "], issues: r.content.issues.filter((i) => i.id !== "IS-12") };
    r = run(r, { type: "edit", content }, specialist);
    const last = r.history[r.history.length - 1];
    assert.deepEqual(last.changes?.map((c) => c.field), ["Location in scope", "Issue removed"]);
    assert.equal(last.changes?.[0].after, "Second office");
    assert.ok(r.content.locations.includes("Second office"));
  });

  it("goes Draft → Risk Committee → Approved, and keeps every approved version", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Two-yearly review" }, specialist);
    r = run(r, { type: "edit", content: { ...r.content, people: "All employees and contractors." } }, specialist);
    assert.match(refused(r, { type: "approve" }, committee), /once it has been sent/);
    r = run(r, { type: "submit" }, specialist);
    assert.equal(r.status, "With Risk Committee");
    assert.match(refused(r, { type: "edit", content: { ...r.content, people: "x" } }, specialist), /only while it is a draft/);
    assert.match(refused(r, { type: "approve" }, specialist), /Only the Risk Committee/);
    r = run(r, { type: "approve" }, committee);
    assert.equal(r.status, "Approved");
    assert.equal(r.versions.length, 2);
    assert.equal(inForce(r)?.version, 2);
    assert.equal(inForce(r)?.reviewDue, "2028-12-15");
    assert.equal(inForce(r)?.reason, "Two-yearly review");
    assert.equal(r.versions[0].content.people, sampleOrgContext().content.people, "the earlier wording is kept");
    assert.equal(reviewState(r, TODAY).state, "current");
  });

  it("the committee can send it back with a reason, and the draft can be sent again", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Review" }, specialist);
    r = run(r, { type: "submit" }, specialist);
    assert.match(refused(r, { type: "sendBack", reason: "" }, committee), /what needs to change/);
    r = run(r, { type: "sendBack", reason: "Add the new regulator." }, committee);
    assert.equal(r.status, "Draft");
    assert.equal(r.returned?.reason, "Add the new regulator.");
    assert.equal(progressSteps(r)[0].note, "Sent back");
    r = run(r, { type: "submit" }, specialist);
    assert.equal(r.returned, undefined);
  });

  it("refuses a review date that is past or beyond two years", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Review" }, specialist);
    r = run(r, { type: "submit" }, specialist);
    assert.match(refused(r, { type: "approve", reviewDue: "2026-12-01" }, committee), /in the future/);
    assert.match(refused(r, { type: "approve", reviewDue: "2029-01-01" }, committee), /no later than 2028-12-15/);
    assert.equal(inForce(run(r, { type: "approve", reviewDue: "2027-12-15" }, committee))?.reviewDue, "2027-12-15");
  });

  it("an incomplete draft cannot be sent", () => {
    const r = emptyContext();
    assert.match(refused(r, { type: "submit" }, specialist), /not complete/);
    assert.equal(allowed(r, specialist, "discard"), false, "nothing to go back to");
  });

  it("a draft can be discarded, leaving the approved version in force", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Review" }, specialist);
    r = run(r, { type: "edit", content: { ...r.content, mandate: "Something else." } }, specialist);
    r = run(r, { type: "discard" }, specialist);
    assert.equal(r.status, "Approved");
    assert.equal(r.version, 1);
    assert.equal(r.content.mandate, sampleOrgContext().content.mandate);
  });

  it("a review with no change moves the review date and needs a note", () => {
    const r = sampleOrgContext();
    assert.match(refused(r, { type: "confirm", note: "" }, specialist), /what was looked at/);
    const c = run(r, { type: "confirm", note: "Checked against the strategy. Nothing has changed." }, specialist);
    assert.equal(inForce(c)?.reviewDue, "2028-12-15");
    assert.equal(c.versions.length, 1);
    assert.equal(c.confirmed?.at, TODAY);
  });
});

describe("issues and risks", () => {
  it("links, unlinks and records that no risk is needed", () => {
    let r = sampleOrgContext();
    assert.match(refused(r, { type: "link", issueId: "IS-12", riskId: "ERM-999" }, specialist), /not in the register/);
    assert.match(refused(r, { type: "link", issueId: "IS-06", riskId: "ERM-001" }, specialist), /already linked/);
    assert.match(refused(r, { type: "link", issueId: "IS-12", riskId: "ERM-006" }, head), /Only the Risk Specialist/);
    assert.match(refused(r, { type: "noRisk", issueId: "IS-06", reason: "x" }, specialist), /already has a linked risk/);
    r = run(r, { type: "noRisk", issueId: "IS-12", reason: "Lease renewal is in hand." }, specialist);
    assert.equal(issueCover(r, "IS-12", RISKS), "none-needed");
    r = run(r, { type: "link", issueId: "IS-12", riskId: "ERM-006" }, specialist);
    assert.equal(issueCover(r, "IS-12", RISKS), "linked");
    assert.equal(r.noRisk["IS-12"], undefined, "linking a risk replaces the earlier decision");
    r = run(r, { type: "unlink", issueId: "IS-12", riskId: "ERM-006" }, specialist);
    assert.equal(issueCover(r, "IS-12", RISKS), "open");
  });
});

describe("my work", () => {
  it("asks the Specialist for the review and the undecided issue, and nobody else", () => {
    const r = sampleOrgContext();
    const mine = contextTasks(r, specialist, TODAY, RISKS);
    assert.deepEqual(mine.map((t) => t.what), ["Carry out the two-yearly review", "Decide whether 1 issue needs a risk in the register"]);
    assert.equal(mine[0].due, "2027-02-10");
    assert.equal(contextTasks(r, committee, TODAY, RISKS).length, 0);
    assert.equal(contextTasks(r, head, TODAY, RISKS).length, 0);
    assert.equal(contextTasks(r, specialist, "2027-03-01", RISKS)[0].overdue, true);
  });
  it("asks the committee once the draft is with them", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Review" }, specialist);
    assert.match(contextTasks(r, specialist, TODAY, RISKS)[0].what, /Finish draft version 2/);
    r = run(r, { type: "submit" }, specialist);
    assert.deepEqual(contextTasks(r, committee, TODAY, RISKS).map((t) => t.what), ["Approve version 2 or send it back"]);
  });
});

describe("the brief for the assistant", () => {
  it("uses the approved wording and names issues without a risk", () => {
    const b = contextBrief(sampleOrgContext(), RISKS);
    assert.match(b, /version 1, approved 2025-02-10/);
    assert.match(b, /IS-06 .*risks ERM-001/);
    assert.match(b, /no risk decided yet: IS-12/);
  });
  it("keeps to the approved wording while a new version is drafted", () => {
    let r = run(sampleOrgContext(), { type: "revise", reason: "Review" }, specialist);
    r = run(r, { type: "edit", content: { ...r.content, mandate: "A draft mandate." } }, specialist);
    assert.doesNotMatch(contextBrief(r, RISKS), /A draft mandate/);
  });
  it("says so when nothing is recorded", () => {
    assert.match(contextBrief(emptyContext()), /not recorded yet/);
  });
});

describe("tidy and diff", () => {
  it("drops blank lines and duplicates", () => {
    const c = tidy({ ...emptyContext().content, activities: [" a ", "", "a", "b"], parties: [{ id: "IP-01", name: " ", side: "Internal", needs: [] }] });
    assert.deepEqual(c.activities, ["a", "b"]);
    assert.equal(c.parties.length, 0);
  });
  it("finds no difference between identical wordings", () => {
    const c = sampleOrgContext().content;
    assert.deepEqual(diffContent(c, c), []);
  });
});
