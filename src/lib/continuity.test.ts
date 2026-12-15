import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BCPS, BIA_FULL, BIA_RISK_LINKS, BIA_ROWS, SEED_ANALYSES, SEED_EXERCISES, SEED_INVOCATIONS, SEED_PLANS } from "../data/bia";
import {
  bauGaps, captureProgress, isAssessed, sourceText,
  analysisAllowed, analysisApply, analysisChecks, analysisInForce, analysisProgress, authorisationsMissing, continuityReadiness, continuityTasks, effectiveCriticality, effectiveRto,
  exerciseAllowed, exerciseApply, exerciseObjectives, exerciseOutcome, exercisesDue, handshake, hoursText, invocationAllowed, invocationApply, invocationOutcome, itGaps, linkedRiskIds,
  newAnalysis, newExercise, newInvocation, newPlan, planApply, planInForce, planProblems, planRto, planTimeWarning, priorityProcesses, processLinks, processOverview, processRows, reviewOf, strongestUse, tightestNeed, unlinkedItems,
  type Actor, type AnalysisCommand, type ContinuityState, type ExerciseCommand, type InvocationCommand, type PlanCommand, type ProcessInput,
} from "./continuity";
import { calcMTPD, calcRTO, critFromRTO } from "./methodology";
import type { ContinuityExercise, ContinuityPlan, ImpactAnalysis, ImpactMatrix, PlanInvocation } from "../types/domain";

const DEPT = "Legal";
const champion: Actor = { name: "Legal Champion", title: "Champion", role: "Risk / BCM Champion", dept: DEPT };
const head: Actor = { name: "Head of Legal", title: "Head", role: "Department Head", dept: DEPT };
const otherHead: Actor = { name: "Head of Finance", title: "Head", role: "Department Head", dept: "Finance" };
const itHead: Actor = { name: "Head of Information Technology", title: "Head", role: "Department Head", dept: "Information Technology" };
const specialist: Actor = { name: "Specialist", title: "Risk Specialist", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Chair", title: "Risk Committee", role: "Risk Committee", dept: "GRC" };
const staff: Actor = { name: "Officer", title: "Officer", role: "Normal Staff", dept: DEPT };

const TODAY = "2026-12-15";
const at = (now = `${TODAY}T09:00`) => ({ now });

const impacts = (svc: Partial<Record<number, number>>, rep: Partial<Record<number, number>> = {}): ImpactMatrix => ({ "Publicity & Reputational": rep, "Service & Operational": svc, "Financial Loss": {}, "Legal/Regulatory & Compliance": {}, "Health & Safety": {} });
const process = (over: Partial<ProcessInput> = {}): ProcessInput => ({
  title: "Contract review", desc: "Review of contracts before signature", owner: "Head of Legal", location: "Head office", frequency: "Daily", hours: "08:00–15:00", peak: "—", personnel: 3,
  impacts: impacts({ 8: 2, 24: 3 }), rpo: 4, justification: "Contracts cannot be signed without review.", ...over,
});

const runA = (a: ImpactAnalysis, steps: [AnalysisCommand, Actor, string?][]): ImpactAnalysis =>
  steps.reduce((r, [cmd, who, now]) => {
    const res = analysisApply(r, cmd, who, at(now));
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.analysis : r;
  }, a);
const refusedA = (a: ImpactAnalysis, cmd: AnalysisCommand, who: Actor) => {
  const res = analysisApply(a, cmd, who, at());
  assert.equal(res.ok, false, `${cmd.type} by ${who.name} should be refused`);
  return res.ok ? "" : res.error;
};

const start = (by: Actor = champion): ImpactAnalysis => {
  const res = newAnalysis({ dept: DEPT, division: "Corporate Services" }, [], by, at());
  if (!res.ok) throw new Error(res.error);
  return res.analysis;
};
const itDep = { name: "Document system", desc: "Contract store", managedBy: "IT", poc: "IT service desk", criticality: "High" as const, needRto: 8, needRpo: 4, canRto: 8, canRpo: 4, uses: { 1: "High" as const }, workaround: "Paper contract file" };
/** A draft with one Critical process (back in 8h, tolerable 24h) and one IT service that meets the need. */
const drafted = () => runA(start(), [[{ type: "saveProcess", process: process() }, champion], [{ type: "saveItDep", dep: itDep }, champion]]);
const approved = () => runA(drafted(), [[{ type: "submit" }, champion], [{ type: "headApprove" }, head], [{ type: "approve" }, specialist]]);

describe("impact analysis: processes are captured before they are assessed", () => {
  it("a process is captured with its business-as-usual details, then assessed, and both steps are in the history", () => {
    const captured = runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({}), justification: "", unit: "Legal Affairs", source: { kind: "procedure", docId: "POL-009", title: "Contract Review Procedure" } }) }, champion]]);
    assert.equal(captured.history.at(-1)!.action, "Process captured: Contract review");
    assert.match(captured.history.at(-1)!.reason ?? "", /From procedure POL-009: Contract Review Procedure/);
    assert.deepEqual(captureProgress(captured), { captured: 1, assessed: 0, bauIncomplete: 0 });
    assert.ok(!isAssessed(captured.processes[0]));
    assert.ok(analysisChecks(captured, []).some((c) => c.blocking && c.text === "“Contract review”: rate the impacts over time."), "it cannot be sent before the impact is assessed");

    const assessed = runA(captured, [[{ type: "saveProcess", process: { ...captured.processes[0], impacts: impacts({ 8: 2, 24: 3 }), justification: "Contracts cannot be signed without review." } }, champion]]);
    assert.equal(assessed.history.at(-1)!.action, "Impact assessed: Contract review");
    assert.deepEqual(captureProgress(assessed), { captured: 1, assessed: 1, bauIncomplete: 0 });
    assert.equal(assessed.processes[0].unit, "Legal Affairs");
    assert.deepEqual(assessed.processes[0].source, { kind: "procedure", docId: "POL-009", title: "Contract Review Procedure" });

    const changed = runA(assessed, [[{ type: "saveProcess", process: { ...assessed.processes[0], personnel: 5, location: "Online" } }, champion]]);
    const last = changed.history.at(-1)!;
    assert.equal(last.action, "Process changed: Contract review");
    assert.deepEqual(last.changes, [{ field: "Location", before: "Head office", after: "Online" }, { field: "Total personnel", before: "3", after: "5" }]);
  });

  it("missing business-as-usual details are flagged, without stopping the approval", () => {
    const a = runA(start(), [[{ type: "saveProcess", process: process({ location: " ", personnel: 0 }) }, champion]]);
    assert.deepEqual(bauGaps(a.processes[0]), ["location", "total personnel"]);
    assert.ok(analysisChecks(a, []).some((c) => !c.blocking && c.text === "“Contract review”: complete the business-as-usual details (location, total personnel)."));
    assert.equal(captureProgress(a).bauIncomplete, 1);
    assert.equal(sourceText(a.processes[0]), "");
    assert.equal(sourceText({ source: { kind: "manual" } }), "Entered by the Champion");
    for (const s of SEED_ANALYSES) for (const p of s.processes) assert.deepEqual(bauGaps(p), [], `${s.id} ${p.title}`);
  });
});

describe("impact analysis: what each process depends on", () => {
  const res = { type: "People", desc: "Contract lawyers", bau: 4, minRecovery: 2, criticality: "Low", recovery: "Second reviewer from the sister team" };
  /** Two priority processes (8h Critical, 24h High), one slow one, and one IT service tied to the first. */
  const two = () => runA(drafted(), [
    [{ type: "saveProcess", process: process({ title: "Court filings", impacts: impacts({ 24: 2, 48: 3 }), justification: "Filing dates are set by the court." }) }, champion],
    [{ type: "saveProcess", process: process({ title: "Archive requests", impacts: impacts({ 48: 2, 168: 3 }), justification: "" }) }, champion],
  ]);

  it("ties services and resources to processes and reads them back per process", () => {
    let a = runA(two(), [
      [{ type: "saveResDep", dep: { ...res, uses: { 1: "High", 2: "Medium", 9: "High" }, staged: { 8: 2, 24: 3, 5: 9, 48: 0 } } }, champion],
      [{ type: "linkDep", kind: "it", no: 1, process: 2, level: "Medium" }, champion],
    ]);
    assert.deepEqual(a.resDeps[0].uses, { 1: "High", 2: "Medium" }, "a link to a process that does not exist is dropped");
    assert.deepEqual(a.resDeps[0].staged, { 8: 2, 24: 3 }, "only the standard points in time with a number are kept");
    assert.equal(a.resDeps[0].criticality, "High", "the overall dependence is the strongest link");
    assert.deepEqual(priorityProcesses(a.processes).map((p) => p.title), ["Contract review", "Court filings"]);
    const second = processLinks(a, a.processes[1]);
    assert.deepEqual([second.it.map((x) => [x.dep.name, x.level]), second.res.map((x) => [x.dep.desc, x.level])], [[["Document system", "Medium"]], [["Contract lawyers", "Medium"]]]);
    assert.match(a.history.at(-1)!.action, /IT service recorded for Court filings: Document system/);
    assert.deepEqual(a.history.at(-1)!.changes, [{ field: "Criticality to the process", before: "Not applicable", after: "Medium" }]);
    // change the level, then untie
    assert.match(refusedA(a, { type: "linkDep", kind: "it", no: 1, process: 2, level: "Medium" }, champion), /Nothing was changed/);
    a = runA(a, [[{ type: "linkDep", kind: "it", no: 1, process: 2, level: "High" }, champion], [{ type: "linkDep", kind: "resource", no: 1, process: 1, level: null }, champion]]);
    assert.deepEqual([a.itDeps[0].uses, a.resDeps[0].uses, a.resDeps[0].criticality], [{ 1: "High", 2: "High" }, { 2: "Medium" }, "Medium"]);
    assert.match(refusedA(a, { type: "linkDep", kind: "it", no: 7, process: 1, level: "High" }, champion), /no longer in the analysis/);
    assert.match(refusedA(a, { type: "linkDep", kind: "it", no: 1, process: 9, level: "High" }, champion), /process is no longer/);
    assert.equal(strongestUse({}), null);
  });

  it("only the preparers can tie items, and only while the analysis is a draft", () => {
    refusedA(two(), { type: "linkDep", kind: "it", no: 1, process: 2, level: "High" }, staff);
    refusedA(two(), { type: "linkDep", kind: "it", no: 1, process: 2, level: "High" }, otherHead);
    const sent = runA(two(), [[{ type: "submit" }, champion]]);
    refusedA(sent, { type: "linkDep", kind: "it", no: 1, process: 2, level: "High" }, champion);
  });

  it("flags a priority process with nothing tied to it, an item tied to nothing, and a service asked back later than its process", () => {
    const a = runA(two(), [[{ type: "saveResDep", dep: res }, champion]]);
    const flags = analysisChecks(a, []).filter((c) => !c.blocking).map((c) => c.text);
    assert.ok(flags.includes("“Court filings”: record the IT services and resources it depends on."));
    assert.ok(flags.includes("Resource “Contract lawyers”: set its criticality to at least one process."));
    assert.ok(!flags.some((t) => t.includes("Archive requests”: link")), "a non-critical process does not need links");
    assert.deepEqual(unlinkedItems(a).res.map((d) => d.desc), ["Contract lawyers"]);
    // the service is asked back within 24h but the 8h process cannot run without it
    const late = runA(a, [[{ type: "saveItDep", dep: { ...itDep, no: 1, needRto: 24, canRto: 24 } }, champion]]);
    assert.deepEqual(tightestNeed(late.itDeps[0].uses, late.processes)?.rto, 8);
    assert.ok(analysisChecks(late, []).some((c) => !c.blocking && /asked back within 24h, but “Contract review”, which cannot run without it, must be back within 8h/.test(c.text)));
    assert.equal(analysisChecks(late, []).filter((c) => c.blocking).length, 0, "these are flags: they do not stop the analysis being sent");
    // a workaround is expected for High or Medium criticality, and the flag clears once it is recorded
    const bare = runA(late, [[{ type: "saveItDep", dep: { ...late.itDeps[0], workaround: " " } }, champion]]);
    assert.ok(analysisChecks(bare, []).some((c) => !c.blocking && c.text === "IT service “Document system”: record the workaround used while it is unavailable."));
    const fixed = runA(bare, [[{ type: "saveItDep", dep: { ...bare.itDeps[0], workaround: "Paper contract file kept by the legal secretary" } }, champion], [{ type: "saveResDep", dep: { ...res, recovery: "", uses: { 3: "Low" } } }, champion]]);
    assert.ok(!analysisChecks(fixed, []).some((c) => /record the workaround/.test(c.text)), "a Low criticality needs no workaround");
  });

  it("a removed process is untied, a renamed one keeps its risks, and a second process cannot take the same name", () => {
    let a = runA(two(), [
      [{ type: "linkDep", kind: "it", no: 1, process: 2, level: "High" }, champion],
      [{ type: "saveRisk", risk: { process: "Court filings", category: "Business Continuity", title: "Filing system down", desc: "", likelihood: 2, impact: 3, ctrl: 5, treatment: "", owner: "", target: "" } }, champion],
      [{ type: "saveProcess", process: { ...process({ title: "Court and tribunal filings", impacts: impacts({ 24: 2, 48: 3 }), justification: "Filing dates are set by the court." }), no: 2 } }, champion],
    ]);
    assert.equal(a.risks[0].process, "Court and tribunal filings");
    assert.equal(processLinks(a, a.processes[1]).risks.length, 1);
    assert.match(refusedA(a, { type: "saveProcess", process: process({ title: "contract review" }) }, champion), /already a process called/);
    a = runA(a, [[{ type: "removeProcess", no: 2, reason: "Moved to another department" }, champion]]);
    assert.deepEqual(a.itDeps[0].uses, { 1: "High" });
    assert.deepEqual(unlinkedItems(a).risks.map((r) => r.title), ["Filing system down"]);
  });

  it("the organization summary counts what is tied to each process, and every sample item is tied to a process", () => {
    const rows = processOverview(SEED_ANALYSES, SEED_PLANS);
    assert.equal(rows.length, SEED_ANALYSES.reduce((n, a) => n + (analysisInForce(a) ?? a).processes.length, 0));
    const platform = rows.find((r) => r.id === "BIA-IT-P4")!;
    assert.deepEqual([platform.it, platform.res, platform.risks, platform.plans], [4, 4, 1, ["BCP-IT-01"]]);
    for (const a of SEED_ANALYSES) {
      const loose = unlinkedItems(a);
      assert.deepEqual([loose.it.length, loose.res.length, loose.risks.length], [0, 0, 0], `${a.id} has an item tied to no process`);
      assert.equal(analysisChecks(a, SEED_PLANS).filter((c) => /record the IT services|set its criticality|asked back within|record the workaround/.test(c.text)).length, 0, `${a.id} has a dependency flag`);
    }
  });
});

describe("impact analysis: the approval path", () => {
  it("goes Champion → Department Head → Risk Specialist → Approved and records each step", () => {
    const a = approved();
    assert.equal(a.stage, "Approved");
    assert.equal(a.headApprovedBy, head.name);
    assert.deepEqual(a.versions.map((v) => [v.version, v.approvedAt, v.approvedBy]), [[1, TODAY, specialist.name]]);
    assert.equal(a.nextReview, "2027-12-15", "review date is set a year after approval");
    const moves = a.history.filter((h) => h.from && h.to).map((h) => `${h.from} → ${h.to}`);
    assert.deepEqual(moves, ["Draft → With Department Head", "With Department Head → With Risk Specialist", "With Risk Specialist → Approved"]);
    assert.deepEqual(analysisProgress(a).map((s) => s.state), ["done", "done", "done", "done"]);
  });

  it("lets only the right person act at each stage", () => {
    const d = drafted();
    assert.ok(analysisAllowed(d, champion).has("submit"));
    assert.equal(analysisAllowed(d, staff).size, 0);
    assert.equal(analysisAllowed(d, otherHead).size, 0);
    const withHead = runA(d, [[{ type: "submit" }, champion]]);
    assert.ok(!analysisAllowed(withHead, champion).has("headApprove"));
    assert.ok(!analysisAllowed(withHead, specialist).has("headApprove"));
    assert.ok(!analysisAllowed(withHead, champion).has("saveProcess"), "no editing while it is with the Head");
    assert.match(refusedA(withHead, { type: "approve" }, specialist), /waiting for Head of Legal/);
    const withSpec = runA(withHead, [[{ type: "headApprove" }, head]]);
    assert.ok(!analysisAllowed(withSpec, head).has("approve"));
    assert.deepEqual([...analysisAllowed(withSpec, specialist)].filter((x) => x === "approve" || x === "sendBack").sort(), ["approve", "sendBack"]);
  });

  it("needs a reason to send back, and returns the draft to the Champion", () => {
    const withHead = runA(drafted(), [[{ type: "submit" }, champion]]);
    assert.match(refusedA(withHead, { type: "sendBack", reason: " " }, head), /reason/i);
    const back = runA(withHead, [[{ type: "sendBack", reason: "The recovery point is missing a reason." }, head]]);
    assert.equal(back.stage, "Draft");
    assert.equal(back.returned?.by, head.name);
    assert.equal(back.returned?.from, "With Department Head");
    assert.equal(back.history[back.history.length - 1].reason, "The recovery point is missing a reason.");
    const again = runA(back, [[{ type: "submit" }, champion]]);
    assert.equal(again.returned, undefined);
    const fromSpec = runA(again, [[{ type: "headApprove" }, head], [{ type: "sendBack", reason: "Check the IT figures." }, specialist]]);
    assert.equal(fromSpec.returned?.from, "With Risk Specialist");
    assert.equal(fromSpec.headApprovedBy, undefined, "a returned analysis has to be signed off again");
  });

  it("two-person rule: a Head who sends it has signed it off, and the Specialist is the second person", () => {
    const byHead = runA(runA(start(head), [[{ type: "saveProcess", process: process() }, head]]), [[{ type: "submit" }, head]]);
    assert.equal(byHead.stage, "With Risk Specialist");
    assert.equal(byHead.headApprovedBy, head.name);
    assert.ok(runA(byHead, [[{ type: "approve" }, specialist]]).stage === "Approved");
    // A Specialist who prepared and sent it still needs the Head before approving.
    const bySpec = runA(runA(start(specialist), [[{ type: "saveProcess", process: process() }, specialist]]), [[{ type: "submit" }, specialist]]);
    assert.equal(bySpec.stage, "With Department Head");
    assert.ok(!analysisAllowed(bySpec, specialist).has("approve"));
    // Guard on the data itself: the same name as sender and sole signer cannot approve.
    const forged: ImpactAnalysis = { ...bySpec, stage: "With Risk Specialist", headApprovedBy: specialist.name };
    assert.match(refusedA(forged, { type: "approve" }, specialist), /someone else has to approve/);
  });

  it("editing an approved analysis opens a new draft version and keeps the approved one in force", () => {
    const a = approved();
    assert.ok(!analysisAllowed(a, champion).has("saveProcess"), "an approved analysis is not edited in place");
    assert.match(refusedA(a, { type: "revise", reason: "" }, champion), /required/);
    const v2 = runA(a, [[{ type: "revise", reason: "Yearly review" }, champion], [{ type: "saveProcess", process: process({ title: "Litigation support", impacts: impacts({ 24: 2, 48: 3 }) }) }, champion]]);
    assert.equal(v2.stage, "Draft");
    assert.equal(v2.version, 2);
    assert.equal(v2.processes.length, 2);
    assert.equal(analysisInForce(v2)?.version, 1);
    assert.equal(analysisInForce(v2)?.processes.length, 1, "version 1 stays as approved");
    assert.equal(processRows([v2]).length, 1, "other modules keep reading the approved version");
    assert.ok(processRows([v2])[0].analysisApproved);
    const done = runA(v2, [[{ type: "submit" }, champion, "2027-01-10T09:00"], [{ type: "headApprove" }, head, "2027-01-11T09:00"], [{ type: "approve", note: "Yearly review" }, specialist, "2027-01-12T09:00"]]);
    assert.deepEqual(done.versions.map((v) => [v.version, v.approvedAt, v.approvedBy]), [[1, TODAY, "Specialist"], [2, "2027-01-12", "Specialist"]]);
    assert.equal(done.inForce, undefined);
    assert.equal(done.nextReview, "2028-01-12");
  });

  it("derives review due and overdue from the review date", () => {
    assert.equal(reviewOf({ nextReview: "2026-12-20" }, TODAY).soon, true);
    assert.equal(reviewOf({ nextReview: "2026-12-01" }, TODAY).overdue, true);
    assert.match(reviewOf({ nextReview: "2026-12-01" }, TODAY).label, /overdue/);
    const far = reviewOf({ nextReview: "2027-06-01" }, TODAY);
    assert.ok(!far.soon && !far.overdue);
    assert.equal(reviewOf({}, TODAY).due, undefined);
  });

  it("one analysis per department, started only by its own people or the Specialist", () => {
    const a = start();
    assert.equal(a.id, "BIA-LEG");
    assert.equal(a.preparedBy, champion.name, "the owner is the person who starts it, not a fixed name");
    assert.equal(newAnalysis({ dept: DEPT }, [a], champion, at()).ok, false);
    assert.equal(newAnalysis({ dept: DEPT }, [], otherHead, at()).ok, false);
    assert.equal(newAnalysis({ dept: DEPT }, [], staff, at()).ok, false);
  });
});

describe("impact analysis: Department Head override", () => {
  const withHead = () => runA(runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({ 48: 2, 168: 3 }), justification: "" }) }, champion]]), [[{ type: "submit" }, champion]]);

  it("needs a written justification and records before and after", () => {
    const a = withHead();
    assert.equal(effectiveRto(a.processes[0]), 48);
    assert.equal(effectiveCriticality(a.processes[0]), "Non-Critical");
    assert.match(refusedA(a, { type: "override", no: 1, rto: 24, justification: "ok" }, head), /justification/);
    const o = runA(a, [[{ type: "override", no: 1, rto: 24, justification: "The service charter promises an answer within one working day." }, head]]);
    assert.equal(effectiveRto(o.processes[0]), 24);
    assert.equal(effectiveCriticality(o.processes[0]), "High", "criticality follows the new recovery time");
    assert.equal(calcRTO(o.processes[0].impacts), 48, "the calculation itself is untouched");
    const h = o.history[o.history.length - 1];
    assert.equal(h.reason, "The service charter promises an answer within one working day.");
    assert.deepEqual(h.changes, [{ field: "Recovery time objective", before: "48h (calculated)", after: "24h" }, { field: "Criticality", before: "Non-Critical (calculated)", after: "High" }]);
    assert.equal(o.processes[0].override?.by, head.name);
    // The Head's justification is the reason the process is now High, so the sign-off is not held up for a second one.
    assert.deepEqual(analysisChecks(o, []).filter((c) => c.blocking), []);
    assert.equal(runA(o, [[{ type: "headApprove" }, head]]).stage, "With Risk Specialist");
  });

  it("is for the Department Head only, and cannot break the method", () => {
    const a = withHead();
    assert.ok(!analysisAllowed(a, champion).has("override"));
    assert.ok(!analysisAllowed(a, specialist).has("override"));
    assert.ok(!analysisAllowed(a, otherHead).has("override"));
    const just = "A full sentence of business justification.";
    assert.match(refusedA(a, { type: "override", no: 1, rto: 168, justification: just }, head), /shorter than the maximum tolerable period/);
    assert.match(refusedA(a, { type: "override", no: 1, rto: 24, criticality: "Non-Critical", justification: just }, head), /Critical or High/);
    assert.match(refusedA(a, { type: "override", no: 1, rto: 5, justification: just }, head), /from the list/);
    assert.match(refusedA(a, { type: "override", no: 1, rto: 48, justification: just }, head), /Nothing was changed/);
    const o = runA(a, [[{ type: "override", no: 1, criticality: "High", justification: just }, head]]);
    assert.equal(effectiveCriticality(o.processes[0]), "High");
    assert.match(refusedA(o, { type: "clearOverride", no: 1, reason: "" }, head), /required/);
    const c = runA(o, [[{ type: "clearOverride", no: 1, reason: "The charter changed." }, head]]);
    assert.equal(c.processes[0].override, undefined);
  });
});

describe("impact analysis: checks before sending", () => {
  it("blocks an empty analysis, missing impacts, a recovery time not below the tolerable period, and IT needs not stated", () => {
    assert.match(refusedA(start(), { type: "submit" }, champion), /at least one process/);
    const noImpacts = runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({}) }) }, champion]]);
    assert.match(refusedA(noImpacts, { type: "submit" }, champion), /rate the impacts over time/);
    // Impact jumps straight to High at 8h: recovery time 8h equals the tolerable period 8h.
    const equal = runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({ 8: 3 }) }) }, champion]]);
    assert.equal(calcRTO(equal.processes[0].impacts), calcMTPD(equal.processes[0].impacts));
    assert.match(refusedA(equal, { type: "submit" }, champion), /must be shorter than the maximum tolerable period/);
    const noMtpd = runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({ 8: 2 }) }) }, champion]]);
    assert.match(refusedA(noMtpd, { type: "submit" }, champion), /maximum tolerable period is known/);
    const noReason = runA(start(), [[{ type: "saveProcess", process: process({ justification: " " }) }, champion]]);
    assert.match(refusedA(noReason, { type: "submit" }, champion), /say why this recovery time is needed/);
    const noNeed = runA(drafted(), [[{ type: "saveItDep", dep: { ...itDep, name: "Email", needRpo: null } }, champion]]);
    assert.match(refusedA(noNeed, { type: "submit" }, champion), /IT service “Email”: state the recovery time and the recovery point/);
  });

  it("a process due back in under 48 hours is Critical or High and is flagged when it has no plan", () => {
    const a = drafted();
    assert.equal(effectiveCriticality(a.processes[0]), "Critical");
    const flags = analysisChecks(a, []);
    assert.deepEqual(flags, [{ text: "“Contract review” has no continuity plan.", blocking: false, no: 1 }]);
    const plan = { covers: ["BIA-LEG-P1"] } as ContinuityPlan;
    assert.deepEqual(analysisChecks(a, [plan]), []);
    // Non-critical processes (48 hours and over) need neither a reason nor a plan.
    const slow = runA(start(), [[{ type: "saveProcess", process: process({ impacts: impacts({ 48: 2, 168: 3 }), justification: "" }) }, champion]]);
    assert.deepEqual(analysisChecks(slow, []), []);
  });

  it("the checks are run again at sign-off and approval", () => {
    const withHead = runA(drafted(), [[{ type: "submit" }, champion]]);
    const broken: ImpactAnalysis = { ...withHead, itDeps: [{ ...withHead.itDeps[0], needRto: null }] };
    assert.match(refusedA(broken, { type: "headApprove" }, head), /cannot go on yet/);
  });
});

describe("business–IT handshake", () => {
  const gapDep = { ...itDep, name: "Case database", needRto: 4, needRpo: 1, canRto: 8, canRpo: 4 };
  const withGap = () => runA(drafted(), [[{ type: "saveItDep", dep: gapDep }, champion], [{ type: "saveItDep", dep: { ...itDep, name: "Scanner service", canRto: null, canRpo: null } }, champion]]);

  it("lists each gap with its size, and tells a gap from an unanswered need", () => {
    const rows = handshake(withGap());
    assert.deepEqual(rows.map((r) => r.status), ["met", "gap", "unanswered"]);
    assert.equal(rows[1].timeGap, 4);
    assert.equal(rows[1].pointGap, 3);
    assert.match(rows[1].lines[0], /^IT cannot meet the required recovery time: the business needs 4h, IT can deliver 8h \(4h too slow\)/);
    assert.match(rows[1].lines[1], /^IT cannot meet the required recovery point: .* \(3h more data lost\)/);
    assert.equal(itGaps([withGap()]).length, 1);
  });

  it("a gap takes one corrective action, once", () => {
    const a = withGap();
    assert.match(refusedA(a, { type: "gapAction", no: 1, actionId: "CA-100" }, champion), /no gap to raise/);
    const raised = runA(a, [[{ type: "gapAction", no: 2, actionId: "CA-100" }, champion]]);
    assert.equal(raised.itDeps[1].gapActionId, "CA-100");
    assert.equal(raised.itDeps[1].gapActionBy, champion.name);
    assert.equal(handshake(raised)[1].actionId, "CA-100");
    assert.match(refusedA(raised, { type: "gapAction", no: 2, actionId: "CA-101" }, champion), /CA-100 was already raised/);
  });

  it("IT answers with what it can deliver, at any stage, and the change is on record", () => {
    const a = runA(withGap(), [[{ type: "submit" }, champion]]);
    assert.ok(!analysisAllowed(a, champion).has("itCapability"), "the department cannot change IT's answer once it is sent");
    const answered = runA(a, [[{ type: "itCapability", no: 3, canRto: 4, canRpo: 2 }, itHead]]);
    assert.equal(handshake(answered)[2].status, "met");
    assert.deepEqual(answered.history[answered.history.length - 1].changes?.map((c) => c.after), ["4h", "2h"]);
    assert.match(refusedA(answered, { type: "itCapability", no: 3, canRto: 4, canRpo: 2 }, itHead), /Nothing was changed/);
  });
});

describe("continuity risks in an analysis", () => {
  const riskIn = { process: "Contract review", category: "Business Continuity" as const, title: "No stand-in for the contract reviewer", desc: "Only one person can review contracts", likelihood: 3, impact: 4, ctrl: 8, treatment: "", owner: "Head of Legal", target: "2027-03-31" };
  it("are rated at any stage and linked to an enterprise risk once only", () => {
    const a = runA(approved(), [[{ type: "saveRisk", risk: riskIn }, champion]]);
    assert.equal(a.risks[0].id, "BIA-LEG-R1");
    assert.equal(a.risks[0].erm, null);
    assert.match(refusedA(a, { type: "saveRisk", risk: { ...riskIn, likelihood: 6 } }, champion), /1 to 5/);
    assert.ok(!analysisAllowed(a, staff).has("saveRisk"));
    const linked = runA(a, [[{ type: "linkRisk", riskId: "BIA-LEG-R1", erm: "ERM-140" }, champion]]);
    assert.equal(linked.risks[0].erm, "ERM-140");
    assert.match(linked.history[linked.history.length - 1].action, /as draft ERM-140/);
    assert.match(refusedA(linked, { type: "linkRisk", riskId: "BIA-LEG-R1", erm: "ERM-141" }, champion), /already linked/);
  });
});

/* ─────────────────────────── Plans ─────────────────────────── */

const runP = (p: ContinuityPlan, steps: [PlanCommand, Actor, string?][], rto: number | null = 8): ContinuityPlan =>
  steps.reduce((r, [cmd, who, now]) => {
    const res = planApply(r, cmd, who, { ...at(now), rto });
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.plan : r;
  }, p);
const refusedP = (p: ContinuityPlan, cmd: PlanCommand, who: Actor) => {
  const res = planApply(p, cmd, who, { ...at(), rto: 8 });
  assert.equal(res.ok, false);
  return res.ok ? "" : res.error;
};
const startPlan = (): ContinuityPlan => {
  const res = newPlan({ dept: DEPT, analysisId: "BIA-LEG", title: "Contract review recovery", covers: ["BIA-LEG-P1"], riskId: "ERM-099" }, [], champion, at());
  if (!res.ok) throw new Error(res.error);
  return res.plan;
};
const steps = (m1 = 60, m2 = 120) => [{ no: 0, action: "Call the team", owner: "Head of Legal", minutes: m1 }, { no: 0, action: "Work from the paper files", owner: "Legal Champion", minutes: m2 }];
const fullPlan = (m1?: number, m2?: number) => runP(startPlan(), [[{ type: "edit", patch: { invokers: ["Head of Legal"], team: ["Head of Legal (lead)", " "], scenarios: ["Premises unavailable"], steps: steps(m1, m2) } }, champion]]);
const approvedPlan = () => runP(fullPlan(), [[{ type: "submit" }, champion], [{ type: "headApprove" }, head], [{ type: "approve" }, specialist]]);

describe("continuity plans", () => {
  it("cannot be sent without invokers, a team and steps with owner and time", () => {
    const p = startPlan();
    assert.equal(p.id, "BCP-LEG-01");
    assert.match(refusedP(p, { type: "submit" }, champion), /Name who can invoke the plan/);
    assert.equal(planProblems(p).length, 3);
    const bad = runP(p, [[{ type: "edit", patch: { invokers: ["Head of Legal"], team: ["Team"], steps: [{ no: 1, action: "Call the team", owner: "", minutes: 0 }] } }, champion]]);
    assert.deepEqual(planProblems(bad), ["Step 1: give the action, its owner and the time it takes."]);
  });

  it("follows the same path, with version, review date and history", () => {
    const p = approvedPlan();
    assert.equal(p.stage, "Approved");
    assert.equal(p.nextReview, "2027-12-15");
    assert.deepEqual(p.team, ["Head of Legal (lead)"], "blank entries are dropped");
    assert.deepEqual(p.steps.map((s) => s.no), [1, 2], "steps are numbered in order");
    assert.match(refusedP(fullPlan(), { type: "approve" }, specialist), /waiting for/);
    const withHead = runP(fullPlan(), [[{ type: "submit" }, champion]]);
    assert.match(refusedP(withHead, { type: "sendBack", reason: "" }, head), /reason/i);
    assert.match(refusedP(withHead, { type: "edit", patch: { title: "X" } }, champion), /cannot do that/);
    const v2 = runP(p, [[{ type: "revise", reason: "Shorter steps" }, champion], [{ type: "edit", patch: { steps: steps(30, 60) } }, champion]]);
    assert.equal(v2.version, 2);
    assert.equal(planInForce(v2)?.version, 1);
    assert.equal(planInForce(v2)?.steps[0].minutes, 60, "the approved steps stay in force");
    assert.equal(v2.history[v2.history.length - 1].changes?.[0].field, "Recovery steps");
  });

  it("warns when the steps take longer than the recovery time objective, and puts the warning on record", () => {
    assert.equal(planTimeWarning(fullPlan(), 8), null);
    assert.match(planTimeWarning(fullPlan(120, 150), 4) ?? "", /add up to 4h 30m, which is longer than the recovery time objective of 4h/);
    const sent = runP(fullPlan(120, 150), [[{ type: "submit" }, champion]], 4);
    assert.equal(sent.stage, "With Department Head", "a warning does not block");
    assert.match(sent.history[sent.history.length - 1].action, /Warning on record/);
  });

  it("takes its objective from the fastest process it covers (seed: 2h for the network)", () => {
    assert.equal(planRto(SEED_PLANS[0], SEED_ANALYSES), 2);
    assert.ok(planTimeWarning(SEED_PLANS[0], 2));
  });
});

/* ─────────────────────────── Invocation ─────────────────────────── */

const runI = (i: PlanInvocation, cmds: [InvocationCommand, Actor, string?][]): PlanInvocation =>
  cmds.reduce((r, [cmd, who, now]) => {
    const res = invocationApply(r, cmd, who, at(now));
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.invocation : r;
  }, i);
const refusedI = (i: PlanInvocation, cmd: InvocationCommand, who: Actor) => {
  const res = invocationApply(i, cmd, who, at());
  assert.equal(res.ok, false);
  return res.ok ? "" : res.error;
};
const invoke = (level: 2 | 3, by: Actor): PlanInvocation => {
  const res = newInvocation(approvedPlan(), { level, reason: "Office flooded", startedAt: `${TODAY}T07:00` }, [], by, { ...at(`${TODAY}T07:30`), rto: 8 });
  if (!res.ok) throw new Error(res.error);
  return res.invocation;
};

describe("plan invocation", () => {
  it("only an approved plan can be invoked, by the Head, the Specialist or the Committee", () => {
    const input = { level: 2 as const, reason: "Office flooded", startedAt: `${TODAY}T07:00` };
    assert.match((newInvocation(fullPlan(), input, [], head, { ...at(), rto: 8 }) as { error: string }).error, /Only an approved plan/);
    assert.equal(newInvocation(approvedPlan(), input, [], champion, { ...at(), rto: 8 }).ok, false);
    assert.equal(newInvocation(approvedPlan(), { ...input, reason: "" }, [], head, { ...at(), rto: 8 }).ok, false);
    assert.equal(newInvocation(approvedPlan(), { ...input, startedAt: "2027-01-01T00:00" }, [], head, { ...at(), rto: 8 }).ok, false);
    assert.equal(newInvocation(approvedPlan(), input, [invoke(2, head)], head, { ...at(), rto: 8 }).ok, false, "one open invocation per plan");
  });

  it("Level 2 needs the Department Head with the Risk Specialist", () => {
    const i = invoke(2, head);
    assert.equal(i.id, "INV-2026-01");
    assert.equal(i.status, "Awaiting authorisation");
    assert.deepEqual(authorisationsMissing(i), ["Risk Specialist"]);
    assert.ok(!invocationAllowed(i, head).has("authorise"), "the Head has already authorised");
    assert.ok(!invocationAllowed(i, committee).has("authorise"));
    assert.equal(invocationAllowed(i, head).has("tickStep"), false, "recovery steps wait for the authorisation");
    const on = runI(i, [[{ type: "authorise" }, specialist, `${TODAY}T07:45`]]);
    assert.equal(on.status, "Invoked");
    assert.equal(on.invokedAt, `${TODAY}T07:45`);
    assert.deepEqual(on.authorisations.map((x) => x.as), ["Department Head", "Risk Specialist"]);
  });

  it("Level 3 (crisis) is authorised by the Risk Committee", () => {
    const i = invoke(3, specialist);
    assert.deepEqual(authorisationsMissing(i), ["Risk Committee"]);
    assert.ok(!invocationAllowed(i, head).has("authorise"));
    assert.equal(runI(i, [[{ type: "authorise" }, committee]]).status, "Invoked");
    assert.equal(invoke(3, committee).status, "Invoked");
  });

  it("steps are ticked with the actual time, then stand-down, return to normal, lessons and close", () => {
    const on = runI(invoke(2, head), [[{ type: "authorise" }, specialist]]);
    assert.match(refusedI(on, { type: "tickStep", no: 1, doneAt: `${TODAY}T06:00` }, champion), /before the disruption began/);
    const ticked = runI(on, [[{ type: "tickStep", no: 1, doneAt: `${TODAY}T08:00` }, champion]]);
    assert.equal(ticked.steps[0].doneBy, champion.name);
    assert.match(refusedI(ticked, { type: "tickStep", no: 1, doneAt: `${TODAY}T08:10` }, champion), /already ticked/);
    assert.ok(!invocationAllowed(ticked, champion).has("standDown"), "the Champion does not stand the plan down");
    assert.match(refusedI(ticked, { type: "standDown", at: `${TODAY}T17:30`, note: "" }, head), /note/);
    const down = runI(ticked, [[{ type: "standDown", at: `${TODAY}T17:30`, note: "Working from the paper files." }, head]]);
    assert.deepEqual([invocationOutcome(down).actual, invocationOutcome(down).within], [10.5, false]);
    assert.match(invocationOutcome(down).text, /Recovered in 10h 30m, 2h 30m over the objective of 8h/);
    assert.match(down.history[down.history.length - 1].action, /1 step not ticked off/);
    const normal = runI(down, [[{ type: "returnToNormal", at: "2026-12-16T08:00", note: "Office dried out." }, head]]);
    assert.match(refusedI(normal, { type: "close" }, specialist), /at least one lesson, or say why/);
    const lesson = runI(normal, [[{ type: "addLesson", text: "Paper files were incomplete", owner: "Head of Legal", due: "2027-02-01" }, champion]]);
    assert.match(refusedI(lesson, { type: "close" }, specialist), /1 lesson has no corrective action/);
    const actioned = runI(lesson, [[{ type: "lessonAction", lessonId: "L01", actionId: "CA-200" }, champion]]);
    assert.match(refusedI(actioned, { type: "lessonAction", lessonId: "L01", actionId: "CA-201" }, champion), /already raised/);
    assert.equal(runI(actioned, [[{ type: "close" }, specialist]]).status, "Closed");
  });

  it("within the objective when recovery is faster", () => {
    const o = invocationOutcome({ startedAt: "2026-08-04T07:40", recoveredAt: "2026-08-04T13:10", rto: 8 });
    assert.deepEqual([o.actual, o.within], [5.5, true]);
    assert.equal(invocationOutcome({ startedAt: "2026-08-04T07:40", rto: 8 }).within, null);
  });
});

/* ─────────────────────────── Exercises ─────────────────────────── */

const objectives = [{ processId: "BIA-LEG-P1", process: "Contract review", rto: 8, rpo: 4 }];
const runE = (e: ContinuityExercise, cmds: [ExerciseCommand, Actor, string?][], linkedRisks: string[] = ["ERM-099"]): ContinuityExercise =>
  cmds.reduce((r, [cmd, who, now]) => {
    const res = exerciseApply(r, cmd, who, { ...at(now), objectives, linkedRisks });
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.exercise : r;
  }, e);
const refusedE = (e: ContinuityExercise, cmd: ExerciseCommand, who: Actor) => {
  const res = exerciseApply(e, cmd, who, { ...at(), objectives });
  assert.equal(res.ok, false);
  return res.ok ? "" : res.error;
};
const schedule = (): ContinuityExercise => {
  const res = newExercise({ planId: "BCP-LEG-01", type: "Tabletop", scope: "Loss of the office", date: TODAY, lead: "Head of Legal", capacityTarget: 50 }, approvedPlan(), [], champion, at());
  if (!res.ok) throw new Error(res.error);
  return res.exercise;
};
const record = (actualRto: number, actualRpo: number | null = 4, capacityReached = 60): ExerciseCommand => ({ type: "record", carriedOutOn: TODAY, measures: [{ processId: "BIA-LEG-P1", actualRto, actualRpo, capacityReached }] });

describe("exercises and tests", () => {
  it("are scheduled with a date, scope, plan and lead", () => {
    const e = schedule();
    assert.equal(e.id, "EX-2026-01");
    assert.equal(e.status, "Scheduled");
    assert.equal(exerciseOutcome(e), null);
    const input = { planId: "BCP-LEG-01", type: "Tabletop" as const, scope: "x", date: TODAY, lead: "Head of Legal" };
    assert.equal(newExercise(input, undefined, [], champion, at()).ok, false);
    assert.equal(newExercise({ ...input, date: "2026-12-01" }, approvedPlan(), [], champion, at()).ok, false, "not in the past");
    assert.equal(newExercise({ ...input, lead: "" }, approvedPlan(), [], champion, at()).ok, false);
    assert.equal(newExercise(input, approvedPlan(), [], otherHead, at()).ok, false);
    assert.match(refusedE(e, { type: "reschedule", date: "2027-01-10", reason: "" }, champion), /reason/);
  });

  it("the result is worked out from the figures, not chosen", () => {
    assert.equal(exerciseOutcome(runE(schedule(), [[record(6), head]])), "Passed");
    assert.equal(exerciseOutcome(runE(schedule(), [[record(8), head]])), "Passed", "exactly on the objective passes");
    assert.equal(exerciseOutcome(runE(schedule(), [[record(9), head]])), "Failed", "slower than the recovery time objective");
    assert.equal(exerciseOutcome(runE(schedule(), [[record(6, 6), head]])), "Failed", "data older than the recovery point objective");
    assert.equal(exerciseOutcome(runE(schedule(), [[record(6, 4, 40), head]])), "Failed", "capacity below the target");
    const found = runE(schedule(), [[record(6), head], [{ type: "addFinding", text: "Contact list out of date", owner: "Legal Champion", due: "2027-01-31" }, champion]]);
    assert.equal(exerciseOutcome(found), "Passed with findings");
    assert.match(refusedE(schedule(), { type: "record", carriedOutOn: TODAY, measures: [] }, head), /Give the figures for Contract review/);
    assert.match(refusedE(schedule(), record(6, null), head), /Give the figures/);
    assert.match(refusedE(schedule(), { ...record(6), carriedOutOn: "2026-12-30" } as ExerciseCommand, head), /future/);
  });

  it("a failed exercise names the linked enterprise risks to review; a passed one does not", () => {
    const failed = runE(schedule(), [[record(12), head]]);
    assert.deepEqual(failed.riskFlagged, ["ERM-099"]);
    const h = failed.history[failed.history.length - 1];
    assert.match(h.action, /Result: Failed\. Review asked for on ERM-099/);
    assert.match(h.reason ?? "", /recovered in 12h against an objective of 8h/);
    assert.equal(runE(schedule(), [[record(6), head]]).riskFlagged, undefined);
    assert.equal(runE(schedule(), [[record(12), head]], []).riskFlagged, undefined);
  });

  it("closes only when every finding has a corrective action, and each finding takes one action", () => {
    const found = runE(schedule(), [[record(6), head], [{ type: "addFinding", text: "Contact list out of date", owner: "Legal Champion", due: "2027-01-31" }, champion]]);
    assert.match(refusedE(found, { type: "close" }, specialist), /1 finding has no corrective action/);
    assert.ok(!exerciseAllowed(found, champion).has("close"));
    const actioned = runE(found, [[{ type: "findingAction", findingId: "F01", actionId: "CA-300" }, champion]]);
    assert.match(refusedE(actioned, { type: "findingAction", findingId: "F01", actionId: "CA-301" }, champion), /CA-300 was already raised/);
    const closed = runE(actioned, [[{ type: "close" }, specialist]]);
    assert.equal(closed.status, "Closed");
    assert.equal(exerciseAllowed(closed, specialist).size, 0);
    const failedBare = runE(schedule(), [[record(12), head]]);
    assert.match(refusedE(failedBare, { type: "close" }, specialist), /needs at least one finding/);
  });

  it("measures the processes of the approved plan and finds the linked risks (seed)", () => {
    const plan = SEED_PLANS[0];
    assert.deepEqual(exerciseObjectives(plan, SEED_ANALYSES).map((o) => [o.processId, o.rto, o.rpo]), [["BIA-IT-P3", 2, 0], ["BIA-IT-P4", 4, 1]]);
    assert.deepEqual(linkedRiskIds(plan, SEED_ANALYSES), ["ERM-010"]);
    assert.deepEqual(linkedRiskIds(SEED_PLANS[2], SEED_ANALYSES), ["ERM-005"]);
  });

  it("exercise overdue is derived: a plan for critical processes is exercised at least yearly", () => {
    const state = { analyses: SEED_ANALYSES, plans: SEED_PLANS, exercises: SEED_EXERCISES };
    const due = exercisesDue(state, TODAY);
    assert.deepEqual(due.map((d) => [d.planId, d.last, d.due, d.overdue]), [
      ["BCP-IT-01", "2025-11-12", "2026-11-12", true],
      ["BCP-IT-02", "2026-09-15", "2027-09-15", false],
      ["BCP-OPS-01", "2026-11-18", "2027-11-18", false],
    ]);
    assert.equal(due[0].next, "2026-12-17");
    assert.equal(exercisesDue(state, "2026-11-01")[0].overdue, false);
  });
});

/* ─────────────────────────── Readiness, tasks, seeds ─────────────────────────── */

const seed: ContinuityState = { analyses: SEED_ANALYSES, plans: SEED_PLANS, exercises: SEED_EXERCISES, invocations: SEED_INVOCATIONS };

describe("continuity readiness", () => {
  it("counts critical and high processes with an approved analysis, an approved plan and a passed exercise in 12 months", () => {
    const r = continuityReadiness(seed, TODAY);
    assert.deepEqual([r.total, r.analysisApproved, r.planApproved, r.exercised, r.ready, r.pct], [8, 7, 6, 4, 4, 50]);
    assert.deepEqual(r.gaps.map((g) => g.processId), ["BIA-IT-P3", "BIA-IT-P4", "BIA-IT-P5", "BIA-FIN-P1"]);
    assert.deepEqual(r.gaps[2].missing, ["no continuity plan", "no passed exercise in the last 12 months"]);
    assert.deepEqual(r.gaps[3].missing, ["impact analysis not approved", "continuity plan not approved yet", "no passed exercise in the last 12 months"]);
  });

  it("moves with the records: an exercise older than 12 months stops counting, a failed one never counts", () => {
    assert.equal(continuityReadiness(seed, "2026-11-01").exercised, 4, "the November 2025 test still counts on 1 November 2026, the November 2026 one is not held yet");
    assert.equal(continuityReadiness(seed, "2027-12-01").exercised, 0);
    const failed = { ...seed, exercises: seed.exercises.map((e) => (e.id === "EX-2026-02" ? { ...e, measures: e.measures.map((m) => ({ ...m, actualRto: 30 })) } : e)) };
    assert.equal(continuityReadiness(failed, TODAY).exercised, 2);
    assert.equal(continuityReadiness({ analyses: [], plans: [], exercises: [] }, TODAY).pct, 0);
  });
});

describe("continuity tasks", () => {
  const tasksOf = (a: Actor) => continuityTasks(seed, a, TODAY).map((t) => `${t.id}: ${t.what}`);
  it("gives each person the work that is waiting for them", () => {
    assert.deepEqual(tasksOf({ ...otherHead }), ["BIA-FIN: Sign off the impact analysis or send it back"]);
    const opsChampion: Actor = { name: "Operations Champion", title: "Champion", role: "Risk / BCM Champion", dept: "Operations" };
    const ops = continuityTasks(seed, opsChampion, TODAY);
    assert.ok(ops.some((t) => t.id === "BIA-OPS" && /yearly review/.test(t.what) && t.due === "2026-12-20" && !t.overdue));
    assert.ok(ops.some((t) => t.id === "EX-2026-02" && /1 finding without one/.test(t.what)));
    assert.ok(ops.some((t) => t.id === "INV-2026-01" && /1 lesson without one/.test(t.what)));
    const itChampion: Actor = { name: "Information Technology Champion", title: "Champion", role: "Risk / BCM Champion", dept: "Information Technology" };
    const itTasks = continuityTasks(seed, itChampion, TODAY);
    assert.ok(itTasks.some((t) => t.id === "EX-2026-03" && t.due === "2026-12-17" && t.tab === "Testing & Exercises"));
    assert.ok(itTasks.some((t) => t.id === "BCP-IT-01" && /yearly review/.test(t.what) && t.overdue && t.sev === "high"));
    assert.equal(itTasks[0].overdue, true, "overdue work comes first");
    assert.deepEqual(tasksOf(staff), []);
    assert.deepEqual(tasksOf(committee), []);
    const spec = continuityTasks(seed, { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" }, TODAY);
    assert.ok(spec.some((t) => /IT cannot meet the recovery need for CRM system/.test(t.what)));
    assert.ok(!spec.some((t) => /Sign off/.test(t.what)));
  });

  it("asks for the yearly exercise to be scheduled when it is overdue and none is planned", () => {
    const none = { ...seed, exercises: seed.exercises.filter((e) => e.id !== "EX-2026-03") };
    const t = continuityTasks(none, { name: "Head of Information Technology", title: "Head", role: "Department Head", dept: "Information Technology" }, TODAY);
    assert.ok(t.some((x) => x.id === "BCP-IT-01" && x.what === "Schedule the yearly exercise of this plan" && x.overdue));
  });
});

describe("sample records", () => {
  it("criticality always follows the method: 2–8h Critical, over 8 and under 48h High, 48h and over Non-critical", () => {
    for (const a of SEED_ANALYSES)
      for (const p of a.processes) {
        const rto = effectiveRto(p);
        assert.equal(effectiveCriticality(p), critFromRTO(rto), `${a.id} ${p.title}`);
        if (!p.override) assert.equal(rto, calcRTO(p.impacts));
        const mtpd = calcMTPD(p.impacts);
        assert.ok(rto != null && mtpd != null && rto < mtpd, `${p.title}: recovery time below the tolerable period`);
      }
    const payroll = BIA_ROWS.find((r) => r.id === "BIA-FIN-P1");
    assert.deepEqual([payroll?.rto, payroll?.critical], [24, false], "a 24-hour process is High, not Critical");
    assert.equal(processRows(SEED_ANALYSES).find((r) => r.id === "BIA-FIN-P1")?.criticality, "High");
  });

  it("the older shapes are worked out from the same records", () => {
    assert.equal(BIA_ROWS.length, SEED_ANALYSES.reduce((n, a) => n + a.processes.length, 0));
    assert.deepEqual(BIA_FULL.map((b) => [b.id, b.status]), [["BIA-IT", "Approved"], ["BIA-OPS", "Approved"], ["BIA-FIN", "Under Review"], ["BIA-HC", "Not Started"]]);
    assert.deepEqual(BCPS.map((b) => [b.id, b.status, b.lastTest]), [["BCP-IT-01", "Approved", "2025-11-12"], ["BCP-IT-02", "Approved", "2026-09-15"], ["BCP-OPS-01", "Approved", "2026-11-18"], ["BCP-FIN-01", "Draft", null]]);
    for (const b of BCPS) for (const id of b.covers ?? []) assert.ok(BIA_ROWS.some((r) => r.id === id), `${b.id} covers a process that exists`);
    assert.deepEqual(BIA_RISK_LINKS, [{ processId: "BIA-IT-P4", riskId: "ERM-010" }, { processId: "BIA-IT-P5", riskId: "ERM-001" }, { processId: "BIA-OPS-P1", riskId: "ERM-005" }]);
    for (const e of SEED_EXERCISES) for (const m of e.measures) assert.equal(m.rto, BIA_ROWS.find((r) => r.id === m.processId)?.rto, `${e.id} measures against the objective in the analysis`);
  });

  it("show every stage: an analysis with the Head, approved ones, an exercise with a finding waiting for its action", () => {
    assert.deepEqual(SEED_ANALYSES.map((a) => a.stage), ["Approved", "Approved", "With Department Head", "Draft"]);
    assert.deepEqual(SEED_EXERCISES.map((e) => [e.status, exerciseOutcome(e)]), [["Closed", "Passed"], ["Closed", "Passed"], ["Carried out", "Passed with findings"], ["Scheduled", null]]);
    assert.equal(itGaps(SEED_ANALYSES).length, 3);
    assert.equal(invocationOutcome(SEED_INVOCATIONS[0]).within, true);
    assert.equal(hoursText(0.25), "15 min");
    assert.equal(hoursText(5.5), "5h 30m");
    assert.equal(hoursText(168), "1 wk");
  });
});
