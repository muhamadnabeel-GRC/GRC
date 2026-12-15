import assert from "node:assert/strict";
import { test } from "node:test";
import { ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyDraft } from "@/types/domain";
import {
  ACTIONS, applyResult, approvalRoute, authorsOf, bumpVersion, canDecide, canEdit, canStartDraft, currentApprover, decide, decideRefusal, docAllowed, draftAllowed, draftCommand, draftFromDocument, draftHistory,
  draftStep, draftText, draftTrack, draftWordHtml, editDraft, needsMe, newDraft, placeholderCount, policyTasks, readiness, removeRefusal, returnNote, routeText, sectionsFromText, starterDraft, statusLabel,
  submit, toPolicyDoc, withdraw, type Actor, type DraftRequest,
} from "./policyDraft";

const admin: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const finHead: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const opsHead: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const finChampion: Actor = { name: "Finance Champion", title: "Risk / BCM Champion · Finance", role: "Risk / BCM Champion", dept: "Finance" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Management Committee", role: "Risk Committee", dept: "GRC" };
const lena: Actor = { name: "Lena Kovac", title: "BCM Specialist", role: "Normal Staff", dept: "GRC" };
const finStaff: Actor = { name: "Alex Morgan", title: "Officer · Finance", role: "Normal Staff", dept: "Finance" };
const NOW = "2026-12-09T10:00";
const route = (d: PolicyDraft, sender?: Actor) => approvalRoute(d, sender).map((s) => `${s.key}:${s.state}`);

const req = (over: Partial<DraftRequest> = {}): DraftRequest => ({ title: "Expenses Policy", type: "Policy", dept: "Finance", owner: "Head of Finance", purpose: "Set the rules for claiming expenses.", standards: ["ISO 9001"], context: "", ...over });
const written = (over: Partial<DraftRequest> = {}, by: Actor = finChampion): PolicyDraft =>
  applyResult(newDraft(req(over), [], by, NOW), "ai", { title: "Ignored", summary: "s", sections: [{ heading: "Purpose", body: "Why." }, { heading: "Rules", body: "1. Claim within [30 days]." }], toConfirm: ["Confirm the 30 days."], references: [] }, by, NOW);
const ready = (over: Partial<DraftRequest> = {}, by: Actor = finChampion): PolicyDraft => {
  const d = written(over, by);
  return { ...d, checks: d.checks.map((c) => ({ ...c, done: true })) };
};

test("a new request starts at the draft step, numbered after the existing ones", () => {
  const d = newDraft(req(), [{ id: "DRF-004" }, { id: "DRF-002" }], finChampion, NOW);
  assert.equal(d.id, "DRF-005");
  assert.equal(d.status, "Drafting");
  assert.equal(draftStep(d), 2);
  // Changed with the review rule: a policy is reviewed every two years (it used to default to one), a procedure every year.
  assert.equal(d.reviewDate, "2028-12-09");
  assert.equal(newDraft(req({ type: "Procedure" }), [], finChampion, NOW).reviewDate, "2027-12-09");
  assert.equal(d.history[0].action, ACTIONS.requested);
  assert.deepEqual(d.authors, [{ name: "Finance Champion", role: "Risk / BCM Champion", dept: "Finance" }]);
});

test("a written draft keeps the requester's title and moves to finalize", () => {
  const d = written();
  assert.equal(d.title, "Expenses Policy");
  assert.equal(draftStep(d), 3);
  assert.deepEqual(d.checks.map((c) => c.done), [false]);
  assert.equal(placeholderCount(d), 1);
  assert.equal(draftText(d), "1. Purpose\nWhy.\n\n2. Rules\n1. Claim within [30 days].");
});

test("open points to confirm block approval; placeholders only warn", () => {
  const d = written();
  assert.equal(readiness(d).blockers.length, 1);
  assert.equal(submit(d, finChampion, NOW), d);
  const r = readiness(ready());
  assert.deepEqual(r.blockers, []);
  assert.equal(r.warnings.length, 1);
});

// Changed: the old test let the administrator give the only "final approval" of a department's policy. A policy now ends with the Risk Committee.
test("a department's procedure goes to its head, then the Risk Specialist, then is published", () => {
  const sent = submit(ready({ type: "Procedure" }), finChampion, NOW);
  assert.equal(sent.status, "Department review");
  assert.equal(draftStep(sent), 4);
  assert.deepEqual(route(sent), ["Department Head:current", "Risk Specialist:todo"]);
  assert.equal(canDecide(sent, opsHead), null);
  assert.equal(canDecide(sent, finChampion), null);
  assert.equal(canDecide(sent, committee), null);
  assert.deepEqual(canDecide(sent, finHead), { onBehalf: false });

  const afterDept = decide(sent, "approve", finHead, "", NOW);
  assert.equal(afterDept.publish, false);
  assert.equal(afterDept.draft.status, "Risk Specialist review");
  assert.equal(canDecide(afterDept.draft, finHead), null);
  assert.deepEqual(route(afterDept.draft), ["Department Head:done", "Risk Specialist:current"]);
  assert.equal(approvalRoute(afterDept.draft)[0].by, "Head of Finance");

  const last = decide(afterDept.draft, "approve", admin, "Approved.", NOW);
  assert.equal(last.publish, true);
  assert.equal(last.draft.history.at(-1)?.action, ACTIONS.specialistApproved);
});

test("the route depends on the kind of document: a policy ends with the Risk Committee, a department's document starts with its head", () => {
  const keys = (over: Partial<DraftRequest>, by: Actor = finChampion) => approvalRoute(ready(over, by)).map((s) => s.key);
  assert.deepEqual(keys({ type: "Procedure" }), ["Department Head", "Risk Specialist"]);
  assert.deepEqual(keys({ type: "Policy" }), ["Department Head", "Risk Specialist", "Risk Committee"]);
  assert.deepEqual(keys({ type: "Policy", dept: ORG_WIDE }, lena), ["Risk Specialist", "Risk Committee"]);
  assert.deepEqual(keys({ type: "Procedure", dept: ORG_WIDE }, lena), ["Risk Specialist"]);

  // An organization-wide policy: the Risk Specialist cannot publish it alone; the Risk Committee approves it.
  const policy = submit(ready({ dept: ORG_WIDE }, lena), lena, NOW);
  assert.equal(policy.status, "Risk Specialist review");
  assert.equal(canDecide(policy, committee), null);
  const bySpecialist = decide(policy, "approve", admin, "", NOW);
  assert.equal(bySpecialist.publish, false);
  assert.equal(bySpecialist.draft.status, "Risk Committee approval");
  assert.equal(canDecide(bySpecialist.draft, admin), null);
  assert.match(decideRefusal(bySpecialist.draft, admin) ?? "", /waiting for the Risk Committee/);
  const byCommittee = decide(bySpecialist.draft, "approve", committee, "", NOW);
  assert.equal(byCommittee.publish, true);
  assert.equal(byCommittee.draft.history.at(-1)?.action, ACTIONS.committeeApproved);
});

test("two-person rule: nobody who wrote, edited or sent a draft can approve it at any step", () => {
  // Allowed: the head approves a draft the champion wrote.
  const sent = submit(ready({ type: "Procedure" }), finChampion, NOW);
  assert.deepEqual(canDecide(sent, finHead), { onBehalf: false });
  // Refused: the head who sent it. The step is left out and nothing the head tries is accepted.
  const byHead = submit(ready({ type: "Procedure" }, finChampion), finHead, NOW);
  assert.equal(byHead.status, "Risk Specialist review");
  assert.deepEqual(route(byHead), ["Department Head:skipped", "Risk Specialist:current"]);
  assert.equal(canDecide(byHead, finHead), null);
  assert.equal(decide(byHead, "approve", finHead, "", NOW).draft, byHead);
  // Refused: the Risk Specialist who edited the text cannot approve, stand in, or send back.
  const edited = editDraft(ready({ type: "Policy" }), ready({ type: "Policy" }), admin);
  assert.ok(edited.ok);
  const afterEdit = submit(edited.draft, finChampion, NOW);
  assert.deepEqual(route(afterEdit), ["Department Head:current", "Risk Specialist:skipped", "Risk Committee:todo"]);
  assert.equal(canDecide(afterEdit, admin), null);
  assert.match(decideRefusal(afterEdit, admin) ?? "", /You wrote or sent this draft/);
  const res = draftCommand(afterEdit, { type: "return", reason: "No." }, admin, NOW);
  assert.equal(res.ok, false);
  // The head approves, the Specialist's step is passed over, and the Risk Committee gives the last approval.
  const afterHead = decide(afterEdit, "approve", finHead, "", NOW).draft;
  assert.equal(afterHead.status, "Risk Committee approval");
  assert.equal(decide(afterHead, "approve", admin, "", NOW).publish, false);
  assert.equal(decide(afterHead, "approve", committee, "", NOW).publish, true);
});

test("when the Risk Specialist is the author their step is left out only if another approver remains; otherwise the Risk Committee decides", () => {
  // An organization-wide policy written by the Specialist goes straight to the Risk Committee.
  const policy = submit(ready({ dept: ORG_WIDE }, admin), admin, NOW);
  assert.equal(policy.status, "Risk Committee approval");
  assert.deepEqual(route(policy), ["Risk Specialist:skipped", "Risk Committee:current"]);
  assert.equal(canDecide(policy, admin), null);
  assert.deepEqual(canDecide(policy, committee), { onBehalf: false });
  // A department's procedure written by the Specialist: the head remains, so the head decides.
  const deptProc = submit(ready({ type: "Procedure" }, admin), admin, NOW);
  assert.deepEqual(route(deptProc), ["Department Head:current", "Risk Specialist:skipped"]);
  assert.equal(canDecide(deptProc, admin), null);
  assert.equal(decide(deptProc, "approve", finHead, "", NOW).publish, true);
  // An organization-wide procedure written by the Specialist: no approver is left, so the Risk Committee decides.
  const orgProc = submit(ready({ type: "Procedure", dept: ORG_WIDE }, admin), admin, NOW);
  assert.equal(orgProc.status, "Risk Committee approval");
  assert.deepEqual(route(orgProc), ["Risk Specialist:skipped", "Risk Committee:current"]);
  assert.match(approvalRoute(orgProc)[1].note ?? "", /every other approver/);
  assert.equal(decide(orgProc, "approve", admin, "", NOW).draft, orgProc);
  assert.equal(decide(orgProc, "approve", committee, "", NOW).publish, true);
  // The route can be shown before sending, for the person about to send.
  assert.equal(routeText(approvalRoute(ready({ type: "Procedure" }), finHead)), "Risk Specialist");
  assert.equal(routeText(approvalRoute(ready({ type: "Procedure" }), finChampion)), "Head of Finance, then Risk Specialist");
});

// Changed: standing in for the department head used to need no explanation. It now needs a reason, like any override.
test("the Risk Specialist can stand in for the department head with a reason, and that is recorded", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.deepEqual(canDecide(sent, admin), { onBehalf: true });
  const refused = draftCommand(sent, { type: "approve", note: " " }, admin, NOW);
  assert.equal(refused.ok, false);
  assert.match(refused.ok ? "" : refused.error, /Say why/);
  const { draft } = decide(sent, "approve", admin, "The head is on leave until January.", NOW);
  assert.match(draft.history.at(-1)?.note ?? "", /on behalf of the department head/);
  assert.equal(draft.history.at(-1)?.reason, "The head is on leave until January.");
});

test("the Risk Committee approves, so it does not write or send drafts; staff can draft for their own department only", () => {
  assert.equal(canStartDraft(committee), false);
  assert.equal(canEdit(ready({ dept: ORG_WIDE }, admin), committee), false);
  assert.equal(canStartDraft(finStaff, "Finance"), true);
  assert.equal(canStartDraft(finStaff, "Operations"), false);
  assert.equal(canStartDraft(admin, ORG_WIDE), true);
});

test("sending back needs a comment, returns the draft to its author and shows the comment", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.equal(decide(sent, "return", finHead, "  ", NOW).draft, sent);
  const { draft } = decide(sent, "return", finHead, "Add the approval limits.", NOW);
  assert.equal(draft.status, "Changes requested");
  assert.equal(returnNote(draft)?.note, "Add the approval limits.");
  assert.equal(canEdit(draft, finChampion), true);
  assert.equal(draftStep(draft), 3);
  assert.equal(draft.history.at(-1)?.reason, "Add the approval limits.");
  // A second round starts clean.
  const again = submit(draft, finChampion, NOW);
  assert.deepEqual(route(again), ["Department Head:current", "Risk Specialist:todo", "Risk Committee:todo"]);
});

test("a draft waits on the person whose turn it is, not on an administrator standing in", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.equal(needsMe(sent, finHead), true);
  assert.equal(needsMe(sent, admin), false);
  assert.equal(needsMe(sent, opsHead), false);
  const back = decide(sent, "return", finHead, "Fix it.", NOW).draft;
  assert.equal(needsMe(back, finChampion), true);
  assert.equal(needsMe(back, admin), false);
  const final = decide(sent, "approve", finHead, "", NOW).draft;
  assert.equal(needsMe(final, admin), true);
});

test("a draft in approval cannot be edited until it is withdrawn", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.equal(canEdit(sent, finChampion), false);
  const back = withdraw(sent, finChampion, NOW);
  assert.equal(back.status, "Drafting");
  assert.equal(canEdit(back, finChampion), true);
  assert.equal(canEdit(back, opsHead), false);
});

test("an approved draft becomes a library document; a revision replaces the one it revises", () => {
  const lib: PolicyDoc[] = [{ id: "POL-007", title: "Old", type: "Policy", dept: "Finance", owner: "x", version: "1.0", reviewDate: "", text: "old", chars: 3, added: "2026-01-05" }];
  const fresh = toPolicyDoc(ready(), lib, admin, "2026-12-09");
  assert.equal(fresh.id, "POL-008");
  assert.equal(fresh.approvedBy, "Amira Hassan, GRC Director");
  assert.equal(fresh.text, "1. Purpose\nWhy.\n\n2. Rules\n1. Claim within [30 days].");
  assert.equal(fresh.review, undefined);
  const revised = toPolicyDoc(ready({ replacesId: "POL-007", version: "2.0" }), lib, admin, "2026-12-09");
  assert.equal(revised.id, "POL-007");
  assert.equal(revised.added, "2026-01-05");
  assert.equal(revised.version, "2.0");
});

test("when a new version is approved the earlier version stays as a line in the version history", () => {
  const lib: PolicyDoc[] = [{ id: "POL-007", title: "Old", type: "Procedure", dept: "Finance", owner: "x", version: "1.0", reviewDate: "", text: "old", chars: 3, added: "2026-01-05", approvedBy: "Head of Finance", approvedOn: "2026-01-05" }];
  const draft = { ...ready({ type: "Procedure", replacesId: "POL-007", version: "2.0" }), changeSummary: "Claim period shortened to 30 days." };
  // A new version must say what changed before it can be sent.
  assert.ok(readiness({ ...draft, changeSummary: " " }).blockers.includes("Say what changed in this version."));
  const sent = submit(draft, finChampion, NOW);
  const afterHead = decide(sent, "approve", finHead, "", NOW).draft;
  const last = decide(afterHead, "approve", admin, "", NOW);
  assert.equal(last.publish, true);
  const doc = toPolicyDoc(last.draft, lib, admin, "2026-12-09", NOW);
  assert.deepEqual(doc.versions, [
    { version: "1.0", date: "2026-01-05", approvedBy: "Head of Finance", summary: "Approved version" },
    { version: "2.0", date: "2026-12-09", approvedBy: "Head of Finance; Amira Hassan, GRC Director", summary: "Claim period shortened to 30 days." },
  ]);
  assert.equal(doc.approvedBy, "Head of Finance; Amira Hassan, GRC Director");
  assert.equal(doc.history?.length, 3);
  assert.match(doc.history?.at(-1)?.action ?? "", /Version 2\.0 approved and published/);
  assert.equal(doc.history?.at(-1)?.from, "Approved, version 1.0");
  // A first version has one line; a document retired meanwhile is not brought back, the draft becomes a new document.
  assert.equal(toPolicyDoc(ready(), lib, admin, "2026-12-09").versions?.length, 1);
  const retired = [{ ...lib[0], retired: { by: "Amira Hassan", role: "GRC Director", on: "2026-12-01", reason: "Replaced" } }];
  assert.equal(toPolicyDoc(last.draft, retired, admin, "2026-12-09").id, "POL-008");
});

test("an imported document is sent for approval with its text unchanged, and comes back approved", () => {
  const text = "1. Purpose\nWhy we do this.\n\n2. Steps\n2.1 First do this.\n\n2.2 Then do that.\n1. A numbered point.\n\n3. Records\nKept for five years.";
  assert.deepEqual(sectionsFromText(text).map((x) => x.heading), ["Purpose", "Steps", "Records"]);
  assert.equal(draftText({ sections: sectionsFromText(text) }), text);
  assert.deepEqual(sectionsFromText("No headings here.").map((x) => x.heading), ["Document text"]);

  const imported: PolicyDoc = { id: "POL-004", title: "Petty Cash Procedure", type: "Procedure", dept: "Finance", owner: "Head of Finance", version: "1.2", reviewDate: "2027-06-30", text, chars: text.length, added: "2026-11-01", importedBy: "Finance Champion", importedOn: "2026-11-01" };
  assert.ok(docAllowed(imported, finChampion, []).has("approve"));
  assert.equal(docAllowed(imported, finChampion, []).has("review"), false);
  // Refused: another department, and the Risk Committee.
  assert.equal(docAllowed(imported, opsHead, []).has("approve"), false);
  assert.equal(draftFromDocument(imported, [], opsHead, NOW).ok, false);
  assert.equal(draftFromDocument(imported, [], committee, NOW).ok, false);

  const started = draftFromDocument(imported, [], finChampion, NOW);
  assert.ok(started.ok);
  const d = started.draft;
  assert.equal(d.replacesId, "POL-004");
  assert.equal(d.version, "1.2");
  assert.equal(d.reviewDate, "2027-06-30");
  assert.equal(d.engine, "existing");
  assert.deepEqual(readiness(d).blockers, []);
  // One draft at a time for a document.
  assert.equal(draftFromDocument(imported, [d], finHead, NOW).ok, false);
  assert.equal(docAllowed(imported, finHead, [d]).has("revise"), false);
  // The person who sent it cannot approve it; the normal route applies.
  const sent = submit(d, finChampion, NOW);
  assert.deepEqual(route(sent), ["Department Head:current", "Risk Specialist:todo"]);
  const last = decide(decide(sent, "approve", finHead, "", NOW).draft, "approve", admin, "", NOW);
  assert.equal(last.publish, true);
  const doc = toPolicyDoc(last.draft, [imported], admin, "2026-12-09", NOW);
  assert.equal(doc.id, "POL-004");
  assert.equal(doc.text, text);
  assert.equal(doc.approvedOn, "2026-12-09");
  assert.equal(doc.importedBy, "Finance Champion");
  assert.deepEqual(doc.versions?.map((v) => v.approvedBy), ["Not approved in this system (imported)", "Head of Finance; Amira Hassan, GRC Director"]);
  // Once approved it can have a periodic review, not another first approval.
  assert.ok(docAllowed(doc, finChampion, []).has("review"));
  assert.equal(docAllowed(doc, finChampion, []).has("approve"), false);
});

test("only a draft that was never sent can be deleted, and only by someone who wrote it", () => {
  const d = ready();
  assert.equal(removeRefusal(d, finChampion), null);
  assert.ok(draftAllowed(d, finChampion).has("remove"));
  assert.match(removeRefusal(d, finHead) ?? "", /Only the person who wrote/);
  const sent = submit(d, finChampion, NOW);
  assert.match(removeRefusal(sent, finChampion) ?? "", /kept as a record/);
  assert.match(removeRefusal(withdraw(sent, finChampion, NOW), finChampion) ?? "", /kept as a record/);
  assert.equal(draftAllowed(sent, finChampion).has("remove"), false);
});

test("an edit changes the text only: the status and history stay, and the editor becomes an author", () => {
  const sent = submit(ready(), finChampion, NOW);
  const refused = editDraft(sent, { ...sent, title: "Changed" }, finChampion);
  assert.equal(refused.ok, false);
  const d = ready();
  const res = editDraft(d, { ...d, title: "Expenses and Travel Policy", status: "Published", requestedBy: "Someone else", history: [] }, finHead);
  assert.ok(res.ok);
  assert.equal(res.draft.title, "Expenses and Travel Policy");
  assert.equal(res.draft.status, "Drafting");
  assert.equal(res.draft.requestedBy, "Finance Champion");
  assert.equal(res.draft.history.length, d.history.length);
  assert.deepEqual(authorsOf(res.draft).map((a) => a.name), ["Finance Champion", "Head of Finance"]);
  assert.equal(editDraft(d, d, opsHead).ok, false);
});

test("drafts saved before these rules still load: no authors, the old final approval status, notes instead of reasons", () => {
  const old = {
    id: "DRF-009", title: "Old Policy", type: "Policy", dept: ORG_WIDE, owner: "CISO", purpose: "p", standards: [], context: "", sections: [{ id: "s1", heading: "Purpose", body: "Why." }], checks: [], references: [],
    version: "1.0", reviewDate: "2027-12-01", status: "Final approval", requestedBy: "Amira Hassan", created: "2026-11-01T09:00", updated: "2026-11-02T09:00",
    history: [
      { at: "2026-11-01T09:00", by: "Amira Hassan", role: "GRC Director", action: "Requested" },
      { at: "2026-11-02T09:00", by: "Amira Hassan", role: "GRC Director", action: "Sent for approval", note: "Applies to every department, so it goes straight to final approval" },
    ],
  } as PolicyDraft;
  assert.equal(statusLabel(old.status), "Risk Specialist review");
  assert.equal(draftStep(old), 4);
  // The administrator wrote it, so under the two-person rule it is the Risk Committee's to approve, not hers.
  assert.equal(currentApprover(old), "Risk Committee");
  assert.equal(canDecide(old, admin), null);
  assert.deepEqual(canDecide(old, committee), { onBehalf: false });
  assert.equal(decide(old, "approve", committee, "", NOW).publish, true);
  // Someone else's old draft waiting for "final approval" is at the Risk Specialist's step.
  const others = { ...old, requestedBy: "Lena Kovac", history: old.history.map((h) => ({ ...h, by: "Lena Kovac", role: "BCM Specialist" })) };
  assert.equal(currentApprover(others), "Risk Specialist");
  assert.deepEqual(canDecide(others, admin), { onBehalf: false });
  // An old send-back note is shown as the reason; other notes stay with the action.
  const lines = draftHistory({ history: [{ at: "2026-11-03T09:00", by: "Jin Park", role: "Head of IT", action: "Sent back for changes", note: "Fix it." }, { at: "2026-11-01T09:00", by: "A", role: "B", action: "Draft written", note: "Sample draft" }] });
  assert.equal(lines[0].reason, "Fix it.");
  assert.equal(lines[0].action, "Sent back for changes");
  assert.equal(lines[1].action, "Draft written. Sample draft");
  assert.deepEqual(draftHistory({} as PolicyDraft), []);
});

test("the progress line runs Draft, each approver on the route, Published, with the current step marked", () => {
  const d = ready();
  assert.deepEqual(draftTrack(d, finChampion).map((s) => `${s.label}:${s.state}`), ["Draft:current", "Department Head:todo", "Risk Specialist:todo", "Risk Committee:todo", "Published:todo"]);
  const sent = submit(d, finChampion, NOW);
  const afterHead = decide(sent, "approve", finHead, "", NOW).draft;
  const track = draftTrack(afterHead);
  assert.deepEqual(track.map((s) => s.state), ["done", "done", "current", "todo", "todo"]);
  assert.equal(track[1].who, "Head of Finance");
  assert.equal(track[1].note, "Head of Finance · 2026-12-09");
  const back = decide(afterHead, "return", admin, "Add limits.", NOW).draft;
  assert.equal(draftTrack(back)[0].note, "Sent back for changes");
  assert.equal(draftTrack(back)[0].state, "current");
});

test("policy work waiting for one person: approvals to give, drafts sent back, owned documents due for review", () => {
  const today = "2026-12-15";
  const sent = { ...submit(ready({ type: "Procedure" }), finChampion, NOW), id: "DRF-010" };
  const back = { ...decide(submit(ready(), finChampion, NOW), "return", finHead, "Add limits.", NOW).draft, id: "DRF-011" };
  const doc = (id: string, reviewDate: string, over: Partial<PolicyDoc> = {}): PolicyDoc => ({ id, title: id, type: "Procedure", dept: "Finance", owner: "Head of Finance", version: "1.0", reviewDate, text: "t", chars: 1, added: "2026-01-01", approvedOn: "2026-01-01", ...over });
  const docs = [
    doc("POL-001", "2026-11-30"),
    doc("POL-002", "2027-01-05"),
    doc("POL-003", "2027-02-10"),
    doc("POL-004", "2027-09-01"),
    doc("POL-005", "2026-10-01", { retired: { by: "Amira Hassan", role: "GRC Director", on: "2026-12-01", reason: "Replaced" } }),
    doc("POL-006", "2026-10-01", { owner: "CISO" }),
  ];
  const head = policyTasks(docs, [sent, back], finHead, today);
  assert.deepEqual(head.map((t) => [t.id, t.sev, t.overdue, t.due]), [
    ["POL-001", "high", true, "2026-11-30"],
    ["POL-002", "med", false, "2027-01-05"],
    ["DRF-010", "med", false, undefined],
    ["POL-003", "low", false, "2027-02-10"],
  ]);
  assert.equal(head[0].what, "Review overdue by 15 days. Start the review from the document library.");
  assert.match(head[1].what, /^Review due in 21 days/);
  assert.match(head[2].what, /^Approve or send back \(Department Head review\)/);
  // The author sees the draft sent back to them, and not an approval of their own work.
  const champion = policyTasks(docs, [sent, back], finChampion, today);
  assert.deepEqual(champion.map((t) => t.id), ["DRF-011"]);
  assert.match(champion[0].what, /^Sent back for changes by Head of Finance/);
  // Nothing for someone with no part in it; the Specialist standing in for a head is not counted as their work.
  assert.deepEqual(policyTasks(docs, [sent, back], opsHead, today), []);
  assert.deepEqual(policyTasks(docs, [sent, back], admin, today), []);
});


test("the starter template is honest about what it has not done", () => {
  const r = starterDraft(req({ sourceText: "Existing rules." }));
  assert.ok(r.sections.length >= 8);
  assert.equal(r.sections.at(-1)?.heading, "Content from the existing document");
  assert.deepEqual(r.references, []);
  assert.match(r.summary, /not connected/);
  assert.ok(r.toConfirm.some((t) => /ISO 9001/.test(t)));
  assert.ok(starterDraft(req({ type: "Procedure" })).sections.some((s) => s.heading === "Steps"));
});

test("version bump and Word export", () => {
  assert.equal(bumpVersion("2.1"), "3.0");
  assert.equal(bumpVersion("draft"), "draft");
  const html = draftWordHtml({ ...ready(), title: "Fees <& charges>" }, "Finance");
  assert.ok(html.includes("Fees &lt;&amp; charges&gt;"));
  assert.ok(html.includes("<h2>2. Rules</h2>"));
});
