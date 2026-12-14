import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";

// A legend the author took away stays away, by every later route that would
// otherwise draw one, until the author creates one again. A legend a field
// encoding brings joins the mark's legends where the author placed them.

const rows = Array.from({ length: 24 }, (_, i) => ({
  id: i, country: ["KR", "US", "FR"][i % 3], segment: ["a", "b"][i % 2], year: String(2020 + i % 4), sales: 10 + (i * 7) % 23, hp: 50 + i * 5, mpg: 10 + (i * 3) % 17
}));
const base = () => chart().createCanvas({ width: 900, height: 600 }).createData({ id: "sales", values: rows, keyField: "id" });
const bar = options => base().createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" }, ...options });
const scatter = options => base().createScatterPlot({ id: "main", x: "hp", y: "mpg", ...options });
const legends = program => Object.keys(program.guideConfigs.legend ?? {}).sort();
const positions = program => Object.fromEntries(Object.entries(program.guideConfigs.legend ?? {}).map(([kind, config]) => [kind, config.position]));

test("a removed legend is not brought back by a later field encoding, even after a constant colour", () => {
  const removed = scatter({ color: "country" }).removeLegend();
  assert.deepEqual(legends(removed.encodeColor({ field: "segment" })), []);
  assert.deepEqual(legends(removed.encodeColor({ value: "#7c3aed" }).encodeColor({ field: "segment" })), []);
  assert.deepEqual(legends(removed.encodeSize({ field: "sales" })), []);
});

test("a removed legend stays removed when the plot is revised or switched, polar kinds included", () => {
  const pie = base().createPiePlot({ id: "main", category: "country", value: "sales" }).removeLegend();
  assert.deepEqual(legends(pie.switchMark({ to: "bar" })), []);
  assert.deepEqual(legends(pie.switchMark({ to: "bar" }).editPlot({ color: "year" })), []);
  assert.deepEqual(legends(pie.switchMark({ to: "bar" }).switchMark({ to: "pie" })), []);
  assert.deepEqual(legends(bar({ color: "segment" }).removeLegend().editPlot({ color: "year" })), []);
  assert.deepEqual(legends(bar({ color: "segment" }).removeLegend().switchMark({ to: "line" })), []);
});

test("creating a legend again withdraws the decision", () => {
  const restored = scatter({ color: "country" }).removeLegend().createLegend();
  assert.deepEqual(legends(restored), ["color"]);
  assert.deepEqual(legends(restored.encodeSize({ field: "sales" })), ["color", "size"]);
  assert.equal(restored.materializationConfigs.plots.main.options.guides, undefined);
  const pie = base().createPiePlot({ id: "main", category: "country", value: "sales" }).removeLegend().createLegend();
  assert.notDeepEqual(legends(pie.switchMark({ to: "bar", color: "country" })), []);
});

test("a legend that went with its encoding is no decision: the next field brings one", () => {
  const released = bar({ color: "segment" }).removeEncoding({ channel: "color" });
  assert.deepEqual(legends(released), []);
  assert.deepEqual(legends(released.editPlot({ color: "year" })), ["color"]);
  assert.deepEqual(legends(released.editPlot({ color: "year" }).encodeColor({ field: "segment" })), ["color"]);
});

test("removing one block is not a decision about the plot's other legends", () => {
  const partial = scatter({ color: "country", size: "sales" }).removeLegend({ channels: ["size"] });
  assert.deepEqual(legends(partial), ["color"]);
  assert.equal(partial.materializationConfigs.plots.main.options.guides, undefined);
});

for (const position of ["left", "top", "bottom"]) {
  test(`a legend a field encoding brings joins the mark's legends on the ${position} edge`, () => {
    const placed = scatter({ color: "country" }).editLegend({ position });
    assert.deepEqual(positions(placed.encodeSize({ field: "sales" })), { color: position, size: position });
    const shaped = scatter({ size: "sales" }).editLegend({ position });
    assert.ok(Object.values(positions(shaped.encodeShape({ field: "segment" }))).every(edge => edge === position));
  });
}

test("a legend a field encoding brings joins a group placed with at", () => {
  const placed = scatter({ color: "country" }).editLegend({ at: { x: 20, y: 20 } });
  const grown = placed.encodeSize({ field: "sales" });
  assert.deepEqual(grown.guideConfigs.legendGroups.main.placement.at, { x: 20, y: 20 });
  assert.deepEqual(legends(grown), ["color", "size"]);
});
