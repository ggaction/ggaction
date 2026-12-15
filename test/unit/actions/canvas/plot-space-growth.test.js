import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { inspectProgram } from "ggaction/inspection";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";

import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { assertStateUnchanged } from "../../../support/program-state.js";
import { assertClose } from "../../../support/numeric-assertions.js";

// Marks and in-plot guides that need a larger plot than the Canvas leaves them
// take the same road as guides that need a larger margin: the Canvas gives up
// its margins, then grows by what the layout measured. Only `layout: "strict"`
// refuses, and it says how much plot is missing.

const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const requested = program => program.materializationConfigs.canvas.requestedSize;
const tableRows = count => Array.from({ length: count }, (_, index) => ({ name: `Row ${index}`, value: index * 3 }));
const table = (canvas, count) => chart().createCanvas(canvas).createData({ values: tableRows(count) })
  .createTablePlot({ columns: ["name", "value"] });
// Every point of a group shares one value, so the group needs its points side by side.
const swarm = (canvas, each) => chart().createCanvas(canvas)
  .createData({ values: Array.from({ length: 2 * each }, (_, index) => ({ group: index % 2 === 0 ? "A" : "B", value: 50 })) })
  .createBeeswarmPlot({ x: { field: "group", fieldType: "nominal" }, y: "value" });
const series = (count, length = 4) => Array.from({ length: count * 4 }, (_, index) => ({
  x: index % 4, y: (index * 7) % 13, group: `${"Group".padEnd(length, "p")} ${index % count}`, weight: 1 + index % 5
}));
const lines = (canvas, count, legend) => chart().createCanvas(canvas).createData({ values: series(count) })
  .createLinePlot({ x: "x", y: "y", color: "group", guides: { legend } });

function inkInsideCanvas(program) {
  const { width, height } = size(program);
  const canvas = program.graphicSpec.objects.canvas;
  for (const id of canvas.children ?? []) {
    const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
    if (bounds === undefined) continue;
    assert.ok(bounds.left >= -0.5 && bounds.top >= -0.5 && bounds.right <= width + 0.5 && bounds.bottom <= height + 0.5,
      `${id} stays on the ${width}×${height} Canvas: ${JSON.stringify(bounds)}`);
  }
}

test("a table taller than its viewport first takes the margins, then grows the Canvas by the missing rows", () => {
  const released = table({ width: 640, height: 400 }, 12);
  assert.deepEqual(size(released), { width: 640, height: 400 }, "twelve rows fit once the margins are released");
  assert.equal(requested(released), undefined);

  const grown = table({ width: 640, height: 300 }, 12);
  assert.deepEqual(requested(grown), { width: 640, height: 300 });
  assert.equal(size(grown).width, 640, "a side that already fits keeps its size");
  assert.ok(size(grown).height > 300 && size(grown).height < 420, `grown by the rows that were missing: ${size(grown).height}`);
  inkInsideCanvas(grown);
  assert.match(renderToSVG(grown), /Row 11/);

  const titled = table({ width: 640, height: 400 }, 10).createTitle({ text: "Table" });
  assert.deepEqual(size(titled), { width: 640, height: 400 });
  inkInsideCanvas(titled);
});

test("the request that needed the room is the only entry it leaves in the trace", () => {
  const grown = table({ width: 640, height: 300 }, 12);
  assert.deepEqual(grown.trace.children.map(node => node.op), ["createCanvas", "createData", "createTablePlot"]);
  const replayed = deserializeProgram(serializeProgram(grown));
  assert.deepEqual(size(replayed), size(grown));
  assert.deepEqual(requested(replayed), { width: 640, height: 300 });
});

test("a grown Canvas returns to the size its author gave when the content fits again", () => {
  const grown = table({ width: 640, height: 300 }, 12);
  const fewer = grown.editTablePlot({ rowLimit: 4 });
  assert.deepEqual(size(fewer), { width: 640, height: 300 });
});

test("strict layout refuses a table taller than its viewport and names the missing height", () => {
  assert.throws(() => table({ width: 640, height: 300, layout: "strict" }, 12), error => {
    assert.match(error.message, /^Table rows exceed the viewport height/);
    const details = getErrorDetails(error);
    assert.equal(details.reason, "guide-space");
    assert.equal(details.plotShortfall.width, 0);
    assert.ok(details.plotShortfall.height > 0);
    return true;
  });
});

test("an exact plot is the author's size: a table that does not fit it is refused", () => {
  assert.throws(() => chart().createCanvas({ plot: { width: 400, height: 200 } }).createData({ values: tableRows(12) })
    .createTablePlot({ columns: ["name", "value"] }), /Table rows exceed the viewport height/);
});

test("points that cannot be packed without overlap grow the Canvas instead of refusing", () => {
  assert.deepEqual(size(swarm({ width: 320, height: 240 }, 8)), { width: 320, height: 240 });
  const packed = swarm({ width: 320, height: 240 }, 40);
  assert.deepEqual(requested(packed), { width: 320, height: 240 });
  assert.ok(size(packed).width > 320, "each group got the width its points need");
  assert.equal(packed.graphicSpec.objects.beeswarmPlot.items.length, 80);
  inkInsideCanvas(packed);
  assert.throws(() => swarm({ width: 320, height: 240, layout: "strict" }, 40), error => {
    assert.match(error.message, /^Point packing for "beeswarmPlot" cannot avoid glyph overlap\./);
    assert.equal(getErrorDetails(error).reason, "guide-space");
    return true;
  });
});

test("an in-plot legend wraps into columns down the plot, and grows the Canvas by what the plot lacks", () => {
  const fits = lines({ width: 480, height: 320 }, 12, { position: "top-right" });
  assert.deepEqual(size(fits), { width: 480, height: 320 }, "the released margins are enough here");

  // Twenty entries are taller than the plot: they wrap into columns inside it.
  const wrapped = lines({ width: 640, height: 400 }, 20, { position: "top-right" });
  assert.deepEqual(size(wrapped), { width: 640, height: 400 });
  inkInsideCanvas(wrapped);
  assert.deepEqual(inspectProgram(wrapped).findings.map(finding => finding.code), ["legend-wrapped"]);

  // A hundred and twenty do not fit the plot even in columns: the Canvas grows.
  const grown = lines({ width: 640, height: 400 }, 120, { position: "top-right" });
  assert.deepEqual(requested(grown), { width: 640, height: 400 });
  assert.ok(size(grown).width > 640 && size(grown).width < 1280, `grown by the measured shortfall: ${size(grown).width}`);
  assert.ok(size(grown).height < 2 * 400, `wrapped into columns, not one tall column: ${size(grown).height}`);
  inkInsideCanvas(grown);
  assert.deepEqual(Object.values(grown.guideConfigs.legend).map(config => config.position), ["top-right"],
    "the legend stays where its author put it");

  assert.throws(() => lines({ width: 640, height: 400, layout: "strict" }, 120, { position: "top-right" }), error => {
    assert.match(error.message, /^In-plot legend does not fit the plot/);
    const { reason, plotShortfall } = getErrorDetails(error);
    assert.equal(reason, "guide-space");
    assert.ok(plotShortfall.width > 0);
    return true;
  });
});

test("a legend block wider than the plot reaches into the margins before the Canvas grows", () => {
  const scatter = canvas => chart().createCanvas(canvas).createData({ values: series(3) })
    .createScatterPlot({ x: "x", y: "y", color: "group", size: "weight" });
  for (const position of ["top", "bottom"]) {
    const program = scatter({ width: 400, height: 300 }).editLegend({ position });
    assert.equal(size(program).width, 400, `${position}: the block fits the Canvas width`);
    assert.ok(size(program).height < 360, `${position}: only the missing height was added: ${size(program).height}`);
    inkInsideCanvas(program);
    const narrow = scatter({ width: 320, height: 240 }).editLegend({ position });
    assert.ok(size(narrow).width < 400 && size(narrow).height < 340,
      `${position}: grown by the measured requirement, not by repeated steps: ${JSON.stringify(size(narrow))}`);
    inkInsideCanvas(narrow);
  }
  assert.throws(() => scatter({ width: 400, height: 300, layout: "strict" }).editLegend({ position: "bottom" }));
});

test("content that would need a Canvas beyond what renderers draw is refused with that boundary named", () => {
  const source = chart().createCanvas({ width: 640, height: 400 }).createData({ values: series(3) })
    .createScatterPlot({ x: "x", y: "y", size: "weight", guides: false });
  const before = serializeProgram(source);
  assert.throws(() => source.createLegend({ channels: ["size"], position: "top-left", rowPadding: 10000 }), error => {
    assert.match(error.message, /^In-plot legend group does not fit the plot inset\./);
    assert.match(error.message, /Growing the Canvas to \d+×\d+ \(at most 16384 pixels a side\) did not make the room\.$/);
    assert.equal(getErrorDetails(error).reason, "guide-space");
    return true;
  });
  assert.equal(serializeProgram(source), before);
});

const scatter = (canvas, legend) => chart().createCanvas(canvas).createData({ values: series(3) })
  .createLinePlot({ x: "x", y: "y", color: "group", guides: false }).createAxes().createLegend(legend);
const legendTop = program => Math.min(...["seriesLegendLabels", "seriesLegendTitle"]
  .map(id => resolveConcreteGraphicBounds(program.graphicSpec, id).top));
const axisBottom = program => Math.max(...["xAxisLabels", "xAxisTitle"]
  .map(id => resolveConcreteGraphicBounds(program.graphicSpec, id).bottom));

test("a legend pinned to the bottom of the Canvas gets its lane from the plot", () => {
  const legend = { layout: "legacy-bottom", position: "bottom" };
  const drawn = scatter({ width: 640, height: 400 }, legend);
  assert.deepEqual(size(drawn), { width: 640, height: 400 });
  assert.equal(requested(drawn), undefined);
  // The x-axis guides stand between the plot and the legend rows, clear of both.
  assert.ok(axisBottom(drawn) <= legendTop(drawn));
  // A margin that already holds both is kept as written.
  const roomy = scatter({ width: 640, height: 400, margin: { bottom: 130 } }, legend);
  assert.equal(roomy.materializationConfigs.canvas.adoptedLayout, undefined);
  // A Canvas too small for the lane and a readable plot grows by what the layout measured.
  const small = scatter({ width: 200, height: 150 }, legend);
  assert.deepEqual(requested(small), { width: 200, height: 150 });
  assert.ok(axisBottom(small) <= legendTop(small));
  assert.throws(() => scatter({ width: 640, height: 400, layout: "strict" }, legend),
    error => getErrorDetails(error).reason === "guide-collision");
});

test("a refusal a layout transaction already answered is not run again on the Canvas the request replaced", () => {
  const legend = scatter({ width: 640, height: 400, margin: { bottom: 130 } }, { layout: "legacy-bottom", position: "bottom" });
  const before = JSON.stringify(legend);
  // The request asks for strict layout: the Canvas it leaves behind may not make room for it.
  assert.throws(() => legend.editCanvas({ layout: "strict", margin: { bottom: 60 } }),
    error => ["guide-space", "guide-collision"].includes(getErrorDetails(error).reason) && !/Growing the Canvas/.test(error.message));
  assertStateUnchanged(legend, before);
  const relaxed = legend.editCanvas({ margin: { bottom: 60 } });
  assert.equal(relaxed.materializationConfigs.canvas.layout, undefined);
  assert.ok(axisBottom(relaxed) <= legendTop(relaxed));
});

test("a title beside the plot wraps down the Canvas before the Canvas grows", () => {
  const bars = chart().createCanvas().createData({ values: tableRows(4) }).createBarPlot({ x: "name", y: "value" });
  for (const position of ["left", "right"]) {
    const titled = bars.createTitle({ text: "Quarterly performance overview across all regions and customer segments", position });
    assert.deepEqual(size(titled), size(bars));
    assert.equal(requested(titled), undefined);
    const lines = titled.graphicSpec.objects.chartTitle.items;
    assert.ok(lines.length > 1);
    for (const line of lines) {
      const bounds = resolveConcreteGraphicBounds(titled.graphicSpec, line.id);
      assert.ok(bounds.top >= 0 && bounds.bottom <= size(titled).height && bounds.left >= 0 && bounds.right <= size(titled).width);
    }
    assert.equal(titled.titleConfig.maxWidth, undefined, "the wrap is the layout's, not an authored width");
  }
});

test("a legend that re-wraps as the plot narrows grows the Canvas toward the requested shape", () => {
  // Releasing the margins widens the plot, so the legend below it first wraps
  // into two columns and then, once the axis takes its lane, back into one.
  const program = chart().createCanvas({ width: 160, height: 120 })
    .createData({ values: Array.from({ length: 24 }, (_, index) => ({ x: index, y: (index * 7) % 11, group: `G${index % 12}` })) })
    .createLinePlot({ x: "x", y: "y", color: "group", guides: { legend: { position: "bottom" } } });
  const grown = size(program), profile = program.materializationConfigs.textMetrics;
  const legend = ["seriesLegendSymbols", "seriesLegendLabels"]
    .map(id => resolveConcreteGraphicBounds(program.graphicSpec, id, profile));
  const extent = Math.max(...legend.map(bounds => bounds.bottom)) - Math.min(...legend.map(bounds => bounds.top));
  assert.deepEqual(requested(program), { width: 160, height: 120 });
  // One column on the width as given makes a Canvas far taller than wide; the
  // requested 4:3 shape holds the legend in rows across a wider plot instead.
  assertClose(grown.width / grown.height, 160 / 120, { tolerance: 0.02, message: `${grown.width}x${grown.height} keeps 4:3` });
  for (const bounds of legend) assert.ok(bounds.left >= 0 && bounds.right <= grown.width && bounds.bottom <= grown.height);
  // One column on the width as given needs a 160 by 524 Canvas; the requested
  // shape is smaller on its longer side and holds the legend in a few rows.
  assert.ok(Math.max(grown.width, grown.height) < 400, `${grown.width}x${grown.height} for a legend of ${extent}`);
  assert.ok(extent < grown.height / 2, `the legend wraps into rows: ${extent} of ${grown.height}`);
});

const grouped = (canvas, groups, position) => chart().createCanvas(canvas)
  .createData({ values: Array.from({ length: 2 * groups }, (_, index) => ({ x: index, y: (index * 7) % 11, group: `G${index % groups}` })) })
  .createLinePlot({ x: "x", y: "y", color: "group", guides: { legend: { position } } });

test("growth that would leave the Canvas lopsided keeps the requested shape when that takes no more area", () => {
  // Sixty entries below a 160 by 120 chart: one column on the width as given
  // is some 2600 pixels tall, and the same shape holds them in several columns.
  for (const position of ["bottom", "right"]) {
    const program = grouped({ width: 160, height: 120 }, 60, position);
    const grown = size(program);
    assert.deepEqual(requested(program), { width: 160, height: 120 });
    assertClose(grown.width / grown.height, 160 / 120, { tolerance: 0.02, message: `${position}: ${grown.width}x${grown.height} keeps 4:3` });
    assert.ok(grown.width * grown.height < 160 * 2648, `${position}: ${grown.width}x${grown.height} takes less area than one-sided growth`);
    assert.ok(Number.isInteger(grown.width) && Number.isInteger(grown.height));
    for (const id of ["seriesLegendSymbols", "seriesLegendLabels"]) {
      const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
      assert.ok(bounds.left >= 0 && bounds.top >= 0 && bounds.right <= grown.width && bounds.bottom <= grown.height);
    }
    assert.equal(inspectProgram(program).findings.filter(finding => finding.code === "canvas-grown").length, 1);
  }
});

test("content that does not re-wrap keeps one-sided growth, and mild growth is not second-guessed", () => {
  // Forty table rows need the height whatever the width: the requested shape
  // at the same area does not hold them, so only the height grows.
  const rows = table({ width: 320, height: 240 }, 40);
  assert.equal(size(rows).width, 320);
  assert.ok(size(rows).height > 1000);
  // Twelve rows grow the height by less than twice the width's share.
  assert.deepEqual(size(table({ width: 320, height: 240 }, 12)), { width: 320, height: 384 });
});
