import assert from "node:assert/strict";
import test from "node:test";
import { chart, hconcat } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/core/diagnostics.js";
import { serializeProgram } from "../../../../src/persistence.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { walkGraphicTreeEvents } from "../../../../src/grammar/schemas/graphicTree.js";
import { clearLegendOffset } from "../../../../src/layout/compositionLegend.js";
import { resolveFacetProgramLayout } from "../../../../src/materialization/facets.js";
import { prepareSharedFacetLegend } from "../../../../src/materialization/facetGuides/preparation.js";
import { assertClose } from "../../../support/numeric-assertions.js";

// An offset its author gave a legend that a facet or concatenation draws once
// for all its views is the least distance from the plots. Where the legend
// would stand on something the views keep (an axis label, a header wider than
// its panel) it moves out past it; only an exact layout refuses.

const rows = [
  { x: 1, y: 2, panel: "A", row: "One", color: "u", value: 10 }, { x: 2, y: 3, panel: "B", row: "One", color: "v", value: 20 },
  { x: 3, y: 4, panel: "A", row: "Two", color: "u", value: 30 }, { x: 4, y: 5, panel: "B", row: "Two", color: "v", value: 40 }
];
const source = (layout, values = rows) => chart().createCanvas({ width: 500, height: 400,
  margin: { left: 150, right: 200, top: 100, bottom: 100 }, ...(layout ? { layout } : {}) })
  .createData({ values }).createScatterPlot({ x: "x", y: "y", guides: false }).encodeColor({ field: "color" });
const STACK = { field: "panel", columns: 1, spacing: "plot", gap: 40 };

const intersects = (a, b) => a.left < b.right - 1e-6 && a.right > b.left + 1e-6 && a.top < b.bottom - 1e-6 && a.bottom > b.top + 1e-6;

// The legend's ink and every other text the composed chart paints.
function ink(program) {
  const legend = [], text = [], profile = program.materializationConfigs.textMetrics;
  const visit = entry => {
    const owner = entry.ownerId ?? entry.id;
    const type = entry.object.type ?? entry.owner?.type;
    if (/legend/i.test(owner) && entry.object.type !== "canvas") {
      const bounds = resolveConcreteGraphicBounds(program.graphicSpec, owner, profile);
      if (bounds !== undefined) legend.push(bounds);
    } else if (type === "text" && entry.object.properties?.text !== "" && entry.object.properties?.opacity !== 0) {
      const bounds = resolveConcreteGraphicBounds(program.graphicSpec, entry.id, profile);
      if (bounds !== undefined) text.push(bounds);
    }
  };
  walkGraphicTreeEvents(program.graphicSpec, { enter: visit, item: visit });
  return { legend, text };
}

function assertLegendClear(program, label) {
  const { legend, text } = ink(program), { width, height } = program.graphicSpec.objects.canvas.properties;
  assert.ok(legend.length > 0, `${label}: a legend is drawn`);
  for (const bounds of legend) {
    assert.ok(bounds.left >= -1e-6 && bounds.top >= -1e-6 && bounds.right <= width + 1e-6 && bounds.bottom <= height + 1e-6,
      `${label}: the legend lies inside the Canvas`);
    assert.ok(text.every(other => !intersects(bounds, other)), `${label}: the legend stands on no other text`);
  }
}

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return undefined;
}

function assertCollisionRefusal(refused, prefix, label) {
  assert.ok(refused, `${label}: refused`);
  assert.ok(refused.error.message.startsWith(prefix), `${label}: ${refused.error.message}`);
  assert.match(refused.error.message, /editCanvas\(\{ layout: "auto" \}\)/);
  const { code, reason, optionPath, use, actual, limit } = refused.details;
  assert.deepEqual({ code, reason, optionPath, use }, { code: "invalid-value", reason: "guide-collision", optionPath: "offset", use: "editCanvas" });
  assert.ok(Number.isInteger(limit) && limit > actual, `${label}: the offset that clears it is named`);
  return limit;
}

test("the least distance is the offset written beyond what the legend would stand on", () => {
  const kept = [{ left: 100, right: 130, top: 0, bottom: 50 }, { left: 140, right: 170, top: 0, bottom: 50 },
    { left: 100, right: 400, top: 200, bottom: 250 }];
  const reach = kept.map(bounds => bounds.right - 100);
  const placed = distance => [{ left: 100 + distance, right: 160 + distance, top: 10, bottom: 40 }];
  assert.equal(clearLegendOffset(80, reach, kept, placed), 80, "an offset that stands clear is kept");
  assert.equal(clearLegendOffset(5, reach, kept, placed), 75, "past the first label, then past the second it would meet there");
  assert.equal(clearLegendOffset(0, reach, kept, placed), 70);
  assert.equal(clearLegendOffset(5, [], [], placed), 5);
});

test("a shared facet legend moves out past a header its offset would put it on", () => {
  for (const position of ["top", "bottom", "left", "right"]) {
    const unit = source().createLegend({ position, offset: 0 }), saved = serializeProgram(unit);
    const facet = unit.facet({ ...STACK, guides: { legend: "shared" } });
    assertLegendClear(facet, position);
    assert.equal(serializeProgram(unit), saved);
    // Layout edits and replays keep it clear, and the request is the same whatever came before.
    assertLegendClear(facet.editCompositionLayout({ gap: 60 }), `${position} after a layout edit`);
    assert.deepEqual(facet.editFacetGuides({ legend: false }).editFacetGuides({ legend: "shared" }).graphicSpec, facet.graphicSpec);
  }
});

test("a header wider than its panel at the edge of the facet does not refuse a legend beside it", () => {
  const long = "A facet label long enough to reach well past the right edge of the panel it heads";
  const values = ["A", "B", long].flatMap((panel, p) => ["u", "v", "w", "x", "y", "z"].map((color, c) =>
    ({ panel, color, x: 1 + p + c, y: 2 + (c * 7) % 5 })));
  const unit = source(undefined, values).createLegend({ position: "right", offset: 10 });
  const facet = unit.facet({ field: "panel", columns: 3, guides: { axes: "each", legend: "shared" } });
  assertLegendClear(facet, "long header");
  const titled = facet.createTitle({ text: "A title for the whole figure", maxWidth: 1700, wrap: "word" });
  assertLegendClear(titled, "long header with a title");
});

test("a parent legend the facet was given moves out the same way on every side", () => {
  for (const position of ["top", "bottom", "left", "right"]) {
    const unit = source().createXAxis({ title: { text: "Bottom axis" } }).createYAxis({ title: { text: "Left axis" } });
    const facet = unit.facet({ field: "panel", columns: 2, guides: { axes: "each", legend: { position, offset: 0 } } });
    assertLegendClear(facet, `created ${position}`);
    const edited = unit.facet({ field: "panel", columns: 2, guides: { axes: "each", legend: "shared" } }).editLegend({ position, offset: 0 });
    assertLegendClear(edited, `edited ${position}`);
  }
});

test("a legend two concatenated charts share moves out past the axis between it and the plots", () => {
  const plotted = () => chart().createCanvas({ plot: { width: 220, height: 220 }, margin: 240 })
    .createData({ values: rows }).createScatterPlot({ id: "p", x: "x", y: "y" })
    .encodeColor({ target: "p", field: "color" }).createLegend({ target: "p" });
  const a = plotted().editLegend({ offset: 1 }), b = plotted().editYAxis({ position: "right" });
  const programs = [{ id: "a", program: a }, { id: "b", program: b }];
  assertLegendClear(hconcat({ programs, share: { color: true }, align: "plot" }), "hconcat");
});

test("an offset that stands clear is kept as written", () => {
  for (const position of ["left", "right", "top", "bottom"]) {
    const facet = source().editCanvas({ width: 1400, height: 800 }).createLegend({ position, offset: 30 })
      .facet({ field: "panel", spacing: "plot", gap: 40, guides: { legend: "shared" } });
    const { plot } = resolveFacetProgramLayout(facet, prepareSharedFacetLegend(facet));
    const legend = resolveConcreteGraphicBounds(facet.graphicSpec, "facet-shared-legend");
    const distance = { left: plot.x - legend.right, right: legend.left - plot.x - plot.width,
      top: plot.y - legend.bottom, bottom: legend.top - plot.y - plot.height }[position];
    assertClose(distance, 30, { tolerance: 1e-6, message: `${position}: ${distance}` });
  }
});

test("an exact layout refuses the collision, typed, and both calls it names work", () => {
  const cases = {
    "shared legend": {
      prefix: "Facet shared legend overlaps retained axes or headers. ",
      build: (layout, offset) => source(layout).createLegend({ position: "top", offset }).facet({ ...STACK, guides: { legend: "shared" } }),
      loosen: offset => source("strict").createLegend({ position: "top", offset }).editCanvas({ layout: "auto" })
        .facet({ ...STACK, guides: { legend: "shared" } })
    },
    "parent legend": {
      prefix: "Facet parent legend overlaps retained axes or headers. ",
      build: (layout, offset) => source(layout).facet({ ...STACK, guides: { legend: { position: "top", offset } } }),
      loosen: offset => source("strict").editCanvas({ layout: "auto" }).facet({ ...STACK, guides: { legend: { position: "top", offset } } })
    }
  };
  for (const [label, { prefix, build, loosen }] of Object.entries(cases)) {
    const limit = assertCollisionRefusal(failure(() => build("strict", 0)), prefix, label);
    assertLegendClear(loosen(0), `${label} after editCanvas({ layout: "auto" })`);
    assertLegendClear(build("strict", limit), `${label} with the offset the refusal names`);
    assertLegendClear(build(undefined, 0), `${label} on the default layout`);
  }
});

test("an exact layout refuses a shared concatenation legend on an axis, typed", () => {
  const plotted = layout => chart().createCanvas({ plot: { width: 220, height: 220 }, margin: 240, ...(layout ? { layout } : {}) })
    .createData({ values: rows }).createScatterPlot({ id: "p", x: "x", y: "y" })
    .encodeColor({ target: "p", field: "color" }).createLegend({ target: "p" });
  const concat = (layout, offset) => hconcat({ programs: [{ id: "a", program: plotted(layout).editLegend({ offset }) },
    { id: "b", program: plotted(layout).editYAxis({ position: "right" }) }], share: { color: true }, align: "plot" });
  const limit = assertCollisionRefusal(failure(() => concat("strict", 1)),
    "Shared composition legend overlaps retained chart content. Increase its offset. ", "hconcat");
  assertLegendClear(concat("strict", limit), "hconcat with the offset the refusal names");
  assertLegendClear(concat(undefined, 1), "hconcat on the default layout");
});

test("a legend placed inside plots too small for it gives the cells the room it lacks", () => {
  const series = count => ["P0", "P1", "P2"].flatMap((panel, p) => Array.from({ length: count }, (_, index) =>
    ({ panel, color: `series ${index}`, x: index + p, y: (index * 7) % 11 })));
  const unit = (count, layout) => chart().createCanvas({ width: 600, height: 300, ...(layout ? { layout } : {}) })
    .createData({ values: series(count) }).createScatterPlot({ x: "x", y: "y" }).encodeColor({ field: "color" });
  const request = { field: "panel", columns: 3, guides: { legend: { position: "top-right" } } };
  const source = unit(12), saved = serializeProgram(source);
  const facet = source.facet(request);
  assertLegendClear(facet, "in-plot legend");
  assert.deepEqual(facet.materializationConfigs.canvas.requestedSize, { width: 600, height: 300 }, "the size asked for is kept as asked");
  assert.equal(serializeProgram(source), saved);
  // A legend no plot growth frees is refused as a layout refusal, not as an internal error.
  const refused = failure(() => unit(30).editCanvas({ width: 300, height: 200 }).facet({ field: "panel", guides: request.guides }));
  if (refused !== undefined) assert.ok(["guide-space", "guide-collision"].includes(refused.details.reason), refused.error.message);
  // An exact layout keeps its plots and the refusal: on a strict Canvas the
  // legend of twelve series has no room already where the colour is encoded,
  // and that refusal stands on every door that brings the legend.
  const strict = failure(() => unit(12, "strict").facet(request));
  assert.ok(strict);
  assert.ok(["guide-space", "canvas-overflow"].includes(strict.details.reason), strict.error.message);
});
