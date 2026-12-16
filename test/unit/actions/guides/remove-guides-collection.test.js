import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// removeGuides and removeAxes are the symmetric removals of createGuides and
// createAxes. They run each guide kind's own removal, so a guide taken away
// stays away through editPlot and switchMark, and createGuides() brings it back.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11 });
  }
}
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const bar = () => base().createBarPlot({ id: "m", x: "c", y: "v", color: "s" });
const guides = p => ({
  axis: Object.keys(p.semanticSpec.guides?.axis ?? {}).sort(),
  grid: Object.keys(p.semanticSpec.guides?.grid ?? {}).sort(),
  legend: Object.keys(p.semanticSpec.guides?.legend ?? {}).sort()
});
const none = { axis: [], grid: [], legend: [] };

test("removeGuides removes every guide, and they stay removed through later rebuilds", () => {
  const removed = bar().removeGuides();
  assert.deepEqual(guides(removed), none);
  assert.deepEqual(guides(removed.editPlot({ aggregate: "sum" })), none);
  assert.deepEqual(guides(removed.switchMark({ to: "point" })), none);
  assert.deepEqual(guides(removed.createGuides()), guides(bar()));
});

test("removeGuides takes the kinds named true, and keeps a kind named false", () => {
  assert.deepEqual(guides(bar().removeGuides({ grid: true })), { ...guides(bar()), grid: [] });
  assert.deepEqual(guides(bar().removeGuides({ legend: false })), { ...none, legend: ["color"] });
  assert.throws(() => bar().removeGuides({ axes: "yes" }), error => getErrorDetails(error).optionPath === "axes");
});

test("removeGuides removes each mark's legend and returns an empty chart unchanged", () => {
  const two = base().createScatterPlot({ id: "m", x: "u", y: "v", color: "s" }).createLinePlot({ id: "l", x: "u", y: "v", color: "c" });
  assert.deepEqual(guides(two.removeGuides()), none);
  const once = bar().removeGuides();
  assert.deepEqual(once.removeGuides().semanticSpec, once.semanticSpec);
});

test("removeAxes removes Cartesian and polar axes alike and keeps grid and legend", () => {
  const removed = bar().removeAxes();
  assert.deepEqual(guides(removed), { ...guides(bar()), axis: [] });
  assert.deepEqual(guides(removed.switchMark({ to: "line" })).axis, []);
  const pie = base().createPiePlot({ id: "m", category: "c", value: "v" });
  assert.deepEqual(pie.removeAxes().semanticSpec, pie.semanticSpec);
});

test("removeGuides on a faceted chart removes the guides of every cell", () => {
  const faceted = bar().facet({ field: "s" }).removeGuides();
  assert.deepEqual(Object.keys(faceted.graphicSpec.objects).filter(id => /axis|legend|grid/i.test(id)), []);
});

test("restating the plot after removeGuides draws what the separate removers leave", async () => {
  const { renderToSVG } = await import("ggaction/svg");
  const shared = bar();
  const { id: _id, data: _data, ...options } = shared.materializationConfigs.plots.m.options;
  for (const [collection, separate] of [
    [shared.removeGuides(), shared.removeAxes().removeGrid().removeLegend()],
    [shared.removeGuides({ legend: true, grid: true }), shared.removeGrid().removeLegend()],
    [shared.removeGuides({ axes: false }), shared.removeGrid().removeLegend()]
  ]) {
    assert.equal(renderToSVG(collection), renderToSVG(separate));
    assert.equal(renderToSVG(collection.editPlot({ target: "m", ...options })), renderToSVG(collection));
    assert.deepEqual(collection.materializationConfigs.plots.m.options.guides, separate.materializationConfigs.plots.m.options.guides);
  }
});
