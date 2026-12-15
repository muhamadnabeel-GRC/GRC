import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AREA_IDS, CHAMPION_REQUIRED, INDICATORS, actingPerson, allowedQuiz, allowedRoles, allowedSession, apply, assessmentPrefill, assessmentsOf, champions, competenceSummary,
  competenceSummaryLine, competenceTasks, levelForScore, overallOf, personPath, personTimeline, quizOverdue, quizSuggestion, quizzesSince, scoreOf, sessionStatus, slotStatus,
  standingOf, standingText, trackerRow, trackerRows, weakestStep,
  type Actor, type AreaId, type Command, type CompetenceState, type Quiz, type Step,
} from "./competence";
import { QUIZ_BANK, sampleCompetence } from "../data/competence";

const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const committee: Actor = { name: "Risk Committee Chair", title: "Risk Committee", role: "Risk Committee", dept: "GRC" };
const headFin: Actor = { name: "Head of Finance", title: "Head of Finance", role: "Department Head", dept: "Finance" };
const headOps: Actor = { name: "Head of Operations", title: "Head of Operations", role: "Department Head", dept: "Operations" };
const champFin: Actor = { name: "Finance Champion", title: "Risk / BCM Champion · Finance", role: "Risk / BCM Champion", dept: "Finance" };
const champOps: Actor = { name: "Operations Champion", title: "Risk / BCM Champion · Operations", role: "Risk / BCM Champion", dept: "Operations" };
const staff: Actor = { name: "Alex Morgan", title: "Officer · Finance", role: "Normal Staff", dept: "Finance" };

const NOW = "2026-12-15T10:00";
const TODAY = "2026-12-15";

const quiz: Quiz = {
  id: "Q-RA", area: "ra", title: "Risk basics",
  questions: [0, 1, 2, 3, 0].map((correct, i) => ({ text: `Question ${i + 1}`, options: ["a", "b", "c", "d"] as [string, string, string, string], correct, explanation: "Because." })),
};
const quizBcp: Quiz = { ...quiz, id: "Q-BCP", area: "bcp", title: "Planning basics" };
const RIGHT = [0, 1, 2, 3, 0];

/** Two departments with nobody named yet. */
const empty = (): CompetenceState => ({
  people: [],
  roles: ["Finance", "Operations"].map((dept) => ({ dept, primary: {}, backup: { marker: "To be nominated" as const }, history: [] })),
  sessions: [], quizzes: [quiz, quizBcp], assignments: [], assessments: [],
});

const run = (s: CompetenceState, c: Command, a: Actor = specialist, now = NOW): CompetenceState => {
  const res = apply(s, c, a, now);
  assert.ok(res.ok, res.ok ? "" : res.error);
  return res.ok ? res.state : s;
};
const errorOf = (s: CompetenceState, c: Command, a: Actor = specialist, now = NOW): string => {
  const res = apply(s, c, a, now);
  assert.equal(res.ok, false, "should be refused");
  return res.ok ? "" : res.error;
};
const nominee = (name: string, over: Partial<Extract<Command, { type: "nominate" }>> = {}): Command => ({
  type: "nominate", dept: "Finance", slot: "primary", name, email: `${name.toLowerCase().replace(/ /g, ".")}@example.org`, phone: "Ext. 1", reason: "", ...over,
});
const idOf = (s: CompetenceState, name: string): string => s.people.find((p) => p.name === name)?.id ?? "";

/** Finance with a confirmed primary (Sara) and backup (Mariam), Operations with a confirmed primary (Farah). */
const staffed = (): CompetenceState => {
  let s = run(empty(), nominee("Sara Lin"));
  s = run(s, nominee("Mariam Saleh", { slot: "backup" }));
  return run(s, nominee("Farah Mansour", { dept: "Operations" }));
};
const steps = (bia: Step, ra: Step, bcp: Step, test: Step): Record<AreaId, Step> => ({ bia, ra, bcp, test });
const assess = (personId: string, kind: "Initial" | "Post-training", date: string, st: Record<AreaId, Step | null>, note = ""): Command => ({ type: "assess", personId, kind, date, steps: st, note });

describe("the indicator scale", () => {
  it("has five steps in order, from an empty pie to a full one", () => {
    assert.deepEqual(INDICATORS.map((i) => [i.no, i.competency, i.level]), [[1, "Basic", "None"], [2, "Basic", "Low"], [3, "Intermediate", "Some"], [4, "Intermediate", "High"], [5, "Advanced", "Expert"]]);
  });

  it("gives the step for a score through the threshold table, at every edge", () => {
    const step = (score: number) => {
      const l = levelForScore(score);
      return l.pending ? "pending" : l.step;
    };
    assert.equal(step(0), 0);
    assert.equal(step(19), 0);
    assert.equal(step(19.9), 0);
    assert.equal(step(20), 1);
    assert.equal(step(39), 1);
    assert.equal(step(40), 2);
    assert.equal(step(69), 2);
    assert.equal(step(70), 3);
    assert.equal(step(79), 3);
    assert.equal(step(79.9), 3);
    assert.equal(step(100), 4);
  });

  it("does not allocate 80 up to, but not including, 100: the result is pending classification", () => {
    for (const score of [80, 85, 99, 99.9]) assert.deepEqual(levelForScore(score), { pending: true });
    const full = levelForScore(100);
    assert.ok(!full.pending && full.competency === "Advanced" && full.level === "Expert");
  });

  it("names the competency and level of an allocated score", () => {
    assert.deepEqual(levelForScore(60), { pending: false, step: 2, competency: "Intermediate", level: "Some" });
    assert.deepEqual(levelForScore(10), { pending: false, step: 0, competency: "Basic", level: "None" });
  });

  it("reads a score outside 0 to 100 as the nearest end", () => {
    assert.deepEqual(levelForScore(-5), levelForScore(0));
    assert.deepEqual(levelForScore(140), levelForScore(100));
    assert.deepEqual(levelForScore(Number.NaN), levelForScore(0));
  });
});

describe("overall competency and the requirement", () => {
  it("is that of the weakest area", () => {
    assert.equal(weakestStep(steps(3, 4, 1, 2)), 1);
    assert.equal(overallOf({ steps: steps(3, 4, 1, 2) }), "Basic");
    assert.equal(overallOf({ steps: steps(2, 3, 2, 4) }), "Intermediate");
    assert.equal(overallOf({ steps: steps(4, 4, 4, 3) }), "Intermediate");
    assert.equal(overallOf({ steps: steps(4, 4, 4, 4) }), "Advanced");
  });

  it("is “Not assessed” when there is no assessment", () => {
    assert.equal(overallOf(undefined), "Not assessed");
    assert.deepEqual(standingOf(undefined, "Intermediate"), { state: "Not assessed" });
  });

  it("meets the requirement at or above the required level", () => {
    assert.deepEqual(standingOf({ steps: steps(2, 2, 3, 4) }, "Intermediate"), { state: "Meets" });
    assert.deepEqual(standingOf({ steps: steps(4, 4, 4, 4) }, "Intermediate"), { state: "Meets" });
    assert.deepEqual(standingOf({ steps: steps(0, 0, 0, 0) }, "Basic"), { state: "Meets" });
  });

  it("is a gap otherwise, naming the areas below the requirement", () => {
    const st = standingOf({ steps: steps(1, 2, 0, 3) }, "Intermediate");
    assert.deepEqual(st, { state: "Gap", areas: ["bia", "bcp"] });
    assert.equal(standingText(st), "Gap: Business impact analysis and Continuity planning");
    assert.deepEqual(standingOf({ steps: steps(3, 3, 3, 3) }, "Advanced"), { state: "Gap", areas: [...AREA_IDS] });
  });
});

describe("the role directory", () => {
  it("lets the Risk Specialist nominate, confirmed at once, with a line in the department's history", () => {
    const s = run(empty(), nominee("Sara Lin"));
    const fin = s.roles[0];
    assert.equal(slotStatus(fin.primary), "Confirmed");
    assert.equal(s.people.find((p) => p.id === fin.primary.personId)?.name, "Sara Lin");
    assert.equal(fin.primary.since, TODAY);
    assert.match(fin.history.at(-1)?.action ?? "", /nominated and confirmed: Sara Lin/);
    assert.equal(champions(s).length, 1);
  });

  it("holds a Department Head's nomination as awaiting confirmation until the Risk Specialist confirms it", () => {
    let s = run(empty(), nominee("Sara Lin"), headFin);
    assert.equal(slotStatus(s.roles[0].primary), "Awaiting confirmation");
    assert.equal(s.roles[0].primary.pending?.by, "Head of Finance");
    assert.equal(champions(s).length, 0, "not a champion until confirmed");
    assert.match(errorOf(s, { type: "confirm", dept: "Finance", slot: "primary" }, headFin), /Only the Risk Specialist can confirm/);
    s = run(s, { type: "confirm", dept: "Finance", slot: "primary" });
    assert.equal(slotStatus(s.roles[0].primary), "Confirmed");
    assert.equal(s.roles[0].primary.pending, undefined);
    assert.equal(s.roles[0].history.length, 2);
    assert.match(s.people[0].history.at(-1)?.action ?? "", /Confirmed as primary champion for Finance/);
  });

  it("refuses a nomination from anyone but the department's own Head or the Risk Specialist", () => {
    for (const who of [headOps, champFin, committee, staff]) assert.match(errorOf(empty(), nominee("Sara Lin"), who), /Only the Head of Finance or the Risk Specialist/);
  });

  it("needs a name and a work email", () => {
    assert.match(errorOf(empty(), nominee("  ")), /Give the name/);
    assert.match(errorOf(empty(), nominee("Sara Lin", { email: "sara" })), /work email/);
  });

  it("needs a reason to replace someone, and keeps the earlier holder until the replacement is confirmed", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin");
    assert.match(errorOf(s, nominee("Dana Wells"), headFin), /Give the reason for replacing Sara Lin/);
    s = run(s, nominee("Dana Wells", { reason: "Sara moves to another department." }), headFin);
    assert.equal(s.roles[0].primary.personId, sara, "Sara holds the role until the Specialist confirms");
    s = run(s, { type: "confirm", dept: "Finance", slot: "primary" });
    assert.equal(s.roles[0].primary.personId, idOf(s, "Dana Wells"));
    const last = s.roles[0].history.at(-1);
    assert.equal(last?.from, "Sara Lin");
    assert.equal(last?.to, "Dana Wells");
    assert.equal(last?.reason, "Sara moves to another department.");
    assert.match(s.people.find((p) => p.id === sara)?.history.at(-1)?.action ?? "", /Role ended: primary champion for Finance/);
  });

  it("refuses a second nomination while one is awaiting confirmation, and one person holding two roles", () => {
    const s = run(staffed(), nominee("Tomas Reyes", { dept: "Operations", slot: "backup" }), headOps);
    assert.match(errorOf(s, nominee("Lee Chan", { dept: "Operations", slot: "backup" }), headOps), /already nominated as backup champion for Operations and is awaiting confirmation/);
    assert.match(errorOf(s, nominee("Sara Lin", { slot: "backup", reason: "Swap." })), /already the primary champion for Finance/);
    assert.match(errorOf(s, nominee("Sara Lin", { reason: "Again." })), /already holds this role/);
  });

  it("lets the Risk Specialist decline a nomination, with a reason", () => {
    let s = run(empty(), nominee("Sara Lin"), headFin);
    assert.match(errorOf(s, { type: "decline", dept: "Finance", slot: "primary", reason: " " }), /Give the reason for declining/);
    assert.match(errorOf(s, { type: "decline", dept: "Finance", slot: "primary", reason: "No." }, headFin), /Only the Risk Specialist/);
    s = run(s, { type: "decline", dept: "Finance", slot: "primary", reason: "Already a champion elsewhere from January." });
    assert.equal(s.roles[0].primary.pending, undefined);
    assert.equal(slotStatus(s.roles[0].primary), "To be nominated");
    assert.match(errorOf(s, { type: "confirm", dept: "Finance", slot: "primary" }), /no nomination awaiting confirmation/);
  });

  it("marks a backup “To be nominated” or “Not available”, with a reason where it matters", () => {
    let s = staffed();
    assert.match(errorOf(s, { type: "markBackup", dept: "Operations", marker: "Not available", reason: "" }, headOps), /Give the reason no backup champion is available/);
    assert.match(errorOf(s, { type: "markBackup", dept: "Operations", marker: "To be nominated", reason: "" }, headOps), /already marked/);
    assert.match(errorOf(s, { type: "markBackup", dept: "Operations", marker: "Not available", reason: "Small team." }, headFin), /Only the Head of Operations or the Risk Specialist/);
    s = run(s, { type: "markBackup", dept: "Operations", marker: "Not available", reason: "Small team." }, headOps);
    assert.equal(slotStatus(s.roles[1].backup), "Not available");
    assert.equal(s.roles[1].backup.markerReason, "Small team.");
    // replacing a named backup needs a reason and ends that person's role
    assert.match(errorOf(s, { type: "markBackup", dept: "Finance", marker: "To be nominated", reason: "" }, headFin), /Give the reason Mariam Saleh is no longer the backup champion/);
    s = run(s, { type: "markBackup", dept: "Finance", marker: "To be nominated", reason: "Mariam left the organization." }, headFin);
    assert.equal(s.roles[0].backup.personId, undefined);
    assert.equal(s.roles[0].history.at(-1)?.from, "Mariam Saleh");
    assert.equal(champions(s).length, 2);
  });

  it("shows each person only the steps they may take", () => {
    const s = run(staffed(), nominee("Tomas Reyes", { dept: "Operations", slot: "backup" }), headOps);
    assert.deepEqual([...allowedRoles(s, "Finance", "backup", headFin)].sort(), ["mark", "nominate"]);
    assert.deepEqual([...allowedRoles(s, "Finance", "primary", headFin)], ["nominate"]);
    assert.equal(allowedRoles(s, "Finance", "primary", headOps).size, 0);
    assert.equal(allowedRoles(s, "Finance", "primary", champFin).size, 0);
    assert.deepEqual([...allowedRoles(s, "Operations", "backup", specialist)].sort(), ["confirm", "decline"]);
    assert.equal(allowedRoles(s, "Operations", "backup", headOps).size, 0, "nothing more to do while it awaits confirmation");
  });

  it("changes contact details with a history line", () => {
    const s0 = staffed();
    const sara = idOf(s0, "Sara Lin");
    assert.match(errorOf(s0, { type: "contact", personId: sara, email: "sara.lin@example.org", phone: "Ext. 1" }), /Nothing was changed/);
    assert.match(errorOf(s0, { type: "contact", personId: sara, email: "sara.lin@example.org", phone: "Ext. 9" }, headOps), /Only the Head of Finance or the Risk Specialist/);
    const s = run(s0, { type: "contact", personId: sara, email: "sara.lin@example.org", phone: "Ext. 9" }, headFin);
    assert.equal(s.people.find((p) => p.id === sara)?.phone, "Ext. 9");
    assert.deepEqual(s.people.find((p) => p.id === sara)?.history.at(-1)?.changes, [{ field: "Phone", before: "Ext. 1", after: "Ext. 9" }]);
  });
});

describe("acting as a champion in the demonstration", () => {
  it("treats the header's champion of a department as its confirmed primary champion", () => {
    const s = staffed();
    assert.equal(actingPerson(s, champFin)?.name, "Sara Lin");
    assert.equal(actingPerson(s, champOps)?.name, "Farah Mansour");
    assert.equal(actingPerson(s, headFin), undefined);
    assert.equal(actingPerson(s, specialist), undefined);
    assert.equal(actingPerson(empty(), champFin), undefined, "nobody to act as until a primary is confirmed");
  });
});

describe("training sessions", () => {
  const sessionCmd = (s: CompetenceState, over: Partial<Extract<Command, { type: "schedule" }>> = {}): Command => ({
    type: "schedule", title: "Foundations", date: "2026-12-10", kind: "Classroom", areas: ["ra", "bia"], invited: s.people.map((p) => p.id), ...over,
  });

  it("is scheduled by the Risk Specialist only, with a title, date, type, areas and invitees", () => {
    const s = staffed();
    for (const who of [headFin, champFin, committee]) assert.match(errorOf(s, sessionCmd(s), who), /Only the Risk Specialist can schedule/);
    assert.match(errorOf(s, sessionCmd(s, { title: "" })), /title/);
    assert.match(errorOf(s, sessionCmd(s, { date: "soon" })), /date/);
    assert.match(errorOf(s, sessionCmd(s, { areas: [] })), /at least one area/);
    assert.match(errorOf(s, sessionCmd(s, { invited: [] })), /who is invited/);
    assert.match(errorOf(s, sessionCmd(s, { invited: ["P-999"] })), /Only confirmed champions can be invited/);
    const next = run(s, sessionCmd(s));
    const made = next.sessions[0];
    assert.equal(made.id, "TS-001");
    assert.deepEqual(made.areas, ["bia", "ra"], "areas are kept in the guide's order");
    assert.ok(made.invited.every((id) => made.attendance[id] === "Invited"));
    assert.equal(made.history.length, 1);
  });

  it("is upcoming, then waits for attendance, then is recorded", () => {
    let s = staffed();
    s = run(s, sessionCmd(s, { date: "2027-01-20" }));
    const future = s.sessions[0];
    assert.equal(sessionStatus(future, TODAY), "Upcoming");
    assert.equal(allowedSession(future, specialist, TODAY).size, 0);
    const all = Object.fromEntries(future.invited.map((id) => [id, "Attended" as const]));
    assert.match(errorOf(s, { type: "attendance", sessionId: "TS-001", marks: all, reason: "" }), /has not taken place yet/);
    assert.equal(sessionStatus(future, "2027-01-20"), "Attendance to record");
    assert.deepEqual([...allowedSession(future, specialist, "2027-01-21")], ["attendance"]);
    assert.equal(allowedSession(future, headFin, "2027-01-21").size, 0);
  });

  it("records who attended: everyone invited is marked, and only the Risk Specialist does it", () => {
    let s = staffed();
    s = run(s, sessionCmd(s));
    const [a, b, c] = s.sessions[0].invited;
    assert.match(errorOf(s, { type: "attendance", sessionId: "TS-001", marks: { [a]: "Attended" }, reason: "" }, headFin), /Only the Risk Specialist/);
    assert.match(errorOf(s, { type: "attendance", sessionId: "TS-001", marks: { [a]: "Attended", [b]: "Invited" }, reason: "" }), /Still to mark: Mariam Saleh and Farah Mansour/);
    s = run(s, { type: "attendance", sessionId: "TS-001", marks: { [a]: "Attended", [b]: "Did not attend", [c]: "Attended" }, reason: "" });
    assert.equal(sessionStatus(s.sessions[0], TODAY), "Attendance recorded");
    assert.equal(s.sessions[0].history.at(-1)?.to, "2 of 3 attended");
    assert.equal(trackerRow(s, a, TODAY)?.attended, 1);
    assert.equal(trackerRow(s, b, TODAY)?.attended, 0);
    assert.equal(trackerRow(s, b, TODAY)?.held, 1);
  });

  it("corrects recorded attendance only with a reason, keeping what changed", () => {
    let s = staffed();
    s = run(s, sessionCmd(s));
    const [a, b, c] = s.sessions[0].invited;
    const marks = { [a]: "Attended" as const, [b]: "Did not attend" as const, [c]: "Attended" as const };
    s = run(s, { type: "attendance", sessionId: "TS-001", marks, reason: "" });
    assert.deepEqual([...allowedSession(s.sessions[0], specialist, TODAY)], ["correct"]);
    assert.match(errorOf(s, { type: "attendance", sessionId: "TS-001", marks, reason: "Typo" }), /Nothing was changed/);
    assert.match(errorOf(s, { type: "attendance", sessionId: "TS-001", marks: { ...marks, [b]: "Attended" }, reason: "" }), /reason for correcting/);
    s = run(s, { type: "attendance", sessionId: "TS-001", marks: { ...marks, [b]: "Attended" }, reason: "Joined late; signed the sheet." });
    assert.deepEqual(s.sessions[0].history.at(-1)?.changes, [{ field: "Mariam Saleh", before: "Did not attend", after: "Attended" }]);
  });
});

describe("quizzes", () => {
  const assigned = (): CompetenceState => {
    const s = staffed();
    return run(s, { type: "assign", quizId: "Q-RA", people: [idOf(s, "Sara Lin"), idOf(s, "Mariam Saleh")], due: "2026-12-31" });
  };
  const saraQuiz = (s: CompetenceState) => s.assignments.find((q) => q.personId === idOf(s, "Sara Lin"))!;
  const mariamQuiz = (s: CompetenceState) => s.assignments.find((q) => q.personId === idOf(s, "Mariam Saleh"))!;

  it("is assigned by the Risk Specialist only, to confirmed champions, with a due date that has not passed", () => {
    const s = staffed();
    const people = [idOf(s, "Sara Lin")];
    for (const who of [headFin, champFin]) assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people, due: "2026-12-31" }, who), /Only the Risk Specialist can assign a quiz/);
    assert.match(errorOf(s, { type: "assign", quizId: "nope", people, due: "2026-12-31" }), /Choose a quiz/);
    assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people: [], due: "2026-12-31" }), /Choose who takes the quiz/);
    assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people, due: "2026-12-01" }), /cannot be in the past/);
    assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people, due: "2026-12-31", sessionId: "TS-404" }), /no longer exists/);
    assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people: ["P-999"], due: "2026-12-31" }), /Only confirmed champions can be given a quiz/);
  });

  it("starts as Assigned, one record per person in one batch, and is not given twice while open", () => {
    const s = assigned();
    assert.deepEqual(s.assignments.map((q) => [q.id, q.batchId, q.status]), [["QZ-001", "QB-001", "Assigned"], ["QZ-002", "QB-001", "Assigned"]]);
    assert.deepEqual(saraQuiz(s).answers, [null, null, null, null, null]);
    assert.match(errorOf(s, { type: "assign", quizId: "Q-RA", people: [idOf(s, "Sara Lin")], due: "2027-01-31" }), /Sara Lin already has this quiz to take/);
    const other = run(s, { type: "assign", quizId: "Q-BCP", people: [idOf(s, "Sara Lin")], due: "2027-01-31" });
    assert.equal(other.assignments.at(-1)?.batchId, "QB-002");
  });

  it("is overdue once the due date has passed and it is not completed", () => {
    assert.equal(quizOverdue({ status: "Assigned", due: "2026-12-14" }, TODAY), true);
    assert.equal(quizOverdue({ status: "In progress", due: "2026-12-14" }, TODAY), true);
    assert.equal(quizOverdue({ status: "Assigned", due: "2026-12-15" }, TODAY), false);
    assert.equal(quizOverdue({ status: "Completed", due: "2026-12-01" }, TODAY), false);
  });

  it("can be answered only by the person it is assigned to", () => {
    const s = assigned();
    const q = saraQuiz(s);
    for (const who of [champOps, headFin, specialist, staff]) assert.match(errorOf(s, { type: "saveAnswers", assignmentId: q.id, answers: RIGHT }, who), /Only Sara Lin can answer this quiz/);
    assert.deepEqual([...allowedQuiz(s, q, champFin)], ["take"]);
    assert.equal(allowedQuiz(s, q, champOps).size, 0);
    assert.equal(allowedQuiz(s, mariamQuiz(s), champFin).size, 0, "a backup champion has no sign-in in the demonstration");
    assert.deepEqual([...allowedQuiz(s, q, specialist)], ["recordResult"]);
  });

  it("moves to In progress when answers are saved but not sent", () => {
    let s = assigned();
    s = run(s, { type: "saveAnswers", assignmentId: "QZ-001", answers: [0, 1, null, null, null] }, champFin);
    assert.equal(saraQuiz(s).status, "In progress");
    assert.deepEqual(saraQuiz(s).answers, [0, 1, null, null, null]);
    assert.equal(saraQuiz(s).score, undefined);
    assert.equal(saraQuiz(s).history.at(-1)?.by, "Sara Lin", "the history names the person, not the demo sign-in");
    const lines = saraQuiz(s).history.length;
    s = run(s, { type: "saveAnswers", assignmentId: "QZ-001", answers: [0, 1, 2, null, 9] }, champFin);
    assert.equal(saraQuiz(s).history.length, lines, "a later save adds no further line");
    assert.deepEqual(saraQuiz(s).answers, [0, 1, 2, null, null], "an answer that is not one of the four options is dropped");
  });

  it("is sent only when every question is answered, and the score is the percentage of correct answers", () => {
    let s = assigned();
    assert.match(errorOf(s, { type: "send", assignmentId: "QZ-001", answers: [0, 1, null, 3, null] }, champFin), /2 questions are still to answer/);
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: [0, 1, 2, 0, 1] }, champFin);
    const q = saraQuiz(s);
    assert.equal(q.status, "Completed");
    assert.equal(q.score, 60);
    assert.equal(q.completedAt, NOW);
    assert.equal(q.history.at(-1)?.to, "Completed, 60%");
    assert.equal(scoreOf(quiz, RIGHT), 100);
    assert.equal(scoreOf(quiz, [0, 1, 2, 3, 3]), 80);
    assert.equal(scoreOf(quiz, [3, 3, 3, 0, 3]), 0);
  });

  it("allows one attempt: a sent quiz cannot be changed", () => {
    const s = run(assigned(), { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin);
    assert.match(errorOf(s, { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin), /can no longer be changed/);
    assert.match(errorOf(s, { type: "saveAnswers", assignmentId: "QZ-001", answers: RIGHT }, champFin), /can no longer be changed/);
    assert.equal(allowedQuiz(s, saraQuiz(s), champFin).size, 0);
  });

  it("suggests a step for its area without changing the person's competency", () => {
    let s = assigned();
    assert.equal(quizSuggestion(saraQuiz(s)), undefined);
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: [0, 1, 2, 3, 3] }, champFin);
    assert.deepEqual(quizSuggestion(saraQuiz(s)), { pending: true }, "80% is pending classification");
    assert.equal(s.assessments.length, 0);
    assert.equal(trackerRow(s, idOf(s, "Sara Lin"), TODAY)?.overall, "Not assessed");
  });

  it("can be reopened by the Risk Specialist with a reason, keeping the earlier result", () => {
    let s = run(assigned(), { type: "send", assignmentId: "QZ-001", answers: [0, 1, 2, 0, 1] }, champFin);
    assert.deepEqual([...allowedQuiz(s, saraQuiz(s), specialist)], ["reopen"]);
    assert.match(errorOf(s, { type: "reopen", assignmentId: "QZ-001", reason: "" }), /Give the reason for reopening/);
    assert.match(errorOf(s, { type: "reopen", assignmentId: "QZ-001", reason: "Connection dropped." }, headFin), /Only the Risk Specialist can reopen/);
    assert.match(errorOf(s, { type: "reopen", assignmentId: "QZ-002", reason: "Why not." }), /Only a completed quiz can be reopened/);
    assert.match(errorOf(s, { type: "reopen", assignmentId: "QZ-001", reason: "Connection dropped." }, specialist, "2027-01-05T09:00"), /new due date/);
    s = run(s, { type: "reopen", assignmentId: "QZ-001", reason: "Connection dropped.", due: "2027-01-15" });
    const q = saraQuiz(s);
    assert.equal(q.status, "Assigned");
    assert.equal(q.score, undefined);
    assert.equal(q.due, "2027-01-15");
    assert.deepEqual(q.previous, [{ score: 60, completedAt: NOW, recordedBy: undefined }]);
    assert.equal(q.history.at(-1)?.reason, "Connection dropped.");
    assert.equal(q.history.at(-1)?.from, "Completed, 60%");
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin, "2026-12-16T09:00");
    assert.equal(saraQuiz(s).score, 100);
  });

  it("lets the Risk Specialist record a result on someone's behalf, marked as such", () => {
    let s = assigned();
    const q = mariamQuiz(s);
    assert.match(errorOf(s, { type: "recordResult", assignmentId: q.id, correct: 4 }, headFin), /Only the Risk Specialist can record a quiz result/);
    assert.match(errorOf(s, { type: "recordResult", assignmentId: q.id, correct: 6 }), /from 0 to 5/);
    assert.match(errorOf(s, { type: "recordResult", assignmentId: q.id, correct: 2.5 }), /from 0 to 5/);
    s = run(s, { type: "recordResult", assignmentId: q.id, correct: 2 });
    const done = mariamQuiz(s);
    assert.equal(done.status, "Completed");
    assert.equal(done.score, 40);
    assert.equal(done.recordedBy, "Amira Hassan");
    assert.match(done.history.at(-1)?.action ?? "", /recorded by the Risk Specialist on behalf of Mariam Saleh/);
    assert.match(errorOf(s, { type: "recordResult", assignmentId: q.id, correct: 5 }), /already completed/);
  });
});

describe("assessments", () => {
  const s0 = staffed();
  const sara = idOf(s0, "Sara Lin");

  it("are recorded by the Risk Specialist only", () => {
    for (const who of [headFin, champFin, committee, staff]) assert.match(errorOf(s0, assess(sara, "Initial", "2026-03-02", steps(1, 1, 0, 0)), who), /Only the Risk Specialist can record an assessment/);
  });

  it("need a date that is not in the future and a step for every area", () => {
    assert.match(errorOf(s0, assess(sara, "Initial", "", steps(1, 1, 0, 0))), /Give the date/);
    assert.match(errorOf(s0, assess(sara, "Initial", "2026-12-16", steps(1, 1, 0, 0))), /cannot be in the future/);
    assert.match(errorOf(s0, assess(sara, "Initial", "2026-03-02", { bia: 1, ra: null, bcp: 0, test: null })), /Choose the step for Risk assessment and Testing and exercising/);
    assert.match(errorOf(s0, assess("P-999", "Initial", "2026-03-02", steps(1, 1, 0, 0))), /no longer listed/);
  });

  it("are for confirmed champions", () => {
    const s = run(s0, nominee("Tomas Reyes", { dept: "Operations", slot: "backup" }), headOps);
    assert.match(errorOf(s, assess(idOf(s, "Tomas Reyes"), "Initial", "2026-03-02", steps(0, 0, 0, 0))), /does not hold a confirmed champion role/);
  });

  it("are each kept, so the first and the latest can be compared", () => {
    let s = run(s0, assess(sara, "Initial", "2026-03-02", steps(1, 2, 1, 0), "Keeps the register."));
    assert.equal(s.assessments[0].id, "AS-001");
    assert.equal(s.assessments[0].by, "Amira Hassan");
    let row = trackerRow(s, sara, TODAY)!;
    assert.equal(row.initial?.id, "AS-001");
    assert.equal(row.latest, undefined);
    assert.equal(row.overall, "Basic");
    assert.deepEqual(row.standing, { state: "Gap", areas: ["bia", "bcp", "test"] });
    assert.match(errorOf(s, assess(sara, "Initial", "2026-12-01", steps(2, 2, 2, 2))), /record this one as Post-training/);
    assert.match(errorOf(s, assess(sara, "Post-training", "2026-02-01", steps(2, 2, 2, 2))), /cannot be before the last assessment/);
    s = run(s, assess(sara, "Post-training", "2026-12-02", steps(3, 3, 2, 4)));
    row = trackerRow(s, sara, TODAY)!;
    assert.equal(assessmentsOf(s, sara).length, 2);
    assert.equal(row.initial?.id, "AS-001");
    assert.equal(row.latest?.id, "AS-002");
    assert.equal(row.overall, "Intermediate");
    assert.deepEqual(row.standing, { state: "Meets" });
    const last = s.people.find((p) => p.id === sara)?.history.at(-1);
    assert.equal(last?.from, "Basic");
    assert.equal(last?.to, "Intermediate");
    assert.equal(last?.changes?.length, 4);
  });

  it("start from the quiz results since the last assessment, saying where each value came from", () => {
    let s = run(s0, assess(sara, "Initial", "2026-03-02", steps(1, 2, 1, 0)), specialist, "2026-03-02T15:00");
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara], due: "2026-12-31" });
    s = run(s, { type: "assign", quizId: "Q-BCP", people: [sara], due: "2026-12-31" });
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: [0, 1, 2, 0, 1] }, champFin, "2026-12-10T09:00"); // 60%
    s = run(s, { type: "send", assignmentId: "QZ-002", answers: [0, 1, 2, 3, 1] }, champFin, "2026-12-11T09:00"); // 80%
    assert.equal(quizzesSince(s, sara).length, 2);
    const pre = assessmentPrefill(s, sara);
    assert.equal(pre.ra.step, 2);
    assert.match(pre.ra.source, /Suggested by the quiz “Risk basics”: 60%/);
    assert.equal(pre.bcp.step, null, "80% is left for the Risk Specialist to classify");
    assert.equal(pre.bcp.pending, true);
    assert.match(pre.bcp.source, /Pending classification/);
    assert.equal(pre.bia.step, 1);
    assert.match(pre.bia.source, /Carried over from the initial assessment of 2 Mar 2026/);
    // once the assessment is recorded, those quizzes are no longer "since the last assessment"
    s = run(s, assess(sara, "Post-training", "2026-12-15", steps(1, 2, 3, 0)));
    assert.equal(quizzesSince(s, sara).length, 0);
    assert.equal(assessmentPrefill(s, sara).bcp.step, 3);
  });

  it("have nothing to start from for someone never assessed and never quizzed", () => {
    const pre = assessmentPrefill(s0, sara);
    assert.ok(AREA_IDS.every((id) => pre[id].step === null && !pre[id].pending));
  });
});

describe("tasks", () => {
  it("give a champion each quiz that is assigned and not completed", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin");
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara, idOf(s, "Farah Mansour")], due: "2026-12-31" });
    s = run(s, { type: "assign", quizId: "Q-BCP", people: [sara], due: "2026-12-20" });
    let tasks = competenceTasks(s, champFin, TODAY);
    assert.deepEqual(tasks.map((t) => [t.id, t.what, t.due, t.overdue, t.area]), [["QZ-003", "Take the quiz: Planning basics", "2026-12-20", false, "training"], ["QZ-001", "Take the quiz: Risk basics", "2026-12-31", false, "training"]]);
    tasks = competenceTasks(s, champFin, "2026-12-21");
    assert.deepEqual(tasks.map((t) => [t.id, t.overdue, t.sev]), [["QZ-003", true, "high"], ["QZ-001", false, "med"]]);
    s = run(s, { type: "send", assignmentId: "QZ-003", answers: RIGHT }, champFin);
    assert.deepEqual(competenceTasks(s, champFin, TODAY).map((t) => t.id), ["QZ-001"]);
    assert.equal(competenceTasks(s, staff, TODAY).length, 0);
  });

  it("give the Risk Specialist nominations to confirm, attendance to record, assessments to record and primary roles to fill", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin");
    assert.deepEqual(competenceTasks(s, specialist, TODAY), []);
    s = run(s, nominee("Tomas Reyes", { dept: "Operations", slot: "backup" }), headOps);
    s = run(s, { type: "schedule", title: "Foundations", date: "2026-12-10", kind: "Online", areas: ["ra"], invited: [sara] });
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara], due: "2026-12-31" });
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin);
    const whats = competenceTasks(s, specialist, TODAY).map((t) => `${t.area}: ${t.what}`);
    assert.deepEqual(whats.sort(), ["roles: Confirm the nomination of Tomas Reyes", "tracker: Record the post-training assessment for Sara Lin", "training: Record who attended the training session"]);
    // each goes away once done
    s = run(s, { type: "confirm", dept: "Operations", slot: "backup" });
    s = run(s, { type: "attendance", sessionId: "TS-001", marks: { [sara]: "Attended" }, reason: "" });
    s = run(s, assess(sara, "Post-training", TODAY, steps(2, 4, 2, 2)), specialist, "2026-12-15T11:00");
    assert.deepEqual(competenceTasks(s, specialist, TODAY), []);
    // a department with no confirmed primary champion
    const none = competenceTasks(empty(), specialist, TODAY);
    assert.deepEqual(none.map((t) => [t.id, t.what, t.sev]), [["Finance:primary", "Nominate a primary champion", "high"], ["Operations:primary", "Nominate a primary champion", "high"]]);
  });

  it("give a Department Head the backup champion that is still to be nominated in their own department", () => {
    let s = staffed();
    assert.deepEqual(competenceTasks(s, headOps, TODAY).map((t) => [t.id, t.what, t.area]), [["Operations:backup", "Nominate a backup champion", "roles"]]);
    assert.deepEqual(competenceTasks(s, headFin, TODAY), [], "Finance has a backup");
    s = run(s, { type: "markBackup", dept: "Operations", marker: "Not available", reason: "Small team." }, headOps);
    assert.deepEqual(competenceTasks(s, headOps, TODAY), [], "“Not available” is a decision, not a task");
  });
});

describe("summary", () => {
  it("counts champions, assessments, quizzes and roles to fill", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin"), farah = idOf(s, "Farah Mansour");
    s = run(s, assess(sara, "Initial", "2026-03-02", steps(2, 2, 2, 3)));
    s = run(s, assess(farah, "Initial", "2026-03-02", steps(1, 2, 2, 3)));
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara, farah], due: TODAY });
    s = run(s, nominee("Tomas Reyes", { dept: "Operations", slot: "backup" }), headOps);
    assert.deepEqual(competenceSummary(s, TODAY), { champions: 3, assessed: 2, meeting: 1, gaps: 1, quizzesOpen: 2, quizzesOverdue: 0, rolesToFill: 0, nominationsWaiting: 1 });
    assert.equal(competenceSummary(s, "2026-12-16").quizzesOverdue, 2);
    assert.equal(competenceSummary(empty(), TODAY).rolesToFill, 4);
    assert.match(competenceSummaryLine(competenceSummary(s, TODAY)), /^3 confirmed champions; 1 of 3 meet the required level \(Intermediate\), 1 have a gap and 1 are not assessed yet/);
  });
});

describe("a person's record", () => {
  it("shows the path from nomination to meeting the requirement, with the next step current", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin");
    assert.deepEqual(personPath(s, sara, TODAY).map((p) => p.state), ["done", "current", "todo", "todo", "todo", "todo"]);
    s = run(s, assess(sara, "Initial", "2026-03-02", steps(1, 2, 1, 0)), specialist, "2026-03-02T15:00");
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara], due: "2026-12-31" });
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin);
    const path = personPath(s, sara, TODAY);
    assert.deepEqual(path.map((p) => p.label), ["Nominated", "Initial assessment", "Training attended", "Quiz completed", "Post-training assessment", "Meets the requirement"]);
    assert.deepEqual(path.map((p) => p.state), ["done", "done", "current", "done", "todo", "todo"]);
    s = run(s, assess(sara, "Post-training", TODAY, steps(2, 4, 2, 2)), specialist, "2026-12-15T11:00");
    assert.deepEqual(personPath(s, sara, TODAY).map((p) => p.state), ["done", "done", "current", "done", "done", "done"]);
    assert.equal(personPath(s, sara, TODAY)[1].note, "2 Mar 2026");
    assert.deepEqual(personPath(s, "P-999", TODAY), []);
  });

  it("gathers the person's role, quiz and assessment lines in date order", () => {
    let s = staffed();
    const sara = idOf(s, "Sara Lin");
    s = run(s, { type: "assign", quizId: "Q-RA", people: [sara], due: "2026-12-31" }, specialist, "2026-12-15T10:05");
    s = run(s, { type: "send", assignmentId: "QZ-001", answers: RIGHT }, champFin, "2026-12-15T10:30");
    s = run(s, assess(sara, "Post-training", TODAY, steps(2, 4, 2, 2)), specialist, "2026-12-15T11:00");
    const lines = personTimeline(s, sara).map((h) => h.action);
    assert.deepEqual(lines, ["Confirmed as primary champion for Finance", "Quiz assigned · Risk basics", "Answers sent · Risk basics", "Post-training assessment recorded"]);
  });
});

describe("the sample records", () => {
  const s = sampleCompetence();

  it("cover seven departments, each with a confirmed primary champion", () => {
    assert.equal(s.roles.length, 7);
    assert.ok(s.roles.every((r) => slotStatus(r.primary) === "Confirmed"));
    assert.equal(champions(s).length, 10);
  });

  it("have two backups to be nominated, one not available and one nomination awaiting confirmation", () => {
    const backups = s.roles.map((r) => (r.backup.pending ? "Awaiting confirmation" : slotStatus(r.backup)));
    assert.equal(backups.filter((x) => x === "To be nominated").length, 2);
    assert.equal(backups.filter((x) => x === "Not available").length, 1);
    assert.equal(backups.filter((x) => x === "Awaiting confirmation").length, 1);
    assert.equal(backups.filter((x) => x === "Confirmed").length, 3);
  });

  it("have three sessions in 2026 with attendance recorded and one upcoming in January 2027", () => {
    const past = s.sessions.filter((x) => x.date.startsWith("2026"));
    assert.equal(past.length, 3);
    assert.deepEqual(past.map((x) => x.type).sort(), ["Classroom", "Classroom", "Online"]);
    assert.ok(past.every((x) => sessionStatus(x, TODAY) === "Attendance recorded"));
    const next = s.sessions.filter((x) => !x.date.startsWith("2026"));
    assert.equal(next.length, 1);
    assert.ok(next[0].date.startsWith("2027-01") && sessionStatus(next[0], TODAY) === "Upcoming");
    assert.ok(next[0].invited.every((id) => next[0].attendance[id] === "Invited"));
  });

  it("have a bank of one quiz per area, five questions each, four options and one right answer", () => {
    assert.deepEqual(QUIZ_BANK.map((q) => q.area).sort(), [...AREA_IDS].sort());
    for (const q of QUIZ_BANK) {
      assert.equal(q.questions.length, 5);
      for (const x of q.questions) {
        assert.equal(x.options.length, 4);
        assert.equal(new Set(x.options).size, 4);
        assert.ok(Number.isInteger(x.correct) && x.correct >= 0 && x.correct <= 3);
        assert.ok(x.explanation.length > 20);
      }
    }
  });

  it("have seeded scores that agree with the seeded answers", () => {
    for (const q of s.assignments) {
      const quiz = s.quizzes.find((x) => x.id === q.quizId)!;
      assert.equal(q.answers.length, quiz.questions.length);
      if (q.status === "Completed" && !q.recordedBy) assert.equal(scoreOf(quiz, q.answers), q.score, q.id);
      if (q.status !== "Completed") assert.equal(q.score, undefined);
    }
  });

  it("show a mix of completed, in progress and overdue quizzes, and a newly assigned one due in January 2027", () => {
    const first = s.assignments.filter((q) => q.batchId === "QB-001");
    assert.deepEqual(first.filter((q) => q.status === "Completed").map((q) => q.score).sort(), [100, 100, 40, 60, 80, 80]);
    assert.equal(first.filter((q) => q.status === "In progress").length, 1);
    assert.equal(first.filter((q) => q.status === "Assigned" && quizOverdue(q, TODAY)).length, 1);
    const second = s.assignments.filter((q) => q.batchId === "QB-002");
    assert.equal(second.length, 10);
    assert.ok(second.every((q) => q.status === "Assigned" && q.due.startsWith("2027-01")));
  });

  it("add up to the figures the tiles show", () => {
    assert.deepEqual(competenceSummary(s, TODAY), { champions: 10, assessed: 9, meeting: 1, gaps: 8, quizzesOpen: 12, quizzesOverdue: 2, rolesToFill: 2, nominationsWaiting: 1 });
    const rows = trackerRows(s, TODAY);
    assert.equal(rows.find((r) => r.standing.state === "Meets")?.person.name, "Sara Lin");
    assert.equal(rows.find((r) => r.person.name === "Sara Lin")?.overall, "Intermediate");
    assert.equal(rows.filter((r) => r.latest).length, 5, "post-training assessments for half of the champions");
    assert.equal(rows.find((r) => r.person.name === "Clara Jensen")?.overall, "Not assessed");
    assert.equal(CHAMPION_REQUIRED, "Intermediate");
  });

  it("give the Risk Specialist, a champion and a Department Head something to do", () => {
    assert.deepEqual(competenceTasks(s, specialist, TODAY).map((t) => t.what).sort(), [
      "Confirm the nomination of Ines Duarte", "Record the post-training assessment for Jin Park", "Record the post-training assessment for Priya Nair",
    ]);
    assert.deepEqual(competenceTasks(s, champFin, TODAY).map((t) => t.what), ["Take the quiz: Business impact analysis: the essentials"]);
    const hc: Actor = { name: "Human Capital Champion", title: "Champion", role: "Risk / BCM Champion", dept: "Human Capital" };
    assert.deepEqual(competenceTasks(s, hc, TODAY).map((t) => [t.what, t.overdue]), [["Finish the quiz: Testing and exercising: the essentials", true], ["Take the quiz: Business impact analysis: the essentials", false]]);
    const headLegal: Actor = { name: "Head of Legal", title: "Head of Legal", role: "Department Head", dept: "Legal" };
    assert.deepEqual(competenceTasks(s, headLegal, TODAY).map((t) => t.what), ["Nominate a backup champion"]);
    assert.deepEqual(competenceTasks(s, headFin, TODAY), []);
  });

  it("let the pending-classification result be seen where the Risk Specialist records the assessment", () => {
    const jin = s.people.find((p) => p.name === "Jin Park")!;
    const pre = assessmentPrefill(s, jin.id);
    assert.equal(pre.test.pending, true);
    assert.equal(pre.test.step, null);
    assert.equal(pre.bia.step, 1);
  });

  it("use invented people on a reserved example address only", () => {
    assert.ok(s.people.every((p) => p.email.endsWith("@example.org")));
    assert.ok(s.people.every((p) => p.sample));
  });
});
