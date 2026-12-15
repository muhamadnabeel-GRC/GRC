import assert from "node:assert/strict";
import { test } from "node:test";
import { ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyRiskSuggestion } from "@/types/domain";
import {
  DOC_STATE_TEXT, addYears, canImport, closeSuggestions, defaultReviewDate, docHistory, docState, importDoc, importRefusal, isCurrent, nextReviewDate, ownsDoc, retireDoc, reviewStatus, signature, versionsOf,
  type Actor, type ImportInput,
} from "./policyLibrary";

const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Management Committee", role: "Risk Committee", dept: "GRC" };
const finHead: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const finChampion: Actor = { name: "Finance Champion", title: "Risk / BCM Champion · Finance", role: "Risk / BCM Champion", dept: "Finance" };
const staff: Actor = { name: "Alex Morgan", title: "Officer · Finance", role: "Normal Staff", dept: "Finance" };
const hse: Actor = { name: "Rana Saeed", title: "HSE Coordinator", role: "HSE Coordinator", dept: "Operations" };
const NOW = "2026-12-15T09:30";
const TEXT = "This procedure sets out how petty cash is requested, approved, paid out and reconciled each month by the Finance team.";

const input = (over: Partial<ImportInput> = {}): ImportInput => ({ title: "Petty Cash Procedure", type: "Procedure", dept: "Finance", owner: "Head of Finance", version: "1.2", reviewDate: "", text: TEXT, fileName: "petty-cash.docx", ...over });
const doc = (over: Partial<PolicyDoc> = {}): PolicyDoc => ({ id: "POL-001", title: "Expenses Policy", type: "Policy", dept: "Finance", owner: "Head of Finance", version: "1.0", reviewDate: "", text: TEXT, chars: TEXT.length, added: "2026-01-10", ...over });

test("the Risk Specialist, a Department Head and a Champion can import for their own department; staff cannot", () => {
  assert.equal(canImport(specialist, "Finance"), true);
  assert.equal(canImport(specialist, ORG_WIDE), true);
  assert.equal(canImport(finHead, "Finance"), true);
  assert.equal(canImport(finChampion, "Finance"), true);
  // Refused: another department, a document for everyone, and people who do not prepare the department's documents.
  assert.equal(canImport(finHead, "Operations"), false);
  assert.equal(canImport(finChampion, ORG_WIDE), false);
  assert.equal(canImport(staff, "Finance"), false);
  assert.equal(canImport(hse, "Operations"), false);
  assert.equal(canImport(committee, ORG_WIDE), false);
  assert.match(importRefusal(staff) ?? "", /Only the Risk Specialist, a Department Head or a department's Champion/);
  assert.match(importRefusal(finHead, "Operations") ?? "", /Finance only/);
  assert.equal(importDoc(input(), [], staff, NOW).ok, false);
  assert.equal(importDoc(input({ dept: "Operations" }), [], finChampion, NOW).ok, false);
});

test("an imported document is marked as not approved in this system, with who imported it and when", () => {
  const res = importDoc(input(), [{ id: "POL-003" }], finChampion, NOW);
  assert.ok(res.ok);
  const d = res.doc;
  assert.equal(d.id, "POL-004");
  assert.equal(docState(d), "Imported");
  assert.equal(DOC_STATE_TEXT[docState(d)], "Imported: not approved in this system");
  assert.equal(d.approvedOn, undefined);
  assert.equal(d.importedBy, "Finance Champion, Risk / BCM Champion · Finance");
  assert.equal(d.importedOn, "2026-12-15");
  assert.equal(d.history?.[0].action, "Imported as an existing document");
  assert.equal(d.history?.[0].by, "Finance Champion");
  assert.equal(d.versions?.[0].approvedBy, "Not approved in this system (imported)");
  // No date given: a procedure is reviewed in one year, a policy in two.
  assert.equal(d.reviewDate, "2027-12-15");
  const policy = importDoc(input({ type: "Policy" }), [], specialist, NOW);
  assert.equal(policy.ok && policy.doc.reviewDate, "2028-12-15");
  const own = importDoc(input({ reviewDate: "2027-03-31" }), [], finHead, NOW);
  assert.equal(own.ok && own.doc.reviewDate, "2027-03-31");
  // A title and enough text are needed.
  assert.equal(importDoc(input({ title: " " }), [], finHead, NOW).ok, false);
  assert.equal(importDoc(input({ text: "Too short." }), [], finHead, NOW).ok, false);
});

test("only the Risk Specialist can retire a document, and a reason is required", () => {
  const p = doc({ approvedOn: "2026-01-10", approvedBy: "Amira Hassan, GRC Director" });
  // Refused: anyone else, and no reason.
  for (const who of [finHead, finChampion, committee, staff]) {
    const res = retireDoc(p, who, "No longer needed.", NOW);
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.error, /Only the Risk Specialist/);
  }
  const noReason = retireDoc(p, specialist, "   ", NOW);
  assert.equal(noReason.ok, false);
  assert.match(noReason.ok ? "" : noReason.error, /Say why/);
  // Allowed: the document stays, with who retired it, when and why.
  const res = retireDoc(p, specialist, "Replaced by the Travel and Expenses Policy.", NOW);
  assert.ok(res.ok);
  assert.deepEqual(res.doc.retired, { by: "Amira Hassan", role: "GRC Director", on: "2026-12-15", reason: "Replaced by the Travel and Expenses Policy." });
  assert.equal(res.doc.text, p.text);
  assert.equal(docState(res.doc), "Retired");
  assert.equal(isCurrent(res.doc), false);
  assert.equal(isCurrent(p), true);
  const last = res.doc.history?.at(-1);
  assert.equal(last?.action, "Retired");
  assert.equal(last?.from, "Approved");
  assert.equal(last?.reason, "Replaced by the Travel and Expenses Policy.");
  // It cannot be retired twice, and it has no review any more.
  assert.equal(retireDoc(res.doc, specialist, "Again.", NOW).ok, false);
  assert.equal(reviewStatus(res.doc, "2030-01-01").state, "none");
});

test("retiring closes the document's open risk suggestions and keeps those already turned into risks", () => {
  const s = (id: string, docId: string, status: PolicyRiskSuggestion["status"]): PolicyRiskSuggestion => ({ id, docId, dept: "Finance", title: id, cause: "c", event: "e", impact: "i", category: "Operational - Process", tier: 2, source: "s", why: "w", status, ...(status === "added" ? { riskId: "ERM-050" } : {}) });
  const after = closeSuggestions("POL-001", [s("a", "POL-001", "new"), s("b", "POL-001", "added"), s("c", "POL-002", "new")]);
  assert.deepEqual(after.map((x) => x.status), ["dismissed", "added", "new"]);
  assert.equal(after[1].riskId, "ERM-050");
});

test("review dates: two years for a policy, one for a procedure, unless the document sets its own", () => {
  assert.equal(defaultReviewDate("Policy", "2026-03-09"), "2028-03-09");
  assert.equal(defaultReviewDate("Procedure", "2026-03-09T10:00"), "2027-03-09");
  assert.equal(addYears("2024-02-29", 1), "2025-02-28");
  // The document's own date wins; without one the interval runs from approval, else from when it was brought in.
  assert.equal(nextReviewDate(doc({ reviewDate: "2027-06-30", approvedOn: "2026-01-10" })), "2027-06-30");
  assert.equal(nextReviewDate(doc({ approvedOn: "2026-02-01" })), "2028-02-01");
  assert.equal(nextReviewDate(doc({ type: "Procedure", importedOn: "2026-04-18" })), "2027-04-18");
  assert.equal(nextReviewDate(doc({ type: "Procedure" })), "2027-01-10");
});

test("review due and review overdue are worked out from the date, never stored", () => {
  const p = doc({ reviewDate: "2026-12-31" });
  assert.deepEqual(reviewStatus(p, "2026-12-15"), { date: "2026-12-31", days: 16, state: "due", label: "review due in 16 days" });
  assert.deepEqual(reviewStatus(p, "2026-12-30"), { date: "2026-12-31", days: 1, state: "due", label: "review due in 1 day" });
  assert.equal(reviewStatus(p, "2026-12-31").label, "review due today");
  assert.deepEqual(reviewStatus(p, "2027-01-15"), { date: "2026-12-31", days: -15, state: "overdue", label: "review overdue by 15 days" });
  assert.equal(reviewStatus(p, "2027-01-01").label, "review overdue by 1 day");
  // More than 60 days ahead is not yet due.
  assert.equal(reviewStatus(p, "2026-10-01").state, "ok");
  assert.equal(reviewStatus(p, "2026-11-01").state, "due");
  assert.equal("overdue" in p, false);
});

test("a review falls to the named owner, or to the department head when no owner is named", () => {
  assert.equal(ownsDoc(doc(), finHead), true);
  assert.equal(ownsDoc(doc(), finChampion), false);
  assert.equal(ownsDoc(doc({ owner: "amira hassan" }), specialist), true);
  assert.equal(ownsDoc(doc({ owner: "To be assigned" }), finHead), true);
  assert.equal(ownsDoc(doc({ owner: "To be assigned" }), specialist), false);
  assert.equal(ownsDoc(doc({ owner: "", dept: ORG_WIDE }), specialist), true);
});

test("documents saved before history and versions were kept still read", () => {
  const old = doc({ approvedOn: "2026-02-01", approvedBy: "Amira Hassan, GRC Director" });
  assert.deepEqual(versionsOf(old), [{ version: "1.0", date: "2026-02-01", approvedBy: "Amira Hassan, GRC Director", summary: "Approved version" }]);
  assert.deepEqual(docHistory(old).map((h) => h.action), ["Added to the library, before change history was kept", "Version 1.0 approved and published"]);
  // A document added the old way was never approved here, so it reads as imported.
  const added = doc();
  assert.equal(docState(added), "Imported");
  assert.equal(versionsOf(added)[0].approvedBy, "Not approved in this system (imported)");
  assert.equal(docHistory(added).length, 1);
  assert.equal(signature("Head of Finance", "Head of Finance"), "Head of Finance");
  assert.equal(signature("Amira Hassan", "GRC Director"), "Amira Hassan, GRC Director");
});
