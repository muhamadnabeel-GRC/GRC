import assert from "node:assert/strict";
import { test } from "node:test";
import { INCIDENT_EVENTS } from "@/data/incidents";
import {
  allowed, apply, blankIncident, canSee, canSeeInvestigation, canSeeRestricted, closureGaps, evidenceProblem, filterIncidents, hseFields, incidentStats,
  incidentsCsv, isCounted, needsMe, nextActor, nextIncidentRef, reportProblems, suggestPriority, toLinkedIncident, type Actor, type Command,
} from "@/lib/incidents";
import type { IncidentEvent } from "@/types/incident";

const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const hse: Actor = { name: "Rana Saeed", title: "HSE Coordinator", role: "HSE Coordinator", dept: "Operations" };
const staff: Actor = { name: "Alex Morgan", title: "Officer · Operations", role: "Normal Staff", dept: "Operations" };
const opsHead: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const finHead: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const opsChampion: Actor = { name: "Operations Champion", title: "Risk / BCM Champion · Operations", role: "Risk / BCM Champion", dept: "Operations" };

let seq = 20;
const ctx = (now = "2026-12-10T09:00") => ({ now, nextRef: () => `INC-${String(++seq).padStart(3, "0")}` });
const run = (inc: IncidentEvent, cmd: Command, a: Actor, now?: string): IncidentEvent => {
  const r = apply(inc, cmd, a, ctx(now));
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.inc;
};
const refuse = (inc: IncidentEvent, cmd: Command, a: Actor): string => {
  const r = apply(inc, cmd, a, ctx());
  assert.equal(r.ok, false);
  return r.ok ? "" : r.error;
};

const riskReport = (): IncidentEvent => ({
  ...blankIncident("Risk", staff, "T-1", { email: "alex@demo.example", mobile: "+971 50 111 2222" }),
  title: "Refund paid to the wrong account", narrative: "A refund went to an old bank account.", location: "Head office",
  occurred: { at: "2026-12-09T10:00" }, discovered: { at: "2026-12-09T15:00" }, immediateAction: "Bank asked to recall the payment.",
  severity: "High", priority: "High",
  risk: { ...blankIncident("Risk", staff, "x", { email: "", mobile: "" }).risk, outcomeType: "Operational Loss", category: "Operational - Process", affectedActivity: "Refunds", impact: "AED 4,000 at risk.", relevance: "Bank details are not re-checked.", proposedRisk: "Refunds sent to outdated bank details" },
});
const hseReport = (): IncidentEvent => ({
  ...blankIncident("HSE", staff, "T-2", { email: "alex@demo.example", mobile: "+971 50 111 2222" }),
  title: "Trip on a loose carpet tile", narrative: "A colleague tripped near the lift.", location: "2nd floor lift lobby",
  occurred: { at: "2026-12-09T10:00" }, discovered: { at: "2026-12-09T10:00" }, immediateAction: "Tile taped down.",
  severity: "Medium", priority: "Normal",
  hse: { eventType: "Near miss", personsAffected: "", injurySummary: "", firstAid: "", propertyDamage: "", environmentalImpact: "" },
});

test("a report cannot be submitted with required fields missing, and each one is named", () => {
  const blank = blankIncident("Risk", staff, "T-0", { email: "", mobile: "" });
  const fields = reportProblems(blank).map((p) => p.field);
  for (const f of ["title", "narrative", "location", "occurred", "discovered", "severity", "reporterMobile", "outcomeType", "category", "riskLink"]) assert.ok(fields.includes(f), f);
  assert.equal(reportProblems(riskReport()).length, 0);
  assert.match(refuse(blank, { type: "submit" }, staff), /title/);
});

test("a risk report needs an existing risk or a proposed new one; an HSE report needs neither", () => {
  const r = riskReport();
  r.risk.proposedRisk = "";
  assert.ok(reportProblems(r).some((p) => p.field === "riskLink"));
  r.risk.riskId = "ERM-011";
  assert.equal(reportProblems(r).length, 0);
  assert.equal(reportProblems(hseReport()).length, 0);
});

test("dates: discovery cannot come before occurrence, and an unknown date needs a reason", () => {
  const r = riskReport();
  r.discovered = { at: "2026-12-08T09:00" };
  assert.ok(reportProblems(r).some((p) => p.field === "discovered" && /before it happened/.test(p.message)));
  r.discovered = { at: "", unknown: true };
  assert.ok(reportProblems(r).some((p) => p.field === "discovered"));
  r.discovered = { at: "", unknown: true, unknownReason: "Found during an audit; nobody recorded when." };
  assert.equal(reportProblems(r).length, 0);
});

test("priority is suggested from severity and the urgent flag; an override needs a reason", () => {
  assert.equal(suggestPriority("Critical", true), "Immediate");
  assert.equal(suggestPriority("Medium", false), "Normal");
  assert.equal(suggestPriority("Low", true), "High");
  const r = riskReport();
  r.priority = "Low";
  assert.ok(reportProblems(r).some((p) => p.field === "priority"));
  r.priorityOverride = { suggested: "High", reason: "Already contained." };
  assert.equal(reportProblems(r).length, 0);
});

test("HSE injury fields appear only when relevant, and are then required", () => {
  const r = hseReport();
  assert.deepEqual(hseFields(r), { persons: false, health: false, damage: false });
  r.hse.eventType = "Incident or accident";
  assert.equal(hseFields(r).persons, true);
  assert.ok(reportProblems(r).some((p) => p.field === "personsAffected"));
  r.hse.personsAffected = "Yes";
  assert.equal(hseFields(r).health, true);
  assert.ok(reportProblems(r).some((p) => p.field === "injurySummary"));
  r.hse.injurySummary = "Unknown";
  r.hse.firstAid = "Unknown";
  assert.equal(reportProblems(r).length, 0);
});

test("evidence is limited by type and size", () => {
  assert.equal(evidenceProblem("photo.jpg", 900), null);
  assert.match(evidenceProblem("script.exe", 10) ?? "", /only/);
  assert.match(evidenceProblem("video.mp4", 99999) ?? "", /MB or smaller/);
});

test("submission issues one reference that survives a stream correction", () => {
  const sent = run(riskReport(), { type: "submit" }, staff);
  assert.match(sent.ref ?? "", /^INC-\d+$/);
  assert.equal(sent.status, "Pending risk verification");
  assert.ok(sent.notifications.some((n) => n.to === "Risk Specialist") && sent.notifications.some((n) => n.to === "Head of Operations" && n.channels.join() === "Email"));
  const moved = run(sent, { type: "correctStream", reason: "This is a workplace injury." }, specialist);
  assert.equal(moved.ref, sent.ref);
  assert.equal(moved.stream, "HSE");
  assert.equal(moved.status, "Submitted");
  assert.ok(moved.notifications.some((n) => n.to === "HSE Coordinator"));
});

test("drafts are private to their author and are never counted", () => {
  const draft = riskReport();
  assert.equal(canSee(draft, staff), true);
  assert.equal(canSee(draft, specialist), false);
  assert.equal(isCounted(draft), false);
  assert.deepEqual([...allowed(draft, specialist)], []);
});

test("risk stream: verify, investigate, Head approves, Specialist closes; neither can close alone", () => {
  let c = run(riskReport(), { type: "submit" }, staff);
  assert.match(refuse(c, { type: "verify", owner: "Operations Champion", category: "Unsure", severity: "High", priority: "High", riskId: null, note: "" }, specialist), /category/);
  assert.match(refuse(c, { type: "verify", owner: "Operations Champion", category: "Operational - Process", severity: "High", priority: "High", riskId: null, note: "" }, staff), /cannot/);
  c = run(c, { type: "verify", owner: "Operations Champion", category: "Operational - Process", severity: "High", priority: "High", riskId: null, note: "" }, specialist);
  assert.equal(c.status, "Verified and assigned");
  assert.equal(c.ackDue, "2026-12-10T13:00"); // High priority: four hours to acknowledge
  c = run(c, { type: "acknowledge" }, opsChampion);
  assert.equal(c.status, "In progress");
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /findings/);
  c = run(c, { type: "saveInvestigation", investigation: { findings: "Refund recalled in full.", controlFindings: "No re-check of bank details.", rootCause: "Stale customer record.", lessons: "Confirm bank details before any refund.", riskReviewOutcome: "New risk proposed to the register." } }, opsChampion);
  c = run(c, { type: "requestClosure" }, opsChampion);
  assert.equal(c.status, "Closure requested");
  assert.equal(allowed(c, specialist).has("close"), false); // the Specialist cannot skip the Head
  assert.equal(allowed(c, finHead).has("approve"), false); // only the Head of the case's department
  c = run(c, { type: "approve" }, opsHead);
  assert.equal(allowed(c, opsHead).has("close"), false); // the Head cannot close alone
  c = run(c, { type: "close" }, specialist);
  assert.equal(c.status, "Closed");
  c = run(c, { type: "reopen", reason: "The same refund error happened again." }, specialist);
  assert.equal(c.status, "Reopened");
  assert.ok(allowed(c, opsChampion).has("requestClosure"));
});

test("returning, rejecting, holding and reassigning always need a reason", () => {
  const c = run(riskReport(), { type: "submit" }, staff);
  assert.match(refuse(c, { type: "returnToReporter", reason: " " }, specialist), /clarify/);
  assert.match(refuse(c, { type: "notAccepted", as: "IT request", reason: "" }, specialist), /reason/);
  const back = run(c, { type: "returnToReporter", reason: "Which account?" }, specialist);
  assert.equal(back.status, "Returned");
  assert.ok(allowed(back, staff).has("submit"));
  const again = run(back, { type: "submit" }, staff);
  assert.equal(again.status, "Pending risk verification");
  assert.equal(again.ref, c.ref);
  const v = run(again, { type: "verify", owner: "Operations Champion", category: "Operational - Process", severity: "High", priority: "High", riskId: null, note: "" }, specialist);
  assert.match(refuse(v, { type: "reassign", owner: "Head of Operations", reason: "" }, specialist), /reason/);
  assert.match(refuse(v, { type: "hold", reason: "" }, specialist), /reason/);
  const held = run(v, { type: "hold", reason: "Waiting for the bank." }, specialist);
  assert.equal(run(held, { type: "resume" }, specialist).status, "Verified and assigned");
});

test("an IT request is kept as a record but left out of incident totals", () => {
  const c = run(run(riskReport(), { type: "submit" }, staff), { type: "notAccepted", as: "IT request", reason: "Raise it with the IT service desk." }, specialist);
  assert.equal(c.status, "Not accepted");
  assert.equal(isCounted(c), false);
  assert.match(c.notifications[c.notifications.length - 1].event, /IT service desk/);
  assert.equal(incidentStats([c], "2026-12-10").itRequests, 1);
  assert.equal(incidentStats([c], "2026-12-10").events, 0);
});

test("HSE stream goes straight to the coordinator with no risk check, and only the HSE reviewer closes", () => {
  let c = run(hseReport(), { type: "submit" }, staff);
  assert.equal(c.status, "Submitted");
  assert.equal(allowed(c, specialist).has("verify"), false);
  assert.equal(c.notifications.some((n) => n.to === "Head of Operations"), false);
  c = run(c, { type: "triage", owner: "Operations Champion", severity: "Medium", priority: "Normal" }, hse);
  c = run(c, { type: "acknowledge" }, opsChampion);
  assert.equal(c.status, "Assigned and acknowledged");
  c = run(c, { type: "saveAction", action: { ref: "", type: "Corrective Action", title: "Replace the carpet tile", details: "", owner: "Operations Champion", due: "2026-12-20", status: "Open", progress: 0, blocker: "", evidence: "", critical: true } }, opsChampion);
  assert.equal(c.status, "Investigation and actions");
  assert.equal(c.actions[0].ref, `${c.ref}-A1`);
  c = run(c, { type: "saveInvestigation", investigation: { findings: "Tile adhesive had failed.", controlFindings: "", rootCause: "No floor inspection.", lessons: "Add floors to the monthly walk-round.", riskReviewOutcome: "" } }, opsChampion);
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /Critical action/);
  assert.match(refuse(c, { type: "saveAction", action: { ...c.actions[0], status: "Completed with evidence", progress: 100 } }, opsChampion), /evidence/);
  c = run(c, { type: "acceptAction", ref: c.actions[0].ref, reason: "Area cordoned off until the tile arrives." }, hse);
  c = run(c, { type: "requestClosure" }, opsChampion);
  assert.equal(c.status, "HSE review");
  assert.equal(allowed(c, opsHead).has("close"), false);
  assert.equal(allowed(c, specialist).has("close"), false);
  assert.equal(run(c, { type: "close" }, hse).status, "Closed");
});

test("a linked risk review is a task under the same reference: no second event, independent closure", () => {
  let c = run(hseReport(), { type: "submit" }, staff);
  c = run(c, { type: "triage", owner: "Operations Champion", severity: "Medium", priority: "Normal" }, hse);
  c = run(c, { type: "requestRiskReview", reason: "Fourth trip this year." }, hse);
  assert.equal(c.riskReview?.status, "Requested");
  const stats = incidentStats([c], "2026-12-10");
  assert.equal(stats.events, 1);
  assert.equal(stats.linkedReviews, 1);
  const reviewed = run(run(c, { type: "startRiskReview" }, specialist), { type: "completeRiskReview", outcome: "Linked to the facilities risk.", riskId: "ERM-005" }, specialist);
  assert.equal(reviewed.riskReview?.status, "Completed with outcome");
  assert.equal(reviewed.status, c.status); // completing the review does not move the case
  assert.equal(toLinkedIncident(reviewed).risk, "ERM-005");
});

test("health details are for HSE roles; investigation notes are hidden from the reporter", () => {
  const injury = INCIDENT_EVENTS.find((x) => x.ref === "INC-016")!;
  assert.equal(canSee(injury, specialist), true);
  assert.equal(canSeeRestricted(injury, specialist), false);
  assert.equal(canSeeRestricted(injury, hse), true);
  assert.equal(canSeeInvestigation(injury, { ...staff, name: injury.reporter }), false);
  assert.equal(canSeeInvestigation(injury, opsChampion), true);
  assert.equal(incidentsCsv([injury]).includes("palm"), false);
  const risk = INCIDENT_EVENTS.find((x) => x.ref === "INC-013")!;
  assert.equal(canSee(risk, finHead), false);
  assert.equal(canSee(risk, hse), false);
});

test("totals count each accepted event once and never treat an unknown loss as zero", () => {
  const s = incidentStats(INCIDENT_EVENTS, "2026-12-10");
  assert.equal(s.events, 7); // 4 risk + 3 HSE; the draft, the pending, the returned and the IT request are left out
  assert.equal(s.pending, 2);
  assert.equal(s.itRequests, 1);
  assert.equal(s.linkedReviews, 1);
  assert.equal(s.knownLoss, 22000);
  assert.equal(s.unknownLoss, 1);
  assert.ok(s.overdueActions >= 2);
  assert.equal(Object.values(s.bySeverity).reduce((a, b) => a + b, 0), s.events);
});

test("filters respect permissions, and the queue shows what waits for me", () => {
  assert.ok(filterIncidents(INCIDENT_EVENTS, {}, staff).every((x) => x.reporter === staff.name));
  assert.ok(filterIncidents(INCIDENT_EVENTS, { stream: "HSE" }, hse).length >= 3);
  const mine = filterIncidents(INCIDENT_EVENTS, { mine: true }, specialist).map((x) => x.ref);
  assert.deepEqual(mine.sort(), ["INC-016", "INC-018"]); // one report to verify, one linked risk review to start
  assert.equal(needsMe(INCIDENT_EVENTS.find((x) => x.ref === "INC-014")!, { ...opsHead, name: "Head of Information Technology", dept: "Information Technology" }), true);
  assert.equal(filterIncidents(INCIDENT_EVENTS, { q: "phishing" }, specialist).length, 1);
});

test("references are never reused", () => {
  assert.equal(nextIncidentRef(INCIDENT_EVENTS), "INC-021");
  assert.equal(closureGaps(INCIDENT_EVENTS.find((x) => x.ref === "INC-014")!).length, 0);
});

test("each open case names the demo role it is waiting for; once assigned, triage no longer waits for the coordinator", () => {
  const byRef = (ref: string) => INCIDENT_EVENTS.find((x) => x.ref === ref)!;
  assert.deepEqual(nextActor(byRef("INC-018")), { role: "GRC Administrator", dept: "Operations", label: "the Risk Specialist" });
  assert.equal(nextActor(byRef("INC-019"))?.role, "HSE Coordinator");
  assert.deepEqual(nextActor(byRef("INC-014")), { role: "Department Head", dept: "Information Technology", label: "the Head of Information Technology" });
  assert.deepEqual(nextActor(byRef("INC-013")), { role: "Risk / BCM Champion", dept: "Operations", label: "Operations Champion" });
  assert.equal(nextActor(byRef("INC-020"))?.role, "Normal Staff"); // returned to its reporter
  assert.equal(nextActor(byRef("INC-012")), null); // closed: nobody

  const triaged = apply(byRef("INC-019"), { type: "triage", owner: "Finance Champion", severity: "High", priority: "High" }, hse, ctx());
  assert.ok(triaged.ok);
  if (triaged.ok) {
    assert.equal(needsMe(byRef("INC-019"), hse), true);
    assert.equal(needsMe(triaged.inc, hse), false);
    assert.equal(nextActor(triaged.inc)?.label, "Finance Champion");
  }
});
