import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A request that asks for nothing is answered with the chart as it is, so the
// same appended call works whatever an earlier step did: removing what is not
// there, restating what the chart already says, or an edit with no change.

const rows = ["North", "South", "East", "West"].flatMap((region, r) =>
  ["Retail", "Online"].map((channel, c) => ({ region, channel, sales: 20 + r * 7 + c * 5, price: 4 + r + c })));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const bars = base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
const points = base().createScatterPlot({ id: "main", x: "price", y: "sales" });
const lines = base().createLinePlot({ id: "main", x: "price", y: "sales" });

function assertUnchanged(program, request, label) {
  const result = request(program);
  assert.deepEqual(result.semanticSpec, program.semanticSpec, `${label}: semantic state`);
  assert.deepEqual(result.graphicSpec, program.graphicSpec, `${label}: graphics`);
  assert.deepEqual(result.materializationConfigs, program.materializationConfigs, `${label}: authored configuration`);
  assert.equal(result.trace.children.length, program.trace.children.length + 1, `${label}: the request is recorded`);
}

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return assert.fail("Expected the call to be refused.");
}

const REMOVALS = [
  ["removeMarkFilter", bars, {}],
  ["removeMarkFilter", bars, { target: "main" }],
  ["removeCategoryOrder", bars, {}],
  ["removeCategoryOrder", bars, { target: "main" }],
  ["removeMarkHighlight", bars, {}],
  ["removeMarkSelection", bars, {}],
  ["removeMarkVisibility", bars, {}],
  ["removeMarkLabels", bars, {}],
  ["removeMarkLabels", bars, { source: "main" }],
  ["removeLabelLayout", bars, {}],
  ["removeTheme", bars, {}],
  ["removeTextMetrics", bars, {}],
  ["removeParallelAxes", bars, {}],
  ["removeEncoding", bars, { channel: "color" }],
  ["removeEncoding", bars, { target: "main", channel: "opacity" }],
  ["removeEncoding", points, { channel: "size" }],
  ["removeEncoding", points, { channel: "shape" }],
  ["removeLegend", bars, { target: "main" }],
  ["removeLegend", bars, { channels: ["color"] }],
  ["removePointRadius", points, {}],
  ["removePointRadius", points, { target: "main" }],
  ["removeJitter", points, {}],
  ["removePointPacking", points, {}],
  ["removePathOrder", lines, {}],
  ["removePathOrder", lines, { target: "main" }],
  ["removeMark", base(), {}]
];

test("removing what is not there returns the chart unchanged", () => {
  for (const [action, program, options] of REMOVALS) {
    assertUnchanged(program, chart => chart[action](options), `${action}(${JSON.stringify(options)})`);
  }
});

test("a removal still removes what is there, and only that", () => {
  const filtered = bars.filterMarks({ field: "region", op: "neq", value: "West" });
  assert.equal(filtered.removeMarkFilter().graphicSpec.objects.main.items.length, 4);

  const labelled = bars.createMarkLabels({ id: "labels" });
  assert.deepEqual(labelled.removeMarkLabels().semanticSpec.layers.map(layer => layer.id), ["main"]);

  const highlighted = bars.highlightMarks({ select: { field: "region", op: "eq", value: "East" }, color: "#dc2626" });
  assert.equal(highlighted.removeMarkHighlight().materializationConfigs.highlights?.mainSelection, undefined);
});

test("a removal that names something the chart does not have is still refused", () => {
  const unknownMark = refusal(() => bars.removeMarkFilter({ target: "absent" }));
  assert.equal(unknownMark.details.code, "missing-resource");
  assert.equal(unknownMark.details.resourceId, "absent");

  const unknownEncoding = refusal(() => bars.removeEncoding({ target: "absent", channel: "color" }));
  assert.match(unknownEncoding.error.message, /Unknown encoding target "absent"/);
  assert.deepEqual([...unknownEncoding.details.candidates], ["main"]);

  assert.throws(() => bars.removeMarkSelection({ selection: "absent" }), /Unknown selection "absent"/);
  assert.throws(() => bars.removeEncoding({ channel: "nope" }), /Unsupported removable encoding channel/);
  assert.throws(() => bars.removeLegend({ target: "absent" }), /Unknown legend target "absent"/);
});

test("untargeted label removal resolves the labelled mark or names the candidates", () => {
  const two = bars.createMarkLabels({ id: "barLabels" })
    .createPointMark({ id: "trend" })
    .encodeX({ field: "region", fieldType: "nominal" }).encodeY({ field: "sales" })
    .createMarkLabels({ id: "trendLabels", source: "trend" });
  // A removal is never decided by which labels were made last.
  assert.deepEqual(two.removeMarkLabels({ source: "trend" }).semanticSpec.layers.map(layer => layer.id), ["main", "barLabels", "trend"]);
  assert.deepEqual(bars.createMarkLabels({ id: "barLabels" }).removeMarkLabels().semanticSpec.layers.map(layer => layer.id), ["main"]);
  const { error, details } = refusal(() => two.removeMarkLabels());
  assert.match(error.message, /removeMarkLabels source is ambiguous; provide source \("main" or "trend"\)/);
  assert.equal(details.code, "ambiguous-resource");
  assert.deepEqual([...details.candidates], ["main", "trend"]);
});

test("restating what the chart already says returns the chart unchanged", () => {
  assertUnchanged(bars, chart => chart.bindMarkData({ target: "main", data: "rows" }), "bindMarkData to the bound dataset");

  const highlight = { select: { field: "region", op: "eq", value: "East" }, color: "#dc2626" };
  const highlighted = bars.highlightMarks(highlight);
  assertUnchanged(highlighted, chart => chart.highlightMarks(highlight), "the same highlight again");

  const parameter = bars.createParameter({ id: "threshold", value: 30 });
  assertUnchanged(parameter, chart => chart.createParameter({ id: "threshold", value: 30 }), "the same parameter again");
});

test("a different request for a taken default is refused with the call that revises it", () => {
  const highlighted = bars.highlightMarks({ select: { field: "region", op: "eq", value: "East" }, color: "#dc2626" });
  const other = refusal(() => highlighted.highlightMarks({ select: { field: "region", op: "eq", value: "West" }, color: "#dc2626" }));
  assert.match(other.error.message,
    /Selection "mainSelection" already exists\. Use highlightMarks\(\{ id: "mainSelection", \.\.\. \}\) to change it, or give the new one another id\./);
  assert.equal(other.details.reason, "duplicate-id");
  assert.equal(other.details.use, "highlightMarks");
  const revised = highlighted.highlightMarks({ id: "mainSelection", select: { field: "region", op: "eq", value: "West" }, color: "#2563eb" });
  assert.equal(revised.materializationConfigs.highlights.mainSelection.style.fill, "#2563eb");

  const parameter = bars.createParameter({ id: "threshold", value: 30 });
  const changed = refusal(() => parameter.createParameter({ id: "threshold", value: 40 }));
  assert.equal(changed.details.code, "duplicate-id");
  assert.equal(changed.details.use, "editParameter");
});

const EMPTY_EDITS = [
  ["editBarMark", bars], ["editPointMark", points], ["editLineMark", lines], ["editPlot", bars],
  ["editCanvas", bars], ["editXScale", bars], ["editYScale", bars],
  ["editLegend", bars], ["editGrid", bars], ["editAxes", bars], ["editXAxis", bars]
];

test("an edit that states no change returns the chart unchanged", () => {
  for (const [action, program] of EMPTY_EDITS) {
    assertUnchanged(program, chart => chart[action]({}), `${action}({})`);
    assertUnchanged(program, chart => chart[action](), `${action}()`);
  }
  assertUnchanged(bars, chart => chart.editBarMark({ target: "main" }), "editBarMark({ target })");
  assertUnchanged(bars, chart => chart.editScale({ id: "y" }), "editScale({ id })");
  // The plot editors that rebuild their marks answer the same way, and an
  // unknown target is still refused.
  const box = base().createBoxPlot({ id: "box", x: { field: "region" }, y: { field: "sales" } });
  const dots = base().createDotPlot({ id: "dot", category: "region", value: "sales", summary: "sum" });
  const ecdf = base().createECDFPlot({ id: "ecdf", field: "sales" });
  const rain = base().createRaincloudPlot({ id: "rain", category: "region", value: "sales" });
  const overlay = points.createOverlay({ id: "trend", source: "main" });
  const fitted = points.createRegression({ target: "main" });
  for (const [action, program, target] of [["editBoxPlot", box, "box"], ["editEndpointPlot", dots, "dot"],
    ["editECDFPlot", ecdf, "ecdf"], ["editRaincloudPlot", rain, "rain"], ["editOverlay", overlay, "trend"],
    ["editRegression", fitted, "main"], ["editRegressionLine", fitted, "mainRegressionLines"],
    ["editRegressionBand", fitted, "mainRegressionBands"]]) {
    assertUnchanged(program, chart => chart[action]({ target }), `${action}({ target })`);
    assert.throws(() => program[action]({ target: "absent" }), /absent/, `${action} with an unknown target`);
  }
});

test("an edit with an unknown option or an invalid value is still refused", () => {
  assert.throws(() => bars.editBarMark({ nope: 1 }), /Unknown editBarMark option "nope"/);
  assert.throws(() => bars.editBarMark({ opacity: 2 }), /between 0 and 1/);
  assert.throws(() => bars.editBarMark({ target: "absent", fill: "#111827" }), /Unknown bar mark target "absent"/);
});
