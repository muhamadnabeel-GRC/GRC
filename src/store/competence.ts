/**
 * Champions and competence records: who holds each role, the training sessions,
 * the quiz assignments and the assessments.
 *
 * Kept apart from the main store so these records have their own saved copy.
 * Every action applies a rule from lib/competence as the person chosen in the
 * header, saves the result and writes a line to the Activity Log. When a rule
 * refuses, nothing changes and the reason is returned for the screen to show.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { QUIZ_BANK, sampleCompetence } from "@/data/competence";
import {
  apply, type AreaId, type AssessmentKind, type Attendance, type BackupMarker, type Command, type CompetenceState, type SessionType, type SlotKind, type Step,
} from "@/lib/competence";
import { useGrc } from "@/store/grc";

export interface Outcome {
  ok: boolean;
  error?: string;
  /** The record created, when the step created one (a person, a session, a quiz batch, an assessment). */
  id?: string;
}

export interface NominationInput {
  name: string;
  email: string;
  phone: string;
  /** Required when the nomination replaces someone */
  reason: string;
}

export interface SessionInput {
  title: string;
  date: string;
  kind: SessionType;
  areas: AreaId[];
  invited: string[];
}

export interface AssignInput {
  quizId: string;
  people: string[];
  due: string;
  sessionId?: string;
}

export interface AssessInput {
  kind: AssessmentKind;
  date: string;
  /** null for an area the Risk Specialist has not chosen yet */
  steps: Record<AreaId, Step | null>;
  note: string;
}

interface CompetenceStore extends CompetenceState {
  /** Applies any command as the person chosen in the header. The named actions below all go through it. */
  run: (command: Command) => Outcome;
  nominate: (dept: string, slot: SlotKind, input: NominationInput) => Outcome;
  confirmNomination: (dept: string, slot: SlotKind) => Outcome;
  declineNomination: (dept: string, slot: SlotKind, reason: string) => Outcome;
  markBackup: (dept: string, marker: BackupMarker, reason: string) => Outcome;
  changeContact: (personId: string, email: string, phone: string) => Outcome;
  scheduleSession: (input: SessionInput) => Outcome;
  /** Records who attended; a `reason` is needed when it corrects what was recorded before. */
  recordAttendance: (sessionId: string, marks: Record<string, Attendance>, reason?: string) => Outcome;
  assignQuiz: (input: AssignInput) => Outcome;
  /** Saves answers without sending them: the quiz becomes "In progress". */
  saveAnswers: (assignmentId: string, answers: (number | null)[]) => Outcome;
  /** Sends the answers: the quiz is completed and the score is fixed. */
  sendAnswers: (assignmentId: string, answers: (number | null)[]) => Outcome;
  reopenQuiz: (assignmentId: string, reason: string, due?: string) => Outcome;
  /** The Risk Specialist records a result on a person's behalf, as the number of correct answers. */
  recordQuizResult: (assignmentId: string, correct: number) => Outcome;
  recordAssessment: (personId: string, input: AssessInput) => Outcome;
  resetDemo: () => void;
}

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const records = (s: CompetenceState): CompetenceState => ({ people: s.people, roles: s.roles, sessions: s.sessions, quizzes: s.quizzes, assignments: s.assignments, assessments: s.assessments });

export const useCompetence = create<CompetenceStore>()(
  persist(
    (set, get) => ({
      ...sampleCompetence(),

      run: (command) => {
        const res = apply(records(get()), command, useGrc.getState().user, nowLocal());
        if (!res.ok) return res;
        set(res.state);
        // Saving answers again without sending them changes no status, so it is not worth a line of its own.
        if (res.log.action !== "saved answers for the quiz") useGrc.getState().log({ ...res.log, module: "Governance", dept: res.log.dept ?? "GRC" });
        return { ok: true, id: res.id };
      },

      nominate: (dept, slot, input) => get().run({ type: "nominate", dept, slot, ...input }),
      confirmNomination: (dept, slot) => get().run({ type: "confirm", dept, slot }),
      declineNomination: (dept, slot, reason) => get().run({ type: "decline", dept, slot, reason }),
      markBackup: (dept, marker, reason) => get().run({ type: "markBackup", dept, marker, reason }),
      changeContact: (personId, email, phone) => get().run({ type: "contact", personId, email, phone }),
      scheduleSession: (input) => get().run({ type: "schedule", ...input }),
      recordAttendance: (sessionId, marks, reason = "") => get().run({ type: "attendance", sessionId, marks, reason }),
      assignQuiz: (input) => get().run({ type: "assign", ...input }),
      saveAnswers: (assignmentId, answers) => get().run({ type: "saveAnswers", assignmentId, answers }),
      sendAnswers: (assignmentId, answers) => get().run({ type: "send", assignmentId, answers }),
      reopenQuiz: (assignmentId, reason, due) => get().run({ type: "reopen", assignmentId, reason, due }),
      recordQuizResult: (assignmentId, correct) => get().run({ type: "recordResult", assignmentId, correct }),
      recordAssessment: (personId, input) => get().run({ type: "assess", personId, ...input }),

      resetDemo: () => set(sampleCompetence()),
    }),
    {
      name: "keystone-competence-v1",
      storage: createJSONStorage(() => localStorage),
      // The quiz bank is part of the product, not a saved record: it is always read from the current version.
      partialize: (s) => ({ people: s.people, roles: s.roles, sessions: s.sessions, assignments: s.assignments, assessments: s.assessments }),
      merge: (saved, current) => ({ ...current, ...(saved as Partial<CompetenceState>), quizzes: QUIZ_BANK }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);

/** The records as one object, in the shape the rules in lib/competence read. */
export const useCompetenceRecords = (): CompetenceState => {
  const people = useCompetence((s) => s.people);
  const roles = useCompetence((s) => s.roles);
  const sessions = useCompetence((s) => s.sessions);
  const quizzes = useCompetence((s) => s.quizzes);
  const assignments = useCompetence((s) => s.assignments);
  const assessments = useCompetence((s) => s.assessments);
  return useMemo(() => ({ people, roles, sessions, quizzes, assignments, assessments }), [people, roles, sessions, quizzes, assignments, assessments]);
};
