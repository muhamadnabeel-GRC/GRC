/**
 * Business continuity workflow (ISO 22301): who may do what to an impact
 * analysis, a continuity plan, a plan invocation and an exercise, and what each
 * step changes.
 *
 * An impact analysis and a continuity plan follow the same path: the Champion
 * prepares, the Department Head signs off, the Risk Specialist reviews and
 * approves. Editing an approved record opens a new version as a draft while the
 * approved version stays in force. An exercise result is worked out from the
 * figures recorded, never chosen. Every step adds a dated line to the record's
 * own history.
 *
 * Pure rules, no screen or storage code: the store (`src/store/bcm.ts`) applies
 * them and the screens ask the `…Allowed()` functions which buttons to show.
 * The recovery-time calculations themselves live in `methodology.ts`.
 */
import { BIA_IMPACT_CATS, BIA_TF, calcMTPD, calcRTO, critFromRTO, type Criticality } from "@/lib/methodology";
import { addDays, addMonths, daysBetween } from "@/lib/settings";
import type {
  AnalysisContent, Bcp, BiaDocument, BiaResourceDependency, BiaRow, ChangeEntry, ContinuityExercise, ContinuityItDependency, ContinuityLesson, ContinuityPlan,
  ContinuityProcess, ContinuityReturn, ContinuityRisk, ContinuityStage, ContinuityVersion, ExerciseFinding, ExerciseMeasure, ExerciseOutcome, ExerciseType,
  DependenceMap, ImpactAnalysis, InvocationStep, PlanContent, PlanInvocation, PlanStep, ProcessCriticality, ProcessDependence, Role,
} from "@/types/domain";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

export interface Ctx {
  /** Local date and time, YYYY-MM-DDTHH:mm */
  now: string;
}

/** Everything the continuity store holds. */
export interface ContinuityState {
  analyses: ImpactAnalysis[];
  plans: ContinuityPlan[];
  exercises: ContinuityExercise[];
  invocations: PlanInvocation[];
}

type Fail = { ok: false; error: string };
export type AnalysisResult = { ok: true; analysis: ImpactAnalysis } | Fail;
export type PlanResult = { ok: true; plan: ContinuityPlan } | Fail;
export type InvocationResult = { ok: true; invocation: PlanInvocation } | Fail;
export type ExerciseResult = { ok: true; exercise: ContinuityExercise } | Fail;

/** A step of a record's path, in the shape `ProgressTrack` draws. */
export interface ProgressStep {
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  who?: string;
  note?: string;
}

/** Months between reviews of an approved analysis or plan, and between exercises of a plan. */
export const REVIEW_MONTHS = 12;
export const EXERCISE_MONTHS = 12;
/** A review or exercise is "due soon" this many days before its date. */
export const DUE_SOON_DAYS = 30;
export const IT_DEPT = "Information Technology";
export const EXERCISE_TYPES: ExerciseType[] = ["Tabletop", "Walkthrough", "Simulation", "Technical recovery test", "Call tree test"];
/** Recovery times and points offered in forms, in hours. */
export const RECOVERY_CHOICES = [0, 0.25, 1, 2, 4, 8, 24, 48, 168] as const;

/* ─────────────────────────── Small helpers ─────────────────────────── */

const fail = (error: string): Fail => ({ ok: false, error });
const date = (now: string) => now.slice(0, 10);
const need = (v: string | undefined, what: string): string | null => (v && v.trim() ? null : `${what} is required.`);
const entry = (a: Actor, c: Ctx, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: c.now, by: a.name, role: a.title, action, ...extra });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Hours as people read them: 0.25 → "15 min", 4 → "4h", 5.5 → "5h 30m", 168 → "1 wk". */
export const hoursText = (h: number | null | undefined): string => {
  if (h == null || Number.isNaN(h)) return "—";
  if (h === 168) return "1 wk";
  const mins = Math.round(h * 60);
  if (mins < 60) return `${mins} min`;
  return mins % 60 === 0 ? `${mins / 60}h` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
};
export const minutesText = (m: number): string => hoursText(m / 60);

/** Hours from one local date-time to another. */
export const hoursBetween = (from: string, to: string): number => {
  const t = (s: string) => Date.parse(`${s.length === 10 ? `${s}T00:00` : s.slice(0, 16)}:00Z`);
  return Math.round(((t(to) - t(from)) / 3600000) * 100) / 100;
};

export const isSpecialist = (a: Actor) => a.role === "GRC Administrator";
export const isCommittee = (a: Actor) => a.role === "Risk Committee";
export const isHeadOf = (a: Actor, dept: string) => a.role === "Department Head" && a.dept === dept;
export const isChampionOf = (a: Actor, dept: string) => a.role === "Risk / BCM Champion" && a.dept === dept;
/** People who prepare a department's continuity work: its Champion and its Head, and the Specialist for any department. */
export const prepares = (a: Actor, dept: string) => isChampionOf(a, dept) || isHeadOf(a, dept) || isSpecialist(a);
/** People who answer for what IT can deliver. */
const speaksForIt = (a: Actor) => isSpecialist(a) || ((a.role === "Department Head" || a.role === "Risk / BCM Champion") && a.dept === IT_DEPT);

const DEPT_CODES: Record<string, string> = { Operations: "OPS", "Information Technology": "IT" };
/** Short code used in record ids: Finance → FIN, Human Capital → HC. */
export const deptCode = (dept: string): string => {
  if (DEPT_CODES[dept]) return DEPT_CODES[dept];
  const words = dept.replace(/[^A-Za-z ]+/g, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "DEP").slice(0, 3)).toUpperCase();
};

/* ─────────────────────────── Processes ─────────────────────────── */

/** Id of a process across modules: analysis id + "-P" + its number. */
export const processId = (analysisId: string, no: number) => `${analysisId}-P${no}`;

/** Recovery time and maximum tolerable period as calculated from the impact ratings. */
export const calculated = (p: Pick<ContinuityProcess, "impacts">) => {
  const rto = calcRTO(p.impacts);
  return { rto, mtpd: calcMTPD(p.impacts), criticality: critFromRTO(rto) };
};
/** The recovery time objective in force for a process: the Head's override when there is one, otherwise the calculated one. */
export const effectiveRto = (p: Pick<ContinuityProcess, "impacts" | "override">): number | null => p.override?.rto ?? calcRTO(p.impacts);
export const effectiveCriticality = (p: Pick<ContinuityProcess, "impacts" | "override">): Criticality => p.override?.criticality ?? critFromRTO(effectiveRto(p));
export const isPriority = (c: Criticality) => c === "Critical" || c === "High";
const hasImpacts = (p: Pick<ContinuityProcess, "impacts">) => BIA_IMPACT_CATS.some((cat) => Object.values(p.impacts[cat] ?? {}).some((v) => !!v));
/** True once the impact of the process stopping has been rated (step 2 of the analysis). */
export const isAssessed = hasImpacts;

/** Business as usual: where a process is carried out and how often, as offered in the capture form. */
export const BAU_LOCATIONS = ["Head office", "Branch or site", "Offshore", "Online", "Not applicable"] as const;
export const BAU_FREQUENCIES = ["Continuous", "Daily", "Weekly", "Monthly", "Quarterly", "Annually", "As needed"] as const;
/** The business-as-usual details still missing for a process, in words. */
export const bauGaps = (p: Pick<ContinuityProcess, "location" | "frequency" | "hours" | "personnel">): string[] => [
  ...(p.location?.trim() ? [] : ["location"]),
  ...(p.frequency?.trim() ? [] : ["frequency"]),
  ...(p.hours?.trim() ? [] : ["normal working hours"]),
  ...(p.personnel > 0 ? [] : ["total personnel"]),
];
/** Where a process was captured from, as a short line. */
export const sourceText = (p: Pick<ContinuityProcess, "source">): string =>
  !p.source ? "" : p.source.kind === "procedure" ? `From procedure ${p.source.docId}: ${p.source.title}` : p.source.kind === "document" ? `From the document “${p.source.name}”` : "Entered by the Champion";
/** How far the first two steps of an analysis have got. */
export const captureProgress = (a: Pick<ImpactAnalysis, "processes">) => ({
  captured: a.processes.length,
  assessed: a.processes.filter(hasImpacts).length,
  bauIncomplete: a.processes.filter((p) => bauGaps(p).length > 0).length,
});

/** The approved content of an analysis: its own content when approved, the kept version while a new one is drafted. */
export const analysisInForce = (a: ImpactAnalysis): (AnalysisContent & { version: number }) | null =>
  a.stage === "Approved" ? { version: a.version, processes: a.processes, itDeps: a.itDeps, resDeps: a.resDeps } : a.inForce ?? null;
export const planInForce = (p: ContinuityPlan): (PlanContent & { version: number }) | null =>
  p.stage === "Approved" ? { version: p.version, title: p.title, covers: p.covers, invokers: p.invokers, team: p.team, scenarios: p.scenarios, steps: p.steps } : p.inForce ?? null;

export interface ProcessRow {
  id: string;
  analysisId: string;
  dept: string;
  no: number;
  title: string;
  owner: string;
  /** Recovery time objective in force (hours) */
  rto: number | null;
  mtpd: number | null;
  rpo: number | null;
  criticality: Criticality;
  overridden: boolean;
  /** True when the figures come from an approved version of the analysis */
  analysisApproved: boolean;
  gap: string | null;
}

/** Every process, read from the approved version of its analysis when there is one and from the draft otherwise. */
export const processRows = (analyses: ImpactAnalysis[]): ProcessRow[] =>
  analyses.flatMap((a) => {
    const approved = analysisInForce(a);
    return (approved ?? a).processes.map((p) => ({
      id: processId(a.id, p.no), analysisId: a.id, dept: a.dept, no: p.no, title: p.title, owner: p.owner,
      rto: effectiveRto(p), mtpd: calcMTPD(p.impacts), rpo: p.rpo, criticality: effectiveCriticality(p), overridden: !!p.override,
      analysisApproved: !!approved, gap: p.gap ?? null,
    }));
  });

/** Plans (at any stage) that name a process. */
export const plansFor = (id: string, plans: ContinuityPlan[]) => plans.filter((p) => p.covers.includes(id) || !!p.inForce?.covers.includes(id));
/** Plans with an approved version that covers a process. */
export const approvedPlansFor = (id: string, plans: ContinuityPlan[]) => plans.filter((p) => !!planInForce(p)?.covers.includes(id));

/* ─────────────────────────── What each process depends on ─────────────────────────── */

/** The three levels of dependence, strongest first, in the words shown on screen. */
export const DEPENDENCE: readonly { level: ProcessDependence; short: string; text: string }[] = [
  { level: "High", short: "High: cannot continue without it", text: "The process cannot continue without it." },
  { level: "Medium", short: "Medium: continues with a workaround", text: "The process can continue with a workaround or at limited efficiency." },
  { level: "Low", short: "Low: little or no impact", text: "Losing it has little or no impact on the process." },
];
const DEP_RANK: Record<ProcessDependence, number> = { High: 3, Medium: 2, Low: 1 };
export const dependenceText = (level: ProcessDependence) => DEPENDENCE.find((d) => d.level === level)!.short;

/** Keeps only links to processes that exist, with a valid level. */
export const cleanUses = (uses: DependenceMap | undefined, processes: Pick<ContinuityProcess, "no">[]): DependenceMap => {
  const out: DependenceMap = {};
  for (const p of processes) { const v = uses?.[p.no]; if (v === "High" || v === "Medium" || v === "Low") out[p.no] = v; }
  return out;
};
/** The strongest dependence any process has on an item; null when no process is linked. */
export const strongestUse = (uses: DependenceMap | undefined): ProcessDependence | null => {
  const levels = Object.values(uses ?? {});
  return levels.length ? levels.reduce((a, b) => (DEP_RANK[b] > DEP_RANK[a] ? b : a)) : null;
};
const usesText = (uses: DependenceMap | undefined, processes: Pick<ContinuityProcess, "no" | "title">[]) =>
  processes.filter((p) => uses?.[p.no]).map((p) => `${p.title} (${uses![p.no]})`).join("; ") || "No process";

/** Critical and High processes, the one due back soonest first. */
export const priorityProcesses = <P extends Pick<ContinuityProcess, "no" | "impacts" | "override">>(processes: P[]): P[] =>
  processes.filter((p) => isPriority(effectiveCriticality(p))).sort((x, y) => (effectiveRto(x) ?? 1e9) - (effectiveRto(y) ?? 1e9) || x.no - y.no);

export interface ProcessLinks {
  it: { dep: ContinuityItDependency; level: ProcessDependence }[];
  res: { dep: BiaResourceDependency; level: ProcessDependence }[];
  risks: ContinuityRisk[];
}
type Linkable = Pick<AnalysisContent, "itDeps" | "resDeps"> & { risks?: ContinuityRisk[] };
const byLevel = <T extends { level: ProcessDependence }>(x: T, y: T) => DEP_RANK[y.level] - DEP_RANK[x.level];
/** The IT services, resources and continuity risks of one process. */
export const processLinks = (a: Linkable, p: Pick<ContinuityProcess, "no" | "title">): ProcessLinks => ({
  it: a.itDeps.filter((d) => d.uses?.[p.no]).map((d) => ({ dep: d, level: d.uses![p.no] })).sort(byLevel),
  res: a.resDeps.filter((d) => d.uses?.[p.no]).map((d) => ({ dep: d, level: d.uses![p.no] })).sort(byLevel),
  risks: (a.risks ?? []).filter((r) => r.process === p.title),
});
/** Items that are recorded for the department but not tied to any process still in the analysis. */
export const unlinkedItems = (a: Linkable & Pick<AnalysisContent, "processes">) => ({
  it: a.itDeps.filter((d) => !Object.keys(cleanUses(d.uses, a.processes)).length),
  res: a.resDeps.filter((d) => !Object.keys(cleanUses(d.uses, a.processes)).length),
  risks: (a.risks ?? []).filter((r) => !a.processes.some((p) => p.title === r.process)),
});
/** The shortest recovery time among the processes that cannot run without an item; null when there is none. */
export const tightestNeed = (uses: DependenceMap | undefined, processes: ContinuityProcess[]): { rto: number; process: ContinuityProcess } | null => {
  let best: { rto: number; process: ContinuityProcess } | null = null;
  for (const p of processes) {
    const rto = effectiveRto(p);
    if (uses?.[p.no] === "High" && rto != null && (!best || rto < best.rto)) best = { rto, process: p };
  }
  return best;
};

export interface ProcessOverviewRow extends ProcessRow {
  stage: ContinuityStage;
  /** Version the figures are read from */
  version: number;
  it: number;
  res: number;
  risks: number;
  /** Plans with an approved version that covers the process */
  plans: string[];
}
/** Every process of every analysis with its result and what is tied to it: the organization-wide summary. */
export const processOverview = (analyses: ImpactAnalysis[], plans: ContinuityPlan[] = []): ProcessOverviewRow[] =>
  analyses.flatMap((a) => {
    const content = analysisInForce(a) ?? a;
    const rows = processRows([a]);
    return content.processes.map((p, i) => {
      const links = processLinks({ ...content, risks: a.risks }, p);
      return { ...rows[i], stage: a.stage, version: analysisInForce(a)?.version ?? a.version, it: links.it.length, res: links.res.length, risks: links.risks.length, plans: approvedPlansFor(rows[i].id, plans).map((x) => x.id) };
    });
  });
/** Order for a recovery list: soonest recovery time first, then Critical before High, then by department. */
export const byRecoveryOrder = (x: ProcessRow, y: ProcessRow) => (x.rto ?? 1e9) - (y.rto ?? 1e9) || x.dept.localeCompare(y.dept) || x.no - y.no;

/* ─────────────────────────── Checks before sending ─────────────────────────── */

export interface Check {
  text: string;
  /** A blocking check stops the record being sent or approved; the others are flags. */
  blocking: boolean;
  /** Process number the check is about, when it is about one */
  no?: number;
}

/**
 * What is wrong or missing in an impact analysis. Blocking: no processes, a
 * process without impact ratings, a recovery time that is not below the maximum
 * tolerable period, a process due back in under 48 hours that is not Critical or
 * High, a Critical or High process without a reason (the justification of a
 * Department Head override counts as the reason), an IT service without the
 * recovery time and point the business needs. Flag only: no continuity plan.
 */
export const analysisChecks = (a: Pick<ImpactAnalysis, "id" | "processes" | "itDeps"> & { resDeps?: BiaResourceDependency[] }, plans: ContinuityPlan[]): Check[] => {
  const out: Check[] = [];
  if (!a.processes.length) out.push({ text: "Add at least one process.", blocking: true });
  for (const p of a.processes) {
    const name = `“${p.title}”`;
    const bau = bauGaps(p);
    if (bau.length) out.push({ text: `${name}: complete the business-as-usual details (${bau.join(", ")}).`, blocking: false, no: p.no });
    if (!hasImpacts(p)) {
      out.push({ text: `${name}: rate the impacts over time.`, blocking: true, no: p.no });
      continue;
    }
    const rto = effectiveRto(p), mtpd = calcMTPD(p.impacts), crit = effectiveCriticality(p);
    if (rto != null && mtpd != null && rto >= mtpd) out.push({ text: `${name}: the recovery time objective (${hoursText(rto)}) must be shorter than the maximum tolerable period (${hoursText(mtpd)}).`, blocking: true, no: p.no });
    if (rto != null && rto < 48 && mtpd == null) out.push({ text: `${name}: rate the impacts until one reaches High (3), so the maximum tolerable period is known.`, blocking: true, no: p.no });
    if (rto != null && rto < 48 && !isPriority(crit)) out.push({ text: `${name} must be back within ${hoursText(rto)}, so it has to be Critical or High.`, blocking: true, no: p.no });
    if (isPriority(crit) && !p.justification.trim() && !p.override?.justification.trim()) out.push({ text: `${name}: say why this recovery time is needed.`, blocking: true, no: p.no });
    if (rto != null && rto < 48 && !plansFor(processId(a.id, p.no), plans).length) out.push({ text: `${name} has no continuity plan.`, blocking: false, no: p.no });
  }
  for (const d of a.itDeps) if (d.needRto == null || d.needRpo == null) out.push({ text: `IT service “${d.name}”: state the recovery time and the recovery point the business needs.`, blocking: true });
  // Flags only: what the critical and high processes depend on, and whether the times agree.
  const resDeps = a.resDeps ?? [];
  const priority = priorityProcesses(a.processes.filter(hasImpacts));
  for (const p of priority) {
    if (!a.itDeps.some((d) => d.uses?.[p.no]) && !resDeps.some((d) => d.uses?.[p.no])) out.push({ text: `“${p.title}”: record the IT services and resources it depends on.`, blocking: false, no: p.no });
  }
  for (const d of a.itDeps) {
    const tight = tightestNeed(d.uses, a.processes);
    if (tight && d.needRto != null && d.needRto > tight.rto) out.push({ text: `IT service “${d.name}” is asked back within ${hoursText(d.needRto)}, but “${tight.process.title}”, which cannot run without it, must be back within ${hoursText(tight.rto)}.`, blocking: false, no: tight.process.no });
  }
  // A workaround is expected wherever a process depends on the item at High or Medium level.
  const needsWorkaround = (uses: DependenceMap | undefined) => { const top = strongestUse(cleanUses(uses, a.processes)); return top === "High" || top === "Medium"; };
  for (const d of a.itDeps) if (needsWorkaround(d.uses) && !d.workaround?.trim()) out.push({ text: `IT service “${d.name}”: record the workaround used while it is unavailable.`, blocking: false });
  for (const d of resDeps) if (needsWorkaround(d.uses) && !d.recovery?.trim()) out.push({ text: `Resource “${d.desc}”: record the workaround used while it is unavailable.`, blocking: false });
  if (priority.length) {
    for (const d of a.itDeps) if (!Object.keys(cleanUses(d.uses, a.processes)).length) out.push({ text: `IT service “${d.name}”: set its criticality to at least one process.`, blocking: false });
    for (const d of resDeps) if (!Object.keys(cleanUses(d.uses, a.processes)).length) out.push({ text: `Resource “${d.desc}”: set its criticality to at least one process.`, blocking: false });
  }
  return out;
};

/** Total time of the recovery steps, in minutes. */
export const planStepMinutes = (p: Pick<PlanContent, "steps">) => p.steps.reduce((s, x) => s + (x.minutes || 0), 0);
/** The recovery time objective a plan has to meet: the shortest among the processes it covers. */
export const planRto = (p: Pick<PlanContent, "covers">, analyses: ImpactAnalysis[]): number | null => {
  const rtos = processRows(analyses).filter((r) => p.covers.includes(r.id)).map((r) => r.rto).filter((x): x is number => x != null);
  return rtos.length ? Math.min(...rtos) : null;
};
/** Warning text when the steps take longer than the objective; null when they fit or there is no objective. */
export const planTimeWarning = (p: Pick<PlanContent, "steps">, rto: number | null): string | null => {
  const total = planStepMinutes(p);
  return rto != null && total > rto * 60 ? `The recovery steps add up to ${minutesText(total)}, which is longer than the recovery time objective of ${hoursText(rto)}.` : null;
};
/** What stops a plan being sent for approval. */
export const planProblems = (p: PlanContent): string[] => {
  const out: string[] = [];
  if (!p.title.trim()) out.push("Give the plan a name.");
  if (!p.covers.length) out.push("Choose the process or processes this plan recovers.");
  if (!p.invokers.length) out.push("Name who can invoke the plan.");
  if (!p.team.length) out.push("Name the recovery team.");
  if (!p.steps.length) out.push("Add the recovery steps.");
  for (const s of p.steps) if (!s.action.trim() || !s.owner.trim() || !(s.minutes > 0)) out.push(`Step ${s.no}: give the action, its owner and the time it takes.`);
  return out;
};

/* ─────────────────────────── Business–IT handshake ─────────────────────────── */

export interface HandshakeRow {
  no: number;
  service: string;
  status: "met" | "gap" | "unanswered";
  /** Hours by which IT falls short of the recovery time the business needs */
  timeGap: number | null;
  /** Hours by which IT falls short of the recovery point the business needs */
  pointGap: number | null;
  /** One line per gap: "IT cannot meet the required recovery time: …" */
  lines: string[];
  actionId?: string;
}

/** For each IT service: what the business needs against what IT can deliver. */
export const handshake = (a: Pick<AnalysisContent, "itDeps">): HandshakeRow[] =>
  a.itDeps.map((d) => {
    const timeGap = d.needRto != null && d.canRto != null && d.canRto > d.needRto ? Math.round((d.canRto - d.needRto) * 100) / 100 : null;
    const pointGap = d.needRpo != null && d.canRpo != null && d.canRpo > d.needRpo ? Math.round((d.canRpo - d.needRpo) * 100) / 100 : null;
    const lines: string[] = [];
    if (timeGap != null) lines.push(`IT cannot meet the required recovery time: the business needs ${hoursText(d.needRto)}, IT can deliver ${hoursText(d.canRto)} (${hoursText(timeGap)} too slow).`);
    if (pointGap != null) lines.push(`IT cannot meet the required recovery point: the business can lose at most ${hoursText(d.needRpo)} of data, IT can restore to ${hoursText(d.canRpo)} (${hoursText(pointGap)} more data lost).`);
    const unanswered = (d.needRto != null && d.canRto == null) || (d.needRpo != null && d.canRpo == null);
    return { no: d.no, service: d.name, status: lines.length ? "gap" : unanswered ? "unanswered" : "met", timeGap, pointGap, lines, actionId: d.gapActionId };
  });

export interface ItGap extends HandshakeRow {
  analysisId: string;
  dept: string;
}
/** Every business–IT recovery gap across the analyses (the version being worked on, so a new gap shows at once). */
export const itGaps = (analyses: ImpactAnalysis[]): ItGap[] =>
  analyses.flatMap((a) => handshake(a).filter((r) => r.status === "gap").map((r) => ({ ...r, analysisId: a.id, dept: a.dept })));

/* ─────────────────────────── Continuity risks and appetite ─────────────────────────── */

export const nextContinuityRiskId = (a: Pick<ImpactAnalysis, "id" | "risks">) =>
  `${a.id}-R${Math.max(0, ...a.risks.map((r) => parseInt(r.id.split("-R").pop() ?? "0", 10) || 0)) + 1}`;

/* ─────────────────────────── The approval path (analyses and plans) ─────────────────────────── */

interface Routed {
  dept: string;
  stage: ContinuityStage;
  version: number;
  preparedBy: string;
  submittedBy?: string;
  submittedAt?: string;
  headApprovedBy?: string;
  headApprovedAt?: string;
  returned?: ContinuityReturn;
  nextReview?: string;
  versions: ContinuityVersion[];
  history: ChangeEntry[];
}

export type RouteCommand =
  | { type: "submit" }
  | { type: "headApprove"; note?: string }
  | { type: "sendBack"; reason: string }
  | { type: "approve"; note?: string }
  | { type: "revise"; reason: string };
type RouteType = RouteCommand["type"];

const routeAllowed = (r: Routed, a: Actor): Set<RouteType> => {
  const out = new Set<RouteType>();
  if (r.stage === "Draft" && prepares(a, r.dept)) out.add("submit");
  if (r.stage === "With Department Head" && isHeadOf(a, r.dept)) { out.add("headApprove"); out.add("sendBack"); }
  if (r.stage === "With Risk Specialist" && isSpecialist(a)) { out.add("approve"); out.add("sendBack"); }
  if (r.stage === "Approved" && prepares(a, r.dept)) out.add("revise");
  return out;
};

/**
 * One step along the approval path. `noun` names the record in messages,
 * `problems` are the blocking checks, `warning` is recorded with an approval
 * given despite it, `snapshot` is the approved content kept while a new version is drafted.
 */
const route = <T extends Routed>(r: T, cmd: RouteCommand, a: Actor, c: Ctx, o: { noun: string; problems: string[]; warning?: string | null; snapshot: () => unknown; extra?: Partial<T> }): { ok: true; rec: T } | Fail => {
  const done = (patch: Partial<Routed> & { inForce?: unknown; nature?: string }, h: ChangeEntry): { ok: true; rec: T } => ({ ok: true, rec: { ...r, ...patch, history: [...r.history, h] } as T });
  const blocked = () => (o.problems.length ? fail(`This cannot go on yet. ${o.problems.join(" ")}`) : null);
  const warn = o.warning ? ` Warning on record: ${o.warning}` : "";
  switch (cmd.type) {
    case "submit": {
      const b = blocked();
      if (b) return b;
      // A Department Head who sends the record has signed it off by doing so; the Risk Specialist is the second person.
      const direct = isHeadOf(a, r.dept);
      const to: ContinuityStage = direct ? "With Risk Specialist" : "With Department Head";
      return done(
        { stage: to, submittedBy: a.name, submittedAt: c.now, headApprovedBy: direct ? a.name : undefined, headApprovedAt: direct ? c.now : undefined, returned: undefined },
        entry(a, c, direct ? `Prepared and signed off by the Department Head; sent to the Risk Specialist to review.${warn}` : `Sent to the Department Head to sign off.${warn}`, { from: r.stage, to }),
      );
    }
    case "headApprove": {
      if (r.submittedBy === a.name) return fail(`You sent this ${o.noun} yourself, so someone else has to sign it off.`);
      const b = blocked();
      if (b) return b;
      return done({ stage: "With Risk Specialist", headApprovedBy: a.name, headApprovedAt: c.now }, entry(a, c, `Signed off by the Department Head; sent to the Risk Specialist to review.${warn}`, { from: r.stage, to: "With Risk Specialist", reason: cmd.note?.trim() || undefined }));
    }
    case "sendBack": {
      const e = need(cmd.reason, "A reason for sending it back");
      if (e) return fail(e);
      return done(
        { stage: "Draft", submittedBy: undefined, submittedAt: undefined, headApprovedBy: undefined, headApprovedAt: undefined, returned: { by: a.name, at: c.now, reason: cmd.reason.trim(), from: r.stage } },
        entry(a, c, "Sent back for changes", { from: r.stage, to: "Draft", reason: cmd.reason.trim() }),
      );
    }
    case "approve": {
      if (r.submittedBy === a.name && (!r.headApprovedBy || r.headApprovedBy === a.name)) return fail(`You prepared and sent this ${o.noun} yourself, so someone else has to approve it.`);
      const b = blocked();
      if (b) return b;
      const nextReview = addMonths(date(c.now), REVIEW_MONTHS);
      const v: ContinuityVersion = { version: r.version, approvedAt: date(c.now), approvedBy: a.name, headApprovedBy: r.headApprovedBy, note: cmd.note?.trim() || undefined };
      return done(
        { stage: "Approved", nextReview, versions: [...r.versions, v], inForce: undefined, returned: undefined },
        entry(a, c, `Approved as version ${r.version}. Next review is due ${nextReview}.${warn}`, { from: r.stage, to: "Approved", reason: cmd.note?.trim() || undefined, changes: [{ field: "Next review", before: r.nextReview ?? "—", after: nextReview }] }),
      );
    }
    case "revise": {
      const e = need(cmd.reason, "What the new version is for");
      if (e) return fail(e);
      return done(
        { stage: "Draft", version: r.version + 1, inForce: o.snapshot(), nature: cmd.reason.trim(), preparedBy: a.name, submittedBy: undefined, submittedAt: undefined, headApprovedBy: undefined, headApprovedAt: undefined },
        entry(a, c, `Version ${r.version + 1} opened as a draft. Version ${r.version} stays in force until the new one is approved`, { from: "Approved", to: "Draft", reason: cmd.reason.trim(), changes: [{ field: "Version", before: String(r.version), after: `${r.version + 1} (draft)` }] }),
      );
    }
  }
};

const routeProgress = (r: Routed, prepared: string): ProgressStep[] => {
  const at = ["Draft", "With Department Head", "With Risk Specialist", "Approved"].indexOf(r.stage);
  const st = (i: number): ProgressStep["state"] => (at === 3 || i < at ? "done" : i === at ? "current" : "todo");
  return [
    { label: prepared, state: st(0), who: `Champion: ${r.preparedBy}`, note: r.stage === "Draft" && r.returned ? `Sent back by ${r.returned.by}` : r.submittedAt ? `Sent ${date(r.submittedAt)}` : undefined },
    { label: "Department Head signs off", state: st(1), who: r.headApprovedBy ?? `Head of ${r.dept}`, note: r.headApprovedAt ? `Signed ${date(r.headApprovedAt)}` : undefined },
    { label: "Risk Specialist reviews", state: st(2), who: at === 3 ? r.versions[r.versions.length - 1]?.approvedBy ?? "Risk Specialist" : "Risk Specialist" },
    { label: `Approved (version ${at === 3 ? r.version : r.versions.length ? `${r.version - 1} in force` : r.version})`, state: at === 3 ? "done" : "todo", who: "In force", note: r.nextReview ? `Review due ${r.nextReview}` : undefined },
  ];
};

/** Who a record is waiting for, in plain words. */
export const waitingOn = (r: { stage: ContinuityStage; dept: string; preparedBy: string; returned?: ContinuityReturn }): string =>
  r.stage === "Draft" ? (r.returned ? `${r.preparedBy} to correct it and send it again` : `${r.preparedBy} to finish and send it`)
    : r.stage === "With Department Head" ? `Head of ${r.dept} to sign off`
    : r.stage === "With Risk Specialist" ? "the Risk Specialist to review" : "nobody: it is approved";

export interface ReviewState {
  due?: string;
  overdue: boolean;
  /** Due within the next 30 days */
  soon: boolean;
  days?: number;
  label: string;
}
/** Whether the yearly review of an approved record is due. */
export const reviewOf = (r: { nextReview?: string }, today: string): ReviewState => {
  if (!r.nextReview) return { overdue: false, soon: false, label: "No review date yet" };
  const days = daysBetween(today, r.nextReview);
  if (days < 0) return { due: r.nextReview, overdue: true, soon: false, days, label: `Review overdue since ${r.nextReview}` };
  if (days <= DUE_SOON_DAYS) return { due: r.nextReview, overdue: false, soon: true, days, label: `Review due ${r.nextReview} (in ${plural(days, "day")})` };
  return { due: r.nextReview, overdue: false, soon: false, days, label: `Next review ${r.nextReview}` };
};

/* ─────────────────────────── Impact analysis ─────────────────────────── */

export type ProcessInput = Omit<ContinuityProcess, "no" | "override"> & { no?: number };
export type ItDepInput = Omit<ContinuityItDependency, "no" | "gapActionId" | "gapActionAt" | "gapActionBy"> & { no?: number };
export type ResDepInput = Omit<BiaResourceDependency, "no"> & { no?: number };
export type ContinuityRiskInput = Omit<ContinuityRisk, "id" | "erm" | "promotedAt" | "promotedBy"> & { id?: string };

export type AnalysisCommand =
  | RouteCommand
  | { type: "saveProcess"; process: ProcessInput }
  | { type: "removeProcess"; no: number; reason: string }
  | { type: "saveItDep"; dep: ItDepInput }
  | { type: "removeItDep"; no: number; reason: string }
  /** What IT can deliver for a service: IT's answer in the business–IT handshake. */
  | { type: "itCapability"; no: number; canRto: number | null; canRpo: number | null }
  | { type: "saveResDep"; dep: ResDepInput }
  | { type: "removeResDep"; no: number; reason: string }
  /** Department Head: change a calculated recovery time or criticality, with a written business justification. */
  | { type: "override"; no: number; rto?: number; criticality?: ProcessCriticality; justification: string }
  | { type: "clearOverride"; no: number; reason: string }
  | { type: "saveRisk"; risk: ContinuityRiskInput }
  /** Record that a continuity risk was sent to the enterprise register. */
  | { type: "linkRisk"; riskId: string; erm: string }
  /** Record that a corrective action was raised for a business–IT gap. */
  | { type: "gapAction"; no: number; actionId: string }
  /** Tie an IT service or a resource to a process, change how much the process depends on it, or (level null) untie it. */
  | { type: "linkDep"; kind: "it" | "resource"; no: number; process: number; level: ProcessDependence | null };
export type AnalysisCommandType = AnalysisCommand["type"];

/** The commands this person may use on this analysis now. */
export const analysisAllowed = (a: ImpactAnalysis, who: Actor): Set<AnalysisCommandType> => {
  const out = new Set<AnalysisCommandType>(routeAllowed(a, who));
  const prep = prepares(who, a.dept);
  if (a.stage === "Draft" && prep) for (const k of ["saveProcess", "removeProcess", "saveItDep", "removeItDep", "saveResDep", "removeResDep", "linkDep"] as const) out.add(k);
  if ((a.stage === "Draft" || a.stage === "With Department Head") && isHeadOf(who, a.dept)) { out.add("override"); out.add("clearOverride"); }
  if (speaksForIt(who) || (a.stage === "Draft" && prep)) out.add("itCapability");
  if (prep) { out.add("saveRisk"); out.add("linkRisk"); out.add("gapAction"); }
  return out;
};

const snapshotAnalysis = (a: ImpactAnalysis) => ({ version: a.version, processes: a.processes, itDeps: a.itDeps, resDeps: a.resDeps });
const critText = (c: Criticality) => (c === "—" ? "Not rated" : c);

/** Applies one command to an impact analysis as one person. Nothing changes when it is refused. */
export const analysisApply = (a: ImpactAnalysis, cmd: AnalysisCommand, who: Actor, c: Ctx): AnalysisResult => {
  if (!analysisAllowed(a, who).has(cmd.type)) return fail(`You cannot do that at this stage. The analysis is waiting for ${waitingOn(a)}.`);
  const done = (patch: Partial<ImpactAnalysis>, h: ChangeEntry): AnalysisResult => ({ ok: true, analysis: { ...a, ...patch, history: [...a.history, h] } });

  switch (cmd.type) {
    case "submit": case "headApprove": case "sendBack": case "approve": case "revise": {
      const problems = cmd.type === "sendBack" || cmd.type === "revise" ? [] : analysisChecks(a, []).filter((x) => x.blocking).map((x) => x.text);
      const res = route(a, cmd, who, c, { noun: "analysis", problems, snapshot: () => snapshotAnalysis(a) });
      return res.ok ? { ok: true, analysis: res.rec } : res;
    }

    case "saveProcess": {
      const p = cmd.process;
      const e = need(p.title, "A name for the process");
      if (e) return fail(e);
      const before = p.no != null ? a.processes.find((x) => x.no === p.no) : undefined;
      if (p.no != null && !before) return fail("That process is no longer in the analysis.");
      const no = before ? before.no : Math.max(0, ...a.processes.map((x) => x.no)) + 1;
      const next: ContinuityProcess = { ...p, no, title: p.title.trim(), override: before?.override };
      const was = before ? calculated(before) : null, now = calculated(next);
      const bau = (x: ContinuityProcess): [string, string][] => [["Section or unit", x.unit ?? ""], ["Description", x.desc], ["Process owner", x.owner], ["Location", x.location], ["Frequency", x.frequency], ["Normal working hours", x.hours], ["Peak working hours", x.peak], ["Total personnel", String(x.personnel)]];
      const changes = [
        ...(before && before.title !== next.title ? [{ field: "Name", before: before.title, after: next.title }] : []),
        ...(before ? bau(next).flatMap(([field, after], i) => { const was0 = bau(before)[i][1]; return was0 !== after ? [{ field, before: was0 || "—", after: after || "—" }] : []; }) : []),
        ...(!was || was.rto !== now.rto ? [{ field: "Calculated recovery time", before: was ? hoursText(was.rto) : "—", after: hoursText(now.rto) }] : []),
        ...(!was || was.mtpd !== now.mtpd ? [{ field: "Maximum tolerable period", before: was ? hoursText(was.mtpd) : "—", after: hoursText(now.mtpd) }] : []),
        ...(!was || was.criticality !== now.criticality ? [{ field: "Calculated criticality", before: was ? critText(was.criticality) : "—", after: critText(now.criticality) }] : []),
        ...(before && before.rpo !== next.rpo ? [{ field: "Recovery point", before: hoursText(before.rpo), after: hoursText(next.rpo) }] : []),
      ];
      const processes = before ? a.processes.map((x) => (x.no === no ? next : x)) : [...a.processes, next];
      if (!before && a.processes.some((x) => x.title.toLowerCase() === next.title.toLowerCase())) return fail(`There is already a process called “${next.title}” in this analysis.`);
      // The continuity risks follow the process when it is renamed.
      const risks = before && before.title !== next.title ? a.risks.map((r) => (r.process === before.title ? { ...r, process: next.title } : r)) : a.risks;
      const action = !before ? (hasImpacts(next) ? `Process added: ${next.title}` : `Process captured: ${next.title}`) : !hasImpacts(before) && hasImpacts(next) ? `Impact assessed: ${next.title}` : `Process changed: ${next.title}`;
      const source = !before && next.source ? sourceText(next) : undefined;
      return done({ processes, risks }, entry(who, c, action, { changes, ...(source ? { reason: source } : {}) }));
    }
    case "removeProcess": {
      const gone = a.processes.find((x) => x.no === cmd.no);
      if (!gone) return fail("That process is no longer in the analysis.");
      const e = need(cmd.reason, "A reason for removing the process");
      if (e) return fail(e);
      const untie = <T extends { uses?: DependenceMap }>(d: T): T => { if (!d.uses?.[cmd.no]) return d; const uses = { ...d.uses }; delete uses[cmd.no]; return { ...d, uses }; };
      return done({ processes: a.processes.filter((x) => x.no !== cmd.no), itDeps: a.itDeps.map(untie), resDeps: a.resDeps.map(untie) }, entry(who, c, `Process removed: ${gone.title}`, { reason: cmd.reason.trim() }));
    }

    case "saveItDep": {
      const d = cmd.dep;
      const e = need(d.name, "The name of the IT service");
      if (e) return fail(e);
      const before = d.no != null ? a.itDeps.find((x) => x.no === d.no) : undefined;
      if (d.no != null && !before) return fail("That IT service is no longer in the analysis.");
      const no = before ? before.no : Math.max(0, ...a.itDeps.map((x) => x.no)) + 1;
      const uses = cleanUses(d.uses ?? before?.uses, a.processes);
      const next: ContinuityItDependency = { ...d, no, name: d.name.trim(), uses, criticality: strongestUse(uses) ?? d.criticality, workaround: d.workaround?.trim() || undefined, gapActionId: before?.gapActionId, gapActionAt: before?.gapActionAt, gapActionBy: before?.gapActionBy };
      const usedBy = (u: DependenceMap | undefined) => usesText(u, a.processes);
      const f = (label: string, x: number | null, y: number | null) => (x !== y ? [{ field: label, before: hoursText(x), after: hoursText(y) }] : []);
      const changes = before
        ? [...f("Recovery time the business needs", before.needRto, next.needRto), ...f("Recovery point the business needs", before.needRpo, next.needRpo), ...f("Recovery time IT can deliver", before.canRto, next.canRto), ...f("Recovery point IT can deliver", before.canRpo, next.canRpo),
          ...(usedBy(before.uses) !== usedBy(uses) ? [{ field: "Processes that depend on it", before: usedBy(before.uses), after: usedBy(uses) }] : []),
          ...((before.workaround ?? "") !== (next.workaround ?? "") ? [{ field: "Workaround", before: before.workaround || "—", after: next.workaround || "—" }] : [])]
        : [{ field: "Business needs", before: "—", after: `back in ${hoursText(next.needRto)}, data loss up to ${hoursText(next.needRpo)}` }, ...(Object.keys(uses).length ? [{ field: "Processes that depend on it", before: "—", after: usedBy(uses) }] : [])];
      return done({ itDeps: before ? a.itDeps.map((x) => (x.no === no ? next : x)) : [...a.itDeps, next] }, entry(who, c, before ? `IT service changed: ${next.name}` : `IT service added: ${next.name}`, { changes }));
    }
    case "removeItDep": {
      const gone = a.itDeps.find((x) => x.no === cmd.no);
      if (!gone) return fail("That IT service is no longer in the analysis.");
      const e = need(cmd.reason, "A reason for removing the IT service");
      if (e) return fail(e);
      return done({ itDeps: a.itDeps.filter((x) => x.no !== cmd.no) }, entry(who, c, `IT service removed: ${gone.name}`, { reason: cmd.reason.trim() }));
    }
    case "itCapability": {
      const d = a.itDeps.find((x) => x.no === cmd.no);
      if (!d) return fail("That IT service is no longer in the analysis.");
      if ((cmd.canRto != null && cmd.canRto < 0) || (cmd.canRpo != null && cmd.canRpo < 0)) return fail("Times cannot be negative.");
      if (d.canRto === cmd.canRto && d.canRpo === cmd.canRpo) return fail("Nothing was changed.");
      const changes = [
        ...(d.canRto !== cmd.canRto ? [{ field: "Recovery time IT can deliver", before: hoursText(d.canRto), after: hoursText(cmd.canRto) }] : []),
        ...(d.canRpo !== cmd.canRpo ? [{ field: "Recovery point IT can deliver", before: hoursText(d.canRpo), after: hoursText(cmd.canRpo) }] : []),
      ];
      return done({ itDeps: a.itDeps.map((x) => (x.no === cmd.no ? { ...x, canRto: cmd.canRto, canRpo: cmd.canRpo } : x)) }, entry(who, c, `What IT can deliver recorded for ${d.name}`, { changes }));
    }

    case "saveResDep": {
      const d = cmd.dep;
      const e = need(d.desc, "A description of the resource");
      if (e) return fail(e);
      const before = d.no != null ? a.resDeps.find((x) => x.no === d.no) : undefined;
      const no = before ? before.no : Math.max(0, ...a.resDeps.map((x) => x.no)) + 1;
      if (d.no != null && !before) return fail("That resource is no longer in the analysis.");
      const uses = cleanUses(d.uses ?? before?.uses, a.processes);
      const staged: Partial<Record<number, number>> = {};
      for (const t of BIA_TF) { const v = d.staged?.[t]; if (v != null && v > 0) staged[t] = Math.round(v); }
      const next: BiaResourceDependency = { ...d, no, desc: d.desc.trim(), uses, criticality: strongestUse(uses) ?? d.criticality, staged: Object.keys(staged).length ? staged : undefined };
      const changes = [
        ...(!before || before.minRecovery !== next.minRecovery || before.bau !== next.bau ? [{ field: "Needed to recover", before: before ? `${before.minRecovery} of ${before.bau}` : "—", after: `${next.minRecovery} of ${next.bau}` }] : []),
        ...(usesText(before?.uses, a.processes) !== usesText(uses, a.processes) ? [{ field: "Processes that need it", before: before ? usesText(before.uses, a.processes) : "—", after: usesText(uses, a.processes) }] : []),
        ...(before && before.recovery !== next.recovery ? [{ field: "How it is recovered", before: before.recovery || "—", after: next.recovery || "—" }] : []),
      ];
      return done({ resDeps: before ? a.resDeps.map((x) => (x.no === no ? next : x)) : [...a.resDeps, next] }, entry(who, c, before ? `Resource changed: ${next.desc}` : `Resource added: ${next.desc}`, { changes }));
    }
    case "removeResDep": {
      const gone = a.resDeps.find((x) => x.no === cmd.no);
      if (!gone) return fail("That resource is no longer in the analysis.");
      const e = need(cmd.reason, "A reason for removing the resource");
      if (e) return fail(e);
      return done({ resDeps: a.resDeps.filter((x) => x.no !== cmd.no) }, entry(who, c, `Resource removed: ${gone.desc}`, { reason: cmd.reason.trim() }));
    }

    case "linkDep": {
      const p = a.processes.find((x) => x.no === cmd.process);
      if (!p) return fail("That process is no longer in the analysis.");
      const isIt = cmd.kind === "it";
      const item: { no: number; uses?: DependenceMap } | undefined = isIt ? a.itDeps.find((x) => x.no === cmd.no) : a.resDeps.find((x) => x.no === cmd.no);
      if (!item) return fail(isIt ? "That IT service is no longer in the analysis." : "That resource is no longer in the analysis.");
      const name = isIt ? (item as ContinuityItDependency).name : (item as BiaResourceDependency).desc;
      const was = item.uses?.[p.no] ?? null;
      if (was === cmd.level) return fail("Nothing was changed.");
      const uses = cleanUses(item.uses, a.processes);
      if (cmd.level) uses[p.no] = cmd.level; else delete uses[p.no];
      const patch = <T extends { no: number; criticality: string }>(x: T): T => (x.no === cmd.no ? { ...x, uses, criticality: strongestUse(uses) ?? x.criticality } : x);
      const what = isIt ? "IT service" : "Resource";
      const action = !cmd.level ? `${what} marked not applicable to ${p.title}: ${name}` : was ? `Criticality of ${name} to ${p.title} changed` : `${what} recorded for ${p.title}: ${name}`;
      return done(isIt ? { itDeps: a.itDeps.map(patch) } : { resDeps: a.resDeps.map(patch) }, entry(who, c, action, { changes: [{ field: "Criticality to the process", before: was ?? "Not applicable", after: cmd.level ?? "Not applicable" }] }));
    }

    case "override": {
      const p = a.processes.find((x) => x.no === cmd.no);
      if (!p) return fail("That process is no longer in the analysis.");
      const just = cmd.justification.trim();
      if (just.length < 10) return fail("Write the business justification for the change (a full sentence).");
      if (cmd.rto == null && cmd.criticality == null) return fail("Choose the recovery time or the criticality to set.");
      if (cmd.rto != null && !(BIA_TF as readonly number[]).includes(cmd.rto)) return fail("Choose a recovery time from the list.");
      const calc = calculated(p);
      const next: ContinuityProcess = { ...p, override: { rto: cmd.rto, criticality: cmd.criticality, justification: just, by: who.name, at: c.now } };
      const rto = effectiveRto(next), crit = effectiveCriticality(next);
      if (rto === effectiveRto(p) && crit === effectiveCriticality(p)) return fail("That is the same as the values in force. Nothing was changed.");
      if (rto != null && calc.mtpd != null && rto >= calc.mtpd) return fail(`The recovery time objective must be shorter than the maximum tolerable period (${hoursText(calc.mtpd)}).`);
      if (rto != null && rto < 48 && !isPriority(crit)) return fail("A process that must be back in under 48 hours has to be Critical or High.");
      const changes = [
        ...(rto !== effectiveRto(p) ? [{ field: "Recovery time objective", before: `${hoursText(effectiveRto(p))}${p.override?.rto == null ? " (calculated)" : ""}`, after: hoursText(rto) }] : []),
        ...(crit !== effectiveCriticality(p) ? [{ field: "Criticality", before: `${critText(effectiveCriticality(p))}${p.override == null ? " (calculated)" : ""}`, after: critText(crit) }] : []),
      ];
      return done({ processes: a.processes.map((x) => (x.no === cmd.no ? next : x)) }, entry(who, c, `Department Head changed the calculated values for ${p.title}`, { reason: just, changes }));
    }
    case "clearOverride": {
      const p = a.processes.find((x) => x.no === cmd.no);
      if (!p?.override) return fail("There is no change by the Department Head on that process.");
      const e = need(cmd.reason, "A reason for going back to the calculated values");
      if (e) return fail(e);
      const next: ContinuityProcess = { ...p, override: undefined };
      const changes = [
        { field: "Recovery time objective", before: hoursText(effectiveRto(p)), after: `${hoursText(effectiveRto(next))} (calculated)` },
        { field: "Criticality", before: critText(effectiveCriticality(p)), after: `${critText(effectiveCriticality(next))} (calculated)` },
      ];
      return done({ processes: a.processes.map((x) => (x.no === cmd.no ? next : x)) }, entry(who, c, `Calculated values restored for ${p.title}`, { reason: cmd.reason.trim(), changes }));
    }

    case "saveRisk": {
      const r = cmd.risk;
      const e = need(r.title, "A title for the risk") ?? need(r.process, "The process the risk threatens");
      if (e) return fail(e);
      if (![1, 2, 3, 4, 5].includes(r.likelihood) || ![1, 2, 3, 4, 5].includes(r.impact)) return fail("Choose a likelihood and an impact from 1 to 5.");
      if (!(r.ctrl >= 1 && r.ctrl <= 10)) return fail("Rate the current controls from 1 (strongest) to 10 (weakest).");
      const before = r.id ? a.risks.find((x) => x.id === r.id) : undefined;
      if (r.id && !before) return fail("That risk is no longer in the analysis.");
      const next: ContinuityRisk = { ...r, id: before?.id ?? nextContinuityRiskId(a), title: r.title.trim(), erm: before?.erm ?? null, promotedAt: before?.promotedAt, promotedBy: before?.promotedBy };
      const changes = before
        ? [
            ...(before.likelihood !== next.likelihood ? [{ field: "Likelihood", before: String(before.likelihood), after: String(next.likelihood) }] : []),
            ...(before.impact !== next.impact ? [{ field: "Impact", before: String(before.impact), after: String(next.impact) }] : []),
            ...(before.ctrl !== next.ctrl ? [{ field: "Control rating", before: String(before.ctrl), after: String(next.ctrl) }] : []),
          ]
        : [{ field: "Rating", before: "—", after: `likelihood ${next.likelihood}, impact ${next.impact}, controls ${next.ctrl}` }];
      return done({ risks: before ? a.risks.map((x) => (x.id === next.id ? next : x)) : [...a.risks, next] }, entry(who, c, before ? `Continuity risk changed: ${next.title}` : `Continuity risk rated: ${next.title}`, { changes }));
    }
    case "linkRisk": {
      const r = a.risks.find((x) => x.id === cmd.riskId);
      if (!r) return fail("That risk is no longer in the analysis.");
      if (r.erm) return fail(`This risk is already linked to enterprise risk ${r.erm}.`);
      return done(
        { risks: a.risks.map((x) => (x.id === r.id ? { ...x, erm: cmd.erm, promotedAt: c.now, promotedBy: who.name } : x)) },
        entry(who, c, `Continuity risk sent to Enterprise Risk as draft ${cmd.erm}: ${r.title}`, { changes: [{ field: "Enterprise risk", before: "—", after: `${cmd.erm} (draft, awaiting approval)` }] }),
      );
    }
    case "gapAction": {
      const d = a.itDeps.find((x) => x.no === cmd.no);
      if (!d) return fail("That IT service is no longer in the analysis.");
      if (d.gapActionId) return fail(`Corrective action ${d.gapActionId} was already raised for this gap.`);
      if (handshake({ itDeps: [d] })[0].status !== "gap") return fail("IT meets what the business needs for this service, so there is no gap to raise.");
      return done(
        { itDeps: a.itDeps.map((x) => (x.no === cmd.no ? { ...x, gapActionId: cmd.actionId, gapActionAt: c.now, gapActionBy: who.name } : x)) },
        entry(who, c, `Corrective action ${cmd.actionId} raised for the recovery gap on ${d.name}`),
      );
    }
  }
};

export const analysisProgress = (a: ImpactAnalysis): ProgressStep[] => routeProgress(a, "Champion prepares");

/** A new, empty impact analysis for a department, as a draft owned by the person starting it. */
export const newAnalysis = (input: { dept: string; division?: string; nature?: string }, existing: ImpactAnalysis[], who: Actor, c: Ctx): AnalysisResult => {
  if (!input.dept.trim()) return fail("Choose the department.");
  if (!prepares(who, input.dept)) return fail("Only the department's Champion or Head, or the Risk Specialist, can start its impact analysis.");
  if (existing.some((x) => x.dept === input.dept)) return fail("This department already has an impact analysis. Open it and start a new version instead.");
  const base = `BIA-${deptCode(input.dept)}`;
  let id = base;
  for (let n = 2; existing.some((x) => x.id === id); n++) id = `${base}-${n}`;
  const nature = input.nature?.trim() || "Initial analysis";
  return {
    ok: true,
    analysis: {
      id, dept: input.dept, division: input.division?.trim() || "—", stage: "Draft", version: 1, nature, createdAt: date(c.now), preparedBy: who.name,
      versions: [], processes: [], itDeps: [], resDeps: [], risks: [], history: [entry(who, c, "Impact analysis started", { to: "Draft", reason: nature })],
    },
  };
};

/* ─────────────────────────── Continuity plans ─────────────────────────── */

export type PlanPatch = Partial<PlanContent> & { riskId?: string | null };
export type PlanCommand = RouteCommand | { type: "edit"; patch: PlanPatch };
export type PlanCommandType = PlanCommand["type"];
/** The recovery time objective the plan has to meet, worked out by the caller with `planRto`. */
export type PlanCtx = Ctx & { rto: number | null };

export const planAllowed = (p: ContinuityPlan, who: Actor): Set<PlanCommandType> => {
  const out = new Set<PlanCommandType>(routeAllowed(p, who));
  if (p.stage === "Draft" && prepares(who, p.dept)) out.add("edit");
  return out;
};

const snapshotPlan = (p: ContinuityPlan) => ({ version: p.version, title: p.title, covers: p.covers, invokers: p.invokers, team: p.team, scenarios: p.scenarios, steps: p.steps });
const clean = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
const PLAN_LABELS: Record<keyof PlanPatch, string> = { title: "Name", covers: "Processes covered", invokers: "Who can invoke", team: "Recovery team", scenarios: "Scenarios", steps: "Recovery steps", riskId: "Enterprise risk" };
const showPlanField = (k: keyof PlanPatch, v: unknown): string =>
  k === "steps" ? `${plural((v as PlanStep[]).length, "step")}, ${minutesText(planStepMinutes({ steps: v as PlanStep[] }))} in total`
    : Array.isArray(v) ? v.join("; ") || "—" : v == null || v === "" ? "—" : String(v);

/** Applies one command to a continuity plan as one person. Nothing changes when it is refused. */
export const planApply = (p: ContinuityPlan, cmd: PlanCommand, who: Actor, c: PlanCtx): PlanResult => {
  if (!planAllowed(p, who).has(cmd.type)) return fail(`You cannot do that at this stage. The plan is waiting for ${waitingOn(p)}.`);
  if (cmd.type === "edit") {
    const patch: PlanPatch = { ...cmd.patch };
    if (patch.title != null) patch.title = patch.title.trim();
    if (patch.invokers) patch.invokers = clean(patch.invokers);
    if (patch.team) patch.team = clean(patch.team);
    if (patch.scenarios) patch.scenarios = clean(patch.scenarios);
    if (patch.steps) {
      if (patch.steps.some((s) => s.minutes < 0)) return fail("A step cannot take a negative time.");
      patch.steps = patch.steps.map((s, i) => ({ ...s, no: i + 1, action: s.action.trim(), owner: s.owner.trim() }));
    }
    const changes = (Object.keys(patch) as (keyof PlanPatch)[])
      .filter((k) => patch[k] !== undefined && JSON.stringify(patch[k]) !== JSON.stringify(p[k] ?? null))
      .map((k) => ({ field: PLAN_LABELS[k], before: showPlanField(k, p[k]), after: showPlanField(k, patch[k]) }));
    if (!changes.length) return fail("Nothing was changed.");
    return { ok: true, plan: { ...p, ...patch, history: [...p.history, entry(who, c, "Plan changed", { changes })] } };
  }
  const problems = cmd.type === "sendBack" || cmd.type === "revise" ? [] : planProblems(p);
  const res = route(p, cmd, who, c, { noun: "plan", problems, warning: planTimeWarning(p, c.rto), snapshot: () => snapshotPlan(p) });
  return res.ok ? { ok: true, plan: res.rec } : res;
};

export const planProgress = (p: ContinuityPlan): ProgressStep[] => routeProgress(p, "Champion writes the plan");

/** A new continuity plan as a draft. */
export const newPlan = (input: { dept: string; analysisId: string; title: string; covers: string[]; riskId?: string | null }, existing: ContinuityPlan[], who: Actor, c: Ctx): PlanResult => {
  if (!prepares(who, input.dept)) return fail("Only the department's Champion or Head, or the Risk Specialist, can write its continuity plans.");
  const e = need(input.title, "A name for the plan");
  if (e) return fail(e);
  if (!input.covers.length) return fail("Choose the process or processes this plan recovers.");
  const prefix = `BCP-${deptCode(input.dept)}-`;
  const n = Math.max(0, ...existing.filter((x) => x.id.startsWith(prefix)).map((x) => parseInt(x.id.slice(prefix.length), 10) || 0)) + 1;
  return {
    ok: true,
    plan: {
      id: `${prefix}${String(n).padStart(2, "0")}`, dept: input.dept, analysisId: input.analysisId, riskId: input.riskId ?? null, title: input.title.trim(), covers: input.covers,
      invokers: [], team: [], scenarios: [], steps: [], stage: "Draft", version: 1, createdAt: date(c.now), preparedBy: who.name, versions: [],
      history: [entry(who, c, "Plan started", { to: "Draft" })],
    },
  };
};

/* ─────────────────────────── Invocation ─────────────────────────── */

/** Who has to authorise an invocation: Level 2, the Department Head with the Risk Specialist; Level 3 (crisis), the Risk Committee. */
export const authorisersFor = (level: 2 | 3): string[] => (level === 3 ? ["Risk Committee"] : ["Department Head", "Risk Specialist"]);
const authorityOf = (a: Actor, inv: Pick<PlanInvocation, "level" | "dept">): string | null =>
  inv.level === 3 ? (isCommittee(a) ? "Risk Committee" : null) : isHeadOf(a, inv.dept) ? "Department Head" : isSpecialist(a) ? "Risk Specialist" : null;
/** The authorisations still missing. */
export const authorisationsMissing = (inv: Pick<PlanInvocation, "level" | "authorisations">): string[] => authorisersFor(inv.level).filter((r) => !inv.authorisations.some((x) => x.as === r));

export type InvocationCommand =
  | { type: "authorise" }
  | { type: "tickStep"; no: number; doneAt: string }
  | { type: "standDown"; at: string; note: string }
  | { type: "returnToNormal"; at: string; note: string }
  | { type: "addLesson"; text: string; owner: string; due: string }
  | { type: "lessonAction"; lessonId: string; actionId: string }
  | { type: "close"; note?: string };
export type InvocationCommandType = InvocationCommand["type"];

/** People who run the recovery: the department's Head and Champion, the Specialist, and the Risk Committee in a crisis. */
const runs = (a: Actor, inv: Pick<PlanInvocation, "level" | "dept">) => prepares(a, inv.dept) || (inv.level === 3 && isCommittee(a));
const decides = (a: Actor, inv: Pick<PlanInvocation, "level" | "dept">) => isSpecialist(a) || (inv.level === 3 ? isCommittee(a) : isHeadOf(a, inv.dept));

export const invocationAllowed = (inv: PlanInvocation, who: Actor): Set<InvocationCommandType> => {
  const out = new Set<InvocationCommandType>();
  if (inv.status === "Awaiting authorisation") {
    const as = authorityOf(who, inv);
    if (as && !inv.authorisations.some((x) => x.as === as)) out.add("authorise");
    return out;
  }
  if (inv.status === "Invoked") {
    if (runs(who, inv) || inv.steps.some((s) => s.owner === who.name)) out.add("tickStep");
    if (decides(who, inv)) out.add("standDown");
  }
  if (inv.status === "Stood down" && decides(who, inv)) out.add("returnToNormal");
  if ((inv.status === "Stood down" || inv.status === "Back to normal") && runs(who, inv)) { out.add("addLesson"); out.add("lessonAction"); }
  if (inv.status === "Back to normal" && decides(who, inv)) out.add("close");
  return out;
};

/** Actual recovery time against the objective. `within` is null until the process is recovered or when there is no objective. */
export const invocationOutcome = (inv: Pick<PlanInvocation, "startedAt" | "recoveredAt" | "rto">): { actual: number | null; rto: number | null; within: boolean | null; text: string } => {
  const actual = inv.recoveredAt ? hoursBetween(inv.startedAt, inv.recoveredAt) : null;
  const within = actual == null || inv.rto == null ? null : actual <= inv.rto;
  const text = actual == null ? `Recovery in progress. Objective: back within ${hoursText(inv.rto)}.`
    : within == null ? `Recovered in ${hoursText(actual)}. No recovery time objective to compare with.`
    : within ? `Recovered in ${hoursText(actual)}, within the objective of ${hoursText(inv.rto)}.`
    : `Recovered in ${hoursText(actual)}, ${hoursText(Math.round((actual - (inv.rto ?? 0)) * 100) / 100)} over the objective of ${hoursText(inv.rto)}.`;
  return { actual, rto: inv.rto, within, text };
};

const nextSeq = (ids: string[], prefix: string) => `${prefix}${String(Math.max(0, ...ids.filter((x) => x.startsWith(prefix)).map((x) => parseInt(x.slice(prefix.length), 10) || 0)) + 1).padStart(2, "0")}`;

/** Records that a plan was invoked. Only a plan with an approved version can be invoked. */
export const newInvocation = (plan: ContinuityPlan, input: { level: 2 | 3; reason: string; startedAt: string }, existing: PlanInvocation[], who: Actor, c: PlanCtx): InvocationResult => {
  const approved = planInForce(plan);
  if (!approved) return fail("Only an approved plan can be invoked. This plan has no approved version yet.");
  const who2 = { level: input.level, dept: plan.dept };
  if (!(isSpecialist(who) || isHeadOf(who, plan.dept) || isCommittee(who))) return fail("An invocation is recorded by the Department Head, the Risk Specialist or the Risk Committee.");
  const e = need(input.reason, "The reason the plan is invoked") ?? need(input.startedAt, "When the disruption began");
  if (e) return fail(e);
  if (input.startedAt > c.now) return fail("The disruption cannot have begun in the future.");
  if (existing.some((x) => x.planId === plan.id && x.status !== "Closed")) return fail("This plan already has an invocation that is not closed.");
  const as = authorityOf(who, who2);
  const authorisations = as ? [{ by: who.name, as, at: c.now }] : [];
  const missing = authorisationsMissing({ level: input.level, authorisations });
  const status = missing.length ? "Awaiting authorisation" : "Invoked";
  const id = nextSeq(existing.map((x) => x.id), `INV-${c.now.slice(0, 4)}-`);
  return {
    ok: true,
    invocation: {
      id, planId: plan.id, planVersion: approved.version, title: approved.title, dept: plan.dept, level: input.level, status, reason: input.reason.trim(), startedAt: input.startedAt,
      recordedBy: who.name, recordedAt: c.now, authorisations, invokedAt: missing.length ? undefined : c.now, rto: c.rto, steps: approved.steps.map((s) => ({ ...s })), lessons: [],
      history: [entry(who, c, `Level ${input.level} invocation recorded${as ? ` and authorised as ${as}` : ""}`, { to: status, reason: input.reason.trim() })],
    },
  };
};

/** Applies one command to an invocation as one person. Nothing changes when it is refused. */
export const invocationApply = (inv: PlanInvocation, cmd: InvocationCommand, who: Actor, c: Ctx): InvocationResult => {
  if (!invocationAllowed(inv, who).has(cmd.type)) return fail("You cannot do that at this stage of the invocation.");
  const done = (patch: Partial<PlanInvocation>, h: ChangeEntry): InvocationResult => ({ ok: true, invocation: { ...inv, ...patch, history: [...inv.history, h] } });
  switch (cmd.type) {
    case "authorise": {
      const as = authorityOf(who, inv)!;
      const authorisations = [...inv.authorisations, { by: who.name, as, at: c.now }];
      const missing = authorisationsMissing({ level: inv.level, authorisations });
      return done(
        { authorisations, status: missing.length ? inv.status : "Invoked", invokedAt: missing.length ? undefined : c.now },
        entry(who, c, `Authorised as ${as}${missing.length ? `. Still needed: ${missing.join(", ")}` : ". The plan is invoked"}`, missing.length ? {} : { from: inv.status, to: "Invoked" }),
      );
    }
    case "tickStep": {
      const s = inv.steps.find((x) => x.no === cmd.no);
      if (!s) return fail("That step is not in the plan.");
      if (s.doneAt) return fail("That step is already ticked off.");
      if (!cmd.doneAt || cmd.doneAt < inv.startedAt) return fail("Give the time the step was finished. It cannot be before the disruption began.");
      const took = hoursBetween(inv.startedAt, cmd.doneAt);
      return done({ steps: inv.steps.map((x): InvocationStep => (x.no === cmd.no ? { ...x, doneAt: cmd.doneAt, doneBy: who.name } : x)) }, entry(who, c, `Step ${s.no} done: ${s.action}`, { changes: [{ field: "Finished", before: `planned ${minutesText(s.minutes)}`, after: `${hoursText(took)} after the start` }] }));
    }
    case "standDown": {
      const e = need(cmd.note, "A short note on how the process was recovered");
      if (e) return fail(e);
      if (!cmd.at || cmd.at < inv.startedAt) return fail("Give the time the process was running again. It cannot be before the disruption began.");
      const o = invocationOutcome({ ...inv, recoveredAt: cmd.at });
      const open = inv.steps.filter((x) => !x.doneAt).length;
      return done({ status: "Stood down", recoveredAt: cmd.at, standDownNote: cmd.note.trim() }, entry(who, c, `Stood down. ${o.text}${open ? ` ${plural(open, "step")} not ticked off.` : ""}`, { from: inv.status, to: "Stood down", reason: cmd.note.trim() }));
    }
    case "returnToNormal": {
      const e = need(cmd.note, "A short note on the return to normal working");
      if (e) return fail(e);
      if (!cmd.at || (inv.recoveredAt && cmd.at < inv.recoveredAt)) return fail("Give the time normal working resumed. It cannot be before the stand-down.");
      return done({ status: "Back to normal", normalAt: cmd.at, normalNote: cmd.note.trim() }, entry(who, c, "Back to normal working", { from: inv.status, to: "Back to normal", reason: cmd.note.trim() }));
    }
    case "addLesson": {
      const e = need(cmd.text, "What was learned") ?? need(cmd.owner, "An owner for the lesson") ?? need(cmd.due, "A due date");
      if (e) return fail(e);
      const lesson: ContinuityLesson = { id: nextSeq(inv.lessons.map((x) => x.id), "L"), text: cmd.text.trim(), owner: cmd.owner.trim(), due: cmd.due };
      return done({ lessons: [...inv.lessons, lesson] }, entry(who, c, `Lesson recorded: ${lesson.text}`));
    }
    case "lessonAction": {
      const l = inv.lessons.find((x) => x.id === cmd.lessonId);
      if (!l) return fail("That lesson is no longer on the record.");
      if (l.actionId) return fail(`Corrective action ${l.actionId} was already raised for this lesson.`);
      return done({ lessons: inv.lessons.map((x) => (x.id === l.id ? { ...x, actionId: cmd.actionId } : x)) }, entry(who, c, `Corrective action ${cmd.actionId} raised for a lesson: ${l.text}`));
    }
    case "close": {
      const open = inv.lessons.filter((x) => !x.actionId).length;
      if (open) return fail(`${plural(open, "lesson")} ${open === 1 ? "has" : "have"} no corrective action yet. Raise the action first.`);
      if (!inv.lessons.length && !cmd.note?.trim()) return fail("Record at least one lesson, or say why there is none.");
      return done({ status: "Closed", closedAt: c.now }, entry(who, c, "Invocation closed", { from: inv.status, to: "Closed", reason: cmd.note?.trim() || undefined }));
    }
  }
};

export const invocationProgress = (inv: PlanInvocation): ProgressStep[] => {
  const order = ["Awaiting authorisation", "Invoked", "Stood down", "Back to normal", "Closed"];
  const at = order.indexOf(inv.status);
  const st = (i: number): ProgressStep["state"] => (inv.status === "Closed" || i < at ? "done" : i === at ? "current" : "todo");
  const missing = authorisationsMissing(inv);
  return [
    { label: "Authorised", state: st(0), who: authorisersFor(inv.level).join(" with "), note: missing.length ? `Waiting for ${missing.join(", ")}` : inv.invokedAt?.replace("T", " ") },
    { label: "Recovery under way", state: st(1), who: "Recovery team", note: `${inv.steps.filter((s) => s.doneAt).length} of ${plural(inv.steps.length, "step")} done` },
    { label: "Stood down", state: st(2), who: inv.level === 3 ? "Risk Committee" : `Head of ${inv.dept}`, note: inv.recoveredAt ? invocationOutcome(inv).text : undefined },
    { label: "Back to normal, lessons recorded", state: st(3), who: "Recovery team", note: inv.normalAt ? plural(inv.lessons.length, "lesson") : undefined },
    { label: "Closed", state: inv.status === "Closed" ? "done" : "todo", who: "Risk Specialist" },
  ];
};

/* ─────────────────────────── Exercises ─────────────────────────── */

/** Whether one process met its objectives in an exercise. */
export const measureMet = (m: ExerciseMeasure, capacityTarget: number) => ({
  time: m.rto == null || (m.actualRto != null && m.actualRto <= m.rto),
  point: m.rpo == null || (m.actualRpo != null && m.actualRpo <= m.rpo),
  capacity: m.capacityReached != null && m.capacityReached >= capacityTarget,
});

/**
 * The result of an exercise, worked out from the figures: Failed when any
 * process missed its recovery time, its recovery point or the capacity target;
 * otherwise Passed with findings when findings were recorded, otherwise Passed.
 * null until the exercise is carried out.
 */
export const exerciseOutcome = (e: Pick<ContinuityExercise, "status" | "measures" | "findings" | "capacityTarget">): ExerciseOutcome | null => {
  if (e.status === "Scheduled" || e.status === "Cancelled" || !e.measures.length) return null;
  const missed = e.measures.some((m) => { const x = measureMet(m, e.capacityTarget); return !x.time || !x.point || !x.capacity; });
  return missed ? "Failed" : e.findings.length ? "Passed with findings" : "Passed";
};

/** Why an exercise failed, one line per missed objective. */
export const exerciseMisses = (e: Pick<ContinuityExercise, "measures" | "capacityTarget">): string[] =>
  e.measures.flatMap((m) => {
    const x = measureMet(m, e.capacityTarget);
    return [
      ...(x.time ? [] : [`${m.process}: recovered in ${hoursText(m.actualRto)} against an objective of ${hoursText(m.rto)}.`]),
      ...(x.point ? [] : [`${m.process}: data recovered to ${hoursText(m.actualRpo)} before the disruption against an objective of ${hoursText(m.rpo)}.`]),
      ...(x.capacity ? [] : [`${m.process}: reached ${m.capacityReached ?? 0}% of normal capacity against a target of ${e.capacityTarget}%.`]),
    ];
  });

export interface MeasureInput {
  processId: string;
  actualRto: number | null;
  actualRpo: number | null;
  capacityReached: number | null;
}

export type ExerciseCommand =
  | { type: "reschedule"; date: string; reason: string }
  | { type: "cancel"; reason: string }
  | { type: "record"; carriedOutOn: string; measures: MeasureInput[]; notes?: string }
  | { type: "addFinding"; text: string; owner: string; due: string }
  | { type: "findingAction"; findingId: string; actionId: string }
  | { type: "close"; note?: string };
export type ExerciseCommandType = ExerciseCommand["type"];
/** What the store works out for a "record" step: the objectives of the processes the plan covers and the enterprise risks linked to it. */
export type ExerciseCtx = Ctx & { objectives?: { processId: string; process: string; rto: number | null; rpo: number | null }[]; linkedRisks?: string[] };

const runsExercise = (e: Pick<ContinuityExercise, "dept" | "lead">, a: Actor) => prepares(a, e.dept) || e.lead === a.name;

export const exerciseAllowed = (e: ContinuityExercise, who: Actor): Set<ExerciseCommandType> => {
  const out = new Set<ExerciseCommandType>();
  if (e.status === "Scheduled" && runsExercise(e, who)) { out.add("record"); out.add("reschedule"); out.add("cancel"); }
  if (e.status === "Carried out") {
    if (runsExercise(e, who)) { out.add("addFinding"); out.add("findingAction"); }
    if (isSpecialist(who) || isHeadOf(who, e.dept)) out.add("close");
  }
  return out;
};

/** The objectives an exercise of this plan measures against: one line per process the approved plan covers. */
export const exerciseObjectives = (plan: ContinuityPlan, analyses: ImpactAnalysis[]): NonNullable<ExerciseCtx["objectives"]> => {
  const covers = (planInForce(plan) ?? plan).covers;
  return processRows(analyses).filter((r) => covers.includes(r.id)).map((r) => ({ processId: r.id, process: r.title, rto: r.rto, rpo: r.rpo }));
};

/** Enterprise risks linked to a plan or to the processes it covers. */
export const linkedRiskIds = (plan: ContinuityPlan, analyses: ImpactAnalysis[]): string[] => {
  const covers = (planInForce(plan) ?? plan).covers;
  const titles = new Set(processRows(analyses).filter((r) => covers.includes(r.id)).map((r) => r.title));
  const fromProcesses = analyses.filter((a) => a.id === plan.analysisId).flatMap((a) => a.risks.filter((r) => r.erm && titles.has(r.process)).map((r) => r.erm as string));
  return [...new Set([...(plan.riskId ? [plan.riskId] : []), ...fromProcesses])];
};

/** Applies one command to an exercise as one person. Nothing changes when it is refused. */
export const exerciseApply = (e: ContinuityExercise, cmd: ExerciseCommand, who: Actor, c: ExerciseCtx): ExerciseResult => {
  if (!exerciseAllowed(e, who).has(cmd.type)) return fail("You cannot do that at this stage of the exercise.");
  const done = (patch: Partial<ContinuityExercise>, h: ChangeEntry): ExerciseResult => ({ ok: true, exercise: { ...e, ...patch, history: [...e.history, h] } });
  switch (cmd.type) {
    case "reschedule": {
      const err = need(cmd.date, "The new date") ?? need(cmd.reason, "A reason for moving the exercise");
      if (err) return fail(err);
      if (cmd.date === e.date) return fail("That is the date it already has.");
      return done({ date: cmd.date }, entry(who, c, "Exercise moved", { reason: cmd.reason.trim(), changes: [{ field: "Date", before: e.date, after: cmd.date }] }));
    }
    case "cancel": {
      const err = need(cmd.reason, "A reason for cancelling the exercise");
      if (err) return fail(err);
      return done({ status: "Cancelled" }, entry(who, c, "Exercise cancelled", { from: e.status, to: "Cancelled", reason: cmd.reason.trim() }));
    }
    case "record": {
      if (!cmd.carriedOutOn) return fail("Give the date the exercise was carried out.");
      if (cmd.carriedOutOn > date(c.now)) return fail("The exercise cannot have been carried out in the future.");
      const objectives = c.objectives ?? [];
      if (!objectives.length) return fail("The plan covers no process, so there is nothing to measure. Add the processes to the plan first.");
      const measures: ExerciseMeasure[] = [];
      for (const o of objectives) {
        const m = cmd.measures.find((x) => x.processId === o.processId);
        if (!m || m.actualRto == null || m.capacityReached == null || (o.rpo != null && m.actualRpo == null)) return fail(`Give the figures for ${o.process}: the actual recovery time, ${o.rpo != null ? "the point the data was recovered to, " : ""}and the capacity reached.`);
        if (m.actualRto < 0 || (m.actualRpo ?? 0) < 0 || m.capacityReached < 0 || m.capacityReached > 100) return fail(`Check the figures for ${o.process}: times cannot be negative and capacity is between 0 and 100%.`);
        measures.push({ processId: o.processId, process: o.process, rto: o.rto, rpo: o.rpo, actualRto: m.actualRto, actualRpo: m.actualRpo, capacityReached: m.capacityReached });
      }
      const next = { ...e, status: "Carried out" as const, measures };
      const outcome = exerciseOutcome(next) as ExerciseOutcome;
      const flagged = outcome === "Failed" ? c.linkedRisks ?? [] : [];
      return done(
        { status: "Carried out", carriedOutOn: cmd.carriedOutOn, measures, notes: cmd.notes?.trim() || undefined, riskFlagged: flagged.length ? flagged : undefined },
        entry(who, c, `Exercise carried out. Result: ${outcome}${flagged.length ? `. Review asked for on ${flagged.join(", ")}` : ""}`, {
          from: e.status, to: "Carried out", reason: outcome === "Failed" ? exerciseMisses(next).join(" ") : undefined,
          changes: measures.map((m) => ({ field: m.process, before: `objective ${hoursText(m.rto)}`, after: `recovered in ${hoursText(m.actualRto)}, ${m.capacityReached}% capacity` })),
        }),
      );
    }
    case "addFinding": {
      const err = need(cmd.text, "What was found") ?? need(cmd.owner, "An owner for the finding") ?? need(cmd.due, "A due date");
      if (err) return fail(err);
      const f: ExerciseFinding = { id: nextSeq(e.findings.map((x) => x.id), "F"), text: cmd.text.trim(), owner: cmd.owner.trim(), due: cmd.due };
      return done({ findings: [...e.findings, f] }, entry(who, c, `Finding recorded: ${f.text}`, { changes: [{ field: "Owner and due date", before: "—", after: `${f.owner}, ${f.due}` }] }));
    }
    case "findingAction": {
      const f = e.findings.find((x) => x.id === cmd.findingId);
      if (!f) return fail("That finding is no longer on the record.");
      if (f.actionId) return fail(`Corrective action ${f.actionId} was already raised for this finding.`);
      return done({ findings: e.findings.map((x) => (x.id === f.id ? { ...x, actionId: cmd.actionId } : x)) }, entry(who, c, `Corrective action ${cmd.actionId} raised for a finding: ${f.text}`));
    }
    case "close": {
      const open = e.findings.filter((x) => !x.actionId).length;
      if (open) return fail(`${plural(open, "finding")} ${open === 1 ? "has" : "have"} no corrective action yet. Raise the action first.`);
      if (exerciseOutcome(e) === "Failed" && !e.findings.length) return fail("A failed exercise needs at least one finding that says what has to be fixed.");
      return done({ status: "Closed" }, entry(who, c, "Exercise closed: every finding has a corrective action", { from: e.status, to: "Closed", reason: cmd.note?.trim() || undefined }));
    }
  }
};

/** Schedules an exercise of a plan. */
export const newExercise = (
  input: { planId: string; type: ExerciseType; scope: string; date: string; lead: string; capacityTarget?: number },
  plan: ContinuityPlan | undefined, existing: ContinuityExercise[], who: Actor, c: Ctx,
): ExerciseResult => {
  if (!plan) return fail("Choose the plan to exercise.");
  if (!prepares(who, plan.dept)) return fail("Only the department's Champion or Head, or the Risk Specialist, can schedule an exercise of this plan.");
  const err = need(input.date, "The date of the exercise") ?? need(input.scope, "The scope: what will be exercised") ?? need(input.lead, "Who leads the exercise");
  if (err) return fail(err);
  if (input.date < date(c.now)) return fail("Choose a date that is not in the past.");
  const target = input.capacityTarget ?? 50;
  if (!(target >= 0 && target <= 100)) return fail("The capacity target is between 0 and 100%.");
  const id = nextSeq(existing.map((x) => x.id), `EX-${input.date.slice(0, 4)}-`);
  return {
    ok: true,
    exercise: {
      id, planId: plan.id, dept: plan.dept, type: input.type, scope: input.scope.trim(), date: input.date, lead: input.lead.trim(), capacityTarget: target, status: "Scheduled", scheduledBy: who.name,
      measures: [], findings: [], history: [entry(who, c, `${input.type} scheduled for ${input.date}`, { to: "Scheduled" })],
    },
  };
};

export const exerciseProgress = (e: ContinuityExercise): ProgressStep[] => {
  if (e.status === "Cancelled") return [{ label: "Scheduled", state: "done", who: e.scheduledBy }, { label: "Cancelled", state: "current", who: e.lead }];
  const at = ["Scheduled", "Carried out", "Closed"].indexOf(e.status);
  const outcome = exerciseOutcome(e);
  const open = e.findings.filter((f) => !f.actionId).length;
  return [
    { label: "Scheduled", state: at > 0 ? "done" : "current", who: `Lead: ${e.lead}`, note: e.date },
    { label: "Carried out", state: at > 0 ? "done" : "todo", who: `Lead: ${e.lead}`, note: outcome ? `${outcome} on ${e.carriedOutOn}` : undefined },
    { label: "Findings raised as corrective actions", state: at === 2 ? "done" : at === 1 ? "current" : "todo", who: `Lead or ${e.dept} Champion`, note: at >= 1 ? (e.findings.length ? (open ? `${plural(open, "finding")} without an action` : `${plural(e.findings.length, "finding")}, all with an action`) : "No findings") : undefined },
    { label: "Closed", state: at === 2 ? "done" : "todo", who: `Risk Specialist or Head of ${e.dept}` },
  ];
};

export interface ExerciseDue {
  planId: string;
  title: string;
  dept: string;
  /** Date of the last exercise carried out */
  last?: string;
  due: string;
  overdue: boolean;
  /** Date of the next exercise already scheduled */
  next?: string;
}

/** When each approved plan for a critical or high process must next be exercised: a year after its last exercise, or after its approval when never exercised. */
export const exercisesDue = (s: Pick<ContinuityState, "analyses" | "plans" | "exercises">, today: string): ExerciseDue[] => {
  const rows = processRows(s.analyses);
  return s.plans.flatMap((p) => {
    const approved = planInForce(p);
    if (!approved || !rows.some((r) => approved.covers.includes(r.id) && isPriority(r.criticality))) return [];
    const mine = s.exercises.filter((e) => e.planId === p.id);
    const last = mine.filter((e) => e.carriedOutOn).map((e) => e.carriedOutOn as string).sort().pop();
    const next = mine.filter((e) => e.status === "Scheduled").map((e) => e.date).sort()[0];
    const due = addMonths(last ?? p.versions[0]?.approvedAt ?? p.createdAt, EXERCISE_MONTHS);
    return [{ planId: p.id, title: approved.title, dept: p.dept, last, due, overdue: due < today, next }];
  });
};

/* ─────────────────────────── Readiness ─────────────────────────── */

export interface ReadinessGap {
  processId: string;
  process: string;
  dept: string;
  criticality: Criticality;
  /** What is missing, in plain words */
  missing: string[];
}

export interface Readiness {
  /** Share of critical and high processes that have all three, 0 to 100 */
  pct: number;
  /** Critical and high processes counted */
  total: number;
  /** Processes with all three in place */
  ready: number;
  /** Processes whose impact analysis is approved */
  analysisApproved: number;
  /** Processes covered by an approved continuity plan */
  planApproved: number;
  /** Processes with a passed exercise in the last 12 months */
  exercised: number;
  gaps: ReadinessGap[];
}

/**
 * Continuity readiness: of the critical and high processes, the share that
 * have an approved impact analysis, an approved continuity plan and a passed
 * exercise in the last 12 months. The three counts and the list of gaps explain the figure.
 */
export const continuityReadiness = (state: Pick<ContinuityState, "analyses" | "plans" | "exercises">, today: string): Readiness => {
  const rows = processRows(state.analyses).filter((r) => isPriority(r.criticality));
  const since = addMonths(today, -EXERCISE_MONTHS);
  const passed = state.exercises.filter((e) => e.carriedOutOn && e.carriedOutOn >= since && e.carriedOutOn <= today && (exerciseOutcome(e) === "Passed" || exerciseOutcome(e) === "Passed with findings"));
  let analysisApproved = 0, planApproved = 0, exercised = 0, ready = 0;
  const gaps: ReadinessGap[] = [];
  for (const r of rows) {
    const hasPlan = approvedPlansFor(r.id, state.plans).length > 0;
    const hasExercise = passed.some((e) => e.measures.some((m) => m.processId === r.id));
    if (r.analysisApproved) analysisApproved++;
    if (hasPlan) planApproved++;
    if (hasExercise) exercised++;
    const missing = [
      ...(r.analysisApproved ? [] : ["impact analysis not approved"]),
      ...(hasPlan ? [] : [plansFor(r.id, state.plans).length ? "continuity plan not approved yet" : "no continuity plan"]),
      ...(hasExercise ? [] : ["no passed exercise in the last 12 months"]),
    ];
    if (missing.length) gaps.push({ processId: r.id, process: r.title, dept: r.dept, criticality: r.criticality, missing });
    else ready++;
  }
  return { pct: rows.length ? Math.round((ready / rows.length) * 100) : 0, total: rows.length, ready, analysisApproved, planApproved, exercised, gaps };
};

/* ─────────────────────────── Work waiting for one person ─────────────────────────── */

export interface ContinuityTask {
  /** Id of the record the task is about */
  id: string;
  title: string;
  /** What this person is asked to do */
  what: string;
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
  /** Where in Business Continuity to do it */
  tab: "Business Impact Analysis" | "Business Continuity Plans" | "Testing & Exercises" | "Plan Invocations";
  dept: string;
}

/** The continuity work waiting for one person: analyses to sign off or review, plans to approve, exercises due, findings without an action. */
export const continuityTasks = (state: ContinuityState, actor: Actor, today: string): ContinuityTask[] => {
  const out: ContinuityTask[] = [];
  const mineToPrepare = (r: { dept: string; preparedBy: string }) => isChampionOf(actor, r.dept) || r.preparedBy === actor.name;
  const local = (dept: string) => isChampionOf(actor, dept) || isHeadOf(actor, dept);

  for (const a of state.analyses) {
    const can = analysisAllowed(a, actor);
    const title = `${a.dept} impact analysis`;
    const push = (what: string, sev: ContinuityTask["sev"] = "med", due?: string, overdue = false) => out.push({ id: a.id, title, what, due, overdue, sev: overdue ? "high" : sev, tab: "Business Impact Analysis", dept: a.dept });
    if (can.has("headApprove")) push("Sign off the impact analysis or send it back");
    if (can.has("approve")) push("Review and approve the impact analysis or send it back");
    if (a.stage === "Draft" && can.has("submit") && mineToPrepare(a)) push(a.returned ? "Correct the returned impact analysis and send it again" : a.processes.length ? "Finish the impact analysis and send it for sign-off" : "Start the impact analysis: add the department's processes", a.returned ? "med" : "low");
    const rv = reviewOf(a, today);
    if (a.stage === "Approved" && (rv.overdue || rv.soon) && local(a.dept)) push("Carry out the yearly review of the impact analysis", "med", rv.due, rv.overdue);
    if (isChampionOf(actor, a.dept) || isSpecialist(actor)) for (const g of handshake(a)) if (g.status === "gap" && !g.actionId) push(`Raise a corrective action: IT cannot meet the recovery need for ${g.service}`, "med");
  }

  for (const p of state.plans) {
    const can = planAllowed(p, actor);
    const title = `${p.id} ${p.title}`;
    const push = (what: string, sev: ContinuityTask["sev"] = "med", due?: string, overdue = false) => out.push({ id: p.id, title, what, due, overdue, sev: overdue ? "high" : sev, tab: "Business Continuity Plans", dept: p.dept });
    if (can.has("headApprove")) push("Sign off the continuity plan or send it back");
    if (can.has("approve")) push("Review and approve the continuity plan or send it back");
    if (p.stage === "Draft" && can.has("submit") && mineToPrepare(p)) push(p.returned ? "Correct the returned plan and send it again" : "Finish the continuity plan and send it for sign-off", p.returned ? "med" : "low");
    const rv = reviewOf(p, today);
    if (p.stage === "Approved" && (rv.overdue || rv.soon) && local(p.dept)) push("Carry out the yearly review of the continuity plan", "med", rv.due, rv.overdue);
  }

  for (const e of state.exercises) {
    const can = exerciseAllowed(e, actor);
    const title = `${e.id} ${e.type} of ${e.planId}`;
    const push = (what: string, sev: ContinuityTask["sev"] = "med", due?: string, overdue = false) => out.push({ id: e.id, title, what, due, overdue, sev: overdue ? "high" : sev, tab: "Testing & Exercises", dept: e.dept });
    if (e.status === "Scheduled" && can.has("record") && e.date <= addDays(today, 14) && (local(e.dept) || e.lead === actor.name || e.date < today)) push("Carry out the exercise and record the results", "med", e.date, e.date < today);
    if (e.status === "Carried out") {
      const open = e.findings.filter((f) => !f.actionId);
      if (open.length && can.has("findingAction")) push(`Raise a corrective action for ${plural(open.length, "finding")} without one`, "med", open.map((f) => f.due).sort()[0], open.some((f) => f.due < today));
      if (!open.length && can.has("close") && !(exerciseOutcome(e) === "Failed" && !e.findings.length)) push("Close the exercise: every finding has a corrective action", "low");
      if (!e.findings.length && exerciseOutcome(e) === "Failed" && can.has("addFinding")) push("Record what has to be fixed after the failed exercise", "high");
    }
  }
  for (const d of exercisesDue(state, today)) {
    if (!d.overdue || d.next || !(local(d.dept) || isSpecialist(actor))) continue;
    out.push({ id: d.planId, title: `${d.planId} ${d.title}`, what: "Schedule the yearly exercise of this plan", due: d.due, overdue: true, sev: "high", tab: "Testing & Exercises", dept: d.dept });
  }

  for (const i of state.invocations) {
    const can = invocationAllowed(i, actor);
    const title = `${i.id} ${i.title} invoked`;
    const push = (what: string, sev: ContinuityTask["sev"] = "med") => out.push({ id: i.id, title, what, overdue: false, sev, tab: "Plan Invocations", dept: i.dept });
    if (can.has("authorise")) push("Authorise the invocation of the plan", "high");
    if (can.has("standDown")) push("Tick off the recovery steps and stand down when the process is running again", "high");
    if (can.has("returnToNormal")) push("Record the return to normal working");
    const open = i.lessons.filter((l) => !l.actionId).length;
    if (open && can.has("lessonAction")) push(`Raise a corrective action for ${plural(open, "lesson")} without one`);
    if (!open && can.has("close")) push("Close the invocation");
  }

  const order = { high: 0, med: 1, low: 2 };
  return out.sort((x, y) => Number(y.overdue) - Number(x.overdue) || order[x.sev] - order[y.sev] || (x.due ?? "9999").localeCompare(y.due ?? "9999"));
};

/* ─────────────────────────── Shapes other modules read ─────────────────────────── */

const legacyStatus = (stage: ContinuityStage, empty: boolean) => (stage === "Approved" ? "Approved" : stage === "Draft" ? (empty ? "Not Started" : "Draft") : "Under Review");

/** Flat process rows in the shape the dashboards, reports and the linkage checks read. */
export const toBiaRows = (analyses: ImpactAnalysis[]): BiaRow[] =>
  analyses.flatMap((a) => {
    const content = analysisInForce(a) ?? a;
    const status = analysisInForce(a) ? "Approved" : legacyStatus(a.stage, !a.processes.length);
    return content.processes.map((p) => ({
      id: processId(a.id, p.no), docId: a.id, dept: a.dept, process: p.title, owner: p.owner, mtpd: calcMTPD(p.impacts) ?? 0, rto: effectiveRto(p) ?? 0, rpo: hoursText(p.rpo),
      critical: effectiveCriticality(p) === "Critical", status, gap: p.gap ?? null, deps: [], impacts: p.impacts,
    }));
  });

/** Enterprise risks linked to a process in an analysis (process id → risk id). */
export const toRiskLinks = (analyses: ImpactAnalysis[]): { processId: string; riskId: string }[] =>
  analyses.flatMap((a) => a.risks.flatMap((r) => {
    const p = (analysisInForce(a) ?? a).processes.find((x) => x.title === r.process);
    return p && r.erm ? [{ processId: processId(a.id, p.no), riskId: r.erm }] : [];
  }));

/** Analyses in the older document shape some modules still read. */
export const toBiaDocuments = (analyses: ImpactAnalysis[]): BiaDocument[] =>
  analyses.map((a) => {
    const at = ["Draft", "With Department Head", "With Risk Specialist", "Approved"].indexOf(a.stage);
    const last = a.versions[a.versions.length - 1];
    return {
      id: a.id, status: legacyStatus(a.stage, !a.processes.length), version: String(a.version),
      control: {
        division: a.division, department: a.dept, champion: a.preparedBy, owner: "Risk Specialist", reviewer: "Risk Specialist", approver: last?.approvedBy ?? "—", approverTitle: last ? "Risk Specialist" : "—",
        created: a.createdAt, reviewed: last?.approvedAt ?? "—", nextReview: a.nextReview ?? "—", nature: a.nature,
      },
      workflow: [
        { stage: "Prepared by the Champion", who: a.preparedBy, done: at > 0, date: a.submittedAt ? date(a.submittedAt) : null },
        { stage: "Signed off by the Department Head", who: a.headApprovedBy ?? `Head of ${a.dept}`, done: at > 1, date: a.headApprovedAt ? date(a.headApprovedAt) : null },
        { stage: "Reviewed by the Risk Specialist", who: "Risk Specialist", done: at > 2, date: at > 2 ? last?.approvedAt ?? null : null },
        { stage: "Approved", who: last?.approvedBy ?? "—", done: at > 2, date: at > 2 ? last?.approvedAt ?? null : null },
      ],
      processes: a.processes.map((p) => ({
        no: p.no, dept: a.dept, title: p.title, desc: p.desc, bau: p.frequency, location: p.location, frequency: p.frequency, hours: p.hours, peak: p.peak, personnel: p.personnel,
        impacts: p.impacts, mtpd: calcMTPD(p.impacts), rto: effectiveRto(p), justification: p.justification,
      })),
      itDeps: a.itDeps.map((d) => ({ no: d.no, name: d.name, desc: d.desc, managedBy: d.managedBy, poc: d.poc, email: "", bizRPO: hoursText(d.needRpo), appRPO: hoursText(d.canRpo), criticality: d.criticality, appRTO: hoursText(d.canRto) })),
      resDeps: a.resDeps,
      risks: a.risks.map((r) => ({ title: r.title, desc: r.desc, erm: r.erm })),
    };
  });

/** Plans in the older shape the dashboard and the linkage checks read. */
export const toBcps = (s: Pick<ContinuityState, "plans" | "exercises">): Bcp[] =>
  s.plans.map((p) => {
    const content = planInForce(p) ?? p;
    const done = s.exercises.filter((e) => e.planId === p.id && e.carriedOutOn).sort((x, y) => (x.carriedOutOn as string).localeCompare(y.carriedOutOn as string));
    const last = done[done.length - 1];
    const next = s.exercises.filter((e) => e.planId === p.id && e.status === "Scheduled").map((e) => e.date).sort()[0];
    return {
      id: p.id, dept: p.dept, process: content.title, bia: p.analysisId, invoker: content.invokers.join(" · ") || "—", team: content.team,
      status: planInForce(p) ? "Approved" : legacyStatus(p.stage, false), stageIndex: ["Draft", "With Department Head", "With Risk Specialist", "Approved"].indexOf(planInForce(p) ? "Approved" : p.stage),
      lastTest: last?.carriedOutOn ?? null, nextTest: next ?? (last?.carriedOutOn ? addMonths(last.carriedOutOn, EXERCISE_MONTHS) : null), testResult: last ? exerciseOutcome(last) ?? "—" : "—",
      scenarios: content.scenarios, covers: content.covers,
    };
  });
