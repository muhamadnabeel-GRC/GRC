import assert from "node:assert/strict";
import { test } from "node:test";
import { INCIDENT_EVENTS } from "@/data/incidents";
import {
  ackState, allowed, apply, blankIncident, canSee, canSeeEvidence, canSeeInvestigation, canSeeRestricted, caseProgress, closedLabel, closureGaps, closureRoute, evidenceProblem,
  filterIncidents, followUpActions, hseFields, incidentStats, incidentsCsv, isCounted, myOpenActions, needsMe, nextActor, nextIncidentRef, rcaRequired, reportProblems, reportState,
  reporterSave, responseLead, riskHandOff, suggestPriority, toChangeEntries, toLinkedIncident, waitingFor, withRaisedRisk, type Actor, type Command,
} from "@/lib/incidents";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { IncidentAction, IncidentEvent, Investigation } from "@/types/incident";

const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const hse: Actor = { name: "Rana Saeed", title: "HSE Coordinator", role: "HSE Coordinator", dept: "Operations" };
const staff: Actor = { name: "Alex Morgan", title: "Officer · Operations", role: "Normal Staff", dept: "Operations" };
const opsHead: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const finHead: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const opsChampion: Actor = { name: "Operations Champion", title: "Risk / BCM Champion · Operations", role: "Risk / BCM Champion", dept: "Operations" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Management Committee", role: "Risk Committee", dept: "GRC" };

let seq = 20;
const ctx = (now = "2026-12-10T09:00") => ({ now, nextRef: () => `INC-${String(++seq).padStart(3, "0")}` });
const run = (inc: IncidentEvent, cmd: Command, a: Actor, now?: string): IncidentEvent => {
  const r = apply(inc, cmd, a, ctx(now));
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.inc;
};
const refuse = (inc: IncidentEvent, cmd: Command, a: Actor, now?: string): string => {
  const r = apply(inc, cmd, a, ctx(now));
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
  assert.ok(sent.notifications.some((n) => n.to === "Risk Specialist") && sent.notifications.some((n) => n.to === "Head of Operations" && n.channels.join() === "Portal"));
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
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /Send the incident report and root cause/); // a loss of high severity: the root cause is reviewed first
  c = run(c, { type: "submitRca" }, opsChampion);
  c = run(c, { type: "reviewRca", approve: true, reason: "" }, specialist);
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

/* ─────────────────────────── Workflow audit: bypasses closed, framework rules added ─────────────────────────── */

const findings = (over: Partial<Investigation> = {}): Investigation => ({ findings: "Refund recalled in full.", controlFindings: "No re-check of bank details.", rootCause: "Stale customer record.", lessons: "Confirm bank details before any refund.", riskReviewOutcome: "No change to the rating.", ...over });
const verifyCmd = (over: Partial<Extract<Command, { type: "verify" }>> = {}): Command => ({ type: "verify", owner: "Operations Champion", category: "Operational - Process", severity: "High", priority: "High", riskId: null, note: "", ...over });
const action = (over: Partial<IncidentAction> = {}): IncidentAction => ({ ref: "", type: "Corrective Action", title: "Replace the carpet tile", details: "", owner: "Operations Champion", due: "2026-12-20", status: "Open", progress: 0, blocker: "", evidence: "", critical: false, ...over });
const last = (c: IncidentEvent) => c.history[c.history.length - 1];

/** A verified Risk case that its owner has acknowledged. */
const riskCase = (owner: Actor = opsChampion, over: Partial<Extract<Command, { type: "verify" }>> = {}): IncidentEvent => {
  const c = run(run(riskReport(), { type: "submit" }, staff), verifyCmd({ owner: owner.name, ...over }), specialist);
  return run(c, { type: "acknowledge" }, owner);
};
/** A triaged HSE case that its investigator has acknowledged. */
const hseCase = (owner: Actor = opsChampion): IncidentEvent => {
  const c = run(run(hseReport(), { type: "submit" }, staff), { type: "triage", owner: owner.name, severity: "Medium", priority: "Normal" }, hse);
  return run(c, { type: "acknowledge" }, owner);
};
/** A Risk case with findings recorded, the report approved and closure requested. */
const riskAtClosure = (owner: Actor, reviewer: Actor, over: Partial<Extract<Command, { type: "verify" }>> = {}): IncidentEvent => {
  let c = riskCase(owner, over);
  c = run(c, { type: "saveInvestigation", investigation: findings() }, owner);
  c = run(c, { type: "submitRca" }, owner);
  c = run(c, { type: "reviewRca", approve: true, reason: "" }, reviewer);
  return run(c, { type: "requestClosure" }, owner);
};

test("1. an action owner updates only the status, note and evidence of their own action; the rest belongs to the people who manage the case", () => {
  let c = hseCase();
  c = run(c, { type: "saveAction", action: action({ title: "Inspect the lobby floor", owner: "Head of Operations", critical: true }) }, opsChampion);
  c = run(c, { type: "saveAction", action: action({ title: "Order spare tiles", owner: "Operations Champion" }) }, opsChampion);
  const [a1, a2] = c.actions;

  // Allowed: the action owner reports progress on their own action.
  const worked = run(c, { type: "saveAction", action: { ...a1, status: "In progress", progress: 40, note: "Contractor booked for Monday." } }, opsHead);
  assert.equal(worked.actions[0].status, "In progress");
  assert.equal(worked.actions[0].note, "Contractor booked for Monday.");
  assert.deepEqual(last(worked).changes?.map((x) => x.field), ["Status", "Progress", "Progress note"]);

  // Refused: the action owner changes the critical flag, the type, the owner, the due date or the description.
  for (const patch of [{ critical: false }, { type: "Preventive Action" as const }, { owner: "Finance Champion" }, { due: "2027-06-30" }, { title: "Something easier" }]) {
    assert.match(refuse(c, { type: "saveAction", action: { ...a1, ...patch }, reason: "Easier for me." }, opsHead), /Only the investigator or the HSE Coordinator can change/);
  }
  // Refused: someone else's action, and an acceptance written in through the form.
  assert.match(refuse(c, { type: "saveAction", action: { ...a2, status: "In progress" } }, opsHead), /assigned to you/);
  const forged = run(c, { type: "saveAction", action: { ...a1, status: "In progress", acceptance: { by: "Head of Operations", at: "2026-12-10T09:00", reason: "Fine." } } }, opsHead);
  assert.equal(forged.actions[0].acceptance, undefined);

  // The investigator and the HSE Coordinator may change them, but the critical flag, the type and the due date need a reason…
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, due: "2027-01-15" } }, opsChampion), /reason for changing the due date/);
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, critical: false, type: "Preventive Action" } }, hse), /reason for changing the type and critical flag/);
  // …and the change is written to the history with the values before and after.
  const moved = run(c, { type: "saveAction", action: { ...a1, due: "2027-01-15", critical: false }, reason: "Contractor is not available before January." }, hse);
  assert.equal(moved.actions[0].due, "2027-01-15");
  assert.equal(last(moved).reason, "Contractor is not available before January.");
  assert.deepEqual(last(moved).changes, [{ field: "Due date", before: "2026-12-20", after: "2027-01-15" }, { field: "Critical", before: "Yes", after: "No" }]);
  // The owner of the action can be changed by the investigator without a reason, and it is still recorded.
  const handed = run(c, { type: "saveAction", action: { ...a2, owner: "Finance Champion" } }, opsChampion);
  assert.deepEqual(last(handed).changes, [{ field: "Owner", before: "Operations Champion", after: "Finance Champion" }]);
  // Only the people who manage the case add actions.
  assert.match(refuse(c, { type: "saveAction", action: action({ title: "My own idea", owner: "Head of Operations" }) }, opsHead), /Only the investigator or the HSE Coordinator can add/);
});

test("2. any done status needs evidence, and an action is closed by the stream's team, not by its own owner", () => {
  let c = hseCase();
  c = run(c, { type: "saveAction", action: action() }, opsChampion);
  const a1 = c.actions[0];
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, status: "Completed with evidence" } }, opsChampion), /evidence/);
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, status: "Closed" } }, hse), /evidence/);
  // The owner completes it with evidence, but cannot close it; the HSE Coordinator checks it and closes it.
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, status: "Closed", evidence: "Photo of the new tile." } }, opsChampion), /Only the HSE Coordinator can close an action/);
  c = run(c, { type: "saveAction", action: { ...a1, status: "Completed with evidence", evidence: "Photo of the new tile." } }, opsChampion);
  assert.equal(c.actions[0].progress, 100);
  c = run(c, { type: "saveAction", action: { ...c.actions[0], status: "Closed" } }, hse, "2026-12-11T10:00");
  assert.deepEqual(c.actions[0].verified, { by: "Rana Saeed", at: "2026-12-11T10:00" });
  // A done action saved without evidence by an earlier version still blocks closure.
  const legacy: IncidentEvent = { ...c, actions: [{ ...c.actions[0], evidence: "" }] };
  assert.ok(closureGaps(legacy).some((g) => /marked done without evidence/.test(g)));
});

test("3. a case can close with follow-up actions open; their owners can still finish them, and the case says so", () => {
  let c = hseCase();
  c = run(c, { type: "saveAction", action: action({ type: "Preventive Action", title: "Add floors to the monthly walk-round", owner: "Head of Operations", due: "2027-02-28" }) }, opsChampion);
  c = run(c, { type: "saveInvestigation", investigation: findings() }, opsChampion);
  c = run(c, { type: "requestClosure" }, opsChampion);
  c = run(c, { type: "close" }, hse);
  assert.equal(c.status, "Closed");
  assert.equal(closedLabel(c), "Closed with 1 follow-up action open");
  assert.equal(last(c).action, "Evidence verified and case closed with 1 follow-up action open");
  assert.match(waitingFor(c), /1 follow-up action is still open with Head of Operations/);
  assert.equal(myOpenActions(c, opsHead).length, 1);
  assert.equal(needsMe(c, opsHead), false); // the case itself waits for nobody

  const a1 = c.actions[0];
  // Refused after closure: changing the action itself, adding one, touching someone else's, completing without evidence.
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, due: "2028-01-01" }, reason: "Later." }, opsHead), /case is closed, so only the status, progress note and evidence/);
  assert.match(refuse(c, { type: "saveAction", action: action({ title: "One more" }) }, hse), /Reopen the case first/);
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, status: "In progress" } }, opsChampion), /cannot do this/);
  assert.match(refuse(c, { type: "saveAction", action: { ...a1, status: "Completed with evidence" } }, opsHead), /evidence/);
  // Allowed: the owner finishes the follow-up action; the case then reads simply "Closed".
  const done = run(c, { type: "saveAction", action: { ...a1, status: "Completed with evidence", evidence: "Walk-round checklist, January." } }, opsHead);
  assert.equal(done.status, "Closed");
  assert.equal(last(done).action, `Follow-up action ${a1.ref} updated after closure`);
  assert.equal(followUpActions(done).length, 0);
  assert.equal(closedLabel(done), "Closed");
  assert.equal(allowed(done, opsHead).has("saveAction"), false);
});

test("4. two-person rule: whoever investigated a case cannot approve its closure, and the decision passes to someone else", () => {
  // The usual route: the Head approves, the Risk Specialist closes.
  assert.deepEqual(closureRoute(riskCase()), { headStep: true, closer: "Risk Specialist", why: "" });

  // The Risk Specialist investigated: the closure goes to the Head of the case's department.
  const amira = specialist;
  let c = riskCase(amira);
  c = run(c, { type: "saveInvestigation", investigation: findings() }, amira);
  c = run(c, { type: "submitRca" }, amira);
  assert.match(refuse(c, { type: "reviewRca", approve: true, reason: "" }, amira), /You investigated this case, so you cannot approve your own root cause\. The Head of Operations decides instead/);
  c = run(c, { type: "reviewRca", approve: true, reason: "" }, opsHead);
  c = run(c, { type: "requestClosure" }, amira);
  assert.equal(closureRoute(c).closer, "Department Head");
  assert.match(waitingFor(c), /^The Head of Operations, to check the work and close the case/);
  assert.equal(nextActor(c)?.role, "Department Head");
  assert.match(refuse(c, { type: "close" }, amira), /You investigated this case, so you cannot approve its closure\. The Head of Operations decides instead/);
  assert.equal(needsMe(c, amira), false);
  assert.equal(needsMe(c, opsHead), true);
  assert.equal(run(c, { type: "close" }, opsHead).status, "Closed");

  // The same, at Critical severity: the Head approves and the Risk Committee takes the final decision.
  let k = riskAtClosure(amira, committee, { severity: "Critical", priority: "Immediate" });
  assert.deepEqual([closureRoute(k).headStep, closureRoute(k).closer], [true, "Risk Committee"]);
  assert.equal(canSee(k, committee), true);
  assert.equal(allowed(k, committee).has("close"), false); // not before the Head
  k = run(k, { type: "approve" }, opsHead);
  assert.equal(allowed(k, opsHead).has("close"), false);
  assert.match(refuse(k, { type: "close" }, amira), /The Risk Committee decides instead/);
  assert.equal(nextActor(k)?.role, "Risk Committee");
  assert.equal(run(k, { type: "close" }, committee).status, "Closed");

  // The Department Head investigated: the Head cannot approve, so the Risk Specialist checks and closes.
  const h = riskAtClosure(opsHead, specialist);
  assert.deepEqual([closureRoute(h).headStep, closureRoute(h).closer], [false, "Risk Specialist"]);
  assert.match(refuse(h, { type: "approve" }, opsHead), /You investigated this case, so you cannot approve its closure\. The Risk Specialist decides instead/);
  assert.equal(run(h, { type: "close" }, specialist).status, "Closed");

  // HSE stream: the HSE Coordinator investigated, so the Head of the department closes.
  let e = hseCase(hse);
  e = run(e, { type: "saveInvestigation", investigation: findings() }, hse);
  e = run(e, { type: "requestClosure" }, hse);
  assert.match(refuse(e, { type: "close" }, hse), /You investigated this case/);
  assert.equal(canSeeInvestigation(e, opsHead), true);
  assert.equal(run(e, { type: "close" }, opsHead).status, "Closed");
  // The Committee does not see ordinary cases.
  assert.equal(canSee(riskCase(), committee), false);
});

test("5. severity, priority and outcome type change after triage only with a reason, and the history keeps before and after", () => {
  const c = riskCase();
  assert.match(refuse(c, { type: "reclassify", severity: "Medium", priority: "High", reason: " " }, specialist), /reason/);
  assert.match(refuse(c, { type: "reclassify", severity: "Medium", priority: "High", reason: "Lower." }, opsChampion), /cannot do this/); // the investigator cannot reclassify their own case
  assert.match(refuse(c, { type: "reclassify", severity: "High", priority: "High", reason: "No change." }, specialist), /Nothing was changed/);
  const down = run(c, { type: "reclassify", severity: "Medium", priority: "Normal", reason: "The refund was recalled in full within the hour." }, specialist);
  assert.equal(down.severity, "Medium");
  assert.equal(last(down).action, "Severity and response priority changed");
  assert.equal(last(down).reason, "The refund was recalled in full within the hour.");
  assert.deepEqual(last(down).changes, [{ field: "Severity", before: "High", after: "Medium" }, { field: "Response priority", before: "High", after: "Normal" }]);
  const one = run(c, { type: "reclassify", severity: "Critical", priority: "High", reason: "A second account was affected." }, specialist);
  assert.deepEqual([last(one).before, last(one).after], ["High", "Critical"]);

  // HSE: once an investigator is assigned, triage cannot be run again to change the severity quietly.
  const t = run(run(hseReport(), { type: "submit" }, staff), { type: "triage", owner: "Operations Champion", severity: "Medium", priority: "Normal" }, hse);
  assert.match(refuse(t, { type: "triage", owner: "Operations Champion", severity: "Low", priority: "Low" }, hse), /cannot do this/);
  assert.equal(run(t, { type: "reclassify", severity: "Low", priority: "Low", reason: "The tile was only scuffed." }, hse).severity, "Low");
  // The severity confirmed at triage is recorded against what the reporter chose.
  const v = run(run(riskReport(), { type: "submit" }, staff), verifyCmd({ severity: "Medium", priority: "Normal" }), specialist);
  assert.ok(last(v).changes?.some((x) => x.field === "Severity" && x.before === "High" && x.after === "Medium"));
});

test("6. notices are in-app only: none claims to have been delivered by email or to a phone", () => {
  const c = riskAtClosure(opsChampion, specialist);
  assert.ok(c.notifications.length >= 6);
  for (const n of [...c.notifications, ...INCIDENT_EVENTS.flatMap((x) => x.notifications)]) {
    assert.equal(n.delivery, "Shown in the portal");
    assert.deepEqual(n.channels, ["Portal"]);
  }
});

test("7. near misses are counted apart from incidents", () => {
  const s = incidentStats(INCIDENT_EVENTS, "2026-12-10");
  assert.equal(s.nearMisses, 2); // one Risk near miss and one HSE near miss
  assert.equal(s.incidents, 5);
  assert.equal(s.incidents + s.nearMisses, s.events);
  assert.deepEqual(s.nearMissByStream, { Risk: 1, HSE: 1 });
  assert.equal(Object.keys(s.byType).some((k) => /near miss/i.test(k)), false);
  assert.equal(Object.values(s.byType).reduce((a, b) => a + b, 0), s.incidents);
  assert.equal(s.closedWithFollowUps, 1);
  assert.equal(s.lateReports, 2); // one not sent, one sent late
});

test("8. only the reporter's own draft or returned report can be saved outside the workflow, and only its answers", () => {
  const draft = riskReport();
  assert.equal(reporterSave(undefined, draft, staff)?.title, draft.title);
  assert.equal(reporterSave(undefined, { ...draft, status: "Closed", ref: "INC-999" }, staff), null);
  assert.equal(reporterSave(undefined, draft, opsHead), null);
  const sent = run(draft, { type: "submit" }, staff);
  assert.equal(reporterSave(sent, { ...sent, status: "Closed", severity: "Low" }, staff), null); // a submitted case is changed through commands only
  const back = run(sent, { type: "returnToReporter", reason: "Which account?" }, specialist);
  assert.equal(reporterSave(back, { ...back, narrative: "Changed." }, specialist), null);
  const edited = reporterSave(back, { ...back, narrative: "It was the old savings account.", status: "Closed", owner: "Alex Morgan", history: [] }, staff)!;
  assert.equal(edited.narrative, "It was the old savings account.");
  assert.deepEqual([edited.status, edited.owner, edited.history.length], ["Returned", null, back.history.length]);
});

test("9. a restricted file stays restricted when the case moves to the other stream", () => {
  let c = run(hseReport(), { type: "submit" }, staff);
  c = { ...c, evidence: [{ name: "floor.jpg", sizeKb: 300, by: "Alex Morgan", at: "2026-12-09T10:30" }, { name: "first-aid-record.pdf", sizeKb: 140, by: "Rana Saeed", at: "2026-12-09T12:00", restricted: true }] };
  const [open, secret] = c.evidence;
  assert.equal(canSeeEvidence(c, secret, specialist), false);
  const moved = run(c, { type: "correctStream", reason: "This is a control failure, not a safety event." }, hse);
  assert.equal(moved.stream, "Risk");
  assert.equal(canSeeRestricted(moved, specialist), false); // it used to open up as soon as the stream was Risk
  assert.equal(canSeeEvidence(moved, secret, specialist), false);
  assert.equal(canSeeEvidence(moved, secret, opsHead), false);
  assert.equal(canSeeEvidence(moved, open, specialist), true);
  assert.equal(canSeeEvidence(moved, secret, hse), true); // the HSE team, and the person who added the file
  // The Risk-stream investigator is not an HSE investigator.
  const assigned = run(moved, verifyCmd({ outcomeType: "Issue", riskId: "ERM-011" }), specialist);
  assert.equal(canSeeRestricted(assigned, opsChampion), false);
  assert.equal(canSeeRestricted(hseCase(), opsChampion), true);
});

test("10. the acknowledgement deadline is shown as met or missed from the times recorded", () => {
  const v = run(run(riskReport(), { type: "submit" }, staff), verifyCmd(), specialist); // 09:00, High priority: due 13:00
  assert.equal(ackState(riskReport(), "2026-12-10T09:00"), null);
  assert.deepEqual(ackState(v, "2026-12-10T10:00"), { due: "2026-12-10T13:00", state: "waiting" });
  assert.equal(ackState(v, "2026-12-10T14:00")?.state, "overdue");
  const inTime = run(v, { type: "acknowledge" }, opsChampion, "2026-12-10T12:30");
  assert.deepEqual(ackState(inTime, "2026-12-12T09:00"), { due: "2026-12-10T13:00", at: "2026-12-10T12:30", state: "met" });
  assert.deepEqual(last(inTime).changes, [{ field: "Acknowledgement", before: "Due by 2026-12-10 13:00", after: "In time" }]);
  const late = run(v, { type: "acknowledge" }, opsChampion, "2026-12-10T16:00");
  assert.equal(ackState(late, "2026-12-12T09:00")?.state, "missed");
  assert.equal(last(late).changes?.[0].after, "Late");
});

test("11. response level: set at triage with who leads; Level 2 and 3 need a reason; Level 3 is confirmed by the Risk Specialist or the Risk Committee", () => {
  const sent = run(riskReport(), { type: "submit" }, staff);
  assert.equal(responseLead(sent), null);
  assert.match(refuse(sent, verifyCmd({ responseLevel: 2 }), specialist), /Say why Level 2 is needed/);
  const one = run(sent, verifyCmd(), specialist);
  assert.deepEqual([responseLead(one)?.label, responseLead(one)?.lead], ["Level 1", "Operations Champion"]);
  const two = run(sent, verifyCmd({ responseLevel: 2, levelReason: "Refunds were stopped and the manual procedure started." }), specialist);
  assert.deepEqual([responseLead(two)?.label, responseLead(two)?.lead], ["Level 2", "Head of Operations with the Risk Specialist"]);
  // The Risk Specialist can confirm Level 3 directly.
  const three = run(sent, verifyCmd({ responseLevel: 3, levelReason: "Customer money is leaving the organisation." }), specialist);
  assert.deepEqual([responseLead(three)?.confirmed, responseLead(three)?.lead], [true, "Risk Committee"]);
  assert.equal(canSee(three, committee), true);

  // The HSE Coordinator can only propose Level 3: it is led as Level 2 until it is confirmed.
  const h = run(hseReport(), { type: "submit" }, staff);
  const proposed = run(h, { type: "triage", owner: "Operations Champion", severity: "Critical", priority: "Immediate", responseLevel: 3, levelReason: "The building had to be evacuated." }, hse);
  assert.deepEqual([responseLead(proposed)?.label, responseLead(proposed)?.confirmed, responseLead(proposed)?.lead], ["Level 3 proposed", false, "Head of Operations with the Risk Specialist"]);
  assert.match(refuse(proposed, { type: "setResponseLevel", level: 3, reason: "It is a crisis." }, hse), /waiting for the Risk Specialist or the Risk Committee/);
  assert.equal(allowed(proposed, opsChampion).has("setResponseLevel"), false);
  assert.equal(needsMe(proposed, committee), true);
  assert.equal(needsMe(proposed, specialist), true);
  const confirmed = run(proposed, { type: "setResponseLevel", level: 3, reason: "Confirmed by the committee chair." }, committee);
  assert.equal(last(confirmed).action, "Response Level 3 (crisis) confirmed");
  assert.deepEqual([responseLead(confirmed)?.confirmed, responseLead(confirmed)?.lead], [true, "Risk Committee"]);
  assert.equal(needsMe(confirmed, committee), false);
  // Changing the level later needs a reason and is recorded with before and after.
  assert.match(refuse(confirmed, { type: "setResponseLevel", level: 1, reason: "" }, specialist), /reason/);
  const lowered = run(confirmed, { type: "setResponseLevel", level: 2, reason: "The building is back in use." }, specialist);
  assert.deepEqual(last(lowered).changes, [{ field: "Response level", before: "Level 3", after: "Level 2" }, { field: "Led by", before: "Risk Committee", after: "Head of Operations with the Risk Specialist" }]);
});

test("12. a risk incident is verified only with a confirmed outcome type", () => {
  const unsure = riskReport();
  unsure.risk.outcomeType = "Unsure";
  const sent = run(unsure, { type: "submit" }, staff);
  assert.match(refuse(sent, verifyCmd(), specialist), /Confirm the type of outcome/);
  assert.equal(run(sent, verifyCmd({ outcomeType: "Potential Loss" }), specialist).risk.outcomeType, "Potential Loss");
  const c = riskCase();
  const changed = run(c, { type: "reclassify", severity: "High", priority: "High", outcomeType: "Rapidly Recovered Loss", reason: "The bank returned the money after three days." }, specialist);
  assert.deepEqual(last(changed).changes, [{ field: "Outcome type", before: "Operational Loss", after: "Rapidly Recovered Loss" }]);
});

test("13. the incident report and root cause are due in working days from discovery, and the root cause is approved before closure where it is required", () => {
  // Required for losses of medium severity and above, rapidly recovered losses and near misses.
  const need = (outcomeType: IncidentEvent["risk"]["outcomeType"], severity: IncidentEvent["severity"]) => rcaRequired({ stream: "Risk", severity, risk: { ...riskReport().risk, outcomeType } });
  assert.deepEqual([need("Operational Loss", "Medium"), need("Potential Loss", "High"), need("Operational Loss", "Low"), need("Rapidly Recovered Loss", "Low"), need("Near Miss", "Low"), need("Issue", "Critical")], [true, true, false, true, true, false]);
  assert.equal(rcaRequired(hseCase()), false);

  // Discovered on Wednesday 9 December: seven working days later is Friday 18 December.
  let c = riskCase();
  assert.equal(c.rcaDue, "2026-12-18");
  const shorter = apply(run(riskReport(), { type: "submit" }, staff), verifyCmd(), specialist, { ...ctx(), settings: { ...DEFAULT_SETTINGS, rcaBusinessDays: 3 } });
  assert.ok(shorter.ok && shorter.inc.rcaDue === "2026-12-14");
  assert.deepEqual(reportState(c, "2026-12-18"), { rcaRequired: true, due: "2026-12-18", status: "Not sent", sentAt: undefined, late: false });
  assert.equal(reportState(c, "2026-12-19")?.late, true);
  assert.equal(reportState(run(riskReport(), { type: "submit" }, staff), "2026-12-19"), null); // not accepted yet: no deadline runs

  // Refused: sending without a root cause, closing without approval, approval by someone outside the route, sending back without a reason.
  c = run(c, { type: "saveInvestigation", investigation: findings({ rootCause: "" }) }, opsChampion);
  assert.match(refuse(c, { type: "submitRca" }, opsChampion), /Record the root cause/);
  c = run(c, { type: "saveInvestigation", investigation: findings() }, opsChampion);
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /Send the incident report and root cause to the Risk Specialist/);
  c = run(c, { type: "submitRca" }, opsChampion, "2026-12-21T09:00");
  assert.equal(last(c).changes?.[0].after, "Sent late, on 2026-12-21");
  assert.equal(reportState(c, "2026-12-21")?.late, true);
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /has not approved the root cause yet/);
  assert.equal(allowed(c, opsHead).has("reviewRca"), false);
  assert.equal(needsMe(c, specialist), true);
  assert.equal(nextActor(c)?.role, "GRC Administrator");
  assert.match(refuse(c, { type: "reviewRca", approve: false, reason: "" }, specialist), /what needs to be corrected/);
  // Sent back with a reason: the owner corrects it and sends it again.
  c = run(c, { type: "reviewRca", approve: false, reason: "Why was the record stale? Go one step further." }, specialist);
  assert.equal(c.rca?.status, "Sent back");
  assert.match(refuse(c, { type: "requestClosure" }, opsChampion), /sent back/);
  c = run(c, { type: "saveInvestigation", investigation: findings({ rootCause: "Customer records are not refreshed when a bank account is closed." }) }, opsChampion);
  c = run(c, { type: "submitRca" }, opsChampion, "2026-12-22T09:00");
  assert.equal(c.rca?.sentAt, "2026-12-21T09:00"); // timeliness is judged on the first hand-in
  c = run(c, { type: "reviewRca", approve: true, reason: "" }, specialist);
  assert.equal(closureGaps(c).length, 0);
  // Changing the root cause after approval means it has to be sent and approved again.
  const reworded = run(c, { type: "saveInvestigation", investigation: findings({ rootCause: "Something else." }) }, opsChampion);
  assert.equal(reworded.rca?.status, "Not sent");
  assert.match(refuse(reworded, { type: "requestClosure" }, opsChampion), /Send the incident report/);
  assert.equal(run(c, { type: "requestClosure" }, opsChampion).status, "Closure requested");

  // Where no root-cause analysis is required, there is no review: asking for closure hands the report in.
  let issue = riskCase(opsChampion, { outcomeType: "Issue" });
  issue = run(issue, { type: "saveInvestigation", investigation: findings({ rootCause: "" }) }, opsChampion);
  issue = run(issue, { type: "requestClosure" }, opsChampion, "2026-12-15T10:00");
  assert.deepEqual([issue.status, issue.rca?.status, reportState(issue, "2026-12-30")?.late], ["Closure requested", "Sent", false]);
  assert.equal(allowed(issue, specialist).has("reviewRca"), false);
});

test("14. hand-off to enterprise risk: a closed case calls for a review of its linked risk, and a proposed new risk is drafted", () => {
  // A case linked to a risk is closed: the risk is due for review, by reference only.
  const linked = riskAtClosure(opsChampion, specialist, { riskId: "ERM-011" });
  assert.equal(linked.risk.proposedRisk, ""); // the proposal was replaced by the existing risk
  const approved = run(linked, { type: "approve" }, opsHead);
  assert.deepEqual(riskHandOff(linked, approved), {}); // not closed yet
  const closed = run(approved, { type: "close" }, specialist);
  assert.deepEqual(riskHandOff(approved, closed), { review: { riskId: "ERM-011", trigger: `Incident ${closed.ref} closed: check the assessment and controls`, ref: closed.ref } });

  // A case that keeps its proposed new risk: the risk is drafted at verification and its id is stored on the case.
  const sent = run(riskReport(), { type: "submit" }, staff);
  const verified = run(sent, verifyCmd(), specialist);
  const hand = riskHandOff(sent, verified);
  assert.deepEqual(hand.raise, {
    title: "Refunds sent to outdated bank details", cause: "Bank details are not re-checked", event: "Refunds sent to outdated bank details", impact: "AED 4,000 at risk",
    dept: "Operations", section: "", category: "Operational - Process", owner: "Head of Operations", tier: 2, source: `Incident ${verified.ref}`,
  });
  const stored = withRaisedRisk(verified, "ERM-099", specialist, "2026-12-10T09:01");
  assert.equal(stored.risk.riskId, "ERM-099");
  assert.match(last(stored).action, /New risk ERM-099 drafted/);
  assert.equal(riskHandOff(sent, run(sent, verifyCmd({ riskId: "ERM-011" }), specialist)).raise, undefined); // an existing risk was linked instead
  assert.deepEqual(riskHandOff(verified, run(verified, { type: "acknowledge" }, opsChampion)), {}); // only once

  // HSE: the event stays in the HSE stream. Only the reference reaches the risk, and only for a risk the Risk Specialist linked.
  let e = hseCase();
  e = run(e, { type: "saveInvestigation", investigation: findings() }, opsChampion);
  e = run(e, { type: "requestClosure" }, opsChampion);
  assert.deepEqual(riskHandOff(e, run(e, { type: "close" }, hse)), {}); // no linked risk: nothing is passed on
  e = run(e, { type: "requestRiskReview", reason: "Fourth trip this year." }, hse);
  e = run(run(e, { type: "startRiskReview" }, specialist), { type: "completeRiskReview", outcome: "Linked to the facilities risk.", riskId: "ERM-005" }, specialist);
  const done = run(e, { type: "close" }, hse);
  const h = riskHandOff(e, done);
  assert.deepEqual(Object.keys(h), ["review"]);
  assert.equal(h.review?.riskId, "ERM-005");
  assert.equal(JSON.stringify(h).includes("carpet"), false); // nothing from the report itself
  assert.equal(done.stream, "HSE");
  assert.equal(incidentStats([done], "2026-12-10").events, 1);
});

test("14b. the store applies the hand-off: the proposed risk enters the register as a draft and the linked risk is called for review", async () => {
  const { useGrc, personaFor } = await import("@/store/grc");
  const st = () => useGrc.getState();
  st().resetDemo();
  const as = (role: Parameters<typeof personaFor>[0], dept: string) => st().setUser(personaFor(role, dept));
  const ok = (id: string, cmd: Command) => { const r = st().incidentCommand(id, cmd); assert.ok(r.ok, r.ok ? "" : r.error); return r.inc; };

  as("Normal Staff", "Operations");
  const draft = { ...riskReport(), id: "T-STORE" };
  st().saveIncident(draft);
  const risksBefore = st().risks.length;
  const eventsBefore = incidentStats(st().incidents, "2026-12-10").events;
  ok("T-STORE", { type: "submit" });
  as("GRC Administrator", "Operations");
  const verified = ok("T-STORE", verifyCmd());
  const raised = st().risks.find((r) => r.id === verified.risk.riskId);
  assert.ok(raised, "the proposed risk was drafted");
  assert.equal(st().risks.length, risksBefore + 1);
  assert.deepEqual([raised.wf?.stage, raised.wf?.source, raised.title, raised.tier], ["Draft", `Incident ${verified.ref}`, "Refunds sent to outdated bank details", 2]);
  assert.equal(st().incidents.find((x) => x.id === "T-STORE")?.risk.riskId, raised.id);
  assert.equal(incidentStats(st().incidents, "2026-12-10").events, eventsBefore + 1); // one event, counted once

  // Closing a case that is linked to a registered risk calls for its review, quoting the reference.
  const inc14 = st().incidents.find((x) => x.ref === "INC-014")!;
  as("Department Head", "Information Technology");
  ok(inc14.id, { type: "approve" });
  as("GRC Administrator", "Operations");
  ok(inc14.id, { type: "close" });
  const erm = st().risks.find((r) => r.id === "ERM-001")!;
  assert.equal(erm.wf?.review.trigger, "Incident INC-014 closed: check the assessment and controls");
  assert.equal(erm.wf?.review.ref, "INC-014");
  // Someone else cannot overwrite a case through the draft save.
  st().saveIncident({ ...st().incidents.find((x) => x.ref === "INC-014")!, status: "In progress" });
  assert.equal(st().incidents.find((x) => x.ref === "INC-014")?.status, "Closed");
});

test("15. the case path names who acts at each step, and the history carries reasons and the values before and after", () => {
  const byRef = (ref: string) => INCIDENT_EVENTS.find((x) => x.ref === ref)!;
  const working = caseProgress(byRef("INC-013"), "2026-12-10");
  assert.deepEqual(working.map((s) => s.state), ["done", "done", "current", "todo", "todo", "todo"]);
  assert.deepEqual(working.map((s) => s.who), ["Risk Specialist", "Operations Champion", "Operations Champion", "Head of Operations", "Risk Specialist", ""]);
  assert.equal(working[1].note, "Acknowledged in time");
  assert.equal(working[2].note, "Report was due 2026-06-01");
  const closed = caseProgress(byRef("INC-011"), "2026-12-10");
  assert.ok(closed.every((s) => s.state === "done"));
  assert.equal(closed[closed.length - 1].note, "1 follow-up action open");
  assert.deepEqual(caseProgress(byRef("INC-019")).map((s) => s.label), ["Triage the report", "Acknowledge the assignment", "Investigate and act", "Review and close", "Closed"]);
  assert.deepEqual([caseProgress(byRef("INC-020"))[0].who, caseProgress(byRef("INC-020"))[0].note], ["Alex Morgan", "Sent back to the reporter"]);
  assert.deepEqual(caseProgress(byRef("INC-017")).map((s) => s.state), ["done", "skipped", "skipped", "skipped", "skipped", "skipped"]);
  // The closing steps follow the two-person rule.
  const own = caseProgress(riskAtClosure(opsHead, specialist));
  assert.deepEqual(own.map((s) => s.label), ["Verify the report", "Acknowledge the assignment", "Investigate and act", "Check and close", "Closed"]);
  assert.deepEqual([own[3].state, own[3].who], ["current", "Risk Specialist"]);

  const c = run(riskCase(), { type: "reclassify", severity: "Medium", priority: "High", reason: "Recalled in full." }, specialist);
  const entries = toChangeEntries(c.history);
  assert.equal(entries.length, c.history.length);
  assert.deepEqual(entries[entries.length - 1], { at: "2026-12-10T09:00", by: "Amira Hassan", role: "GRC Director", action: "Severity changed", from: "High", to: "Medium", reason: "Recalled in full.", changes: [{ field: "Severity", before: "High", after: "Medium" }] });
});

test("16. needsMe follows the case: each decision waits for exactly the person who may take it", () => {
  let c = run(riskReport(), { type: "submit" }, staff);
  const waiting = (x: IncidentEvent) => [staff, specialist, opsChampion, opsHead, hse, committee].filter((a) => needsMe(x, a)).map((a) => a.role);
  assert.deepEqual(waiting(c), ["GRC Administrator"]);
  c = run(c, verifyCmd(), specialist);
  assert.deepEqual(waiting(c), ["Risk / BCM Champion"]);
  c = run(c, { type: "acknowledge" }, opsChampion);
  c = run(c, { type: "saveInvestigation", investigation: findings() }, opsChampion);
  c = run(c, { type: "submitRca" }, opsChampion);
  assert.deepEqual(waiting(c), ["GRC Administrator", "Risk / BCM Champion"]); // the review, and the owner's remaining work
  c = run(run(c, { type: "reviewRca", approve: true, reason: "" }, specialist), { type: "requestClosure" }, opsChampion);
  assert.deepEqual(waiting(c), ["Department Head"]);
  c = run(c, { type: "approve" }, opsHead);
  assert.deepEqual(waiting(c), ["GRC Administrator"]);
  c = run(c, { type: "close" }, specialist);
  assert.deepEqual(waiting(c), []);
});
