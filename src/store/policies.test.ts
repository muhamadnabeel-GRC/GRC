import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { PolicyReviewResult, ReviewRisk } from "@/lib/policyReview";
import { personaFor, useGrc } from "./grc";

const risk = (title: string): ReviewRisk => ({ title, cause: "c", event: "e", impact: "i", category: "Operational - Process", tier: 2, dept: "Finance", source: "s", why: "w" });
const result = (...titles: string[]): PolicyReviewResult => ({ summary: "sum", gaps: [], risks: titles.map(risk) });
const forDoc = (id: string) => useGrc.getState().policySuggestions.filter((s) => s.docId === id);

const actAs = (...who: Parameters<typeof personaFor>) => useGrc.getState().setUser(personaFor(...who));
const draft = (id: string) => useGrc.getState().policyDrafts.find((x) => x.id === id)!;
const policy = (id: string) => useGrc.getState().policies.find((x) => x.id === id)!;

beforeEach(() => {
  useGrc.getState().resetDemo();
  actAs("GRC Administrator", "Operations");
});

test("a review replaces a document's untouched suggestions and records how it was reviewed", () => {
  const before = forDoc("POL-001").length;
  assert.ok(before > 0);
  useGrc.getState().setPolicyReview("POL-001", "ai", result("New risk A", "New risk B"));
  assert.deepEqual(forDoc("POL-001").map((s) => s.title), ["New risk A", "New risk B"]);
  const doc = useGrc.getState().policies.find((d) => d.id === "POL-001")!;
  assert.equal(doc.review?.engine, "ai");
  assert.equal(doc.review?.summary, "sum");
});

test("a second review keeps decisions already made and does not offer them again", () => {
  const st = useGrc.getState();
  const [first, second] = forDoc("POL-001");
  st.setSuggestionStatus(first.id, "added", "ERM-099");
  st.setSuggestionStatus(second.id, "dismissed");
  st.setPolicyReview("POL-001", "ai", result(first.title.toUpperCase(), second.title, "Something new"));
  const after = forDoc("POL-001");
  assert.equal(after.find((s) => s.id === first.id)?.riskId, "ERM-099");
  assert.equal(after.find((s) => s.id === second.id)?.status, "dismissed");
  assert.deepEqual(after.filter((s) => s.status === "new").map((s) => s.title), ["Something new"]);
});

test("suggestions for other documents are untouched by a review", () => {
  const other = forDoc("POL-002").map((s) => s.id);
  useGrc.getState().setPolicyReview("POL-001", "basic", result("X"));
  assert.deepEqual(forDoc("POL-002").map((s) => s.id), other);
});

// Changed: this test used to delete the document. Nothing in the library is deleted now: it is retired, by the Risk Specialist, with a reason.
test("retiring a document keeps it in the library, closes its open suggestions and keeps the record of accepted ones", () => {
  const st = useGrc.getState();
  const [first] = forDoc("POL-001");
  st.setSuggestionStatus(first.id, "added", "ERM-050");
  const count = st.policies.length;
  // Refused: a department head, and the Risk Specialist without a reason.
  actAs("Department Head", "Finance");
  assert.equal(st.retirePolicy("POL-001", "Out of date.").ok, false);
  actAs("GRC Administrator", "Operations");
  assert.equal(st.retirePolicy("POL-001", "").ok, false);
  assert.equal(policy("POL-001").retired, undefined);
  // Allowed.
  const res = st.retirePolicy("POL-001", "Replaced by the group purchasing procedure.");
  assert.ok(res.ok);
  assert.equal(useGrc.getState().policies.length, count);
  assert.equal(policy("POL-001").retired?.by, "Amira Hassan");
  assert.equal(policy("POL-001").retired?.reason, "Replaced by the group purchasing procedure.");
  assert.deepEqual(forDoc("POL-001").filter((s) => s.status === "new"), []);
  assert.equal(forDoc("POL-001").find((s) => s.id === first.id)?.riskId, "ERM-050");
  assert.equal(useGrc.getState().activity[0].action, "retired");
  // A retired document is not read for risks again.
  st.setPolicyReview("POL-001", "ai", result("Late risk"));
  assert.equal(forDoc("POL-001").some((s) => s.title === "Late risk"), false);
});

test("importing is refused for staff and recorded for a champion; the document is marked as not approved here", () => {
  const st = useGrc.getState();
  const input = { title: "Cash Handling Procedure", type: "Procedure" as const, dept: "Finance", owner: "Head of Finance", version: "1.0", reviewDate: "", text: "This procedure sets out how cash is counted, recorded, banked and reconciled by the Finance team each working day." };
  const before = st.policies.length;
  actAs("Normal Staff", "Finance");
  assert.equal(st.importPolicy(input).ok, false);
  assert.equal(useGrc.getState().policies.length, before);
  actAs("Risk / BCM Champion", "Finance");
  const res = st.importPolicy(input);
  assert.ok(res.ok);
  assert.equal(policy(res.doc.id).approvedOn, undefined);
  assert.equal(policy(res.doc.id).importedBy, "Finance Champion, Risk / BCM Champion · Finance");
  assert.equal(useGrc.getState().activity[0].action, "imported");
});

// Changed: the administrator used to publish an organization-wide policy alone. The Risk Committee now gives the last approval.
test("the last approval publishes the draft to the library and closes it", () => {
  const st = useGrc.getState();
  const before = st.policies.length;
  // DRF-001 is an organization-wide sample policy waiting for the Risk Specialist.
  const first = st.decideDraft("DRF-001", "approve", "");
  assert.equal(first.published, undefined);
  assert.equal(first.draft?.status, "Risk Committee approval");
  // The Specialist cannot give the Committee's approval.
  const again = st.decideDraft("DRF-001", "approve", "");
  assert.match(again.error ?? "", /waiting for the Risk Committee/);
  assert.equal(useGrc.getState().policies.length, before);
  actAs("Risk Committee", "Operations");
  const { draft: done, published } = st.decideDraft("DRF-001", "approve", "");
  assert.equal(done?.status, "Published");
  assert.equal(published?.title, "Business Continuity Policy");
  assert.equal(done?.publishedId, published?.id);
  assert.equal(useGrc.getState().policies.length, before + 1);
  assert.equal(useGrc.getState().policies[0].approvedBy, "Amira Hassan, GRC Director; Risk Committee Chair, Risk Management Committee");
  assert.equal(useGrc.getState().policies[0].versions?.length, 1);
  assert.match(useGrc.getState().activity[0].detail, /Published as POL-004 version 1\.0/);
});

// Changed: the same person used to settle the points, send the draft and then decide on it. The sender can no longer decide.
test("a draft with open points cannot be sent; once settled it follows the approval route, and its sender cannot decide on it", () => {
  const st = useGrc.getState();
  actAs("Risk / BCM Champion", "Quality Assurance");
  assert.equal(st.submitDraft("DRF-003")?.status, "Drafting");
  const d = draft("DRF-003");
  assert.equal(st.saveDraft({ ...d, checks: d.checks.map((c) => ({ ...c, done: true })) }).ok, true);
  assert.equal(st.submitDraft("DRF-003")?.status, "Department review");
  assert.match(st.decideDraft("DRF-003", "return", "Define serious.").error ?? "", /You wrote or sent this draft/);
  assert.equal(draft("DRF-003").status, "Department review");
  actAs("Department Head", "Quality Assurance");
  assert.equal(st.decideDraft("DRF-003", "return", "Define serious.").draft?.status, "Changes requested");
  assert.equal(useGrc.getState().activity[0].action, "returned");
});

test("saving a draft cannot change its status, and someone outside the department cannot save it", () => {
  const st = useGrc.getState();
  actAs("Department Head", "Finance");
  assert.equal(st.saveDraft({ ...draft("DRF-003"), title: "Changed" }).ok, false);
  assert.equal(draft("DRF-003").title, "Complaint Handling Procedure");
  actAs("Department Head", "Quality Assurance");
  assert.equal(st.saveDraft({ ...draft("DRF-003"), title: "Complaints Procedure", status: "Published" }).ok, true);
  assert.equal(draft("DRF-003").title, "Complaints Procedure");
  assert.equal(draft("DRF-003").status, "Drafting");
  assert.deepEqual(draft("DRF-003").authors?.map((a) => a.name), ["Quality Assurance Champion", "Head of Quality Assurance"]);
});

test("a draft that was never sent can be deleted by its author only; one that was sent is kept", () => {
  const st = useGrc.getState();
  actAs("Department Head", "Quality Assurance");
  assert.equal(st.removeDraft("DRF-003").ok, false);
  // DRF-002 was sent and came back: it stays on record.
  actAs("Risk / BCM Champion", "Information Technology");
  assert.equal(st.removeDraft("DRF-002").ok, false);
  assert.ok(draft("DRF-002"));
  actAs("Risk / BCM Champion", "Quality Assurance");
  assert.equal(st.removeDraft("DRF-003").ok, true);
  assert.equal(useGrc.getState().policyDrafts.some((x) => x.id === "DRF-003"), false);
});

test("an imported document sent for approval keeps its text and suggestions and comes back approved, with both versions on record", () => {
  const st = useGrc.getState();
  // POL-002 is the sample imported document (Operations).
  assert.equal(policy("POL-002").approvedOn, undefined);
  const open = forDoc("POL-002").filter((s) => s.status === "new").length;
  assert.ok(open > 0);
  actAs("Risk / BCM Champion", "Finance");
  assert.equal(st.draftFromPolicy("POL-002").ok, false);
  actAs("Risk / BCM Champion", "Operations");
  const started = st.draftFromPolicy("POL-002");
  assert.ok(started.ok);
  const id = started.draft.id;
  assert.equal(st.draftFromPolicy("POL-002").ok, false);
  assert.equal(st.submitDraft(id)?.status, "Department review");
  actAs("Department Head", "Operations");
  assert.equal(st.decideDraft(id, "approve", "").draft?.status, "Risk Specialist review");
  actAs("GRC Administrator", "Operations");
  const { published } = st.decideDraft(id, "approve", "");
  assert.equal(published?.id, "POL-002");
  const after = policy("POL-002");
  assert.equal(after.approvedBy, "Head of Operations; Amira Hassan, GRC Director");
  assert.equal(after.versions?.length, 2);
  assert.equal(after.review?.engine, "sample");
  assert.equal(forDoc("POL-002").filter((s) => s.status === "new").length, open);
  assert.equal(useGrc.getState().policies.length, 3);
});
