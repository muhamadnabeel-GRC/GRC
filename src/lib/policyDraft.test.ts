import assert from "node:assert/strict";
import { test } from "node:test";
import { ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyDraft } from "@/types/domain";
import { ACTIONS, applyResult, needsMe, approvalStages, bumpVersion, canDecide, canEdit, decide, draftStep, draftText, draftWordHtml, newDraft, placeholderCount, readiness, returnNote, starterDraft, submit, toPolicyDoc, withdraw, type Actor, type DraftRequest } from "./policyDraft";

const admin: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const finHead: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const opsHead: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const finChampion: Actor = { name: "Finance Champion", title: "Risk / BCM Champion · Finance", role: "Risk / BCM Champion", dept: "Finance" };
const NOW = "2026-12-09T10:00";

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
  assert.equal(d.reviewDate, "2027-12-09");
  assert.equal(d.history[0].action, ACTIONS.requested);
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

test("a department's document goes to its head first, then to final approval, then is published", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.equal(sent.status, "Department review");
  assert.equal(draftStep(sent), 4);
  assert.equal(canDecide(sent, opsHead), null);
  assert.equal(canDecide(sent, finChampion), null);
  assert.deepEqual(canDecide(sent, finHead), { onBehalf: false });

  const afterDept = decide(sent, "approve", finHead, "", NOW);
  assert.equal(afterDept.publish, false);
  assert.equal(afterDept.draft.status, "Final approval");
  assert.equal(canDecide(afterDept.draft, finHead), null);

  const final = decide(afterDept.draft, "approve", admin, "Approved.", NOW);
  assert.equal(final.publish, true);
  assert.equal(final.draft.history.at(-1)?.action, ACTIONS.finalApproved);
});

test("an administrator can stand in for the department head, and that is recorded", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.deepEqual(canDecide(sent, admin), { onBehalf: true });
  const { draft } = decide(sent, "approve", admin, "", NOW);
  assert.match(draft.history.at(-1)?.note ?? "", /on behalf of the department head/);
});

test("department review is skipped for organization-wide documents and when the head sends it", () => {
  const orgWide = submit(ready({ dept: ORG_WIDE }, admin), admin, NOW);
  assert.equal(orgWide.status, "Final approval");
  assert.deepEqual(approvalStages(orgWide).map((s) => s.state), ["skipped", "current"]);
  assert.equal(submit(ready({}, finHead), finHead, NOW).status, "Final approval");
});

test("sending back needs a comment, returns the draft to its author and shows the comment", () => {
  const sent = submit(ready(), finChampion, NOW);
  assert.equal(decide(sent, "return", finHead, "  ", NOW).draft, sent);
  const { draft } = decide(sent, "return", finHead, "Add the approval limits.", NOW);
  assert.equal(draft.status, "Changes requested");
  assert.equal(returnNote(draft)?.note, "Add the approval limits.");
  assert.equal(canEdit(draft, finChampion), true);
  assert.equal(draftStep(draft), 3);
  // A second round starts clean.
  const again = submit(draft, finChampion, NOW);
  assert.deepEqual(approvalStages(again).map((s) => s.state), ["current", "upcoming"]);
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
