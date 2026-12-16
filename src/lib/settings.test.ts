import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SEED_ANALYSES } from "../data/bia";
import { DEPTS } from "../data/org";
import { DEFAULT_DIVISIONS, DEFAULT_SETTINGS, changeDivisions, divisionOfDept, divisionsOf } from "./settings";

const admin = { name: "Amira Hassan", title: "Risk Specialist", role: "GRC Administrator" };
const head = { name: "Noor Aldin", title: "Head of Finance", role: "Department Head" };
const NOW = "2026-12-16T09:00";

describe("divisions: one list kept by the administrator", () => {
  it("opens with the divisions on the organization chart, and every sample analysis uses one of them", () => {
    assert.ok(DEFAULT_DIVISIONS.length >= 3);
    assert.deepEqual(divisionsOf(DEFAULT_SETTINGS), DEFAULT_DIVISIONS);
    assert.deepEqual(divisionsOf({ divisions: undefined }), DEFAULT_DIVISIONS, "data saved before the list existed falls back to the opening list");
    for (const a of SEED_ANALYSES) assert.ok(DEFAULT_DIVISIONS.includes(a.division), `${a.id} names a division that is on the list`);
  });

  it("finds the division of each department that is on the chart", () => {
    assert.equal(divisionOfDept("Finance"), "Corporate Services");
    assert.equal(divisionOfDept("Information Technology"), "Technology & Security");
    for (const d of DEPTS) assert.ok(divisionOfDept(d), `${d} sits under a division`);
    assert.equal(divisionOfDept("No such department"), undefined);
  });

  it("only the administrator changes the list", () => {
    const res = changeDivisions(DEFAULT_SETTINGS, { type: "add", name: "Strategy" }, head, NOW);
    assert.equal(res.ok, false);
  });

  it("adds a division once, with the change kept in the history", () => {
    const res = changeDivisions(DEFAULT_SETTINGS, { type: "add", name: "  Strategy & Planning " }, admin, NOW);
    assert.ok(res.ok);
    assert.equal(res.settings.divisions!.at(-1), "Strategy & Planning");
    assert.equal(res.settings.history.at(-1)!.action, "Division added: Strategy & Planning");
    assert.equal(res.settings.version, DEFAULT_SETTINGS.version, "a list change is not a new version of the rules");
    assert.equal(changeDivisions(res.settings, { type: "add", name: "strategy & planning" }, admin, NOW).ok, false, "the same name is refused, whatever the capitals");
    assert.equal(changeDivisions(DEFAULT_SETTINGS, { type: "add", name: "   " }, admin, NOW).ok, false);
  });

  it("renames a division, and refuses a name already on the list", () => {
    const [first, second] = DEFAULT_DIVISIONS;
    const res = changeDivisions(DEFAULT_SETTINGS, { type: "rename", from: first, to: "Shared Services" }, admin, NOW);
    assert.ok(res.ok);
    assert.equal(res.settings.divisions![0], "Shared Services");
    assert.equal(changeDivisions(DEFAULT_SETTINGS, { type: "rename", from: first, to: second }, admin, NOW).ok, false);
    assert.equal(changeDivisions(DEFAULT_SETTINGS, { type: "rename", from: first, to: first }, admin, NOW).ok, false);
  });

  it("does not remove a division that records use, or the last one", () => {
    const used = DEFAULT_DIVISIONS[0];
    const blocked = changeDivisions(DEFAULT_SETTINGS, { type: "remove", name: used }, admin, NOW, [used]);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.match(blocked.error, /Rename it instead/);
    const free = changeDivisions(DEFAULT_SETTINGS, { type: "remove", name: used }, admin, NOW, []);
    assert.ok(free.ok);
    assert.equal(free.settings.divisions!.includes(used), false);
    const one = { ...DEFAULT_SETTINGS, divisions: ["Only"] };
    assert.equal(changeDivisions(one, { type: "remove", name: "Only" }, admin, NOW).ok, false);
  });
});
