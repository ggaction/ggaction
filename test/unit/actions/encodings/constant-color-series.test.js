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
