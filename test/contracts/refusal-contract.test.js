import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { chart as basicChart } from "ggaction/basic";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

import { CHART_KINDS, MARK, REQUESTS, ROWS } from "../support/appendOnly/requests.js";

// The refusal contract, generated over charts × requests. For every public
// call a chart refuses:
//   (a) the refusal is typed: it carries a code other than "action-failed";
//   (b) the call it names in `use` exists on the same program and, called on
//       the resource it names, succeeds or asks only for what was left out;
//   (c) describeAction with execute: true says what the call does.

const start = () => chart().createCanvas().createData({ id: "sales", values: ROWS });
const STAGES = ["a", "b", "c", "d"].map((stage, index) => ({ stage, role: index === 3 ? "total" : "delta", value: [5, -3, 4, 6][index] }));
const OHLC = ["a", "b", "c"].map((day, index) => ({ day, open: 3 + index, high: 6 + index, low: 1 + index, close: 4 + index }));

const CHARTS = Object.freeze({
  ...CHART_KINDS,
  waterfall: () => start().createData({ id: "stages", values: STAGES })
    .createWaterfallPlot({ id: MARK, data: "stages", x: "stage", role: "role", value: "value" }),
  ohlc: () => start().createData({ id: "prices", values: OHLC })
    .createOHLCPlot({ id: MARK, data: "prices", x: "day", open: "open", high: "high", low: "low", close: "close" }),
  twoMarks: () => CHART_KINDS.bar().createLinePlot({ id: "trend", data: "sales", x: "country", y: { field: "sales", aggregate: "mean" } }),
  defaults: () => start().createBarPlot({ x: "country", y: { field: "sales", aggregate: "sum" } })
    .createReferenceLine({ y: 100 }).createMarkLabels(),
  labelledDot: () => CHART_KINDS.dot().createMarkLabels(),
  basic: () => basicChart().createCanvas().createData({ id: "sales", values: ROWS })
    .createBarPlot({ id: MARK, x: "country", y: "sales" }).createAxes()
});

// Requests that read nothing from the chart they extend, and requests that
// name what each chart holds: its datasets, its marks and their parts.
// A chart beyond the append-only kinds takes the requests of the kind it is
// built on, or failing one the requests every kind takes.
const BUILT_ON = Object.freeze({ twoMarks: "bar", labelledDot: "dot", basic: "bar" });
const recorder = new Proxy({}, { get: (_, action) => options => ({ action, options }) });
const appended = kind => {
  const like = kind in CHART_KINDS ? kind : BUILT_ON[kind];
  return REQUESTS.filter(request => request.kinds === undefined || request.kinds.includes(like))
    .map(request => request.run(recorder, like));
};

const GENERIC = Object.freeze([
  { action: "createData", options: { values: ROWS } },
  { action: "createData", options: { id: "sales", values: ROWS } },
  { action: "createBarPlot", options: { x: "country", y: "sales" } },
  { action: "createReferenceLine", options: { y: 100 } },
  { action: "createMarkLabels", options: {} },
  { action: "createCanvas", options: { width: 520 } },
  { action: "createLegend", options: {} },
  { action: "removeLegend", options: {} },
  { action: "removeMark", options: {} },
  { action: "removeMark", options: { target: "absent" } },
  { action: "removeMarkLabels", options: {} },
  { action: "removeData", options: { id: "absent" } },
  { action: "removeScale", options: { id: "absent" } },
  { action: "orderCategories", options: {} },
  { action: "orderCategories", options: { values: ["c", "b", "a"] } },
  { action: "editPlot", options: { aggregate: "mean" } },
  { action: "editEndpointPlot", options: { target: "absent", summary: "mean" } },
  { action: "editBoxPlot", options: { target: MARK, y: { field: "price" } } },
  { action: "editLegend", options: { itemGap: 30 } },
  { action: "encodeColor", options: { field: "sales" } },
  { action: "createRegression", options: {} },
  { action: "removeRegression", options: {} },
  { action: "editTitle", options: { text: "Sales" } },
  { action: "editCanvas", options: { height: 320 } },
  { action: "editPointMark", options: { fill: "#123456" } },
  { action: "editBarMark", options: { fill: "#123456" } },
  { action: "editXScale", options: { domain: ["JP", "KR"] } },
  { action: "encodeX", options: { field: "absent" } },
  { action: "encodeSize", options: { field: "sales" } },
  { action: "removeCategoryOrder", options: {} },
  { action: "switchMark", options: { to: "line" } },
  { action: "editPlot", options: { x: "absent" } },
  { action: "editSummaryData", options: { groupBy: ["segment"] } },
  { action: "highlightMarks", options: { select: { field: "country", op: "eq", value: "KR" }, color: "#dc2626" } },
  { action: "createAnnotation", options: { text: "Note", space: "screen", x: 10, y: 10 } },
  { action: "editViolinPlot", options: { y: { field: "price", fieldType: "quantitative" } } },
  { action: "editECDFPlot", options: { field: "price" } },
  { action: "removeTitle", options: {} },
  { action: "editLegendTitle", options: { title: "Legend" } }
]);

function owned(program) {
  const ids = program.semanticSpec.layers.map(layer => layer.id);
  const datasets = program.semanticSpec.datasets.map(dataset => dataset.id);
  return [
    ...ids.filter(id => id !== MARK).map(target => ({ action: "removeMark", options: { target } })),
    ...datasets.map(id => ({ action: "removeData", options: { id } })),
    ...datasets.filter(id => id !== "sales").flatMap(target => [
      { action: "editSummaryData", options: { target, groupBy: ["segment"] } },
      { action: "editDerivedData", options: { target, definition: { type: "filter", field: "sales", op: "gt", value: 0 } } }
    ])
  ];
}

function call(program, { action, options }) {
  try { return { program: program[action](options) }; }
  catch (error) { return { error, details: getErrorDetails(error) ?? {} }; }
}

// The option a `use` call names its resource with.
const USE_OPTION = Object.freeze({ reviseData: "source", removeData: "id", editDerivedData: "target" });

// What a call with only the resource it names may answer: the chart, or a
// request for the option the caller still has to give.
function asksOnlyForMore(result, option) {
  if (result.error === undefined) return true;
  const { code, optionPath } = result.details;
  return ["invalid-option", "invalid-value", "missing-input"].includes(code) && optionPath !== option;
}

const label = (kind, request) => `${kind}: ${request.action}(${JSON.stringify(request.options)})`;

// Every way one request breaks the contract, said so a failure lists them all.
function contractBreaches(program, request, name) {
  const breaches = [];
  const result = call(program, request);
  const description = describeAction(program, { ...request, execute: true });
  if (result.error === undefined) {
    if (description.applicability !== "supported") {
      breaches.push(`${name}: succeeds, but describeAction says ${description.applicability}` +
        ` (${description.findings.map(finding => finding.message).join(" ")})`);
    }
    return breaches;
  }
  const { details, error } = result;
  // (a) typed
  if (details.code === undefined || details.code === "action-failed") breaches.push(`${name}: untyped: ${error.message}`);
  // (b) the named call works
  if (details.use !== undefined) {
    if (typeof program[details.use] !== "function") breaches.push(`${name}: use ${details.use} is not on this program`);
    else {
      const option = USE_OPTION[details.use] ?? "target";
      const followed = call(program, { action: details.use,
        options: details.target === undefined ? {} : { [option]: details.target } });
      if (!asksOnlyForMore(followed, option)) {
        breaches.push(`${name}: use ${details.use}(${details.target === undefined ? "" : `{ ${option}: "${details.target}" }`})` +
          ` fails: ${followed.error.message}`);
      }
    }
  }
  // (c) describeAction agrees
  const execution = description.checks.find(check => check.name === "execution");
  if (description.applicability === "supported") breaches.push(`${name}: throws, but describeAction says supported: ${error.message}`);
  else if (execution?.status === "failed" && details.code !== "action-failed" &&
    (execution.findings[0].code !== details.code || execution.findings[0].use !== details.use)) {
    breaches.push(`${name}: describeAction reports ${execution.findings[0].code}/${execution.findings[0].use},` +
      ` the call ${details.code}/${details.use}`);
  }
  return breaches;
}

for (const [kind, build] of Object.entries(CHARTS)) {
  test(`${kind}: every refusal is typed, its use works, and describeAction agrees`, () => {
    const program = build();
    const requests = [...appended(kind), ...GENERIC, ...owned(program)]
      .filter(request => typeof program[request.action] === "function");
    const breaches = requests.flatMap(request => contractBreaches(program, request, label(kind, request)));
    assert.deepEqual(breaches, []);
  });
}
