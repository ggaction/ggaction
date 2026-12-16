import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A removal is never decided by which mark was made last: without target it
// removes the one mark there is, and with several it names them.

const rows = [{ c: "a", v: 1, u: 2 }, { c: "b", v: 3, u: 4 }, { c: "c", v: 2, u: 5 }];
const start = () => chart().createCanvas().createData({ id: "d", values: rows });
const ids = program => program.semanticSpec.layers.map(layer => layer.id);

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  assert.fail("expected a refusal");
}

test("removeMark without target removes the one mark with its labels; a reference line is not a candidate", () => {
  const program = start().createBarPlot({ id: "m", x: "c", y: "v" }).createMarkLabels({ id: "labels" })
    .createReferenceLine({ id: "goal", y: 2 });
  assert.deepEqual(ids(program.removeMark()), ["goal"]);
});

test("removeMark without target on two marks names both", () => {
  const two = start().createScatterPlot({ id: "a", x: "u", y: "v" }).createLinePlot({ id: "b", x: "u", y: "v" });
  const { error, details } = refusal(() => two.removeMark());
  assert.match(error.message, /removeMark target is ambiguous; provide target \("a" or "b"\)/);
  assert.equal(details.code, "ambiguous-resource");
  assert.deepEqual([...details.candidates], ["a", "b"]);
  assert.deepEqual(ids(two.removeMark({ target: "b" })), ["a"]);
});

test("a part of a plot is removed through the plot", () => {
  const box = start().createBoxPlot({ id: "m", x: { field: "c" }, y: { field: "v" } });
  const { details } = refusal(() => box.removeMark({ target: "mWhisker" }));
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "owned-mark");
  assert.equal(details.use, "removeMark");
  assert.equal(details.target, "m");
  assert.deepEqual(ids(box[details.use]({ target: details.target })), []);
});

test("an unknown target lists the marks there are", () => {
  const { details } = refusal(() => start().createBarPlot({ id: "m", x: "c", y: "v" }).removeMark({ target: "absent" }));
  assert.equal(details.code, "missing-resource");
  assert.equal(details.resourceId, "absent");
  assert.deepEqual([...details.candidates], ["m"]);
});

test("removing an encoding or a filter without target names the marks that have one", () => {
  const two = start().createBarPlot({ id: "bars", x: "c", y: "v", color: "c" })
    .createLinePlot({ id: "trend", x: "c", y: "v", color: "c", guides: false });
  const encoding = refusal(() => two.removeEncoding({ channel: "color" }));
  assert.equal(encoding.details.code, "ambiguous-resource");
  assert.deepEqual([...encoding.details.candidates], ["bars", "trend"]);
  const filtered = two.filterMarks({ target: "bars", field: "c", op: "oneOf", values: ["a", "b"] })
    .filterMarks({ target: "trend", field: "c", op: "oneOf", values: ["a", "b"] });
  const filter = refusal(() => filtered.removeMarkFilter());
  assert.equal(filter.details.code, "ambiguous-resource");
  assert.deepEqual([...filter.details.candidates], ["bars", "trend"]);
  // One mark that has it is removed from without a name.
  const one = start().createBarPlot({ id: "bars", x: "c", y: "v", color: "c" })
    .createLinePlot({ id: "trend", x: "c", y: "v" });
  assert.equal(one.removeEncoding({ channel: "color" }).semanticSpec.layers[0].encoding.color, undefined);
});
