import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

import { chart } from "ggaction";
import { chart as basicChart } from "ggaction/basic";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

import { CHART_KINDS, MARK, REQUESTS, ROWS } from "./appendOnly/requests.js";
import { addressOf } from "../../src/core/refusals.js";

// The refusal contract, generated over charts × requests. For every public
// call a chart refuses:
//   (a) the refusal is typed: it carries a code other than "action-failed";
//   (b) the call it names in `use` exists on the same program and, called on
//       the resource it names, succeeds or asks only for what was left out;
//   (c) describeAction with execute: true says what the call does;
//   (d) its reason is one docs/errors-and-recovery.md lists, its details are
//       the declared ones, and its message names nothing internal;
//   (e) the documentation search, given the whole message as a person pastes
//       it, ranks first the error table that lists its reason.
// Besides the requests of the append-only corpus, every chart is given a table
// of deliberately wrong requests; where one call is the fix, it is run in full.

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
    .createBarPlot({ id: MARK, x: "country", y: "sales" }).createAxes(),
  rose: () => start().createRosePlot({ id: MARK, category: "country", value: "sales" }),
  radialBar: () => start().createRadialBarPlot({ id: MARK, category: "country", value: "sales" }),
  gradient: () => start().createGradientPlot({ id: MARK, x: "country", y: "sales" }),
  raincloud: () => start().createRaincloudPlot({ id: MARK, category: "country", value: "sales" }),
  dumbbell: () => start().createDumbbellPlot({ id: MARK, category: "country", start: "price", end: "sales", summary: "mean" }),
  strict: () => chart().createCanvas({ width: 420, height: 300, layout: "strict" }).createData({ id: "sales", values: ROWS })
    .createBarPlot({ id: MARK, x: "country", y: { field: "sales", aggregate: "sum" } })
});

// Requests that read nothing from the chart they extend, and requests that
// name what each chart holds: its datasets, its marks and their parts.
// A chart beyond the append-only kinds takes the requests of the kind it is
// built on, or failing one the requests every kind takes.
const BUILT_ON = Object.freeze({ twoMarks: "bar", labelledDot: "dot", basic: "bar", strict: "bar" });
const like = kind => kind in CHART_KINDS ? kind : BUILT_ON[kind];
const recorder = new Proxy({}, { get: (_, action) => options => ({ action, options }) });
const appended = kind => like(kind) === undefined ? [] :
  REQUESTS.filter(request => request.kinds === undefined || request.kinds.includes(like(kind)))
    .map(request => request.run(recorder, like(kind)));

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

// Requests no chart should draw as asked: a field the data lacks, a role word
// of another kind, a series on a kind that keeps one per category or none, a
// value out of its domain, an option the call does not take, and calls that
// need something the chart lacks. `follow` gives, per action, the call that
// must then run in full when the refusal names it in `use` (with its `target`).
const WRONG = Object.freeze([
  { action: "editPlot", options: { category: "absent" } },
  { action: "editPlot", options: { value: "absent" } },
  { action: "editPlot", options: { start: "price" } },
  { action: "editPlot", options: { color: "segment" }, follow: { switchMark: { to: "bar", color: "segment" } } },
  { action: "editPlot", options: { color: null } },
  { action: "encodeColor", options: { field: "segment" }, follow: { switchMark: { to: "bar", color: "segment" } } },
  { action: "encodeColor", options: { field: "absent" } },
  { action: "switchMark", options: { to: "nope" } },
  { action: "switchMark", options: { to: "dumbbell" } },
  { action: "switchCategoryMark", options: { to: "point" } },
  { action: "switchCategoryMark", options: { to: 5 } },
  { action: "orderCategories", options: { channel: "color" } },
  { action: "orderCategories", options: { by: { field: "sales", aggregate: "q1" } } },
  { action: "orderCategories", options: { by: { field: "sales", aggregate: "count" } } },
  { action: "orderCategories", options: { by: "value" } },
  { action: "editPointMark", options: { opacity: 2 } },
  { action: "editCanvas", options: { margin: { tpo: 10 } } },
  { action: "editCanvas", options: { margin: { left: -4 } } },
  { action: "editCanvas", options: { plot: { width: 200, height: 160 }, width: 400 } },
  { action: "editLegend", options: { overflow: { maxItems: 2, summary: "dots" } } },
  { action: "editRegression", options: {} },
  { action: "editRaincloudPlot", options: { side: "left" } },
  { action: "editECDFPlot", options: { field: "sales" } },
  { action: "createStatisticalReference", options: { statistic: "mean" } },
  { action: "removeResource", options: { kind: "nope", id: "x" } },
  { action: "bindMarkData", options: { target: MARK, data: "sales" } },
  { action: "createLegend", options: { position: "right", alongOffset: 4 } },
  { action: "editXAxisTitle", options: { text: "Year" } }
]);

// The reasons docs/errors-and-recovery.md lists, and the detail keys
// types/diagnostics.d.ts declares.
const docs = readFileSync(new URL("../../docs/errors-and-recovery.md", import.meta.url), "utf8");
const LISTED = new Set(docs.slice(docs.indexOf("## Reasons"), docs.indexOf("### Layout details")).split("\n")
  .filter(line => line.startsWith("| `")).flatMap(line => [...line.split(" | ")[0].matchAll(/`([a-z-]+)`/g)].map(match => match[1])));
const declarations = readFileSync(new URL("../../types/diagnostics.d.ts", import.meta.url), "utf8");
const DECLARED = new Set([...declarations.slice(declarations.indexOf("interface ErrorDetails"))
  .matchAll(/readonly (\w+)\??:/g)].map(match => match[1]));
// What a message names that only the library's own code knows.
const INTERNAL = /__\w|schema field names must be unique|requires one [XY] scale|must resolve to one color value|\[object Object\]/i;

// The documentation search as the site runs it, over the committed index.
const searchContext = { document: { querySelector: () => null } };
searchContext.globalThis = searchContext;
vm.runInNewContext(readFileSync(new URL("../../docs/assets/js/docs-search.js", import.meta.url), "utf8"), searchContext);
const SEARCH_INDEX = JSON.parse(readFileSync(new URL("../../docs/search-index.json", import.meta.url), "utf8"));
const searchFirst = message => searchContext.ggactionDocsSearch.rank(SEARCH_INDEX, message)[0];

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

// The option a `use` call names its resource with comes from the action
// contract (core/refusals.js addressOf).

// What a call with only the resource it names may answer: the chart, or a
// request for the option the caller still has to give.
function asksOnlyForMore(result, option) {
  if (result.error === undefined) return true;
  const { code, optionPath } = result.details;
  // With no option given by the caller, any option asked for is one still to give.
  return ["invalid-option", "invalid-value", "missing-input"].includes(code) && (option === undefined || optionPath !== option);
}

const label = (kind, request) => `${kind}: ${request.action}(${JSON.stringify(request.options)})`;

// Every way one request breaks the contract, said so a failure lists them all.
function contractBreaches(program, request, name) {
  const breaches = [];
  const result = call(program, request);
  if (result.error !== undefined) {
    const { details, error } = result;
    // (d) a listed reason, declared details, nothing internal
    if (!LISTED.has(details.reason)) breaches.push(`${name}: reason ${details.reason} is not listed: ${error.message}`);
    const undeclared = Object.keys(details).filter(key => !DECLARED.has(key));
    if (undeclared.length > 0) breaches.push(`${name}: undeclared details ${undeclared.join(", ")}`);
    if (INTERNAL.test(error.message)) breaches.push(`${name}: names something internal: ${error.message}`);
    // (e) a pasted message finds the row of its reason
    const found = searchFirst(error.message);
    if (!(found?.reasons ?? []).includes(details.reason)) {
      breaches.push(`${name}: searching the message finds ${found?.url ?? "nothing"}, not the ${details.reason} row: ${error.message}`);
    }
    // (b) a follow-up the table states runs in full
    if (request.follow?.[details.use] !== undefined && typeof program[details.use] === "function") {
      const followed = call(program, { action: details.use, options: { ...request.follow[details.use],
        ...(details.target === undefined ? {} : { [addressOf(details.use)]: details.target }) } });
      if (followed.error !== undefined) breaches.push(`${name}: use ${details.use} fails: ${followed.error.message}`);
    }
  }
  return [...breaches, ...namedCallBreaches(program, request, name, result)];
}

function namedCallBreaches(program, request, name, result) {
  const breaches = [];
  const description = describeAction(program, { action: request.action, options: request.options, execute: true });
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
      const option = addressOf(details.use);
      const followed = call(program, { action: details.use,
        options: details.target === undefined ? {} : { [option]: details.target } });
      if (!asksOnlyForMore(followed, option)) {
        breaches.push(`${name}: use ${details.use}(${details.target === undefined ? "" : `{ ${option}: "${details.target}" }`})` +
          ` fails: ${followed.error.message}`);
      }
    }
  }
  breaches.push(...advisedCallBreaches(program, request.action, name, error, details));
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


// The sweep: every public action the action cards list, called on a bar chart
// with no request, an empty one, an unknown option, a
// value of a kind each documented option does not take, and a target the
// chart does not have. Whatever it refuses carries a code, a reason, and a
// way on: a `use` that runs on the same chart (or asks only for more),
// `candidates`, or for a value of an open domain `expected`.
const cards = JSON.parse(readFileSync(new URL("../../knowledge/action-cards.json", import.meta.url), "utf8")).cards;
const SWEPT = Object.freeze({ bar: CHART_KINDS.bar });

// Actions some of whose refusals in the sweep still give no way on (typed, with
// a reason, but with neither a `use` that runs, `candidates` nor `expected`).
// Each is a refusal still to be given one; the list only shrinks.
const NO_WAY_ON_YET = new Set([
  "applyTextMetrics", "createArcMark", "createBoxPlot", "createCalendarPlot", "createContourMark", "createErrorBand",
  "createFlowLinks", "createFlowNodes", "createGradientPlot", "createGraphPlot", "createLegend", "createParallelAxes",
  "createParameter", "createPartitionPlot", "createReferenceLine", "createRegression", "createTreePlot",
  "createTreemapPlot", "editGradientPlot", "editGraphics", "editParameter", "editRegressionStatisticsData",
  "editScale", "editSemantic", "editXAxisLabels", "editYAxisLabels", "encodeHistogram", "encodeX", "encodeXOffset",
  "encodeY", "encodeYOffset", "facet", "facetGrid", "highlightMarks", "jitterPoints", "layoutLabels",
  "navigateProjection", "removeAxes", "removeFacet", "removeMarkVisibility", "removePathOrder", "repeatCharts",
  "setMarkVisibility"
]);

// A call a message advises, `name(...)`, is the refusal's `use`, the call the
// boundary tried on this chart, or another call that runs here (asking only
// for the options the message spells out): no message advises a call
// refused here.
function advisedCallBreaches(program, action, name, error, details) {
  return [...new Set([...error.message.matchAll(/\b([a-z][A-Za-z]+)\(/g)].map(match => match[1]))]
    .filter(called => called !== action && called !== details.use && typeof program[called] === "function")
    .filter(called => !asksOnlyForMore(call(program, { action: called, options: {} }), undefined))
    .map(called => `${name}: advises ${called}(...), refused here: ${error.message}`);
}

function wrongValue(type) {
  const text = String(type);
  if (/\bnumber\b/.test(text) && !/\bstring\b/.test(text)) return "not-a-number";
  if (/\bboolean\b/.test(text) && !/\bstring\b/.test(text)) return "not-a-boolean";
  return 12345;
}

function sweptRequests(card) {
  const requests = [["no request", undefined], ["empty", {}], ["unknown option", { zzUnknown: 1 }]];
  for (const option of card.options ?? []) {
    requests.push(option.name === "target" ? ["absent target", { target: "zzAbsent" }]
      : [`wrong ${option.name}`, { [option.name]: wrongValue(option.type) }]);
  }
  return requests;
}

function sweepBreaches(program, action, label, options) {
  let error;
  try { program[action](options); return []; } catch (caught) { error = caught; }
  const details = getErrorDetails(error) ?? {};
  const name = `${action} (${label})`;
  const breaches = [];
  if (details.code === undefined || details.code === "action-failed") breaches.push(`${name}: untyped: ${error.message}`);
  if (details.reason === undefined) breaches.push(`${name}: no reason: ${error.message}`);
  if (details.use === undefined && details.expected === undefined && !(details.candidates?.length > 0) && !NO_WAY_ON_YET.has(action)) {
    breaches.push(`${name}: ${details.reason} with no way on: ${error.message}`);
  }
  breaches.push(...advisedCallBreaches(program, action, name, error, details));
  if (details.use !== undefined) {
    const option = addressOf(details.use);
    const followed = typeof program[details.use] === "function"
      ? call(program, { action: details.use, options: details.target === undefined ? {} : { [option]: details.target } })
      : { error: new Error("not on this program"), details: {} };
    if (!asksOnlyForMore(followed, option)) breaches.push(`${name}: use ${details.use} fails: ${followed.error.message}`);
  }
  return breaches;
}


// Where a refusal is made: an ambiguous or missing target is said with the
// resources there are, and a step a refusal requires names its call.
const sourceFiles = dir => readdirSync(new URL(`../../src/${dir}/`, import.meta.url), { recursive: true })
  .filter(file => file.endsWith(".js")).map(file => [`src/${dir}/${file}`,
    readFileSync(new URL(`../../src/${dir}/${file}`, import.meta.url), "utf8")]);

// One test file is one process, and the whole contract takes a single process
// many minutes on a slow machine. It is registered in parts, each from a test
// file of its own, so the parts run side by side: the kinds that take longest,
// the sweep of every action, and the rest. A kind whose requests take longer
// than every other kind's together is itself dealt into slices of them.
const SLICED = Object.freeze({ raincloud: 4 });
const SLOWER = Object.freeze(["scatter", "ecdf", "line", "box", "gradient", "rose"]);
const slicesOf = kind => SLICED[kind] ?? 1;
const partOf = (kind, slice) => kind in SLICED ? `${kind}-${slice + 1}` : SLOWER.includes(kind) ? "distributions" : "charts";

/** Every chart kind the contract is generated over. */
export const REFUSAL_CONTRACT_KINDS = Object.freeze(Object.keys(CHARTS));

/** The parts of the contract, and the chart kinds (or slices of one) each registers. */
export const REFUSAL_CONTRACT_PARTS = Object.freeze({
  ...Object.fromEntries(["charts", "distributions", ...Object.entries(SLICED).flatMap(([kind, slices]) =>
    Array.from({ length: slices }, (_, slice) => partOf(kind, slice)))].map(part => [part, Object.freeze(Object.keys(CHARTS)
    .flatMap(kind => Array.from({ length: slicesOf(kind) }, (_, slice) => [kind, slice]))
    .filter(([kind, slice]) => partOf(kind, slice) === part).map(([kind, slice]) => slicesOf(kind) === 1 ? kind : `${kind}:${slice}`))])),
  sweep: Object.freeze(Object.keys(SWEPT).map(kind => `sweep:${kind}`))
});

/** Register one part of the refusal contract in the calling test file's process. */
export function registerRefusalContract(part) {
  if (!Object.hasOwn(REFUSAL_CONTRACT_PARTS, part)) throw new Error(`Unknown refusal contract part "${part}".`);
  for (const [kind, build] of Object.entries(CHARTS)) {
    const slices = slicesOf(kind);
    for (let slice = 0; slice < slices; slice += 1) {
      if (partOf(kind, slice) !== part) continue;
      const name = slices === 1 ? kind : `${kind} (${slice + 1} of ${slices})`;
      test(`${name}: every refusal is typed, its use works, and describeAction agrees`, () => {
        const program = build();
        const requests = [...appended(kind), ...GENERIC, ...WRONG, ...owned(program)]
          .filter(request => typeof program[request.action] === "function")
          .filter((_, index) => index % slices === slice);
        const breaches = requests.flatMap(request => contractBreaches(program, request, label(kind, request)));
        assert.deepEqual(breaches, []);
      });
    }
  }
  for (const [kind, build] of part === "sweep" ? Object.entries(SWEPT) : []) {
    test(`${kind}: every action refuses a wrong request with a reason and a way on`, () => {
      const program = build();
      const breaches = cards.filter(card => typeof program[card.name] === "function")
        .flatMap(card => sweptRequests(card).flatMap(([label, options]) => sweepBreaches(program, card.name, label, options)));
      assert.deepEqual(breaches, []);
    });
  }
  if (part === "charts") {
    test("an ambiguous or missing target is never refused bare", () => {
      const bare = /throw new (?:Type|Range)?Error\([^;]*(?:is ambiguous; provide|requires target\b|requires an explicit target|unambiguous target)/;
      const found = ["actions", "selectors"].flatMap(sourceFiles)
        .flatMap(([file, text]) => text.split("\n").map((line, index) => [file, index + 1, line]))
        .filter(([, , line]) => bare.test(line)).map(([file, line]) => `${file}:${line}`);
      assert.deepEqual(found, []);
    });

    test("a step a refusal requires names the call that makes it", () => {
      const unnamed = [];
      for (const [file, text] of ["actions", "selectors", "grammar", "materialization", "core"].flatMap(sourceFiles)) {
        for (const match of text.matchAll(/stepRequired\(/g)) {
          if (/function stepRequired/.test(text.slice(Math.max(0, match.index - 16), match.index + 12))) continue;
          let depth = 0, end = match.index + "stepRequired".length;
          for (; end < text.length; end += 1) {
            if (text[end] === "(") depth += 1;
            else if (text[end] === ")" && --depth === 0) break;
          }
          if (!/\buse\b/.test(text.slice(match.index, end))) unnamed.push(`${file}:${text.slice(0, match.index).split("\n").length}`);
        }
      }
      assert.deepEqual(unnamed, []);
    });
  }
}
