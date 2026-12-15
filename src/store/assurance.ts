/**
 * Assurance records: the assessment of each compliance requirement, the
 * governance calendar, the decisions log and the management reviews.
 *
 * Kept apart from the main store so these records have their own saved copy.
 * Every action applies a rule from lib/assurance as the person chosen in the
 * header, saves the result and writes a line to the Activity Log. When a rule
 * refuses, nothing changes and the reason is returned for the screen to show.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { STANDARDS } from "@/data/constants";
import {
  addCycle as addCycleRule, addDecision as addDecisionRule, amendReview as amendReviewRule, assessClause, correctHeld as correctHeldRule, cycleFor, doneWord, isMeeting, kindNoun, nextRef, programmeFor,
  raiseDecisionAction as raiseDecisionActionRule, raiseGapAction as raiseGapActionRule, recordHeld as recordHeldRule, recordReview as recordReviewRule,
  rescheduleEvent as rescheduleEventRule, scheduleEvent as scheduleEventRule, updateDecision as updateDecisionRule,
  type ActionInput, type AssessInput, type DecisionInput, type DecisionPatch, type EventInput, type HeldInput, type ReviewInput,
} from "@/lib/assurance";
import { clauseKey, withAssessments } from "@/lib/compliance";
import { nextActionId, useGrc } from "@/store/grc";
import type { ChangeEntry, ClauseAssessment, GovDecision, GovEvent, ManagementReview, Standard } from "@/types/domain";

export interface Outcome {
  ok: boolean;
  error?: string;
  /** The record created, when the step created one (a corrective action, a calendar item, a decision, a review). */
  id?: string;
}

/* ─────────────────────────── Sample records the demonstration opens with ─────────────────────────── */

const sampleLine = (at: string, by: string, role: string, action: string): ChangeEntry => ({ at, by, role, action: `${action} (sample record)` });
const SPECIALIST = "Amira Hassan", SPECIALIST_ROLE = "GRC Director";

const SAMPLE_HELD: Record<string, { date: string; attendees: string; decisions: string }> = {
  "Programme indicators, first quarter": { date: "2026-03-31", attendees: "", decisions: "First-quarter indicators sent to the Risk Committee." },
  "Risk Specialist meets the Champions, first half": { date: "2026-05-20", attendees: "Amira Hassan, Sara Lin, Jin Park and the department Champions", decisions: "Champions to refresh their department registers before the first-half report." },
  "Champions report to the Risk Specialist, first half": { date: "2026-05-29", attendees: "", decisions: "All department reports received." },
  "Risk Committee meeting, first half": { date: "2026-06-15", attendees: "Risk Committee Chair, committee members, Amira Hassan (Risk Specialist)", decisions: "Position against risk appetite to be reported at every meeting. The continuity exercise programme for the coming year to be scheduled." },
  "Programme indicators, second quarter": { date: "2026-06-30", attendees: "", decisions: "Second-quarter indicators sent to the Risk Committee." },
  "Programme indicators, third quarter": { date: "2026-09-30", attendees: "", decisions: "Third-quarter indicators sent to the Risk Committee." },
  "Risk Specialist meets the Champions, second half": { date: "2026-11-18", attendees: "Amira Hassan and the department Champions", decisions: "Second-half reports to follow the same format as the first half." },
  "Champions report to the Risk Specialist, second half": { date: "2026-11-30", attendees: "", decisions: "All department reports received." },
};

/** What was recorded for the activities of the 2026 programme plan. */
const SAMPLE_DONE: Record<string, { date: string; attendees: string; decisions: string }> = {
  "Annual programme plan approved": { date: "2026-01-19", attendees: "", decisions: "Plan for 2026 approved by the Risk Committee Chair." },
  "Management review of the three systems": { date: "2026-01-27", attendees: "Senior management, Amira Hassan (Risk Specialist)", decisions: "Priorities for 2026 confirmed: impact analyses for every department, and a recovery test for the critical IT services." },
  "Awareness session for the leadership team": { date: "2026-02-05", attendees: "Department Heads and division directors", decisions: "Each Department Head to name a Champion and a backup." },
  "Champions and their backups confirmed for the year": { date: "2026-02-16", attendees: "", decisions: "Champions confirmed for every department. Two backups still to be named." },
  "Training session for Champions": { date: "2026-02-24", attendees: "Amira Hassan and the department Champions", decisions: "Online quiz assigned to everyone who attended." },
  "Department risk registers reviewed": { date: "2026-03-18", attendees: "", decisions: "All seven department registers reviewed with their Champions." },
  "Impact analyses reviewed and consolidated": { date: "2026-04-02", attendees: "", decisions: "Analyses in hand for four departments. The remaining three are scheduled." },
  "Service-level review with critical suppliers": { date: "2026-04-15", attendees: "", decisions: "Recovery commitments confirmed with the hosting and printing suppliers." },
  "Evacuation drill": { date: "2026-04-22", attendees: "", decisions: "Building cleared in under seven minutes. Two assembly-point signs to be replaced." },
  "Internal audit of the management systems": { date: "2026-05-14", attendees: "", decisions: "Three findings raised as corrective actions." },
  "Emerging risks update": { date: "2026-07-15", attendees: "", decisions: "Use of public AI tools added to the watch list." },
  "IT recovery test": { date: "2026-09-15", attendees: "", decisions: "Recovery objectives met for the services tested." },
  "Awareness campaign for all staff": { date: "2026-09-30", attendees: "All staff, by email and intranet", decisions: "Campaign on reporting incidents and near misses." },
  "Policies and framework reviewed": { date: "2026-10-12", attendees: "", decisions: "Framework confirmed with no change to the appetite limit." },
  "External audit": { date: "2026-10-27", attendees: "", decisions: "No major nonconformity. One observation on exercise records." },
  "Follow-up of mitigation plans": { date: "2026-11-10", attendees: "", decisions: "Overdue actions escalated to their Department Heads." },
};

const sampleCalendar = (): GovEvent[] =>
  [...cycleFor(2026), ...programmeFor(2026)].map((c, i) => {
    const h = SAMPLE_HELD[c.title] ?? SAMPLE_DONE[c.title];
    const history = [sampleLine("2026-01-05T09:00", SPECIALIST, SPECIALIST_ROLE, isMeeting(c.kind) || !SAMPLE_DONE[c.title] ? "Added with the 2026 cycle" : "Added with the 2026 programme plan")];
    if (h) history.push(sampleLine(`${h.date}T16:00`, SPECIALIST, SPECIALIST_ROLE, `${kindNoun(c.kind)[0].toUpperCase()}${kindNoun(c.kind).slice(1)} recorded as ${doneWord(c.kind).toLowerCase()}`));
    return { id: `GC-${String(i + 1).padStart(3, "0")}`, ...c, sample: true, history, ...(h ? { held: { ...h, recordedBy: SPECIALIST, recordedAt: `${h.date}T16:00` } } : {}) };
  });

const sampleDecisions = (): GovDecision[] => [
  { id: "DEC-003", date: "2026-06-15", decision: "Report the position against risk appetite at every Risk Committee meeting.", owner: "Amira Hassan", due: "2026-12-10", linked: "Risk Committee meeting, first half", status: "In progress", sample: true, history: [sampleLine("2026-06-15T16:00", SPECIALIST, SPECIALIST_ROLE, "Decision recorded")] },
  { id: "DEC-002", date: "2026-06-15", decision: "Schedule and document the continuity exercise programme for the coming year.", owner: "Lena Kovac", due: "2026-09-30", linked: "ISO 22301:2019 · 8.5", status: "Open", sample: true, history: [sampleLine("2026-06-15T16:00", SPECIALIST, SPECIALIST_ROLE, "Decision recorded")] },
  { id: "DEC-001", date: "2026-05-20", decision: "Champions refresh their department risk registers before the first-half report.", owner: "Sara Lin", due: "2026-05-31", linked: "Champions meeting, first half", status: "Completed", sample: true, history: [sampleLine("2026-05-20T15:00", SPECIALIST, SPECIALIST_ROLE, "Decision recorded"), sampleLine("2026-05-29T12:00", SPECIALIST, SPECIALIST_ROLE, "Decision completed")] },
];

const sampleReviews = (): ManagementReview[] => [
  {
    id: "MR-001", date: "2026-06-15", period: "January to June 2026", recordedBy: SPECIALIST, sample: true,
    inputs: "Actions from the previous review. The risk profile and the number of risks above appetite. Incidents reported in the period. Compliance results for the four standards. Results of continuity exercises. Open and overdue corrective actions.",
    outputs: "Appetite position to be reported at every committee meeting. The continuity exercise programme for the coming year to be scheduled. No change to the risk appetite limit.",
    history: [sampleLine("2026-06-15T16:30", SPECIALIST, SPECIALIST_ROLE, "Management review recorded")],
  },
];

/** The one gap that already has a corrective action in the sample data. */
const sampleAssessments = (): Record<string, ClauseAssessment> => ({
  [clauseKey("iso22301", "8.5")]: {
    standardId: "iso22301", ref: "8.5", status: "Not met", evidenceRef: "", note: "No exercise programme is scheduled for the coming year.", assessedBy: SPECIALIST, assessedAt: "2026-08-17T12:30",
    nextReview: "2027-01-31", actionId: "CA-028", sample: true,
    history: [sampleLine("2026-08-17T12:30", SPECIALIST, SPECIALIST_ROLE, "Requirement assessed as not met"), sampleLine("2026-08-17T13:00", SPECIALIST, SPECIALIST_ROLE, "Corrective action CA-028 raised for this gap")],
  },
});

const initial = () => ({ assessments: sampleAssessments(), calendar: sampleCalendar(), decisions: sampleDecisions(), reviews: sampleReviews() });

/* ─────────────────────────── Store ─────────────────────────── */

interface AssuranceState {
  /** Assessments by requirement, keyed with `clauseKey(standardId, ref)`. */
  assessments: Record<string, ClauseAssessment>;
  calendar: GovEvent[];
  decisions: GovDecision[];
  reviews: ManagementReview[];

  assess: (standardId: string, ref: string, input: AssessInput) => Outcome;
  /** Raises the corrective action for a gap and remembers it on the requirement. */
  raiseGapAction: (standardId: string, ref: string, input: ActionInput) => Outcome;
  scheduleEvent: (input: EventInput) => Outcome;
  addCycle: (year: number) => Outcome;
  rescheduleEvent: (id: string, due: string, reason: string) => Outcome;
  recordHeld: (id: string, input: HeldInput) => Outcome;
  correctHeld: (id: string, input: HeldInput, reason: string) => Outcome;
  addDecision: (input: DecisionInput) => Outcome;
  updateDecision: (id: string, patch: DecisionPatch, reason: string) => Outcome;
  raiseDecisionAction: (id: string, input: ActionInput) => Outcome;
  recordReview: (input: ReviewInput) => Outcome;
  amendReview: (id: string, input: ReviewInput, reason: string) => Outcome;
  resetDemo: () => void;
}

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const actor = () => useGrc.getState().user;
const log = (e: Parameters<ReturnType<typeof useGrc.getState>["log"]>[0]) => useGrc.getState().log(e);
const gone = (what: string): Outcome => ({ ok: false, error: `That ${what} no longer exists.` });
const lastOf = (h: ChangeEntry[]) => h[h.length - 1];
const detailOf = (e: ChangeEntry): string =>
  [e.from && e.to ? `${e.from} → ${e.to}` : "", (e.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; "), e.reason ? `Reason: ${e.reason}` : ""].filter(Boolean).join(". ");
const statusOfAction = (id: string | undefined): string | undefined => (id ? useGrc.getState().actions.find((x) => x.id === id)?.status : undefined);

const findClause = (standardId: string, ref: string) => {
  const standard = STANDARDS.find((s) => s.id === standardId);
  const clause = standard?.clauses.find((c) => c.ref === ref);
  return standard && clause ? { standard, clause } : null;
};

export const useAssurance = create<AssuranceState>()(
  persist(
    (set, get) => ({
      ...initial(),

      assess: (standardId, ref, input) => {
        const found = findClause(standardId, ref);
        if (!found) return gone("requirement");
        const key = clauseKey(standardId, ref);
        const res = assessClause(standardId, found.clause, get().assessments[key], input, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ assessments: { ...s.assessments, [key]: res.assessment } }));
        const last = lastOf(res.assessment.history);
        log({ action: "assessed", object: `${found.standard.name} · ${ref}`, module: "Compliance Mapping", category: "Assessment", dept: "GRC", detail: [`${found.clause.req}: ${res.assessment.status}`, detailOf(last)].filter(Boolean).join(". ") });
        return { ok: true };
      },
      raiseGapAction: (standardId, ref, input) => {
        const found = findClause(standardId, ref);
        if (!found) return gone("requirement");
        const key = clauseKey(standardId, ref);
        const current = get().assessments[key];
        const id = nextActionId(useGrc.getState().actions);
        const res = raiseGapActionRule(found.standard, found.clause, current, statusOfAction(current?.actionId), input, id, actor(), nowLocal());
        if (!res.ok) return res;
        // The action register logs the new action itself; this line records which requirement it belongs to.
        const saved = useGrc.getState().addAction(res.action)?.id ?? id;
        set((s) => ({ assessments: { ...s.assessments, [key]: { ...res.assessment, actionId: saved } } }));
        log({ action: "linked a corrective action to", object: res.action.clause, module: "Compliance Mapping", category: "Corrective action", dept: "GRC", detail: `${saved} raised for the gap in "${found.clause.req}". Owner ${res.action.owner}, target ${res.action.target}.` });
        return { ok: true, id: saved };
      },

      scheduleEvent: (input) => {
        const id = nextRef("GC", get().calendar.map((e) => e.id));
        const res = scheduleEventRule(input, id, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ calendar: [...s.calendar, res.event] }));
        log({ action: "added to the governance calendar", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `${res.event.title}, due ${res.event.due}` });
        return { ok: true, id };
      },
      addCycle: (year) => {
        const res = addCycleRule(year, get().calendar, actor(), nowLocal(), [...cycleFor(year), ...programmeFor(year)]);
        if (!res.ok) return res;
        set((s) => ({ calendar: [...s.calendar, ...res.events] }));
        log({ action: "added to the governance calendar", object: `${year} cycle`, module: "Governance", category: "Governance", dept: "GRC", detail: `${res.events.length} items added for ${year}` });
        return { ok: true };
      },
      rescheduleEvent: (id, due, reason) => {
        const e = get().calendar.find((x) => x.id === id);
        if (!e) return gone("calendar item");
        const res = rescheduleEventRule(e, due, reason, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ calendar: s.calendar.map((x) => (x.id === id ? res.event : x)) }));
        log({ action: "moved the due date of", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `${e.title}. ${detailOf(lastOf(res.event.history))}` });
        return { ok: true };
      },
      recordHeld: (id, input) => {
        const e = get().calendar.find((x) => x.id === id);
        if (!e) return gone("calendar item");
        const res = recordHeldRule(e, input, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ calendar: s.calendar.map((x) => (x.id === id ? res.event : x)) }));
        log({ action: `recorded as ${doneWord(e.kind).toLowerCase()}`, object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `${e.title}, ${input.date}${input.decisions.trim() ? `. ${input.decisions.trim()}` : ""}` });
        return { ok: true };
      },
      correctHeld: (id, input, reason) => {
        const e = get().calendar.find((x) => x.id === id);
        if (!e) return gone("calendar item");
        const res = correctHeldRule(e, input, reason, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ calendar: s.calendar.map((x) => (x.id === id ? res.event : x)) }));
        log({ action: "corrected the record of", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `${e.title}. ${detailOf(lastOf(res.event.history))}` });
        return { ok: true };
      },

      addDecision: (input) => {
        const id = nextRef("DEC", get().decisions.map((d) => d.id));
        const res = addDecisionRule(input, id, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ decisions: [res.decision, ...s.decisions] }));
        log({ action: "recorded decision", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `${res.decision.decision} Owner ${res.decision.owner}, due ${res.decision.due}.` });
        return { ok: true, id };
      },
      updateDecision: (id, patch, reason) => {
        const d = get().decisions.find((x) => x.id === id);
        if (!d) return gone("decision");
        const res = updateDecisionRule(d, patch, reason, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ decisions: s.decisions.map((x) => (x.id === id ? res.decision : x)) }));
        const last = lastOf(res.decision.history);
        log({ action: last.action.toLowerCase(), object: id, module: "Governance", category: "Governance", dept: "GRC", detail: [d.decision, detailOf(last)].filter(Boolean).join(" ") });
        return { ok: true };
      },
      raiseDecisionAction: (id, input) => {
        const d = get().decisions.find((x) => x.id === id);
        if (!d) return gone("decision");
        const actionId = nextActionId(useGrc.getState().actions);
        const res = raiseDecisionActionRule(d, statusOfAction(d.actionId), input, actionId, actor(), nowLocal());
        if (!res.ok) return res;
        const saved = useGrc.getState().addAction(res.action)?.id ?? actionId;
        set((s) => ({ decisions: s.decisions.map((x) => (x.id === id ? { ...res.decision, actionId: saved } : x)) }));
        log({ action: "linked a corrective action to", object: id, module: "Governance", category: "Corrective action", dept: "GRC", detail: `${saved} raised to follow the decision up. Owner ${res.action.owner}, target ${res.action.target}.` });
        return { ok: true, id: saved };
      },

      recordReview: (input) => {
        const id = nextRef("MR", get().reviews.map((r) => r.id));
        const res = recordReviewRule(input, id, get().reviews, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ reviews: [res.review, ...s.reviews] }));
        log({ action: "recorded management review", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: `Review of ${res.review.date}, covering ${res.review.period}` });
        return { ok: true, id };
      },
      amendReview: (id, input, reason) => {
        const r = get().reviews.find((x) => x.id === id);
        if (!r) return gone("review");
        const res = amendReviewRule(r, input, reason, get().reviews, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ reviews: s.reviews.map((x) => (x.id === id ? res.review : x)) }));
        log({ action: "amended management review", object: id, module: "Governance", category: "Governance", dept: "GRC", detail: detailOf(lastOf(res.review.history)) });
        return { ok: true };
      },

      resetDemo: () => set(initial()),
    }),
    {
      name: "keystone-assurance-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ assessments: s.assessments, calendar: s.calendar, decisions: s.decisions, reviews: s.reviews }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);

/** The standards with every assessment applied, for any figure that reports compliance. */
export const useAssessedStandards = (): Standard[] => {
  const assessments = useAssurance((s) => s.assessments);
  return useMemo(() => withAssessments(STANDARDS, assessments), [assessments]);
};
