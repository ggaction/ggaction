import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";
import { renderToSVG } from "ggaction/svg";

// One word per role: an author who writes the neighbouring word for an option
// (`id` where an edit says `target`, `source` where a plot says `data`, a
// plural for its singular) gets the call they meant. A word another action
// owns (`layout`, `stack`) runs as that action. Both words at once is refused
// with `reason: "option-renamed"` naming the word the action takes.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, w: 1 + (n % 4) });
  }
}
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const bar = () => base().createBarPlot({ id: "m", x: "c", y: "v", color: "s" });

test("an edit or removal reads id as its target and target as its id", () => {
  const p = bar().createParameter({ id: "k", value: 1 });
  assert.equal(p.removeMark({ id: "m" }).semanticSpec.layers.length, 0);
  assert.deepEqual(p.editBarMark({ id: "m", opacity: 0.5 }).semanticSpec, p.editBarMark({ target: "m", opacity: 0.5 }).semanticSpec);
  assert.equal(p.editScale({ target: "y", nice: false }).semanticSpec.scales.find(scale => scale.id === "y").nice, false);
  assert.deepEqual(p.editParameter({ id: "k", value: 2 }).semanticSpec, p.editParameter({ target: "k", value: 2 }).semanticSpec);
  assert.deepEqual(p.removeParameter({ target: "k" }).semanticSpec, p.removeParameter({ id: "k" }).semanticSpec);
  assert.equal(base().removeData({ target: "d" }).semanticSpec.datasets.length, 0);
});

test("the call runs in the action's own word, so its trace and refusals are that call's", () => {
  const p = bar();
  const removed = p.removeMark({ id: "m" });
  assert.deepEqual(removed.trace.children.at(-1).args, { target: "m" });
  // A removal of what is not there is still that removal's own answer.
  assert.throws(() => p.removeMark({ id: "nope" }), error =>
    getErrorDetails(error).code === "missing-resource" && getErrorDetails(error).optionPath === "target");
});

test("a plot reads source as its data and a data edit reads data as its source", () => {
  const p = base().createData({ id: "e", values: rows });
  assert.equal(p.createBarPlot({ id: "m", x: "c", y: "v", source: "e" }).semanticSpec.layers[0].data, "e");
  const box = p.createBoxPlot({ id: "m", x: "c", y: "v", data: "d" });
  assert.deepEqual(box.editBoxPlot({ source: "e" }).semanticSpec, box.editBoxPlot({ data: "e" }).semanticSpec);
  const density = p.createDensityPlot({ id: "m", field: "v", data: "d" });
  assert.deepEqual(density.editDensity({ data: "e" }).semanticSpec, density.editDensity({ source: "e" }).semanticSpec);
});

test("a create never reads target as the id it makes", () => {
  assert.throws(() => base().createBarPlot({ x: "c", y: "v", target: "m" }), error =>
    getErrorDetails(error).optionPath === "target");
});

test("layout and stack on a plot that has no such option run as layoutSeries", () => {
  const mode = p => p.semanticSpec.layers[0].layout?.mode;
  assert.equal(mode(bar()), "group");
  assert.equal(mode(bar().editPlot({ layout: "stack" })), "stack");
  assert.equal(mode(bar().editPlot({ stack: "normalize" })), "fill");
  assert.equal(mode(base().createBarPlot({ id: "m", x: "c", y: "v", color: "s", layout: "fill" })), "fill");
  const shared = bar();
  assert.deepEqual(shared.editPlot({ layout: "stack" }).semanticSpec, shared.layoutSeries({ target: "m", mode: "stack" }).semanticSpec);
});

test("a plural names its singular and a stroke width its line width", () => {
  const shared = base();
  const p = shared.createBarPlot({ id: "m", x: "c", y: "v", bars: { opacity: 0.5 } });
  assert.deepEqual(p.semanticSpec, shared.createBarPlot({ id: "m", x: "c", y: "v", bar: { opacity: 0.5 } }).semanticSpec);
});

test("both words at once is refused with the word the action takes", () => {
  assert.throws(() => bar().removeMark({ id: "m", target: "m" }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "option-renamed");
    assert.equal(details.use, "removeMark");
    assert.deepEqual(details.candidates, ["target"]);
    return true;
  });
  // The named call works.
  assert.equal(bar().removeMark({ target: "m" }).semanticSpec.layers.length, 0);
});

test("a word with no neighbour stays an unknown option", () => {
  assert.throws(() => bar().editBarMark({ target: "m", zork: 1 }), error =>
    getErrorDetails(error).code === "invalid-option" && getErrorDetails(error).optionPath === "zork");
});

test("a static description accepts the neighbouring word the call accepts", () => {
  const p = bar();
  // The word is not a finding, run or not; a run also says which mark an untargeted call acted on.
  const problems = description => description.findings.filter(finding => finding.severity !== "info");
  for (const execute of [true, false]) {
    assert.deepEqual(problems(describeAction(p, { action: "removeMark", options: { id: "m" }, execute })), []);
    assert.deepEqual(problems(describeAction(p, { action: "editPlot", options: { layout: "stack" }, execute })), []);
  }
  assert.equal(describeAction(p, { action: "removeMark", options: { zork: "m" } }).findings[0].reason, "unknown-option");
});

test("a weight is a field string or { field, kind? } wherever a weight is read", () => {
  const count = p => p.semanticSpec.layers[0].encoding.y.aggregate;
  const shared = base();
  const asString = shared.createHistogram({ id: "m", x: "v", weight: "w" });
  const asObject = shared.createHistogram({ id: "m", x: "v", weight: { field: "w" } });
  assert.equal(count(asString), "count");
  assert.deepEqual(asString.graphicSpec, asObject.graphicSpec);
  const ecdfString = shared.createECDFPlot({ id: "m", field: "v", weight: "w" });
  const ecdfObject = shared.createECDFPlot({ id: "m", field: "v", weight: { field: "w" } });
  assert.deepEqual(ecdfString.graphicSpec, ecdfObject.graphicSpec);
});

test("a line's strokeDash string is a dash style when it names one and a field otherwise", () => {
  const dash = options => base().createLinePlot({ id: "m", x: "u", y: "v", ...options }).semanticSpec.layers[0].encoding.strokeDash;
  assert.equal(dash({ strokeDash: "s" }).field, "s");
  assert.deepEqual(dash({ strokeDash: "dotted" }), { datum: "dotted" });
});

// Item ids carry a per-dataset identity: the drawing is compared, not the ids.
const drawn = program => renderToSVG(program).replace(/ggaction-clip-[a-z0-9]+/g, "clip");
const same = (left, right) => assert.ok(drawn(left) === drawn(right), "the two calls draw the same chart");
const line = () => base().createLinePlot({ id: "m", x: "u", y: "v" });

test("a mark's colour is its fill, or a line's stroke, and a guide's stroke is its colour", () => {
  same(line().editLineMark({ color: "#f00" }), line().editLineMark({ stroke: "#f00" }));
  same(bar().editBarMark({ color: "#f00" }), bar().editBarMark({ fill: "#f00" }));
  same(bar().editXAxisLine({ stroke: "#f00" }), bar().editXAxisLine({ color: "#f00" }));
  // A word a reading wrote is not read again: fill on a heatmap rect is not its stroke.
  assert.throws(() => base().createHeatmap({ x: { field: "c", fieldType: "nominal" }, y: { field: "s", fieldType: "nominal" },
    color: "v", rect: { fill: "red" } }), /Unknown createHeatmap rect option "fill"/);
});

test("a word inside an option object is read in that object's own words", () => {
  same(bar().editCanvas({ plotBorder: { stroke: "red", strokeWidth: 2 } }),
    bar().editCanvas({ plotBorder: { color: "red", lineWidth: 2 } }));
  same(base().createBarPlot({ id: "m", x: "c", y: "v", bar: { color: "red" } }),
    base().createBarPlot({ id: "m", x: "c", y: "v", bar: { fill: "red" } }));
  const encoded = binStep => base().createBarMark({ id: "p", data: "d" })
    .encodeX({ target: "p", field: "v", bin: binStep ? { binStep: 2 } : { step: 2 } }).semanticSpec.layers[0].encoding.x;
  assert.deepEqual(encoded(true), encoded(false));
});

test("a group is read flat where an action takes its members, and members as their group", () => {
  same(base().createHistogram({ id: "m", field: "v", bin: { maxBins: 4 } }), base().createHistogram({ id: "m", field: "v", maxBins: 4 }));
  same(base().createHistogram({ id: "m", field: "v", bin: { step: 4 } }), base().createHistogram({ id: "m", field: "v", binStep: 4 }));
  const filtered = options => base().filterData({ id: "f", source: "d", ...options }).semanticSpec.datasets.at(-1).transform;
  assert.deepEqual(filtered({ field: "v", op: "gt", value: 12 }), filtered({ field: "v", predicate: { op: "gt", value: 12 } }));
  same(bar().filterMarks({ where: { field: "v", op: "gt", value: 12 } }), bar().filterMarks({ field: "v", op: "gt", value: 12 }));
  same(bar().filterMarks({ predicate: { field: "v", op: "gt", value: 12 } }), bar().filterMarks({ field: "v", op: "gt", value: 12 }));
});

test("a channel's scale named beside it is that channel's scale, on every plot", () => {
  same(base().createBarPlot({ id: "m", x: "c", y: "v", yScale: { domain: [0, 100] } }),
    base().createBarPlot({ id: "m", x: "c", y: { field: "v", scale: { domain: [0, 100] } } }));
  const domains = p => Object.fromEntries(p.semanticSpec.scales.map(scale => [scale.id, scale.domain]));
  const density = base().createDensityPlot({ id: "m", field: "v", xScale: { domain: [0, 50] }, yScale: { domain: [0, 1] } });
  assert.deepEqual(domains(density), { x: [0, 50], y: [0, 1] });
  assert.deepEqual(domains(base().createDensityPlot({ id: "m", field: "v" }).editDensity({ xScale: { domain: [0, 50] } })).x, [0, 50]);
  // The density scale is the chart's y scale: editDensity names the call that edits it, and that call runs.
  assert.throws(() => base().createDensityPlot({ id: "m", field: "v" }).editDensity({ yScale: { domain: [0, 1] } }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.use, "editYScale");
    assert.deepEqual(domains(base().createDensityPlot({ id: "m", field: "v" })[details.use]({ domain: [0, 1] })).y, [0, 1]);
    return true;
  });
});

test("an order's direction and its list, a replayed call's action, a size's width and height", () => {
  same(bar().orderCategories({ order: "descending" }), bar().orderCategories({ direction: "descending" }));
  same(bar().orderCategories({ order: ["e", "d", "c", "b", "a"] }), bar().orderCategories({ values: ["e", "d", "c", "b", "a"] }));
  same(bar().fitCanvas({ minPlotSize: 100 }), bar().fitCanvas({ minPlotWidth: 100, minPlotHeight: 100 }));
  const facetted = () => bar().facet({ field: "s" });
  same(facetted().editFacetSource({ action: { action: "editBarMark", options: { fill: "red" } } }),
    facetted().editFacetSource({ action: { method: "editBarMark", options: { fill: "red" } } }));
  same(bar().editXAxisTitle({ title: "C" }), bar().editXAxisTitle({ text: "C" }));
});

test("one value set per word: null resets as \"auto\", neighbouring values are read, false removes a title", () => {
  same(bar().editYScale({ domain: [0, 50] }).editYScale({ domain: null }), bar().editYScale({ domain: [0, 50] }).editYScale({ domain: "auto" }));
  same(line().editCanvas({ margin: 40 }).editCanvas({ margin: null }), line().editCanvas({ margin: 40 }).editCanvas({ margin: "auto" }));
  same(bar().createTitle({ text: "T" }).editTitle({ align: "middle" }), bar().createTitle({ text: "T" }).editTitle({ align: "center" }));
  same(bar().createTitle({ text: "T" }).editTitle({ align: "start" }), bar().createTitle({ text: "T" }).editTitle({ align: "left" }));
  same(bar().createOverlay({ id: "o", missing: "skip" }), bar().createOverlay({ id: "o", missing: "break" }));
  same(bar().editXAxisTitle({ text: false }), bar().editXAxis({ title: false }));
  same(bar().createTitle({ text: "T" }).editTitle({ text: false }), bar().createTitle({ text: "T" }).removeTitle());
  // A value with no neighbour keeps its refusal.
  assert.throws(() => bar().editYScale({ domain: "wide" }), /domain/);
});

test("null is the word \"auto\" only where the option knows that word: text and names are never called auto", () => {
  // An id, a title and a dataset name take any text, so there null is refused as it always was.
  assert.throws(() => bar().createTitle({ text: null }));
  assert.throws(() => bar().createOverlay({ id: null }));
  assert.throws(() => chart().createData({ id: null, values: [{ a: 1 }] }));
  for (const program of [bar().createTitle({ text: "T" })]) {
    assert.throws(() => program.editTitle({ text: null }));
    assert.equal(program.semanticSpec.title?.text ?? program.guideConfigs?.title?.text ?? "T", "T");
  }
});

test("margin \"auto\" is the margin the default layout starts from, whole or per side", () => {
  const margin = p => p.materializationConfigs.canvas.margin;
  const start = margin(chart().createCanvas());
  assert.deepEqual(margin(chart().createCanvas().editCanvas({ margin: 5 }).editCanvas({ margin: "auto" })), start);
  assert.deepEqual(margin(chart().createCanvas().editCanvas({ margin: 5 }).editCanvas({ margin: { top: "auto" } })), { top: start.top, right: 5, bottom: 5, left: 5 });
  assert.deepEqual(margin(chart().createCanvas({ margin: "auto" })), margin(chart().createCanvas()));
  // Creating the Canvas again revises it; a value it refuses is said as such, not as a second Canvas.
  assert.throws(() => chart().createCanvas().createCanvas({ margin: { top: "x" } }), error => getErrorDetails(error).optionPath === "margin.top");
});

test("the numeric format subset is read wherever a format is", () => {
  const texts = p => p.graphicSpec.objects.yAxisLabels.items.map(item => item.properties.text);
  const money = texts(bar().editYAxisLabels({ format: "$,.0f" }));
  assert.ok(money.length > 0 && money.every(text => /^\$[\d,]+$/.test(text)), JSON.stringify(money));
  assert.ok(texts(bar().editYAxisLabels({ format: ".0%" })).every(text => /%$/.test(text)));
});

test("a refused request is never read again through its accessors", () => {
  // A neighbouring word on a request read through a getter: the request is
  // refused once, as written, and its getter runs only as the action reads it.
  let reads = 0;
  const request = { id: "plot", data: "missing" };
  Object.defineProperty(request, "colour", { enumerable: true, get() { reads += 1; return "red"; } });
  const before = chart().createCanvas();
  assert.throws(() => before.createScatterPlot(request));
  const once = reads;
  assert.throws(() => before.createScatterPlot(request));
  assert.equal(reads, 2 * once, "each call reads the request as often as the action itself does");
  assert.ok(once <= 1);
});

test("a source the chart lacks, named in any word, is refused naming the datasets it has", () => {
  const p = chart().createCanvas().createData({ id: "sales", values: [{ c: "a", v: 1 }] });
  for (const request of [{ source: "absent" }, { target: "absent" }]) {
    assert.throws(() => p.createStackData(request), error => {
      const details = getErrorDetails(error);
      return details.code === "missing-resource" && details.resourceId === "absent" && details.candidates.includes("sales");
    });
  }
});
