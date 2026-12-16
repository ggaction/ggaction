import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// editBoxPlot encodes the plot's roles again. What an earlier call decided
// about the same plot is still the author's decision afterwards.

const rows = [
  ["North", [4, 5, 6, 30], [9, 8, 7, 6]],
  ["South", [9, 10, 11, 12], [1, 2, 3, 4]],
  ["East", [1, 2, 3, 4], [20, 21, 22, 23]]
].flatMap(([region, sales, price]) => sales.map((value, index) => ({ region, sales: value, price: price[index] })));
const box = (options = {}) => chart().createCanvas().createData({ values: rows })
  .createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" }, ...options });
const layer = program => program.semanticSpec.layers.find(candidate => candidate.id === "main");
const domain = program => [...program.resolvedScales[layer(program).encoding.x.scale].domain];
const remeasure = program => program.editBoxPlot({ target: "main", y: { field: "price" } });

test("a category order survives a change of measure", () => {
  const ordered = box().orderCategories({ by: { field: "sales", aggregate: "median" }, direction: "descending" });
  assert.deepEqual(domain(ordered), ["South", "North", "East"]);
  const revised = remeasure(ordered);
  assert.equal(layer(revised).encoding.y.field.includes("price") || revised.markConfigs.main.boxPlot.measure === "price", true);
  assert.deepEqual(domain(revised), ["South", "North", "East"]);
  assert.deepEqual(layer(revised).encoding.x.categoryOrder, layer(ordered).encoding.x.categoryOrder);

  const listed = remeasure(box().orderCategories({ values: ["East", "South", "North"] }));
  assert.deepEqual(domain(listed), ["East", "South", "North"]);
});

test("paint given through a mark or encoding action survives a plot edit", () => {
  const painted = box().encodeOpacity({ value: 0.45 }).encodeColor({ value: "#c2410c" });
  const revised = remeasure(painted);
  for (const item of revised.graphicSpec.objects.main.items) {
    assert.equal(item.properties.opacity, 0.45);
    assert.equal(item.properties.fill, "#c2410c");
  }
  // An explicit box option still replaces it.
  const replaced = painted.editBoxPlot({ target: "main", box: { opacity: 0.8 } });
  assert.equal(replaced.graphicSpec.objects.main.items[0].properties.opacity, 0.8);
});

test("an axis that shows labels without ticks follows the new measure", () => {
  // Made without guides, so the label edits draw axes that have labels only.
  const labeled = box({ guides: false }).editYAxisLabels({ fontSize: 13 }).editXAxisLabels({ color: "#b91c1c" });
  assert.equal(labeled.guideConfigs.axis.y?.ticks, undefined);
  const revised = remeasure(labeled);
  assert.equal(revised.guideConfigs.axis.y.labels.fontSize, 13);
  assert.equal(revised.guideConfigs.axis.x.labels.color, "#b91c1c");
});
