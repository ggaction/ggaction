import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

// A facet over a facet is another facet of the same chart: the later request
// decides the partition, as a second create elsewhere revises the first. What
// the earlier facet was given beyond its partition (gap, wrapping, guide,
// scale and header decisions, the parent title) is kept unless restated.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, c) => ["a", "b"].flatMap((segment, s) =>
  [2023, 2024].map((year, y) => ({ country, segment, year, units: 3 + c * 5 + s * 3 + y, sales: 20 + c * 11 + s * 7 + y * 5 }))));
const points = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "points", x: "units", y: "sales" });
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return [width, height];
};

test("a second facet replaces the partition and equals faceting the chart once", () => {
  const unit = points();
  const twice = unit.facet({ field: "segment" }).facet({ field: "country" });
  const once = unit.facet({ field: "country" });
  assert.deepEqual(twice.compositionSpec, once.compositionSpec);
  assert.deepEqual(twice.graphicSpec, once.graphicSpec);
  assert.deepEqual(size(twice), [640, 400]);
  assert.equal(twice.trace.children.at(-1).op, "editFacetSource");
  assert.equal(twice.trace.children.at(-1).args.action.method, "facet");
});

test("what the first facet was given is kept unless the second restates it", () => {
  const first = points().encodeColor({ field: "year" })
    .facet({ field: "country", columns: 2, gap: 30, guides: { legend: "shared" } })
    .editFacetHeaders({ fontSize: 16 })
    .createTitle({ text: "Kept title" });
  const second = first.facet({ field: "segment" });
  assert.equal(second.compositionSpec.facet.field, "segment");
  assert.equal(second.compositionSpec.gap, 30);
  // Two values fit in the two columns asked for.
  assert.equal(second.compositionSpec.columns, 2);
  assert.equal(second.compositionSpec.facet.guides.legend, "shared");
  assert.equal(second.materializationConfigs.facets.facet.headers.common.fontSize, 16);
  assert.equal(second.semanticSpec.title.text, "Kept title");
  assert.deepEqual(size(second), [640, 400]);
  const restated = first.facet({ field: "segment", gap: 8 });
  assert.equal(restated.compositionSpec.gap, 8);
});

test("the facet kind can change: wrap to grid, grid to wrap, repeat to facet", () => {
  const grid = points().facet({ field: "segment", gap: 24 })
    .facetGrid({ rows: { field: "segment" }, columns: { field: "year" } });
  assert.equal(grid.compositionSpec.facet.grid.rows.field, "segment");
  assert.equal(grid.compositionSpec.gap, 24);
  assert.equal(grid.compositionSpec.children.length, 4);
  const wrapped = grid.facet({ field: "country" });
  assert.equal(wrapped.compositionSpec.facet.grid, undefined);
  assert.deepEqual(wrapped.compositionSpec.facet.values, ["JP", "KR", "US", "DE"]);
  const repeated = points().repeatCharts({ channel: "x", fields: ["units", "year"] });
  const faceted = repeated.facet({ field: "segment" });
  assert.equal(faceted.compositionSpec.facet.repeat, undefined);
  // The repeated channel's own policy belonged to the repeat.
  assert.equal(faceted.compositionSpec.facet.scales.x, "shared");
  assert.deepEqual(faceted.children[faceted.compositionSpec.children[0]].semanticSpec.layers[0].encoding.x.field, "units");
  for (const program of [grid, wrapped, faceted]) assert.deepEqual(size(program), [640, 400]);
});

test("a second facet that cannot be made leaves the first unchanged", () => {
  const first = points().facet({ field: "segment" });
  const snapshot = stateSnapshot(first.compositionSpec);
  assert.throws(() => first.facet({ field: "missing" }));
  assertStateUnchanged(first.compositionSpec, snapshot);
});
