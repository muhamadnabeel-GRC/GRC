/**
 * Champions and competence: who holds the Department Head, primary champion and
 * backup champion roles in each department, the training sessions they attend,
 * the quizzes they take, and the assessments the Risk Specialist records.
 *
 * Pure rules, no screen or storage code. Each command checks who is acting,
 * returns a plain-language reason when it refuses, and adds a dated line to the
 * history of the record it changes when it succeeds.
 */
import type { ChangeEntry, Role } from "@/types/domain";

export interface Actor {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

type Refused = { ok: false; error: string };
const no = (error: string): Refused => ({ ok: false, error });

/* ─────────────────────────── The competency guide ─────────────────────────── */

export type AreaId = "bia" | "ra" | "bcp" | "test";
/** The four competency areas, in the order they are always shown. */
export const AREAS: readonly { id: AreaId; label: string; short: string }[] = [
  { id: "bia", label: "Business impact analysis", short: "Impact analysis" },
  { id: "ra", label: "Risk assessment", short: "Risk assessment" },
  { id: "bcp", label: "Continuity planning", short: "Continuity planning" },
  { id: "test", label: "Testing and exercising", short: "Testing" },
];
export const AREA_IDS: readonly AreaId[] = AREAS.map((a) => a.id);
export const areaLabel = (id: AreaId): string => AREAS.find((a) => a.id === id)?.label ?? id;

/** A step on the indicator scale: 0 is the empty pie, 4 the full one. */
export type Step = 0 | 1 | 2 | 3 | 4;
export type Competency = "Basic" | "Intermediate" | "Advanced";
export type LevelName = "None" | "Low" | "Some" | "High" | "Expert";

export interface Indicator {
  step: Step;
  /** The number of the indicator in the guide, 1 to 5 */
  no: number;
  competency: Competency;
  level: LevelName;
  /** The score threshold in words */
  threshold: string;
}

export const INDICATORS: readonly Indicator[] = [
  { step: 0, no: 1, competency: "Basic", level: "None", threshold: "Below 20" },
  { step: 1, no: 2, competency: "Basic", level: "Low", threshold: "20 to below 40" },
  { step: 2, no: 3, competency: "Intermediate", level: "Some", threshold: "40 to below 70" },
  { step: 3, no: 4, competency: "Intermediate", level: "High", threshold: "70 to below 80" },
  { step: 4, no: 5, competency: "Advanced", level: "Expert", threshold: "100" },
];
export const indicatorOf = (step: Step): Indicator => INDICATORS[step];
export const isStep = (v: unknown): v is Step => v === 0 || v === 1 || v === 2 || v === 3 || v === 4;

/** The wording used wherever a score falls between 80 and 99. */
export const PENDING_LABEL = "Pending classification";
export const PENDING_NOTE =
  "The scale does not allocate a score from 80 up to, but not including, 100. Such a result is recorded as pending classification and the Risk Specialist assigns the level.";

/** What a score gives on the indicator scale: a step, or "pending classification" for 80 to 99. */
export type ScoreLevel = { pending: false; step: Step; competency: Competency; level: LevelName } | { pending: true };

/**
 * The step a score gives through the threshold table. A score from 80 up to but
 * not including 100 is not allocated by the scale: it comes back as pending
 * classification. Scores are read as 0 to 100; anything outside is brought to the nearest end.
 */
export const levelForScore = (score: number): ScoreLevel => {
  const s = Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;
  if (s >= 80 && s < 100) return { pending: true };
  const step: Step = s >= 100 ? 4 : s >= 70 ? 3 : s >= 40 ? 2 : s >= 20 ? 1 : 0;
  const i = INDICATORS[step];
  return { pending: false, step, competency: i.competency, level: i.level };
};

/** The same in words: "Some (Intermediate)" or "Pending classification". */
export const scoreLevelText = (l: ScoreLevel): string => (l.pending ? PENDING_LABEL : `${l.level} (${l.competency})`);

export const COMPETENCIES: readonly { competency: Competency; means: string; positions: string }[] = [
  {
    competency: "Basic",
    means: "Entry-level knowledge of risk and business continuity. Understanding is limited and the person needs guidance and supervision. They may know the basics but lack experience.",
    positions: "New joiners, existing staff",
  },
  {
    competency: "Intermediate",
    means: "Moderate knowledge and a strong understanding of the concepts. The person can do the tasks independently, guide and support others, and handle difficult situations and disruptions.",
    positions: "Subject matter experts, mid to senior levels, managers",
  },
  {
    competency: "Advanced",
    means: "Exceptional understanding; recognised as an expert. The person can give strategic direction and help decisions, and supervises and supports others in challenging circumstances.",
    positions: "Leadership, senior management, consultants and specialists",
  },
];

/** The competency each role is required to hold. */
export const REQUIRED_LEVELS: readonly { role: string; level: Competency }[] = [
  { role: "Director General", level: "Advanced" },
  { role: "Risk Committee", level: "Advanced" },
  { role: "Risk Specialist", level: "Advanced" },
  { role: "Department Head", level: "Intermediate" },
  { role: "Risk & Business Continuity Champion (primary and backup)", level: "Intermediate" },
  { role: "Recovery team", level: "Intermediate" },
  { role: "Internal audit", level: "Intermediate" },
  { role: "All staff", level: "Basic" },
];
/** Primary and backup champions are both required to be Intermediate. */
export const CHAMPION_REQUIRED: Competency = "Intermediate";

/** The two rules that decide a person's competency, as shown in the guide. */
export const GUIDE_RULES: readonly { title: string; text: string }[] = [
  {
    title: "The weakest area decides",
    text: "A person's overall competency is that of their weakest area in their latest assessment. Someone is Intermediate only when every one of the four areas is at least Intermediate. A person with no assessment is shown as not assessed.",
  },
  {
    title: "A quiz suggests, the Risk Specialist decides",
    text: "A quiz covers one area. Its score, the percentage of correct answers, gives a suggested step for that area through the threshold table. It does not change anyone's competency by itself: the Risk Specialist uses it when recording the post-training assessment.",
  },
];

const RANK: Record<Competency, number> = { Basic: 1, Intermediate: 2, Advanced: 3 };

/* ─────────────────────────── Records ─────────────────────────── */

export interface Person {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Nomination, confirmation, assessments and the end of a role */
  history: ChangeEntry[];
  sample?: boolean;
}

export type SlotKind = "primary" | "backup";
export const SLOT_LABEL: Record<SlotKind, string> = { primary: "Primary champion", backup: "Backup champion" };
const slotWords = (k: SlotKind) => SLOT_LABEL[k].toLowerCase();

export type BackupMarker = "To be nominated" | "Not available";
export const BACKUP_MARKERS: readonly BackupMarker[] = ["To be nominated", "Not available"];

export interface PendingNomination {
  personId: string;
  /** Who nominated, and when */
  by: string;
  at: string;
  reason?: string;
}

export interface RoleSlot {
  /** The confirmed holder */
  personId?: string;
  /** The date the holder was confirmed */
  since?: string;
  /** A nomination waiting for the Risk Specialist */
  pending?: PendingNomination;
  /** Backup only, when nobody holds the role */
  marker?: BackupMarker;
  markerReason?: string;
}

export interface DeptRoles {
  dept: string;
  primary: RoleSlot;
  backup: RoleSlot;
  history: ChangeEntry[];
  sample?: boolean;
}

export type SlotStatus = "Confirmed" | "Awaiting confirmation" | BackupMarker;
/** Where a role stands. A role nobody holds and nobody is nominated for is "To be nominated". */
export const slotStatus = (slot: RoleSlot): SlotStatus => (slot.personId ? "Confirmed" : slot.pending ? "Awaiting confirmation" : (slot.marker ?? "To be nominated"));

export type SessionType = "Classroom" | "Online";
export const SESSION_TYPES: readonly SessionType[] = ["Classroom", "Online"];
export type Attendance = "Invited" | "Attended" | "Did not attend";

export interface TrainingSession {
  id: string;
  title: string;
  date: string;
  type: SessionType;
  areas: AreaId[];
  /** The people invited, in the order they were chosen */
  invited: string[];
  attendance: Record<string, Attendance>;
  /** Set once the Risk Specialist has recorded who attended */
  recorded?: { by: string; at: string };
  history: ChangeEntry[];
  sample?: boolean;
}

export type SessionStatus = "Upcoming" | "Attendance to record" | "Attendance recorded";
export const sessionStatus = (s: Pick<TrainingSession, "date" | "recorded">, today: string): SessionStatus =>
  s.recorded ? "Attendance recorded" : s.date > today ? "Upcoming" : "Attendance to record";

export interface QuizQuestion {
  text: string;
  options: [string, string, string, string];
  /** Index of the right option, 0 to 3 */
  correct: number;
  /** One line shown after the quiz is sent */
  explanation: string;
}

export interface Quiz {
  id: string;
  area: AreaId;
  title: string;
  questions: QuizQuestion[];
}

export type QuizStatus = "Assigned" | "In progress" | "Completed";

export interface QuizAttempt {
  score: number;
  completedAt: string;
  recordedBy?: string;
}

/** One quiz given to one person. People assigned together share a `batchId`. */
export interface QuizAssignment {
  id: string;
  batchId: string;
  quizId: string;
  personId: string;
  due: string;
  sessionId?: string;
  assignedBy: string;
  assignedAt: string;
  status: QuizStatus;
  /** One entry per question: the option chosen, or null while unanswered */
  answers: (number | null)[];
  /** Percentage of correct answers, fixed once the quiz is completed */
  score?: number;
  completedAt?: string;
  /** Set when the Risk Specialist recorded the result on the person's behalf */
  recordedBy?: string;
  /** Earlier attempts, kept when a completed quiz is reopened */
  previous: QuizAttempt[];
  history: ChangeEntry[];
  sample?: boolean;
}

export type AssessmentKind = "Initial" | "Post-training";
export const ASSESSMENT_KINDS: readonly AssessmentKind[] = ["Initial", "Post-training"];

export interface Assessment {
  id: string;
  personId: string;
  kind: AssessmentKind;
  date: string;
  steps: Record<AreaId, Step>;
  note: string;
  by: string;
  /** When it was recorded, YYYY-MM-DDTHH:mm */
  at: string;
  sample?: boolean;
}

export interface CompetenceState {
  people: Person[];
  roles: DeptRoles[];
  sessions: TrainingSession[];
  /** The quiz bank */
  quizzes: Quiz[];
  assignments: QuizAssignment[];
  assessments: Assessment[];
}

/* ─────────────────────────── Small helpers ─────────────────────────── */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A date as people read it: 2026-12-02 becomes "2 Dec 2026". */
export const dayText = (date: string): string => {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : date;
};
const isDate = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const isEmail = (e: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const line = (a: Actor, now: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at: now, by: a.name, role: a.title, action, ...extra });
const list = (names: string[]): string => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Next free reference with a prefix: TS-001, TS-002, … */
export const nextRef = (prefix: string, ids: string[]): string => {
  const n = Math.max(0, ...ids.filter((x) => x.startsWith(`${prefix}-`)).map((x) => parseInt(x.slice(prefix.length + 1), 10) || 0)) + 1;
  return `${prefix}-${String(n).padStart(3, "0")}`;
};

export const personOf = (s: CompetenceState, id: string | undefined): Person | undefined => (id ? s.people.find((p) => p.id === id) : undefined);
const nameOf = (s: CompetenceState, id: string | undefined): string => personOf(s, id)?.name ?? "Someone no longer listed";
export const quizOf = (s: CompetenceState, id: string): Quiz | undefined => s.quizzes.find((q) => q.id === id);

/* ─────────────────────────── Who is who ─────────────────────────── */

export const isSpecialist = (a: Actor): boolean => a.role === "GRC Administrator";
export const isHeadOf = (a: Actor, dept: string): boolean => a.role === "Department Head" && a.dept === dept;
/** The Department Head of the department, or the Risk Specialist, may nominate and change its champions. */
export const canNominate = (a: Actor, dept: string): boolean => isSpecialist(a) || isHeadOf(a, dept);

export interface ChampionRef {
  person: Person;
  dept: string;
  slot: SlotKind;
}

/** Everyone who holds a confirmed champion role, department by department, primary before backup. */
export const champions = (s: CompetenceState): ChampionRef[] => {
  const out: ChampionRef[] = [];
  for (const r of s.roles)
    for (const slot of ["primary", "backup"] as const) {
      const person = personOf(s, r[slot].personId);
      if (person) out.push({ person, dept: r.dept, slot });
    }
  return out;
};
export const isChampion = (s: CompetenceState, personId: string): boolean => s.roles.some((r) => r.primary.personId === personId || r.backup.personId === personId);

/** The role a person holds or is nominated for, if any. */
export const roleOfPerson = (s: CompetenceState, personId: string): { dept: string; slot: SlotKind; pending: boolean } | undefined => {
  for (const r of s.roles)
    for (const slot of ["primary", "backup"] as const) {
      if (r[slot].personId === personId) return { dept: r.dept, slot, pending: false };
      if (r[slot].pending?.personId === personId) return { dept: r.dept, slot, pending: true };
    }
  return undefined;
};

/**
 * The champion the person in the header is acting as. There is no real sign-in
 * in the demonstration: choosing "Risk / BCM Champion" and a department acts as
 * that department's confirmed primary champion. Backup champions have no sign-in.
 */
export const actingPerson = (s: CompetenceState, a: Actor): Person | undefined =>
  a.role === "Risk / BCM Champion" ? personOf(s, s.roles.find((r) => r.dept === a.dept)?.primary.personId) : undefined;

/* ─────────────────────────── Competency of a person ─────────────────────────── */

export type Overall = Competency | "Not assessed";
export type Standing = { state: "Not assessed" } | { state: "Meets" } | { state: "Gap"; areas: AreaId[] };

const byDate = (a: Assessment, b: Assessment) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at);
/** A person's assessments, oldest first. */
export const assessmentsOf = (s: CompetenceState, personId: string): Assessment[] => s.assessments.filter((a) => a.personId === personId).sort(byDate);
export const latestAssessment = (s: CompetenceState, personId: string): Assessment | undefined => assessmentsOf(s, personId).at(-1);

/** The lowest step among the four areas. */
export const weakestStep = (steps: Record<AreaId, Step>): Step => Math.min(...AREA_IDS.map((id) => steps[id])) as Step;
/** Overall competency: that of the weakest area in the assessment. No assessment means "Not assessed". */
export const overallOf = (a: Pick<Assessment, "steps"> | undefined): Overall => (a ? indicatorOf(weakestStep(a.steps)).competency : "Not assessed");

/** Whether the assessment meets the required level, and which areas fall short when it does not. */
export const standingOf = (a: Pick<Assessment, "steps"> | undefined, required: Competency): Standing => {
  if (!a) return { state: "Not assessed" };
  const areas = AREA_IDS.filter((id) => RANK[indicatorOf(a.steps[id]).competency] < RANK[required]);
  return areas.length ? { state: "Gap", areas } : { state: "Meets" };
};
export const standingText = (st: Standing): string =>
  st.state === "Meets" ? "Meets the requirement" : st.state === "Gap" ? `Gap: ${list(st.areas.map(areaLabel))}` : "Not assessed";

/* ─────────────────────────── Quizzes ─────────────────────────── */

/** Past the due date and not completed. */
export const quizOverdue = (q: Pick<QuizAssignment, "status" | "due">, today: string): boolean => q.status !== "Completed" && q.due < today;

/** The percentage of correct answers, rounded to a whole number. */
export const scoreOf = (quiz: Quiz, answers: (number | null)[]): number => {
  if (!quiz.questions.length) return 0;
  const right = quiz.questions.filter((q, i) => answers[i] === q.correct).length;
  return Math.round((right / quiz.questions.length) * 100);
};

/** The step a completed quiz suggests for its area. Undefined until the quiz is completed. */
export const quizSuggestion = (q: Pick<QuizAssignment, "status" | "score">): ScoreLevel | undefined =>
  q.status === "Completed" && q.score !== undefined ? levelForScore(q.score) : undefined;

const cleanAnswers = (quiz: Quiz, answers: (number | null)[]): (number | null)[] =>
  quiz.questions.map((_, i) => {
    const v = answers[i];
    return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3 ? v : null;
  });

/** Quizzes a person completed after their latest assessment was recorded (all completed quizzes when there is none). */
export const quizzesSince = (s: CompetenceState, personId: string): QuizAssignment[] => {
  const last = latestAssessment(s, personId);
  return s.assignments
    .filter((q) => q.personId === personId && q.status === "Completed" && !!q.completedAt && (!last || q.completedAt > last.at))
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
};

export interface AreaPrefill {
  /** The step to start the form with; null when the Risk Specialist has to choose */
  step: Step | null;
  /** True when a quiz score fell between 80 and 99 */
  pending: boolean;
  /** Where the starting value comes from, in words */
  source: string;
}

/**
 * What the assessment form starts with for each area: the step suggested by a
 * quiz completed since the last assessment, otherwise the step of the last
 * assessment, otherwise nothing. Each value says where it came from.
 */
export const assessmentPrefill = (s: CompetenceState, personId: string): Record<AreaId, AreaPrefill> => {
  const last = latestAssessment(s, personId);
  const since = quizzesSince(s, personId);
  const one = (area: AreaId): AreaPrefill => {
    const q = [...since].reverse().find((x) => quizOf(s, x.quizId)?.area === area);
    if (q && q.score !== undefined) {
      const title = quizOf(s, q.quizId)?.title ?? "quiz";
      const how = q.recordedBy ? `, recorded by the Risk Specialist` : "";
      const lvl = levelForScore(q.score);
      if (lvl.pending) return { step: null, pending: true, source: `Quiz “${title}”: ${q.score}%${how}. ${PENDING_LABEL}: choose the step.` };
      return { step: lvl.step, pending: false, source: `Suggested by the quiz “${title}”: ${q.score}%${how}.` };
    }
    if (last) return { step: last.steps[area], pending: false, source: `Carried over from the ${last.kind.toLowerCase()} assessment of ${dayText(last.date)}.` };
    return { step: null, pending: false, source: "No earlier result: choose the step." };
  };
  return { bia: one("bia"), ra: one("ra"), bcp: one("bcp"), test: one("test") };
};

/* ─────────────────────────── What a person may do now ─────────────────────────── */

export type RoleCommand = "nominate" | "confirm" | "decline" | "mark";

/** The steps this person may take on one role of one department. */
export const allowedRoles = (s: CompetenceState, dept: string, slot: SlotKind, a: Actor): Set<RoleCommand> => {
  const out = new Set<RoleCommand>();
  const r = s.roles.find((x) => x.dept === dept);
  if (!r) return out;
  const pending = !!r[slot].pending;
  if (canNominate(a, dept) && !pending) {
    out.add("nominate");
    if (slot === "backup") out.add("mark");
  }
  if (isSpecialist(a) && pending) {
    out.add("confirm");
    out.add("decline");
  }
  return out;
};

export type SessionCommand = "attendance" | "correct";
export const canSchedule = isSpecialist;
/** The steps this person may take on a training session. */
export const allowedSession = (session: TrainingSession, a: Actor, today: string): Set<SessionCommand> => {
  const out = new Set<SessionCommand>();
  if (!isSpecialist(a) || session.date > today) return out;
  out.add(session.recorded ? "correct" : "attendance");
  return out;
};

export type QuizCommand = "take" | "reopen" | "recordResult";
export const canAssign = isSpecialist;
/** The steps this person may take on one quiz assignment. */
export const allowedQuiz = (s: CompetenceState, q: QuizAssignment, a: Actor): Set<QuizCommand> => {
  const out = new Set<QuizCommand>();
  if (q.status !== "Completed" && actingPerson(s, a)?.id === q.personId) out.add("take");
  if (isSpecialist(a)) out.add(q.status === "Completed" ? "reopen" : "recordResult");
  return out;
};

/** Only the Risk Specialist records an assessment. */
export const canAssess = isSpecialist;

/* ─────────────────────────── Commands ─────────────────────────── */

export type Command =
  | { type: "nominate"; dept: string; slot: SlotKind; name: string; email: string; phone: string; reason: string }
  | { type: "confirm"; dept: string; slot: SlotKind }
  | { type: "decline"; dept: string; slot: SlotKind; reason: string }
  | { type: "markBackup"; dept: string; marker: BackupMarker; reason: string }
  | { type: "contact"; personId: string; email: string; phone: string }
  | { type: "schedule"; title: string; date: string; kind: SessionType; areas: AreaId[]; invited: string[] }
  | { type: "attendance"; sessionId: string; marks: Record<string, Attendance>; reason: string }
  | { type: "assign"; quizId: string; people: string[]; due: string; sessionId?: string }
  | { type: "saveAnswers"; assignmentId: string; answers: (number | null)[] }
  | { type: "send"; assignmentId: string; answers: (number | null)[] }
  | { type: "reopen"; assignmentId: string; reason: string; due?: string }
  | { type: "recordResult"; assignmentId: string; correct: number }
  | { type: "assess"; personId: string; kind: AssessmentKind; date: string; steps: Record<AreaId, Step | null>; note: string };

/** What the Activity Log is told about a step that succeeded. */
export interface LogLine {
  action: string;
  object: string;
  category: string;
  detail: string;
  dept?: string;
}

export type Applied = { ok: true; state: CompetenceState; log: LogLine; id?: string } | Refused;

const SPECIALIST_ONLY = (what: string) => `Only the Risk Specialist can ${what}.`;

const putRoles = (s: CompetenceState, r: DeptRoles): DeptRoles[] => s.roles.map((x) => (x.dept === r.dept ? r : x));
const addPersonLine = (people: Person[], id: string | undefined, entry: ChangeEntry): Person[] => people.map((p) => (p.id === id ? { ...p, history: [...p.history, entry] } : p));

/** Puts a confirmed person into a role, ending the role of whoever held it. */
const install = (s: CompetenceState, r: DeptRoles, slot: SlotKind, personId: string, a: Actor, now: string, action: string, reason: string | undefined): { roles: DeptRoles[]; people: Person[] } => {
  const before = r[slot];
  const was = before.personId ? nameOf(s, before.personId) : slotStatus({ ...before, pending: undefined });
  const name = nameOf(s, personId);
  let people = s.people;
  if (before.personId && before.personId !== personId)
    people = addPersonLine(people, before.personId, line(a, now, `Role ended: ${slotWords(slot)} for ${r.dept}`, { reason: reason ? `Replaced by ${name}. ${reason}` : `Replaced by ${name}.` }));
  people = addPersonLine(people, personId, line(a, now, `Confirmed as ${slotWords(slot)} for ${r.dept}`, { to: "Confirmed" }));
  const next: DeptRoles = {
    ...r,
    sample: undefined,
    [slot]: { personId, since: now.slice(0, 10) },
    history: [...r.history, line(a, now, action, { from: was, to: name, reason })],
  };
  return { roles: putRoles(s, next), people };
};

const nominate = (s: CompetenceState, c: Extract<Command, { type: "nominate" }>, a: Actor, now: string): Applied => {
  const r = s.roles.find((x) => x.dept === c.dept);
  if (!r) return no("That department is not in the role directory.");
  if (!canNominate(a, c.dept)) return no(`Only the Head of ${c.dept} or the Risk Specialist can nominate a champion for ${c.dept}.`);
  const slot = r[c.slot];
  const words = slotWords(c.slot);
  if (slot.pending) return no(`${nameOf(s, slot.pending.personId)} is already nominated as ${words} for ${c.dept} and is awaiting confirmation. The Risk Specialist confirms or declines that nomination first.`);
  const name = c.name.trim(), email = c.email.trim().toLowerCase(), phone = c.phone.trim(), reason = c.reason.trim();
  if (!name) return no("Give the name of the person you are nominating.");
  if (!isEmail(email)) return no("Give the person's work email address.");
  const existing = s.people.find((p) => p.email.toLowerCase() === email);
  if (existing) {
    const held = roleOfPerson(s, existing.id);
    if (held && held.dept === c.dept && held.slot === c.slot) return no(`${existing.name} already holds this role.`);
    if (held) return no(`${existing.name} is already ${held.pending ? "nominated as" : "the"} ${slotWords(held.slot)} for ${held.dept}. One person holds one champion role.`);
  }
  const current = personOf(s, slot.personId);
  if (current && !reason) return no(`Give the reason for replacing ${current.name}.`);

  const id = existing?.id ?? nextRef("P", s.people.map((p) => p.id));
  const people: Person[] = existing ? s.people.map((p) => (p.id === id ? { ...p, name, phone: phone || p.phone } : p)) : [...s.people, { id, name, email, phone, history: [] }];
  const withPerson: CompetenceState = { ...s, people };

  if (isSpecialist(a)) {
    const done = install(withPerson, r, c.slot, id, a, now, `${SLOT_LABEL[c.slot]} nominated and confirmed: ${name}`, reason || undefined);
    return {
      ok: true, id, state: { ...withPerson, ...done },
      log: { action: "nominated and confirmed", object: `${c.dept} · ${words}`, category: "Champions", dept: c.dept, detail: `${name} is now the ${words} for ${c.dept}.${current ? ` Replaces ${current.name}. Reason: ${reason}` : ""}` },
    };
  }
  const entry = line(a, now, `${SLOT_LABEL[c.slot]} nominated: ${name}`, { to: "Awaiting confirmation", reason: reason || undefined });
  const next: DeptRoles = { ...r, sample: undefined, [c.slot]: { ...slot, pending: { personId: id, by: a.name, at: now, reason: reason || undefined } }, history: [...r.history, entry] };
  return {
    ok: true, id, state: { ...withPerson, roles: putRoles(withPerson, next), people: addPersonLine(people, id, line(a, now, `Nominated as ${words} for ${c.dept}`, { to: "Awaiting confirmation" })) },
    log: { action: "nominated", object: `${c.dept} · ${words}`, category: "Champions", dept: c.dept, detail: `${name} nominated as ${words} for ${c.dept}. Awaiting confirmation by the Risk Specialist.${current ? ` Would replace ${current.name}. Reason: ${reason}` : ""}` },
  };
};

const confirm = (s: CompetenceState, c: Extract<Command, { type: "confirm" }>, a: Actor, now: string): Applied => {
  const r = s.roles.find((x) => x.dept === c.dept);
  if (!r) return no("That department is not in the role directory.");
  if (!isSpecialist(a)) return no(SPECIALIST_ONLY("confirm a nomination"));
  const pending = r[c.slot].pending;
  if (!pending) return no("There is no nomination awaiting confirmation for this role.");
  const name = nameOf(s, pending.personId);
  const done = install(s, r, c.slot, pending.personId, a, now, `Nomination confirmed: ${name} is the ${slotWords(c.slot)}`, pending.reason);
  return {
    ok: true, id: pending.personId, state: { ...s, ...done },
    log: { action: "confirmed the nomination for", object: `${c.dept} · ${slotWords(c.slot)}`, category: "Champions", dept: c.dept, detail: `${name}, nominated by ${pending.by}, is now the ${slotWords(c.slot)} for ${c.dept}.` },
  };
};

const decline = (s: CompetenceState, c: Extract<Command, { type: "decline" }>, a: Actor, now: string): Applied => {
  const r = s.roles.find((x) => x.dept === c.dept);
  if (!r) return no("That department is not in the role directory.");
  if (!isSpecialist(a)) return no(SPECIALIST_ONLY("decline a nomination"));
  const slot = r[c.slot];
  if (!slot.pending) return no("There is no nomination awaiting confirmation for this role.");
  const reason = c.reason.trim();
  if (!reason) return no("Give the reason for declining the nomination.");
  const name = nameOf(s, slot.pending.personId);
  const rest: RoleSlot = { ...slot, pending: undefined };
  const next: DeptRoles = { ...r, sample: undefined, [c.slot]: rest, history: [...r.history, line(a, now, `Nomination declined: ${name}`, { from: "Awaiting confirmation", to: slot.personId ? nameOf(s, slot.personId) : slotStatus(rest), reason })] };
  return {
    ok: true, state: { ...s, roles: putRoles(s, next), people: addPersonLine(s.people, slot.pending.personId, line(a, now, `Nomination as ${slotWords(c.slot)} for ${c.dept} declined`, { reason })) },
    log: { action: "declined the nomination for", object: `${c.dept} · ${slotWords(c.slot)}`, category: "Champions", dept: c.dept, detail: `${name} was not confirmed. Reason: ${reason}` },
  };
};

const markBackup = (s: CompetenceState, c: Extract<Command, { type: "markBackup" }>, a: Actor, now: string): Applied => {
  const r = s.roles.find((x) => x.dept === c.dept);
  if (!r) return no("That department is not in the role directory.");
  if (!canNominate(a, c.dept)) return no(`Only the Head of ${c.dept} or the Risk Specialist can change the backup champion for ${c.dept}.`);
  const slot = r.backup;
  if (slot.pending) return no(`${nameOf(s, slot.pending.personId)} is nominated as backup champion and is awaiting confirmation. The Risk Specialist confirms or declines that nomination first.`);
  if (!BACKUP_MARKERS.includes(c.marker)) return no("Choose “To be nominated” or “Not available”.");
  const reason = c.reason.trim();
  const current = personOf(s, slot.personId);
  if (!current && slotStatus(slot) === c.marker && (slot.markerReason ?? "") === reason) return no(`The backup champion is already marked “${c.marker}”.`);
  if (current && !reason) return no(`Give the reason ${current.name} is no longer the backup champion.`);
  if (c.marker === "Not available" && !reason) return no("Give the reason no backup champion is available.");
  const was = current ? current.name : slotStatus(slot);
  const next: DeptRoles = { ...r, sample: undefined, backup: { marker: c.marker, markerReason: reason || undefined }, history: [...r.history, line(a, now, `Backup champion marked “${c.marker}”`, { from: was, to: c.marker, reason: reason || undefined })] };
  const people = current ? addPersonLine(s.people, current.id, line(a, now, `Role ended: backup champion for ${c.dept}`, { reason })) : s.people;
  return {
    ok: true, state: { ...s, roles: putRoles(s, next), people },
    log: { action: `marked the backup champion “${c.marker}” for`, object: `${c.dept} · backup champion`, category: "Champions", dept: c.dept, detail: [current ? `${current.name} no longer holds the role.` : "", reason ? `Reason: ${reason}` : ""].filter(Boolean).join(" ") || "No backup champion is named yet." },
  };
};

const contact = (s: CompetenceState, c: Extract<Command, { type: "contact" }>, a: Actor, now: string): Applied => {
  const p = personOf(s, c.personId);
  if (!p) return no("That person is no longer listed.");
  const held = roleOfPerson(s, p.id);
  if (!held) return no(`${p.name} does not hold a champion role now.`);
  if (!canNominate(a, held.dept)) return no(`Only the Head of ${held.dept} or the Risk Specialist can change these contact details.`);
  const email = c.email.trim().toLowerCase(), phone = c.phone.trim();
  if (!isEmail(email)) return no("Give the person's work email address.");
  if (s.people.some((x) => x.id !== p.id && x.email.toLowerCase() === email)) return no("Someone else is already listed with that email address.");
  const changes = [["Email", p.email, email], ["Phone", p.phone, phone]].filter(([, b, n]) => b !== n).map(([field, before, after]) => ({ field, before: before || "blank", after: after || "blank" }));
  if (!changes.length) return no("Nothing was changed.");
  return {
    ok: true, state: { ...s, people: s.people.map((x) => (x.id === p.id ? { ...x, email, phone, sample: undefined, history: [...x.history, line(a, now, "Contact details changed", { changes })] } : x)) },
    log: { action: "changed the contact details of", object: p.name, category: "Champions", dept: held.dept, detail: changes.map((ch) => `${ch.field}: ${ch.before} → ${ch.after}`).join("; ") },
  };
};

const schedule = (s: CompetenceState, c: Extract<Command, { type: "schedule" }>, a: Actor, now: string): Applied => {
  if (!canSchedule(a)) return no(SPECIALIST_ONLY("schedule a training session"));
  const title = c.title.trim();
  if (!title) return no("Give the session a title.");
  if (!isDate(c.date)) return no("Give the date of the session.");
  if (!SESSION_TYPES.includes(c.kind)) return no("Choose Classroom or Online.");
  const areas = AREA_IDS.filter((id) => c.areas.includes(id));
  if (!areas.length) return no("Choose at least one area the session covers.");
  const invited = [...new Set(c.invited)];
  if (!invited.length) return no("Choose who is invited.");
  const stranger = invited.find((id) => !isChampion(s, id));
  if (stranger) return no(`${nameOf(s, stranger)} does not hold a confirmed champion role. Only confirmed champions can be invited.`);
  const id = nextRef("TS", s.sessions.map((x) => x.id));
  const session: TrainingSession = {
    id, title, date: c.date, type: c.kind, areas, invited, attendance: Object.fromEntries(invited.map((p) => [p, "Invited" as Attendance])),
    history: [line(a, now, "Session scheduled", { to: `${c.kind}, ${c.date}`, changes: [{ field: "Invited", before: "Nobody", after: `${invited.length} ${invited.length === 1 ? "person" : "people"}` }] })],
  };
  return {
    ok: true, id, state: { ...s, sessions: [...s.sessions, session] },
    log: { action: "scheduled the training session", object: id, category: "Training", detail: `${title}, ${c.kind.toLowerCase()}, ${c.date}. Covers ${list(areas.map(areaLabel))}. ${invited.length} invited.` },
  };
};

const attendance = (s: CompetenceState, c: Extract<Command, { type: "attendance" }>, a: Actor, now: string): Applied => {
  const session = s.sessions.find((x) => x.id === c.sessionId);
  if (!session) return no("That session no longer exists.");
  if (!isSpecialist(a)) return no(SPECIALIST_ONLY("record who attended a session"));
  if (session.date > now.slice(0, 10)) return no("This session has not taken place yet. Record who attended once it has.");
  const missing = session.invited.filter((id) => c.marks[id] !== "Attended" && c.marks[id] !== "Did not attend");
  if (missing.length) return no(`Mark everyone who was invited as “Attended” or “Did not attend”. Still to mark: ${list(missing.map((id) => nameOf(s, id)))}.`);
  const marks: Record<string, Attendance> = Object.fromEntries(session.invited.map((id) => [id, c.marks[id]]));
  const attended = session.invited.filter((id) => marks[id] === "Attended").length;
  const count = `${attended} of ${session.invited.length} attended`;
  if (!session.recorded) {
    const next: TrainingSession = { ...session, attendance: marks, recorded: { by: a.name, at: now }, sample: undefined, history: [...session.history, line(a, now, "Attendance recorded", { from: "Attendance to record", to: count })] };
    return { ok: true, state: { ...s, sessions: s.sessions.map((x) => (x.id === session.id ? next : x)) }, log: { action: "recorded attendance for", object: session.id, category: "Training", detail: `${session.title}, ${session.date}: ${count}.` } };
  }
  const changes = session.invited.filter((id) => session.attendance[id] !== marks[id]).map((id) => ({ field: nameOf(s, id), before: session.attendance[id], after: marks[id] }));
  if (!changes.length) return no("Nothing was changed.");
  const reason = c.reason.trim();
  if (!reason) return no("Give the reason for correcting the attendance.");
  const next: TrainingSession = { ...session, attendance: marks, sample: undefined, history: [...session.history, line(a, now, "Attendance corrected", { to: count, reason, changes })] };
  return { ok: true, state: { ...s, sessions: s.sessions.map((x) => (x.id === session.id ? next : x)) }, log: { action: "corrected the attendance for", object: session.id, category: "Training", detail: `${session.title}: ${changes.map((ch) => `${ch.field}: ${ch.before} → ${ch.after}`).join("; ")}. Reason: ${reason}` } };
};

const assign = (s: CompetenceState, c: Extract<Command, { type: "assign" }>, a: Actor, now: string): Applied => {
  if (!canAssign(a)) return no(SPECIALIST_ONLY("assign a quiz"));
  const quiz = quizOf(s, c.quizId);
  if (!quiz) return no("Choose a quiz from the bank.");
  const people = [...new Set(c.people)];
  if (!people.length) return no("Choose who takes the quiz.");
  const stranger = people.find((id) => !isChampion(s, id));
  if (stranger) return no(`${nameOf(s, stranger)} does not hold a confirmed champion role. Only confirmed champions can be given a quiz.`);
  if (!isDate(c.due)) return no("Give the date the quiz is due.");
  if (c.due < now.slice(0, 10)) return no("The due date cannot be in the past.");
  if (c.sessionId && !s.sessions.some((x) => x.id === c.sessionId)) return no("That training session no longer exists.");
  const open = people.map((id) => s.assignments.find((q) => q.personId === id && q.quizId === quiz.id && q.status !== "Completed")).find(Boolean);
  if (open) return no(`${nameOf(s, open.personId)} already has this quiz to take (due ${open.due}). Leave them out, or wait until it is completed.`);
  const batchId = nextRef("QB", s.assignments.map((q) => q.batchId));
  const ids = s.assignments.map((q) => q.id);
  const made: QuizAssignment[] = people.map((personId) => {
    const id = nextRef("QZ", ids);
    ids.push(id);
    return {
      id, batchId, quizId: quiz.id, personId, due: c.due, sessionId: c.sessionId || undefined, assignedBy: a.name, assignedAt: now, status: "Assigned", answers: quiz.questions.map(() => null), previous: [],
      history: [line(a, now, "Quiz assigned", { to: "Assigned", changes: [{ field: "Due date", before: "None", after: c.due }] })],
    };
  });
  return {
    ok: true, id: batchId, state: { ...s, assignments: [...s.assignments, ...made] },
    log: { action: "assigned the quiz", object: batchId, category: "Training", detail: `“${quiz.title}” (${areaLabel(quiz.area)}) assigned to ${list(people.map((id) => nameOf(s, id)))}, due ${c.due}.` },
  };
};

const putQuiz = (s: CompetenceState, q: QuizAssignment): QuizAssignment[] => s.assignments.map((x) => (x.id === q.id ? q : x));

const answer = (s: CompetenceState, c: Extract<Command, { type: "saveAnswers" | "send" }>, a: Actor, now: string): Applied => {
  const q = s.assignments.find((x) => x.id === c.assignmentId);
  const quiz = q ? quizOf(s, q.quizId) : undefined;
  if (!q || !quiz) return no("That quiz is no longer assigned.");
  const who = nameOf(s, q.personId);
  if (actingPerson(s, a)?.id !== q.personId) return no(`Only ${who} can answer this quiz.`);
  if (q.status === "Completed") return no("This quiz has been sent. The answers can no longer be changed.");
  const answers = cleanAnswers(quiz, c.answers);
  const blank = answers.filter((v) => v === null).length;
  if (c.type === "saveAnswers") {
    const started = q.status === "Assigned";
    const next: QuizAssignment = { ...q, status: "In progress", answers, sample: undefined, history: started ? [...q.history, line({ ...a, name: who }, now, "Quiz started: answers saved, not sent", { from: "Assigned", to: "In progress" })] : q.history };
    return { ok: true, state: { ...s, assignments: putQuiz(s, next) }, log: { action: started ? "started the quiz" : "saved answers for the quiz", object: q.id, category: "Training", detail: `“${quiz.title}”: ${answers.length - blank} of ${answers.length} questions answered by ${who}. Not sent yet.` } };
  }
  if (blank) return no(`Answer every question before sending. ${blank} ${blank === 1 ? "question is" : "questions are"} still to answer.`);
  const score = scoreOf(quiz, answers);
  const next: QuizAssignment = { ...q, status: "Completed", answers, score, completedAt: now, recordedBy: undefined, sample: undefined, history: [...q.history, line({ ...a, name: who }, now, "Answers sent", { from: q.status, to: `Completed, ${score}%` })] };
  return {
    ok: true, state: { ...s, assignments: putQuiz(s, next) },
    log: { action: "completed the quiz", object: q.id, category: "Training", detail: `“${quiz.title}”: ${who} scored ${score}%. Suggested step for ${areaLabel(quiz.area)}: ${scoreLevelText(levelForScore(score))}.` },
  };
};

const reopen = (s: CompetenceState, c: Extract<Command, { type: "reopen" }>, a: Actor, now: string): Applied => {
  const q = s.assignments.find((x) => x.id === c.assignmentId);
  const quiz = q ? quizOf(s, q.quizId) : undefined;
  if (!q || !quiz) return no("That quiz is no longer assigned.");
  if (!isSpecialist(a)) return no(SPECIALIST_ONLY("reopen a completed quiz"));
  if (q.status !== "Completed" || q.score === undefined || !q.completedAt) return no("Only a completed quiz can be reopened.");
  const reason = c.reason.trim();
  if (!reason) return no("Give the reason for reopening the quiz.");
  const today = now.slice(0, 10);
  const due = (c.due ?? "").trim() || q.due;
  if (!isDate(due)) return no("Give the new due date.");
  if (due < today) return no("Give a new due date: the earlier one has passed.");
  const next: QuizAssignment = {
    ...q, status: "Assigned", answers: quiz.questions.map(() => null), score: undefined, completedAt: undefined, recordedBy: undefined, due, sample: undefined,
    previous: [...q.previous, { score: q.score, completedAt: q.completedAt, recordedBy: q.recordedBy }],
    history: [...q.history, line(a, now, "Quiz reopened for a new attempt", { from: `Completed, ${q.score}%`, to: "Assigned", reason, changes: due !== q.due ? [{ field: "Due date", before: q.due, after: due }] : undefined })],
  };
  return { ok: true, state: { ...s, assignments: putQuiz(s, next) }, log: { action: "reopened the quiz", object: q.id, category: "Training", detail: `“${quiz.title}” for ${nameOf(s, q.personId)}. The earlier result of ${q.score}% stays in the history. Due ${due}. Reason: ${reason}` } };
};

const recordResult = (s: CompetenceState, c: Extract<Command, { type: "recordResult" }>, a: Actor, now: string): Applied => {
  const q = s.assignments.find((x) => x.id === c.assignmentId);
  const quiz = q ? quizOf(s, q.quizId) : undefined;
  if (!q || !quiz) return no("That quiz is no longer assigned.");
  if (!isSpecialist(a)) return no(SPECIALIST_ONLY("record a quiz result on someone's behalf"));
  if (q.status === "Completed") return no("This quiz is already completed. Reopen it first if the result has to change.");
  const n = quiz.questions.length;
  if (!Number.isInteger(c.correct) || c.correct < 0 || c.correct > n) return no(`Give the number of correct answers, from 0 to ${n}.`);
  const score = Math.round((c.correct / n) * 100);
  const who = nameOf(s, q.personId);
  const next: QuizAssignment = {
    ...q, status: "Completed", answers: quiz.questions.map(() => null), score, completedAt: now, recordedBy: a.name, sample: undefined,
    history: [...q.history, line(a, now, `Result recorded by the Risk Specialist on behalf of ${who}`, { from: q.status, to: `Completed, ${score}%`, changes: [{ field: "Correct answers", before: "Not recorded", after: `${c.correct} of ${n}` }] })],
  };
  return { ok: true, state: { ...s, assignments: putQuiz(s, next) }, log: { action: "recorded a quiz result for", object: q.id, category: "Training", detail: `“${quiz.title}”: ${who} scored ${score}% (${c.correct} of ${n}), recorded by the Risk Specialist. Suggested step for ${areaLabel(quiz.area)}: ${scoreLevelText(levelForScore(score))}.` } };
};

const assess = (s: CompetenceState, c: Extract<Command, { type: "assess" }>, a: Actor, now: string): Applied => {
  const p = personOf(s, c.personId);
  if (!p) return no("That person is no longer listed.");
  if (!canAssess(a)) return no(SPECIALIST_ONLY("record an assessment"));
  const held = roleOfPerson(s, p.id);
  if (!held || held.pending) return no(`${p.name} does not hold a confirmed champion role now.`);
  if (!ASSESSMENT_KINDS.includes(c.kind)) return no("Choose Initial or Post-training.");
  if (!isDate(c.date)) return no("Give the date of the assessment.");
  if (c.date > now.slice(0, 10)) return no("The assessment date cannot be in the future.");
  const earlier = assessmentsOf(s, p.id);
  if (c.kind === "Initial" && earlier.length) return no(`${p.name} already has an assessment on record. The initial assessment comes first: record this one as Post-training.`);
  const last = earlier.at(-1);
  if (last && c.date < last.date) return no(`The date cannot be before the last assessment (${last.date}).`);
  const unset = AREA_IDS.filter((id) => !isStep(c.steps[id]));
  if (unset.length) return no(`Choose the step for ${list(unset.map(areaLabel))}.`);
  const steps = Object.fromEntries(AREA_IDS.map((id) => [id, c.steps[id] as Step])) as Record<AreaId, Step>;
  const id = nextRef("AS", s.assessments.map((x) => x.id));
  const record: Assessment = { id, personId: p.id, kind: c.kind, date: c.date, steps, note: c.note.trim(), by: a.name, at: now };
  const overall = overallOf(record), was = overallOf(last);
  const changes = AREA_IDS.map((x) => ({ field: areaLabel(x), before: last ? indicatorOf(last.steps[x]).level : "Not assessed", after: indicatorOf(steps[x]).level })).filter((ch) => ch.before !== ch.after);
  const entry = line(a, now, `${c.kind} assessment recorded`, { from: was, to: overall, reason: record.note || undefined, changes });
  return {
    ok: true, id, state: { ...s, assessments: [...s.assessments, record], people: addPersonLine(s.people, p.id, entry) },
    log: { action: `recorded the ${c.kind.toLowerCase()} assessment of`, object: p.name, category: "Competence", dept: held.dept, detail: `${AREA_IDS.map((x) => `${areaLabel(x)}: ${indicatorOf(steps[x]).level}`).join("; ")}. Overall: ${overall}. ${standingText(standingOf(record, CHAMPION_REQUIRED))}.` },
  };
};

/** Applies one command as the acting person. Nothing changes when it is refused. `now` is YYYY-MM-DDTHH:mm. */
export const apply = (s: CompetenceState, c: Command, a: Actor, now: string): Applied => {
  switch (c.type) {
    case "nominate": return nominate(s, c, a, now);
    case "confirm": return confirm(s, c, a, now);
    case "decline": return decline(s, c, a, now);
    case "markBackup": return markBackup(s, c, a, now);
    case "contact": return contact(s, c, a, now);
    case "schedule": return schedule(s, c, a, now);
    case "attendance": return attendance(s, c, a, now);
    case "assign": return assign(s, c, a, now);
    case "saveAnswers":
    case "send": return answer(s, c, a, now);
    case "reopen": return reopen(s, c, a, now);
    case "recordResult": return recordResult(s, c, a, now);
    case "assess": return assess(s, c, a, now);
  }
};

/* ─────────────────────────── The tracker ─────────────────────────── */

export interface TrackerRow {
  person: Person;
  dept: string;
  slot: SlotKind;
  required: Competency;
  /** Sessions with attendance recorded that the person was invited to, and how many of those they attended */
  held: number;
  attended: number;
  /** The first assessment, and the latest when there is more than one */
  initial?: Assessment;
  latest?: Assessment;
  /** The most recently completed quiz */
  latestQuiz?: { assignment: QuizAssignment; quiz: Quiz; suggestion: ScoreLevel };
  /** Quizzes still to complete, and how many of those are overdue */
  openQuizzes: number;
  overdueQuizzes: number;
  overall: Overall;
  standing: Standing;
}

const rowFor = (s: CompetenceState, c: ChampionRef, today: string): TrackerRow => {
  const id = c.person.id;
  const all = assessmentsOf(s, id);
  const recorded = s.sessions.filter((x) => x.recorded && x.invited.includes(id));
  const mine = s.assignments.filter((q) => q.personId === id);
  const done = mine.filter((q) => q.status === "Completed" && q.score !== undefined).sort((x, y) => (x.completedAt ?? "").localeCompare(y.completedAt ?? "")).at(-1);
  const quiz = done ? quizOf(s, done.quizId) : undefined;
  const current = all.at(-1);
  return {
    person: c.person, dept: c.dept, slot: c.slot, required: CHAMPION_REQUIRED,
    held: recorded.length, attended: recorded.filter((x) => x.attendance[id] === "Attended").length,
    initial: all[0], latest: all.length > 1 ? current : undefined,
    latestQuiz: done && quiz ? { assignment: done, quiz, suggestion: levelForScore(done.score ?? 0) } : undefined,
    openQuizzes: mine.filter((q) => q.status !== "Completed").length, overdueQuizzes: mine.filter((q) => quizOverdue(q, today)).length,
    overall: overallOf(current), standing: standingOf(current, CHAMPION_REQUIRED),
  };
};

/** One row per confirmed champion, primary and backup. */
export const trackerRows = (s: CompetenceState, today: string): TrackerRow[] => champions(s).map((c) => rowFor(s, c, today));
export const trackerRow = (s: CompetenceState, personId: string, today: string): TrackerRow | undefined => {
  const c = champions(s).find((x) => x.person.id === personId);
  return c ? rowFor(s, c, today) : undefined;
};

export interface PathStep {
  label: string;
  state: "done" | "current" | "todo";
  who?: string;
  note?: string;
}

/** Where a champion stands on the way from nomination to meeting the requirement. */
export const personPath = (s: CompetenceState, personId: string, today: string): PathStep[] => {
  const row = trackerRow(s, personId, today);
  if (!row) return [];
  const all = assessmentsOf(s, personId);
  const initial = all.find((a) => a.kind === "Initial");
  const post = all.filter((a) => a.kind === "Post-training").at(-1);
  const since = s.roles.find((r) => r.dept === row.dept)?.[row.slot].since;
  const steps: { label: string; done: boolean; who: string; note?: string }[] = [
    { label: "Nominated", done: true, who: "Department Head or Risk Specialist", note: since ? `Confirmed ${dayText(since)}` : undefined },
    { label: "Initial assessment", done: !!initial, who: "Risk Specialist", note: initial ? dayText(initial.date) : undefined },
    { label: "Training attended", done: row.attended > 0, who: row.person.name, note: row.held ? `${row.attended} of ${row.held} sessions` : undefined },
    { label: "Quiz completed", done: !!row.latestQuiz, who: row.person.name, note: row.latestQuiz ? `${row.latestQuiz.assignment.score}%` : row.overdueQuizzes ? `${row.overdueQuizzes} overdue` : undefined },
    { label: "Post-training assessment", done: !!post, who: "Risk Specialist", note: post ? dayText(post.date) : undefined },
    { label: "Meets the requirement", done: row.standing.state === "Meets", who: `${row.required} required`, note: row.overall === "Not assessed" ? undefined : `Now ${row.overall}` },
  ];
  const first = steps.findIndex((x) => !x.done);
  return steps.map((x, i) => ({ label: x.label, state: x.done ? "done" : i === first ? "current" : "todo", who: x.who, note: x.note }));
};

/** Everything recorded about one person, oldest first: their role, assessments, quizzes and attendance. */
export const personTimeline = (s: CompetenceState, personId: string): ChangeEntry[] => {
  const p = personOf(s, personId);
  if (!p) return [];
  const quizLines = s.assignments.filter((q) => q.personId === personId).flatMap((q) => {
    const title = quizOf(s, q.quizId)?.title ?? "Quiz";
    return q.history.map((h) => ({ ...h, action: `${h.action} · ${title}` }));
  });
  const sessionLines: ChangeEntry[] = s.sessions.filter((x) => x.recorded && x.invited.includes(personId)).map((x) => ({
    at: x.recorded?.at ?? x.date, by: x.recorded?.by ?? "", role: "Risk Specialist", action: `${x.attendance[personId] === "Attended" ? "Attended" : "Did not attend"} · ${x.title}${x.sample ? " (sample record)" : ""}`,
  }));
  return [...p.history, ...quizLines, ...sessionLines].sort((a, b) => a.at.localeCompare(b.at));
};

/* ─────────────────────────── Tasks and summary ─────────────────────────── */

export interface CompetenceTask {
  /** The record the work is on: a quiz assignment, a session, a person or a department */
  id: string;
  /** What the work is about */
  title: string;
  /** What this person is asked to do */
  what: string;
  due?: string;
  overdue: boolean;
  sev: "high" | "med" | "low";
  /** The view of Champions & competence where the work is done ("training" is also My training for a champion) */
  area: "training" | "tracker" | "roles";
}

/** The champion and competence work waiting for one person. */
export const competenceTasks = (s: CompetenceState, a: Actor, today: string): CompetenceTask[] => {
  const out: CompetenceTask[] = [];
  const me = actingPerson(s, a);
  if (me)
    for (const q of s.assignments) {
      if (q.personId !== me.id || q.status === "Completed") continue;
      const quiz = quizOf(s, q.quizId);
      if (!quiz) continue;
      const late = quizOverdue(q, today);
      out.push({ id: q.id, title: `${areaLabel(quiz.area)} · ${quiz.questions.length} questions · one attempt`, what: `${q.status === "In progress" ? "Finish" : "Take"} the quiz: ${quiz.title}`, due: q.due, overdue: late, sev: late ? "high" : "med", area: "training" });
    }

  if (isSpecialist(a)) {
    for (const r of s.roles) {
      for (const slot of ["primary", "backup"] as const) {
        const p = r[slot].pending;
        if (p) out.push({ id: `${r.dept}:${slot}`, title: `${r.dept} · ${slotWords(slot)}, nominated by ${p.by}`, what: `Confirm the nomination of ${nameOf(s, p.personId)}`, overdue: false, sev: "med", area: "roles" });
      }
      if (!r.primary.personId && !r.primary.pending) out.push({ id: `${r.dept}:primary`, title: `${r.dept} has no confirmed primary champion`, what: "Nominate a primary champion", overdue: false, sev: "high", area: "roles" });
    }
    for (const x of s.sessions)
      if (sessionStatus(x, today) === "Attendance to record") out.push({ id: x.id, title: `${x.title}, ${x.date}`, what: "Record who attended the training session", due: x.date, overdue: x.date < today, sev: "med", area: "training" });
    for (const c of champions(s)) {
      const since = quizzesSince(s, c.person.id);
      if (!since.length) continue;
      const last = latestAssessment(s, c.person.id);
      out.push({ id: c.person.id, title: `${since.length} ${since.length === 1 ? "quiz" : "quizzes"} completed ${last ? "since the last assessment" : "and no assessment yet"} · ${SLOT_LABEL[c.slot]}, ${c.dept}`, what: `Record the post-training assessment for ${c.person.name}`, overdue: false, sev: "med", area: "tracker" });
    }
  }

  if (a.role === "Department Head") {
    const r = s.roles.find((x) => x.dept === a.dept);
    if (r && !r.primary.personId && !r.primary.pending) out.push({ id: `${r.dept}:primary`, title: `${r.dept} has no confirmed primary champion`, what: "Nominate a primary champion", overdue: false, sev: "high", area: "roles" });
    if (r && slotStatus(r.backup) === "To be nominated") out.push({ id: `${r.dept}:backup`, title: `${r.dept} has no backup champion`, what: "Nominate a backup champion", overdue: false, sev: "low", area: "roles" });
  }

  const order = { high: 0, med: 1, low: 2 };
  return out.sort((x, y) => Number(y.overdue) - Number(x.overdue) || order[x.sev] - order[y.sev] || (x.due ?? "9999").localeCompare(y.due ?? "9999"));
};

export interface CompetenceSummary {
  /** Confirmed champions, primary and backup */
  champions: number;
  /** Champions with at least one assessment */
  assessed: number;
  /** Assessed champions at or above the required level */
  meeting: number;
  /** Assessed champions below the required level */
  gaps: number;
  /** Quizzes assigned to champions and not completed, and how many of those are overdue */
  quizzesOpen: number;
  quizzesOverdue: number;
  /** Champion roles with nobody confirmed and nobody nominated (roles marked "Not available" are left out) */
  rolesToFill: number;
  /** Nominations waiting for the Risk Specialist */
  nominationsWaiting: number;
}

/** The figures for the tiles and for a one-line summary. */
export const competenceSummary = (s: CompetenceState, today: string): CompetenceSummary => {
  const rows = trackerRows(s, today);
  const slots = s.roles.flatMap((r) => [r.primary, r.backup]);
  return {
    champions: rows.length,
    assessed: rows.filter((r) => r.standing.state !== "Not assessed").length,
    meeting: rows.filter((r) => r.standing.state === "Meets").length,
    gaps: rows.filter((r) => r.standing.state === "Gap").length,
    quizzesOpen: rows.reduce((n, r) => n + r.openQuizzes, 0),
    quizzesOverdue: rows.reduce((n, r) => n + r.overdueQuizzes, 0),
    rolesToFill: slots.filter((x) => slotStatus(x) === "To be nominated").length,
    nominationsWaiting: slots.filter((x) => x.pending).length,
  };
};

/** The summary as one sentence without a heading, for a report or as background for the assistant. Starts "10 confirmed champions; …". */
export const competenceSummaryLine = (m: CompetenceSummary): string =>
  `${m.champions} confirmed champions; ${m.meeting} of ${m.champions} meet the required level (${CHAMPION_REQUIRED}), ${m.gaps} have a gap and ${m.champions - m.assessed} are not assessed yet; ` +
  `${m.quizzesOpen} quizzes still to complete, ${m.quizzesOverdue} of them overdue; ${m.rolesToFill} champion roles to fill and ${m.nominationsWaiting} nominations awaiting confirmation.`;
