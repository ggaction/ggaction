import assert from "node:assert/strict";
import test from "node:test";

import { witnessedOperations } from "../../support/kept-effects.js";
import { chart, hconcat } from "../../../src/index.js";

const rows = [
  { id: "a", x: 1, y: 2, group: "g1" },
  { id: "b", x: 2, y: 1, group: "g2" },
  { id: "c", x: 3, y: 3, group: "g1" }
];
const base = () => chart().createCanvas({ width: 420, height: 300 }).createData({ id: "rows", values: rows });
const witnessed = program => witnessedOperations(program).calls.reduce((all, call) => {
  all[call.op] = (all[call.op] ?? false) || call.witnessed;
  return all;
}, {});

test("a call on a resource a later call removes is not witnessed; the removal is", () => {
  const calls = witnessed(base()
    .createScatterPlot({ id: "kept", x: "x", y: "y" })
    .createTickMark({ id: "gone", data: "rows" })
    .encodeX({ target: "gone", field: "x", scale: { id: "x" } })
    .editTickMark({ target: "gone", length: 20 })
    .removeMark({ target: "gone" }));
  assert.equal(calls.createScatterPlot, true);
  assert.equal(calls.createTickMark, false);
  assert.equal(calls.editTickMark, false);
  assert.equal(calls.removeMark, true);
});

test("removing one part of a resource leaves the calls that made the rest witnessed", () => {
  // The old rule (any later remove* naming the resource) counted these as not covered.
  const calls = witnessed(base()
    .createScatterPlot({ id: "points", x: "x", y: "y" })
    .editXScale({ target: "points", nice: true })
    .jitterPoints({ target: "points", channel: "y", maxOffset: { pixels: 1 }, seed: "s" })
    .removeJitter({ target: "points" }));
  assert.equal(calls.createScatterPlot, true);
  assert.equal(calls.editXScale, true);
  assert.equal(calls.jitterPoints, false);
  assert.equal(calls.removeJitter, true);
});

test("an edit that restates the value the chart has changes nothing and is not witnessed", () => {
  const calls = witnessed(base()
    .createScatterPlot({ id: "points", x: { field: "x", scale: { nice: false } }, y: "y" })
    .editXScale({ target: "points", nice: false }));
  assert.equal(calls.editXScale, false);
});

test("an edit a later edit overwrites is not witnessed; one whose value stays is", () => {
  const calls = witnessed(base()
    .createScatterPlot({ id: "points", x: "x", y: "y" })
    .editXScale({ target: "points", nice: true })
    .editXScale({ target: "points", nice: false })
    .createTitle({ text: "First" }));
  const xEdits = witnessedOperations(base()
    .createScatterPlot({ id: "points", x: "x", y: "y" })
    .editXScale({ target: "points", nice: true })
    .editXScale({ target: "points", nice: false })).calls.filter(call => call.op === "editXScale");
  assert.deepEqual(xEdits.map(call => call.witnessed), [false, true]);
  assert.equal(calls.createTitle, true);
});

test("calls are judged in each composition child, and a removed child keeps none", () => {
  const panel = title => base().createScatterPlot({ id: "points", x: "x", y: "y" }).createTitle({ text: title });
  const program = hconcat({ id: "pair", programs: [{ id: "left", program: panel("Left") }, { id: "right", program: panel("Right") }] })
    .insertCompositionChild({ id: "extra", program: panel("Extra").editXScale({ target: "points", reverse: true }), after: "left" })
    .removeCompositionChild({ target: "extra" });
  const { calls, unseen } = witnessedOperations(program);
  assert.deepEqual(unseen, []);
  assert.equal(calls.find(call => call.op === "insertCompositionChild").witnessed, false);
  assert.equal(calls.find(call => call.op === "removeCompositionChild").witnessed, true);
  assert.equal(calls.some(call => call.op === "editXScale"), false, "the removed child's calls are not in the final chart");
  assert.equal(calls.filter(call => call.op === "createTitle").every(call => call.witnessed), true);
});
