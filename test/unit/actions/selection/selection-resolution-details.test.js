import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "ggaction";
import { getErrorDetails } from "../../../../src/core/diagnostics.js";

const rows = [{ x: 1, y: 2, g: "a" }, { x: 2, y: 3, g: "b" }, { x: 3, y: 1, g: "a" }];
const scatter = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "points", x: "x", y: "y" });

function rejection(call) {
  try { call(); } catch (error) { return { message: error.message, details: getErrorDetails(error) }; }
  assert.fail("expected a rejection");
}

test("a call that needs a selection on a chart without one names the action that makes it", () => {
  const { message, details } = rejection(() => scatter().highlightMarks({ target: "points", fill: "red" }));
  assert.match(message, /^Selection resolution requires an existing selection\./);
  assert.match(message, /selectMarks/);
  assert.equal(details.code, "missing-resource");
  assert.equal(details.reason, "no-selection");
  assert.equal(details.use, "selectMarks");
});
