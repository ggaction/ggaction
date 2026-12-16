import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { canvasRebuildCount } from "../../../../src/materialization/planner.js";
import { DATASETS } from "../../../support/appendOnly/corpus.js";

// Settling a facet measures each distinct cell once per size it is tried at:
// the whole-chart rebuilds it costs are a constant for the unit the facet
// draws and its share search, plus a constant per cell, never a product of
// share-outs, header-room attempts and cells.

const rows = cells => Array.from({ length: cells * 6 }, (_, index) => {
  const group = Math.floor(index / 6), item = index % 6;
  return { g: `group ${group}`, c: `k${item % 3}`, v: item + 1 + group, w: (item * 7 + group) % 10 };
});

const unit = (cells, encodings = { color: "c" }) => chart().createCanvas({ width: 640, height: 400 })
  .createData({ id: "d", values: rows(cells) })
  .createScatterPlot({ id: "m", x: "v", y: "c", ...encodings });

// The rebuilds `edit` costs the program `source` already settled.
function rebuilds(source, edit) {
  const before = canvasRebuildCount();
  const result = edit(source);
  return { result, count: canvasRebuildCount() - before };
}

const facet = options => program => program.facet({ field: "g", ...options });

// What the unit and its share searches may cost, and what each cell may.
// Measured at 9, 94 and 122 for 2, 6 and 12 cells (231 and 339 before).
const UNIT = 70, PER_CELL = 6;

test("a facet with shared scales settles in a constant plus a constant per cell", () => {
  const counts = {};
  for (const cells of [2, 6, 12]) {
    const { result, count } = rebuilds(unit(cells), facet());
    assert.equal(result.compositionSpec.children.length, cells);
    assert.ok(count <= UNIT + PER_CELL * cells, `${cells} cells: ${count} rebuilds`);
    counts[cells] = count;
  }
  // Doubling the cells adds at most the cells' own constant.
  assert.ok(counts[12] - counts[6] <= PER_CELL * 6 + UNIT, `6 to 12 cells: ${counts[6]} to ${counts[12]}`);
});

test("a facet without a legend, and one with a shared legend, settle within their bounds", () => {
  for (const [label, ...build] of [
    ["no legend", unit(6, {}), facet()],
    ["shared legend", unit(6), facet({ guides: { legend: "shared" } })]
  ]) {
    const { count } = rebuilds(...build);
    // Headers wider than their cells try the header-room ladder, each rung
    // drawing the cells again (measured at 312; 950 before).
    assert.ok(count <= (label === "no legend" ? 330 : UNIT + PER_CELL * 6), `${label}: ${count} rebuilds`);
  }
});

test("independent scales make every cell distinct: each is searched once", () => {
  const { result, count } = rebuilds(unit(6), facet({ scales: { x: "independent", y: "independent" } }));
  assert.equal(result.compositionSpec.facet.scales.x, "independent");
  assert.ok(count <= UNIT + 2 * PER_CELL * 6, `${count} rebuilds`);
});

test("a facet grid and repeated charts settle within the same bound", () => {
  const grid = chart().createCanvas({ width: 640, height: 400 })
    .createData({ id: "d", values: rows(6).map((row, index) => ({ ...row, h: `h${index % 2}` })) })
    .createScatterPlot({ id: "m", x: "v", y: "c", color: "c" });
  const cells = rebuilds(grid, program => program.facetGrid({ rows: { field: "h" }, columns: { field: "c" } }));
  assert.equal(cells.result.compositionSpec.children.length, 6);
  assert.ok(cells.count <= UNIT + PER_CELL * 6, `grid: ${cells.count} rebuilds`);
  const repeated = rebuilds(unit(6), program => program.repeatCharts({ channel: "x", fields: ["v", "w"] }));
  assert.ok(repeated.count <= UNIT + PER_CELL * 2, `repeat: ${repeated.count} rebuilds`);
});

test("an edit appended to a settled facet settles it again within the bound", () => {
  const settled = unit(6).facet({ field: "g" });
  for (const [label, edit, bound] of [
    ["editPlot", program => program.editPlot({ x: "w" }), 2 * (UNIT + PER_CELL * 6)],
    ["editTitle", program => program.editTitle({ text: "Six groups" }), UNIT + PER_CELL * 6],
    ["removeFacet", program => program.removeFacet(), 10]
  ]) {
    const { count } = rebuilds(settled, edit);
    assert.ok(count <= bound, `${label}: ${count} rebuilds`);
  }
});

test("cells laid out as their unit keep the layout each measured", () => {
  const first = unit(6).facet({ field: "g" }), second = unit(6).facet({ field: "g" });
  assert.deepEqual(second.graphicSpec.objects.canvas.properties, first.graphicSpec.objects.canvas.properties);
  for (const id of first.compositionSpec.children) {
    assert.deepEqual(second.children[id].materializationConfigs.canvas, first.children[id].materializationConfigs.canvas);
  }
});

test("a facet whose restored unit needs room for its guides is still resized", () => {
  // The unit restored for a share is laid out as before when its guides do not
  // fit where they stand, so the resize is not refused for them.
  const faceted = chart().createCanvas({ width: 360, height: 260 })
    .createData({ id: "cars", values: DATASETS.cars.rows, keyField: "id" })
    .createGradientPlot({ id: "main", category: "origin", value: "mpg" })
    .facet({ field: "cylinders" });
  const resized = faceted.editCanvas({ width: 900, height: 360 });
  const canvas = resized.graphicSpec.objects.canvas.properties;
  assert.deepEqual([canvas.width, canvas.height], [900, 360]);
});
