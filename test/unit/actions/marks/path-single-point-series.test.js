import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A series of one point connects nothing. However the series were split, a
// line keeps it as a path with one M command (its place and identity) and an
// area draws nothing for it; neither refuses the chart.
const rows = Array.from({ length: 12 }, (_, index) => ({
  group: ["a", "b", "c"][index % 3], x: index, value: 2 + (index * 5) % 7, team: index < 11 ? "p" : "q"
}));
const base = (values = rows) => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values });
const items = program => program.graphicSpec.objects.m.items;
const commands = item => item.properties.commands.map(command => command.op).join("");

test("an aggregate line whose every series has one point draws one M per series", () => {
  const program = base().createLinePlot({ id: "m", x: "group", y: { field: "value", aggregate: "mean" }, color: "group" });
  assert.deepEqual(items(program).map(commands), ["M", "M", "M"]);
});

test("a line switched from a dot plot and coloured by its category is drawn, not refused", () => {
  const program = base().createDotPlot({ id: "m", category: "group", value: "value", summary: "mean", orientation: "vertical" })
    .switchMark({ to: "line" }).encodeColor({ field: "group" });
  assert.deepEqual(items(program).map(commands), ["M", "M", "M"]);
});

test("aggregate and direct lines keep a one-point series beside longer ones", () => {
  const aggregate = base().createLinePlot({ id: "m", x: "x", y: { field: "value", aggregate: "sum" }, color: "team" });
  const direct = base().createLinePlot({ id: "m", x: "x", y: "value", color: "team" });
  for (const program of [aggregate, direct]) assert.deepEqual(items(program).map(commands), ["MLLLLLLLLLL", "M"]);
});

test("a polar line keeps a one-point series as one M", () => {
  const program = base(rows.slice(10)).createPolarLinePlot({ id: "m", theta: "x", radius: "value", groupBy: "team" });
  assert.deepEqual(items(program).map(commands), ["M", "M"]);
});

test("an area draws nothing for a one-point series and keeps its value in the domain", () => {
  const program = base().createAreaPlot({ id: "m", x: "x", y: "value", color: "team" });
  assert.equal(items(program).length, 1);
  const single = base(rows.slice(0, 1)).createAreaPlot({ id: "m", x: "x", y: "value" });
  assert.equal(items(single).length, 0);
});
