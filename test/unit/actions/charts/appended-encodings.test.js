import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";

// A field encoding appended to a plot is the same request as the option of its
// create action: the plot gains the series, and the legend that explains it.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const SEGMENTS = ["a", "b"];
const rows = Array.from({ length: 96 }, (_, index) => ({
  country: COUNTRIES[index % 4],
  segment: SEGMENTS[(index >> 2) % 2],
  sales: 10 + (index * 7) % 50,
  profit: 0.5 + (index * 3) % 17,
  month: 1 + (index % 6)
}));
const source = chart().createCanvas().createData({ id: "raw", values: rows });
const picture = program => renderToSVG(program, { resourceNamespace: "x" });
const layer = program => program.semanticSpec.layers.find(candidate => candidate.id === "main");
const marks = program => program.graphicSpec.objects.main.items.length;
const legends = program => Object.keys(program.graphicSpec.objects).filter(id => /Legend/.test(id));
const rejection = operation => {
  try {
    operation();
  } catch (error) {
    return { message: error.message, ...getErrorDetails(error) };
  }
  return assert.fail("Expected the request to be rejected.");
};

// Each kind, plain and with the series its create action takes.
const KINDS = {
  bar: series => source.createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" }, ...series }),
  line: series => source.createLinePlot({ id: "main", x: "month", y: { field: "sales", aggregate: "mean" }, ...series }),
  histogram: series => source.createHistogram({ id: "main", field: "sales", ...series }),
  dot: series => source.createDotPlot({ id: "main", category: "country", value: "sales", summary: "mean", ...series }),
  lollipop: series => source.createLollipopPlot({ id: "main", category: "country", value: "sales", summary: "mean", ...series })
};

test("an appended field colour draws the picture its create option draws", () => {
  for (const [kind, create] of Object.entries(KINDS)) {
    const appended = create({}).encodeColor({ field: "segment" });
    assert.equal(layer(appended).encoding.color.field, "segment", kind);
    assert.equal(picture(appended), picture(create({ color: "segment" })), kind);
  }
});

test("a plot whose marks summarize the rows is split by a field of its source", () => {
  const dot = KINDS.dot({});
  assert.equal(marks(dot), 4);
  // One point per country, so the points have no segment: the plot is redrawn with it as the series.
  const split = dot.encodeColor({ field: "segment" });
  assert.equal(marks(split), 8);
  const fills = new Set(split.graphicSpec.objects.main.items.map(item => item.properties.fill));
  assert.equal(fills.size, 2);
  // Every appearance channel asks the same of the plot.
  for (const encode of ["encodeShape", "encodeSize"]) {
    assert.equal(marks(dot[encode]({ field: "segment", fieldType: "nominal" })), 8, encode);
  }
  // The series is part of the plot from then on.
  assert.equal(marks(split.editPlot({ summary: "median" })), 8);
  assert.equal(layer(split.editEndpointPlot({ summary: "median" })).encoding.color.field, "segment");
  assert.equal(layer(split.switchMark({ to: "bar" })).encoding.color.field, "segment");
  assert.equal(marks(split.editPlot({ color: undefined })), 4);
  // The same holds for the statistical kinds, by the option each has for a series.
  const density = source.createDensityPlot({ id: "main", field: "sales" }).encodeColor({ field: "segment" });
  assert.equal(marks(density), 2);
  const ecdf = source.createECDFPlot({ id: "main", field: "sales" }).encodeColor({ field: "segment" });
  assert.equal(marks(ecdf), 2);
  const violin = source.createViolinPlot({ id: "main", x: "country", y: "sales" }).encodeColor({ field: "segment" });
  assert.equal(marks(violin), 8);
  // A box plot stands one box per category and series, as many as the field has.
  const box = source.createBoxPlot({ id: "main", x: "country", y: "sales" });
  assert.equal(marks(box.encodeColor({ field: "segment" })), 8);
  assert.equal(marks(box.encodeColor({ field: "month" })), 12);
  assert.equal(marks(source.createViolinPlot({ id: "main", x: "country", y: "sales" }).encodeColor({ field: "month" })), 12);
});

test("removing an appended series draws the summarizing plot without it", () => {
  for (const [kind, make] of [
    ["dot", options => source.createDotPlot({ id: "main", category: "country", value: "sales", summary: "mean", ...options })],
    ["lollipop", options => source.createLollipopPlot({ id: "main", category: "country", value: "sales", summary: "mean", ...options })],
    ["box", options => source.createBoxPlot({ id: "main", x: "country", y: "sales", ...options })],
    ["violin", options => source.createViolinPlot({ id: "main", x: "country", y: "sales", ...options })]
  ]) {
    const released = make({}).encodeColor({ field: "segment" }).removeEncoding({ target: "main", channel: "color" });
    assert.equal(picture(released), picture(make({})), kind);
    assert.equal(picture(make({ color: "segment" }).removeEncoding({ target: "main", channel: "color" })), picture(make({})), kind);
  }
  // Marks that read the rows themselves keep them: a filtered scatter only loses its colour.
  const scatter = source.createScatterPlot({ id: "main", x: "sales", y: "profit", color: "segment" })
    .filterMarks({ target: "main", field: "sales", op: "lte", value: 30 });
  const uncolored = scatter.removeEncoding({ target: "main", channel: "color" });
  assert.equal(layer(uncolored).data, layer(scatter).data);
  assert.equal(layer(uncolored).encoding.color, undefined);
  assert.equal(marks(uncolored), marks(scatter));
});

test("a kind with no series, and a field in no data, say so", () => {
  const typed = { x: { field: "country", fieldType: "nominal" }, y: { field: "sales", fieldType: "quantitative" } };
  for (const [kind, plot] of [
    ["gradient", source.createGradientPlot({ id: "main", ...typed })]
  ]) {
    const refused = rejection(() => plot.encodeColor({ field: "segment" }));
    assert.equal(refused.reason, "no-series", kind);
    assert.equal(refused.target, "main", kind);
    assert.match(refused.message, /has no series/, kind);
  }
  // A split the redraw cannot make carries the reason: 68 profiles of 2000 steps exceed the density row limit.
  const violin = source.createViolinPlot({ id: "main", x: "country", y: "sales", density: { steps: 2000 } });
  const unavailable = rejection(() => violin.encodeColor({ field: "profit" }));
  assert.equal(unavailable.reason, "split-unavailable");
  assert.match(unavailable.message, /Density generated row count must not exceed 10000/);
  // A name that is a column nowhere is reported as that, with the columns there are.
  const unknown = rejection(() => KINDS.bar({}).encodeColor({ field: "nosuch" }));
  assert.equal(unknown.reason, "field-unavailable");
  assert.match(unknown.message, /"nosuch" is not a column of the data/);
  assert.ok(unknown.candidates.includes("country"));
});

test("the legend of a field encoding follows it onto a plot that shows guides", () => {
  const plain = KINDS.bar({});
  assert.deepEqual(legends(plain), []);
  assert.ok(legends(plain.encodeColor({ field: "segment" })).length > 0);
  // A plot created without guides, or without a legend, keeps none.
  for (const guides of [false, { legend: false }]) {
    assert.deepEqual(legends(KINDS.bar({ guides }).encodeColor({ field: "segment" })), [], JSON.stringify(guides));
  }
  const scatter = source.createScatterPlot({ id: "main", x: "month", y: "sales", size: "profit" });
  // A legend the author removed is not made again by a later encoding.
  assert.deepEqual(legends(scatter.removeLegend().encodeOpacity({ field: "sales" })), []);
  // A plot whose legend is on screen gains the legend of the next channel too.
  const more = scatter.encodeOpacity({ field: "sales" });
  assert.ok(legends(more).some(id => id.startsWith("opacityLegend")));
  assert.ok(legends(more).some(id => id.startsWith("sizeLegend")));
  // A constant is not a series and brings no legend.
  assert.deepEqual(legends(plain.encodeColor({ value: "#2563eb" })), []);
});

test("asking for a legend that followed its encoding leaves it as it is", () => {
  const scatter = source.createScatterPlot({ id: "main", x: "month", y: "sales" }).encodeSize({ field: "profit" });
  assert.deepEqual(scatter.createLegend().graphicSpec, scatter.graphicSpec);
  assert.deepEqual(scatter.createLegend({ target: "main", channels: ["size"] }).guideConfigs, scatter.guideConfigs);
  // It is the legend createLegend makes: it moves like one.
  for (const position of ["left", "bottom", "top"]) {
    assert.doesNotThrow(() => scatter.editLegend({ channel: "size", position }), position);
  }
});
