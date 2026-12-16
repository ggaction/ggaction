import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// "Make it one colour" is the same call on every mark: encodeColor({ value }).

const rows = ["North", "South", "East"].flatMap((region, r) =>
  [2021, 2022, 2023, 2024].map((year, y) => ({ region, year, sales: 20 + r * 9 + y * (r + 2), price: 3 + r + y })));
const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ values: rows });
const items = program => program.graphicSpec.objects.main.items;

test("lines split by a color field stay separate series in one colour", () => {
  const lines = base().createLinePlot({ id: "main", x: "year", y: "sales", color: "region" });
  assert.equal(items(lines).length, 3);
  const plain = lines.encodeColor({ target: "main", value: "#c2410c" });
  assert.equal(items(plain).length, 3);
  assert.deepEqual([...new Set(items(plain).map(item => item.properties.stroke))], ["#c2410c"]);
  const layer = plain.semanticSpec.layers.find(candidate => candidate.id === "main");
  assert.equal(layer.encoding.color, undefined);
  assert.equal(layer.encoding.group.field, "region");
  // The earlier program keeps its colours.
  assert.equal(new Set(items(lines).map(item => item.properties.stroke)).size, 3);
});

test("the same call recolours bars, points and sectors", () => {
  const charts = {
    bar: base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }),
    scatter: base().createScatterPlot({ id: "main", x: "price", y: "sales", color: "region" }),
    pie: base().createPiePlot({ id: "main", category: "region", value: "sales" })
  };
  for (const [name, program] of Object.entries(charts)) {
    const plain = program.encodeColor({ value: "#c2410c" });
    assert.deepEqual([...new Set(items(plain).map(item => item.properties.fill))], ["#c2410c"], name);
    assert.equal(items(plain).length, items(program).length, name);
  }
});

test("a constant fill said through the typed editor replaces a color encoding", () => {
  const scatter = base().createScatterPlot({ id: "main", x: "price", y: "sales", color: "region" });
  const constant = scatter.editPointMark({ target: "main", fill: "#c2410c" });
  assert.equal(constant.semanticSpec.layers[0].encoding.color, undefined);
  assert.deepEqual([...new Set(constant.graphicSpec.objects.main.items.map(item => item.properties.fill))], ["#c2410c"]);
});

// Marks laid side by side only to tell a colour series apart are one series
// again in one colour: the same chart as editPlot({ color: false }) and then
// the constant, whether the series came from the plot's request, editPlot or
// encodeColor, and whichever word says the constant.
const SPLIT_KINDS = {
  bar: () => base().createBarPlot({ id: "main", x: { field: "year", fieldType: "nominal" }, y: { field: "sales", aggregate: "sum" } }),
  dot: () => base().createDotPlot({ id: "main", category: "year", value: "sales", summary: "sum" }),
  lollipop: () => base().createLollipopPlot({ id: "main", category: "year", value: "sales", summary: "sum" }),
  box: () => base().createBoxPlot({ id: "main", x: { field: "year", fieldType: "nominal" }, y: { field: "sales" } }),
  violin: () => base().createViolinPlot({ id: "main", x: { field: "year", fieldType: "nominal" }, y: { field: "sales" } }),
  strip: () => base().createStripPlot({ id: "main", x: { field: "year", fieldType: "nominal" }, y: "sales" })
};
const fills = program => [...new Set(items(program).map(item => item.properties.fill ?? item.properties.stroke))];

test("one colour ends a colour series on marks placed side by side for it", () => {
  for (const [kind, make] of Object.entries(SPLIT_KINDS)) {
    const plain = make();
    const expected = plain.encodeColor({ value: "#7c3aed" });
    for (const [word, split] of [
      ["editPlot", program => program.editPlot({ color: "region" })],
      ["encodeColor", program => program.encodeColor({ target: "main", field: "region" })]
    ]) {
      const colored = split(plain);
      const name = `${kind} after ${word}`;
      const constant = colored.encodeColor({ value: "#7c3aed" });
      assert.equal(items(constant).length, items(plain).length, name);
      assert.deepEqual(fills(constant), ["#7c3aed"], name);
      const offColored = colored.editPlot({ color: false }).encodeColor({ value: "#7c3aed" });
      assert.equal(items(constant).length, items(offColored).length, name);
      assert.equal(items(constant).length, items(expected).length, name);
      const layer = constant.semanticSpec.layers.find(candidate => candidate.id === "main");
      for (const channel of ["color", "xOffset", "yOffset"]) assert.equal(layer.encoding[channel], undefined, `${name} ${channel}`);
      // Nothing hidden is left for a later switch to refuse.
      assert.equal(items(constant.switchMark({ to: "pie", aggregate: "sum" })).length, 4, name);
    }
  }
});

test("a typed editor's constant ends the colour series the same way", () => {
  const bars = SPLIT_KINDS.bar().editPlot({ color: "region" });
  const constant = bars.editBarMark({ target: "main", fill: "#0f766e" });
  assert.equal(items(constant).length, 4);
  assert.deepEqual(fills(constant), ["#0f766e"]);
});

test("a split stated by another word stays under one colour", () => {
  const areas = base().createAreaPlot({ id: "main", x: "year", y: { field: "sales", aggregate: "sum" }, groupBy: "region", color: "region" });
  const constant = areas.encodeColor({ target: "main", value: "#c2410c" });
  assert.equal(items(constant).length, items(areas).length);
  assert.equal(items(constant).length, 3);
  assert.deepEqual(fills(constant), ["#c2410c"]);
});

test("a stacked histogram in one colour is one bar per bin, its legend layout asking for no legend", () => {
  const stacked = base().createHistogram({ id: "main", field: "sales", maxBins: 4, color: "region",
    guides: { legend: { position: "bottom", layout: "legacy-bottom" } } });
  const plain = base().createHistogram({ id: "main", field: "sales", maxBins: 4 });
  for (const program of [stacked.editPlot({ color: false }), stacked.encodeColor({ value: "#be123c" })]) {
    assert.equal(items(program).length, items(plain).length);
    assert.equal(program.guideConfigs.legend?.color, undefined);
  }
});

test("points coloured by a field are only recoloured", () => {
  const scatter = base().createScatterPlot({ id: "main", x: "price", y: "sales", color: "region" });
  const constant = scatter.encodeColor({ value: "#be123c" });
  assert.equal(items(constant).length, items(scatter).length);
  assert.deepEqual(fills(constant), ["#be123c"]);
});
