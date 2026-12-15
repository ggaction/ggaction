import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../src/index.js";
import { hasAction } from "../../src/core/programActions.js";
import { chart as basicChart } from "../../src/basic.js";
import { BasicChartProgram } from "../../src/BasicChartProgram.js";
import { getDatasetSchema, getPlotComposition, inspectProgram, listPlots } from "../../src/inspection.js";
import { deserializeProgram, serializeProgram } from "../../src/persistence.js";
import { decodeValue, encodeValue } from "../../src/persistence/codec.js";
import { getErrorDetails } from "../../src/diagnostics.js";

const rows = [
  { c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 }, { c: "a", g: "y", v: 5, u: 1 },
  { c: "b", g: "x", v: 2, u: 7 }, { c: "c", g: "x", v: 9, u: 3 }, { c: "c", g: "y", v: 4, u: 6 }
];
const base = () => chart().createCanvas().createData({ id: "d", values: rows });

function countNodes(node) {
  return 1 + (node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);
}

function sources(program) {
  return inspectProgram(program).views
    .filter(view => view.owner.kind === "mark")
    .flatMap(view => (view.appearance ?? []).map(entry => entry.source.kind));
}

test("listPlots returns each plot with its kind, roles, parts, owned data and editors", () => {
  const box = base().createBoxPlot({ id: "b", x: "c", y: "v" });
  const [plot] = listPlots(box);
  assert.equal(plot.id, "b");
  assert.equal(plot.kind, "box");
  assert.equal(plot.action, "createBoxPlot");
  assert.equal(plot.recorded, true);
  assert.deepEqual(plot.roles, { category: "c", value: "v", orientation: "vertical" });
  assert.deepEqual(plot.parts.map(part => part.role), ["whisker", "lowerCap", "upperCap", "median"]);
  assert.equal(plot.data, "d");
  assert.deepEqual(plot.ownedData, ["bSummaryData"]);
  assert.deepEqual(plot.edit, { plot: "editPlot", switch: "switchMark", remove: "removeMark" });
  // Parts are listed under their plot, never as plots of their own.
  assert.deepEqual(listPlots(box).map(entry => entry.id), ["b"]);
});

test("one role map names the fields of every plot kind", () => {
  const bar = listPlots(base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }))[0];
  const dot = listPlots(base().createDotPlot({ id: "m", category: "c", value: "v", summary: "sum" }))[0];
  const { orientation: barOrientation, ...barRoles } = bar.roles;
  const { orientation: dotOrientation, ...dotRoles } = dot.roles;
  assert.deepEqual(barRoles, dotRoles);
  assert.deepEqual([barOrientation, dotOrientation], ["vertical", "horizontal"]);
  const scatter = listPlots(base().createScatterPlot({ id: "s", x: "u", y: "v", color: "g" }))[0];
  assert.equal(scatter.roles.x, "u");
  assert.equal(scatter.roles.color, "g");
});

test("a mark built from encoders is listed without a plot record and with the plot editor that revises it", () => {
  const program = base().createPointMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" });
  const [plot] = listPlots(program);
  assert.equal(plot.recorded, false);
  assert.equal(plot.edit.plot, "editPlot");
  const edited = program[plot.edit.plot]({ target: "p", color: "g" });
  assert.equal(edited.semanticSpec.layers.find(layer => layer.id === "p").encoding.color.field, "g");
});

test("getPlotComposition tells a user summary from one the chart owns", () => {
  const user = base()
    .createSummaryData({ id: "s", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "m" }] })
    .createScatterPlot({ id: "m", data: "s", x: "c", y: "m" });
  const owned = base().createDotPlot({ id: "m", category: "c", value: "v", summary: "mean" });
  const userSummary = getPlotComposition(user, { target: "m" }).channels.y.summary;
  const chartSummary = getPlotComposition(owned, { target: "m" });
  assert.deepEqual(userSummary, { data: "s", owner: "user", use: "editSummaryData" });
  assert.equal(Object.values(chartSummary.channels).find(channel => channel.summary)?.summary.owner, "chart");
  assert.deepEqual(chartSummary.ownedData, ["mSummaryData"]);
  assert.equal(chartSummary.plot.kind, "dot");
});

test("an unsummarized lollipop does not claim the user's dataset", () => {
  const [plot] = listPlots(base().createLollipopPlot({ id: "l", category: "c", value: "v" }));
  assert.ok(!plot.ownedData.includes("d"));
  assert.equal(plot.data, "d");
});

test("a plot edit and a mark switch each append one trace node that records the plot it acted on", () => {
  const programs = {
    bar: base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }),
    dot: base().createDotPlot({ id: "m", category: "c", value: "v", summary: "mean" }),
    box: base().createBoxPlot({ id: "m", x: "c", y: "v" }),
    facet: base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }).facet({ field: "g" })
  };
  for (const [kind, program] of Object.entries(programs)) {
    const edited = program.editPlot({ orientation: "horizontal" });
    assert.equal(countNodes(edited.trace) - countNodes(program.trace), 1, `${kind} editPlot`);
    const node = edited.trace.children.at(-1);
    // A facet records the call as the facet edit that replays it in its cells.
    assert.equal(node.op, kind === "facet" ? "editFacetSource" : "editPlot");
    assert.deepEqual(node.children, []);
    if (kind !== "facet") assert.deepEqual(node.resolved, { target: "m" });
    const restored = deserializeProgram(serializeProgram(edited));
    assert.equal(
      serializeProgram(restored.editPlot({ orientation: "vertical" })),
      serializeProgram(edited.editPlot({ orientation: "vertical" })),
      `${kind} round trip`
    );
  }
  const bar = programs.bar;
  const switched = bar.switchMark({ to: "dot" });
  assert.equal(countNodes(switched.trace) - countNodes(bar.trace), 1);
  assert.deepEqual(switched.trace.children.at(-1).resolved, { target: "m" });
});

test("an untargeted mark edit records the mark it resolved to", () => {
  const program = base().createScatterPlot({ id: "s", x: "u", y: "v" }).editPointMark({ fill: "red" });
  assert.deepEqual(program.trace.children.at(-1).resolved, { target: "s" });
});

test("appearance keeps its source after switchMark and editPlot", () => {
  const bar = base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
  for (const program of [bar.switchMark({ to: "dot" }), bar.editPlot({ orientation: "horizontal" })]) {
    const found = sources(program);
    assert.ok(found.length > 0);
    assert.ok(!found.includes("unknown"), JSON.stringify(found));
  }
  const authored = bar.editBarMark({ fill: "red" }).switchMark({ to: "dot" });
  const fill = inspectProgram(authored).views
    .find(view => view.owner.kind === "mark" && view.owner.id === "m").appearance
    .find(entry => entry.property === "fill");
  assert.equal(fill.source.kind, "explicit");
  assert.equal(fill.value, "red");
});

test("loading refuses a context key that is not program state", () => {
  const program = base().createScatterPlot({ id: "s", x: "u", y: "v" });
  const envelope = JSON.parse(serializeProgram(program));
  const state = decodeValue(envelope.payload);
  state.context.deferGuideLayoutValidation = true;
  envelope.payload = encodeValue(state);
  assert.throws(() => deserializeProgram(JSON.stringify(envelope)), error => {
    const details = getErrorDetails(error);
    return details.code === "unsupported-format" && details.reason === "unknown-context" &&
      details.optionPath.endsWith("context.deferGuideLayoutValidation");
  });
});

test("loading refuses a trace action this version does not have", () => {
  const program = base().createScatterPlot({ id: "s", x: "u", y: "v" });
  const envelope = JSON.parse(serializeProgram(program));
  const state = decodeValue(envelope.payload);
  state.trace.children.at(-1).op = "createImaginaryPlot";
  envelope.payload = encodeValue(state);
  assert.throws(() => deserializeProgram(JSON.stringify(envelope)), error => {
    const details = getErrorDetails(error);
    return details.code === "unsupported-format" && details.reason === "unknown-action";
  });
});

test("a Basic program's snapshot loads as a Basic program with the same state and continues in the full entry", () => {
  const basic = basicChart().createCanvas().createData({ id: "d", values: rows }).createScatterPlot({ id: "s", x: "u", y: "v" });
  const text = serializeProgram(basic);
  assert.equal(JSON.parse(text).entry, "basic");
  const restored = deserializeProgram(text);
  assert.equal(hasAction(restored, "editYScale"), false);
  assert.equal(serializeProgram(restored), text);
  assert.equal(hasAction(chart(restored), "editYScale"), true);
  assert.equal(chart(restored).editYScale({ zero: true }).semanticSpec.layers.length, 1);
});

test("getDatasetSchema without a dataset id is a typed refusal", () => {
  assert.throws(() => getDatasetSchema(base(), {}), error =>
    error instanceof TypeError && getErrorDetails(error).code === "invalid-option" &&
    getErrorDetails(error).optionPath === "data");
});
