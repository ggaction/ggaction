import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { ChartProgram } from "../../../../src/extension.js";
import { chart as basicChart } from "../../../../src/basic.js";
import { describeAction } from "../../../../src/inspection.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";
import { isPlotCreator } from "../../../../src/actions/charts/plotRecord.js";
import { ROLE_WORDS, restateRoleWords, roleEntry, roleTableActions, roleWordsOf } from "../../../../src/actions/charts/roleWords.js";

const rows = Array.from({ length: 15 }, (_, index) => ({
  kind: index === 14 ? "total" : "delta", c: "abcde"[index % 5], s: "xyz"[index % 3],
  v: 10 + (index * 7) % 23, u: 1 + (index * 5) % 11, w: 2 + index % 4, t: index, lo: index, hi: index + 5,
  label: `L${index}`
}));
const base = chart().createCanvas().createData({ id: "d", values: rows });
const draw = build => renderToSVG(build(base));
const same = (variant, canonical, message) => assert.equal(draw(variant), draw(canonical), message);
const refusal = build => {
  try { build(base); } catch (error) { return { error, details: getErrorDetails(error) ?? {} }; }
  assert.fail("expected a refusal");
};
const summarized = (field, op, groupBy) => program => program.createSummaryData({ id: "mSummaryData", source: "d",
  groupBy, aggregates: [{ op, field, as: field }] });

// Every create facade: its request in its own words, the same request in the
// shared role words, and how it takes a value stated with its summary.
// `summary` names the canonical request a summarized value equals; a kind
// without one refuses the summary by name.
const KINDS = {
  createBarPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }),
    summary: p => p.createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }) },
  createLinePlot: { own: { x: { field: "c", fieldType: "nominal" }, y: "v" }, words: value => ({ category: "c", value }),
    summary: p => p.createLinePlot({ id: "m", x: { field: "c", fieldType: "nominal" }, y: { field: "v", aggregate: "sum" } }) },
  createAreaPlot: { own: { x: { field: "c", fieldType: "nominal" }, y: "v" }, words: value => ({ category: "c", value }),
    summary: p => summarized("v", "sum", ["c"])(p).createAreaPlot({ id: "m", data: "mSummaryData", x: { field: "c", fieldType: "nominal" }, y: "v" }) },
  createScatterPlot: { own: { x: "u", y: "v" }, words: value => ({ x: "u", value }) },
  createTextPlot: { own: { x: "c", y: "v", text: "label" }, words: value => ({ category: "c", value, text: "label" }) },
  createStripPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }) },
  createBeeswarmPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }) },
  createBoxPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }) },
  createViolinPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }) },
  createGradientPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }) },
  createIntervalPlot: { own: { x: "c", y: "v" }, words: value => ({ category: "c", value }),
    summary: p => p.createIntervalPlot({ id: "m", x: "c", y: { field: "v", center: "median", extent: "iqr" } }), aggregate: "median" },
  createRegressionPlot: { own: { x: "u", y: "v" }, words: value => ({ x: "u", value }) },
  createHorizonPlot: { own: { x: "t", y: "v" }, words: value => ({ x: "t", value }) },
  createTrailPlot: { own: { x: "t", y: "v", width: "w" }, words: value => ({ x: "t", value, width: "w" }) },
  createWaterfallPlot: { own: { x: "c", value: "v", role: "kind" }, words: value => ({ category: "c", y: value, role: "kind" }) },
  createDotPlot: { own: { category: "c", value: "v" }, words: value => ({ y: "c", x: value }),
    summary: p => p.createDotPlot({ id: "m", category: "c", value: "v", summary: "sum" }) },
  createLollipopPlot: { own: { category: "c", value: "v" }, words: value => ({ y: "c", x: value }),
    summary: p => p.createLollipopPlot({ id: "m", category: "c", value: "v", summary: "sum" }) },
  createRaincloudPlot: { own: { category: "c", value: "v" }, words: value => ({ x: "c", y: value }) },
  createPiePlot: { own: { category: "c", value: "v" }, words: value => ({ category: "c", theta: value }),
    summary: p => p.createPiePlot({ id: "m", category: "c", value: "v", aggregate: "sum" }) },
  createRosePlot: { own: { category: "c", value: "v" }, words: value => ({ theta: "c", radius: value }),
    summary: p => p.createRosePlot({ id: "m", category: "c", value: "v", aggregate: "sum" }) },
  createRadialBarPlot: { own: { category: "c", value: "v" }, words: value => ({ theta: "c", radius: value }),
    summary: p => p.createRadialBarPlot({ id: "m", category: "c", value: "v", aggregate: "sum" }) },
  createRadarPlot: { own: { category: "c", value: "v" }, words: value => ({ theta: "c", radius: value }), data: "summed",
    summary: p => summarized("v", "sum", ["c"])(p).createRadarPlot({ id: "m", data: "mSummaryData", category: "c", value: "v" }) },
  createPyramidPlot: { own: { stage: "c", value: "v" }, words: value => ({ category: "c", value }) },
  createHistogram: { own: { field: "v" }, words: value => ({ value }) },
  createDensityPlot: { own: { field: "v" }, words: value => ({ x: value }) },
  createECDFPlot: { own: { field: "v" }, words: value => ({ value }) },
  createRugPlot: { own: { x: "v", edge: "bottom" }, words: value => ({ value }) },
  createHeatmap: { own: { x: "c", y: "s", color: { field: "v", fieldType: "quantitative" } }, words: value => ({ category: "c", y: "s", value }),
    summary: p => summarized("v", "sum", ["c", "s"])(p).createHeatmap({ id: "m", data: "mSummaryData", x: "c", y: "s", color: { field: "v", fieldType: "quantitative" } }) },
  // A category is discrete: `category: "c"` is theta read as its values.
  createPolarScatterPlot: { own: { theta: { field: "c", fieldType: "nominal" }, radius: "v" }, words: value => ({ category: "c", value }) },
  createPolarLinePlot: { own: { theta: "t", radius: "v" }, words: value => ({ theta: "t", value }) }
};

// A radar draws one value per category and series: its rows are summed first
// when they repeat a category.
const radarRows = p => summarized("v", "sum", ["c"])(p);

test("every create facade reads a role in shared words as its own option, in every shape", () => {
  for (const [create, spec] of Object.entries(KINDS)) {
    const own = p => (spec.data === "summed" ? radarRows(p).createRadarPlot({ id: "m", data: "mSummaryData", ...spec.own }) : p[create]({ id: "m", ...spec.own }));
    const words = value => p => spec.data === "summed"
      ? radarRows(p)[create]({ id: "m", data: "mSummaryData", ...spec.words(value) })
      : p[create]({ id: "m", ...spec.words(value) });
    same(words("v"), own, `${create}: a value named as a string`);
    same(words({ field: "v" }), own, `${create}: a value named as { field }`);
    const aggregate = spec.aggregate ?? "sum";
    if (spec.summary !== undefined) {
      same(p => p[create]({ id: "m", ...spec.words({ field: "v", aggregate }) }), spec.summary,
        `${create}: a value named as { field, aggregate }`);
    } else {
      const { details } = refusal(p => p[create]({ id: "m", ...spec.words({ field: "v", aggregate }) }));
      assert.equal(details.reason, "no-such-role", `${create}: a summary it does not take is refused by name`);
      assert.deepEqual(details.candidates, roleWordsOf(create).concat(details.candidates.slice(roleWordsOf(create).length)));
    }
  }
});

test("a summary stated beside the value is the same request on every kind that takes one", () => {
  for (const [create, spec] of Object.entries(KINDS)) {
    if (spec.summary === undefined) continue;
    const aggregate = spec.aggregate ?? "sum";
    for (const word of ["aggregate", "summary"]) {
      same(p => p[create]({ id: "m", ...spec.words("v"), [word]: aggregate }), spec.summary, `${create} ${word}`);
    }
  }
  const { error, details } = refusal(p => p.createBarPlot({ id: "m", category: "c", value: { field: "v", aggregate: "sum" }, aggregate: "mean" }));
  assert.equal(details.reason, "statistic-stated-twice");
  assert.equal(details.use, "createBarPlot");
  assert.match(error.message, /states the summary twice/);
});

test("the series answers to color, groupBy and split on every kind that has one", () => {
  same(p => p.createBarPlot({ id: "m", x: "c", y: "v", groupBy: "s" }), p => p.createBarPlot({ id: "m", x: "c", y: "v", color: "s" }));
  same(p => p.createLinePlot({ id: "m", x: "t", y: "v", split: "s" }), p => p.createLinePlot({ id: "m", x: "t", y: "v", color: "s" }));
  same(p => p.createHistogram({ id: "m", field: "v", groupBy: "s" }), p => p.createHistogram({ id: "m", field: "v", color: "s" }));
  same(p => p.createHistogram({ id: "m", value: "v", category: "s" }), p => p.createHistogram({ id: "m", field: "v", color: "s" }));
  same(p => p.createDensityPlot({ id: "m", value: "v", color: "s" }), p => p.createDensityPlot({ id: "m", field: "v", color: "s" }));
  same(p => p.createDensityPlot({ id: "m", value: "v", category: "s" }), p => p.createDensityPlot({ id: "m", field: "v", groupBy: "s" }));
  same(p => p.createECDFPlot({ id: "m", x: "v", category: "s" }), p => p.createECDFPlot({ id: "m", field: "v", groupBy: "s" }));
  for (const create of ["createLinePlot", "createTrailPlot", "createHorizonPlot", "createIntervalPlot"]) {
    const positions = create === "createIntervalPlot" ? { x: "c", y: "v" } : { x: "t", y: "v", ...(create === "createTrailPlot" ? { width: "w" } : {}) };
    // A series word the kind does not have, set to false, says there is none.
    same(p => p[create]({ id: "m", ...positions, split: false }), p => p[create]({ id: "m", ...positions }), `${create} split: false`);
  }
  same(p => p.createECDFPlot({ id: "m", field: "v", split: false }), p => p.createECDFPlot({ id: "m", field: "v" }));
  same(p => p.createHorizonPlot({ id: "m", x: "t", y: "v", split: "s" }), p => p.createHorizonPlot({ id: "m", x: "t", y: "v", groupBy: "s" }));
  const { details } = refusal(p => p.createHorizonPlot({ id: "m", x: "t", y: "v", color: "s" }));
  assert.equal(details.reason, "no-such-role");
  assert.equal(details.optionPath, "color");
});

test("orientation turns every kind that can turn, and is refused by name on the rest", () => {
  same(p => p.createBarPlot({ id: "m", category: "c", value: { field: "v", aggregate: "sum" }, orientation: "horizontal" }),
    p => p.createBarPlot({ id: "m", y: "c", x: { field: "v", aggregate: "sum" } }));
  same(p => p.createBoxPlot({ id: "m", category: "c", value: "v", orientation: "horizontal" }), p => p.createBoxPlot({ id: "m", y: "c", x: "v" }));
  same(p => p.createIntervalPlot({ id: "m", category: "c", value: "v", orientation: "horizontal" }),
    p => p.createIntervalPlot({ id: "m", y: { field: "c", fieldType: "nominal" }, x: "v" }));
  same(p => p.createAreaPlot({ id: "m", x: "t", y: "v", orientation: "horizontal" }), p => p.createAreaPlot({ id: "m", x: "t", y: "v", valueChannel: "x" }));
  same(p => p.createDensityPlot({ id: "m", field: "v", orientation: "horizontal" }), p => p.createDensityPlot({ id: "m", field: "v", densityChannel: "x" }));
  same(p => p.createDensityPlot({ id: "m", y: "v" }), p => p.createDensityPlot({ id: "m", field: "v", densityChannel: "x" }));
  same(p => p.createRugPlot({ id: "m", value: "v", orientation: "horizontal" }), p => p.createRugPlot({ id: "m", y: "v", edge: "left" }));
  same(p => p.createDotPlot({ id: "m", x: "c", y: "v" }), p => p.createDotPlot({ id: "m", category: "c", value: "v", orientation: "vertical" }));
  same(p => p.createBarPlot({ id: "m", y: "c", x: "v", orientation: "horizontal" }), p => p.createBarPlot({ id: "m", y: "c", x: "v" }));
  assert.equal(refusal(p => p.createBarPlot({ id: "m", x: "c", y: "v", orientation: "horizontal" })).details.reason, "role-conflict");
  for (const create of ["createPiePlot", "createHorizonPlot", "createECDFPlot", "createHeatmap", "createPolarScatterPlot"]) {
    const { details } = refusal(p => p[create]({ id: "m", orientation: "horizontal" }));
    assert.equal(details.reason, "single-orientation", create);
    assert.equal(details.optionPath, "orientation", create);
  }
});

test("every create facade is in the role table, and every role it lacks is refused by name", () => {
  const creators = Object.getOwnPropertyNames(ChartProgram.prototype).filter(isPlotCreator);
  assert.deepEqual(creators.filter(name => !roleTableActions().includes(name)), [], "a complete-plot action outside the role table");
  for (const create of roleTableActions()) {
    const has = new Set(roleWordsOf(create));
    for (const word of [...ROLE_WORDS, "groupBy", "split"]) {
      if (has.has(word)) continue;
      const { error, details } = refusal(p => p[create]({ id: "m", [word]: word === "orientation" ? "horizontal" : "c" }));
      // A kind with no category or value has no orientation either; the rest
      // stand one way.
      const reason = word === "orientation" && roleEntry(create).place !== "none" ? "single-orientation" : "no-such-role";
      assert.equal(details.reason, reason, `${create} ${word}: ${error.message}`);
      assert.equal(details.code, "incompatible-resource", `${create} ${word}`);
      if (reason !== "no-such-role") continue;
      assert.deepEqual(details.candidates.slice(0, has.size), [...has], `${create} ${word} candidates`);
      if (details.use !== undefined) {
        // The sibling a refusal names has the role.
        const sibling = word === "summary" ? "aggregate" : word;
        assert.ok(roleWordsOf(details.use).includes(sibling), `${create} ${word}: ${details.use} has no ${sibling}`);
      }
    }
  }
});

test("a measured position stated with a summary is refused by name where the marks draw one row each", () => {
  for (const create of ["createScatterPlot", "createStripPlot", "createBoxPlot", "createRegressionPlot"]) {
    const x = create === "createScatterPlot" || create === "createRegressionPlot" ? "u" : "c";
    const { error, details } = refusal(p => p[create]({ id: "m", x, y: { field: "v", aggregate: "mean" } }));
    assert.equal(details.reason, "no-such-role", create);
    assert.equal(details.optionPath, "y.aggregate", create);
    assert.match(error.message, new RegExp(`Unknown ${create} y option "aggregate"`));
  }
  const { details } = refusal(p => p.createHistogram({ id: "m", value: { field: "v", aggregate: "mean" } }));
  assert.deepEqual([details.reason, details.use], ["no-such-role", "createBarPlot"]);
  same(p => p.createBarPlot({ id: "m", category: "c", value: { field: "v", aggregate: "mean" } }),
    p => p.createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "mean" } }));
});

test("a kind that measures two fields refuses one value, and names the kind that takes one", () => {
  const { details } = refusal(p => p.createDumbbellPlot({ id: "m", category: "c", value: "v" }));
  assert.deepEqual([details.reason, details.use], ["no-such-role", "createDotPlot"]);
  same(p => p.createDumbbellPlot({ id: "m", y: "c", start: "lo", end: "hi", aggregate: "mean" }),
    p => p.createDumbbellPlot({ id: "m", category: "c", start: "lo", end: "hi", summary: "mean" }));
  assert.equal(refusal(p => p.createOHLCPlot({ id: "m", x: "t", value: "v" })).details.reason, "no-such-role");
});

test("editPlot reads the shared words the way the plot's create action reads them", () => {
  const cases = [
    [p => p.createDotPlot({ id: "m", category: "c", value: { field: "v", aggregate: "mean" } }).editPlot({ value: "u" }),
      p => p.createDotPlot({ id: "m", category: "c", value: "u", summary: "mean" })],
    [p => p.createPiePlot({ id: "m", category: "c", value: { field: "v", aggregate: "sum" } }).editPlot({ value: "u" }),
      p => p.createPiePlot({ id: "m", category: "c", value: "u" })],
    [p => p.createDumbbellPlot({ id: "m", category: "c", start: "lo", end: "hi" }).editPlot({ y: "s", aggregate: "mean" }),
      p => p.createDumbbellPlot({ id: "m", category: "s", start: "lo", end: "hi", summary: "mean" })],
    [p => p.createIntervalPlot({ id: "m", x: "c", y: "v" }).editPlot({ value: "u", category: "s" }),
      p => p.createIntervalPlot({ id: "m", x: { field: "s", fieldType: "nominal" }, y: "u" })],
    [p => p.createHorizonPlot({ id: "m", x: "t", y: "v" }).editPlot({ value: "u" }), p => p.createHorizonPlot({ id: "m", x: "t", y: "u" })],
    [p => p.createRadarPlot({ id: "m", category: "c", value: { field: "v", aggregate: "mean" } }).editPlot({ theta: "s" }),
      p => p.createRadarPlot({ id: "m", category: "s", value: { field: "v", aggregate: "mean" } })],
    [p => p.createPolarScatterPlot({ id: "m", theta: "u", radius: "v" }).editPlot({ value: "w" }),
      p => p.createPolarScatterPlot({ id: "m", theta: "u", radius: "w" })],
    [p => p.createPyramidPlot({ id: "m", stage: "c", value: "v" }).editPlot({ category: "s" }), p => p.createPyramidPlot({ id: "m", stage: "s", value: "v" })],
    [p => p.createWaterfallPlot({ id: "m", x: "c", value: "v", role: "kind" }).editPlot({ y: "u" }),
      p => p.createWaterfallPlot({ id: "m", x: "c", value: "u", role: "kind" })],
    [p => p.createTrailPlot({ id: "m", x: "t", y: "v", width: "w" }).editPlot({ value: "u" }),
      p => p.createTrailPlot({ id: "m", x: "t", y: "u", width: "w" })],
    [p => p.createECDFPlot({ id: "m", field: "v" }).editPlot({ x: "u" }), p => p.createECDFPlot({ id: "m", field: "u" })],
    [p => p.createRugPlot({ id: "m", x: "v", edge: "bottom" }).editPlot({ value: "u" }), p => p.createRugPlot({ id: "m", x: "u", edge: "bottom" })],
    [p => p.createHeatmap({ id: "m", x: "c", y: "s", value: { field: "v", aggregate: "mean" } }).editPlot({ aggregate: "sum" }),
      p => p.createHeatmap({ id: "m", x: "c", y: "s", value: { field: "v", aggregate: "sum" } })],
    [p => p.createAreaPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }).editPlot({ value: "u" }),
      p => p.createAreaPlot({ id: "m", x: "c", y: { field: "u", aggregate: "sum" } })],
    [p => p.createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }).switchMark({ to: "area" }).editPlot({ value: "u" }),
      p => p.createAreaPlot({ id: "m", x: "c", y: { field: "u", aggregate: "sum" } })]
  ];
  for (const [edited, made] of cases) same(edited, made);
  for (const [build, reason] of [
    [p => p.createDumbbellPlot({ id: "m", category: "c", start: "lo", end: "hi" }).editPlot({ value: "v" }), "no-such-role"],
    [p => p.createHorizonPlot({ id: "m", x: "t", y: "v" }).editPlot({ color: "s" }), "no-such-role"],
    [p => p.createHorizonPlot({ id: "m", x: "t", y: "v" }).editPlot({ orientation: "horizontal" }), "single-orientation"],
    [p => p.createOHLCPlot({ id: "m", x: "t", low: "lo", high: "hi", open: "lo", close: "hi" }).editPlot({ value: "u" }), "no-such-role"]
  ]) assert.equal(refusal(build).details.reason, reason);
});

test("a turn restated through editPlot moves the positions the plot has", () => {
  const interval = base.createIntervalPlot({ id: "m", x: "c", y: "v" });
  assert.deepEqual(restateRoleWords(interval, "createIntervalPlot", { orientation: "horizontal" }, { x: "c", y: "v", data: "d" }),
    { y: { field: "c", fieldType: "nominal" }, x: "v" });
  const turned = interval.editPlot({ orientation: "horizontal" }).semanticSpec.layers.find(layer => layer.id === "m");
  assert.deepEqual([turned.encoding.x.field, turned.encoding.y.field], ["__mInterval_center", "c"]);
  const rug = base.createRugPlot({ id: "m", x: "v", edge: "bottom" });
  const restated = restateRoleWords(rug, "createRugPlot", { orientation: "horizontal" }, { x: "v", edge: "bottom", data: "d" });
  assert.deepEqual({ ...restated }, { x: undefined, y: "v", edge: "left" });
});

test("the record of a request made in shared words is in the action's own words", () => {
  const plot = base.createDotPlot({ id: "m", y: "c", x: { field: "v", aggregate: "mean" } });
  assert.deepEqual(plot.materializationConfigs.plots.m.options, { id: "m", category: "c", value: "v", summary: "mean", orientation: "horizontal" });
  const histogram = base.createHistogram({ id: "m", value: "v", category: "s" });
  assert.deepEqual(histogram.materializationConfigs.plots.m.options, { id: "m", field: "v", color: "s" });
  // The trace keeps the words the request was made in.
  const node = plot.trace.children.find(child => child.op === "createDotPlot");
  assert.deepEqual(node.args, { id: "m", y: "c", x: { field: "v", aggregate: "mean" } });
});

test("the Basic program reads the same role words, and refuses a summary it cannot draw by name", () => {
  const basic = basicChart().createCanvas().createData({ id: "d", values: rows });
  assert.equal(renderToSVG(basic.createBarPlot({ id: "m", category: "c", value: { field: "v", aggregate: "sum" } })),
    renderToSVG(basic.createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } })));
  assert.equal(renderToSVG(basic.createHistogram({ id: "m", value: "v" })), renderToSVG(basic.createHistogram({ id: "m", field: "v" })));
  assert.throws(() => basic.createHeatmap({ id: "m", x: "c", y: "s", value: { field: "v", aggregate: "mean" } }), error => {
    assert.equal(getErrorDetails(error)?.reason, "no-such-role");
    return true;
  });
});

test("inspection describes a create request made in role words as applicable", () => {
  const described = describeAction(base, { action: "createBarPlot", options: { category: "c", value: "v" } });
  assert.deepEqual(described.findings.filter(finding => finding.severity === "error"), []);
  const histogram = describeAction(base, { action: "createHistogram", options: { value: "v", groupBy: "s" } });
  assert.deepEqual(histogram.findings.filter(finding => finding.severity === "error"), []);
});
