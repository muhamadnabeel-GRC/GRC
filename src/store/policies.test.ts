import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { PolicyReviewResult, ReviewRisk } from "@/lib/policyReview";
import { useGrc } from "./grc";

const risk = (title: string): ReviewRisk => ({ title, cause: "c", event: "e", impact: "i", category: "Operational - Process", tier: 2, dept: "Finance", source: "s", why: "w" });
const result = (...titles: string[]): PolicyReviewResult => ({ summary: "sum", gaps: [], risks: titles.map(risk) });
const forDoc = (id: string) => useGrc.getState().policySuggestions.filter((s) => s.docId === id);

beforeEach(() => useGrc.getState().resetDemo());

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

test("removing a document drops its open suggestions but keeps the record of accepted ones", () => {
  const st = useGrc.getState();
  const [first] = forDoc("POL-001");
  st.setSuggestionStatus(first.id, "added", "ERM-050");
  st.removePolicy("POL-001");
  assert.equal(useGrc.getState().policies.some((d) => d.id === "POL-001"), false);
  assert.deepEqual(forDoc("POL-001").map((s) => s.id), [first.id]);
});

test("final approval publishes the draft to the library and closes it", () => {
  const st = useGrc.getState();
  const before = st.policies.length;
  // DRF-001 is an organization-wide sample waiting for final approval; the default user is the GRC administrator.
  const { draft, published } = st.decideDraft("DRF-001", "approve", "");
  assert.equal(draft?.status, "Published");
  assert.equal(published?.title, "Business Continuity Policy");
  assert.equal(draft?.publishedId, published?.id);
  assert.equal(useGrc.getState().policies.length, before + 1);
  assert.equal(useGrc.getState().policies[0].approvedBy, "Amira Hassan, GRC Director");
});

test("a draft with open points cannot be sent; once settled it follows the approval route", () => {
  const st = useGrc.getState();
  assert.equal(st.submitDraft("DRF-003")?.status, "Drafting");
  const d = useGrc.getState().policyDrafts.find((x) => x.id === "DRF-003")!;
  st.saveDraft({ ...d, checks: d.checks.map((c) => ({ ...c, done: true })) });
  assert.equal(st.submitDraft("DRF-003")?.status, "Department review");
  assert.equal(st.decideDraft("DRF-003", "return", "Define serious.").draft?.status, "Changes requested");
});
