import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// "Add data labels" is one request whatever mark an earlier step made: with
// no content named, a label shows what its mark stands for.

const rows = ["North", "South", "East"].flatMap((region, r) =>
  [2023, 2024, 2025].map((year, y) => ({ region, year, sales: 20 + r * 7 + y * 5, price: 4 + r + y * 2 })));
const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ values: rows });
const texts = program => program.graphicSpec.objects["main-labels"].items.map(item => item.properties.text);
const textEncoding = program => program.semanticSpec.layers.find(layer => layer.id === "main-labels").encoding.text;
const style = program => program.graphicSpec.objects["main-labels"].items[0].properties;

test("a bar or sector shows its value", () => {
  const bars = base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }).createMarkLabels();
  assert.equal(textEncoding(bars).content, "value");
  assert.deepEqual(texts(bars), ["75", "96", "117"]);
  const pie = base().createPiePlot({ id: "main", category: "region", value: "sales" }).createMarkLabels();
  assert.equal(textEncoding(pie).content, "value");
});

test("a point shows the quantity it is placed by, above the point", () => {
  const scatter = base().createScatterPlot({ id: "main", x: "price", y: "sales" }).createMarkLabels();
  assert.equal(textEncoding(scatter).field, "sales");
  assert.equal(texts(scatter).length, rows.length);
  assert.equal(style(scatter).textBaseline, "bottom");

  const dot = base().createDotPlot({ id: "main", category: "region", value: "sales", summary: "sum", orientation: "vertical" })
    .createMarkLabels();
  assert.deepEqual(texts(dot), ["75", "96", "117"]);

  // The same labels follow the plot when its summary changes.
  assert.deepEqual(texts(dot.editEndpointPlot({ target: "main", summary: "mean" })), ["25", "32", "39"]);
});

test("a line shows the series it draws, after its end", () => {
  const lines = base().createLinePlot({ id: "main", x: "year", y: "sales", color: "region" }).createMarkLabels();
  assert.equal(textEncoding(lines).field, "region");
  assert.deepEqual(texts(lines), ["North", "South", "East"]);
  assert.equal(style(lines).textAlign, "left");
});

test("a box shows its median, beside or under the median line", () => {
  const upright = base().createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } })
    .createMarkLabels();
  assert.deepEqual(texts(upright), ["25", "32", "39"]);
  assert.deepEqual([style(upright).textAlign, style(upright).textBaseline], ["left", "middle"]);
  const median = upright.markConfigs.main.boxPlot.medianId;
  assert.equal(upright.semanticSpec.layers.find(layer => layer.id === "main-labels").source, median);
  assert.equal(style(upright).y, upright.graphicSpec.objects[median].items[0].properties.y1);

  const level = base().createBoxPlot({ id: "main", y: { field: "region", fieldType: "nominal" }, x: { field: "sales" } })
    .createMarkLabels();
  assert.deepEqual([style(level).textAlign, style(level).textBaseline], ["center", "top"]);

  // The labels stay with the plot when it is filtered and when it measures another field.
  const filtered = upright.filterMarks({ target: "main", field: "region", op: "oneOf", values: ["North", "East"] });
  assert.deepEqual(texts(filtered), ["25", "39"]);
  assert.deepEqual(texts(upright.editBoxPlot({ target: "main", y: { field: "price" } })), ["6", "7", "8"]);
  // Named content keeps reading the box itself.
  assert.throws(() => base().createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } })
    .createMarkLabels({ content: "value" }), /Ranged Bar text requires an explicit field or value/);
});

test("named content and placement are the author's", () => {
  const scatter = base().createScatterPlot({ id: "main", x: "price", y: "sales" });
  const named = scatter.createMarkLabels({ field: "region" });
  assert.equal(textEncoding(named).field, "region");
  assert.equal(style(named).textBaseline, "middle");
  const placed = scatter.createMarkLabels({ baseline: "top", dy: 8 });
  assert.equal(textEncoding(placed).field, "sales");
  assert.equal(style(placed).textBaseline, "top");
});

test("a mark with no single quantity still asks for a field", () => {
  const single = base().createLinePlot({ id: "main", x: "year", y: { field: "sales", aggregate: "mean" } });
  assert.throws(() => single.createMarkLabels(), /use field or value for other marks\. This line mark has no single quantity to show\./);
});
