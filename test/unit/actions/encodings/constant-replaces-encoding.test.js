import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

// A mark property is said one way at a time. A constant said after a field
// encoding is the later statement: the encoding goes, with the legend nobody
// needs any more, and every item takes the constant. It reads the same
// whichever action says the constant, on every mark.

const rows = ["North", "South", "East", "West"].flatMap((region, r) =>
  ["Retail", "Online"].map((channel, c) => ({
    region, channel, sales: 20 + r * 7 + c * 5, price: 4 + r + c * 2, share: (r + c + 1) / 6, step: r * 2 + c
  })));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const layer = (program, id) => program.semanticSpec.layers.find(candidate => candidate.id === id);
const said = (program, id, property) => [...new Set(program.graphicSpec.objects[id].items.map(item => item.properties[property]))];
const legends = program => Object.values(program.guideConfigs.legend ?? {}).filter(config => config !== undefined);

function assertReplaced(program, id, channel, property, value) {
  assert.equal(layer(program, id).encoding?.[channel], undefined, `${channel} encoding is gone`);
  assert.equal(layer(program, id).conditionals?.[channel], undefined, `${channel} condition is gone`);
  assert.deepEqual(said(program, id, property), [value], `every item has the constant ${property}`);
  assert.deepEqual(legends(program).filter(config => config.target === id), [], "no legend is left for the mark");
}

const scatter = () => base().createScatterPlot({ id: "main", x: "price", y: "sales" });

const CASES = [
  ["point fill", () => scatter().encodeColor({ field: "channel" }).createLegend(),
    chart => chart.editPointMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["point shape", () => scatter().encodeShape({ field: "channel" }).createLegend(),
    chart => chart.editPointMark({ shape: "square" }), "shape", "fill", "#4c78a8"],
  ["point stroke", () => scatter().encodeStroke({ field: "channel" }),
    chart => chart.editPointMark({ stroke: "#111827" }), "stroke", "stroke", "#111827"],
  ["point opacity", () => scatter().encodeOpacity({ field: "share" }),
    chart => chart.editPointMark({ opacity: 0.5 }), "opacity", "opacity", 0.5],
  ["point radius", () => scatter().encodeSize({ field: "share" }),
    chart => chart.encodeRadius({ value: 6 }), "size", "radius", 6],
  ["bar fill", () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel" }),
    chart => chart.editBarMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["bar stroke", () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }).encodeStroke({ field: "region" }),
    chart => chart.editBarMark({ stroke: "#111827" }), "stroke", "stroke", "#111827"],
  ["line stroke over a color field", () => base().createLinePlot({ id: "main", x: "step", y: "sales" }).encodeColor({ field: "channel" }),
    chart => chart.editLineMark({ stroke: "#111827" }), "color", "stroke", "#111827"],
  ["line stroke said through the encoder", () => base().createLinePlot({ id: "main", x: "step", y: "sales" }).encodeColor({ field: "channel" }),
    chart => chart.encodeStroke({ value: "#111827" }), "color", "stroke", "#111827"],
  ["area fill", () => base().createAreaPlot({ id: "main", x: "step", y: "sales", color: "channel" }),
    chart => chart.editAreaMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["arc fill", () => base().createPiePlot({ id: "main", category: "region", value: "sales" }),
    chart => chart.editArcMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["rect fill", () => base().createHeatmap({ id: "main", x: "region", y: "channel", color: "sales" }),
    chart => chart.editRectMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["text fill", () => base().createTextPlot({ id: "main", x: "price", y: "sales", text: "region" }).encodeColor({ field: "channel" }),
    chart => chart.editTextMark({ fill: "#0f766e" }), "color", "fill", "#0f766e"],
  ["tick stroke", () => base().createRugPlot({ id: "main", x: "price", edge: "bottom" }).encodeStroke({ field: "channel" }),
    chart => chart.editTickMark({ stroke: "#111827" }), "stroke", "stroke", "#111827"],
  ["rule stroke", () => base().createRuleMark({ id: "main" }).encodeX({ field: "price", fieldType: "quantitative" }).encodeStroke({ field: "channel" }),
    chart => chart.editRuleMark({ stroke: "#111827" }), "stroke", "stroke", "#111827"]
];

for (const [label, build, edit, channel, property, value] of CASES) {
  test(`a constant said after a field encoding replaces it: ${label}`, () => {
    const encoded = build();
    assert.notEqual(layer(encoded, "main").encoding[channel], undefined, "the fixture encodes the channel");
    const before = stateSnapshot(encoded.semanticSpec);
    assertReplaced(edit(encoded), "main", channel, property, value);
    assertStateUnchanged(encoded.semanticSpec, before, "the earlier program is untouched");
  });
}

test("the replacement draws what the constant alone would draw", () => {
  const data = base();
  const plot = chart => chart.createScatterPlot({ id: "main", x: "price", y: "sales" });
  const direct = plot(data).editPointMark({ fill: "#0f766e", shape: "square" });
  const replaced = plot(data).encodeColor({ field: "channel" }).encodeShape({ field: "channel" })
    .editPointMark({ fill: "#0f766e", shape: "square" });
  assert.deepEqual(replaced.semanticSpec.layers, direct.semanticSpec.layers);
  assert.deepEqual(replaced.markConfigs, direct.markConfigs);
  assert.deepEqual(replaced.graphicSpec.objects.main, direct.graphicSpec.objects.main);
});

test("one colour for every series is still several series", () => {
  const lines = base().createLinePlot({ id: "main", x: "step", y: "sales" }).encodeColor({ field: "channel" });
  const constant = lines.editLineMark({ stroke: "#111827" });
  assert.equal(layer(constant, "main").encoding.group.field, "channel");
  assert.equal(constant.graphicSpec.objects.main.items.length, lines.graphicSpec.objects.main.items.length);

  const grouped = base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel" });
  // Bars placed side by side only for their colour series are one series again.
  const bars = grouped.editBarMark({ fill: "#0f766e" });
  const ungrouped = base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
  assert.equal(bars.graphicSpec.objects.main.items.length, ungrouped.graphicSpec.objects.main.items.length);
});

test("the other options of the same request are applied too", () => {
  const constant = scatter().encodeColor({ field: "channel" }).editPointMark({ fill: "#0f766e", opacity: 0.6, stroke: "#111827" });
  assert.deepEqual(said(constant, "main", "fill"), ["#0f766e"]);
  assert.deepEqual(said(constant, "main", "opacity"), [0.6]);
  assert.deepEqual(said(constant, "main", "stroke"), ["#111827"]);
});

test("a field said after the constant replaces the constant again", () => {
  const constant = scatter().encodeColor({ field: "channel" }).editPointMark({ fill: "#0f766e" });
  const encoded = constant.encodeColor({ field: "region" });
  assert.equal(layer(encoded, "main").encoding.color.field, "region");
  assert.equal(said(encoded, "main", "fill").length, 4);
});

test("an invalid constant is still refused and leaves the encoding", () => {
  const encoded = scatter().encodeColor({ field: "channel" });
  assert.throws(() => encoded.editPointMark({ fill: "" }), /non-empty string/);
  assert.throws(() => encoded.editPointMark({ fill: "#0f766e", opacity: 2 }), /from 0 to 1/);
  assert.equal(layer(encoded, "main").encoding.color.field, "channel");
});

test("a box fill said after a color field replaces the encoding", () => {
  const rows = ["North", "South", "East"].flatMap((region, r) =>
    [3, 5, 8, 13, 21].map(value => ({ region, value: value + r })));
  const box = chart().createCanvas({ width: 480, height: 320 }).createData({ id: "rows", values: rows })
    .createBoxPlot({ id: "box", x: { field: "region", fieldType: "nominal" }, y: { field: "value" } });
  const colored = box.encodeColor({ target: "box", field: "region" });
  assert.ok(new Set(colored.graphicSpec.objects.box.items.map(item => item.properties.fill)).size > 1);
  const constant = colored.editBoxPlot({ target: "box", box: { fill: "#0f766e" } });
  assert.deepEqual([...new Set(constant.graphicSpec.objects.box.items.map(item => item.properties.fill))], ["#0f766e"]);
  assert.equal(constant.semanticSpec.layers.find(layer => layer.id === "box").encoding.color, undefined);
  assert.deepEqual(
    constant.graphicSpec.objects.box.items.map(item => item.properties.fill),
    box.editBoxPlot({ target: "box", box: { fill: "#0f766e" } }).graphicSpec.objects.box.items.map(item => item.properties.fill)
  );
});
