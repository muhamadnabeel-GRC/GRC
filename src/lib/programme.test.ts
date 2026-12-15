import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEPTS } from "@/data/org";
import { seedRisks } from "@/data/risks";
import { CYCLE_KINDS, GOV_KINDS, GOV_RULE, PROGRAMME_KINDS, addCycle, cycleFor, doneWord, eventStatusLabel, isMeeting, kindNoun, programmeFor, recordHeld, type Actor } from "@/lib/assurance";
import { programmeCsv, programmeStatus, programmeTotals } from "@/lib/programme";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { useBcm } from "@/store/bcm";

const TODAY = "2026-12-15";
const specialist: Actor = { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" };
const state = () => { const s = useBcm.getState(); return { analyses: s.analyses, plans: s.plans, exercises: s.exercises }; };
const rows = () => programmeStatus({ depts: DEPTS, risks: seedRisks, settings: DEFAULT_SETTINGS, continuity: state() }, TODAY);

describe("programme status", () => {
  it("has one row per department, each cell with the figures behind it", () => {
    const r = rows();
    assert.deepEqual(r.map((x) => x.dept), DEPTS);
    for (const x of r) for (const c of [x.register, x.analysis, x.critical, x.plans, x.exercise, x.recoveryTest]) { assert.ok(c.text); assert.ok(c.detail); }
  });
  it("reads the stage of each impact analysis from the record", () => {
    const by = Object.fromEntries(rows().map((x) => [x.dept, x]));
    assert.equal(by.Operations.analysis.tone, "ok");
    assert.equal(by.Finance.analysis.text, "With Department Head");
    assert.equal(by.Legal.analysis.text, "Not started");
    assert.equal(by.Legal.plans.text, "Not known yet");
    assert.match(by.Legal.next, /Start the impact analysis/);
  });
  it("says nothing is outstanding only when every part is in order", () => {
    for (const x of rows()) if (!x.next) for (const c of [x.register, x.analysis, x.plans]) assert.notEqual(c.tone, "bad", `${x.dept}: ${c.text}`);
  });
  it("a department with no risks is told to register them first", () => {
    const r = programmeStatus({ depts: ["Legal"], risks: [], settings: DEFAULT_SETTINGS, continuity: state() }, TODAY)[0];
    assert.equal(r.register.text, "No risks registered");
    assert.match(r.next, /register the department's risks/);
  });
  it("totals never exceed the number of departments, and the file has a line per department", () => {
    const r = rows(), t = programmeTotals(r);
    for (const v of [t.registersCurrent, t.analysesApproved, t.plansApproved, t.clear]) assert.ok(v >= 0 && v <= t.depts);
    assert.ok(t.plansApproved <= t.plansNeeded);
    assert.equal(programmeCsv(r).split("\r\n").length, DEPTS.length + 1);
  });
});

describe("the programme plan on the calendar", () => {
  it("every kind has its guidance and its own word for done", () => {
    assert.equal(GOV_KINDS.length, CYCLE_KINDS.length + PROGRAMME_KINDS.length);
    for (const k of GOV_KINDS) assert.ok(GOV_RULE[k]);
    assert.equal(doneWord("Risk Committee meeting"), "Held");
    assert.equal(doneWord("Consolidated report"), "Delivered");
    assert.equal(doneWord("Exercise or drill"), "Completed");
    assert.equal(kindNoun("Audit or inspection"), "activity");
    assert.equal(isMeeting("Training or awareness"), true);
  });
  it("the plan uses only programme kinds and dates inside the year", () => {
    for (const p of programmeFor(2027)) { assert.ok(PROGRAMME_KINDS.includes(p.kind)); assert.match(p.due, /^2027-\d\d-\d\d$/); }
    assert.equal(new Set(programmeFor(2027).map((p) => p.title)).size, programmeFor(2027).length);
  });
  it("adding a year puts the cycle and the plan on the calendar once", () => {
    const items = [...cycleFor(2027), ...programmeFor(2027)];
    const res = addCycle(2027, [], specialist, "2026-12-15T10:00", items);
    assert.ok(res.ok);
    if (!res.ok) return;
    assert.equal(res.events.length, items.length);
    assert.equal(addCycle(2027, res.events, specialist, "2026-12-15T10:00", items).ok, false);
  });
  it("an activity is recorded as completed without attendees, a session needs them", () => {
    const base = { id: "GC-100", due: "2026-12-01", history: [] };
    const drill = recordHeld({ ...base, kind: "Exercise or drill", title: "Evacuation drill" }, { date: "2026-12-01", attendees: "", decisions: "" }, specialist, "2026-12-15T10:00");
    assert.ok(drill.ok);
    if (drill.ok) assert.equal(eventStatusLabel(drill.event, TODAY), "Completed");
    const session = recordHeld({ ...base, kind: "Training or awareness", title: "Training session" }, { date: "2026-12-01", attendees: "", decisions: "" }, specialist, "2026-12-15T10:00");
    assert.equal(session.ok, false);
  });
});
