import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";
import { assertClose } from "../../../support/numeric-assertions.js";

// Once a fixed Canvas has adopted measured layout, the distances and sizes an
// author gave are minimums: a later request that no longer fits beside them
// moves, wraps or turns the guide instead of failing.

const regions = ["North", "South", "East", "West"];
const rows = regions.flatMap((region, r) =>
  ["Retail", "Online", "Partner"].map((channel, c) => ({ region, channel, sales: 20 + r * 7 + c * 5 })));
const canvasOf = program => program.materializationConfigs.canvas;
const plotOf = program => canvasOf(program).responsiveResult.snapshot.plot;
const itemsOf = (program, id) => program.graphicSpec.objects[id].items.map(item => item.properties);
const bars = (canvas, values = rows) => chart().createCanvas(canvas).createData({ values })
  .createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel" });

function assertRestores(program) {
  const restored = deserializeProgram(serializeProgram(program));
  assert.deepEqual(restored.graphicSpec, program.graphicSpec);
  assert.equal(renderToSVG(restored), renderToSVG(program));
}

test("a margin sized for a legend is released when the legend moves away", () => {
  const margin = { top: 20, right: 150, bottom: 50, left: 50 };
  const source = bars({ width: 420, height: 300, margin });
  assert.equal(canvasOf(source).adoptedLayout, undefined);

  const moved = source.editLegend({ position: "left" });
  assert.equal(canvasOf(moved).adoptedLayout, true);
  // The authored margin is still the author's; only the plot may pass it.
  assert.deepEqual(canvasOf(moved).margin, margin);
  const plot = plotOf(moved);
  assert.ok(plot.right > 420 - margin.right);
  assert.ok(plot.right - plot.left >= 160 && plot.bottom - plot.top >= 120);
  assertRestores(moved);
});

test("an authored legend offset is a minimum beside the axis it moves next to", () => {
  const source = bars({ width: 520, height: 340 }).editLegend({ offset: 12 });
  const moved = source.editLegend({ position: "bottom" });
  const legend = Object.values(moved.guideConfigs.legend)[0];
  assert.equal(legend.offset, 12);
  assert.equal(legend.inferredOffset, false);
  // Twelve pixels below the plot is inside the x-axis labels; the legend sits past them.
  const labels = itemsOf(moved, "xAxisLabels"), symbols = itemsOf(moved, "colorLegendSymbols");
  assert.ok(Math.min(...symbols.map(symbol => symbol.y)) >
    Math.max(...labels.map(label => label.y + label.fontSize)));
  assertRestores(moved);
});

test("an authored axis-title offset is a minimum beside labels that grow", () => {
  const source = bars({ width: 520, height: 340 }, rows.map(row => ({ ...row, sales: row.sales * 1e6 })))
    .editYAxisTitle({ offset: 44 });
  const grown = source.editYAxisLabels({ fontSize: 18 });
  assert.equal(grown.guideConfigs.axis.y.title.offset, 44);
  assert.equal(grown.guideConfigs.axis.y.title.inferredOffset, false);
  const plot = plotOf(grown);
  const title = grown.graphicSpec.objects.yAxisTitle.properties;
  assert.ok(plot.left - title.x > 44);
  assertRestores(grown);
});

test("labels that no longer fit turn before any is dropped and never break inside a word", () => {
  const years = Array.from({ length: 15 }, (_, index) => ({ year: String(1850 + index * 10), value: index + 1 }));
  const source = chart().createCanvas({ width: 640, height: 340 }).createData({ values: years })
    .createBarPlot({ x: "year", y: "value" });
  assert.equal(source.guideConfigs.axis.x.labels.responsiveResult, undefined);

  const grown = source.editXAxisLabels({ fontSize: 16 });
  const result = grown.guideConfigs.axis.x.labels.responsiveResult;
  assert.equal(result.stage, "rotate");
  assert.deepEqual(result.indices, years.map((_, index) => index));
  const drawn = itemsOf(grown, "xAxisLabels");
  assert.deepEqual(drawn.map(label => label.text), years.map(row => row.year));
  assert.ok(drawn.every(label => label.rotation === result.rotation));
  // The author's own rotation stays what they set: the fallback is a result.
  assert.equal(grown.guideConfigs.axis.x.labels.rotation, 0);
  assertRestores(grown);

  // Room again: the labels return to their native layout.
  const small = grown.editXAxisLabels({ fontSize: 9 });
  assert.equal(small.guideConfigs.axis.x.labels.responsiveResult, undefined);
});

test("the lines of a wrapped label that turns stand side by side, never in the same strip", () => {
  const values = Array.from({ length: 20 }, (_, index) => ({ category: `Category number ${index} with a long name`, value: index % 7 + 1 }));
  const program = chart().createCanvas({ width: 640, height: 400 }).createData({ values })
    .createBarPlot({ x: "category", y: "value" });
  const result = program.guideConfigs.axis.x.labels.responsiveResult;
  assert.equal(result.stage, "rotate");
  assert.equal(result.rotation, -Math.PI / 2);
  const drawn = itemsOf(program, "xAxisLabels");
  assert.ok(drawn.length > values.length, "the labels wrapped into lines");
  const lineHeight = drawn[0].fontSize * 1.2;
  const ticks = program.graphicSpec.objects.xAxisTicks.items.map(item => item.properties.x1);
  // Lines turned a quarter read upward: the lines of one label differ in x by
  // one line height each, and the block is centred on its tick.
  const nearest = x => ticks.reduce((best, tick) => Math.abs(tick - x) < Math.abs(best - x) ? tick : best);
  const byTick = new Map(ticks.map(tick => [tick, drawn.filter(label => nearest(label.x) === tick)]));
  assert.ok([...byTick.values()].every(lines => lines.length >= 1), "every tick keeps its label");
  for (const [tick, lines] of byTick) {
    const xs = lines.map(line => line.x).sort((a, b) => a - b);
    for (let index = 1; index < xs.length; index += 1) assertClose(xs[index] - xs[index - 1], lineHeight, { tolerance: 1e-6 });
    assertClose((xs[0] + xs.at(-1)) / 2, tick, { tolerance: 1e-6, message: "the lines are centred on the tick" });
    assert.equal(new Set(lines.map(line => line.y)).size, 1, "the lines of one label start at the same height");
  }
  const columns = [...byTick.values()].flat().map(line => line.x).sort((a, b) => a - b);
  for (let index = 1; index < columns.length; index += 1) {
    assert.ok(columns[index] - columns[index - 1] >= drawn[0].fontSize - 1e-6, "no two lines share a strip");
  }
  assertRestores(program);
});

test("labels of several words wrap between words", () => {
  const places = ["Northern Territory", "South Australia", "Western Australia", "New South Wales", "Queensland",
    "Tasmania", "Victoria"].map((region, index) => ({ region, sales: 10 + index }));
  const program = chart().createCanvas({ width: 520, height: 340 }).createData({ values: places })
    .createBarPlot({ x: "region", y: "sales" });
  const result = program.guideConfigs.axis.x.labels.responsiveResult;
  assert.equal(result.stage, "wrap");
  // Each drawn line is made of whole words, and no label lost one.
  const lines = itemsOf(program, "xAxisLabels").map(label => label.text);
  const words = places.flatMap(row => row.region.split(" "));
  assert.deepEqual(lines.flatMap(line => line.split(" ")), words);
  assert.ok(lines.length > places.length);
  assertRestores(program);
});

test("an axis title longer than its axis wraps to the Canvas", () => {
  const text = "Average annual precipitation measured at the northern station in millimetres";
  const source = bars({ width: 520, height: 340 });
  const titled = source.editYAxisTitle({ text });
  // The semantic title is the author's sentence; only its drawn lines wrap.
  assert.equal(titled.semanticSpec.guides.axis.y.title, text);
  const drawn = titled.graphicSpec.objects.yAxisTitle.properties.text;
  assert.ok(drawn.includes("\n"));
  assert.equal(drawn.replaceAll("\n", " "), text);
  assertRestores(titled);
});

test("a mark far outside the plot does not take the plot's room", () => {
  const source = chart().createCanvas({ width: 520, height: 340, responsive: {} }).createData({ values: rows })
    .createECDFPlot({ field: "sales" });
  // The cumulative share ends at 1: a reference line there is refused, and a
  // rule encoded at 123 by hand lies thousands of pixels away.
  assert.throws(() => source.createReferenceLine({ y: 123 }), /outside the fixed domain \[0, 1\]/);
  const ecdf = source.semanticSpec.layers[0];
  const marked = source.createRuleMark({ id: "far", data: ecdf.data })
    .encodeY({ target: "far", datum: 123, fieldType: "quantitative", scale: { id: ecdf.encoding.y.scale } });
  assert.ok(Math.abs(marked.graphicSpec.objects.far.items[0].properties.y1) > 2000);
  assert.deepEqual(plotOf(marked), plotOf(source));
  assertRestores(marked);
});

test("exact-plot and measured sizing replace each other across calls", () => {
  const exact = chart().createCanvas({ plot: { width: 300, height: 200 } });
  const measured = exact.editCanvas({ responsive: {} });
  assert.equal(canvasOf(measured).plot, undefined);
  assert.ok(canvasOf(measured).responsive);

  const back = measured.editCanvas({ plot: { width: 300, height: 200 } });
  assert.equal(canvasOf(back).responsive, undefined);
  assert.deepEqual(canvasOf(back).plot, { width: 300, height: 200 });

  // Naming both in one call is still a contradiction.
  assert.throws(() => chart().createCanvas({ plot: { width: 300, height: 200 }, responsive: {} }), /cannot be combined/);
});

test("fitting probes exact margins and never adopts measured layout to pass", () => {
  const source = bars({ width: 720, height: 460, margin: { top: 40, right: 140, bottom: 70, left: 80 } });
  const fitted = source.fitCanvas();
  assert.equal(canvasOf(fitted).adoptedLayout, undefined);
  assert.equal(fitted.materializationConfigs.fitting.result.status, "fit");
  // Each fitted margin is the smallest that holds its guides, not the padding floor.
  assert.ok(canvasOf(fitted).margin.right > 40 && canvasOf(fitted).margin.right < 140);
  assert.deepEqual(fitted.context, source.context);

  // A later request that needs more than the fitted margins adopts as usual.
  const titled = fitted.editLegend({ position: "bottom" });
  assert.equal(canvasOf(titled).adoptedLayout, true);
});

test("labels wrapped and turned by their author stay as authored when the layout is adopted", () => {
  const markets = ["North America Enterprise", "European Mid Market", "Asia Pacific Consumer", "Latin America Growth"];
  const authored = { maxWidth: 72, wrap: "word", lineHeight: 14, rotation: { value: -24, unit: "degrees" } };
  const fitted = chart().createCanvas({ width: 680, height: 420, margin: 130 })
    .createData({ values: markets.map((market, index) => ({ market, score: 58 + index * 7 })) })
    .createScatterPlot({ x: { field: "market", fieldType: "nominal" }, y: "score", guides: false })
    .createXAxis({ ticksAndLabels: { labels: authored } })
    .createYAxis()
    .fitCanvas({ padding: 4 });
  const lines = itemsOf(fitted, "xAxisLabels").length;
  assert.ok(lines > markets.length, "the authored width wraps each market name");

  // The fitted margins have no room for a title, so the layout is adopted.
  const titled = fitted.editTitle({ text: "Account scores by sales market, as reported at the end of the last quarter" });
  assert.equal(canvasOf(titled).adoptedLayout, true);
  assert.equal(titled.guideConfigs.axis.x.labels.responsiveResult, undefined);
  assert.equal(itemsOf(titled, "xAxisLabels").length, lines);
  assert.ok(itemsOf(titled, "xAxisLabels").every(label => label.rotation !== 0));
  assertRestores(titled);
});

test("repainting a grown Canvas reuses its measured layout and keeps its requested size", () => {
  const source = bars({ width: 220, height: 160 });
  const before = canvasOf(source);
  assert.equal(before.adoptedLayout, true);
  assert.deepEqual(before.requestedSize, { width: 220, height: 160 });
  const painted = source.editCanvas({ background: "#eee" });
  assert.equal(canvasOf(painted).responsiveResult, before.responsiveResult);
  assert.deepEqual(canvasOf(painted), before);
  assert.equal(painted.graphicSpec.objects.canvas.properties.background, "#eee");
  assert.notEqual(source.graphicSpec.objects.canvas.properties.background, "#eee");
  const wider = painted.editCanvas({ width: 600 });
  assert.notEqual(canvasOf(wider).responsiveResult, before.responsiveResult);
  assertRestores(painted);
});
