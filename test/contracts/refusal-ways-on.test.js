import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { getDatasetSchema, getPlotComposition } from "ggaction/inspection";

import { addressOf } from "../../src/core/refusals.js";
import { DATASETS } from "../support/appendOnly/corpus.js";

// Each refusal here once gave no way on, or advised a call refused on the
// same chart. A refusal states its reason and a way on: a `use` that runs
// here (alone, asking only for more, or as the first step before the request
// itself), `candidates`, or `expected`; a request that should draw, draws.

const rows = [
  { c: "A", g: "u", s: "p", v: 1, w: 4 }, { c: "A", g: "w", s: "q", v: 3, w: 6 },
  { c: "B", g: "u", s: "p", v: 2, w: 5 }, { c: "B", g: "w", s: "q", v: 6, w: 9 },
  { c: "C", g: "u", s: "p", v: 5, w: 7 }, { c: "C", g: "w", s: "q", v: 4, w: 8 }
];
const observations = Array.from({ length: 40 }, (_, i) => ({ g: i % 2 ? "A" : "B", k: `k${i % 4}`, v: ((i * 37) % 23) + (i % 2) * 5 }));
const base = (values = rows) => chart().createCanvas({ width: 600, height: 450 }).createData({ id: "d", values });
const corpus = (id, canvas) => chart().createCanvas(canvas).createData({ id, values: DATASETS[id].rows, keyField: "id" });
const bar = () => base().createBarPlot({ id: "m", x: "c", y: "v" });

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) ?? {} }; }
  return undefined;
}

// The use, called with the resource it names, runs or asks only for more.
function useRuns(program, details) {
  const option = addressOf(details.use);
  const followed = refusal(() => program[details.use](details.target === undefined ? {} : { [option]: details.target }));
  return followed === undefined ||
    (["invalid-option", "invalid-value", "missing-input"].includes(followed.details.code) && followed.details.optionPath !== option);
}

function assertWayOn(program, action, options, { then = false } = {}) {
  const refused = refusal(() => program[action](options));
  assert.ok(refused !== undefined, `${action} runs`);
  const { details, error } = refused;
  assert.ok(details.reason !== undefined && details.code !== "action-failed", `${action}: untyped: ${error.message}`);
  const advised = [...error.message.matchAll(/\b([a-z][A-Za-z]+)\(/g)].map(match => match[1])
    .filter(name => typeof program[name] === "function" && name !== action);
  for (const name of advised) assert.equal(name, details.use, `${action} advises ${name}(...), its use is ${details.use}: ${error.message}`);
  if (details.use === undefined) {
    assert.ok(details.candidates?.length > 0 || details.expected !== undefined, `${action}: no way on: ${error.message}`);
    return details;
  }
  if (then) {
    const option = addressOf(details.use);
    assert.ok(refusal(() => program[details.use]({ [option]: details.target })[action](options)) === undefined,
      `${details.use} and then ${action} do not run: ${error.message}`);
  } else assert.ok(useRuns(program, details), `${action}: use ${details.use} fails: ${error.message}`);
  return details;
}

test("a selection a request cannot keep names the selection to release, by the option its remover takes", () => {
  const line = base([{ a: 1, b: 2, g: "u" }, { a: 2, b: 3, g: "u" }, { a: 3, b: 5, g: "w" }, { a: 4, b: 4, g: "w" }, { a: 5, b: 7, g: "u" }])
    .createLinePlot({ id: "ln", x: "a", y: "b", color: "g" })
    .selectMarks({ id: "picked", field: "g", op: "eq", value: "u" }).highlightMarks({ selection: "picked", color: "#d62728" });
  assert.deepEqual([addressOf("removeMarkSelection"), addressOf("removeData"), addressOf("reviseData"), addressOf("editBarMark")],
    ["selection", "id", "source", "target"]);
  const details = assertWayOn(line, "editPlot", { color: false });
  assert.deepEqual([details.use, details.target], ["removeMarkSelection", "picked"]);
  const bars = base(rows.filter((row, i) => i % 2 === 0)).createBarPlot({ id: "bars", x: "c", y: "v" })
    .selectMarks({ id: "picked", field: "v", op: "gt", value: 1 }).highlightMarks({ selection: "picked", color: "red" });
  assert.equal(assertWayOn(bars, "switchMark", { to: "line" }).target, "picked");
  const duplicate = base().createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } })
    .selectMarks({ id: "s", field: "c", op: "eq", value: "A" });
  assert.equal(assertWayOn(duplicate, "selectMarks", { id: "s", field: "c", op: "eq", value: "B" }).use, "editMarkSelection");
});

test("a mark another part owns names the editor of its owner", () => {
  const program = base().createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "mean" } })
    .createErrorBar({ target: "bars" }).createData({ id: "d2", values: rows });
  assert.equal(assertWayOn(program, "bindMarkData", { target: "errorBar", data: "d2" }).use, "editErrorBar");
  const box = base(observations).createBoxPlot({ id: "box", x: "g", y: "v" });
  assert.equal(assertWayOn(box, "removeResource", { kind: "data", id: box.semanticSpec.datasets.at(-1).id }).use, "removeMark");
});

test("a plot made of parts repeats through its plot editor", () => {
  const box = base(observations.map((row, i) => ({ ...row, u: (i * 7) % 11 }))).createBoxPlot({ id: "box", x: "g", y: "v" });
  const repeated = box.repeatCharts({ target: "box", channel: "y", fields: ["v", "u"] });
  assert.deepEqual(repeated.compositionSpec.facet.values, ["v", "u"]);
  assert.equal(Object.keys(repeated.children).length, 2);
});

test("a call another kind of chart takes is named with what it takes", () => {
  const bars = base().createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } });
  assert.equal(assertWayOn(bars, "createRegression", undefined).use, "createAdjacentPlot");
  const dates = chart().createCanvas().createData({ id: "c", values: [{ date: "2024-01-01", v: 1 }, { date: "2024-01-02", v: 2 }] });
  assert.equal(assertWayOn(dates, "createCalendarPlot", {}).use, "createCalendarLayout");
  const line = base().createLinePlot({ id: "b", x: "v", y: "w" });
  assert.deepEqual([assertWayOn(line, "editBarMark", { fill: "red" })].map(d => [d.use, d.target])[0], ["editLineMark", "b"]);
  const scatter = base().createScatterPlot({ id: "m", x: "v", y: "w" });
  assert.equal(assertWayOn(scatter, "orderCategories", { by: "value" }).use, "editPointMark");
});

test("a shared scale or a mark filter in the way names the call that releases it, and the request runs after it", () => {
  const layered = corpus("sales").createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } })
    .createLayerPlot({ id: "second", source: "main", plot: { action: "createDotPlot" } });
  assert.deepEqual(Object.values(assertWayOn(layered, "editPlot", { target: "main", orientation: "horizontal" }, { then: true }))
    .filter(value => value === "removeMark" || value === "second"), ["removeMark", "second"]);
  const boxes = base(observations).createBoxPlot({ id: "box", x: "g", y: "v" }).createScatterPlot({ id: "pts", x: "g", y: "v" });
  assert.equal(assertWayOn(boxes, "editPlot", { target: "box", orientation: "horizontal" }, { then: true }).target, "pts");
  const filtered = corpus("cars", { width: 360, height: 260 })
    .createDotPlot({ id: "main", category: "origin", value: "hp", summary: "mean", orientation: "vertical" })
    .filterMarks({ field: "cylinders", op: "oneOf", values: ["4 cyl", "6 cyl"] }).editPlot({ category: "cylinders" });
  assert.equal(assertWayOn(filtered, "createLayerPlot", { id: "second", source: "main", plot: { action: "createLinePlot" } },
    { then: true }).use, "removeMarkFilter");
});

test("an adjacent plot after a quantitative colour draws", () => {
  const program = corpus("styles").createScatterPlot({ id: "main", x: "x", y: "y" }).encodeColor({ field: "size", fieldType: "quantitative" });
  program.createAdjacentPlot({ id: "side", source: "main", position: "bottom",
    plot: { action: "createBarPlot", options: { x: "category", y: { field: "x", aggregate: "mean" } } } });
});

test("an unknown child names the children there are", () => {
  const program = hconcat({ programs: [bar(), base().createScatterPlot({ id: "pts", x: "v", y: "w" })] });
  const details = assertWayOn(program, "editXAxisTitle", { target: { childPath: ["view-1"] }, text: "XT" });
  assert.deepEqual([details.code, details.candidates], ["missing-resource", ["m", "pts"]]);
});

test("a CSS colour written for a field role is a constant colour; one series field is that field", () => {
  const red = program => JSON.stringify(program.markConfigs).includes("#ff0000");
  assert.ok(red(bar().editPlot({ fill: "#ff0000" })));
  assert.ok(red(bar().editPlot({ color: "#ff0000" })));
  assert.ok(red(base().createBarPlot({ id: "m", x: "c", y: "v", color: "#ff0000" })));
  base().createBarPlot({ id: "m", x: "c", y: "v", groupBy: ["s"] });
  assert.equal(assertWayOn(base(), "createBarPlot", { id: "m", x: "c", y: "v", groupBy: ["s", "g"] }).optionPath, "groupBy");
});

test("a partial filter edit keeps the operator it does not restate", () => {
  const program = base().filterData({ id: "f", field: "v", op: "gt", value: 2 }).editFilteredData({ target: "f", value: 3 });
  assert.match(JSON.stringify(program.semanticSpec), /"op":"gt"/);
});

test("a field of another type than a role reads is refused as that mistake, for every role", () => {
  const ecdf = base(observations).createECDFPlot({ id: "e", field: "v" });
  for (const [program, action, options, key] of [[ecdf, "editECDFPlot", { weight: "k" }, "weight"],
    [base(observations), "createECDFPlot", { id: "e", field: "v", weight: "k" }, "weight"],
    [bar(), "editPlot", { y: { field: "g", aggregate: "sum" } }, "y"],
    [base(), "createBarPlot", { id: "bars", x: "c", y: { field: "g", aggregate: "sum" } }, "y"]]) {
    const details = assertWayOn(program, action, options);
    assert.deepEqual([details.reason, details.optionPath], ["field-type", key]);
  }
  assert.equal(assertWayOn(ecdf, "editPlot", { weight: "v" }).optionPath, "weight");
});

test("a scale type or domain a colour scale cannot take names the option and what it takes", () => {
  const scatter = () => chart().createCanvas().createData({ id: "d", values: [{ v: 1, w: 4, r: 0.1 }, { v: 2, w: 5, r: 0.5 }, { v: 3, w: 2, r: 0.9 }] })
    .createScatterPlot({ id: "m", x: "v", y: "w", color: "r" });
  const threshold = assertWayOn(scatter(), "editColorScale", { type: "threshold" });
  assert.deepEqual([threshold.reason, threshold.optionPath], ["required-option", "domain"]);
  const { error } = refusal(() => scatter().editColorScale({ type: "linear" }));
  assert.doesNotMatch(error.message, /position/);
  assert.equal(getErrorDetails(error).optionPath, "type");
});

test("inspection and persistence refusals state a reason", () => {
  for (const run of [() => getPlotComposition(bar(), { target: "zz" }), () => getDatasetSchema(bar(), {}),
    () => deserializeProgram("{\"nope\":1}")]) {
    const refused = refusal(run);
    assert.ok(refused?.details.reason !== undefined, refused?.error.message);
  }
  assert.ok(deserializeProgram(serializeProgram(bar())) !== undefined);
});
