import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

// A position request is read against what the mark already says and against
// its data, never against how the chart happened to be built: a field of text
// is a category on every mark, options said alone keep the encoded field, and
// a mark's own scale follows it to another kind of field.

const rows = ["North", "South", "East", "West"].flatMap((region, r) =>
  ["Retail", "Online"].map((channel, c) => ({
    region, channel, sales: 20 + r * 7 + c * 5, price: 4 + r + c * 2, step: r * 2 + c
  })));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const layer = (program, id) => program.semanticSpec.layers.find(candidate => candidate.id === id);
const scale = (program, id, channel) => program.semanticSpec.scales.find(candidate => candidate.id === layer(program, id).encoding[channel].scale);
const scatter = () => base().createScatterPlot({ id: "main", x: "price", y: "sales" });
const bars = () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
const drawn = program => JSON.parse(JSON.stringify(program.graphicSpec, (key, value) =>
  ["id", "identity", "key", "lineage", "logicalDataId", "rowKeys"].includes(key) ? undefined : value));

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return assert.fail("Expected the call to fail.");
}

const MARKS = [
  ["point", program => program.createPointMark({ id: "main" }), "point"],
  ["line", program => program.createLineMark({ id: "main" }), "point"],
  ["area", program => program.createAreaMark({ id: "main" }), "point"],
  ["text", program => program.createTextMark({ id: "main" }), "point"],
  ["tick", program => program.createTickMark({ id: "main" }), "point"],
  ["rule", program => program.createRuleMark({ id: "main" }), "point"],
  ["bar", program => program.createBarMark({ id: "main" }), "band"],
  ["rect", program => program.createRectMark({ id: "main" }), "band"]
];

for (const [name, create, discrete] of MARKS) {
  for (const [channel, method] of [["x", "encodeX"], ["y", "encodeY"]]) {
    test(`a field of text is a category on a ${name} mark's ${channel}`, () => {
      const encoded = create(base())[method]({ field: "region" });
      assert.equal(layer(encoded, "main").encoding[channel].fieldType, "nominal");
      assert.equal(scale(encoded, "main", channel).type, discrete);
    });
  }
}

test("a line's categories may be said on y before its measure on x", () => {
  const line = () => base().createLineMark({ id: "main" });
  const yFirst = line().encodeY({ field: "region" }).encodeX({ field: "sales" });
  const xFirst = line().encodeX({ field: "sales" }).encodeY({ field: "region" });
  assert.deepEqual(yFirst.graphicSpec.objects.main.items.map(item => item.properties.commands),
    xFirst.graphicSpec.objects.main.items.map(item => item.properties.commands));
  assert.throws(() => line().encodeX({ field: "step", fieldType: "temporal" }).encodeY({ field: "region" }),
    /Line y encoding of a nominal field requires a quantitative encoding on the other axis, or an aggregate\./);
});

test("a field of numbers is still a measure, and a stated type still decides", () => {
  const numbers = base().createPointMark({ id: "main" }).encodeX({ field: "price" });
  assert.equal(layer(numbers, "main").encoding.x.fieldType, "quantitative");
  const stated = base().createPointMark({ id: "main" }).encodeX({ field: "price", fieldType: "ordinal" });
  assert.equal(layer(stated, "main").encoding.x.fieldType, "ordinal");
  assert.throws(() => base().createPointMark({ id: "main" }).encodeX({ field: "region", fieldType: "quantitative" }),
    /must contain a finite number/);
});

test("date text lies on a time axis, and names a band where the mark stands on one", () => {
  const dated = rows.map((row, index) => ({ ...row, day: `2024-03-${String(index + 1).padStart(2, "0")}` }));
  const source = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: dated });
  const line = source().createLinePlot({ id: "main", x: "day", y: "sales" });
  assert.equal(layer(line, "main").encoding.x.fieldType, "temporal");
  assert.equal(scale(line, "main", "x").type, "time");
  const moved = source().createScatterPlot({ id: "main", x: "price", y: "sales" }).encodeX({ field: "day" });
  assert.equal(scale(moved, "main", "x").type, "time");
  assert.equal(scale(moved.encodeX({ field: "region" }), "main", "x").type, "point");
  const bar = source().createBarPlot({ id: "main", x: "day", y: { field: "sales", aggregate: "sum" } });
  assert.equal(layer(bar, "main").encoding.x.fieldType, "nominal");
  assert.equal(scale(bar, "main", "x").type, "band");
});

test("an arc's angle stays a measure", () => {
  const arc = chart().createCanvas({ width: 300, height: 300 }).createData({ values: [{ value: "2" }] }).createArcMark();
  assert.throws(() => arc.encodeTheta({ field: "value" }), /non-negative finite numbers at row 0/);
});

test("a rule reads its field's own type and still asks when the field states none", () => {
  const numbers = base().createRuleMark({ id: "main" }).encodeX({ field: "price" });
  assert.equal(layer(numbers, "main").encoding.x.fieldType, "quantitative");
  const mixed = chart().createCanvas().createData({ values: [{ v: 1 }, { v: "a" }] }).createRuleMark({ id: "main" });
  assert.throws(() => mixed.encodeX({ field: "v" }), /requires fieldType/);
});

test("facades read a text field as categories too", () => {
  for (const [create, id] of [
    [program => program.createScatterPlot({ id: "main", x: "region", y: "sales" }), "main"],
    [program => program.createLinePlot({ id: "main", x: "region", y: "sales" }), "main"],
    [program => program.createAreaPlot({ id: "main", x: "region", y: "sales" }), "main"]
  ]) {
    const plot = create(base());
    assert.equal(layer(plot, id).encoding.x.fieldType, "nominal");
    assert.equal(scale(plot, id, "x").type, "point");
    assert.deepEqual(plot.resolvedScales.x.domain, ["North", "South", "East", "West"]);
  }
});

test("a mark's own scale follows it to a field of another kind, as if it had been built that way", () => {
  const moved = scatter().encodeX({ field: "region" });
  const built = base().createScatterPlot({ id: "main", x: "region", y: "sales" });
  assert.equal(scale(moved, "main", "x").type, "point");
  assert.deepEqual(drawn(moved), drawn(built));

  const back = moved.encodeX({ field: "price", fieldType: "quantitative" });
  assert.equal(scale(back, "main", "x").type, "linear");
  assert.deepEqual(drawn(back), drawn(scatter()));

  const line = base().createLinePlot({ id: "main", x: "step", y: "sales" }).encodeX({ field: "region" });
  assert.deepEqual(drawn(line), drawn(base().createLinePlot({ id: "main", x: "region", y: "sales" })));
  const area = base().createAreaPlot({ id: "main", x: "step", y: "sales" }).encodeX({ field: "region" });
  assert.deepEqual(drawn(area), drawn(base().createAreaPlot({ id: "main", x: "region", y: "sales" })));
});

test("a chart whose Canvas made room for its guides changes kind the same way", () => {
  const small = chart().createCanvas({ width: 360, height: 260 }).createData({ id: "rows", values: rows })
    .createScatterPlot({ id: "main", x: "price", y: "sales", color: "channel" })
    .createLegend({ target: "main", channels: ["color"] });
  assert.equal(small.materializationConfigs.canvas.adoptedLayout, true);
  const byRegion = small.encodeX({ field: "region" });
  assert.equal(scale(byRegion, "main", "x").type, "point");
  assert.deepEqual(byRegion.resolvedScales.x.domain, ["North", "South", "East", "West"]);
  assert.deepEqual(small.encodeY({ field: "region" }).resolvedScales.y.domain, ["North", "South", "East", "West"]);
  const back = byRegion.encodeX({ field: "price", fieldType: "quantitative" });
  assert.equal(scale(back, "main", "x").type, "linear");
});

test("the earlier program is untouched by a change of kind", () => {
  const original = scatter();
  const before = stateSnapshot(original);
  original.encodeX({ field: "region" });
  assertStateUnchanged(original, before);
});

test("a scale other marks read keeps its type and the refusal says how to go on", () => {
  const shared = scatter().createPointMark({ id: "second", data: "rows" });
  const { error, details } = failure(() => shared.encodeX({ target: "second", field: "region" }));
  assert.match(error.message, /^Scale "x" cannot change type from "linear" to "point"\. .*pass scale: \{ id: "<new id>" \}/);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "shared-scale");
  assert.equal(details.resourceId, "x");
  assert.equal(details.use, "encodeX");
  const own = shared.encodeX({ target: "second", field: "region", scale: { id: "regions" } });
  assert.equal(scale(own, "second", "x").type, "point");
  assert.equal(scale(own, "main", "x").type, "linear");
});

test("options said alone keep the field already encoded", () => {
  const mean = bars().encodeY({ aggregate: "mean" });
  assert.deepEqual(drawn(mean), drawn(base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "mean" } })));
  assert.equal(layer(mean, "main").encoding.y.field, "sales");

  const domain = scatter().encodeY({ scale: { domain: [0, 100] } });
  assert.equal(layer(domain, "main").encoding.y.field, "sales");
  assert.deepEqual(domain.resolvedScales.y.domain, [0, 100]);

  const ordinal = base().createScatterPlot({ id: "main", x: "step", y: "sales" }).encodeX({ fieldType: "ordinal" });
  assert.equal(layer(ordinal, "main").encoding.x.field, "step");
  assert.equal(scale(ordinal, "main", "x").type, "point");

  const same = scatter();
  assert.deepEqual(drawn(same.encodeX({})), drawn(same));
});

test("a mark with nothing encoded still needs a field", () => {
  assert.throws(() => base().createPointMark({ id: "main" }).encodeX({ scale: { domain: [0, 1] } }), /exactly one of field or datum/);
  assert.throws(() => base().createBarMark({ id: "main" }).encodeY({ aggregate: "mean" }), /field must be a non-empty string/);
});

test("a count keeps no field, and a histogram's count follows its binned x", () => {
  const histogram = base().createBarMark({ id: "main" }).encodeHistogram({ field: "sales", maxBins: 4 });
  const moved = histogram.encodeHistogram({ field: "price", maxBins: 4 });
  assert.equal(layer(moved, "main").encoding.x.field, "price");
  assert.equal(layer(moved, "main").encoding.y.field, "price");
});

test("marks that share an axis and measure different things are each named on it", () => {
  const combined = bars().createLinePlot({ id: "trend", x: "region", y: { field: "price", aggregate: "mean" }, guides: false });
  assert.equal(layer(combined, "trend").encoding.x.scale, "x");
  assert.equal(combined.guideConfigs.axis.y.title.text ?? combined.graphicSpec.objects.yAxisTitle.properties.text, "sum(sales) / mean(price)");
  const edited = combined.encodeY({ target: "main", aggregate: "mean" }).editLineMark({ stroke: "#111827" });
  assert.equal(layer(edited, "main").encoding.y.aggregate, "mean");
  assert.equal(edited.markConfigs.trend.stroke, "#111827");
});
