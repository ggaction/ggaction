import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

// A Canvas size has one meaning: the whole figure. A facet, grid or repeat
// draws one chart several times, so the size that chart had (stated or the
// default) stays the size of the figure and the cells share it. Only a size
// stated for each cell (an exact plot size, or a size said to the facet
// source) makes the figure grow with its cells.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, c) => ["a", "b"].flatMap((segment, s) =>
  [2023, 2024].map((year, y) => ({ country, segment, year, units: 3 + c * 5 + s * 3 + y, sales: 20 + c * 11 + s * 7 + y * 5 }))));
const scatter = canvas => chart().createCanvas(canvas)
  .createData({ id: "d", values: rows })
  .createScatterPlot({ id: "points", x: "units", y: "sales" });
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return [width, height];
};
const cells = program => program.compositionSpec.children.map(id => program.children[id]);

test("every facet form keeps the default Canvas as the whole figure", () => {
  assert.deepEqual(size(scatter()), [640, 400]);
  const forms = {
    wrap: scatter().facet({ field: "segment" }),
    row: scatter().facet({ field: "country" }),
    wrapped: scatter().facet({ field: "country", columns: 2 }),
    grid: scatter().facetGrid({ rows: { field: "segment" }, columns: { field: "country" } }),
    repeat: scatter().repeatCharts({ channel: "x", fields: ["units", "year"] })
  };
  for (const [form, program] of Object.entries(forms)) assert.deepEqual(size(program), [640, 400], form);
  // Two cells and one gap of 16 share the width: (640 - 16) / 2.
  assert.deepEqual(cells(forms.wrap).map(cell => size(cell)[0]), [312, 312]);
  // Four columns share it, two rows share the height.
  assert.deepEqual(new Set(cells(forms.row).map(cell => size(cell)[0])), new Set([148]));
  assert.equal(new Set(cells(forms.grid).map(cell => size(cell)[1])).size, 1);
  assert.ok(size(cells(forms.grid)[0])[1] < 200);
});

test("a stated Canvas size is the whole figure in every facet form", () => {
  const stated = { width: 500, height: 300 };
  for (const program of [
    scatter(stated).facet({ field: "segment" }),
    scatter(stated).facet({ field: "country", columns: 2 }),
    scatter(stated).facetGrid({ rows: { field: "segment" }, columns: { field: "year" } }),
    scatter(stated).repeatCharts({ channel: "y", fields: ["sales", "units"] })
  ]) assert.deepEqual(size(program), [500, 300]);
});

test("an exact plot size states each cell, and the figure grows with the cells", () => {
  const unit = scatter({ plot: { width: 200, height: 150 } });
  const one = size(unit);
  const faceted = unit.facet({ field: "segment" });
  for (const cell of cells(faceted)) assert.deepEqual(size(cell), one);
  // Two cells and the gap between them.
  assert.equal(size(faceted)[0], 2 * one[0] + 16);
  // A size said to the facet source is a size for each cell too.
  const sourced = scatter().facet({ field: "segment" })
    .editCanvas({ width: 300, target: { childPath: [], facetSource: true } });
  assert.deepEqual(cells(sourced).map(cell => size(cell)[0]), [300, 300]);
  assert.equal(size(sourced)[0], 616);
});

test("later edits share the same whole size instead of growing it", () => {
  const faceted = scatter({ width: 900, height: 400 }).facet({ field: "country", columns: 2 });
  const edits = [
    program => program.createTitle({ text: "Sales by units in four countries" }),
    program => program.encodeColor({ field: "segment" }),
    program => program.editFacetHeaders({ fontSize: 18 }),
    program => program.editCompositionLayout({ columns: 4 }),
    program => program.editCompositionLayout({ gap: 40 }),
    program => program.editFacetGuides({ axes: "outer" })
  ];
  for (const edit of edits) assert.deepEqual(size(edit(faceted)), [900, 400]);
  const steps = [faceted];
  for (const edit of edits) steps.push(edit(steps.at(-1)));
  // Four columns of coloured points, each cell holding its own legend, fit 900.
  assert.deepEqual(size(steps[4]), [900, 400]);
  // A 40px gap takes 72px that four cells at the asked height cannot give
  // back: 150px cells draw the narrowest figure at 400 (932), and narrower
  // cells stack their legends taller (130px cells: 900 wide, 571 high). The
  // figure settles at that narrowest one, not the 972 the gap alone would
  // grow it to.
  const gapped = steps[5];
  assert.deepEqual(size(gapped), [932, 400]);
  assert.deepEqual(gapped.materializationConfigs.canvas.settledSize, { width: 932, height: 400 });
  const cellsAt = width => size(gapped.editFacetSource({ action: { method: "editCanvas", options: { width } } }));
  assert.deepEqual(cellsAt(150), [932, 400]);
  assert.deepEqual(cellsAt(130), [900, 571]);
  // Outer axes leave each cell the same room here, so the figure stays the
  // closest one, never larger.
  const chained = steps[6];
  assert.deepEqual(size(chained), [932, 400]);
  assert.deepEqual(chained.materializationConfigs.canvas.requestedSize, { width: 900, height: 400 });
  // Room the cells free returns the figure to the size asked of it.
  const unlegended = chained.removeLegend();
  assert.equal(size(unlegended)[0], 900);
  assert.equal(unlegended.materializationConfigs.canvas.settledSize?.width ?? 900, 900);
  // The room a title takes comes from the cells.
  assert.ok(size(cells(edits[0](faceted))[0])[1] < size(cells(faceted)[0])[1]);
});

test("a size asked of a facet is the new whole figure", () => {
  const faceted = scatter().facet({ field: "segment" });
  assert.deepEqual(size(faceted.editCanvas({ width: 900 })), [900, 400]);
  assert.deepEqual(size(faceted.editCanvas({ width: 900, height: 500 }).createTitle({ text: "Kept" })), [900, 500]);
  assert.deepEqual(size(faceted.createCanvas({ width: 480, height: 320 })), [480, 320]);
  // Grid rows share the asked height.
  const grid = scatter().facetGrid({ rows: { field: "segment" }, columns: { field: "year" } });
  assert.deepEqual(size(grid.editCanvas({ height: 600 })), [640, 600]);
});

test("a revised dataset with a new facet value adds a cell inside the same figure", () => {
  const faceted = scatter().facet({ field: "segment" });
  const more = [...rows, { country: "JP", segment: "c", year: 2024, units: 9, sales: 40 }];
  const revised = faceted.reviseData({ values: more });
  assert.deepEqual(revised.compositionSpec.facet.values, ["a", "b", "c"]);
  assert.equal(revised.compositionSpec.children.length, 3);
  assert.equal(revised.compositionSpec.columns, 3);
  assert.deepEqual(size(revised), [640, 400]);
  // Values the author chose stay as chosen.
  const chosen = scatter().facet({ field: "segment", values: ["b"] }).reviseData({ values: more });
  assert.deepEqual(chosen.compositionSpec.facet.values, ["b"]);
});

test("cells that cannot be drawn at their share give the closest figure, and inspection says so", () => {
  const many = Array.from({ length: 9 }, (_, index) => rows.map(row => ({ ...row, day: `d${index}` }))).flat();
  const unit = chart().createCanvas({ width: 300, height: 200 }).createData({ id: "d", values: many })
    .createScatterPlot({ id: "points", x: "units", y: "sales" });
  const faceted = unit.facet({ field: "day" });
  const [width, height] = size(faceted);
  assert.ok(width > 300 && height >= 200);
  const grown = inspectProgram(faceted).findings.filter(finding => finding.code === "canvas-grown");
  assert.ok(grown.some(finding => /^The composed Canvas grew from the requested 300×200/.test(finding.message)));
  // Asking for the room the cells need settles there.
  assert.deepEqual(size(faceted.editCanvas({ width, height })), [width, height]);
});

test("a concatenation draws each view at its own size; a size asked of it is the whole figure", () => {
  const pair = hconcat({ id: "pair", programs: [{ id: "left", program: scatter() }, { id: "right", program: scatter() }] });
  // Two 640 views and the default gap.
  assert.deepEqual(size(pair), [1296, 400]);
  const asked = pair.editCanvas({ width: 900 });
  assert.deepEqual(size(asked), [900, 400]);
  // A title placed beside the views keeps the asked width.
  assert.deepEqual(size(asked.createTitle({ text: "Two views", position: "left" })), [900, 400]);
});
