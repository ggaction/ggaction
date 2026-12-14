import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";

// Turning a plot reads one table for every kind: create, editPlot and
// switchMark agree on which kinds turn and how each is turned, and a turn
// moves everything tied to an axis (positions, offsets, the guides a plot
// shows) to the other one.
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: ["JP", "KR", "US"][index % 3],
  seg: ["a", "b"][index % 2],
  sales: 10 + (index * 7) % 40,
  low: index,
  high: index + 5
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const layer = (program, id = "m") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const grids = program => Object.fromEntries(Object.entries(program.semanticSpec.guides.grid ?? {})
  .filter(([, grid]) => grid !== undefined).map(([direction, grid]) => [direction, grid.scale]));
const axes = program => Object.fromEntries(Object.entries(program.semanticSpec.guides.axis ?? {})
  .filter(([, axis]) => axis !== undefined).map(([channel, axis]) => [channel, axis.scale]));
const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};

test("a density plot turns the same way made, edited or switched to", () => {
  const made = base().createDensityPlot({ id: "m", field: "sales", orientation: "horizontal" });
  const edited = base().createDensityPlot({ id: "m", field: "sales" }).editPlot({ orientation: "horizontal" });
  const switched = base().createHistogram({ id: "m", field: "sales" }).switchMark({ to: "density", orientation: "horizontal" });
  for (const program of [edited, switched]) assert.deepEqual(layer(program).encoding, layer(made).encoding);
  assert.equal(switched.materializationConfigs.plots.m.options.densityChannel, "x");
  assert.equal(switched.materializationConfigs.plots.m.roles.orientation, "horizontal");
  // The turn is a role the plot keeps: switched on, it stays on its side.
  const bins = switched.switchMark({ to: "histogram" });
  assert.equal(bins.materializationConfigs.plots.m.options.orientation, "horizontal");
  assert.equal(layer(bins).encoding.y.field, "sales");
  const back = switched.editPlot({ orientation: "vertical" });
  assert.deepEqual(layer(back).encoding, layer(base().createDensityPlot({ id: "m", field: "sales" })).encoding);
});

test("a kind the table gives one orientation is refused the same way by editPlot and switchMark", () => {
  for (const to of ["ecdf", "pie", "heatmap"]) {
    const refused = details(() => base().createBarPlot({ id: "m", x: "country", y: "sales", color: "seg" })
      .switchMark({ to, orientation: "horizontal", ...(to === "heatmap" ? { y: "seg", color: "sales" } : {}) }));
    assert.equal(refused.reason, "single-orientation", to);
    assert.equal(refused.optionPath, "orientation", to);
  }
  assert.equal(details(() => base().createECDFPlot({ id: "m", field: "sales" }).editPlot({ orientation: "horizontal" })).reason,
    "single-orientation");
});

test("a rug turned with editPlot moves its measure, its edge and its axis", () => {
  const rug = base().createRugPlot({ id: "m", x: "sales" }).editXAxis({ title: { text: "Sales" } });
  const turned = rug.editPlot({ orientation: "horizontal" });
  assert.equal(layer(turned).encoding.y.field, "sales");
  assert.equal(layer(turned).encoding.x.datum, 0);
  assert.equal(turned.materializationConfigs.plots.m.options.edge, "left");
  // The axis the field was shown with follows it, with its title.
  assert.deepEqual(Object.keys(axes(turned)), ["y"]);
  assert.match(renderToSVG(turned), /Sales/);
  const back = turned.editPlot({ orientation: "vertical" });
  assert.deepEqual(Object.keys(axes(back)), ["x"]);
  assert.equal(back.materializationConfigs.plots.m.options.edge, "bottom");
  // An axis the author removed stays removed on the other side.
  const bare = base().createRugPlot({ id: "m", x: "sales" }).removeXAxis().editPlot({ orientation: "horizontal" });
  assert.deepEqual(axes(bare), {});
  renderToSVG(bare);
});

test("an interval plot turned with editPlot keeps its gridlines and its offsets", () => {
  const made = base().createIntervalPlot({ id: "m", x: "country", y: { field: "sales", center: "mean" } });
  assert.deepEqual(grids(made), { horizontal: "mY" });
  const turned = made.editPlot({ orientation: "horizontal" });
  assert.deepEqual(grids(turned), { vertical: "mX" });
  assert.equal(layer(turned).encoding.y.field, "country");
  assert.equal(turned.materializationConfigs.plots.m.options.x.center, "mean");
  assert.equal(turned.materializationConfigs.plots.m.options.y.center, undefined);
  assert.match(renderToSVG(turned), /<line/);
  assert.deepEqual(grids(turned.editPlot({ orientation: "vertical" })), { horizontal: "mY" });
  // A position stated with its own bounds turns whole.
  const bounded = base().createIntervalPlot({ id: "m", x: "country", y: { center: "sales", lower: "low", upper: "high" } })
    .editPlot({ orientation: "horizontal" });
  assert.deepEqual(bounded.materializationConfigs.plots.m.options.x, { center: "sales", lower: "low", upper: "high" });
  // An offset within the band goes with its axis.
  const offset = base().createIntervalPlot({ id: "m", x: "country", y: { field: "sales", center: "mean" },
    xOffset: { field: "seg" }, color: "seg" }).editPlot({ orientation: "horizontal" });
  assert.deepEqual(offset.materializationConfigs.plots.m.options.yOffset, { field: "seg" });
  assert.equal(offset.materializationConfigs.plots.m.options.xOffset, undefined);
  assert.deepEqual(grids(offset), { vertical: "mX" });
});
