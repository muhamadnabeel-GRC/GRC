/**
 * The consolidated risk register: everything derived from a risk record
 * (ratings, status, references), the filters and export behind the register
 * view, and the figures behind the portfolio charts.
 */
import { SECTIONS, sectionCode } from "@/data/org";
import {
  NO_CONTROL_RATING,
  RESIDUAL_RISK_LEVEL,
  additionalControlRating,
  averageControlRating,
  controlAdequacyLabel,
  impactLabel,
  inherentScore,
  likelihoodLabel,
  residualLevel,
  riskControlRating,
  riskFinal,
  riskInherent,
  riskResidual,
  riskStatus,
  riskVisible,
  treatmentMandatory,
} from "@/lib/methodology";
import type { InherentRating, ResidualClass, Risk, RiskControl, RiskCycle, RiskLevel, RiskStatus, RiskTreatment } from "@/types/domain";

export const LEVELS: readonly RiskLevel[] = ["Extreme", "Significant", "Moderate", "Low"];
export const ATTENTION: readonly ResidualClass[] = ["Active Management", "Continuous Review", "Periodic Monitoring", "No Major Concern"];
const LEVEL_RANK: Record<RiskLevel, number> = { Extreme: 4, Significant: 3, Moderate: 2, Low: 1 };
const ATTENTION_RANK: Record<ResidualClass, number> = { "Active Management": 4, "Continuous Review": 3, "Periodic Monitoring": 2, "No Major Concern": 1 };

/** A risk with every calculated register field alongside it. */
export interface RegisterRow extends Risk {
  score: number;
  inherent: InherentRating;
  hasControls: boolean;
  /** Average control rating that counts for the risk (9 when no controls are recorded). */
  ctrlRating: number;
  adequacy: string;
  /** Management attention level after current controls. */
  residual: ResidualClass;
  residualLevel: RiskLevel;
  status: RiskStatus;
  needsMitigation: boolean;
  /** Rating of the additional controls; null until a target has been assessed. */
  addRating: number | null;
  addAdequacy: string | null;
  /** Management attention level once the additional controls are in place. */
  final: ResidualClass;
  finalLevel: RiskLevel;
  /** Priority risk whose target has not been assessed yet. */
  awaiting: boolean;
  /** Average completion of its additional controls; null when there are none. */
  completion: number | null;
}

export const registerRow = (r: Risk): RegisterRow => {
  const controls = r.controls ?? [];
  const treatments = r.treatments ?? [];
  const base = { ...r, controls, treatments };
  const residual = riskResidual(base);
  const addRating = additionalControlRating(base);
  const final = riskFinal(base);
  const ctrlRating = riskControlRating(base);
  return {
    ...base,
    ref: r.ref ?? r.id,
    section: r.section ?? "—",
    score: inherentScore(r.L, r.I),
    inherent: riskInherent(r),
    hasControls: controls.length > 0,
    ctrlRating,
    adequacy: controlAdequacyLabel(ctrlRating),
    residual,
    residualLevel: RESIDUAL_RISK_LEVEL[residual],
    status: riskStatus(base),
    needsMitigation: r.mitigationNeeded ?? treatmentMandatory(residual),
    addRating,
    addAdequacy: addRating === null ? null : controlAdequacyLabel(addRating),
    final,
    finalLevel: RESIDUAL_RISK_LEVEL[final],
    awaiting: treatmentMandatory(residual) && addRating === null,
    completion: treatments.length ? Math.round(treatments.reduce((a, t) => a + (t.completion || 0), 0) / treatments.length) : null,
  };
};

export const registerRows = (risks: Risk[]): RegisterRow[] => risks.map(registerRow);

/* ─────────────────────────── references ─────────────────────────── */

const num = (s: string) => parseInt(s.replace(/\D/g, ""), 10) || 0;

/** Next register-wide id: ERM-041, ERM-042, … */
export const nextRiskId = (risks: Pick<Risk, "id">[]): string => `ERM-${String(Math.max(0, ...risks.map((r) => num(r.id))) + 1).padStart(3, "0")}`;

/** Next department risk reference for a section: FIN section "Payroll & Treasury" → PT_R3. */
export const nextRiskRef = (risks: Pick<Risk, "ref">[], section: string): string => {
  const code = sectionCode(section);
  const used = risks.filter((r) => (r.ref || "").startsWith(`${code}_R`)).map((r) => num((r.ref || "").split("_R")[1] || ""));
  return `${code}_R${Math.max(0, ...used) + 1}`;
};

const refStem = (risk: Pick<Risk, "ref">, letter: "C" | "AC") => {
  const [code, n] = (risk.ref || "GEN_R1").split("_R");
  return `${code}_${letter}${n || "1"}`;
};
const nextLineRef = (stem: string, existing: string[]) => {
  const used = existing.map((x) => (x.startsWith(stem) ? num(x.slice(stem.length).replace(/^\./, "")) || 1 : 0));
  const n = Math.max(0, ...used) + 1;
  return existing.length === 0 ? stem : `${stem}.${n}`;
};
/** Next control reference for a risk: PT_C3, then PT_C3.2, PT_C3.3, … */
export const nextControlRef = (risk: Pick<Risk, "ref" | "controls">): string => nextLineRef(refStem(risk, "C"), (risk.controls ?? []).map((c) => c.ref));
/** Next additional-control reference for a risk: PT_AC3, then PT_AC3.2, … */
export const nextTreatmentRef = (risk: Pick<Risk, "ref" | "treatments">): string => nextLineRef(refStem(risk, "AC"), (risk.treatments ?? []).map((t) => t.ref));

/**
 * Completes a risk raised elsewhere in the system (an escalated asset risk, a
 * continuity risk from the BIA, a new submission) so it carries every
 * register field.
 */
export const completeRisk = (r: Partial<Risk> & Pick<Risk, "id" | "title" | "dept">, existing: Risk[]): Risk => {
  const section = r.section || SECTIONS[r.dept]?.[0] || "General";
  const ref = r.ref || nextRiskRef(existing, section);
  const owner = r.owner || "To be assigned";
  const controls: RiskControl[] =
    r.controls ??
    (r.ctrl
      ? [{ ref: refStem({ ref }, "C"), name: "Existing controls (to be detailed)", description: "Carried over when the risk was raised. Replace with the individual controls and rate each one.", type: "Preventive", automation: "Manual", frequency: "Yearly", rating: r.ctrl, owner: r.controlOwner }]
      : []);
  return {
    statement: r.title,
    process: "—",
    category: "Operational - Process",
    controlOwner: owner,
    mitOwner: owner,
    L: 3,
    I: 3,
    lifecycle: "Submitted",
    treatment: "—",
    kri: "—",
    review: "—",
    tier: 2,
    sharedWith: [],
    ...r,
    owner,
    section,
    ref,
    controls,
    treatments: r.treatments ?? [],
    ctrl: averageControlRating(controls.map((c) => c.rating)) ?? NO_CONTROL_RATING,
    links: { incidents: 0, bia: null, assets: 0, infosec: [], assetIds: [], ...r.links },
  };
};

/** Keeps the stored average in step after controls change. */
export const withControls = (r: Risk, controls: RiskControl[]): Risk => ({ ...r, controls, ctrl: averageControlRating(controls.map((c) => c.rating)) ?? NO_CONTROL_RATING });

/* ─────────────────────────── filter and sort ─────────────────────────── */

export interface RegisterFilter {
  dept?: string;
  section?: string;
  /** Residual risk level */
  level?: RiskLevel | "";
  inherent?: RiskLevel | "";
  status?: RiskStatus | "";
  tier?: number | "";
  /** A full category, or a category group such as "Operational" */
  category?: string;
  /** Matrix cell */
  L?: number;
  I?: number;
  /** Only priority risks (Active Management or Continuous Review) */
  priority?: boolean;
  /** Only risks with no current control recorded */
  noControls?: boolean;
  /** Appetite check: applied by the screen, which knows the appetite rules in force */
  appetite?: "above" | "within" | "action" | "";
  /** Everything one department can see: its own risks and those shared with it */
  scope?: string;
  q?: string;
}

export const filterRows = (rows: RegisterRow[], f: RegisterFilter): RegisterRow[] => {
  const q = (f.q || "").trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.dept || r.dept === f.dept) &&
      (!f.section || r.section === f.section) &&
      (!f.level || r.residualLevel === f.level) &&
      (!f.inherent || r.inherent === f.inherent) &&
      (!f.status || r.status === f.status) &&
      (!f.tier || r.tier === f.tier) &&
      (!f.category || r.category === f.category || r.category.startsWith(`${f.category} - `)) &&
      (!f.L || r.L === f.L) &&
      (!f.I || r.I === f.I) &&
      (!f.priority || treatmentMandatory(r.residual)) &&
      (!f.noControls || !r.hasControls) &&
      (!f.scope || riskVisible(r, f.scope)) &&
      (!q || [r.id, r.ref, r.title, r.category, r.owner, r.dept, r.section, r.process].some((x) => (x || "").toLowerCase().includes(q))),
  );
};

export type SortKey = "ref" | "title" | "category" | "dept" | "score" | "inherent" | "residual" | "final" | "status";

const sortValue = (r: RegisterRow, k: SortKey): string | number => {
  switch (k) {
    case "ref": return num(r.id);
    case "title": return r.title.toLowerCase();
    case "category": return r.category;
    case "dept": return `${r.dept} ${r.section}`;
    case "score": return r.score;
    case "inherent": return LEVEL_RANK[r.inherent] * 100 + r.score;
    case "residual": return ATTENTION_RANK[r.residual] * 100 + r.score;
    case "final": return ATTENTION_RANK[r.final] * 100 + r.score;
    case "status": return r.status;
  }
};

export const sortRows = (rows: RegisterRow[], key: SortKey, dir: "asc" | "desc"): RegisterRow[] =>
  [...rows].sort((a, b) => {
    const x = sortValue(a, key), y = sortValue(b, key);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return (dir === "asc" ? c : -c) || num(a.id) - num(b.id);
  });

/* ─────────────────────────── full register (all fields) ─────────────────────────── */

export type ColumnGroup = "Risk register" | "Current controls" | "Risk treatment";
export interface RegisterColumn {
  key: string;
  label: string;
  group: ColumnGroup;
  /** Sub-module where the field is captured */
  captured: "Identify a Risk" | "Assessment Workshop" | "Controls & Reassessment" | "Treatment";
  /** Calculated by the system rather than typed in */
  auto?: boolean;
}

/** Every column of the register template, in order, with where it is captured. */
export const REGISTER_COLUMNS: RegisterColumn[] = [
  { key: "id", label: "Risk ID", group: "Risk register", captured: "Identify a Risk", auto: true },
  { key: "ref", label: "Dept. Risk Ref.", group: "Risk register", captured: "Identify a Risk", auto: true },
  { key: "category", label: "Risk Category", group: "Risk register", captured: "Identify a Risk" },
  { key: "dept", label: "Department", group: "Risk register", captured: "Identify a Risk" },
  { key: "section", label: "Section", group: "Risk register", captured: "Identify a Risk" },
  { key: "process", label: "Process", group: "Risk register", captured: "Identify a Risk" },
  { key: "title", label: "Risk Title", group: "Risk register", captured: "Identify a Risk" },
  { key: "statement", label: "Risk Description", group: "Risk register", captured: "Identify a Risk" },
  { key: "owner", label: "Risk Owner", group: "Risk register", captured: "Identify a Risk" },
  { key: "impact", label: "Inherent Impact", group: "Risk register", captured: "Assessment Workshop" },
  { key: "likelihood", label: "Inherent Likelihood", group: "Risk register", captured: "Assessment Workshop" },
  { key: "score", label: "Inherent Risk Score", group: "Risk register", captured: "Assessment Workshop", auto: true },
  { key: "inherent", label: "Risk Rating (Inherent)", group: "Risk register", captured: "Assessment Workshop", auto: true },
  { key: "cRef", label: "Control Ref", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "cName", label: "Control Name", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "cDescription", label: "Controls Description", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "cType", label: "Control Type", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "cAutomation", label: "Control Automation", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "cFrequency", label: "Control Frequency", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "cRating", label: "Current Control Rating", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "ctrlRating", label: "Average Control Rating", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "adequacy", label: "Control Adequacy", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "residual", label: "Management Attention Level (Residual)", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "residualLevel", label: "Risk Rating (Residual)", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "status", label: "Risk Status", group: "Current controls", captured: "Controls & Reassessment", auto: true },
  { key: "needsMitigation", label: "Additional Mitigation Needed?", group: "Current controls", captured: "Controls & Reassessment" },
  { key: "tRef", label: "Additional Control Ref", group: "Risk treatment", captured: "Treatment", auto: true },
  { key: "tName", label: "Additional Control Name", group: "Risk treatment", captured: "Treatment" },
  { key: "tDescription", label: "Additional Control Description", group: "Risk treatment", captured: "Treatment" },
  { key: "tOwner", label: "Mitigation Owner", group: "Risk treatment", captured: "Treatment" },
  { key: "tStart", label: "Start Date", group: "Risk treatment", captured: "Treatment" },
  { key: "tEnd", label: "End Date", group: "Risk treatment", captured: "Treatment" },
  { key: "tCost", label: "Control Cost (estimate)", group: "Risk treatment", captured: "Treatment" },
  { key: "tApproval", label: "Control Approval", group: "Risk treatment", captured: "Treatment" },
  { key: "tStatus", label: "Control Status", group: "Risk treatment", captured: "Treatment" },
  { key: "tCompletion", label: "Completion Percentage", group: "Risk treatment", captured: "Treatment" },
  { key: "tEffectiveness", label: "Control Effectiveness", group: "Risk treatment", captured: "Treatment" },
  { key: "tRating", label: "Additional Control Rating", group: "Risk treatment", captured: "Treatment" },
  { key: "addAdequacy", label: "Additional Control Adequacy", group: "Risk treatment", captured: "Treatment", auto: true },
  { key: "final", label: "Management Attention Level (Final)", group: "Risk treatment", captured: "Treatment", auto: true },
  { key: "finalLevel", label: "Risk Rating (Final)", group: "Risk treatment", captured: "Treatment", auto: true },
  { key: "remarks", label: "Remarks", group: "Risk treatment", captured: "Treatment" },
];

export type RegisterLine = Record<string, string | number>;

/**
 * The register as lines, the way the template lays it out: one line per
 * control / additional control, with the risk's own fields repeated.
 */
export const registerLines = (rows: RegisterRow[]): RegisterLine[] =>
  rows.flatMap((r) => {
    const n = Math.max(1, r.controls.length, r.treatments.length);
    return Array.from({ length: n }, (_, i): RegisterLine => {
      const c: RiskControl | undefined = r.controls[i];
      const t: RiskTreatment | undefined = r.treatments[i];
      return {
        id: r.id, ref: r.ref, category: r.category, dept: r.dept, section: r.section, process: r.process, title: r.title, statement: r.statement, owner: r.owner,
        impact: `${r.I} - ${impactLabel(r.I)}`, likelihood: `${r.L} - ${likelihoodLabel(r.L)}`, score: r.score, inherent: r.inherent,
        cRef: c?.ref ?? "", cName: c?.name ?? "", cDescription: c?.description ?? "", cType: c?.type ?? "", cAutomation: c?.automation ?? "", cFrequency: c?.frequency ?? "",
        cRating: c ? controlAdequacyLabel(c.rating) : "", ctrlRating: r.ctrlRating, adequacy: r.adequacy, residual: r.residual, residualLevel: r.residualLevel, status: r.status,
        needsMitigation: r.needsMitigation ? "Yes" : "No",
        tRef: t?.ref ?? "", tName: t?.name ?? "", tDescription: t?.description ?? "", tOwner: t?.owner ?? "", tStart: t?.start ?? "", tEnd: t?.end ?? "", tCost: t?.cost ?? "",
        tApproval: t?.approval ?? "", tStatus: t?.status ?? "", tCompletion: t ? `${t.completion}%` : "", tEffectiveness: t?.effectiveness ?? "",
        tRating: t ? (t.rating === null ? "Not assessed" : controlAdequacyLabel(t.rating)) : "",
        addAdequacy: r.addAdequacy ?? "", final: r.final, finalLevel: r.finalLevel, remarks: t?.remarks ?? (i === 0 ? (r.remarks ?? "") : ""),
      };
    });
  });

const csvCell = (v: string | number) => {
  const s = String(v ?? "");
  // A leading = + - @ would be run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV of the full register, columns in template order. */
export const registerCsv = (rows: RegisterRow[]): string =>
  [REGISTER_COLUMNS.map((c) => csvCell(c.label)).join(","), ...registerLines(rows).map((l) => REGISTER_COLUMNS.map((c) => csvCell(l[c.key])).join(","))].join("\r\n");

/* ─────────────────────────── portfolio figures ─────────────────────────── */

const count = <K extends string>(keys: readonly K[], rows: RegisterRow[], of: (r: RegisterRow) => K): Record<K, number> =>
  keys.reduce((m, k) => ({ ...m, [k]: rows.filter((r) => of(r) === k).length }), {} as Record<K, number>);

const tally = (rows: RegisterRow[], of: (r: RegisterRow) => string): Record<string, number> =>
  rows.reduce<Record<string, number>>((m, r) => ((m[of(r)] = (m[of(r)] || 0) + 1), m), {});

/** The live register summarized the same way as an earlier cycle. */
export const cycleFromRows = (cycle: string, rows: RegisterRow[]): RiskCycle => ({
  cycle,
  total: rows.length,
  active: rows.filter((r) => r.status === "Active").length,
  inherent: count(LEVELS, rows, (r) => r.inherent),
  residual: count(ATTENTION, rows, (r) => r.residual),
  byDept: tally(rows, (r) => r.dept),
  heat: tally(rows, (r) => `${r.I}_${r.L}`),
});

export interface PortfolioSummary {
  total: number;
  active: number;
  controlEntries: number;
  /** Extreme or Significant before controls */
  inherentPriorities: number;
  /** Active Management or Continuous Review after current controls */
  residualPriorities: number;
  /** Still Active Management or Continuous Review once additional controls are in place */
  projectedPriorities: number;
  targetsAssessed: number;
  /** Risk profile at each stage, by level */
  stages: { stage: "Inherent" | "Residual" | "Final"; Extreme: number; Significant: number; Moderate: number; Low: number }[];
  /** Target compared with today for the priority risks */
  targets: { lower: number; same: number; higher: number; awaiting: number };
  bySection: { section: string; dept: string; "Active Management": number; "Continuous Review": number; total: number }[];
  attention: RegisterRow[];
}

export const portfolioSummary = (rows: RegisterRow[]): PortfolioSummary => {
  const priority = rows.filter((r) => treatmentMandatory(r.residual));
  const assessed = priority.filter((r) => r.addRating !== null);
  const cmp = (r: RegisterRow) => ATTENTION_RANK[r.final] - ATTENTION_RANK[r.residual];
  const sections = [...new Set(priority.map((r) => r.section))];
  return {
    total: rows.length,
    active: rows.filter((r) => r.status === "Active").length,
    controlEntries: rows.reduce((a, r) => a + r.controls.length, 0),
    inherentPriorities: rows.filter((r) => r.inherent === "Extreme" || r.inherent === "Significant").length,
    residualPriorities: priority.length,
    projectedPriorities: rows.filter((r) => treatmentMandatory(r.final)).length,
    targetsAssessed: assessed.length,
    stages: [
      { stage: "Inherent", ...count(LEVELS, rows, (r) => r.inherent) },
      { stage: "Residual", ...count(LEVELS, rows, (r) => r.residualLevel) },
      { stage: "Final", ...count(LEVELS, rows, (r) => r.finalLevel) },
    ],
    targets: {
      lower: assessed.filter((r) => cmp(r) < 0).length,
      same: assessed.filter((r) => cmp(r) === 0).length,
      higher: assessed.filter((r) => cmp(r) > 0).length,
      awaiting: priority.length - assessed.length,
    },
    bySection: sections
      .map((section) => {
        const rs = priority.filter((r) => r.section === section);
        const am = rs.filter((r) => r.residual === "Active Management").length;
        return { section, dept: rs[0].dept, "Active Management": am, "Continuous Review": rs.length - am, total: rs.length };
      })
      .sort((a, b) => b.total - a.total || b["Active Management"] - a["Active Management"]),
    attention: sortRows(priority, "residual", "desc"),
  };
};

export interface DeliveryLine extends RiskTreatment {
  risk: RegisterRow;
  overdue: boolean;
}

/** Every additional control with its risk, soonest due first; completed ones last. */
export const deliveryLines = (rows: RegisterRow[], today: string): DeliveryLine[] =>
  rows
    .flatMap((risk) => risk.treatments.map((t) => ({ ...t, risk, overdue: t.status !== "Completed" && !!t.end && t.end < today })))
    .sort((a, b) => Number(a.status === "Completed") - Number(b.status === "Completed") || (a.end || "9999").localeCompare(b.end || "9999"));

export interface CycleRatios {
  cycle: string;
  total: number;
  active: number;
  /** Share of risks rated Extreme or Significant before controls, % */
  inherentPriority: number;
  /** Share needing Active Management or Continuous Review, % */
  residualPriority: number;
  /** Share of risks that are Active, % */
  activeShare: number;
  am: number;
  cr: number;
  attention: number;
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

export const cycleRatios = (c: RiskCycle): CycleRatios => {
  const am = c.residual["Active Management"] || 0, cr = c.residual["Continuous Review"] || 0;
  return {
    cycle: c.cycle, total: c.total, active: c.active,
    inherentPriority: pct((c.inherent.Extreme || 0) + (c.inherent.Significant || 0), c.total),
    residualPriority: pct(am + cr, c.total),
    activeShare: pct(c.active, c.total),
    am, cr, attention: am + cr,
  };
};

const move = (from: number, to: number, unit = "") => (to === from ? `held at ${to}${unit}` : `${to > from ? "rose" : "fell"} from ${from}${unit} to ${to}${unit}`);

/** Plain-language reading of how the portfolio moved between the last two cycles. */
export const interpretMovement = (cycles: RiskCycle[]): string[] => {
  if (cycles.length < 2) return ["One review cycle is recorded so far; movement will be shown once a second cycle is closed."];
  const [a, b] = cycles.slice(-2).map(cycleRatios);
  const first = cycleRatios(cycles[0]);
  return [
    `Between ${a.cycle} and ${b.cycle} the register ${move(a.total, b.total)} risks, and risks classed as Active ${move(a.active, b.active)}.`,
    `The share rated Extreme or Significant before controls ${move(a.inherentPriority, b.inherentPriority, "%")}.`,
    `Risks needing Active Management or Continuous Review after controls ${move(a.attention, b.attention)} (${b.am} Active Management, ${b.cr} Continuous Review).`,
    cycles.length > 2 ? `Since ${first.cycle} the attention set has ${b.attention < first.attention ? "reduced" : b.attention > first.attention ? "grown" : "stayed level"}: ${first.attention} then, ${b.attention} now.` : "",
  ].filter(Boolean);
};

/** What a different control rating would do to a risk, for "what if" hints. */
export const residualIf = (r: Pick<Risk, "L" | "I">, rating: number): ResidualClass => residualLevel(riskInherent(r), rating);
