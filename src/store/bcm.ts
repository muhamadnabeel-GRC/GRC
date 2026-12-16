/**
 * Business continuity records: impact analyses, continuity plans, exercises
 * and plan invocations.
 *
 * Kept apart from the main store so these records have their own saved copy.
 * Every action applies a rule from lib/continuity as the person chosen in the
 * header, saves the result and writes a line to the Activity Log. When a rule
 * refuses, nothing changes and the reason is returned for the screen to show.
 * Corrective actions and enterprise risks are created in the main store.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { SEED_ANALYSES, SEED_EXERCISES, SEED_INVOCATIONS, SEED_PLANS } from "@/data/bia";
import {
  analysisApply, exerciseApply, exerciseObjectives, exerciseOutcome, handshake, invocationApply, linkedRiskIds, newAnalysis, newExercise, newInvocation, newPlan, planApply, planRto,
  type AnalysisCommand, type AnalysisResult, type ContinuityState, type ExerciseCommand, type ExerciseResult, type InvocationCommand, type InvocationResult, type PlanCommand, type PlanResult,
} from "@/lib/continuity";
import { nextActionId, useGrc } from "@/store/grc";
import type { ActionPriority, ChangeEntry, ExerciseType, ImpactAnalysis } from "@/types/domain";

export interface Outcome {
  ok: boolean;
  error?: string;
  /** The record created by the step: an analysis, plan, exercise or invocation, a corrective action, or an enterprise risk. */
  id?: string;
}

export interface ActionInput {
  owner: string;
  target: string;
  priority: ActionPriority;
}

interface BcmState extends ContinuityState {
  /** Start a department's impact analysis as a draft. */
  startAnalysis: (input: { dept: string; division?: string; nature?: string }) => Outcome;
  /** Carry a renamed division onto the impact analyses that name it. */
  renameDivision: (from: string, to: string) => void;
  /** Apply a workflow step or an edit to an impact analysis as the current user. */
  analysisCommand: (id: string, cmd: AnalysisCommand) => AnalysisResult;
  /** Raise a corrective action for a business–IT recovery gap and record it on the gap, so it is raised once only. */
  raiseItGapAction: (analysisId: string, no: number, input: ActionInput) => Outcome;
  /** Send a continuity risk to Enterprise Risk as a draft. It joins the register only after the normal approval. */
  promoteRisk: (analysisId: string, riskId: string, section: string) => Outcome;
  startPlan: (input: { dept: string; analysisId: string; title: string; covers: string[]; riskId?: string | null }) => Outcome;
  planCommand: (id: string, cmd: PlanCommand) => PlanResult;
  /** Record that a plan was invoked. */
  invokePlan: (planId: string, input: { level: 2 | 3; reason: string; startedAt: string }) => Outcome;
  invocationCommand: (id: string, cmd: InvocationCommand) => InvocationResult;
  raiseLessonAction: (invocationId: string, lessonId: string, priority: ActionPriority) => Outcome;
  scheduleExercise: (input: { planId: string; type: ExerciseType; scope: string; date: string; lead: string; capacityTarget?: number }) => Outcome;
  /** Apply a step to an exercise. Recording a failed exercise asks for a review of the enterprise risks linked to the plan. */
  exerciseCommand: (id: string, cmd: ExerciseCommand) => ExerciseResult;
  raiseFindingAction: (exerciseId: string, findingId: string, priority: ActionPriority) => Outcome;
  resetDemo: () => void;
}

const initial = (): ContinuityState => ({ analyses: SEED_ANALYSES, plans: SEED_PLANS, exercises: SEED_EXERCISES, invocations: SEED_INVOCATIONS });

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const actor = () => useGrc.getState().user;
const MODULE = "Business Continuity";
const log = (e: { action: string; object: string; category: string; detail: string; dept: string }) => useGrc.getState().log({ ...e, module: MODULE });
const gone = (what: string) => ({ ok: false as const, error: `That ${what} no longer exists.` });
const lastOf = (h: ChangeEntry[]) => h[h.length - 1];
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const detailOf = (e: ChangeEntry): string =>
  [e.action, e.from && e.to ? `${e.from} → ${e.to}` : "", (e.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; "), e.reason ? `Reason: ${e.reason}` : ""].filter(Boolean).join(". ");
const verb = (e: ChangeEntry) => e.action.split(/[.:;]/)[0].toLowerCase();
const categoryOf = (cmd: string): string =>
  ["headApprove", "approve", "sendBack", "authorise", "close"].includes(cmd) ? "Approval"
    : cmd === "submit" ? "Submission"
    : cmd === "override" || cmd === "clearOverride" ? "Override"
    : ["record", "reschedule", "cancel", "addFinding", "findingAction", "tickStep", "standDown", "returnToNormal", "addLesson", "lessonAction"].includes(cmd) ? "Exercise"
    : "Assessment";

/** Gives saved copies of the sample analyses the process links of the samples, where they have none of their own. */
const adoptSampleLinks = (saved: ImpactAnalysis[]): ImpactAnalysis[] => {
  const samples = initial().analyses;
  return saved.map((a) => {
    const sample = samples.find((x) => x.id === a.id);
    if (!sample) return a;
    const content = <C extends { itDeps: ImpactAnalysis["itDeps"]; resDeps: ImpactAnalysis["resDeps"] }>(c: C): C => ({
      ...c,
      itDeps: (c.itDeps ?? []).map((d) => { const m = sample.itDeps.find((t) => t.no === d.no && t.name === d.name); return m && !d.uses ? { ...d, uses: m.uses, workaround: d.workaround ?? m.workaround } : d; }),
      resDeps: (c.resDeps ?? []).map((d) => { const m = sample.resDeps.find((t) => t.no === d.no && t.desc === d.desc); return m && !d.uses ? { ...d, uses: m.uses, staged: d.staged ?? m.staged } : d; }),
    });
    return { ...content(a), inForce: a.inForce ? content(a.inForce) : a.inForce };
  });
};

export const useBcm = create<BcmState>()(
  persist(
    (set, get) => ({
      ...initial(),

      startAnalysis: (input) => {
        const res = newAnalysis(input, get().analyses, actor(), { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ analyses: [...s.analyses, res.analysis] }));
        log({ action: "started impact analysis", object: res.analysis.id, category: "Record created", dept: res.analysis.dept, detail: `Impact analysis started for ${res.analysis.dept}` });
        return { ok: true, id: res.analysis.id };
      },
      renameDivision: (from, to) => set((s) => ({ analyses: s.analyses.map((a) => (a.division === from ? { ...a, division: to } : a)) })),
      analysisCommand: (id, cmd) => {
        const a = get().analyses.find((x) => x.id === id);
        if (!a) return gone("impact analysis");
        const res = analysisApply(a, cmd, actor(), { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ analyses: s.analyses.map((x) => (x.id === id ? res.analysis : x)) }));
        const last = lastOf(res.analysis.history);
        log({ action: verb(last), object: id, category: categoryOf(cmd.type), dept: a.dept, detail: detailOf(last) });
        return res;
      },
      raiseItGapAction: (analysisId, no, input) => {
        const a = get().analyses.find((x) => x.id === analysisId);
        const row = a ? handshake(a).find((x) => x.no === no) : undefined;
        if (!a || !row) return gone("IT service");
        if (!input.owner.trim() || !input.target) return { ok: false, error: "Give the action an owner and a target date." };
        // Check the rule first, so no action is raised when the gap cannot take one.
        const wanted = nextActionId(useGrc.getState().actions);
        const dry = analysisApply(a, { type: "gapAction", no, actionId: wanted }, actor(), { now: nowLocal() });
        if (!dry.ok) return dry;
        const action = useGrc.getState().addAction({
          id: wanted, source: "Business–IT recovery gap", desc: `${row.service} (${a.dept} impact analysis ${a.id}): ${row.lines.join(" ")}`, risk: null,
          owner: input.owner.trim(), target: input.target, priority: input.priority, status: "Open", clause: "ISO 22301 · 8.2.2", dept: a.dept,
        });
        const res = get().analysisCommand(analysisId, { type: "gapAction", no, actionId: action.id });
        return res.ok ? { ok: true, id: action.id } : res;
      },
      promoteRisk: (analysisId, riskId, section) => {
        const a = get().analyses.find((x) => x.id === analysisId);
        const r = a?.risks.find((x) => x.id === riskId);
        if (!a || !r) return gone("continuity risk");
        if (!section.trim()) return { ok: false, error: "Choose the section of the department the risk belongs to." };
        const dry = analysisApply(a, { type: "linkRisk", riskId, erm: "ERM-000" }, actor(), { now: nowLocal() });
        if (!dry.ok) return dry;
        const risk = useGrc.getState().raiseRisk({
          title: r.title, cause: r.desc.trim() ? lowerFirst(r.desc.trim().replace(/\.$/, "")) : `of a weakness in recovering ${r.process}`, event: `a failure to recover ${r.process} within its recovery time objective`,
          impact: "a disruption longer than the organisation can tolerate", dept: a.dept, section, process: r.process, category: "Operational - Business Continuity",
          owner: r.owner || `Head of ${a.dept}`, tier: 2, source: `Business impact analysis ${a.id}`,
        });
        const res = get().analysisCommand(analysisId, { type: "linkRisk", riskId, erm: risk.id });
        return res.ok ? { ok: true, id: risk.id } : res;
      },

      startPlan: (input) => {
        const res = newPlan(input, get().plans, actor(), { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ plans: [...s.plans, res.plan] }));
        log({ action: "started continuity plan", object: res.plan.id, category: "Record created", dept: res.plan.dept, detail: `Plan started: ${res.plan.title}` });
        return { ok: true, id: res.plan.id };
      },
      planCommand: (id, cmd) => {
        const p = get().plans.find((x) => x.id === id);
        if (!p) return gone("plan");
        const res = planApply(p, cmd, actor(), { now: nowLocal(), rto: planRto(p, get().analyses) });
        if (!res.ok) return res;
        set((s) => ({ plans: s.plans.map((x) => (x.id === id ? res.plan : x)) }));
        const last = lastOf(res.plan.history);
        log({ action: verb(last), object: id, category: categoryOf(cmd.type), dept: p.dept, detail: detailOf(last) });
        return res;
      },

      invokePlan: (planId, input) => {
        const p = get().plans.find((x) => x.id === planId);
        if (!p) return gone("plan");
        const res = newInvocation(p, input, get().invocations, actor(), { now: nowLocal(), rto: planRto(p, get().analyses) });
        if (!res.ok) return res;
        set((s) => ({ invocations: [res.invocation, ...s.invocations] }));
        log({ action: "recorded plan invocation", object: res.invocation.id, category: "Alert", dept: p.dept, detail: `${p.id} ${res.invocation.title}, Level ${input.level}. ${detailOf(lastOf(res.invocation.history))}` });
        return { ok: true, id: res.invocation.id };
      },
      invocationCommand: (id, cmd) => {
        const i = get().invocations.find((x) => x.id === id);
        if (!i) return gone("invocation");
        const res = invocationApply(i, cmd, actor(), { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ invocations: s.invocations.map((x) => (x.id === id ? res.invocation : x)) }));
        const last = lastOf(res.invocation.history);
        log({ action: verb(last), object: id, category: categoryOf(cmd.type), dept: i.dept, detail: detailOf(last) });
        return res;
      },
      raiseLessonAction: (invocationId, lessonId, priority) => {
        const i = get().invocations.find((x) => x.id === invocationId);
        const l = i?.lessons.find((x) => x.id === lessonId);
        if (!i || !l) return gone("lesson");
        const wanted = nextActionId(useGrc.getState().actions);
        const dry = invocationApply(i, { type: "lessonAction", lessonId, actionId: wanted }, actor(), { now: nowLocal() });
        if (!dry.ok) return dry;
        const plan = get().plans.find((x) => x.id === i.planId);
        const action = useGrc.getState().addAction({
          id: wanted, source: "Plan invocation lesson", desc: `${l.text} (invocation ${i.id} of ${i.planId})`, risk: plan?.riskId ?? null,
          owner: l.owner, target: l.due, priority, status: "Open", clause: "ISO 22301 · 10.1", dept: i.dept,
        });
        const res = get().invocationCommand(invocationId, { type: "lessonAction", lessonId, actionId: action.id });
        return res.ok ? { ok: true, id: action.id } : res;
      },

      scheduleExercise: (input) => {
        const plan = get().plans.find((x) => x.id === input.planId);
        const res = newExercise(input, plan, get().exercises, actor(), { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ exercises: [res.exercise, ...s.exercises] }));
        log({ action: "scheduled exercise", object: res.exercise.id, category: "Exercise", dept: res.exercise.dept, detail: `${input.type} of ${input.planId} on ${input.date}, led by ${res.exercise.lead}` });
        return { ok: true, id: res.exercise.id };
      },
      exerciseCommand: (id, cmd) => {
        const e = get().exercises.find((x) => x.id === id);
        if (!e) return gone("exercise");
        const plan = get().plans.find((x) => x.id === e.planId);
        const ctx = cmd.type === "record" && plan
          ? { now: nowLocal(), objectives: exerciseObjectives(plan, get().analyses), linkedRisks: linkedRiskIds(plan, get().analyses).filter((rid) => useGrc.getState().risks.some((r) => r.id === rid)) }
          : { now: nowLocal() };
        const res = exerciseApply(e, cmd, actor(), ctx);
        if (!res.ok) return res;
        set((s) => ({ exercises: s.exercises.map((x) => (x.id === id ? res.exercise : x)) }));
        const last = lastOf(res.exercise.history);
        log({ action: verb(last), object: id, category: categoryOf(cmd.type), dept: e.dept, detail: detailOf(last) });
        // A failed exercise makes the linked enterprise risks due for review now.
        if (cmd.type === "record" && exerciseOutcome(res.exercise) === "Failed")
          for (const rid of res.exercise.riskFlagged ?? []) useGrc.getState().flagRiskReview(rid, `Exercise ${id} failed: check the assessment`, id);
        return res;
      },
      raiseFindingAction: (exerciseId, findingId, priority) => {
        const e = get().exercises.find((x) => x.id === exerciseId);
        const f = e?.findings.find((x) => x.id === findingId);
        if (!e || !f) return gone("finding");
        const wanted = nextActionId(useGrc.getState().actions);
        const dry = exerciseApply(e, { type: "findingAction", findingId, actionId: wanted }, actor(), { now: nowLocal() });
        if (!dry.ok) return dry;
        const plan = get().plans.find((x) => x.id === e.planId);
        const action = useGrc.getState().addAction({
          id: wanted, source: "Exercise finding", desc: `${f.text} (exercise ${e.id} of ${e.planId})`, risk: plan?.riskId ?? null,
          owner: f.owner, target: f.due, priority, status: "Open", clause: "ISO 22301 · 8.5", dept: e.dept,
        });
        const res = get().exerciseCommand(exerciseId, { type: "findingAction", findingId, actionId: action.id });
        return res.ok ? { ok: true, id: action.id } : res;
      },

      resetDemo: () => set(initial()),
    }),
    {
      name: "keystone-bcm-v1",
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // Version 1 ties IT services and resources to the processes that use them. Saved sample analyses take the sample links.
      migrate: (state, from) => {
        const s = state as Partial<BcmState>;
        return from < 1 && s?.analyses ? { ...s, analyses: adoptSampleLinks(s.analyses) } : s;
      },
      partialize: (s) => ({ analyses: s.analyses, plans: s.plans, exercises: s.exercises, invocations: s.invocations }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);
