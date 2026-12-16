import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// "Sort the bars" names no measure because the plot already has one: an order
// that states neither values nor by means the summary the plot draws.

const rows = [
  ["North", 8, 3], ["North", 6, 9], ["South", 30, 1], ["South", 2, 2],
  ["East", 12, 7], ["East", 9, 8], ["West", 4, 4], ["West", 1, 6]
].map(([region, sales, price]) => ({ region, sales, price }));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const bars = () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
const drawn = program => JSON.parse(JSON.stringify(program.graphicSpec, (key, value) =>
  ["id", "identity", "key", "lineage", "logicalDataId", "rowKeys"].includes(key) ? undefined : value));

test("a direction alone orders bars by their own height", () => {
  // sum(sales): North 14, South 32, East 21, West 5
  assert.deepEqual(bars().orderCategories({ direction: "descending" }).resolvedScales.x.domain,
    ["South", "East", "North", "West"]);
  assert.deepEqual(bars().orderCategories().resolvedScales.x.domain, ["West", "North", "East", "South"]);
  assert.deepEqual(drawn(bars().orderCategories({ direction: "descending" })),
    drawn(bars().orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" })));
});

test("the measure is the plot's own summary, whatever it is and wherever it is drawn", () => {
  // mean(price): North 6, South 1.5, East 7.5, West 5
  const line = base().createLinePlot({ id: "main", x: "region", y: { field: "price", aggregate: "mean" } });
  assert.deepEqual(line.orderCategories({ direction: "descending" }).resolvedScales.x.domain,
    ["East", "North", "West", "South"]);

  const horizontal = base().createBarPlot({ id: "main", y: "region", x: { field: "sales", aggregate: "sum" } });
  assert.deepEqual(horizontal.orderCategories({ direction: "descending" }).resolvedScales.y.domain,
    ["South", "East", "North", "West"]);

  const pie = base().createPiePlot({ id: "main", category: "region", value: "sales" });
  assert.deepEqual(pie.orderCategories({ direction: "descending" }).resolvedScales.theta.domain,
    ["South", "East", "North", "West"]);
});

test("the channel is the plot's one category axis when none is given", () => {
  const ordered = bars().orderCategories({ direction: "descending" });
  assert.deepEqual(drawn(ordered), drawn(bars().orderCategories({ channel: "x", direction: "descending" })));
});

test("a plot that draws every row has no single summary, and the refusal says what to state", () => {
  const scatter = base().createScatterPlot({ id: "main", x: "region", y: "sales" });
  let caught;
  try { scatter.orderCategories({ direction: "descending" }); } catch (error) { caught = error; }
  assert.match(caught.message,
    /^Category order requires exactly one of values or by\. Mark "main" draws no single summary for each category: pass by: \{ field: "sales", aggregate \}/);
  const details = getErrorDetails(caught);
  assert.equal(details.code, "invalid-option");
  assert.equal(details.optionPath, "by");
  assert.equal(details.use, "orderCategories");
  assert.deepEqual(details.candidates, ["sum", "mean", "median", "min", "max"]);
  // median(sales): North 7, South 16, East 10.5, West 2.5
  assert.deepEqual(scatter.orderCategories({ by: { field: "sales", aggregate: "median" }, direction: "descending" })
    .resolvedScales.x.domain, ["South", "East", "North", "West"]);
});

test("stating both an explicit order and a measure is still refused", () => {
  assert.throws(() => bars().orderCategories({ values: ["North"], by: "category" }),
    /Category order requires exactly one of values or by\./);
});
