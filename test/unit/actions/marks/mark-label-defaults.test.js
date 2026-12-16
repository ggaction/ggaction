import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";

// `createMarkLabels()` with nothing named is one request that every plot
// answers: the label shows what the plot stands for and is read from the mark
// that carries it. These tests pin that rule, not one plot's case of it.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const rows = Array.from({ length: 80 }, (_, i) => ({
  country: COUNTRIES[i % 4],
  seg: i % 2 === 0 ? "a" : "b",
  sales: 10 + (i * 7) % 23 + (i % 4) * 3,
  n: 1 + (i * 5) % 11,
  m: 3 + (i * 3) % 13,
  t: i
}));
const base = () => chart().createCanvas().createData({ id: "raw", values: rows });
const nominal = { field: "country", fieldType: "nominal" };
const quantity = { field: "sales", fieldType: "quantitative" };

function labels(before, after) {
  return Object.keys(after.graphicSpec.objects)
    .filter(id => !(id in before.graphicSpec.objects))
    .flatMap(id => after.graphicSpec.objects[id].items ?? [])
    .filter(item => item.properties?.text !== undefined)
    .map(item => item.properties);
}
const texts = (before, after) => labels(before, after).map(label => label.text);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[Math.floor(middle)];
}
const medians = COUNTRIES.map(country => String(median(rows.filter(row => row.country === country).map(row => row.sales))));

const KINDS = {
  bar: p => p.createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } }),
  horizontalBar: p => p.createBarPlot({ id: "m", y: "country", x: { field: "sales", aggregate: "sum" } }),
  stackedBar: p => p.createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" }, color: "seg" }),
  line: p => p.createLinePlot({ id: "m", x: "t", y: "sales" }),
  seriesLine: p => p.createLinePlot({ id: "m", x: "t", y: "sales", color: "seg" }),
  area: p => p.createAreaPlot({ id: "m", x: "t", y: "sales" }),
  seriesArea: p => p.createAreaPlot({ id: "m", x: "t", y: "sales", color: "seg" }),
  scatter: p => p.createScatterPlot({ id: "m", x: "n", y: "sales" }),
  dot: p => p.createDotPlot({ id: "m", category: "country", value: "sales", summary: "mean" }),
  lollipop: p => p.createLollipopPlot({ id: "m", category: "country", value: "sales", summary: "mean" }),
  dumbbell: p => p.createDumbbellPlot({ id: "m", category: "country", start: "n", end: "m", summary: "mean" }),
  pie: p => p.createPiePlot({ id: "m", category: "country", value: "sales" }),
  rose: p => p.createRosePlot({ id: "m", category: "country", value: "sales" }),
  radialBar: p => p.createRadialBarPlot({ id: "m", category: "country", value: "sales" }),
  histogram: p => p.createHistogram({ id: "m", field: "sales" }),
  density: p => p.createDensityPlot({ id: "m", field: "sales" }),
  seriesDensity: p => p.createDensityPlot({ id: "m", field: "sales", color: "seg" }),
  ecdf: p => p.createECDFPlot({ id: "m", field: "sales" }),
  box: p => p.createBoxPlot({ id: "m", x: nominal, y: quantity }),
  violin: p => p.createViolinPlot({ id: "m", x: nominal, y: quantity }),
  gradient: p => p.createGradientPlot({ id: "m", x: nominal, y: quantity }),
  strip: p => p.createStripPlot({ id: "m", x: nominal, y: quantity }),
  beeswarm: p => p.createBeeswarmPlot({ id: "m", x: nominal, y: quantity }),
  raincloud: p => p.createRaincloudPlot({ id: "m", category: "country", value: "sales" }),
  regression: p => p.createRegressionPlot({ id: "m", x: "n", y: "sales" }),
  heatmap: p => p.createHeatmap({ id: "m", x: "country", y: "seg", color: quantity })
};

test("every plot kind takes labels with nothing named", () => {
  for (const [kind, create] of Object.entries(KINDS)) {
    const plot = create(base());
    const labelled = plot.createMarkLabels();
    const drawn = texts(plot, labelled);
    assert.ok(drawn.length > 0, `${kind} draws labels`);
    assert.ok(drawn.every(text => typeof text === "string" && text.length > 0), `${kind} labels have text`);
    // The same request appended to the labelled chart leaves the earlier chart as it was.
    assert.equal(texts(plot, plot).length, 0, kind);
  }
});

test("a plot that draws a range is labelled at its centre line, whichever plot it is", () => {
  for (const kind of ["box", "gradient", "raincloud"]) {
    const plot = KINDS[kind](base());
    const labelled = plot.createMarkLabels();
    assert.deepEqual(texts(plot, labelled), medians, kind);
    // The labels belong to the plot: they are named for it and leave with it.
    const owner = labelled.semanticSpec.layers.find(layer => layer.mark.type === "text");
    assert.match(owner.id, /-labels$/u, kind);
    assert.notEqual(owner.source, "m", `${kind} reads its centre member`);
  }
  // A mark the author names inside the plot is taken as named.
  const box = KINDS.box(base());
  const whisker = box.semanticSpec.layers.find(layer => layer.id.endsWith("Whisker"));
  const named = box.createMarkLabels({ source: whisker.id });
  assert.equal(named.semanticSpec.layers.find(layer => layer.mark.type === "text").source, whisker.id);
});

test("a plot with marks beside its owner is labelled at the owner", () => {
  const regression = KINDS.regression(base());
  // The fitted line is the current mark; the plot's rows are its points.
  assert.notEqual(regression.context.currentMark, "m");
  const labelled = regression.createMarkLabels();
  assert.equal(labelled.semanticSpec.layers.find(layer => layer.mark.type === "text").source, "m");
  assert.equal(texts(regression, labelled).length, rows.length);

  const dumbbell = KINDS.dumbbell(base());
  assert.equal(dumbbell.createMarkLabels().semanticSpec.layers.find(layer => layer.mark.type === "text").source, "m");
});

test("an area is a label source: one label per series at the end of its band", () => {
  const points = Array.from({ length: 8 }, (_, i) => ({ t: i % 4, seg: i < 4 ? "a" : "b", v: 2 + i }));
  const data = () => chart().createCanvas().createData({ id: "raw", values: points });

  const overlay = data().createAreaPlot({ id: "m", x: "t", y: "v", color: "seg" });
  const overlayLabels = labels(overlay, overlay.createMarkLabels());
  assert.deepEqual(overlayLabels.map(label => label.text), ["a", "b"]);
  for (const [index, item] of overlay.graphicSpec.objects.m.items.entries()) {
    // A band on its baseline is read at its measured edge: the last drawn value.
    const end = item.properties.commands[3];
    assert.equal(overlayLabels[index].y, end.y);
    assert.equal(overlayLabels[index].x, end.x + 6);
  }

  const stacked = data().createAreaPlot({ id: "m", x: "t", y: "v", color: "seg", layout: "stack" });
  const stackedLabels = labels(stacked, stacked.createMarkLabels());
  for (const [index, item] of stacked.graphicSpec.objects.m.items.entries()) {
    // A floating layer is read at the middle of its end.
    const [lower, upper] = [item.properties.commands[3], item.properties.commands[4]];
    assert.equal(stackedLabels[index].y, (lower.y + upper.y) / 2);
  }

  // With no series the path shows the quantity at its end, as a line does.
  const single = chart().createCanvas().createData({ values: points.slice(0, 4) });
  const area = single.createAreaPlot({ id: "m", x: "t", y: "v" });
  const line = single.createLinePlot({ id: "m", x: "t", y: "v" });
  assert.deepEqual(texts(area, area.createMarkLabels()), ["5"]);
  assert.deepEqual(texts(line, line.createMarkLabels()), ["5"]);
  assert.deepEqual(texts(area, area.createMarkLabels({ field: "v" })), ["5"]);

  // A band drawn along y ends at its top; its label sits above it.
  const violin = KINDS.violin(base());
  const violinLabels = labels(violin, violin.createMarkLabels());
  assert.deepEqual(violinLabels.map(label => label.text), COUNTRIES);
  const tops = violin.graphicSpec.objects.m.items.map(item =>
    Math.min(...item.properties.commands.filter(command => Number.isFinite(command.y)).map(command => command.y)));
  assert.deepEqual(violinLabels.map(label => label.y), tops.map(top => top - 6));
});

test("a summarized path is labelled with the summary where it ends, not with a row", () => {
  const values = [["JP", 10, "a"], ["JP", 30, "b"], ["JP", 33, "a"], ["KR", 40, "b"], ["KR", 51, "a"], ["KR", 50, "b"],
    ["US", 70, "a"], ["US", 1, "b"], ["US", 2, "a"]].map(([country, sales, seg]) => ({ country, sales, seg }));
  const data = chart().createCanvas().createData({ values });
  const x = { field: "country", fieldType: "ordinal" };
  const mean = data.createLinePlot({ id: "m", x, y: { field: "sales", aggregate: "mean" } });
  assert.deepEqual(texts(mean, mean.createMarkLabels()), ["24.33"]);
  assert.deepEqual(texts(mean, mean.createMarkLabels({ field: "sales" })), ["24.33"]);
  const sum = data.createLinePlot({ id: "m", x, y: { field: "sales", aggregate: "sum" }, color: "seg" });
  assert.deepEqual(texts(sum, sum.createMarkLabels()), ["a", "b"]);
  assert.deepEqual(texts(sum, sum.createMarkLabels({ field: "sales" })), ["72", "1"]);
});

test("a number with no format reads the way a person would write it", () => {
  const values = [["JP", 10], ["JP", 30], ["JP", 33], ["KR", 40], ["KR", 51], ["KR", 50], ["US", 0.1], ["US", 0.2], ["US", 1234.56]]
    .map(([country, sales]) => ({ country, sales }));
  const data = chart().createCanvas().createData({ values });
  const means = data.createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "mean" } });
  // 24.333…, 47, 411.62 (0.1 + 0.2 + 1234.56 over 3 is 411.6200000000000…)
  assert.deepEqual(texts(means, means.createMarkLabels()), ["24.33", "47", "411.62"]);
  assert.deepEqual(texts(means, means.createMarkLabels({ format: ".1f" })), ["24.3", "47.0", "411.6"]);
  // What was written short stays as written; noise from arithmetic does not show.
  const written = chart().createCanvas()
    .createData({ values: [{ k: "a", v: 1234.56 }, { k: "b", v: 0.125 }, { k: "c", v: 0.1 + 0.2 }, { k: "d", v: 1 / 3000 }] })
    .createBarPlot({ id: "m", x: "k", y: "v" });
  assert.deepEqual(texts(written, written.createMarkLabels()), ["1234.56", "0.125", "0.3", "0.0003333"]);
});

test("a colour field separates a path plot into series in every create action that draws paths", () => {
  const points = Array.from({ length: 24 }, (_, i) => ({ t: i % 12, seg: i < 12 ? "a" : "b", v: 2 + (i * 5) % 11 }));
  const data = () => chart().createCanvas().createData({ id: "raw", values: points });
  const cases = {
    line: p => p.createLinePlot({ id: "m", x: "t", y: "v", color: "seg" }),
    area: p => p.createAreaPlot({ id: "m", x: "t", y: "v", color: "seg" }),
    stackedArea: p => p.createAreaPlot({ id: "m", x: "t", y: "v", color: { field: "seg" }, layout: "stack" }),
    density: p => p.createDensityPlot({ id: "m", field: "v", color: "seg" }),
    ecdf: p => p.createECDFPlot({ id: "m", field: "v", color: "seg" }),
    revisedEcdf: p => p.createECDFPlot({ id: "m", field: "v" }).editECDFPlot({ color: "seg" })
  };
  for (const [name, create] of Object.entries(cases)) {
    const plot = create(data());
    assert.equal(plot.graphicSpec.objects.m.items.length, 2, `${name} draws one path per value`);
    assert.equal(plot.semanticSpec.layers.find(layer => layer.id === "m").encoding.color.field, "seg", name);
  }
  // A grouping the author names stays theirs.
  const grouped = data().createAreaPlot({ id: "m", x: "t", y: "v", groupBy: "seg" });
  assert.equal(grouped.semanticSpec.layers[0].encoding.color, undefined);
});
