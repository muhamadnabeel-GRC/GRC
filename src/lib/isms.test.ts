import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ASSETS, INFOSEC_RISKS } from "../data/assets";
import {
  ANNEX_A, SOA_THEMES, actionSeed, allowedAsset, allowedRisk, allowedSoa, applyAsset, applyRisk, applySoa, clsOf, controlRisks, escalationInput, ismsTasks, newAsset, newAssetRisk,
  ratingOf, residualOf, riskProgress, riskWaitingOn, riskWf, seedSoa, soaCountText, soaCounts, soaInForce, soaOpen, treatmentLimit, treatmentOf, withActionIds,
  type Actor, type AssetCommand, type AssetRiskInput, type RiskCommand, type RiskCtx, type SoaCommand, type SoaStatement,
} from "./isms";
import { residualClass } from "./methodology";
import { DEFAULT_SETTINGS, addMonths, isAboveAppetite } from "./settings";
import type { Asset, InfosecRisk } from "../types/domain";

const DEPT = "Information Technology";
const champion: Actor = { name: "Information Technology Champion", title: "Champion", role: "Risk / BCM Champion", dept: DEPT };
const head: Actor = { name: "Head of Information Technology", title: "Head", role: "Department Head", dept: DEPT };
const otherHead: Actor = { name: "Head of Finance", title: "Head", role: "Department Head", dept: "Finance" };
const lead: Actor = { name: "Amira Hassan", title: "Risk Specialist", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Chair", title: "Risk Committee", role: "Risk Committee", dept: "GRC" };
const staff: Actor = { name: "Officer", title: "Officer", role: "Normal Staff", dept: DEPT };

const NOW = "2026-03-02T09:00";
const ctx = (now = NOW): RiskCtx => ({ now, settings: DEFAULT_SETTINGS, dept: DEPT });

/* ─────────────────────────── helpers ─────────────────────────── */

const runAsset = (asset: Asset, steps: [AssetCommand, Actor, string?][]): Asset =>
  steps.reduce((x, [cmd, who, now]) => {
    const res = applyAsset(x, cmd, who, now ?? NOW);
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.asset : x;
  }, asset);

const run = (risk: InfosecRisk, steps: [RiskCommand, Actor, string?][]): InfosecRisk =>
  steps.reduce((x, [cmd, who, now]) => {
    const res = applyRisk(x, cmd, who, ctx(now));
    assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
    return res.ok ? res.risk : x;
  }, risk);
const refused = (risk: InfosecRisk, cmd: RiskCommand, who: Actor, now?: string): string => {
  const res = applyRisk(risk, cmd, who, ctx(now));
  assert.equal(res.ok, false, `${cmd.type} by ${who.name} should be refused`);
  return res.ok ? "" : res.error;
};

const input = (over: Partial<AssetRiskInput> = {}): AssetRiskInput => ({
  asset: "ERP Core", threat: "Ransomware", vuln: "Unpatched middleware components", owner: "Jin Park", impact: 5, likelihood: 4, affects: ["I", "A"], ctrl: 6, controls: "Endpoint protection; weekly patch window", ...over,
});
const draft = (by: Actor = champion, over: Partial<AssetRiskInput> = {}): InfosecRisk => {
  const res = newAssetRisk(input(over), INFOSEC_RISKS, by, ctx());
  assert.ok(res.ok, res.ok ? "" : res.error);
  return res.ok ? res.risk : INFOSEC_RISKS[0];
};
/** Impact 5 / likelihood 4 with a fair control: Active Management, above appetite. */
const recordedAbove = () => run(draft(), [[{ type: "submit" }, champion], [{ type: "record" }, lead]]);
/** Impact 4 / likelihood 4 with a fair control: Continuous Review, above appetite. */
const recordedCR = () => run(draft(champion, { impact: 4, likelihood: 4 }), [[{ type: "submit" }, champion], [{ type: "record" }, lead]]);
/** Impact 3 / likelihood 2 with a good control: within appetite. */
const recordedWithin = () => run(draft(champion, { impact: 3, likelihood: 2, ctrl: 3 }), [[{ type: "submit" }, champion], [{ type: "record" }, lead]]);

/* ─────────────────────────── asset register ─────────────────────────── */

describe("asset register", () => {
  const base = { name: "Payments Gateway", type: "Application", owner: "Jin Park", dept: DEPT, C: 4, I: 4, A: 5, classification: "Confidential" };

  it("needs a name, an owner and a department", () => {
    const res = newAsset({ ...base, owner: " " }, ASSETS, champion, NOW);
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.error, /asset owner/);
    assert.equal(newAsset({ ...base, dept: "" }, ASSETS, lead, NOW).ok, false);
  });

  it("refuses a name that is already used and people from another department", () => {
    assert.match((newAsset({ ...base, name: "erp core" }, ASSETS, champion, NOW) as { error: string }).error, /already in the inventory/);
    assert.equal(newAsset(base, ASSETS, otherHead, NOW).ok, false);
    assert.equal(newAsset(base, ASSETS, staff, NOW).ok, false);
  });

  it("registered by the department, the classification goes to the information security lead", () => {
    const res = newAsset(base, ASSETS, champion, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.asset.id, "AST-06");
    assert.equal(res.asset.crit, "Critical");
    assert.equal(res.asset.cls?.status, "With information security lead");
    assert.deepEqual([...allowedAsset(res.asset, lead)].sort(), ["confirm", "return"]);
    assert.equal(allowedAsset(res.asset, committee).size, 0);
    const confirmed = runAsset(res.asset, [[{ type: "confirm" }, lead]]);
    assert.equal(confirmed.cls?.status, "Confirmed");
    assert.equal(confirmed.cls?.confirmedBy, lead.name);
    assert.equal(confirmed.cls?.history.length, 2);
  });

  it("registered by the lead, it waits for the department to propose", () => {
    const res = newAsset(base, ASSETS, lead, NOW);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.asset.cls?.status, "Not proposed");
    assert.equal(allowedAsset(res.asset, lead).size, 0, "the lead cannot propose and confirm alone");
    const proposed = runAsset(res.asset, [[{ type: "propose", C: 5, I: 4, A: 5, classification: "Restricted", crit: "Critical" }, head]]);
    assert.equal(proposed.C, 5);
    assert.equal(proposed.cls?.status, "With information security lead");
  });

  it("an asset from the earlier inventory reads as confirmed", () => {
    const a: Asset = { ...ASSETS[0], cls: undefined };
    assert.equal(clsOf(a).status, "Confirmed");
    assert.ok(allowedAsset(a, champion).has("propose"));
  });

  it("changing a confirmed classification needs a reason and confirmation again; the confirmed one stays in force meanwhile", () => {
    const a: Asset = { ...ASSETS[0], cls: undefined };
    const change = { type: "propose" as const, C: 5, I: 5, A: 5, classification: "Restricted", crit: "Critical" };
    const noReason = applyAsset(a, change, champion, NOW);
    assert.equal(noReason.ok, false);
    assert.match(noReason.ok ? "" : noReason.error, /reason/i);
    const same = applyAsset(a, { type: "propose", C: a.C, I: a.I, A: a.A, classification: a.classification, crit: a.crit, reason: "Annual check" }, champion, NOW);
    assert.equal(same.ok, false);

    const proposed = runAsset(a, [[{ ...change, reason: "Now holds payroll data" }, champion]]);
    assert.equal(proposed.C, 4, "confirmed rating still in force");
    assert.equal(proposed.cls?.pending?.C, 5);
    assert.equal(proposed.cls?.status, "With information security lead");

    const back = runAsset(proposed, [[{ type: "return", reason: "Payroll data is masked" }, lead]]);
    assert.equal(back.cls?.status, "Returned");
    assert.equal(back.C, 4);
    assert.equal(applyAsset(proposed, { type: "return", reason: " " }, lead, NOW).ok, false, "a reason is required to send back");

    const confirmed = runAsset(proposed, [[{ type: "confirm", note: "Agreed" }, lead]]);
    assert.equal(confirmed.C, 5);
    assert.equal(confirmed.classification, "Restricted");
    assert.equal(confirmed.cls?.pending, undefined);
    assert.equal(confirmed.cls?.status, "Confirmed");
    const last = confirmed.cls!.history.at(-1)!;
    assert.ok(last.changes?.some((c) => c.field === "Confidentiality" && c.before === "4" && c.after === "5"));
    assert.equal(confirmed.cls!.history.length, 2);

    const withdrawn = runAsset(proposed, [[{ type: "withdraw" }, head]]);
    assert.equal(withdrawn.cls?.status, "Confirmed");
    assert.equal(withdrawn.cls?.pending, undefined);
  });

  it("only the owner's department proposes and only the lead confirms", () => {
    const a: Asset = { ...ASSETS[0], cls: undefined };
    assert.equal(allowedAsset(a, otherHead).size, 0);
    assert.equal(allowedAsset(a, staff).size, 0);
    assert.equal(applyAsset(a, { type: "confirm" }, lead, NOW).ok, false);
  });
});

/* ─────────────────────────── asset risks ─────────────────────────── */

describe("asset risk: entry and review", () => {
  it("is saved as a draft with the score worked out the way the module always has", () => {
    const r = draft();
    assert.equal(r.id, "IS-06");
    assert.equal(r.wf?.status, "Draft");
    assert.equal(r.inherent, 9, "impact 5 + likelihood 4");
    assert.deepEqual([r.C, r.I, r.A], [1, 5, 5]);
    assert.equal(residualOf(r), residualClass(9, 6));
    assert.equal(residualOf(r), "Active Management");
  });

  it("reads the parts back from a risk that carries a score only", () => {
    const legacy: InfosecRisk = { ...INFOSEC_RISKS[0], impact: undefined, likelihood: undefined, affects: undefined, wf: undefined };
    const x = ratingOf(legacy);
    assert.equal(x.impact + x.likelihood, legacy.inherent);
    assert.deepEqual(x.affects, ["C", "I", "A"]);
    assert.equal(riskWf(legacy).status, "Recorded");
    assert.equal(treatmentOf(legacy, DEFAULT_SETTINGS, "2026-03-02").code, "required");
  });

  it("cannot be drafted by someone outside the asset's department", () => {
    assert.equal(newAssetRisk(input(), INFOSEC_RISKS, otherHead, ctx()).ok, false);
    assert.equal(newAssetRisk(input(), INFOSEC_RISKS, staff, ctx()).ok, false);
    assert.equal(newAssetRisk(input({ threat: " " }), INFOSEC_RISKS, champion, ctx()).ok, false);
  });

  it("names what is missing before it can be sent", () => {
    const r = draft(champion, { vuln: "", affects: [], controls: "" });
    const msg = refused(r, { type: "submit" }, champion);
    assert.match(msg, /vulnerability/);
    assert.match(msg, /affected/);
    assert.match(msg, /existing controls/);
    const fixed = run(r, [[{ type: "edit", patch: { vuln: "Unpatched middleware", affects: ["A"], controls: "None" } }, champion]]);
    assert.deepEqual([fixed.C, fixed.I, fixed.A], [1, 1, 5]);
    assert.ok(fixed.wf!.history.at(-1)!.changes!.some((c) => c.field === "Vulnerability"));
    assert.equal(applyRisk(fixed, { type: "submit" }, champion, ctx()).ok, true);
  });

  it("goes Draft → information security lead → Recorded, with a history line for each step", () => {
    const sent = run(draft(), [[{ type: "submit" }, champion]]);
    assert.equal(sent.wf?.status, "With information security lead");
    assert.deepEqual([...allowedRisk(sent, lead, ctx())].sort(), ["record", "return"]);
    assert.equal(allowedRisk(sent, head, ctx()).size, 0);
    assert.ok(allowedRisk(sent, champion, ctx()).has("withdraw"));
    const rec = run(sent, [[{ type: "record", note: "Agreed with the rating" }, lead]]);
    assert.equal(rec.wf?.status, "Recorded");
    assert.equal(rec.wf?.recordedBy, lead.name);
    assert.deepEqual(rec.wf!.history.map((h) => h.to), ["Draft", "With information security lead", "Recorded"]);
    assert.ok(rec.wf!.history.at(-1)!.changes!.some((c) => c.field === "Appetite check" && /Above appetite/.test(c.after)));
  });

  it("can be sent back only with a reason, then changed and sent again", () => {
    const sent = run(draft(), [[{ type: "submit" }, champion]]);
    assert.match(refused(sent, { type: "return", reason: "" }, lead), /reason/i);
    const back = run(sent, [[{ type: "return", reason: "Likelihood looks too high" }, lead]]);
    assert.equal(back.wf?.status, "Returned");
    assert.equal(back.wf!.history.at(-1)!.reason, "Likelihood looks too high");
    assert.ok(allowedRisk(back, champion, ctx()).has("edit"));
    const again = run(back, [[{ type: "edit", patch: { likelihood: 3 } }, champion], [{ type: "submit" }, head]]);
    assert.equal(again.inherent, 8);
    assert.equal(again.wf?.status, "With information security lead");
  });

  it("two-person rule: the lead's own entry is reviewed by the Department Head", () => {
    const sent = run(draft(lead), [[{ type: "submit" }, lead]]);
    assert.equal(sent.wf?.status, "With Department Head");
    assert.equal(allowedRisk(sent, lead, ctx()).has("record"), false);
    assert.ok(allowedRisk(sent, head, ctx()).has("record"));
    assert.equal(run(sent, [[{ type: "record" }, head]]).wf?.recordedBy, head.name);
    // and nobody records what they sent themselves
    const forged: InfosecRisk = { ...sent, wf: { ...sent.wf!, status: "With information security lead" } };
    assert.match(refused(forged, { type: "record" }, lead), /someone else/);
  });
});

describe("asset risk: appetite check and treatment decision", () => {
  it("within appetite: monitoring only, with the next review date set", () => {
    const r = recordedWithin();
    const t = treatmentOf(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(isAboveAppetite(residualOf(r), DEFAULT_SETTINGS), false);
    assert.equal(t.code, "within");
    assert.equal(r.wf?.nextReview, addMonths("2026-03-02", DEFAULT_SETTINGS.reviewMonths[residualOf(r)]));
    assert.equal(r.wf?.treatmentDue, undefined);
    const can = allowedRisk(r, champion, ctx());
    assert.equal(can.has("reduce"), false);
    assert.equal(can.has("requestAcceptance"), false);
    assert.ok(can.has("review"));
  });

  it("above appetite: a treatment decision is required, with the date actions must be due by", () => {
    const r = recordedAbove();
    const t = treatmentOf(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.equal(t.code, "required");
    assert.equal(t.actionNeeded, true);
    assert.equal(r.wf?.aboveSince, "2026-03-02");
    assert.equal(r.wf?.treatmentDue, "2026-11-02");
    assert.equal(treatmentLimit(r, DEFAULT_SETTINGS, "2026-05-01"), "2026-11-02");
    for (const k of ["reduce", "requestAcceptance", "transferOrAvoid"] as const) assert.ok(allowedRisk(r, champion, ctx()).has(k), k);
    assert.equal(allowedRisk(r, staff, ctx()).size, 0);
  });

  it("follows the appetite limit in the settings", () => {
    const r = recordedCR();
    assert.equal(residualOf(r), "Continuous Review");
    assert.equal(treatmentOf(r, { ...DEFAULT_SETTINGS, appetiteLimit: "Continuous Review" }, "2026-03-02").code, "within");
  });

  it("Reduce needs controls and an action with an owner and a due date inside the time allowed", () => {
    const r = recordedAbove();
    const act = { desc: "Patch the middleware", owner: "Jin Park", due: "2026-09-30", control: "A.8.8" };
    assert.match(refused(r, { type: "reduce", controls: [], actions: [act] }, champion), /Annex A control/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.8"], actions: [] }, champion), /at least one action/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.8"], actions: [{ ...act, owner: "" }] }, champion), /owner/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.8"], actions: [{ ...act, due: "" }] }, champion), /due date/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.8"], actions: [{ ...act, due: "2026-11-03" }] }, champion), /on or before 2026-11-02/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.8"], actions: [{ ...act, due: "2026-02-01" }] }, champion), /past/);
    assert.match(refused(r, { type: "reduce", controls: ["A.8.7"], actions: [act] }, champion), /selected controls/);

    const res = applyRisk(r, { type: "reduce", controls: ["A.8.7", "A.8.8"], actions: [act] }, champion, ctx());
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.raise?.length, 1);
    assert.equal(res.risk.wf?.treatment?.decision, "Reduce");
    assert.equal(res.risk.annex, "A.8.7, A.8.8");
    assert.equal(treatmentOf(res.risk, DEFAULT_SETTINGS, "2026-03-02").code, "reducing");

    const seed = actionSeed(res.risk, res.raise![0], DEPT);
    assert.equal(seed.source, "Information security risk");
    assert.equal(seed.clause, "ISO 27001 · A.8.8");
    assert.equal(seed.status, "Open");
    assert.equal(seed.target, "2026-09-30");
    assert.equal(seed.priority, "Critical");
    assert.equal(seed.risk, null);
    assert.equal(seed.dept, DEPT);

    const linked = withActionIds(res.risk, ["CA-040"]);
    assert.equal(linked.wf?.treatment?.actions?.[0].actionId, "CA-040");
    // a later action is added to the same decision and only the new one is raised
    const more = applyRisk(linked, { type: "reduce", controls: ["A.8.7", "A.8.8"], actions: [{ ...act, desc: "Scan weekly", control: "A.8.7" }] }, head, ctx());
    assert.ok(more.ok);
    if (!more.ok) return;
    assert.equal(more.raise?.length, 1);
    assert.equal(more.risk.wf?.treatment?.actions?.length, 2);
    assert.deepEqual(controlRisks("A.8.7", [more.risk]).map((x) => x.id), [more.risk.id]);
    assert.equal(controlRisks("A.5.1", [more.risk]).length, 0);
  });

  it("Reduce is refused once the time allowed has run out", () => {
    const r = recordedAbove();
    const msg = refused(r, { type: "reduce", controls: ["A.8.8"], actions: [{ desc: "Patch", owner: "Jin Park", due: "2027-01-31", control: "A.8.8" }] }, champion, "2027-01-10T09:00");
    assert.match(msg, /time allowed for treatment ended on 2026-11-02/);
  });

  it("Accept needs a justification, what will be watched and an expiry inside the limit; the Department Head acknowledges", () => {
    const r = recordedCR();
    const ask = { type: "requestAcceptance" as const, justification: "Replacement is planned for next year", watch: "Failed patch count each month", expiry: "2026-12-31" };
    assert.match(refused(r, { ...ask, justification: "" }, champion), /Why the risk should be accepted/);
    assert.match(refused(r, { ...ask, watch: "" }, champion), /watched/);
    assert.match(refused(r, { ...ask, expiry: "2027-03-03" }, champion), /12 months at most/);
    assert.match(refused(r, { ...ask, expiry: "2026-03-02" }, champion), /future/);

    const asked = run(r, [[ask, champion]]);
    assert.equal(asked.wf?.acceptance?.status, "With Department Head");
    assert.equal(treatmentOf(asked, DEFAULT_SETTINGS, "2026-03-02").code, "acceptance-pending");
    assert.equal(allowedRisk(asked, champion, ctx()).has("reduce"), false, "no second decision while one is open");
    assert.equal(allowedRisk(asked, lead, ctx()).has("acknowledgeAcceptance"), false);
    assert.match(refused(asked, { type: "acknowledgeAcceptance", acknowledged: false }, head), /Tick the acknowledgement/);
    assert.match(refused(asked, { type: "declineAcceptance", reason: "" }, head), /reason/i);

    const ok = run(asked, [[{ type: "acknowledgeAcceptance", acknowledged: true }, head]]);
    assert.equal(ok.wf?.acceptance?.status, "Approved");
    assert.equal(ok.wf?.treatment?.decision, "Accept");
    assert.equal(treatmentOf(ok, DEFAULT_SETTINGS, "2026-12-31").code, "accepted");

    const declined = run(asked, [[{ type: "declineAcceptance", reason: "Treat it instead" }, head]]);
    assert.equal(treatmentOf(declined, DEFAULT_SETTINGS, "2026-03-02").code, "required");
  });

  it("an expired acceptance puts the risk back to treatment required, from the date alone", () => {
    const r = run(recordedCR(), [
      [{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-12-31" }, champion],
      [{ type: "acknowledgeAcceptance", acknowledged: true }, head],
    ]);
    const t = treatmentOf(r, DEFAULT_SETTINGS, "2027-01-01");
    assert.equal(t.code, "acceptance-expired");
    assert.equal(t.actionNeeded, true);
    assert.equal(t.due, "2027-08-31", "the time allowed starts again when the acceptance ends");
    const later = ctx("2027-01-05T09:00");
    assert.ok(allowedRisk(r, champion, later).has("reduce"));
    assert.ok(allowedRisk(r, champion, later).has("requestAcceptance"));
    const res = applyRisk(r, { type: "reduce", controls: ["A.8.8"], actions: [{ desc: "Replace the system", owner: "Jin Park", due: "2027-06-30", control: "A.8.8" }] }, champion, later);
    assert.ok(res.ok, res.ok ? "" : res.error);
    if (res.ok) assert.equal(res.risk.wf?.acceptance?.status, "Withdrawn");
  });

  it("at the highest level the Risk Committee decides the acceptance", () => {
    const r = recordedAbove();
    assert.equal(residualOf(r), "Active Management");
    const asked = run(r, [
      [{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-10-31" }, champion],
      [{ type: "acknowledgeAcceptance", acknowledged: true }, head],
    ]);
    assert.equal(asked.wf?.acceptance?.status, "With Risk Committee");
    assert.equal(asked.wf?.acceptance?.acknowledgedBy, head.name);
    assert.equal(asked.wf?.treatment, undefined);
    assert.ok(allowedRisk(asked, committee, ctx()).has("decideAcceptance"));
    assert.equal(allowedRisk(asked, lead, ctx()).has("decideAcceptance"), false);
    assert.match(refused(asked, { type: "decideAcceptance", approve: true, note: "" }, committee), /note/i);
    const yes = run(asked, [[{ type: "decideAcceptance", approve: true, note: "Accepted until the replacement" }, committee]]);
    assert.equal(treatmentOf(yes, DEFAULT_SETTINGS, "2026-03-02").code, "accepted");
    const no = run(asked, [[{ type: "decideAcceptance", approve: false, note: "Too exposed" }, committee]]);
    assert.equal(treatmentOf(no, DEFAULT_SETTINGS, "2026-03-02").code, "required");
  });

  it("two-person rule: a Department Head who asks for the acceptance needs the lead to agree", () => {
    const asked = run(recordedCR(), [[{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-10-31" }, head]]);
    assert.equal(asked.wf?.acceptance?.status, "With information security lead");
    assert.equal(asked.wf?.acceptance?.acknowledgedBy, head.name);
    assert.equal(allowedRisk(asked, head, ctx()).has("acknowledgeAcceptance"), false);
    const ok = run(asked, [[{ type: "decideAcceptance", approve: true, note: "Agreed" }, lead]]);
    assert.equal(ok.wf?.acceptance?.status, "Approved");
    const ended = run(ok, [[{ type: "withdrawAcceptance", reason: "Budget released for the fix" }, head]]);
    assert.equal(treatmentOf(ended, DEFAULT_SETTINGS, "2026-03-02").code, "required");
    assert.equal(ended.wf?.treatment, undefined);
  });

  it("Transfer and Avoid need a short note", () => {
    const r = recordedCR();
    assert.match(refused(r, { type: "transferOrAvoid", decision: "Transfer", note: "" }, champion), /note/);
    const t = run(r, [[{ type: "transferOrAvoid", decision: "Transfer", note: "Covered by the cyber insurance policy" }, champion]]);
    assert.equal(treatmentOf(t, DEFAULT_SETTINGS, "2026-03-02").code, "transferred");
    const a = run(r, [[{ type: "transferOrAvoid", decision: "Avoid", note: "The export function is switched off" }, head]]);
    assert.equal(treatmentOf(a, DEFAULT_SETTINGS, "2026-03-02").code, "avoided");
  });
});

describe("asset risk: re-rating and hand-offs", () => {
  it("a re-rating needs a reason and review; the recorded rating stays in force until then", () => {
    const r = recordedWithin();
    const before = residualOf(r);
    const worse = { type: "rerate" as const, impact: 5, likelihood: 4, affects: ["A" as const], ctrl: 7, controls: "Patch window suspended", reason: "" };
    assert.match(refused(r, worse, champion), /reason/i);
    const sent = run(r, [[{ ...worse, reason: "Patching stopped during the migration" }, champion]]);
    assert.equal(sent.wf?.status, "With information security lead");
    assert.equal(residualOf(sent), before);
    assert.equal(treatmentOf(sent, DEFAULT_SETTINGS, "2026-03-02").code, "within");
    assert.match(refused(sent, { type: "record" }, champion), /cannot do that/);

    const res = applyRisk(sent, { type: "record" }, lead, ctx("2026-04-01T10:00"));
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.worsened, true);
    assert.equal(residualOf(res.risk), "Active Management");
    assert.equal(res.risk.wf?.aboveSince, "2026-04-01");
    assert.equal(res.risk.wf?.pending, undefined);
    assert.equal(treatmentOf(res.risk, DEFAULT_SETTINGS, "2026-04-01").code, "required");

    const withdrawn = run(sent, [[{ type: "withdraw" }, champion]]);
    assert.equal(withdrawn.wf?.status, "Recorded");
    assert.equal(withdrawn.wf?.pending, undefined);
  });

  it("a re-rating that does not raise the level is not flagged as worse", () => {
    const r = recordedAbove();
    const sent = run(r, [[{ type: "rerate", impact: 5, likelihood: 4, affects: ["I", "A"], ctrl: 2, controls: "Patched and scanned weekly", reason: "Actions completed" }, champion]]);
    const res = applyRisk(sent, { type: "record" }, lead, ctx());
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.worsened, false);
    assert.equal(residualOf(res.risk), "Continuous Review");
    assert.equal(res.risk.wf?.aboveSince, "2026-03-02", "still above: the clock keeps running");
  });

  it("an acceptance does not cover a higher level", () => {
    const accepted = run(recordedCR(), [
      [{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-12-31" }, champion],
      [{ type: "acknowledgeAcceptance", acknowledged: true }, head],
      [{ type: "rerate", impact: 5, likelihood: 5, affects: ["A"], ctrl: 8, controls: "None working", reason: "Control failed" }, champion],
      [{ type: "record" }, lead],
    ]);
    assert.equal(residualOf(accepted), "Active Management");
    assert.equal(treatmentOf(accepted, DEFAULT_SETTINGS, "2026-03-02").code, "required");
  });

  it("escalation sends a Tier 2 information-technology risk with its source", () => {
    const r = recordedAbove();
    const x = escalationInput(r, DEPT);
    assert.equal(x.category, "Operational - Information Technology");
    assert.equal(x.tier, 2);
    assert.equal(x.dept, DEPT);
    assert.equal(x.section, "Information Security");
    assert.equal(x.source, `Information security risk ${r.id}`);
    assert.equal(x.owner, "Jin Park");
    assert.match(x.impact ?? "", /integrity, availability/);
    assert.equal(escalationInput(r, "Human Capital").section, "Recruitment");
  });

  it("linking is recorded in the history", () => {
    const r = run(recordedAbove(), [[{ type: "link", erm: "ERM-001" }, champion]]);
    assert.equal(r.erm, "ERM-001");
    assert.equal(r.linkType, "Rolls up to ERM");
    assert.match(refused(r, { type: "link", erm: "ERM-001" }, champion), /Nothing was changed/);
    assert.equal(run(r, [[{ type: "link", erm: null }, head]]).erm, null);
  });

  it("shows where it stands and who it is with", () => {
    const d = draft();
    assert.equal(riskProgress(d, DEFAULT_SETTINGS, "2026-03-02")[0].state, "current");
    assert.equal(riskWaitingOn(d, DEFAULT_SETTINGS, "2026-03-02")?.who, champion.name);
    const r = recordedAbove();
    const steps = riskProgress(r, DEFAULT_SETTINGS, "2026-03-02");
    assert.deepEqual(steps.map((s) => s.label), ["Prepared", "Reviewed", "Recorded", "Above appetite", "Treatment decision", "Review"]);
    assert.equal(steps.find((s) => s.label === "Treatment decision")?.state, "current");
    assert.match(riskWaitingOn(r, DEFAULT_SETTINGS, "2026-03-02")?.what ?? "", /Decide the treatment/);
  });
});

/* ─────────────────────────── demo data ─────────────────────────── */

describe("demo asset risks", () => {
  it("keep the scores the linkage rules read", () => {
    assert.deepEqual(INFOSEC_RISKS.map((r) => [r.id, r.erm, r.inherent, r.ctrl]), [
      ["IS-01", "ERM-001", 9, 5], ["IS-02", "ERM-001", 9, 6], ["IS-03", "ERM-001", 7, 4], ["IS-04", "ERM-007", 8, 6], ["IS-05", null, 6, 4],
    ]);
    for (const r of INFOSEC_RISKS) {
      const x = ratingOf(r);
      assert.equal(x.impact + x.likelihood, r.inherent, r.id);
    }
  });
});

/* ─────────────────────────── statement of applicability ─────────────────────────── */

describe("statement of applicability", () => {
  const run = (s: SoaStatement, steps: [SoaCommand, Actor][]): SoaStatement =>
    steps.reduce((x, [cmd, who]) => {
      const res = applySoa(x, cmd, who, NOW);
      assert.ok(res.ok, `${cmd.type} by ${who.name}: ${res.ok ? "" : res.error}`);
      return res.ok ? res.soa : x;
    }, s);

  it("lists the 93 Annex A controls in four themes: 37, 8, 14 and 34", () => {
    assert.equal(ANNEX_A.length, 93);
    const count = (t: string) => ANNEX_A.filter((c) => c.theme === t).length;
    assert.deepEqual(SOA_THEMES.map((t) => count(t.theme)), [37, 8, 14, 34]);
    assert.equal(new Set(ANNEX_A.map((c) => c.id)).size, 93);
    assert.equal(ANNEX_A[0].id, "A.5.1");
    assert.equal(ANNEX_A[36].id, "A.5.37");
    assert.equal(ANNEX_A[92].id, "A.8.34");
    assert.equal(ANNEX_A.find((c) => c.id === "A.8.8")?.title, "Management of technical vulnerabilities");
    assert.equal(ANNEX_A.find((c) => c.id === "A.5.19")?.title, "Information security in supplier relationships");
    assert.ok(ANNEX_A.every((c) => c.title.trim().length > 3));
  });

  it("starts from an approved version 1 that covers every control", () => {
    const s = seedSoa();
    const v = soaInForce(s)!;
    assert.equal(v.version, 1);
    assert.equal(soaOpen(s), null);
    assert.equal(Object.keys(v.entries).length, 93);
    const c = soaCounts(v);
    assert.equal(c.total, 93);
    assert.equal(c.applicable + c.excluded, 93);
    assert.equal(c.implemented + c.partly + c.planned + c.notImplemented, c.applicable);
    assert.deepEqual(SOA_THEMES.map((t) => soaCounts(v, t.theme).total), [37, 8, 14, 34]);
    assert.ok(Object.values(v.entries).every((e) => e.applicable || e.justification.trim()), "every exclusion is justified");
    // the six controls the earlier screen showed
    assert.equal(v.entries["A.8.7"].status, "Implemented");
    assert.equal(v.entries["A.8.13"].status, "Implemented");
    assert.equal(v.entries["A.5.19"].status, "Implemented");
    assert.equal(v.entries["A.8.8"].status, "Partly implemented");
    assert.equal(v.entries["A.5.16"].owner, "Omar Velasquez");
    assert.match(soaCountText(soaCounts(v, "People")), /^8 controls: /);
  });

  it("only the lead edits; the first edit after approval opens a new draft and the approved version stays in force", () => {
    const s = seedSoa();
    assert.ok(allowedSoa(s, lead).has("edit"));
    for (const who of [committee, head, champion, staff]) assert.equal(allowedSoa(s, who).has("edit"), false);
    assert.equal(applySoa(s, { type: "edit", control: "A.8.8", patch: { status: "Implemented" } }, head, NOW).ok, false);

    const next = run(s, [[{ type: "edit", control: "A.8.8", patch: { status: "Implemented" } }, lead]]);
    assert.equal(soaInForce(next)!.version, 1);
    assert.equal(soaInForce(next)!.entries["A.8.8"].status, "Partly implemented");
    assert.equal(soaOpen(next)!.version, 2);
    assert.equal(soaOpen(next)!.status, "Draft");
    assert.equal(soaOpen(next)!.entries["A.8.8"].status, "Implemented");
    assert.equal(next.history.length, s.history.length + 2);
    assert.deepEqual(next.history.at(-1)!.changes, [{ field: "A.8.8 · Implementation", before: "Partly implemented", after: "Implemented" }]);
  });

  it("excluding a control needs a justification", () => {
    const s = seedSoa();
    const res = applySoa(s, { type: "edit", control: "A.7.6", patch: { applicable: false } }, lead, NOW);
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.error, /why A\.7\.6 does not apply/);
    const ok = run(s, [[{ type: "edit", control: "A.7.6", patch: { applicable: false, justification: "There are no secure areas on site" } }, lead]]);
    assert.equal(soaOpen(ok)!.entries["A.7.6"].applicable, false);
    assert.equal(applySoa(s, { type: "edit", control: "A.9.1", patch: { owner: "x" } }, lead, NOW).ok, false);
  });

  it("Draft → Risk Committee → Approved, with the earlier version superseded", () => {
    const draft = run(seedSoa(), [[{ type: "edit", control: "A.8.8", patch: { status: "Implemented" } }, lead]]);
    assert.equal(applySoa(draft, { type: "approve" }, committee, NOW).ok, false, "not sent yet");
    const sent = run(draft, [[{ type: "submit" }, lead]]);
    assert.equal(soaOpen(sent)!.status, "With Risk Committee");
    assert.equal(allowedSoa(sent, lead).has("edit"), false);
    assert.equal(allowedSoa(sent, lead).has("approve"), false);
    assert.deepEqual([...allowedSoa(sent, committee)].sort(), ["approve", "return"]);
    const approved = run(sent, [[{ type: "approve", note: "Agreed" }, committee]]);
    assert.equal(soaInForce(approved)!.version, 2);
    assert.equal(soaInForce(approved)!.approvedBy, committee.name);
    assert.equal(soaOpen(approved), null);
    assert.deepEqual(approved.versions.map((v) => v.status), ["Superseded", "Approved"]);
  });

  it("the committee sends back with a reason; a draft is discarded with a reason", () => {
    const sent = run(seedSoa(), [[{ type: "edit", control: "A.8.8", patch: { status: "Implemented" } }, lead], [{ type: "submit" }, lead]]);
    assert.equal(applySoa(sent, { type: "return", reason: "" }, committee, NOW).ok, false);
    const back = run(sent, [[{ type: "return", reason: "Show the evidence for A.8.8" }, committee]]);
    assert.equal(soaOpen(back)!.status, "Returned");
    assert.ok(allowedSoa(back, lead).has("edit"));
    assert.equal(applySoa(back, { type: "discard", reason: "" }, lead, NOW).ok, false);
    const gone = run(back, [[{ type: "discard", reason: "Change no longer needed" }, lead]]);
    assert.equal(soaOpen(gone), null);
    assert.equal(soaInForce(gone)!.version, 1);
  });

  it("cannot be sent while an applicable control has no owner", () => {
    const s = run(seedSoa(), [[{ type: "edit", control: "A.8.4", patch: { applicable: true } }, lead]]);
    const res = applySoa(s, { type: "submit" }, lead, NOW);
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.error, /owner.*A\.8\.4/);
  });

  it("shows the asset risks a control treats", () => {
    const legacy: InfosecRisk = { ...INFOSEC_RISKS[0], wf: undefined };
    assert.deepEqual(controlRisks("A.8.7", [legacy]).map((r) => r.id), ["IS-01"]);
  });
});

/* ─────────────────────────── tasks ─────────────────────────── */

describe("ismsTasks", () => {
  const today = "2026-03-02";
  const assets: Asset[] = ASSETS.map((a) => ({ ...a, cls: undefined }));
  const state = (ismsRisks: InfosecRisk[], extra: Partial<Parameters<typeof ismsTasks>[0]> = {}) => ({ assets, ismsRisks, settings: DEFAULT_SETTINGS, ...extra });

  it("gives the lead the reviews and classifications to confirm", () => {
    const sent = run(draft(), [[{ type: "submit" }, champion]]);
    const res = newAsset({ name: "Payments Gateway", type: "Application", owner: "Jin Park", dept: DEPT, C: 4, I: 4, A: 5, classification: "Confidential" }, assets, champion, NOW);
    assert.ok(res.ok);
    const tasks = ismsTasks(state([sent], { assets: [...assets, ...(res.ok ? [res.asset] : [])] }), lead, today);
    assert.deepEqual(tasks.map((t) => t.id).sort(), ["AST-06:confirm", "IS-06:review"]);
    assert.ok(tasks.every((t) => t.title && t.what && typeof t.overdue === "boolean"));
    assert.equal(ismsTasks(state([sent]), champion, today).length, 0);
  });

  it("gives the department the treatment decision, and flags an expired acceptance as overdue", () => {
    const r = recordedCR();
    const t = ismsTasks(state([r]), champion, today);
    assert.equal(t.length, 1);
    assert.equal(t[0].id, "IS-06:treatment");
    assert.equal(t[0].sev, "high");
    assert.equal(t[0].due, "2026-11-02");
    assert.equal(t[0].overdue, false);
    assert.equal(ismsTasks(state([r]), otherHead, today).length, 0);

    const accepted = run(r, [
      [{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-12-31" }, champion],
      [{ type: "acknowledgeAcceptance", acknowledged: true }, head],
    ]);
    assert.equal(ismsTasks(state([accepted]), head, "2026-06-01").length, 0);
    const late = ismsTasks(state([accepted]), head, "2027-01-02");
    assert.equal(late[0].id, "IS-06:treatment");
    assert.equal(late[0].overdue, true);
    assert.match(late[0].what, /expired/);
  });

  it("gives the Department Head the acknowledgement and the Risk Committee its decisions", () => {
    const asked = run(recordedAbove(), [[{ type: "requestAcceptance", justification: "Replacement planned", watch: "Monthly patch report", expiry: "2026-10-31" }, champion]]);
    assert.deepEqual(ismsTasks(state([asked]), head, today).map((t) => t.id), ["IS-06:acknowledge"]);
    const acked = run(asked, [[{ type: "acknowledgeAcceptance", acknowledged: true }, head]]);
    const soa = (() => {
      const a = applySoa(seedSoa(), { type: "edit", control: "A.8.8", patch: { status: "Implemented" } }, lead, NOW);
      assert.ok(a.ok);
      const b = a.ok ? applySoa(a.soa, { type: "submit" }, lead, NOW) : a;
      assert.ok(b.ok);
      return b.ok ? b.soa : seedSoa();
    })();
    assert.deepEqual(ismsTasks(state([acked], { soa }), committee, today).map((t) => t.id).sort(), ["IS-06:decide", "SOA-2:approve"]);
    assert.equal(ismsTasks(state([acked], { soa }), staff, today).length, 0);
  });

  it("gives a draft back to the person preparing it", () => {
    const d = draft();
    assert.deepEqual(ismsTasks(state([d]), champion, today).map((t) => t.id), ["IS-06:draft"]);
    assert.equal(ismsTasks(state([d]), lead, today).length, 0);
  });
});
