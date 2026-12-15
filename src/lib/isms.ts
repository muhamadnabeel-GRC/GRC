/**
 * Information security (ISO 27001) workflow rules.
 *
 * Three records are covered here:
 *  - an asset's classification: proposed by the owner's department and
 *    confirmed by the information security lead;
 *  - an asset risk: prepared, reviewed and recorded, then compared with the
 *    risk appetite. Above appetite it needs a treatment decision (reduce,
 *    accept, transfer or avoid);
 *  - the Statement of Applicability: the 93 Annex A controls, kept in
 *    versions that the Risk Committee approves.
 *
 * In this prototype the Risk Specialist acts as the information security lead.
 *
 * Pure rules, no screen or storage code: the stores apply them and the
 * screens ask the `allowed…()` functions which buttons to show. Every step
 * that goes through adds a dated line to the record's own history.
 */
import { SECTIONS } from "@/data/org";
import { ATTENTION_LEVELS, RESIDUAL_RISK_LEVEL, controlAdequacyLabel, inherentRating, inherentScore, residualClass } from "@/lib/methodology";
import type { Actor, RaiseInput } from "@/lib/riskWorkflow";
import { addMonths, isAboveAppetite } from "@/lib/settings";
import type {
  Asset, AssetClassRecord, AssetRatings, AssetRiskAcceptance, AssetRiskAcceptanceStatus, AssetRiskAction, AssetRiskRating, AssetRiskStatus, AssetRiskWorkflow,
  ChangeEntry, CiaProperty, CorrectiveAction, GrcSettings, InfosecRisk, ResidualClass,
} from "@/types/domain";

export type { Actor } from "@/lib/riskWorkflow";

/** How the reviewing role is named on screen. */
export const LEAD = "information security lead (Risk Specialist)";
const LEAD_SHORT = "information security lead";
const LEGACY = "Carried over from the earlier register";

/* ─────────────────────────── Roles ─────────────────────────── */

export const isLead = (a: Actor) => a.role === "GRC Administrator";
export const isCommittee = (a: Actor) => a.role === "Risk Committee";
export const isHeadOf = (a: Actor, dept: string) => a.role === "Department Head" && a.dept === dept;
export const isChampionOf = (a: Actor, dept: string) => a.role === "Risk / BCM Champion" && a.dept === dept;
/** The owner's department: its Champion or its Head. */
const ofDept = (a: Actor, dept: string) => isHeadOf(a, dept) || isChampionOf(a, dept);

/* ─────────────────────────── Small helpers ─────────────────────────── */

const need = (v: string | undefined, what: string): string | null => (v && v.trim() ? null : `${what} is required.`);
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const day = (now: string) => now.slice(0, 10);
const entry = (a: Actor, now: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: now, by: a.name, role: a.title, action, ...extra });
const lowerFirst = (t: string) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
/** Residual levels from least (1) to most serious (4). */
const rank = (c: ResidualClass) => ATTENTION_LEVELS.length - ATTENTION_LEVELS.indexOf(c);
const scale = (v: number, max: number) => Number.isInteger(v) && v >= 1 && v <= max;

const diff = (before: Record<string, unknown>, after: Record<string, unknown>, labels: Record<string, string>) =>
  Object.keys(labels)
    .filter((k) => after[k] !== undefined && String(after[k] ?? "") !== String(before[k] ?? ""))
    .map((k) => ({ field: labels[k], before: String(before[k] ?? "") || "—", after: String(after[k] ?? "") || "—" }));

/* ═══════════════════════════ 1 · Asset register ═══════════════════════════ */

export const ASSET_TYPES = ["Application", "Database", "Server", "Endpoint", "Network Device", "Cloud Service", "Information Record", "Facility", "Supplier Service"] as const;
export const INFO_CLASSES = ["Public", "Internal", "Confidential", "Restricted"] as const;
export const CRIT_CLASSES = ["Low", "Medium", "High", "Critical"] as const;

/** The criticality that results from the three ratings: the highest of them decides. */
export const critFromRatings = (C: number, I: number, A: number): string => {
  const mx = Math.max(C, I, A);
  return mx >= 5 ? "Critical" : mx >= 4 ? "High" : mx >= 3 ? "Medium" : "Low";
};

export const ratingsOf = (a: Asset): AssetRatings => ({ C: a.C, I: a.I, A: a.A, classification: a.classification, crit: a.crit });

/** The classification record of an asset. Assets saved before the workflow existed are read as confirmed. */
export const clsOf = (a: Asset): AssetClassRecord => a.cls ?? { status: "Confirmed", confirmedBy: LEGACY, confirmedAt: "", history: [] };

/** True when a confirmed classification is in force (also while a change to it is being decided). */
export const classificationConfirmed = (a: Asset) => !!clsOf(a).confirmedBy;

/** Short status for a chip. */
export const classificationLabel = (a: Asset): { label: string; tone: "ok" | "warn" | "bad" | "muted" } => {
  const c = clsOf(a);
  const confirmed = !!c.confirmedBy;
  switch (c.status) {
    case "Confirmed": return { label: "Classification confirmed", tone: "ok" };
    case "With information security lead": return { label: confirmed ? "Change awaiting confirmation" : "Awaiting confirmation", tone: "warn" };
    case "Returned": return { label: confirmed ? "Change sent back" : "Sent back to the department", tone: "bad" };
    default: return { label: "Classification not proposed yet", tone: "muted" };
  }
};

export interface NewAssetInput extends Omit<AssetRatings, "crit"> {
  name: string;
  type: string;
  owner: string;
  dept: string;
  crit?: string;
  rto?: string;
  rpo?: string;
  supports?: string[];
}

/** What is missing before an asset can be registered. */
export const assetGaps = (a: Pick<NewAssetInput, "name" | "owner" | "dept">): string[] => {
  const gaps: string[] = [];
  if (!a.name?.trim() || a.name.trim().length < 2) gaps.push("the asset name");
  if (!a.owner?.trim() || a.owner.trim() === "—") gaps.push("an asset owner");
  if (!a.dept?.trim()) gaps.push("the department");
  return gaps;
};

export const nextAssetId = (existing: Pick<Asset, "id">[]): string => {
  const n = Math.max(0, ...existing.map((a) => parseInt(a.id.replace(/\D/g, ""), 10) || 0)) + 1;
  return `AST-${String(n).padStart(2, "0")}`;
};

const ratingsError = (r: AssetRatings): string | null => {
  if (!scale(r.C, 5) || !scale(r.I, 5) || !scale(r.A, 5)) return "Rate confidentiality, integrity and availability from 1 to 5.";
  if (!(INFO_CLASSES as readonly string[]).includes(r.classification)) return "Choose the information class.";
  if (!(CRIT_CLASSES as readonly string[]).includes(r.crit)) return "Choose the criticality.";
  return null;
};

const ratingText = (r: AssetRatings) => `C${r.C} · I${r.I} · A${r.A} · ${r.classification} · ${r.crit}`;
const RATING_LABELS: Record<string, string> = { C: "Confidentiality", I: "Integrity", A: "Availability", classification: "Information class", crit: "Criticality" };

export type AssetResult = { ok: true; asset: Asset } | { ok: false; error: string };

/**
 * A new asset record. Registered by the owner's department the classification
 * goes straight to the information security lead; registered by the lead it
 * waits for the department to propose it.
 */
export const newAsset = (input: NewAssetInput, existing: Asset[], a: Actor, now: string): AssetResult => {
  const gaps = assetGaps(input);
  if (gaps.length) return { ok: false, error: `Before registering, add ${gaps.join(", ")}.` };
  if (!isLead(a) && !ofDept(a, input.dept)) return { ok: false, error: `Only the Champion or Head of ${input.dept}, or the ${LEAD_SHORT}, can register an asset for that department.` };
  const name = input.name.trim();
  // Asset risks point at an asset by its name, so a name can be used once only.
  if (existing.some((x) => x.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `An asset called “${name}” is already in the inventory.` };
  const ratings: AssetRatings = { C: input.C, I: input.I, A: input.A, classification: input.classification, crit: input.crit ?? critFromRatings(input.C, input.I, input.A) };
  const bad = ratingsError(ratings);
  if (bad) return { ok: false, error: bad };
  const byDept = ofDept(a, input.dept);
  const cls: AssetClassRecord = byDept
    ? { status: "With information security lead", proposedBy: a.name, proposedAt: now, history: [entry(a, now, "Asset registered; classification proposed", { to: "With information security lead", changes: [{ field: "Classification", before: "—", after: ratingText(ratings) }] })] }
    : { status: "Not proposed", history: [entry(a, now, `Asset registered by the ${LEAD_SHORT}. The department proposes its classification`, { to: "Not proposed", changes: [{ field: "Starting ratings", before: "—", after: ratingText(ratings) }] })] };
  return {
    ok: true,
    asset: { id: nextAssetId(existing), name, type: input.type, owner: input.owner.trim(), dept: input.dept, ...ratings, bia: null, erm: null, rto: input.rto?.trim() || "—", rpo: input.rpo?.trim() || "—", supports: input.supports ?? [], cls },
  };
};

export type AssetCommand =
  | ({ type: "propose"; reason?: string } & AssetRatings)
  | { type: "confirm"; note?: string }
  | { type: "return"; reason: string }
  | { type: "withdraw" };
export type AssetCommandType = AssetCommand["type"];

/** The classification steps this person may take on this asset now. */
export const allowedAsset = (asset: Asset, a: Actor): Set<AssetCommandType> => {
  const c = clsOf(asset);
  const out = new Set<AssetCommandType>();
  const dept = ofDept(a, asset.dept);
  if (c.status === "With information security lead") {
    if (isLead(a)) { out.add("confirm"); out.add("return"); }
    if (dept) out.add("withdraw");
    return out;
  }
  if (dept) {
    out.add("propose");
    if (c.status === "Returned" && c.pending) out.add("withdraw");
  }
  return out;
};

/** Applies one classification step as one person. Nothing changes when it is refused. */
export const applyAsset = (asset: Asset, cmd: AssetCommand, a: Actor, now: string): AssetResult => {
  if (!allowedAsset(asset, a).has(cmd.type)) return { ok: false, error: `You cannot do that now. The classification is proposed by the Champion or Head of ${asset.dept} and confirmed by the ${LEAD_SHORT}.` };
  const c = clsOf(asset);
  const save = (cls: AssetClassRecord, h: ChangeEntry, patch: Partial<Asset> = {}): AssetResult => ({ ok: true, asset: { ...asset, ...patch, cls: { ...cls, history: [...c.history, h] } } });
  const to = "With information security lead" as const;

  switch (cmd.type) {
    case "propose": {
      const ratings: AssetRatings = { C: cmd.C, I: cmd.I, A: cmd.A, classification: cmd.classification, crit: cmd.crit };
      const bad = ratingsError(ratings);
      if (bad) return { ok: false, error: bad };
      const current = ratingsOf(asset);
      if (c.confirmedBy) {
        // The confirmed classification stays in force; the change waits for the lead.
        const e = need(cmd.reason, "A reason for changing a confirmed classification");
        if (e) return { ok: false, error: e };
        const changes = diff(current as unknown as Record<string, unknown>, ratings as unknown as Record<string, unknown>, RATING_LABELS);
        if (!changes.length) return { ok: false, error: "Nothing was changed." };
        return save({ ...c, status: to, pending: { ...ratings, reason: cmd.reason!.trim(), by: a.name, at: now }, proposedBy: a.name, proposedAt: now }, entry(a, now, "Change to the confirmed classification proposed", { from: c.status, to, reason: cmd.reason!.trim(), changes }));
      }
      const changes = diff(current as unknown as Record<string, unknown>, ratings as unknown as Record<string, unknown>, RATING_LABELS);
      return save({ ...c, status: to, pending: undefined, proposedBy: a.name, proposedAt: now }, entry(a, now, c.status === "Returned" ? "Classification changed and proposed again" : "Classification proposed", { from: c.status, to, reason: cmd.reason?.trim() || undefined, changes: changes.length ? changes : [{ field: "Classification", before: "—", after: ratingText(ratings) }] }), ratings);
    }
    case "confirm": {
      if (c.proposedBy === a.name) return { ok: false, error: "You proposed this classification yourself, so someone else has to confirm it." };
      const p = c.pending;
      const next = p ? { C: p.C, I: p.I, A: p.A, classification: p.classification, crit: p.crit } : ratingsOf(asset);
      const changes = p ? diff(ratingsOf(asset) as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>, RATING_LABELS) : [{ field: "Classification", before: "Proposed", after: ratingText(next) }];
      return save({ ...c, status: "Confirmed", pending: undefined, confirmedBy: a.name, confirmedAt: now }, entry(a, now, p ? `Change confirmed by the ${LEAD_SHORT}. The new classification is in force` : `Classification confirmed by the ${LEAD_SHORT}`, { from: c.status, to: "Confirmed", reason: cmd.note?.trim() || undefined, changes }), next);
    }
    case "return": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return { ok: false, error: e };
      return save({ ...c, status: "Returned" }, entry(a, now, c.pending ? "Proposed change sent back. The confirmed classification stays in force" : "Classification sent back to the department", { from: c.status, to: "Returned", reason: cmd.reason.trim() }));
    }
    case "withdraw": {
      const back = c.confirmedBy ? "Confirmed" as const : "Not proposed" as const;
      return save({ ...c, status: back, pending: undefined }, entry(a, now, c.confirmedBy ? "Proposed change withdrawn. The confirmed classification stays in force" : "Proposal taken back to change it", { from: c.status, to: back }));
    }
  }
};

/* ═══════════════════════════ 2 · Asset risks ═══════════════════════════ */

export const CIA_WORD: Record<CiaProperty, string> = { C: "confidentiality", I: "integrity", A: "availability" };
const CIA: CiaProperty[] = ["C", "I", "A"];

export interface RiskCtx {
  /** Local date and time, YYYY-MM-DDTHH:mm */
  now: string;
  settings: GrcSettings;
  /** Department of the asset the risk is on. */
  dept: string;
}

/** Department of the asset a risk is on. */
export const riskDept = (r: Pick<InfosecRisk, "asset">, assets: Asset[]): string => assets.find((a) => a.name === r.asset)?.dept ?? "Information Technology";

/** What is rated on a risk. Risks saved before the workflow existed carry a score only, so the parts are read back from it. */
export const ratingOf = (r: InfosecRisk): AssetRiskRating => {
  const top = Math.max(r.C, r.I, r.A, 1);
  const impact = r.impact ?? top;
  const likelihood = r.likelihood ?? Math.min(5, Math.max(1, r.inherent - impact));
  const high = CIA.filter((k) => r[k] >= 4);
  const affects = r.affects ?? (high.length ? high : CIA.filter((k) => r[k] === top));
  return { impact, likelihood, affects, ctrl: r.ctrl, controls: r.controls ?? "" };
};

/** Residual level by the method the module has always used: score band, then the control rating. */
export const residualOf = (r: Pick<InfosecRisk, "inherent" | "ctrl">): ResidualClass => residualClass(r.inherent, r.ctrl);
const residualOfRating = (x: AssetRiskRating): ResidualClass => residualClass(inherentScore(x.likelihood, x.impact), x.ctrl);

/** Lays a rating over a risk: score = impact + likelihood; each affected property carries the impact. */
const withRating = (r: InfosecRisk, x: AssetRiskRating): InfosecRisk => ({
  ...r,
  impact: x.impact, likelihood: x.likelihood, affects: x.affects, ctrl: x.ctrl, controls: x.controls,
  inherent: inherentScore(x.likelihood, x.impact),
  C: x.affects.includes("C") ? x.impact : 1, I: x.affects.includes("I") ? x.impact : 1, A: x.affects.includes("A") ? x.impact : 1,
});

/** The workflow record of an asset risk. Risks saved before the workflow existed are read as recorded, with no treatment decision. */
export const riskWf = (r: InfosecRisk): AssetRiskWorkflow => r.wf ?? { status: "Recorded", preparedBy: r.treatOwner || "—", recordedBy: LEGACY, recordedAt: "", history: [] };

/** True once the risk has been recorded (also while a re-rating is being reviewed). */
export const isRecorded = (r: InfosecRisk) => !!riskWf(r).recordedBy;

export const nextIsmsRiskId = (existing: Pick<InfosecRisk, "id">[]): string => {
  const n = Math.max(0, ...existing.map((r) => parseInt(r.id.replace(/\D/g, ""), 10) || 0)) + 1;
  return `IS-${String(n).padStart(2, "0")}`;
};

export interface AssetRiskInput extends AssetRiskRating {
  asset: string;
  threat: string;
  vuln: string;
  owner: string;
}

const ratingGaps = (x: AssetRiskRating): string[] => {
  const gaps: string[] = [];
  if (!x.affects.length) gaps.push("what is affected (confidentiality, integrity or availability)");
  if (!scale(x.impact, 5)) gaps.push("the impact");
  if (!scale(x.likelihood, 5)) gaps.push("the likelihood");
  if (!x.controls.trim()) gaps.push("the existing controls (write “None” if there are none)");
  if (!scale(x.ctrl, 10)) gaps.push("a rating for the existing controls");
  return gaps;
};

/** What is missing before an asset risk can be sent for review. */
export const riskGaps = (r: InfosecRisk): string[] => {
  const gaps: string[] = [];
  if (!r.asset?.trim()) gaps.push("the asset");
  if (!r.threat?.trim() || r.threat.trim().length < 3) gaps.push("the threat");
  if (!r.vuln?.trim() || r.vuln.trim().length < 3) gaps.push("the vulnerability");
  gaps.push(...ratingGaps({ impact: r.impact ?? 0, likelihood: r.likelihood ?? 0, affects: r.affects ?? [], ctrl: r.ctrl, controls: r.controls ?? "" }));
  if (!r.treatOwner?.trim() || r.treatOwner.trim() === "—") gaps.push("a risk owner");
  return gaps;
};

export type RiskResult =
  | { ok: true; risk: InfosecRisk; /** The residual level rose on a re-rating. */ worsened?: boolean; /** Actions to raise in the corrective-action tracker. */ raise?: AssetRiskAction[] }
  | { ok: false; error: string };

/** A new asset risk as a draft. It is saved straight away and can be finished later. */
export const newAssetRisk = (input: AssetRiskInput, existing: InfosecRisk[], a: Actor, c: RiskCtx): RiskResult => {
  if (!isLead(a) && !ofDept(a, c.dept)) return { ok: false, error: `Only the Champion or Head of ${c.dept}, or the ${LEAD_SHORT}, can record a risk on this asset.` };
  if (!input.asset.trim()) return { ok: false, error: "Choose the asset first." };
  if (!input.threat.trim()) return { ok: false, error: "Describe the threat." };
  const base: InfosecRisk = {
    id: nextIsmsRiskId(existing), erm: null, asset: input.asset, threat: input.threat.trim(), vuln: input.vuln.trim(), C: 1, I: 1, A: 1, inherent: 2, ctrl: input.ctrl,
    treatOwner: input.owner.trim(), target: "—", annex: "", linkType: "Asset-level only",
  };
  const wf: AssetRiskWorkflow = { status: "Draft", preparedBy: a.name, history: [entry(a, c.now, "Asset risk drafted", { to: "Draft" })] };
  return { ok: true, risk: { ...withRating(base, { impact: input.impact, likelihood: input.likelihood, affects: input.affects, ctrl: input.ctrl, controls: input.controls.trim() }), wf } };
};

export interface ReduceAction {
  desc: string;
  owner: string;
  due: string;
  control: string;
}

export type RiskCommand =
  | { type: "edit"; patch: Partial<AssetRiskInput> }
  | { type: "submit" }
  | { type: "withdraw" }
  | { type: "record"; note?: string }
  | { type: "return"; reason: string }
  | ({ type: "rerate"; reason: string } & AssetRiskRating)
  | { type: "reduce"; controls: string[]; actions: ReduceAction[] }
  | { type: "requestAcceptance"; justification: string; watch: string; expiry: string }
  | { type: "acknowledgeAcceptance"; acknowledged: boolean; note?: string }
  | { type: "declineAcceptance"; reason: string }
  | { type: "decideAcceptance"; approve: boolean; note: string }
  | { type: "withdrawAcceptance"; reason: string }
  | { type: "transferOrAvoid"; decision: "Transfer" | "Avoid"; note: string }
  | { type: "review"; note: string }
  | { type: "link"; erm: string | null; escalated?: boolean };
export type RiskCommandType = RiskCommand["type"];

const ACC_OPEN: AssetRiskAcceptanceStatus[] = ["With Department Head", "With information security lead", "With Risk Committee"];
const IN_REVIEW: AssetRiskStatus[] = ["With information security lead", "With Department Head"];

/* ── Appetite and treatment ── */

export type TreatmentCode = "not-recorded" | "within" | "required" | "reducing" | "acceptance-pending" | "accepted" | "acceptance-expired" | "transferred" | "avoided";

export interface TreatmentState {
  code: TreatmentCode;
  above: boolean;
  /** Short label for a chip. */
  label: string;
  /** What that means for this risk right now. */
  detail: string;
  tone: "ok" | "warn" | "bad" | "muted";
  /** Latest date for actions that reduce the risk, or the date an acceptance ends. */
  due?: string;
  /** A treatment decision has to be made now. */
  actionNeeded: boolean;
}

/**
 * The latest date for actions that reduce the risk: the months allowed, counted
 * from the day it was recorded above appetite, or from the end of an approved
 * acceptance when that came later.
 */
export const treatmentLimit = (r: InfosecRisk, s: Pick<GrcSettings, "treatmentMonths">, today: string): string => {
  const w = riskWf(r);
  let base = w.aboveSince ?? today;
  const acc = w.acceptance;
  if (acc?.status === "Approved" && acc.expiry < today && acc.expiry > base) base = acc.expiry;
  if (acc?.endedAt && acc.endedAt > base) base = acc.endedAt;
  return addMonths(base, s.treatmentMonths);
};

/** The appetite check on a recorded asset risk, and what follows from it. */
export const treatmentOf = (r: InfosecRisk, s: GrcSettings, today: string): TreatmentState => {
  const w = riskWf(r);
  if (!w.recordedBy) return { code: "not-recorded", above: false, label: "Not recorded yet", detail: "The appetite check runs when the risk is recorded.", tone: "muted", actionNeeded: false };
  const residual = residualOf(r);
  if (!isAboveAppetite(residual, s)) return { code: "within", above: false, label: "Within appetite", detail: `${residual} is within the appetite limit (${s.appetiteLimit}). Monitoring only${w.nextReview ? `, next review ${w.nextReview}` : ""}.`, tone: "ok", due: w.nextReview, actionNeeded: false };
  const limit = treatmentLimit(r, s, today);
  const acc = w.acceptance;
  const t = w.treatment;
  if (acc && ACC_OPEN.includes(acc.status)) return { code: "acceptance-pending", above: true, label: "Above appetite · acceptance requested", detail: `The acceptance is ${lowerFirst(acc.status)}. A treatment decision stays required until it is approved.`, tone: "bad", due: limit, actionNeeded: false };
  if (t?.decision === "Accept" && acc?.status === "Approved") {
    if (rank(residual) > rank(acc.residual)) return { code: "required", above: true, label: "Above appetite · treatment decision required", detail: `The acceptance covered ${acc.residual}. The level is now ${residual}, so a new decision is required.`, tone: "bad", due: limit, actionNeeded: true };
    if (acc.expiry >= today) return { code: "accepted", above: true, label: "Above appetite · accepted", detail: `Accepted until ${acc.expiry} by ${acc.decidedBy ?? "—"}. The flag stays visible.`, tone: "warn", due: acc.expiry, actionNeeded: false };
    return { code: "acceptance-expired", above: true, label: "Above appetite · acceptance expired", detail: `The acceptance ended on ${acc.expiry}. A treatment decision is required again.`, tone: "bad", due: limit, actionNeeded: true };
  }
  if (t?.decision === "Reduce") {
    const acts = t.actions ?? [];
    const last = acts.map((x) => x.due).sort().at(-1);
    return { code: "reducing", above: true, label: "Above appetite · being reduced", detail: `${acts.length} ${acts.length === 1 ? "action is" : "actions are"} in the corrective-action tracker${last ? `, the last due ${last}` : ""}. The level changes only when the risk is re-rated.`, tone: "warn", due: last, actionNeeded: false };
  }
  if (t?.decision === "Transfer") return { code: "transferred", above: true, label: "Above appetite · transferred", detail: `Transferred: ${t.note ?? ""}`, tone: "warn", actionNeeded: false };
  if (t?.decision === "Avoid") return { code: "avoided", above: true, label: "Above appetite · avoided", detail: `Avoided: ${t.note ?? ""}`, tone: "warn", actionNeeded: false };
  return { code: "required", above: true, label: "Above appetite · treatment decision required", detail: `${residual} is above the appetite limit (${s.appetiteLimit}). Choose Reduce, Accept, Transfer or Avoid. Actions that reduce it must be due by ${limit}.`, tone: "bad", due: limit, actionNeeded: true };
};

/** Who decides an acceptance: the Department Head acknowledges; at the highest level the Risk Committee decides. */
export const acceptanceRoute = (residual: ResidualClass): string[] => (residual === "Active Management" ? ["Department Head", "Risk Committee"] : ["Department Head"]);

/** The corrective action raised for one action of a "Reduce" decision (the store adds the id). */
export const actionSeed = (r: InfosecRisk, x: AssetRiskAction, dept: string): Omit<CorrectiveAction, "id"> => {
  const residual = residualOf(r);
  return {
    source: "Information security risk", desc: `${x.desc.trim()} (${r.id} · ${r.threat} on ${r.asset})`, risk: r.erm, owner: x.owner.trim(), target: x.due,
    priority: residual === "Active Management" ? "Critical" : residual === "Continuous Review" ? "High" : "Medium", status: "Open", clause: `ISO 27001 · ${x.control}`, dept,
  };
};

/** Writes the corrective-action ids back onto the actions that were just raised (those without an id, in order). */
export const withActionIds = (r: InfosecRisk, ids: string[]): InfosecRisk => {
  const w = riskWf(r);
  if (!w.treatment?.actions) return r;
  const queue = [...ids];
  const actions = w.treatment.actions.map((x) => (x.actionId ? x : { ...x, actionId: queue.shift() }));
  return { ...r, wf: { ...w, treatment: { ...w.treatment, actions } } };
};

/** What escalating an asset risk sends to the enterprise risk register (as a draft that goes through the normal approval chain). */
export const escalationInput = (r: InfosecRisk, dept: string): RaiseInput => {
  const sections = SECTIONS[dept] ?? [];
  const what = ratingOf(r).affects.map((k) => CIA_WORD[k]).join(", ") || "confidentiality, integrity or availability";
  return {
    title: `${r.threat} affecting ${r.asset}`,
    cause: lowerFirst(r.vuln),
    event: `${lowerFirst(r.threat)} affecting ${r.asset}`,
    impact: `loss of ${what} of ${r.asset} and the services it supports`,
    dept, section: sections.includes("Information Security") ? "Information Security" : sections[0] ?? "General", process: "Information Security",
    category: "Operational - Information Technology", owner: r.treatOwner, tier: 2, source: `Information security risk ${r.id}`,
  };
};

/** The steps this person may take on this asset risk now. Screens show a button only when its command is here. */
export const allowedRisk = (r: InfosecRisk, a: Actor, c: RiskCtx): Set<RiskCommandType> => {
  const w = riskWf(r);
  const out = new Set<RiskCommandType>();
  const lead = isLead(a), head = isHeadOf(a, c.dept), committee = isCommittee(a);
  const prep = lead || head || isChampionOf(a, c.dept);
  const recorded = !!w.recordedBy;

  if (w.status === "Draft" || w.status === "Returned") {
    if (prep) {
      if (recorded) { out.add("rerate"); out.add("withdraw"); }
      else { out.add("edit"); out.add("submit"); }
    }
  } else if (IN_REVIEW.includes(w.status)) {
    if (w.status === "With information security lead" && lead) { out.add("record"); out.add("return"); }
    if (w.status === "With Department Head" && head) { out.add("record"); out.add("return"); }
    if (w.submittedBy === a.name) out.add("withdraw");
  }
  if (!recorded) return out;

  if (w.status === "Recorded" && prep) { out.add("rerate"); out.add("review"); }
  if (prep) out.add("link");

  const t = treatmentOf(r, c.settings, day(c.now));
  if (!t.above) return out;
  const acc = w.acceptance;
  const accOpen = !!acc && ACC_OPEN.includes(acc.status);
  if (!accOpen && prep) {
    out.add("reduce"); out.add("transferOrAvoid");
    if (t.code !== "accepted") out.add("requestAcceptance");
  }
  if (acc?.status === "With Department Head" && head) { out.add("acknowledgeAcceptance"); out.add("declineAcceptance"); }
  if (acc?.status === "With information security lead" && lead) out.add("decideAcceptance");
  if (acc?.status === "With Risk Committee" && committee) out.add("decideAcceptance");
  if (acc && (accOpen || t.code === "accepted") && (head || lead)) out.add("withdrawAcceptance");
  return out;
};

const DRAFT_LABELS: Record<string, string> = { asset: "Asset", threat: "Threat", vuln: "Vulnerability", treatOwner: "Risk owner", impact: "Impact", likelihood: "Likelihood", affects: "Affects", ctrl: "Control rating", controls: "Existing controls" };
const showAffects = (x: CiaProperty[]) => x.map((k) => CIA_WORD[k]).join(", ") || "—";
const ratingChanges = (before: AssetRiskRating, after: AssetRiskRating) => [
  ...diff({ ...before, affects: showAffects(before.affects) }, { ...after, affects: showAffects(after.affects) }, { impact: "Impact", likelihood: "Likelihood", affects: "Affects", ctrl: "Control rating", controls: "Existing controls" }),
  ...(residualOfRating(before) !== residualOfRating(after) ? [{ field: "Residual level", before: residualOfRating(before), after: residualOfRating(after) }] : []),
];

/** Applies one step as one person. Nothing changes when it is refused. */
export const applyRisk = (r: InfosecRisk, cmd: RiskCommand, a: Actor, c: RiskCtx): RiskResult => {
  if (!allowedRisk(r, a, c).has(cmd.type)) return { ok: false, error: "You cannot do that at this stage. Check who the asset risk is with." };
  const w = riskWf(r);
  const s = c.settings;
  const today = day(c.now);
  const fail = (error: string): RiskResult => ({ ok: false, error });
  const done = (wf: AssetRiskWorkflow, h: ChangeEntry, patch: Partial<InfosecRisk> = {}, extra: { worsened?: boolean; raise?: AssetRiskAction[] } = {}): RiskResult => ({ ok: true, risk: { ...r, ...patch, wf: { ...wf, history: [...w.history, h] } }, ...extra });
  const residual = residualOf(r);
  // A decision that replaces an approved acceptance ends it.
  const endAcceptance = (acc: AssetRiskAcceptance | undefined): AssetRiskAcceptance | undefined =>
    acc?.status === "Approved" ? { ...acc, status: "Withdrawn", endedAt: acc.expiry < today ? acc.expiry : today, note: "Replaced by a new treatment decision" } : acc;

  switch (cmd.type) {
    /* ───── preparing and reviewing ───── */
    case "edit": {
      const p = cmd.patch;
      const cur = ratingOf(r);
      const rating: AssetRiskRating = { impact: p.impact ?? cur.impact, likelihood: p.likelihood ?? cur.likelihood, affects: p.affects ?? cur.affects, ctrl: p.ctrl ?? cur.ctrl, controls: (p.controls ?? cur.controls).trim() };
      const next: InfosecRisk = { ...withRating(r, rating), asset: p.asset ?? r.asset, threat: (p.threat ?? r.threat).trim(), vuln: (p.vuln ?? r.vuln).trim(), treatOwner: (p.owner ?? r.treatOwner).trim() };
      const flat = (x: InfosecRisk) => ({ ...x, affects: showAffects(x.affects ?? []) }) as unknown as Record<string, unknown>;
      const changes = diff(flat(r), flat(next), DRAFT_LABELS);
      if (!changes.length) return fail("Nothing was changed.");
      return { ok: true, risk: { ...next, wf: { ...w, history: [...w.history, entry(a, c.now, "Draft changed", { changes })] } } };
    }
    case "submit": {
      const gaps = riskGaps(r);
      if (gaps.length) return fail(`Before sending, add ${gaps.join(", ")}.`);
      // The lead cannot review their own entry: the Department Head of the asset's department reviews it instead.
      const to: AssetRiskStatus = isLead(a) ? "With Department Head" : "With information security lead";
      return done({ ...w, status: to, submittedBy: a.name, submittedAt: c.now }, entry(a, c.now, isLead(a) ? "Sent to the Department Head for review" : `Sent to the ${LEAD_SHORT} for review`, { from: w.status, to }));
    }
    case "withdraw": {
      if (w.recordedBy) return done({ ...w, status: "Recorded", pending: undefined, submittedBy: undefined }, entry(a, c.now, "Re-rating withdrawn. The recorded rating stands", { from: w.status, to: "Recorded" }));
      return done({ ...w, status: "Draft", submittedBy: undefined }, entry(a, c.now, "Taken back to edit", { from: w.status, to: "Draft" }));
    }
    case "return": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done({ ...w, status: "Returned" }, entry(a, c.now, w.pending ? "Re-rating sent back for changes. The recorded rating stands" : "Sent back for changes", { from: w.status, to: "Returned", reason: cmd.reason.trim() }));
    }
    case "rerate": {
      const e = need(cmd.reason, "A reason for re-rating the risk");
      if (e) return fail(e);
      const rating: AssetRiskRating = { impact: cmd.impact, likelihood: cmd.likelihood, affects: cmd.affects, ctrl: cmd.ctrl, controls: cmd.controls.trim() };
      const gaps = ratingGaps(rating);
      if (gaps.length) return fail(`Before sending, add ${gaps.join(", ")}.`);
      const changes = ratingChanges(ratingOf(r), rating);
      if (!changes.length) return fail("Nothing was changed.");
      const to: AssetRiskStatus = isLead(a) ? "With Department Head" : "With information security lead";
      return done({ ...w, status: to, submittedBy: a.name, submittedAt: c.now, pending: { ...rating, reason: cmd.reason.trim(), by: a.name, at: c.now } }, entry(a, c.now, `Re-rating sent for review. The recorded rating stays in force until it is recorded`, { from: w.status, to, reason: cmd.reason.trim(), changes }));
    }
    case "record": {
      if (w.submittedBy === a.name) return fail("You sent this yourself, so someone else has to review it.");
      const first = !w.recordedBy;
      const next = w.pending ? withRating(r, w.pending) : r;
      const gaps = riskGaps(next);
      if (gaps.length) return fail(`The entry is incomplete: ${gaps.join(", ")}.`);
      const after = residualOf(next);
      const above = isAboveAppetite(after, s);
      const wasAbove = !first && isAboveAppetite(residual, s);
      const aboveSince = above ? (wasAbove && w.aboveSince ? w.aboveSince : today) : undefined;
      const treatmentDue = aboveSince ? addMonths(aboveSince, s.treatmentMonths) : undefined;
      const nextReview = addMonths(today, s.reviewMonths[after]);
      const worsened = !first && rank(after) > rank(residual);
      const changes = [
        { field: "Inherent score", before: first ? "—" : `${r.inherent} · ${inherentRating(r.inherent)}`, after: `${next.inherent} · ${inherentRating(next.inherent)}` },
        { field: "Control rating", before: first ? "—" : controlAdequacyLabel(r.ctrl), after: controlAdequacyLabel(next.ctrl) },
        { field: "Residual level", before: first ? "—" : `${residual} · ${RESIDUAL_RISK_LEVEL[residual]}`, after: `${after} · ${RESIDUAL_RISK_LEVEL[after]}` },
        { field: "Appetite check", before: first ? "—" : wasAbove ? "Above appetite" : "Within appetite", after: above ? `Above appetite: a treatment decision is required (actions due by ${treatmentDue})` : `Within appetite: monitoring only, next review ${nextReview}` },
      ];
      return done(
        { ...w, status: "Recorded", pending: undefined, recordedBy: a.name, recordedAt: c.now, aboveSince, treatmentDue, nextReview },
        entry(a, c.now, first ? "Recorded in the asset risk register" : "Re-rating recorded", { from: w.status, to: "Recorded", reason: cmd.note?.trim() || undefined, changes }),
        w.pending ? { impact: next.impact, likelihood: next.likelihood, affects: next.affects, ctrl: next.ctrl, controls: next.controls, inherent: next.inherent, C: next.C, I: next.I, A: next.A } : {},
        { worsened },
      );
    }

    /* ───── treatment decision (above appetite) ───── */
    case "reduce": {
      const controls = [...new Set(cmd.controls.map((x) => x.trim()).filter(Boolean))];
      if (!controls.length) return fail("Choose at least one Annex A control that will treat the risk.");
      const kept = w.treatment?.decision === "Reduce" ? (w.treatment.actions ?? []) : [];
      if (!cmd.actions.length && !kept.length) return fail("Add at least one action with an owner and a due date.");
      const limit = treatmentLimit(r, s, today);
      if (cmd.actions.length && limit < today) return fail(`The time allowed for treatment ended on ${limit}. Ask for a time-limited acceptance instead, or re-rate the risk if the controls have changed.`);
      for (const [i, x] of cmd.actions.entries()) {
        const n = `Action ${i + 1}`;
        if (!x.desc.trim()) return fail(`${n}: say what will be done.`);
        if (!x.owner.trim()) return fail(`${n}: an owner is required.`);
        if (!isDate(x.due)) return fail(`${n}: a due date is required.`);
        if (x.due < today) return fail(`${n}: the due date cannot be in the past.`);
        if (x.due > limit) return fail(`${n}: the due date has to be on or before ${limit} (${s.treatmentMonths} months from the day the risk was recorded above appetite).`);
        if (!controls.includes(x.control)) return fail(`${n}: choose which of the selected controls it delivers.`);
      }
      const fresh: AssetRiskAction[] = cmd.actions.map((x) => ({ desc: x.desc.trim(), owner: x.owner.trim(), due: x.due, control: x.control }));
      const changes = [
        { field: "Treatment decision", before: w.treatment?.decision ?? "—", after: "Reduce" },
        { field: "Annex A controls", before: (w.treatment?.controls ?? []).join(", ") || "—", after: controls.join(", ") },
        ...fresh.map((x) => ({ field: "Action added", before: "—", after: `${x.desc} · ${x.owner} · due ${x.due} · ${x.control}` })),
      ].filter((x) => x.before !== x.after);
      if (!changes.length) return fail("Nothing was changed.");
      const actions = [...kept, ...fresh];
      return done(
        { ...w, treatment: { decision: "Reduce", decidedBy: a.name, decidedAt: c.now, controls, actions }, acceptance: endAcceptance(w.acceptance) },
        entry(a, c.now, fresh.length ? `Treatment decision: reduce. ${fresh.length} ${fresh.length === 1 ? "action" : "actions"} raised in the corrective-action tracker` : "Treatment decision: reduce. Controls changed", { changes }),
        { annex: controls.join(", "), target: actions.map((x) => x.due).sort().at(-1) ?? r.target },
        { raise: fresh },
      );
    }
    case "transferOrAvoid": {
      const e = need(cmd.note, cmd.decision === "Transfer" ? "A short note on who the risk is transferred to and how" : "A short note on what will stop so the risk is avoided");
      if (e) return fail(e);
      return done(
        { ...w, treatment: { decision: cmd.decision, decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() }, acceptance: endAcceptance(w.acceptance) },
        entry(a, c.now, `Treatment decision: ${cmd.decision.toLowerCase()}`, { reason: cmd.note.trim(), changes: [{ field: "Treatment decision", before: w.treatment?.decision ?? "—", after: cmd.decision }] }),
      );
    }
    case "requestAcceptance": {
      for (const [v, what] of [[cmd.justification, "Why the risk should be accepted"], [cmd.watch, "What will be watched while it is accepted"]] as const) {
        const e = need(v, what);
        if (e) return fail(e);
      }
      if (!isDate(cmd.expiry) || cmd.expiry <= today) return fail("Choose an expiry date in the future.");
      const max = addMonths(today, s.acceptanceMaxMonths);
      if (cmd.expiry > max) return fail(`An acceptance can run for ${s.acceptanceMaxMonths} months at most (until ${max}).`);
      const base = { residual, justification: cmd.justification.trim(), watch: cmd.watch.trim(), expiry: cmd.expiry, requestedBy: a.name, requestedAt: c.now };
      // A Department Head who asks has acknowledged the exposure already; a second person still has to agree.
      if (isHeadOf(a, c.dept)) {
        const to: AssetRiskAcceptanceStatus = residual === "Active Management" ? "With Risk Committee" : "With information security lead";
        return done({ ...w, acceptance: { ...base, status: to, acknowledgedBy: a.name, acknowledgedAt: c.now } }, entry(a, c.now, `Acceptance requested and the exposure acknowledged by the Department Head; sent to the ${to === "With Risk Committee" ? "Risk Committee" : LEAD_SHORT}`, { to, reason: cmd.justification.trim() }));
      }
      return done({ ...w, acceptance: { ...base, status: "With Department Head" } }, entry(a, c.now, "Acceptance of the risk above appetite requested", { to: "With Department Head", reason: cmd.justification.trim() }));
    }
    case "acknowledgeAcceptance": {
      const acc = w.acceptance!;
      if (acc.requestedBy === a.name) return fail("You asked for this acceptance yourself, so someone else has to decide it.");
      if (!cmd.acknowledged) return fail("Tick the acknowledgement: the Department Head accepts the exposure and takes responsibility for it.");
      const ack = { ...acc, acknowledgedBy: a.name, acknowledgedAt: c.now };
      if (acc.residual === "Active Management")
        return done({ ...w, acceptance: { ...ack, status: "With Risk Committee" } }, entry(a, c.now, "Exposure acknowledged by the Department Head; sent to the Risk Committee to decide", { from: acc.status, to: "With Risk Committee", reason: cmd.note?.trim() || undefined }));
      return done(
        { ...w, acceptance: { ...ack, status: "Approved", decidedBy: a.name, decidedAt: c.now, note: cmd.note?.trim() || undefined }, treatment: { decision: "Accept", decidedBy: a.name, decidedAt: c.now, note: acc.justification } },
        entry(a, c.now, `Risk accepted above appetite by the Department Head until ${acc.expiry}`, { from: acc.status, to: "Approved", reason: cmd.note?.trim() || undefined, changes: [{ field: "Treatment decision", before: w.treatment?.decision ?? "—", after: "Accept" }] }),
      );
    }
    case "declineAcceptance": {
      const acc = w.acceptance!;
      const e = need(cmd.reason, "A reason for declining");
      if (e) return fail(e);
      return done({ ...w, acceptance: { ...acc, status: "Declined", decidedBy: a.name, decidedAt: c.now, note: cmd.reason.trim() } }, entry(a, c.now, "Acceptance declined by the Department Head. A treatment decision is required", { from: acc.status, to: "Declined", reason: cmd.reason.trim() }));
    }
    case "decideAcceptance": {
      const acc = w.acceptance!;
      if (acc.requestedBy === a.name) return fail("You asked for this acceptance yourself, so someone else has to decide it.");
      const who = isCommittee(a) ? "Risk Committee" : LEAD_SHORT;
      const e = need(cmd.note, "A note on the decision");
      if (e) return fail(e);
      if (!cmd.approve) return done({ ...w, acceptance: { ...acc, status: "Declined", decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() } }, entry(a, c.now, `Acceptance declined by the ${who}. A treatment decision is required`, { from: acc.status, to: "Declined", reason: cmd.note.trim() }));
      return done(
        { ...w, acceptance: { ...acc, status: "Approved", decidedBy: a.name, decidedAt: c.now, note: cmd.note.trim() }, treatment: { decision: "Accept", decidedBy: a.name, decidedAt: c.now, note: acc.justification } },
        entry(a, c.now, `Risk accepted above appetite by the ${who} until ${acc.expiry}`, { from: acc.status, to: "Approved", reason: cmd.note.trim(), changes: [{ field: "Treatment decision", before: w.treatment?.decision ?? "—", after: "Accept" }] }),
      );
    }
    case "withdrawAcceptance": {
      const acc = w.acceptance!;
      const e = need(cmd.reason, "A reason");
      if (e) return fail(e);
      const wasApproved = acc.status === "Approved";
      return done(
        { ...w, acceptance: { ...acc, status: "Withdrawn", endedAt: wasApproved ? today : undefined, note: cmd.reason.trim() }, treatment: w.treatment?.decision === "Accept" ? undefined : w.treatment },
        entry(a, c.now, wasApproved ? "Acceptance ended early. A treatment decision is required" : "Acceptance request closed. A treatment decision is required", { from: acc.status, to: "Withdrawn", reason: cmd.reason.trim() }),
      );
    }

    /* ───── monitoring and roll-up ───── */
    case "review": {
      const e = need(cmd.note, "A note on what was checked");
      if (e) return fail(e);
      const due = addMonths(today, s.reviewMonths[residual]);
      return done({ ...w, nextReview: due }, entry(a, c.now, "Reviewed: no change to the rating", { reason: cmd.note.trim(), changes: [{ field: "Next review", before: w.nextReview ?? "—", after: due }] }));
    }
    case "link": {
      if ((cmd.erm ?? null) === (r.erm ?? null)) return fail("Nothing was changed.");
      const action = cmd.escalated ? `Escalated to the enterprise risk register as a new draft risk ${cmd.erm}` : cmd.erm ? `Linked to enterprise risk ${cmd.erm}` : "Link to the enterprise risk register removed";
      return done(w, entry(a, c.now, action, { changes: [{ field: "Rolls up to", before: r.erm ?? "—", after: cmd.erm ?? "—" }] }), { erm: cmd.erm, linkType: cmd.erm ? "Rolls up to ERM" : "Asset-level only" });
    }
  }
};

/* ── Progress and who it is with ── */

export interface IsmsStep {
  label: string;
  state: "done" | "current" | "todo";
  who: string;
  note?: string;
}

/** The path of an asset risk as a row of steps, with where it stands now. */
export const riskProgress = (r: InfosecRisk, s: GrcSettings, today: string): IsmsStep[] => {
  const w = riskWf(r);
  const recorded = !!w.recordedBy;
  const reviewing = IN_REVIEW.includes(w.status);
  const reviewer = w.status === "With Department Head" ? "Department Head" : "Information security lead";
  const steps: IsmsStep[] = [
    { label: "Prepared", who: "Champion or Head", state: recorded || reviewing ? "done" : "current", note: w.status === "Returned" && !recorded ? "Sent back for changes" : undefined },
    { label: "Reviewed", who: reviewer, state: recorded && !w.pending ? "done" : reviewing ? "current" : recorded ? "current" : "todo", note: recorded && w.pending ? (w.status === "Returned" ? "Re-rating sent back for changes" : "Re-rating in review") : undefined },
    { label: "Recorded", who: reviewer, state: recorded ? "done" : "todo" },
  ];
  if (!recorded) {
    steps.push({ label: "Appetite check", who: "System", state: "todo", note: "Runs when recorded" });
    return steps;
  }
  const t = treatmentOf(r, s, today);
  steps.push({ label: t.above ? "Above appetite" : "Within appetite", who: "System", state: "done", note: t.above ? undefined : "Monitoring only" });
  if (t.above) {
    const acc = w.acceptance;
    if (t.code === "acceptance-pending" || t.code === "accepted") {
      steps.push({ label: "Acceptance", who: acc?.status === "With Risk Committee" ? "Risk Committee" : acc?.status === "With information security lead" ? "Information security lead" : "Department Head", state: t.code === "accepted" ? "done" : "current", note: t.code === "accepted" ? `Until ${acc?.expiry}` : undefined });
    } else {
      const decided = t.code === "reducing" || t.code === "transferred" || t.code === "avoided";
      steps.push({ label: "Treatment decision", who: "Champion or Head", state: decided ? "done" : "current", note: decided ? w.treatment?.decision : t.code === "acceptance-expired" ? "Acceptance expired" : undefined });
      if (t.code === "reducing") steps.push({ label: "Actions delivered", who: "Action owners", state: "current", note: t.due ? (t.due < today ? `Was due ${t.due}` : `Due ${t.due}`) : undefined });
    }
  }
  steps.push({ label: "Review", who: "Champion or Head", state: w.nextReview && w.nextReview < today ? "current" : "todo", note: w.nextReview ? (w.nextReview < today ? `Was due ${w.nextReview}` : `Due ${w.nextReview}`) : undefined });
  return steps;
};

/** Who the asset risk is waiting for, in a few words. */
export const riskWaitingOn = (r: InfosecRisk, s: GrcSettings, today: string): { who: string; what: string } | null => {
  const w = riskWf(r);
  switch (w.status) {
    case "Draft": return { who: w.preparedBy, what: "Finish the draft and send it for review" };
    case "Returned": return { who: w.submittedBy ?? w.preparedBy, what: w.recordedBy ? "Change the re-rating as asked and send it again, or withdraw it" : "Make the changes asked for and send it again" };
    case "With information security lead": return { who: "Information security lead (Risk Specialist)", what: w.pending ? "Review the re-rating and record it, or send it back" : "Review the entry and record it, or send it back" };
    case "With Department Head": return { who: "Department Head", what: "Review the entry and record it, or send it back" };
  }
  const acc = w.acceptance;
  if (acc?.status === "With Department Head") return { who: "Department Head", what: "Acknowledge the exposure, or decline the acceptance" };
  if (acc?.status === "With information security lead") return { who: "Information security lead (Risk Specialist)", what: "Decide the acceptance the Department Head asked for" };
  if (acc?.status === "With Risk Committee") return { who: "Risk Committee", what: "Decide the acceptance" };
  const t = treatmentOf(r, s, today);
  if (t.code === "required" || t.code === "acceptance-expired") return { who: "Champion or Department Head", what: "Decide the treatment: reduce, accept, transfer or avoid" };
  if (t.code === "reducing") return { who: "Action owners", what: "Deliver the actions in the corrective-action tracker" };
  if (w.nextReview && w.nextReview < today) return { who: "Champion or Department Head", what: "Carry out the review that is due" };
  return null;
};

/** Status shown in lists. */
export const riskStatusLabel = (r: InfosecRisk): string => {
  const w = riskWf(r);
  if (w.recordedBy && w.status !== "Recorded") return w.status === "Returned" ? "Recorded · re-rating sent back" : "Recorded · re-rating in review";
  return w.status;
};

/* ═══════════════════════════ 3 · Statement of Applicability ═══════════════════════════ */

export type SoaTheme = "Organizational" | "People" | "Physical" | "Technological";
export const SOA_THEMES: { theme: SoaTheme; clause: string; text: string }[] = [
  { theme: "Organizational", clause: "A.5", text: "Policies, roles, suppliers, incidents, continuity and compliance." },
  { theme: "People", clause: "A.6", text: "Screening, awareness, remote working and reporting." },
  { theme: "Physical", clause: "A.7", text: "Sites, equipment, media and utilities." },
  { theme: "Technological", clause: "A.8", text: "Access, malware, backup, logging, networks and development." },
];

export interface AnnexControl {
  /** "A.8.8" */
  id: string;
  title: string;
  theme: SoaTheme;
}

const TITLES: Record<SoaTheme, string[]> = {
  Organizational: [
    "Policies for information security", "Information security roles and responsibilities", "Segregation of duties", "Management responsibilities", "Contact with authorities",
    "Contact with special interest groups", "Threat intelligence", "Information security in project management", "Inventory of information and other associated assets",
    "Acceptable use of information and other associated assets", "Return of assets", "Classification of information", "Labelling of information", "Information transfer", "Access control",
    "Identity management", "Authentication information", "Access rights", "Information security in supplier relationships", "Addressing information security within supplier agreements",
    "Managing information security in the ICT supply chain", "Monitoring, review and change management of supplier services", "Information security for use of cloud services",
    "Information security incident management planning and preparation", "Assessment and decision on information security events", "Response to information security incidents",
    "Learning from information security incidents", "Collection of evidence", "Information security during disruption", "ICT readiness for business continuity",
    "Legal, statutory, regulatory and contractual requirements", "Intellectual property rights", "Protection of records", "Privacy and protection of personal information",
    "Independent review of information security", "Compliance with policies, rules and standards for information security", "Documented operating procedures",
  ],
  People: [
    "Screening", "Terms and conditions of employment", "Information security awareness, education and training", "Disciplinary process",
    "Responsibilities after termination or change of employment", "Confidentiality or non-disclosure agreements", "Remote working", "Information security event reporting",
  ],
  Physical: [
    "Physical security perimeters", "Physical entry", "Securing offices, rooms and facilities", "Physical security monitoring", "Protecting against physical and environmental threats",
    "Working in secure areas", "Clear desk and clear screen", "Equipment siting and protection", "Security of assets off-premises", "Storage media", "Supporting utilities", "Cabling security",
    "Equipment maintenance", "Secure disposal or re-use of equipment",
  ],
  Technological: [
    "User endpoint devices", "Privileged access rights", "Information access restriction", "Access to source code", "Secure authentication", "Capacity management", "Protection against malware",
    "Management of technical vulnerabilities", "Configuration management", "Information deletion", "Data masking", "Data leakage prevention", "Information backup",
    "Redundancy of information processing facilities", "Logging", "Monitoring activities", "Clock synchronization", "Use of privileged utility programs",
    "Installation of software on operational systems", "Networks security", "Security of network services", "Segregation of networks", "Web filtering", "Use of cryptography",
    "Secure development life cycle", "Application security requirements", "Secure system architecture and engineering principles", "Secure coding",
    "Security testing in development and acceptance", "Outsourced development", "Separation of development, test and production environments", "Change management", "Test information",
    "Protection of information systems during audit testing",
  ],
};

/** The 93 controls of ISO/IEC 27001:2022 Annex A, in its four themes. */
export const ANNEX_A: AnnexControl[] = SOA_THEMES.flatMap(({ theme, clause }) => TITLES[theme].map((title, i) => ({ id: `${clause}.${i + 1}`, title, theme })));
const ANNEX_BY_ID = new Map(ANNEX_A.map((c) => [c.id, c]));
export const annexControl = (id: string): AnnexControl | undefined => ANNEX_BY_ID.get(id);
export const annexLabel = (id: string): string => (ANNEX_BY_ID.has(id) ? `${id} ${ANNEX_BY_ID.get(id)!.title}` : id);

export const SOA_STATUSES = ["Implemented", "Partly implemented", "Planned", "Not implemented"] as const;
export type SoaImplStatus = (typeof SOA_STATUSES)[number];

export interface SoaEntry {
  applicable: boolean;
  /** Why the control applies or, when excluded, why it does not (required then). */
  justification: string;
  status: SoaImplStatus;
  owner: string;
}

export type SoaVersionStatus = "Draft" | "Returned" | "With Risk Committee" | "Approved" | "Superseded";

export interface SoaVersion {
  version: number;
  status: SoaVersionStatus;
  entries: Record<string, SoaEntry>;
  openedBy: string;
  openedAt: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface SoaStatement {
  versions: SoaVersion[];
  history: ChangeEntry[];
}

/** The version in force: the latest approved one. */
export const soaInForce = (s: SoaStatement): SoaVersion | null => [...s.versions].reverse().find((v) => v.status === "Approved") ?? null;
/** The version being prepared or decided, if any. */
export const soaOpen = (s: SoaStatement): SoaVersion | null => s.versions.find((v) => v.status === "Draft" || v.status === "Returned" || v.status === "With Risk Committee") ?? null;

export interface SoaCounts {
  total: number;
  applicable: number;
  excluded: number;
  implemented: number;
  partly: number;
  planned: number;
  notImplemented: number;
}

/** Counts for a version, for one theme or for all of them. */
export const soaCounts = (v: SoaVersion | null, theme?: SoaTheme): SoaCounts => {
  const out: SoaCounts = { total: 0, applicable: 0, excluded: 0, implemented: 0, partly: 0, planned: 0, notImplemented: 0 };
  if (!v) return out;
  for (const c of ANNEX_A) {
    if (theme && c.theme !== theme) continue;
    const e = v.entries[c.id];
    if (!e) continue;
    out.total++;
    if (!e.applicable) { out.excluded++; continue; }
    out.applicable++;
    if (e.status === "Implemented") out.implemented++;
    else if (e.status === "Partly implemented") out.partly++;
    else if (e.status === "Planned") out.planned++;
    else out.notImplemented++;
  }
  return out;
};

/** "34 controls: 21 implemented, 9 partly implemented, 4 planned" (zero counts are left out). */
export const soaCountText = (c: SoaCounts): string => {
  const parts = [
    [c.implemented, "implemented"], [c.partly, "partly implemented"], [c.planned, "planned"], [c.notImplemented, "not implemented"], [c.excluded, "excluded"],
  ].filter(([n]) => (n as number) > 0).map(([n, t]) => `${n} ${t}`);
  return `${c.total} ${c.total === 1 ? "control" : "controls"}${parts.length ? `: ${parts.join(", ")}` : ""}`;
};

/** Annex A controls an asset risk is treated by: those chosen in its "Reduce" decision, or carried over on older records. */
export const treatingControls = (r: InfosecRisk): string[] => {
  const t = riskWf(r).treatment;
  if (t?.decision === "Reduce") return t.controls ?? [];
  if (r.wf) return [];
  return r.annex.split(",").map((x) => x.trim()).filter((x) => ANNEX_BY_ID.has(x));
};

/** The asset risks a control treats. */
export const controlRisks = (controlId: string, risks: InfosecRisk[]): InfosecRisk[] => risks.filter((r) => treatingControls(r).includes(controlId));

/** What is missing before a version can go to the Risk Committee. */
export const soaGaps = (v: SoaVersion): string[] => {
  const gaps: string[] = [];
  const noWhy = ANNEX_A.filter((c) => v.entries[c.id] && !v.entries[c.id].applicable && !v.entries[c.id].justification.trim());
  const noOwner = ANNEX_A.filter((c) => v.entries[c.id]?.applicable && !v.entries[c.id].owner.trim());
  if (noWhy.length) gaps.push(`a justification for each excluded control (${noWhy.map((c) => c.id).join(", ")})`);
  if (noOwner.length) gaps.push(`an owner for each control that applies (${noOwner.map((c) => c.id).join(", ")})`);
  return gaps;
};

/** How many controls differ between two versions. */
export const soaChangedControls = (a: SoaVersion, b: SoaVersion): string[] =>
  ANNEX_A.filter((c) => JSON.stringify(a.entries[c.id]) !== JSON.stringify(b.entries[c.id])).map((c) => c.id);

export type SoaCommand =
  | { type: "edit"; control: string; patch: Partial<SoaEntry> }
  | { type: "submit" }
  | { type: "withdraw" }
  | { type: "approve"; note?: string }
  | { type: "return"; reason: string }
  | { type: "discard"; reason: string };
export type SoaCommandType = SoaCommand["type"];

/** The steps this person may take on the statement now. */
export const allowedSoa = (s: SoaStatement, a: Actor): Set<SoaCommandType> => {
  const out = new Set<SoaCommandType>();
  const open = soaOpen(s);
  if (isLead(a)) {
    if (!open || open.status === "Draft" || open.status === "Returned") out.add("edit");
    if (open && (open.status === "Draft" || open.status === "Returned")) { out.add("submit"); if (soaInForce(s)) out.add("discard"); }
    if (open?.status === "With Risk Committee") out.add("withdraw");
  }
  if (isCommittee(a) && open?.status === "With Risk Committee") { out.add("approve"); out.add("return"); }
  return out;
};

export type SoaResult = { ok: true; soa: SoaStatement } | { ok: false; error: string };

const ENTRY_LABELS: Record<string, string> = { applicable: "Applies", justification: "Justification", status: "Implementation", owner: "Owner" };
const showEntry = (e: SoaEntry) => ({ ...e, applicable: e.applicable ? "Yes" : "No (excluded)" });

/** Applies one step to the statement as one person. Nothing changes when it is refused. */
export const applySoa = (s: SoaStatement, cmd: SoaCommand, a: Actor, now: string): SoaResult => {
  if (!allowedSoa(s, a).has(cmd.type)) return { ok: false, error: `You cannot do that now. The ${LEAD_SHORT} prepares the statement and the Risk Committee approves it.` };
  const fail = (error: string): SoaResult => ({ ok: false, error });
  const open = soaOpen(s);
  const inForce = soaInForce(s);
  const put = (v: SoaVersion, extra: SoaVersion[] = s.versions): SoaVersion[] => (extra.some((x) => x.version === v.version) ? extra.map((x) => (x.version === v.version ? v : x)) : [...extra, v]);
  const done = (versions: SoaVersion[], ...h: ChangeEntry[]): SoaResult => ({ ok: true, soa: { versions, history: [...s.history, ...h] } });

  switch (cmd.type) {
    case "edit": {
      const control = annexControl(cmd.control);
      if (!control) return fail("That control is not in Annex A.");
      const opened: ChangeEntry[] = [];
      let draft = open;
      if (!draft) {
        // Editing an approved statement opens the next version as a draft; the approved one stays in force.
        const n = Math.max(0, ...s.versions.map((v) => v.version)) + 1;
        draft = { version: n, status: "Draft", entries: { ...(inForce?.entries ?? {}) }, openedBy: a.name, openedAt: now };
        opened.push(entry(a, now, inForce ? `Version ${n} opened as a draft. Version ${inForce.version} stays in force until the new one is approved` : `Version ${n} opened as a draft`, { to: "Draft" }));
      }
      const before = draft.entries[control.id] ?? { applicable: true, justification: "", status: "Not implemented" as SoaImplStatus, owner: "" };
      const after: SoaEntry = { ...before, ...cmd.patch, justification: (cmd.patch.justification ?? before.justification).trim(), owner: (cmd.patch.owner ?? before.owner).trim() };
      if (!(SOA_STATUSES as readonly string[]).includes(after.status)) return fail("Choose the implementation status.");
      if (!after.applicable && !after.justification) return fail(`Say why ${control.id} does not apply before excluding it.`);
      const changes = diff(showEntry(before) as unknown as Record<string, unknown>, showEntry(after) as unknown as Record<string, unknown>, ENTRY_LABELS).map((x) => ({ ...x, field: `${control.id} · ${x.field}` }));
      if (!changes.length) return fail("Nothing was changed.");
      const next: SoaVersion = { ...draft, entries: { ...draft.entries, [control.id]: after } };
      return done(put(next), ...opened, entry(a, now, `${control.id} ${control.title} changed in draft version ${next.version}`, { changes }));
    }
    case "submit": {
      const gaps = soaGaps(open!);
      if (gaps.length) return fail(`Before sending, add ${gaps.join("; ")}.`);
      const changed = inForce ? soaChangedControls(inForce, open!).length : ANNEX_A.length;
      return done(put({ ...open!, status: "With Risk Committee", submittedBy: a.name, submittedAt: now }), entry(a, now, `Version ${open!.version} sent to the Risk Committee for approval`, { from: open!.status, to: "With Risk Committee", reason: inForce ? `${changed} ${changed === 1 ? "control differs" : "controls differ"} from version ${inForce.version}` : undefined }));
    }
    case "withdraw":
      return done(put({ ...open!, status: "Draft", submittedBy: undefined, submittedAt: undefined }), entry(a, now, `Version ${open!.version} taken back to edit`, { from: "With Risk Committee", to: "Draft" }));
    case "approve": {
      if (open!.submittedBy === a.name) return fail("You sent this version yourself, so someone else has to approve it.");
      const versions = s.versions.map((v) => (v.status === "Approved" ? { ...v, status: "Superseded" as const } : v));
      return done(put({ ...open!, status: "Approved", approvedBy: a.name, approvedAt: now }, versions), entry(a, now, `Version ${open!.version} approved by the Risk Committee. It is now in force`, { from: "With Risk Committee", to: "Approved", reason: cmd.note?.trim() || undefined }));
    }
    case "return": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(put({ ...open!, status: "Returned" }), entry(a, now, `Version ${open!.version} sent back for changes`, { from: "With Risk Committee", to: "Returned", reason: cmd.reason.trim() }));
    }
    case "discard": {
      const e = need(cmd.reason, "A reason for discarding the draft");
      if (e) return fail(e);
      return done(s.versions.filter((v) => v.version !== open!.version), entry(a, now, `Draft version ${open!.version} discarded. Version ${inForce!.version} stays in force`, { from: open!.status, reason: cmd.reason.trim() }));
    }
  }
};

/** The path of the open version (or of the one in force) as a row of steps. */
export const soaProgress = (s: SoaStatement): IsmsStep[] => {
  const open = soaOpen(s);
  const v = open ?? soaInForce(s);
  if (!v) return [];
  const k = v.status === "Approved" ? 3 : v.status === "With Risk Committee" ? 1 : 0;
  const st = (i: number): IsmsStep["state"] => (k > i ? "done" : k === i ? "current" : "todo");
  return [
    { label: `Version ${v.version} drafted`, who: "Information security lead", state: st(0), note: v.status === "Returned" ? "Sent back for changes" : undefined },
    { label: "Approval", who: "Risk Committee", state: st(1) },
    { label: "In force", who: "Risk Committee", state: k === 3 ? "done" : "todo", note: v.approvedAt ? `Since ${v.approvedAt.slice(0, 10)}` : undefined },
  ];
};

/* ── Starting statement for the demonstration ── */

const SEED_PARTLY = ["A.5.7", "A.5.9", "A.5.12", "A.5.13", "A.5.16", "A.5.21", "A.5.23", "A.5.30", "A.6.3", "A.6.7", "A.7.7", "A.7.10", "A.8.5", "A.8.8", "A.8.9", "A.8.12", "A.8.15", "A.8.16", "A.8.22", "A.8.32"];
const SEED_PLANNED = ["A.5.22", "A.5.28", "A.5.35", "A.7.4", "A.7.12", "A.8.10", "A.8.11", "A.8.23"];
const SEED_NOT = ["A.5.6", "A.8.14"];
const SEED_EXCLUDED: Record<string, string> = {
  "A.8.4": "No software source code is held: all applications are bought as packaged or cloud services.",
  "A.8.25": "Software is not developed in-house. Supplier development is covered under A.5.19 to A.5.22.",
  "A.8.28": "No in-house coding takes place.",
  "A.8.30": "No development work is outsourced: only packaged or cloud services are bought.",
  "A.8.33": "No in-house development or test environments use production information.",
};
const SEED_OWNER: Record<SoaTheme, string> = { Organizational: "Amira Hassan", People: "Head of Human Capital", Physical: "Lena Kovac", Technological: "Jin Park" };
const SEED_OWNER_BY_ID: Record<string, string> = {
  "A.5.15": "Omar Velasquez", "A.5.16": "Omar Velasquez", "A.5.17": "Omar Velasquez", "A.5.18": "Omar Velasquez", "A.5.19": "Jin Park", "A.5.20": "Jin Park", "A.5.21": "Jin Park", "A.5.22": "Jin Park",
  "A.5.23": "Jin Park", "A.5.24": "Omar Velasquez", "A.5.25": "Omar Velasquez", "A.5.26": "Omar Velasquez", "A.5.27": "Omar Velasquez", "A.5.28": "Omar Velasquez", "A.5.29": "Lena Kovac", "A.5.30": "Lena Kovac",
  "A.8.2": "Omar Velasquez", "A.8.3": "Omar Velasquez", "A.8.5": "Omar Velasquez", "A.8.12": "Omar Velasquez", "A.8.15": "Omar Velasquez", "A.8.16": "Omar Velasquez", "A.8.24": "Omar Velasquez",
};

/** Sample statement the demonstration starts from: version 1, approved, built around the six controls the earlier screen listed. */
export const seedSoa = (): SoaStatement => {
  const entries: Record<string, SoaEntry> = {};
  for (const c of ANNEX_A) {
    const excluded = SEED_EXCLUDED[c.id];
    entries[c.id] = {
      applicable: !excluded,
      justification: excluded ?? "",
      status: excluded || SEED_NOT.includes(c.id) ? "Not implemented" : SEED_PLANNED.includes(c.id) ? "Planned" : SEED_PARTLY.includes(c.id) ? "Partly implemented" : "Implemented",
      owner: excluded ? "" : SEED_OWNER_BY_ID[c.id] ?? SEED_OWNER[c.theme],
    };
  }
  const at = "2026-09-14T10:00";
  return {
    versions: [{ version: 1, status: "Approved", entries, openedBy: "Amira Hassan", openedAt: "2026-08-24T09:00", submittedBy: "Amira Hassan", submittedAt: "2026-09-02T15:30", approvedBy: "Risk Committee Chair", approvedAt: at }],
    history: [
      { at: "2026-08-24T09:00", by: "Amira Hassan", role: "GRC Director", action: "Version 1 opened as a draft (sample starting data)", to: "Draft" },
      { at: "2026-09-02T15:30", by: "Amira Hassan", role: "GRC Director", action: "Version 1 sent to the Risk Committee for approval", from: "Draft", to: "With Risk Committee" },
      { at, by: "Risk Committee Chair", role: "Risk Management Committee", action: "Version 1 approved by the Risk Committee. It is now in force", from: "With Risk Committee", to: "Approved" },
    ],
  };
};

/* ═══════════════════════════ 4 · Work waiting for one person ═══════════════════════════ */

export interface IsmsTask {
  /** Record id and kind, unique in the list: "IS-02:treatment" */
  id: string;
  title: string;
  /** What this person is asked to do */
  what: string;
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
  /** Where in Information Security to do it */
  tab: "Asset Inventory" | "Risk Assessment" | "Statement of Applicability";
}

export interface IsmsTaskState {
  assets: Asset[];
  ismsRisks: InfosecRisk[];
  settings: GrcSettings;
  /** The statement from the `useIsms` store. Leave out to skip its tasks. */
  soa?: SoaStatement;
}

/** The information-security work waiting for one person: decisions they can take and work that is theirs to do. */
export const ismsTasks = (state: IsmsTaskState, a: Actor, today: string): IsmsTask[] => {
  const out: IsmsTask[] = [];
  const now = `${today}T00:00`;

  for (const asset of state.assets) {
    const can = allowedAsset(asset, a);
    const c = clsOf(asset);
    const title = `${asset.id} · ${asset.name}`;
    if (can.has("confirm")) out.push({ id: `${asset.id}:confirm`, title, what: c.pending ? "Confirm the change to the classification, or send it back" : "Confirm the classification, or send it back", overdue: false, sev: "med", tab: "Asset Inventory" });
    else if (can.has("propose") && c.status === "Returned") out.push({ id: `${asset.id}:returned`, title, what: "Change the classification that was sent back and propose it again", overdue: false, sev: "med", tab: "Asset Inventory" });
    else if (can.has("propose") && c.status === "Not proposed") out.push({ id: `${asset.id}:propose`, title, what: "Propose the classification of this asset", overdue: false, sev: "low", tab: "Asset Inventory" });
  }

  for (const r of state.ismsRisks) {
    const dept = riskDept(r, state.assets);
    const ctx: RiskCtx = { now, settings: state.settings, dept };
    const can = allowedRisk(r, a, ctx);
    const w = riskWf(r);
    const t = treatmentOf(r, state.settings, today);
    const title = `${r.id} · ${r.threat} on ${r.asset}`;
    const sev: IsmsTask["sev"] = t.above ? "high" : "med";
    const push = (kind: string, what: string, due?: string, overdue = false, s: IsmsTask["sev"] = sev) => out.push({ id: `${r.id}:${kind}`, title, what, due, overdue, sev: overdue ? "high" : s, tab: "Risk Assessment" });
    const mine = isChampionOf(a, dept) || isHeadOf(a, dept) || w.preparedBy === a.name || w.submittedBy === a.name;

    if (can.has("record")) push("review", w.pending ? "Review the re-rating and record it, or send it back" : "Review the asset risk and record it, or send it back");
    if (can.has("submit") && mine) push("draft", w.status === "Returned" ? "Change the returned asset risk and send it again" : "Finish the draft asset risk and send it for review", undefined, false, "low");
    if (w.recordedBy && w.status === "Returned" && can.has("rerate") && mine) push("rerate", "Change the returned re-rating and send it again, or withdraw it");
    if (can.has("acknowledgeAcceptance")) push("acknowledge", "Acknowledge the exposure, or decline the acceptance");
    if (can.has("decideAcceptance")) push("decide", "Decide the acceptance of a risk above appetite");
    if ((t.code === "required" || t.code === "acceptance-expired") && can.has("reduce") && (isChampionOf(a, dept) || isHeadOf(a, dept)))
      push("treatment", t.code === "acceptance-expired" ? "The acceptance has expired: decide the treatment again" : "Decide the treatment: reduce, accept, transfer or avoid", t.due, t.code === "acceptance-expired" || (!!t.due && t.due < today));
    if (!t.actionNeeded && w.status === "Recorded" && w.nextReview && w.nextReview < today && can.has("review") && (isChampionOf(a, dept) || isHeadOf(a, dept))) push("monitor", "Carry out the review that is due", w.nextReview, true, "low");
  }

  if (state.soa) {
    const can = allowedSoa(state.soa, a);
    const open = soaOpen(state.soa);
    if (open && can.has("approve")) out.push({ id: `SOA-${open.version}:approve`, title: `Statement of Applicability · version ${open.version}`, what: "Approve the statement, or send it back", overdue: false, sev: "med", tab: "Statement of Applicability" });
    if (open && can.has("submit")) out.push({ id: `SOA-${open.version}:draft`, title: `Statement of Applicability · version ${open.version}`, what: open.status === "Returned" ? "Change the statement as the Risk Committee asked and send it again" : "Finish the draft statement and send it to the Risk Committee", overdue: false, sev: open.status === "Returned" ? "med" : "low", tab: "Statement of Applicability" });
  }

  const order = { high: 0, med: 1, low: 2 };
  return out.sort((x, y) => Number(y.overdue) - Number(x.overdue) || order[x.sev] - order[y.sev] || (x.due ?? "9999").localeCompare(y.due ?? "9999"));
};
