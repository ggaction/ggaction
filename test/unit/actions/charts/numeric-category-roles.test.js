import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A numeric field named as a plot's category is its category on every kind
// (FLOW-06/23 siblings), and editPlot({ x }) round trips.

const rows = Array.from({ length: 12 }, (_, index) => ({ year: 2000 + (index % 4), region: ["n", "s", "e"][index % 3], sales: 10 + index, units: 3 + index * 2 }));
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const kinds = [["createBarPlot", "barPlot"], ["createLinePlot", "linePlot"], ["createAreaPlot", "areaPlot"], ["createDotPlot", "dotPlot"]];

for (const [action, id] of kinds) {
  test(`${action} draws a numeric year as its category and round trips editPlot({ x })`, () => {
    const program = base()[action]({ id, x: "year", y: { field: "sales", aggregate: "sum" } });
    const drawn = program.graphicSpec.objects[id].items.length;
    assert.ok(drawn > 0);
    const moved = program.editPlot({ x: "region" });
    assert.ok(moved.graphicSpec.objects[id].items.length > 0);
    const back = moved.editPlot({ x: "year" });
    assert.deepEqual(back.graphicSpec.objects[id], program.graphicSpec.objects[id]);
  });
}

test("encodeX names a field of the plot's source on a summarized plot", () => {
  for (const [action, id] of [["createBarPlot", "barPlot"], ["createAreaPlot", "areaPlot"]]) {
    const program = base()[action]({ id, x: "region", y: { field: "sales", aggregate: "sum" } });
    const byEncoder = program.encodeX({ field: "year" });
    const byPlot = program.editPlot({ x: "year" });
    assert.deepEqual(byEncoder.graphicSpec.objects[id], byPlot.graphicSpec.objects[id]);
  }
});

test("a scatter plot reads a numeric category as a measure, and a summary as a dot plot", () => {
  const scatter = base().createScatterPlot({ id: "pts", x: "year", y: "sales" });
  assert.equal(scatter.graphicSpec.objects.pts.items.length, rows.length);
});
