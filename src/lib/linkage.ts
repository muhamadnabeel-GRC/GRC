/**
 * Integrated risk linkage — the ERM ↔ ISMS ↔ BCMS chain.
 *
 * Keystone's differentiator: a risk is never assessed in isolation. An
 * enterprise risk (ISO 31000) is linked to the information assets it exposes
 * (ISO 27001, with their CIA ratings and asset-level risks), which in turn
 * support critical processes from the BIA (ISO 22301) and the continuity plans
 * that recover them. This module derives that chain from the registers and
 * applies the integrity rules:
 *
 *  - Rating floors: an asset cannot be rated below what the critical processes
 *    and risks it supports require. A lower rating is blocked and needs a
 *    justified, logged override.
 *  - Integration findings: gaps that only show up when the three registers are
 *    read together (recovery gaps, missing backups/redundancy, plans missing
 *    for exposed critical processes, assets with no ISMS assessment).
 *
 * Everything here is pure: pass a LinkageContext in, get results out.
 */
import type {
  Asset,
  AssetRatingField,
  Bcp,
  BiaRow,
  CorrectiveAction,
  Incident,
  InfosecRisk,
  Kri,
  RatingOverride,
  Risk,
  RiskControl,
} from "@/types/domain";
import { residualClass, riskResidual, rtoPriority, tfLabel, treatmentMandatory } from "@/lib/methodology";
import type { ResidualClass } from "@/types/domain";

export type Domain = "ERM" | "ISMS" | "BCMS";

export interface LinkageContext {
  risks: Risk[];
  assets: Asset[];
  ismsRisks: InfosecRisk[];
  processes: BiaRow[];
  bcps: Bcp[];
  controls: Record<string, RiskControl[]>;
  kris: Kri[];
  actions: CorrectiveAction[];
  incidents: Incident[];
  biaRiskLinks: { processId: string; riskId: string }[];
  overrides: RatingOverride[];
}

/* ─────────────────────────── criticality scale ─────────────────────────── */

export const CRIT_LEVELS = ["Low", "Medium", "High", "Critical"] as const;
export type AssetCriticality = (typeof CRIT_LEVELS)[number];
export const critRank = (c: string): number => Math.max(0, CRIT_LEVELS.indexOf(c as AssetCriticality));

export const FIELD_LABEL: Record<AssetRatingField, string> = {
  C: "Confidentiality",
  I: "Integrity",
  A: "Availability",
  crit: "Criticality",
};

/** Parse an asset RTO/RPO string ("4h", "15m", "1 wk", "—") to hours. */
export const parseHours = (v: string | null | undefined): number | null => {
  if (!v) return null;
  const m = v.trim().match(/^(\d+(?:\.\d+)?)\s*(m|min|h|hr|hrs|d|wk|w)?/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const u = (m[2] || "h").toLowerCase();
  return u.startsWith("m") ? n / 60 : u === "d" ? n * 24 : u.startsWith("w") ? n * 168 : n;
};

const fmtHours = (h: number): string => (h < 1 ? `${Math.round(h * 60)}m` : tfLabel(h));

/* ─────────────────────────── lookups ─────────────────────────── */

export const assetProcesses = (asset: Asset, ctx: LinkageContext): BiaRow[] =>
  (asset.supports || []).map((id) => ctx.processes.find((p) => p.id === id)).filter((p): p is BiaRow => !!p);

export const riskAssets = (risk: Risk, ctx: LinkageContext): Asset[] => {
  const ids = new Set<string>(risk.links.assetIds || []);
  ctx.assets.forEach((a) => a.erm === risk.id && ids.add(a.id));
  ctx.ismsRisks
    .filter((r) => r.erm === risk.id)
    .forEach((r) => {
      const a = ctx.assets.find((x) => x.name === r.asset);
      if (a) ids.add(a.id);
    });
  return ctx.assets.filter((a) => ids.has(a.id));
};

export const assetRisks = (asset: Asset, ctx: LinkageContext): Risk[] =>
  ctx.risks.filter((r) => riskAssets(r, ctx).some((a) => a.id === asset.id));

export interface LinkedProcess extends BiaRow {
  /** How the risk reaches this process: asset names, or "Raised in BIA". */
  via: string[];
}

export const riskProcesses = (risk: Risk, ctx: LinkageContext, assets = riskAssets(risk, ctx)): LinkedProcess[] => {
  const map = new Map<string, LinkedProcess>();
  const add = (p: BiaRow, via: string) => {
    const cur = map.get(p.id) || { ...p, via: [] };
    if (!cur.via.includes(via)) cur.via.push(via);
    map.set(p.id, cur);
  };
  assets.forEach((a) => assetProcesses(a, ctx).forEach((p) => add(p, a.name)));
  ctx.biaRiskLinks
    .filter((l) => l.riskId === risk.id)
    .forEach((l) => {
      const p = ctx.processes.find((x) => x.id === l.processId);
      if (p) add(p, "Raised in BIA");
    });
  return [...map.values()].sort((a, b) => a.rto - b.rto);
};

export const processAssets = (processId: string, ctx: LinkageContext): Asset[] =>
  ctx.assets.filter((a) => (a.supports || []).includes(processId));

export const processRisks = (processId: string, ctx: LinkageContext): Risk[] =>
  ctx.risks.filter((r) => riskProcesses(r, ctx).some((p) => p.id === processId));

export const processPlans = (processId: string, ctx: LinkageContext): Bcp[] =>
  ctx.bcps.filter((b) => (b.covers || []).includes(processId));

/* ─────────────────────────── rating floors ─────────────────────────── */

export interface FloorReason {
  field: AssetRatingField;
  text: string;
}

export interface RatingFloor {
  C: number;
  I: number;
  A: number;
  crit: AssetCriticality;
  reasons: FloorReason[];
}

/** Availability required by the fastest process an asset supports: Platinum/Gold 5 · Silver 4 · Bronze 3. */
const availabilityForRto = (rto: number): number => (rto <= 4 ? 5 : rto <= 8 ? 4 : 3);

/**
 * The minimum ratings an asset must carry, given what it supports.
 * Pass `supports` to evaluate a draft link set (e.g. while registering an asset).
 */
export const assetFloor = (asset: Asset, ctx: LinkageContext): RatingFloor => {
  const floor: RatingFloor = { C: 1, I: 1, A: 1, crit: "Low", reasons: [] };
  const raise = (field: AssetRatingField, value: number | AssetCriticality, text: string) => {
    if (field === "crit") {
      if (critRank(value as string) > critRank(floor.crit)) floor.crit = value as AssetCriticality;
    } else if ((value as number) > floor[field]) floor[field] = value as number;
    floor.reasons.push({ field, text });
  };

  const procs = assetProcesses(asset, ctx);
  const critical = procs.filter((p) => p.critical);
  critical.forEach((p) => raise("crit", "Critical", `Supports critical process “${p.process}” (${p.dept})`));
  procs.filter((p) => !p.critical).forEach((p) => raise("crit", "High", `Supports process “${p.process}” (${p.dept})`));

  if (procs.length) {
    const fastest = procs.reduce((a, b) => (b.rto < a.rto ? b : a));
    const tier = rtoPriority(fastest.rto);
    raise("A", availabilityForRto(fastest.rto), `“${fastest.process}” must recover within ${tfLabel(fastest.rto)} (${tier?.t ?? "—"})`);
  }
  if (critical.length) raise("I", 4, `Data integrity underpins ${critical.length} critical process${critical.length > 1 ? "es" : ""}`);

  if (asset.classification === "Restricted") raise("C", 5, "Information is classified Restricted");
  else if (asset.classification === "Confidential") raise("C", 4, "Information is classified Confidential");

  assetRisks(asset, ctx).forEach((r) => {
    const res = riskResidual(r);
    if (treatmentMandatory(res)) raise("crit", "High", `Exposed to ${r.id} “${r.title}” (${res})`);
  });

  return floor;
};

export interface FloorViolation {
  field: AssetRatingField;
  current: number | string;
  required: number | string;
  reasons: string[];
  /** Set when a logged override covers this exact value. */
  override?: RatingOverride;
}

const fieldValue = (a: Pick<Asset, "C" | "I" | "A" | "crit">, f: AssetRatingField): number | string => a[f];

/** Ratings in `proposed` that fall below the asset's floor. */
export const checkRatings = (
  asset: Asset,
  proposed: Pick<Asset, "C" | "I" | "A" | "crit">,
  ctx: LinkageContext,
): FloorViolation[] => {
  const floor = assetFloor(asset, ctx);
  const out: FloorViolation[] = [];
  (["C", "I", "A", "crit"] as AssetRatingField[]).forEach((f) => {
    const cur = fieldValue(proposed, f);
    const req = floor[f];
    const below = f === "crit" ? critRank(cur as string) < critRank(req as string) : (cur as number) < (req as number);
    if (!below) return;
    const override = [...ctx.overrides]
      .reverse()
      .find((o) => o.assetId === asset.id && o.field === f && String(o.chosen) === String(cur));
    out.push({ field: f, current: cur, required: req, reasons: floor.reasons.filter((r) => r.field === f).map((r) => r.text), override });
  });
  return out;
};

export const floorViolations = (asset: Asset, ctx: LinkageContext): FloorViolation[] => checkRatings(asset, asset, ctx);

/* ─────────────────────────── integration findings ─────────────────────────── */

export type FindingKind =
  | "under-rated-asset"
  | "override-in-place"
  | "recovery-gap"
  | "no-backup-control"
  | "no-redundancy-control"
  | "weak-resilience-control"
  | "process-without-plan"
  | "plan-never-tested"
  | "asset-without-isms-assessment"
  | "isms-risk-unlinked"
  | "category-unlinked";

export interface IntegrationFinding {
  id: string;
  kind: FindingKind;
  severity: "high" | "med" | "low";
  domains: Domain[];
  title: string;
  detail: string;
  recommendation: string;
  standard?: string;
  riskId?: string;
  assetId?: string;
  processId?: string;
}

const SEV_ORDER = { high: 0, med: 1, low: 2 } as const;
const sortFindings = (fs: IntegrationFinding[]) => fs.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

const BACKUP_RX = /backup|offline|immutable|restore|air.?gap/i;
const REDUNDANCY_RX = /failover|redundan|\bDR\b|disaster|alternate|secondary|diversif|portability|cross-train|succession|backup roster/i;

export const isCyberRisk = (r: Risk) => /information security|cyber/i.test(r.category + " " + r.title);
const isContinuityRisk = (r: Risk) => /continuity|third-party|vendor|outage/i.test(r.category + " " + r.title);

/** Domains a risk's category says it should reach. */
export const expectedDomains = (r: Risk): Domain[] => {
  const d: Domain[] = ["ERM"];
  if (/information security/i.test(r.category)) d.push("ISMS");
  if (/continuity/i.test(r.category)) d.push("BCMS");
  return d;
};

/** Findings about a single asset's ratings and recovery capability. */
export const assetFindings = (asset: Asset, ctx: LinkageContext, riskId?: string): IntegrationFinding[] => {
  const out: IntegrationFinding[] = [];
  const viol = floorViolations(asset, ctx);
  const open = viol.filter((v) => !v.override);
  const covered = viol.filter((v) => v.override);
  if (open.length) {
    out.push({
      id: `under-rated-asset:${asset.id}`,
      kind: "under-rated-asset",
      severity: "high",
      domains: ["ISMS", "BCMS"],
      title: `${asset.name} is rated below what it supports`,
      detail: open.map((v) => `${FIELD_LABEL[v.field]} ${v.current} (needs ${v.required})`).join(" · "),
      recommendation: "Raise the rating to the system minimum, or record a justified override.",
      standard: "ISO 27001 A.5.12 · ISO 22301 8.2.2",
      assetId: asset.id,
      riskId,
    });
  }
  if (covered.length) {
    out.push({
      id: `override-in-place:${asset.id}`,
      kind: "override-in-place",
      severity: "low",
      domains: ["ISMS"],
      title: `${asset.name} carries a logged rating override`,
      detail: covered.map((v) => `${FIELD_LABEL[v.field]} kept at ${v.current} (minimum ${v.required}) by ${v.override!.actor}`).join(" · "),
      recommendation: "Review the justification at the next ISMS management review.",
      assetId: asset.id,
      riskId,
    });
  }
  ctx.ismsRisks
    .filter((r) => r.asset === asset.name && !r.erm)
    .forEach((r) => {
      const res = residualClass(r.inherent, r.ctrl);
      if (res !== "Active Management" && res !== "Continuous Review") return;
      out.push({
        id: `isms-risk-unlinked:${r.id}`,
        kind: "isms-risk-unlinked",
        severity: res === "Active Management" ? "high" : "med",
        domains: ["ISMS", "ERM"],
        title: `Asset risk ${r.id} is not in the risk register`,
        detail: `“${r.threat}” on ${asset.name} needs ${res}, but it doesn't roll up to any enterprise risk.`,
        recommendation: `Link it to an existing ERM risk, or escalate it as a Tier 2 risk for ${asset.dept}.`,
        standard: "ISO 27001 6.1.2 · ISO 31000 6.4",
        assetId: asset.id,
        riskId,
      });
    });
  const assetRto = parseHours(asset.rto);
  if (assetRto != null) {
    const breached = assetProcesses(asset, ctx).filter((p) => assetRto > p.rto);
    if (breached.length) {
      const worst = breached.reduce((a, b) => (b.rto < a.rto ? b : a));
      out.push({
        id: `recovery-gap:${asset.id}`,
        kind: "recovery-gap",
        severity: "high",
        domains: ["ISMS", "BCMS"],
        title: `${asset.name} recovers slower than the processes it supports`,
        detail: `Asset RTO ${fmtHours(assetRto)} · “${worst.process}” needs ${tfLabel(worst.rto)}${breached.length > 1 ? ` (+${breached.length - 1} more)` : ""}`,
        recommendation: `Add redundancy or failover so ${asset.name} can be restored within ${tfLabel(worst.rto)}, or revisit the process RTO in the BIA.`,
        standard: "ISO 22301 8.3 · ISO 27001 A.8.14",
        assetId: asset.id,
        processId: worst.id,
        riskId,
      });
    }
  }
  return out;
};

export interface RiskLinkage {
  risk: Risk;
  residual: ResidualClass;
  domains: Domain[];
  expected: Domain[];
  assets: Asset[];
  ismsRisks: InfosecRisk[];
  processes: LinkedProcess[];
  criticalProcesses: LinkedProcess[];
  bcps: Bcp[];
  controls: RiskControl[];
  kris: Kri[];
  actions: CorrectiveAction[];
  incidents: Incident[];
  findings: IntegrationFinding[];
}

export const riskLinkage = (risk: Risk, ctx: LinkageContext): RiskLinkage => {
  const assets = riskAssets(risk, ctx);
  const ismsRisks = ctx.ismsRisks.filter((r) => r.erm === risk.id);
  const processes = riskProcesses(risk, ctx, assets);
  const criticalProcesses = processes.filter((p) => p.critical);
  const bcps = ctx.bcps.filter((b) => (b.covers || []).some((id) => processes.some((p) => p.id === id)));
  const controls = ctx.controls[risk.id] || [];
  const domains: Domain[] = ["ERM"];
  if (assets.length || ismsRisks.length) domains.push("ISMS");
  if (processes.length) domains.push("BCMS");
  const expected = expectedDomains(risk);

  const findings: IntegrationFinding[] = [];
  assets.forEach((a) => findings.push(...assetFindings(a, ctx, risk.id)));

  const criticalAssets = assets.filter((a) => assetProcesses(a, ctx).some((p) => p.critical));
  if (isCyberRisk(risk) && criticalAssets.length) {
    const backup = controls.find((c) => BACKUP_RX.test(c.n));
    if (!backup) {
      findings.push({
        id: `no-backup-control:${risk.id}`,
        kind: "no-backup-control",
        severity: "high",
        domains: ["ERM", "ISMS", "BCMS"],
        title: "No offline backup control for the critical assets this risk exposes",
        detail: `${criticalAssets.map((a) => a.name).join(", ")} support ${criticalProcesses.length} critical process${criticalProcesses.length === 1 ? "" : "es"}; none of the ${controls.length} linked controls covers backup and restore.`,
        recommendation: `Implement offline/immutable backups with tested restores for ${criticalAssets.map((a) => a.name).join(", ")}, and add a ransomware-recovery scenario to the BC plan.`,
        standard: "ISO 27001 A.8.13 · ISO 22301 8.4.4",
        riskId: risk.id,
      });
    }
  }
  if ((isContinuityRisk(risk) || isCyberRisk(risk)) && criticalProcesses.length) {
    const red = controls.find((c) => REDUNDANCY_RX.test(c.n));
    if (!red) {
      findings.push({
        id: `no-redundancy-control:${risk.id}`,
        kind: "no-redundancy-control",
        severity: criticalProcesses.some((p) => p.rto <= 4) ? "high" : "med",
        domains: ["ERM", "BCMS"],
        title: "No redundancy or failover control for exposed critical processes",
        detail: `${criticalProcesses.length} critical process${criticalProcesses.length === 1 ? "" : "es"} exposed; fastest RTO ${tfLabel(criticalProcesses[0].rto)} (${rtoPriority(criticalProcesses[0].rto)?.t}).`,
        recommendation: "Add a redundancy, failover or alternate-provider control and test it against the process RTO.",
        standard: "ISO 22301 8.3 · ISO 27001 A.8.14",
        riskId: risk.id,
      });
    } else if (red.rating >= 7) {
      findings.push({
        id: `weak-resilience-control:${risk.id}`,
        kind: "weak-resilience-control",
        severity: "med",
        domains: ["ERM", "BCMS"],
        title: `Resilience control “${red.n}” is rated poor (${red.rating}/10)`,
        detail: `It is the only recovery control for ${criticalProcesses.length} critical process${criticalProcesses.length === 1 ? "" : "es"}.`,
        recommendation: "Exercise the failover end-to-end and re-rate the control with evidence.",
        standard: "ISO 22301 8.5",
        riskId: risk.id,
      });
    }
  }

  criticalProcesses.forEach((p) => {
    const plans = processPlans(p.id, ctx);
    if (!plans.length) {
      findings.push({
        id: `process-without-plan:${p.id}`,
        kind: "process-without-plan",
        severity: p.rto <= 4 ? "high" : "med",
        domains: ["BCMS"],
        title: `“${p.process}” has no continuity plan`,
        detail: `Critical process (${p.dept}, RTO ${tfLabel(p.rto)}) reached through ${p.via.join(", ")}.`,
        recommendation: "Create a BC plan covering this process, with recovery strategies for the linked assets.",
        standard: "ISO 22301 8.4.4",
        processId: p.id,
        riskId: risk.id,
      });
    } else if (plans.every((b) => !b.lastTest)) {
      findings.push({
        id: `plan-never-tested:${p.id}`,
        kind: "plan-never-tested",
        severity: "med",
        domains: ["BCMS"],
        title: `The plan for “${p.process}” has never been exercised`,
        detail: `${plans.map((b) => b.id).join(", ")} · status ${plans[0].status}.`,
        recommendation: "Schedule a tabletop or technical exercise before the next review.",
        standard: "ISO 22301 8.5",
        processId: p.id,
        riskId: risk.id,
      });
    }
  });

  if (isCyberRisk(risk)) {
    criticalAssets
      .filter((a) => !ctx.ismsRisks.some((r) => r.asset === a.name))
      .forEach((a) =>
        findings.push({
          id: `asset-without-isms-assessment:${a.id}`,
          kind: "asset-without-isms-assessment",
          severity: "med",
          domains: ["ISMS"],
          title: `${a.name} has no ISO 27001 risk assessment`,
          detail: `Critical asset exposed to ${risk.id}, but no threat × vulnerability × CIA assessment is recorded.`,
          recommendation: "Assess the asset in the ISMS risk register and link it to this enterprise risk.",
          standard: "ISO 27001 6.1.2",
          assetId: a.id,
          riskId: risk.id,
        }),
      );
  }

  expected
    .filter((d) => !domains.includes(d))
    .forEach((d) =>
      findings.push({
        id: `category-unlinked:${risk.id}:${d}`,
        kind: "category-unlinked",
        severity: "med",
        domains: [d],
        title: d === "BCMS" ? "Continuity risk not linked to any BIA process" : "Information-security risk not linked to any asset",
        detail: `Categorised as “${risk.category}”.`,
        recommendation: d === "BCMS" ? "Link the critical processes this risk would disrupt." : "Link the information assets this risk exposes.",
        riskId: risk.id,
      }),
    );

  return {
    risk,
    residual: riskResidual(risk),
    domains,
    expected,
    assets,
    ismsRisks,
    processes,
    criticalProcesses,
    bcps,
    controls,
    kris: ctx.kris.filter((k) => k.risk === risk.id),
    actions: ctx.actions.filter((a) => a.risk === risk.id),
    incidents: ctx.incidents.filter((i) => i.risk === risk.id),
    findings: sortFindings(findings),
  };
};

/** Every integration finding across the registers, de-duplicated (asset findings appear once). */
export const allFindings = (ctx: LinkageContext): IntegrationFinding[] => {
  const seen = new Map<string, IntegrationFinding>();
  ctx.risks.forEach((r) => riskLinkage(r, ctx).findings.forEach((f) => !seen.has(f.id) && seen.set(f.id, f)));
  ctx.assets.forEach((a) => assetFindings(a, ctx).forEach((f) => !seen.has(f.id) && seen.set(f.id, f)));
  return sortFindings([...seen.values()]);
};
