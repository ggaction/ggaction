import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { getErrorDetails } from "../../../src/diagnostics.js";
import { inspectProgram } from "../../../src/inspection.js";
import { canvasOverflowError } from "../../../src/layout/canvas.js";
import { isLayoutRefusal } from "../../../src/core/refusals.js";

const canvas = { width: 200, height: 100 };

test("only a guide short of room on a Canvas is a layout refusal", () => {
  const inside = canvasOverflowError("Legend needs room.", [{ left: 10, right: 20, top: 10, bottom: 20 }], canvas);
  assert.equal(getErrorDetails(inside).reason, "guide-space");
  const outside = canvasOverflowError("Legend needs room.", [{ left: -5, right: 20, top: 10, bottom: 120 }], canvas);
  assert.deepEqual({ ...getErrorDetails(outside).canvasOverflow }, { top: 0, right: 0, bottom: 20, left: 5 });
  assert.ok(isLayoutRefusal(inside) && isLayoutRefusal(outside));
  // No Canvas, or bounds that are not numbers, is not room to make.
  for (const missing of [undefined, { width: 0, height: 100 }, { width: Number.NaN, height: 10 }]) {
    const error = canvasOverflowError("Legend needs room.", [{ left: 1, right: 2, top: 1, bottom: 2 }], missing);
    assert.deepEqual([getErrorDetails(error).code, getErrorDetails(error).reason], ["missing-resource", "missing-resource"]);
    assert.match(error.message, /^Legend needs room\. The chart has no Canvas/);
    assert.equal(isLayoutRefusal(error), false);
  }
  for (const bounds of [[{ left: Number.NaN, right: 2, top: 1, bottom: 2 }], [{ left: 5, right: 2, top: 1, bottom: 2 }], undefined]) {
    const error = canvasOverflowError("Legend needs room.", bounds, canvas);
    assert.deepEqual([getErrorDetails(error).code, getErrorDetails(error).reason], ["invalid-value", "bad-value"]);
    assert.equal(isLayoutRefusal(error), false);
  }
});

const rows = [{ c: 1, v: 10 }, { c: 2, v: 30 }, { c: 3, v: 20 }];
const points = layout => chart().createCanvas({ ...layout, margin: { top: 0, right: 0, bottom: 0, left: 0 } })
  .createData({ values: rows }).createScatterPlot({ x: "c", y: "v", guides: false });

// Marks are placed by their author's data, scales and margins; the layout makes
// room for guides only. Mark ink past the Canvas is drawn as written, leaves
// the request's steps and the Canvas as they were, and is reported.
test("marks drawn past the Canvas edge are drawn as written and reported, on any Canvas", () => {
  for (const layout of [{}, { layout: "strict" }]) {
    const program = points(layout);
    assert.deepEqual(program.graphicSpec.objects.canvas.properties.width, 640);
    assert.deepEqual(program.materializationConfigs.canvas.margin, { top: 0, right: 0, bottom: 0, left: 0 });
    const finding = inspectProgram(program).findings.find(entry => entry.code === "drawn-outside");
    assert.equal(finding?.reason, "canvas-overflow");
    assert.match(finding.message, /reaches past the Canvas edge \(top 3 px, right 3 px, bottom 3 px, left 3 px\)/);
    // The call the finding names makes the room.
    const room = program.editCanvas({ margin: { top: 4, right: 4, bottom: 4, left: 4 } });
    assert.equal(inspectProgram(room).findings.some(entry => entry.code === "drawn-outside"), false);
  }
  // Margins fitCanvas set are margins like any other: labels created later
  // are drawn by them and reported, and the margin the finding names holds them.
  const labelled = chart().createCanvas({}).createData({ values: rows.map(row => ({ ...row, c: `c${row.c}` })) })
    .createDotPlot({ category: "c", value: "v", orientation: "vertical" })
    .fitCanvas().createMarkLabels({ id: "labels" });
  const outside = inspectProgram(labelled).findings.find(entry => entry.code === "drawn-outside");
  assert.equal(outside?.reason, "canvas-overflow");
  const margin = labelled.materializationConfigs.canvas.margin;
  const past = Number(/top (\d+(?:\.\d+)?) px/u.exec(outside.message)?.[1]);
  assert.ok(past > 0, outside.message);
  const held = labelled.editCanvas({ margin: { ...margin, top: margin.top + Math.ceil(past) } });
  assert.equal(inspectProgram(held).findings.some(entry => entry.code === "drawn-outside"), false);
  const edited = points({}).editPointMark({ opacity: 0.5 });
  assert.deepEqual(edited.trace.children.at(-1).children.map(child => child.op), ["rematerializePointMark"]);
});

test("marks past their own scale's range, which no room holds, are drawn as written and reported", () => {
  const bars = chart().createCanvas({ width: 440, height: 340, margin: 20 }).createData({ values: [{ c: "a", v: 1 }, { c: "b", v: 2 }] })
    .createBarPlot({ x: "c", y: { field: "v", scale: { domain: [0, 1] } }, guides: false });
  assert.deepEqual(bars.graphicSpec.objects.canvas.properties.width, 440);
  const finding = inspectProgram(bars).findings.find(entry => entry.code === "drawn-outside");
  assert.match(finding?.message ?? "", /reaches past the Canvas edge \(top /);
});
