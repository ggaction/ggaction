import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// One word for a plot's orientation on every kind: "vertical" and
// "horizontal" are read by a kind that names its orientation in words of its
// own (a pyramid's apex side) as the direction that stands that way (API-12).

const rows = Array.from({ length: 12 }, (_, i) => ({ c: ["KR", "US", "JP"][i % 3], v: 10 + i * 3 }));
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const pyramid = options => base().createPyramidPlot({ id: "m", stage: "c", value: "v", ...options });
const orientation = program => program.materializationConfigs.plots.m.options.orientation;

test("a pyramid is created standing either way in the shared words", () => {
  assert.equal(orientation(pyramid({ orientation: "horizontal" })), "right");
  assert.equal(orientation(pyramid({ orientation: "vertical" })), "down");
  assert.ok(pyramid({ orientation: "horizontal" }).graphicSpec.objects.m.items.length > 0);
});

test("a pyramid turns a quarter turn, and keeps its apex side when it already stands that way", () => {
  const up = pyramid().editPlot({ orientation: "up" });
  assert.equal(orientation(up.editPlot({ orientation: "horizontal" })), "left");
  assert.equal(orientation(up.editPlot({ orientation: "vertical" })), "up");
  assert.equal(orientation(pyramid().editPlot({ orientation: "left" }).editPlot({ orientation: "vertical" })), "up");
  assert.equal(orientation(pyramid().editPlot({ orientation: "horizontal" })), "right");
});

test("the kind's own direction words still read as they did", () => {
  for (const side of ["down", "up", "right", "left"]) assert.equal(orientation(pyramid({ orientation: side })), side);
});

test("positions that stand against the stated orientation are refused with the call that states it once", async () => {
  const { getErrorDetails } = await import("ggaction/diagnostics");
  const rows = [{ c: "a", v: 1 }, { c: "b", v: 3 }];
  const program = chart().createCanvas().createData({ id: "d", values: rows });
  let details;
  try { program.createBarPlot({ orientation: "horizontal", x: "c", y: "v" }); } catch (error) { details = getErrorDetails(error); }
  assert.equal(details.reason, "role-conflict");
  assert.equal(details.use, "createBarPlot");
  const drawn = program[details.use]({ orientation: "horizontal", category: "c", value: "v" });
  assert.equal(drawn.graphicSpec.objects.barPlot.items.length, 2);
});
