import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { resolveGraphicBounds } from "../../../../src/layout/canvas.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { resolveFacetProgramLayout } from "../../../../src/materialization/facets.js";

// A cell drawn at its share of the whole figure always keeps a plot it can be
// drawn in: never one of no width or height, and never one smaller than the
// cell's own minimum. A share that would break this is refused, and the
// figure grows only as much as its cells need.

const rows = [
  { panel: "A", row: "One", category: "u", x: 1, y: 2 },
  { panel: "B", row: "Two", category: "v", x: 2, y: 3 },
  { panel: "C", row: "One", category: "u", x: 3, y: 1 }
];
const unit = (canvas = {}) => chart()
  .createCanvas({ width: 400, height: 280, margin: { left: 80, right: 200, top: 40, bottom: 40 }, ...canvas })
  .createData({ values: rows })
  .createScatterPlot({ x: "x", y: "y", guides: false })
  .encodeColor({ field: "category" })
  .createLegend();
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return [width, height];
};

function assertDrawablePlots(program) {
  for (const child of Object.values(program.children)) {
    const plot = resolveGraphicBounds(child), [width, height] = size(child);
    const least = child.materializationConfigs.canvas.responsive?.minPlotSize ?? { width: 0, height: 0 };
    assert.ok(plot.width > 0 && plot.height > 0, `plot ${plot.width}x${plot.height}`);
    assert.ok(plot.width >= least.width - 0.5 && plot.height >= least.height - 0.5,
      `plot ${plot.width}x${plot.height} under its minimum ${least.width}x${least.height}`);
    assert.ok(plot.x >= 0 && plot.x + plot.width <= width && plot.y >= 0 && plot.y + plot.height <= height);
    for (const point of child.graphicSpec.objects.scatterPlot.items) {
      assert.ok(point.properties.x >= plot.x - 1e-9 && point.properties.x <= plot.x + plot.width + 1e-9);
    }
  }
}

test("a legend promoted to a shared one leaves every cell a plot it can be drawn in", () => {
  const facet = unit().facet({ field: "panel", values: ["A", "B"], guides: { legend: "shared" } });
  assert.deepEqual(size(facet), [400, 280]);
  assertDrawablePlots(facet);
  // The authored margins are kept for a later, larger share; the cell at this
  // share lays out its guides and plot from what they hold.
  const cell = Object.values(facet.children)[0];
  assert.deepEqual(cell.materializationConfigs.canvas.margin, { left: 80, right: 200, top: 40, bottom: 40 });
  assert.equal(resolveGraphicBounds(cell).width, 121);
  // The shared legend stays inside the figure, clear of every plot.
  const legend = resolveConcreteGraphicBounds(facet.graphicSpec, "facet-shared-legend");
  const { layout } = resolveFacetProgramLayout(facet);
  assert.ok(legend.left >= 0 && legend.right <= 400 && legend.top >= 0 && legend.bottom <= 280);
  for (const placement of layout.children) {
    const plot = resolveGraphicBounds(facet.children[placement.id]);
    assert.ok(legend.left >= placement.x + plot.x + plot.width || legend.right <= placement.x + plot.x);
  }
});

test("stating the cell's own size draws the cells with the margins their author gave", () => {
  const facet = unit().facet({ field: "panel", values: ["A", "B"], guides: { legend: "shared" } })
    .editFacetSource({ action: { method: "editCanvas", options: { width: 400, height: 280 } } });
  assert.deepEqual(size(facet), [816, 280]);
  const legend = facet.graphicSpec.objects["facet-shared-legend"].properties;
  const title = facet.graphicSpec.objects.colorLegendTitle.properties;
  assert.deepEqual([legend.x + title.x, legend.y + title.y], [624, 40]);
  for (const child of Object.values(facet.children)) {
    assert.deepEqual(size(child), [400, 280]);
    assert.equal(resolveGraphicBounds(child).width, 120);
  }
});

test("every facet form keeps each cell's plot at or above its minimum", () => {
  for (const facet of [
    unit().facet({ field: "panel", guides: { legend: "shared" } }),
    unit().facet({ field: "panel", columns: 1 }),
    unit().facetGrid({ rows: { field: "row" }, columns: { field: "panel" } }),
    unit().repeatCharts({ fields: ["x", "y"], channel: "x" })
  ]) assertDrawablePlots(facet);
});

test("a minimum plot the author states is never shared away", () => {
  const stated = unit({ margin: { left: 40, right: 100, top: 40, bottom: 40 },
    responsive: { minPlotSize: { width: 150, height: 100 } } });
  const facet = stated.facet({ field: "panel", guides: { legend: "shared" } });
  assertDrawablePlots(facet);
  for (const child of Object.values(facet.children)) assert.ok(resolveGraphicBounds(child).width >= 150);
  // The figure grows for the cells' plots, but no further than drawing every
  // cell at the unit's own 400px.
  const [width] = size(facet);
  assert.ok(width > 400 && width < 3 * 400 + 2 * 16, `${width}`);
  assert.deepEqual(facet.materializationConfigs.canvas.settledSize, { width, height: 280 });
});
