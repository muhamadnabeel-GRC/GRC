/**
 * Sample records for Champions & competence: the quiz bank, and the role
 * directory, training sessions, quiz assignments and assessments the
 * demonstration opens with. Every person here is invented.
 */
import { DEPTS } from "@/data/org";
import type {
  AreaId, Assessment, Attendance, CompetenceState, DeptRoles, Person, Quiz, QuizAssignment, RoleSlot, Step, TrainingSession,
} from "@/lib/competence";
import type { ChangeEntry } from "@/types/domain";

/* ─────────────────────────── Quiz bank: one quiz per area ─────────────────────────── */

export const QUIZ_BANK: Quiz[] = [
  {
    id: "QUIZ-BIA", area: "bia", title: "Business impact analysis: the essentials",
    questions: [
      {
        text: "What is the main purpose of a business impact analysis?",
        options: [
          "To list every risk the organization faces",
          "To work out how a disruption would affect each activity over time, so recovery priorities can be set",
          "To test whether the continuity plan works",
          "To decide how much insurance to buy",
        ],
        correct: 1,
        explanation: "A business impact analysis looks at the impact of a disruption over time and sets recovery priorities. Listing risks belongs to the risk assessment.",
      },
      {
        text: "What does the maximum tolerable period of disruption tell you?",
        options: [
          "The time after which the impact of not carrying out an activity becomes unacceptable",
          "The time the recovery team plans to take to restore an activity",
          "How much information can be lost without harm",
          "The longest an exercise is allowed to last",
        ],
        correct: 0,
        explanation: "The maximum tolerable period of disruption is the point at which the impact of an activity being stopped becomes unacceptable.",
      },
      {
        text: "How should the recovery time objective of an activity compare with its maximum tolerable period of disruption?",
        options: [
          "It should be longer, to allow a margin",
          "It should be exactly the same",
          "The two are unrelated",
          "It should be shorter, so the activity is back before the impact becomes unacceptable",
        ],
        correct: 3,
        explanation: "The recovery time objective is the target for resuming the activity, so it has to fall within the maximum tolerable period of disruption.",
      },
      {
        text: "What does a recovery point objective describe?",
        options: [
          "The place where staff gather after an evacuation",
          "The number of staff needed to restart an activity",
          "The point to which information must be restored for the activity to resume, which shows how much data loss can be tolerated",
          "The date of the next review of the analysis",
        ],
        correct: 2,
        explanation: "The recovery point objective is about information: how far back you can afford to restore from, and so how much recent data can be lost.",
      },
      {
        text: "Which activities does the analysis mark as the first to recover?",
        options: [
          "The ones with the largest budget",
          "The ones whose disruption would cause an unacceptable impact soonest",
          "The ones with the most staff",
          "The ones introduced most recently",
        ],
        correct: 1,
        explanation: "Priority follows impact over time: the activities that hurt the organization soonest when they stop are recovered first.",
      },
    ],
  },
  {
    id: "QUIZ-RA", area: "ra", title: "Risk assessment: the essentials",
    questions: [
      {
        text: "What is inherent risk?",
        options: [
          "The risk that remains after controls are applied",
          "The risk management has formally accepted",
          "The level of risk before any controls are taken into account",
          "The risk passed to an insurer",
        ],
        correct: 2,
        explanation: "Inherent risk is the level of a risk before controls are considered. It shows how much the organization depends on those controls.",
      },
      {
        text: "The level of a risk is usually worked out by combining which two things?",
        options: [
          "The likelihood of the event and its impact",
          "The cost of the control and the size of the budget",
          "The number of staff involved and the time of year",
          "The age of the risk and the name of its owner",
        ],
        correct: 0,
        explanation: "A risk level combines how likely the event is with how severe its consequences would be.",
      },
      {
        text: "In risk management, what is a control?",
        options: [
          "A report written after something has gone wrong",
          "The person who owns the risk",
          "The largest loss the organization could suffer",
          "A measure that maintains or changes a risk, such as a process, a policy or a device",
        ],
        correct: 3,
        explanation: "A control is any measure that maintains or modifies a risk. Controls can lower the likelihood, the impact, or both.",
      },
      {
        text: "What is residual risk?",
        options: [
          "The level of risk that remains after controls and treatment are taken into account",
          "A risk nobody has identified yet",
          "A risk that has been removed completely",
          "The level of risk before controls are considered",
        ],
        correct: 0,
        explanation: "Residual risk is what is left once the controls in place, and any treatment, are taken into account.",
      },
      {
        text: "What is risk appetite?",
        options: [
          "The total of last year's losses",
          "The amount and type of risk the organization is willing to pursue or retain",
          "The number of risks in the register",
          "The money set aside for insurance",
        ],
        correct: 1,
        explanation: "Risk appetite is the amount and type of risk the organization is prepared to pursue or retain. A residual risk above it needs treatment or a formal decision.",
      },
    ],
  },
  {
    id: "QUIZ-BCP", area: "bcp", title: "Continuity planning: the essentials",
    questions: [
      {
        text: "What is a business continuity plan for?",
        options: [
          "To record the organization's annual objectives",
          "To replace the risk register",
          "To guide the response to a disruption and the recovery of prioritised activities within agreed time frames",
          "To set out the budget for the coming year",
        ],
        correct: 2,
        explanation: "A continuity plan is the documented guide for responding to a disruption and for resuming and recovering prioritised activities in the agreed time.",
      },
      {
        text: "Which of these would you expect to find in a continuity plan?",
        options: [
          "Roles and responsibilities, when and how the plan is activated, contact details and the recovery steps for prioritised activities",
          "The full job description of every member of staff",
          "The scores of every risk in the register",
          "The minutes of every management meeting",
        ],
        correct: 0,
        explanation: "A plan has to be usable under pressure: who does what, when it is activated, how to reach people, and what to do to recover.",
      },
      {
        text: "On what basis are the recovery arrangements in a plan chosen?",
        options: [
          "Whatever is cheapest, whatever the outcome",
          "So that prioritised activities can be resumed within their recovery time objectives",
          "So that every activity is back within one hour",
          "So that no member of staff has to change location",
        ],
        correct: 1,
        explanation: "Recovery arrangements are selected to meet the recovery time objectives that came out of the business impact analysis.",
      },
      {
        text: "Who should activate a continuity plan?",
        options: [
          "Any member of staff, whenever they think fit",
          "Only an external auditor",
          "Nobody: a plan activates itself",
          "The people named in the plan with the authority to do so, using its activation criteria",
        ],
        correct: 3,
        explanation: "The plan names who has the authority to activate it and the criteria they use, so the decision is quick and clear.",
      },
      {
        text: "When should a continuity plan be reviewed and updated?",
        options: [
          "Only after a real disruption",
          "Only when the standard is revised",
          "At planned intervals, and when there is a significant change or an exercise or incident shows it needs to change",
          "Never, once it has been approved",
        ],
        correct: 2,
        explanation: "Plans go out of date. They are reviewed at planned intervals and whenever a change, an exercise or an incident shows they need it.",
      },
    ],
  },
  {
    id: "QUIZ-TEST", area: "test", title: "Testing and exercising: the essentials",
    questions: [
      {
        text: "Why are continuity plans exercised?",
        options: [
          "To check that the plans and arrangements work as intended, and to find improvements before a real disruption",
          "To find out which member of staff is to blame",
          "To replace the business impact analysis",
          "Because an exercise makes a disruption less likely",
        ],
        correct: 0,
        explanation: "An exercise validates the plan and the people's readiness, and shows what to improve while there is still time to fix it.",
      },
      {
        text: "What happens in a tabletop exercise?",
        options: [
          "All systems are switched to the recovery site",
          "The building is evacuated without warning",
          "Participants talk through a scenario and their roles using the plan, without moving people or systems",
          "Backups are restored to check the data",
        ],
        correct: 2,
        explanation: "A tabletop exercise is discussion-based: the team walks through a scenario against the plan. Nothing is actually switched over.",
      },
      {
        text: "Which type of exercise gives the most realistic evidence, but with the greatest cost and risk of disruption?",
        options: [
          "A plan walk-through",
          "A full live exercise, where people, sites and systems really move to the recovery arrangements",
          "A tabletop exercise",
          "A test of the contact list",
        ],
        correct: 1,
        explanation: "A live exercise proves the arrangements for real. It also costs the most and can itself disrupt work, so it needs careful planning.",
      },
      {
        text: "What should follow every exercise?",
        options: [
          "Nothing, if no real harm was done",
          "A new business impact analysis for every department",
          "The plan is withdrawn until the next exercise",
          "A report of the results and lessons learned, with improvement actions that have owners and dates",
        ],
        correct: 3,
        explanation: "The value of an exercise is in what changes afterwards: results and lessons are written up and the actions are followed to completion.",
      },
      {
        text: "How often does the continuity standard ISO 22301 expect exercises to be carried out?",
        options: [
          "Once, when the plan is first approved",
          "At planned intervals, and when there are significant changes",
          "Only after a real disruption",
          "Every month without exception",
        ],
        correct: 1,
        explanation: "Exercises are run at planned intervals and again when the organization, or the setting it works in, changes significantly.",
      },
    ],
  },
];

/* ─────────────────────────── The records the demonstration opens with ─────────────────────────── */

const SPECIALIST = "Amira Hassan", SPECIALIST_ROLE = "GRC Director";
const sampleLine = (at: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at, by: SPECIALIST, role: SPECIALIST_ROLE, action: `${action} (sample record)`, ...extra });

interface Seed {
  id: string;
  name: string;
  phone: string;
  dept: string;
  slot: "primary" | "backup";
  /** The date the person was confirmed in the role */
  since: string;
}

/** The confirmed champions. Sara Lin, Mariam Saleh and Jin Park are the demonstration's existing Finance and IT people. */
const CHAMPIONS: Seed[] = [
  { id: "P-001", name: "Farah Mansour", phone: "Ext. 2101", dept: "Operations", slot: "primary", since: "2026-01-12" },
  { id: "P-002", name: "Tomas Reyes", phone: "Ext. 2102", dept: "Operations", slot: "backup", since: "2026-01-12" },
  { id: "P-003", name: "Sara Lin", phone: "Ext. 2201", dept: "Finance", slot: "primary", since: "2026-01-12" },
  { id: "P-004", name: "Mariam Saleh", phone: "Ext. 2202", dept: "Finance", slot: "backup", since: "2026-01-12" },
  { id: "P-005", name: "Jin Park", phone: "Ext. 2301", dept: "Information Technology", slot: "primary", since: "2026-01-12" },
  { id: "P-006", name: "Priya Nair", phone: "Ext. 2302", dept: "Information Technology", slot: "backup", since: "2026-01-19" },
  { id: "P-007", name: "Selim Haddad", phone: "Ext. 2401", dept: "Human Capital", slot: "primary", since: "2026-01-19" },
  { id: "P-008", name: "Maya Ortega", phone: "Ext. 2501", dept: "Quality Assurance", slot: "primary", since: "2026-01-19" },
  { id: "P-010", name: "Bilal Chowdhury", phone: "Ext. 2601", dept: "Licensing & Accreditation", slot: "primary", since: "2026-01-19" },
  { id: "P-011", name: "Clara Jensen", phone: "Ext. 2701", dept: "Legal", slot: "primary", since: "2026-10-05" },
];
/** Nominated by the Head of Quality Assurance and waiting for the Risk Specialist. */
const NOMINEE = { id: "P-009", name: "Ines Duarte", phone: "Ext. 2502", dept: "Quality Assurance", at: "2026-12-11T10:15", by: "Head of Quality Assurance" };

const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.org`;
const ALL = CHAMPIONS.map((c) => c.id);
const FIRST_NINE = ALL.filter((id) => id !== "P-011");

type Steps = [Step, Step, Step, Step];
const stepsOf = ([bia, ra, bcp, test]: Steps): Record<AreaId, Step> => ({ bia, ra, bcp, test });

const ASSESSMENTS: { id: string; personId: string; kind: Assessment["kind"]; date: string; steps: Steps; note: string }[] = [
  { id: "AS-001", personId: "P-001", kind: "Initial", date: "2026-03-02", steps: [0, 1, 0, 0], note: "" },
  { id: "AS-002", personId: "P-002", kind: "Initial", date: "2026-03-02", steps: [1, 0, 0, 0], note: "" },
  { id: "AS-003", personId: "P-003", kind: "Initial", date: "2026-03-02", steps: [1, 2, 1, 0], note: "Has kept the department risk register for two years." },
  { id: "AS-004", personId: "P-004", kind: "Initial", date: "2026-03-02", steps: [0, 1, 0, 0], note: "" },
  { id: "AS-005", personId: "P-005", kind: "Initial", date: "2026-03-03", steps: [1, 1, 1, 0], note: "" },
  { id: "AS-006", personId: "P-006", kind: "Initial", date: "2026-03-03", steps: [0, 0, 0, 0], note: "New to the role." },
  { id: "AS-007", personId: "P-007", kind: "Initial", date: "2026-03-03", steps: [0, 1, 0, 0], note: "" },
  { id: "AS-008", personId: "P-008", kind: "Initial", date: "2026-03-04", steps: [0, 0, 0, 0], note: "New to the role." },
  { id: "AS-009", personId: "P-010", kind: "Initial", date: "2026-03-04", steps: [1, 1, 0, 1], note: "" },
  { id: "AS-010", personId: "P-003", kind: "Post-training", date: "2026-12-02", steps: [3, 3, 2, 4], note: "Testing and exercising taken from the quiz result of 100%." },
  { id: "AS-011", personId: "P-001", kind: "Post-training", date: "2026-12-02", steps: [2, 2, 1, 2], note: "Continuity planning still needs supervised practice." },
  { id: "AS-012", personId: "P-004", kind: "Post-training", date: "2026-12-03", steps: [1, 2, 2, 4], note: "Business impact analysis to be revisited at the January refresher." },
  { id: "AS-013", personId: "P-008", kind: "Post-training", date: "2026-12-03", steps: [1, 2, 1, 3], note: "Quiz result of 80% was pending classification. Classified as High after going through the one wrong answer." },
  { id: "AS-014", personId: "P-002", kind: "Post-training", date: "2026-12-04", steps: [2, 1, 1, 1], note: "Assessed after the two classroom sessions. No quiz taken yet." },
];

const TEST_QUIZ = QUIZ_BANK[3], BIA_QUIZ = QUIZ_BANK[0];
const blank = (quiz: Quiz): null[] => quiz.questions.map(() => null);
/** Answers with the listed questions wrong and the rest right. `upTo` leaves the later questions unanswered. */
const answersWith = (quiz: Quiz, wrong: number[], upTo = quiz.questions.length): (number | null)[] =>
  quiz.questions.map((q, i) => (i >= upTo ? null : wrong.includes(i) ? (q.correct + 1) % 4 : q.correct));

const FIRST_ROUND: { personId: string; status: QuizAssignment["status"]; wrong?: number[]; upTo?: number; score?: number; completedAt?: string; onBehalf?: boolean }[] = [
  { personId: "P-001", status: "Completed", wrong: [2, 4], score: 60, completedAt: "2026-11-18T10:20" },
  { personId: "P-003", status: "Completed", wrong: [], score: 100, completedAt: "2026-11-14T14:05" },
  { personId: "P-004", status: "Completed", score: 100, completedAt: "2026-11-27T11:00", onBehalf: true },
  { personId: "P-005", status: "Completed", wrong: [2], score: 80, completedAt: "2026-11-20T16:40" },
  { personId: "P-006", status: "Completed", score: 40, completedAt: "2026-11-28T09:30", onBehalf: true },
  { personId: "P-007", status: "In progress", wrong: [], upTo: 2 },
  { personId: "P-008", status: "Completed", wrong: [3], score: 80, completedAt: "2026-11-25T13:15" },
  { personId: "P-010", status: "Assigned" },
];

const attendanceOf = (invited: string[], absent: string[], recorded: boolean): Record<string, Attendance> =>
  Object.fromEntries(invited.map((id) => [id, recorded ? (absent.includes(id) ? "Did not attend" : "Attended") : "Invited"]));

const session = (id: string, title: string, date: string, type: TrainingSession["type"], areas: AreaId[], invited: string[], absent: string[] | null, scheduledAt: string): TrainingSession => ({
  id, title, date, type, areas, invited, attendance: attendanceOf(invited, absent ?? [], absent !== null), sample: true,
  ...(absent !== null ? { recorded: { by: SPECIALIST, at: `${date}T16:30` } } : {}),
  history: [
    sampleLine(scheduledAt, "Session scheduled", { to: `${type}, ${date}` }),
    ...(absent !== null ? [sampleLine(`${date}T16:30`, "Attendance recorded", { to: `${invited.length - absent.length} of ${invited.length} attended` })] : []),
  ],
});

/** The full set of sample records. A new copy each time, so a reset starts clean. */
export const sampleCompetence = (): CompetenceState => {
  const name = (id: string) => [...CHAMPIONS, NOMINEE].find((c) => c.id === id)?.name ?? id;

  const people: Person[] = CHAMPIONS.map((c) => ({
    id: c.id, name: c.name, email: emailOf(c.name), phone: c.phone, sample: true,
    history: [
      sampleLine(`${c.since}T09:00`, `Confirmed as ${c.slot} champion for ${c.dept}`, { to: "Confirmed" }),
      ...ASSESSMENTS.filter((a) => a.personId === c.id).map((a) => sampleLine(`${a.date}T15:00`, `${a.kind} assessment recorded`, { reason: a.note || undefined })),
    ],
  }));
  people.push({
    id: NOMINEE.id, name: NOMINEE.name, email: emailOf(NOMINEE.name), phone: NOMINEE.phone, sample: true,
    history: [{ at: NOMINEE.at, by: NOMINEE.by, role: NOMINEE.by, action: `Nominated as backup champion for ${NOMINEE.dept} (sample record)`, to: "Awaiting confirmation" }],
  });

  const slotOf = (dept: string, slot: "primary" | "backup"): RoleSlot | undefined => {
    const c = CHAMPIONS.find((x) => x.dept === dept && x.slot === slot);
    return c ? { personId: c.id, since: c.since } : undefined;
  };
  const BACKUP_GAPS: Record<string, RoleSlot> = {
    "Human Capital": { marker: "To be nominated" },
    "Quality Assurance": { marker: "To be nominated", pending: { personId: NOMINEE.id, by: NOMINEE.by, at: NOMINEE.at } },
    "Licensing & Accreditation": { marker: "Not available", markerReason: "The department's second post is vacant. Cover is agreed with the Risk Specialist until it is filled." },
    Legal: { marker: "To be nominated" },
  };
  const roles: DeptRoles[] = DEPTS.map((dept) => {
    const primary = slotOf(dept, "primary") ?? {};
    const backup = slotOf(dept, "backup") ?? BACKUP_GAPS[dept] ?? { marker: "To be nominated" as const };
    const history: ChangeEntry[] = [];
    if (primary.personId) history.push(sampleLine(`${primary.since}T09:00`, `Primary champion nominated and confirmed: ${name(primary.personId)}`, { to: name(primary.personId) }));
    if (backup.personId) history.push(sampleLine(`${backup.since}T09:00`, `Backup champion nominated and confirmed: ${name(backup.personId)}`, { to: name(backup.personId) }));
    else if (backup.marker === "Not available") history.push(sampleLine("2026-01-19T09:00", "Backup champion marked “Not available”", { to: "Not available", reason: backup.markerReason }));
    if (backup.pending) history.push({ at: backup.pending.at, by: backup.pending.by, role: backup.pending.by, action: `Backup champion nominated: ${name(backup.pending.personId)} (sample record)`, to: "Awaiting confirmation" });
    return { dept, primary, backup, history, sample: true };
  });

  const sessions: TrainingSession[] = [
    session("TS-001", "Risk and continuity foundations", "2026-03-18", "Classroom", ["bia", "ra"], FIRST_NINE, ["P-006", "P-010"], "2026-02-16T09:00"),
    session("TS-002", "Continuity planning workshop", "2026-09-23", "Classroom", ["bcp"], FIRST_NINE, ["P-007"], "2026-08-24T09:00"),
    session("TS-003", "Testing and exercising briefing", "2026-11-11", "Online", ["test"], ALL, ["P-002", "P-010"], "2026-10-12T09:00"),
    session("TS-004", "Business impact analysis refresher", "2027-01-20", "Classroom", ["bia"], ALL, null, "2026-12-14T09:30"),
  ];

  const assignedLine = (at: string, due: string) => sampleLine(at, "Quiz assigned", { to: "Assigned", changes: [{ field: "Due date", before: "None", after: due }] });
  const first: QuizAssignment[] = FIRST_ROUND.map((r, i) => {
    const who = name(r.personId);
    const history = [assignedLine("2026-11-12T09:00", "2026-12-01")];
    if (r.status === "In progress") history.push({ at: "2026-11-24T08:50", by: who, role: "Risk / BCM Champion", action: "Quiz started: answers saved, not sent (sample record)", from: "Assigned", to: "In progress" });
    if (r.status === "Completed" && r.completedAt)
      history.push(r.onBehalf
        ? sampleLine(r.completedAt, `Result recorded by the Risk Specialist on behalf of ${who}`, { from: "Assigned", to: `Completed, ${r.score}%` })
        : { at: r.completedAt, by: who, role: "Risk / BCM Champion", action: "Answers sent (sample record)", from: "In progress", to: `Completed, ${r.score}%` });
    return {
      id: `QZ-${String(i + 1).padStart(3, "0")}`, batchId: "QB-001", quizId: TEST_QUIZ.id, personId: r.personId, due: "2026-12-01", sessionId: "TS-003", assignedBy: SPECIALIST, assignedAt: "2026-11-12T09:00",
      status: r.status, answers: r.wrong ? answersWith(TEST_QUIZ, r.wrong, r.upTo) : blank(TEST_QUIZ), score: r.score, completedAt: r.completedAt, recordedBy: r.onBehalf ? SPECIALIST : undefined, previous: [], history, sample: true,
    };
  });
  const second: QuizAssignment[] = ALL.map((personId, i) => ({
    id: `QZ-${String(FIRST_ROUND.length + i + 1).padStart(3, "0")}`, batchId: "QB-002", quizId: BIA_QUIZ.id, personId, due: "2027-01-27", sessionId: "TS-004", assignedBy: SPECIALIST, assignedAt: "2026-12-14T10:00",
    status: "Assigned", answers: blank(BIA_QUIZ), previous: [], history: [assignedLine("2026-12-14T10:00", "2027-01-27")], sample: true,
  }));

  const assessments: Assessment[] = ASSESSMENTS.map((a) => ({ id: a.id, personId: a.personId, kind: a.kind, date: a.date, steps: stepsOf(a.steps), note: a.note, by: SPECIALIST, at: `${a.date}T15:00`, sample: true }));

  return { people, roles, sessions, quizzes: QUIZ_BANK, assignments: [...first, ...second], assessments };
};
