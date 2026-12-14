import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { getMarkItems } from "ggaction/inspection";

// A histogram bins one position and counts along the other. Horizontal and
// vertical are the same chart with x and y traded: every item, scale, axis and
// legend of one is the other's transposed.
const rows = Object.freeze(Array.from({ length: 48 }, (_, index) => Object.freeze({
  value: 2 + (index * 7) % 37 + (index % 5) * 0.4,
  group: ["a", "b", "c"][index % 3],
  panel: index % 2 ? "left" : "right",
  weight: 1 + index % 4
})));

// One source per comparison, so both charts share their row identities.
const source = () => chart()
  .createCanvas({ width: 480, height: 480 })
  .createData({ id: "rows", values: rows });

const TRADED = Object.freeze({ x: "y", x2: "y2", y: "x", y2: "x2" });
const trade = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [TRADED[key] ?? key, value]));
const tradeEncoding = encoding => trade(Object.fromEntries(Object.entries(encoding).map(([channel, binding]) => [
  channel,
  TRADED[binding.scale] === undefined ? binding : { ...binding, scale: TRADED[binding.scale] }
])));
const layerOf = (program, id) => program.semanticSpec.layers.find(layer => layer.id === id);
const texts = (program, object) => {
  const drawn = program.graphicSpec.objects[object];
  return drawn === undefined ? undefined : (drawn.items ?? [drawn]).map(item => item.properties.text);
};
const canonical = value => JSON.stringify(value, (key, entry) => entry && typeof entry === "object" && !Array.isArray(entry)
  ? Object.fromEntries(Object.keys(entry).sort().map(name => [name, entry[name]]))
  : entry);
const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};

// Where a rectangle lies along each position, as fractions of that position's
// range: the drawing compared independently of the canvas's axis directions.
function placement(program, layer, { x, y, width, height }) {
  const along = (channel, start, end) => {
    const { range: [from, to] } = program.resolvedScales[layer.encoding[channel].scale];
    return [start, end].map(pixel => Number(((pixel - from) / (to - from)).toFixed(9))).sort((a, b) => a - b);
  };
  return { x: along("x", x, x + width), y: along("y", y, y + height) };
}

// Grouped series share a bin's extent in series order, which reads top to
// bottom on a horizontal chart as it does for grouped horizontal bars: within
// its bin a series lies where the vertical one lies, mirrored.
function mirroredInBin(placed, [binStart, binEnd]) {
  return [binStart + binEnd - placed[1], binStart + binEnd - placed[0]].map(value => Number(value.toFixed(9)));
}

function binExtent(program, layer, channel, item) {
  const { domain: [from, to] } = program.resolvedScales[layer.encoding[channel].scale];
  return [item.channels[channel], item.channels[`${channel}2`]].map(value => Number(((value - from) / (to - from)).toFixed(9)));
}

function assertTransposed(vertical, horizontal, id = "histogram", { grouped = false } = {}) {
  const [verticalLayer, horizontalLayer] = [layerOf(vertical, id), layerOf(horizontal, id)];
  assert.deepEqual(horizontalLayer.encoding, tradeEncoding(verticalLayer.encoding));
  for (const channel of ["x", "y"]) {
    const [verticalScale, horizontalScale] = [
      vertical.resolvedScales[verticalLayer.encoding[channel].scale],
      horizontal.resolvedScales[horizontalLayer.encoding[TRADED[channel]].scale]
    ];
    assert.deepEqual([horizontalScale.type, horizontalScale.domain], [verticalScale.type, verticalScale.domain], channel);
  }
  const [verticalItems, horizontalItems] = [getMarkItems(vertical, { target: id }), getMarkItems(horizontal, { target: id })];
  assert.ok(verticalItems.length > 0);
  assert.equal(horizontalItems.length, verticalItems.length);
  verticalItems.forEach((verticalItem, index) => {
    const horizontalItem = horizontalItems[index];
    assert.equal(horizontalItem.key, verticalItem.key);
    assert.deepEqual(horizontalItem.fields, verticalItem.fields);
    assert.deepEqual(horizontalItem.rows, verticalItem.rows);
    assert.deepEqual(horizontalItem.channels, trade(verticalItem.channels));
    const expected = trade(placement(vertical, verticalLayer, verticalItem.properties));
    if (grouped) expected.y = mirroredInBin(expected.y, binExtent(vertical, verticalLayer, "x", verticalItem));
    assert.deepEqual(placement(horizontal, horizontalLayer, horizontalItem.properties), expected);
    assert.equal(horizontalItem.properties.fill, verticalItem.properties.fill);
  });
  // The binned axis carries the bin boundaries and the count axis the counts,
  // wherever each one lies.
  for (const part of ["Labels", "Title"]) {
    assert.deepEqual(texts(horizontal, `yAxis${part}`), texts(vertical, `xAxis${part}`));
    assert.deepEqual(texts(horizontal, `xAxis${part}`), texts(vertical, `yAxis${part}`));
  }
  assert.deepEqual(texts(horizontal, "colorLegendLabels"), texts(vertical, "colorLegendLabels"));
  assert.equal(horizontal.graphicSpec.objects.verticalGridLines?.items.length,
    vertical.graphicSpec.objects.horizontalGridLines?.items.length);
}

const CASES = Object.freeze({
  "a plain count": { field: "value" },
  "explicit bin boundaries": { field: "value", binBoundaries: [0, 6, 15, 24, 42] },
  "a color series stacked": { field: "value", color: "group" },
  "a color series normalized": { field: "value", color: "group", stack: "normalize" },
  "a color series grouped": { field: "value", color: { field: "group", layout: "group" } },
  "weighted rows": { field: "value", weight: { field: "weight", kind: "frequency" } }
});

for (const [name, options] of Object.entries(CASES)) {
  test(`a horizontal histogram of ${name} is the vertical one transposed`, () => {
    const data = source();
    assertTransposed(data.createHistogram(options), data.createHistogram({ ...options, orientation: "horizontal" }),
      "histogram", { grouped: options.color?.layout === "group" });
  });
}

test("grouped series of a horizontal histogram read top to bottom like grouped horizontal bars", () => {
  const horizontal = source().createHistogram({ field: "value", color: { field: "group", layout: "group" },
    orientation: "horizontal" });
  const firstBin = getMarkItems(horizontal, { target: "histogram" }).filter(item => item.channels.y === 0);
  assert.deepEqual(firstBin.map(item => item.channels.color), ["a", "b", "c"]);
  const tops = firstBin.map(item => item.properties.y);
  assert.deepEqual(tops, [...tops].sort((a, b) => a - b));
});

test("each position keeps its own scale options in either orientation", () => {
  const data = source();
  const vertical = data.createHistogram({
    field: "value", binBoundaries: [2, 4, 8, 16, 32, 64], xScale: { type: "log" }, yScale: { domain: [0, 20] }
  });
  const horizontal = data.createHistogram({
    field: "value", binBoundaries: [2, 4, 8, 16, 32, 64], orientation: "horizontal",
    yScale: { type: "log" }, xScale: { domain: [0, 20] }
  });
  assertTransposed(vertical, horizontal);
  assert.equal(horizontal.resolvedScales.y.type, "log");
  assert.deepEqual(horizontal.resolvedScales.x.domain, [0, 20]);
});

test("a filtered horizontal histogram keeps its bins on y and is the filtered vertical one transposed", () => {
  const data = source();
  const filter = { target: "histogram", field: "group", op: "neq", value: "c" };
  const vertical = data.createHistogram({ field: "value", color: "group" }).filterMarks(filter);
  const horizontal = data.createHistogram({ field: "value", color: "group", orientation: "horizontal" }).filterMarks(filter);
  assertTransposed(vertical, horizontal);
  assert.deepEqual(layerOf(horizontal, "histogram").encoding.y.bin, layerOf(vertical, "histogram").encoding.x.bin);
  assert.ok(Array.isArray(layerOf(horizontal, "histogram").encoding.y.bin.boundaries));
  const restored = horizontal.removeMarkFilter({ target: "histogram" });
  assert.deepEqual(layerOf(restored, "histogram").encoding.y.bin, { maxBins: 10 });
  assertTransposed(vertical.removeMarkFilter({ target: "histogram" }), restored);
});

test("hiding a series of a horizontal histogram keeps the shared bins on y", () => {
  const data = source();
  const vertical = data.createHistogram({ field: "value", color: "group" })
    .setMarkVisibility({ target: "histogram", channel: "color", values: ["a"], visible: false, scaleDomain: "all-data" });
  const horizontal = data.createHistogram({ field: "value", color: "group", orientation: "horizontal" })
    .setMarkVisibility({ target: "histogram", channel: "color", values: ["a"], visible: false, scaleDomain: "all-data" });
  assertTransposed(vertical, horizontal);
});

test("faceted horizontal histograms share their y bins and are the faceted vertical ones transposed", () => {
  const data = source();
  const vertical = data.createHistogram({ field: "value", color: "group" }).facet({ field: "panel", columns: 2 });
  const horizontal = data.createHistogram({ field: "value", color: "group", orientation: "horizontal" })
    .facet({ field: "panel", columns: 2 });
  const cells = Object.keys(vertical.children);
  assert.deepEqual(Object.keys(horizontal.children), cells);
  assert.equal(cells.length, 2);
  for (const cell of cells) assertTransposed(vertical.children[cell], horizontal.children[cell]);
  const bins = cells.map(cell => layerOf(horizontal.children[cell], "histogram").encoding.y.bin);
  assert.deepEqual(bins[0], bins[1]);
});

test("a highlight of a horizontal histogram marks the item the vertical one marks", () => {
  const data = source();
  const highlight = { select: { field: "value", op: "max" }, color: "#dc2626", dimOthers: { opacity: 0.2 } };
  const vertical = data.createHistogram({ field: "value", color: "group" }).highlightMarks(highlight);
  const horizontal = data.createHistogram({ field: "value", color: "group", orientation: "horizontal" })
    .highlightMarks(highlight);
  const marked = program => getMarkItems(program, { target: "histogram" })
    .filter(item => item.properties.fill === "#dc2626").map(item => item.key);
  assert.equal(marked(vertical).length, 1);
  assert.deepEqual(marked(horizontal), marked(vertical));
  assertTransposed(vertical, horizontal);
});

test("a statistical reference and a result overlay of a horizontal histogram follow the bins to y", () => {
  const data = source();
  const layer = { encoding: { x: { scale: "x" }, y: { scale: "y" } } };
  const spot = (program, { x, y }) => placement(program, layer, { x, y, width: 0, height: 0 });
  const referenced = (orientation, axis) => data.createHistogram({ field: "value", orientation })
    .createStatisticalReference({ source: "histogram", axis, statistic: { op: "mean" } });
  const [vertical, horizontal] = [referenced("vertical", "x"), referenced("horizontal", "y")];
  const line = program => program.graphicSpec.objects[program.semanticSpec.layers.at(-1).id].items[0].properties;
  assert.equal(layerOf(horizontal, horizontal.semanticSpec.layers.at(-1).id).encoding.y.field, "value");
  assert.deepEqual(spot(horizontal, { x: line(horizontal).x1, y: line(horizontal).y1 }).y,
    spot(vertical, { x: line(vertical).x1, y: line(vertical).y1 }).x);
  const overlaid = orientation => data.createHistogram({ field: "value", orientation }).createOverlay({});
  const vertices = program => program.graphicSpec.objects[program.semanticSpec.layers.at(-1).id].items[0]
    .properties.commands.map(command => spot(program, command));
  assert.deepEqual(vertices(overlaid("horizontal")), vertices(overlaid("vertical")).map(trade));
});

test("labels of a horizontal histogram stand where the vertical ones stand, transposed", () => {
  const data = source();
  const vertical = data.createHistogram({ field: "value" }).createMarkLabels({});
  const horizontal = data.createHistogram({ field: "value", orientation: "horizontal" }).createMarkLabels({});
  const labels = program => program.graphicSpec.objects["histogram-labels"].items.map(item => item.properties);
  const layer = { encoding: { x: { scale: "x" }, y: { scale: "y" } } };
  const spot = (program, { x, y }) => placement(program, layer, { x, y, width: 0, height: 0 });
  assert.deepEqual(labels(horizontal).map(label => label.text), labels(vertical).map(label => label.text));
  labels(vertical).forEach((label, index) => assert.deepEqual(
    spot(horizontal, labels(horizontal)[index]),
    trade(spot(vertical, label))
  ));
});

test("editPlot turns a histogram horizontal and back, keeping what was decided about it", () => {
  const data = source();
  const decided = program => program
    .editBarMark({ opacity: 0.6 })
    .createTitle({ text: "Values" })
    .filterMarks({ target: "histogram", field: "group", op: "neq", value: "c" });
  const vertical = decided(data.createHistogram({ field: "value", color: "group" }))
    .editYAxis({ title: { text: "Frequency" } })
    .editScale({ id: "y", domain: [0, 12] });
  const horizontal = vertical.editPlot({ orientation: "horizontal" });
  // The count axis title and domain follow the count to x.
  assert.equal(horizontal.semanticSpec.guides.axis.x.title, "Frequency");
  assert.deepEqual(horizontal.resolvedScales.x.domain, [0, 12]);
  assert.equal(horizontal.semanticSpec.title.text, "Values");
  assert.equal(horizontal.materializationConfigs.marks.histogram.barAppearance.opacity, 0.6);
  assertTransposed(vertical, horizontal);
  const made = decided(data.createHistogram({ field: "value", color: "group", orientation: "horizontal" }))
    .editXAxis({ title: { text: "Frequency" } })
    .editScale({ id: "x", domain: [0, 12] });
  assert.equal(canonical(horizontal.graphicSpec), canonical(made.graphicSpec));
  const back = horizontal.editPlot({ orientation: "vertical" });
  assert.equal(canonical(back.semanticSpec), canonical(vertical.semanticSpec));
  assert.equal(canonical(back.graphicSpec), canonical(vertical.graphicSpec));
  assert.deepEqual(horizontal.editPlot({ orientation: "horizontal" }).graphicSpec, horizontal.graphicSpec);
});

test("a histogram made from a horizontal plot lies horizontal", () => {
  const data = source();
  const bars = data.createBarPlot({ id: "main", y: "group", x: { field: "value", aggregate: "sum" } });
  const switched = bars.switchMark({ to: "histogram" });
  assert.equal(switched.materializationConfigs.plots.main.options.orientation, "horizontal");
  assert.ok(layerOf(switched, "main").encoding.y.bin !== undefined);
  const stated = data.createBarPlot({ id: "main", x: "group", y: { field: "value", aggregate: "sum" } })
    .switchMark({ to: "histogram", orientation: "horizontal" });
  assert.equal(layerOf(stated, "main").encoding.x.aggregate, "count");
  assert.equal(layerOf(stated, "main").encoding.y.field, "value");
});

test("a horizontal histogram handed to a bar plot asks for its category on y and stays horizontal", () => {
  const histogram = source().createHistogram({ id: "main", field: "value", orientation: "horizontal" });
  const refused = details(() => histogram.switchMark({ to: "bar" }));
  assert.equal(refused.reason, "role-missing");
  assert.equal(refused.optionPath, "y");
  assert.match(refused.message, /switchMark\(\{ to: "bar", y: "group" \}\)/);
  const bars = histogram.switchMark({ to: "bar", y: "group" });
  assert.deepEqual([layerOf(bars, "main").encoding.y.field, layerOf(bars, "main").encoding.x.field], ["group", "value"]);
});

test("an unknown orientation is refused with the words that are understood", () => {
  const data = source();
  for (const action of [
    () => data.createHistogram({ field: "value", orientation: "sideways" }),
    () => data.createBarMark().encodeHistogram({ field: "value", orientation: "sideways" }),
    () => data.createHistogram({ field: "value" }).editPlot({ orientation: "sideways" })
  ]) {
    const refused = details(action);
    assert.equal(refused.code, "invalid-option");
    assert.equal(refused.optionPath, "orientation");
    assert.deepEqual(refused.candidates, ["vertical", "horizontal"]);
  }
});

test("an ECDF plot keeps its single orientation; a density plot turns with densityChannel", () => {
  const data = source();
  // orientation is the shared word for a density plot's own densityChannel.
  const encodings = program => program.semanticSpec.layers.map(layer => layer.encoding);
  assert.deepEqual(encodings(data.createDensityPlot({ field: "value" }).editPlot({ orientation: "horizontal" })),
    encodings(data.createDensityPlot({ field: "value", densityChannel: "x" })));
  for (const program of [data.createECDFPlot({ field: "value" })]) {
    const refused = details(() => program.editPlot({ orientation: "horizontal" }));
    assert.equal(refused.code, "incompatible-resource");
    assert.equal(refused.reason, "single-orientation");
    assert.equal(refused.optionPath, "orientation");
  }
  // Switched to, it turns the same way: create, edit and switch read one table.
  assert.deepEqual(encodings(data.createHistogram({ field: "value" }).switchMark({ to: "density", orientation: "horizontal" })),
    encodings(data.createDensityPlot({ field: "value", densityChannel: "x" })));
  const refused = details(() => data.createHistogram({ field: "value" }).switchMark({ to: "ecdf", orientation: "horizontal" }));
  assert.equal(refused.reason, "single-orientation");
});
