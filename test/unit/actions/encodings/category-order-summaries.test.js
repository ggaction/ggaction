import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A statistical plot draws a summary of its rows. Ordering its categories is
// the same request as on a bar chart, so it is summarized from the same rows.

const rows = [
  ["North", [4, 5, 6, 30]], ["South", [9, 10, 11, 12]], ["East", [1, 2, 3, 4]]
].flatMap(([region, values]) => values.map(sales => ({ region, sales })));
const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ values: rows });
const x = { field: "region", fieldType: "nominal" };

const PLOTS = {
  bar: p => p.createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }),
  dot: p => p.createDotPlot({ id: "main", category: "region", value: "sales", summary: "mean", orientation: "vertical" }),
  lollipop: p => p.createLollipopPlot({ id: "main", category: "region", value: "sales", summary: "mean", orientation: "vertical" }),
  box: p => p.createBoxPlot({ id: "main", x, y: { field: "sales" } }),
  violin: p => p.createViolinPlot({ id: "main", x, y: { field: "sales", fieldType: "quantitative" } })
};

function domain(program) {
  const layer = program.semanticSpec.layers.find(candidate => candidate.id === "main");
  return [...program.resolvedScales[layer.encoding.x.scale].domain];
}

// North: sum 45, mean 11.25, median 5.5. South: sum 42, mean 10.5, median 10.5. East: sum 10.
const EXPECTED = {
  sum: ["North", "South", "East"],
  mean: ["North", "South", "East"],
  median: ["South", "North", "East"],
  max: ["North", "South", "East"],
  min: ["South", "North", "East"]
};

for (const [name, build] of Object.entries(PLOTS)) {
  test(`${name}: categories order by a summary of the observed rows`, () => {
    const program = build(base());
    assert.deepEqual(domain(program), ["North", "South", "East"]);
    for (const [aggregate, expected] of Object.entries(EXPECTED)) {
      const ordered = program.orderCategories({ by: { field: "sales", aggregate }, direction: "descending" });
      assert.deepEqual(domain(ordered), expected, aggregate);
    }
    assert.deepEqual(domain(program.orderCategories({ by: "category" })), ["East", "North", "South"]);
    assert.deepEqual(domain(program), ["North", "South", "East"]);
  });
}

test("an unsupported summary names the supported ones", () => {
  assert.throws(() => PLOTS.box(base()).orderCategories({ by: { field: "sales", aggregate: "variance" } }),
    /Use one of sum, mean, median, min, max, count\./);
});
