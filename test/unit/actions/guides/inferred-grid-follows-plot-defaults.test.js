import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// What a plot's create action draws by default is what an inferred
// createGuides restores: a plot drawn without a grid unless asked (a strip,
// a beeswarm, a rug) is given none by createGuides either; every other plot
// gets back the grid it was made with.
const rows = Array.from({ length: 12 }, (_, index) => ({ c: ["a", "b", "c"][index % 3], v: 10 + index, t: index }));
const base = () => chart().createCanvas({ width: 320, height: 220 }).createData({ id: "raw", values: rows });
const grids = program => Object.fromEntries(Object.entries(program.semanticSpec.guides.grid ?? {})
  .filter(([, grid]) => grid !== undefined).map(([direction, grid]) => [direction, grid.scale]));
const axes = program => Object.keys(program.semanticSpec.guides.axis ?? {}).filter(channel =>
  program.semanticSpec.guides.axis[channel] !== undefined).sort();

const KINDS = {
  strip: () => base().createStripPlot({ id: "m", x: "c", y: "v" }),
  stripAlone: () => base().createStripPlot({ id: "m", x: "v" }),
  beeswarm: () => base().createBeeswarmPlot({ id: "m", x: "c", y: "v" }),
  rug: () => base().createRugPlot({ id: "m", x: "v" }),
  rugAlongY: () => base().createRugPlot({ id: "m", y: "v" }),
  scatter: () => base().createScatterPlot({ id: "m", x: "t", y: "v" }),
  bar: () => base().createBarPlot({ id: "m", x: "c", y: "v" }),
  box: () => base().createBoxPlot({ id: "m", x: "c", y: "v" }),
  dot: () => base().createDotPlot({ id: "m", category: "c", value: "v" }),
  histogram: () => base().createHistogram({ id: "m", field: "v" })
};

test("an inferred createGuides restores the guides each plot's create action draws", () => {
  for (const [kind, make] of Object.entries(KINDS)) {
    const made = make();
    const bare = made.removeGrid({ horizontal: true, vertical: true }).removeXAxis().removeYAxis();
    const restored = bare.createGuides();
    assert.deepEqual(grids(restored), grids(made), kind);
    assert.deepEqual(axes(restored), axes(made), kind);
  }
});

test("a plot that asked for a grid at creation gets it back, and an explicit request always draws one", () => {
  const asked = base().createStripPlot({ id: "m", x: "c", y: "v", guides: { grid: { horizontal: {} } } });
  assert.deepEqual(grids(asked), { horizontal: "y" });
  assert.deepEqual(grids(asked.removeGrid({ horizontal: true }).createGuides()), { horizontal: "y" });
  assert.deepEqual(grids(KINDS.strip().createGuides({ grid: { horizontal: {} } })), { horizontal: "y" });
  // Beside a plot that draws a grid, the grid follows that plot.
  const layered = KINDS.strip().createLinePlot({ id: "trend", x: "c", y: "v" }).removeGrid({ horizontal: true })
    .createGuides();
  assert.deepEqual(grids(layered), { horizontal: "y" });
});
