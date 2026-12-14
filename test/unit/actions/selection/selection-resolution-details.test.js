import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "ggaction";
import { getErrorDetails } from "../../../../src/core/diagnostics.js";

const rows = [{ x: 1, y: 2, g: "a" }, { x: 2, y: 3, g: "b" }, { x: 3, y: 1, g: "a" }];
const scatter = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "points", x: "x", y: "y" });

function rejection(call) {
  try { call(); } catch (error) { return { message: error.message, details: getErrorDetails(error) }; }
  assert.fail("expected a rejection");
}

test("a call that needs a selection on a chart without one names the action that makes it", () => {
  const { message, details } = rejection(() => scatter().highlightMarks({ target: "points", fill: "red" }));
  assert.match(message, /^Selection resolution requires an existing selection\./);
  assert.match(message, /selectMarks/);
  assert.equal(details.code, "missing-resource");
  assert.equal(details.reason, "no-selection");
  assert.equal(details.use, "selectMarks");
});

test("several selections on one plot all survive a plot edit, with their highlights", () => {
  const sales = ["North", "South", "East", "West"].flatMap((region, r) =>
    ["Retail", "Online"].map((channel, c) => ({ region, channel, sales: 20 + r * 7 + c * 5 })));
  const bars = chart().createCanvas().createData({ id: "d", values: sales })
    .createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } })
    .selectMarks({ id: "north", target: "main", field: "region", op: "eq", value: "North" })
    .selectMarks({ id: "west", target: "main", field: "region", op: "eq", value: "West" })
    .highlightMarks({ target: "main", selection: "west", fill: "#dc2626" });
  const edited = bars.editPlot({ aggregate: "mean" });
  assert.deepEqual(Object.keys(edited.materializationConfigs.selections).sort(), ["north", "west"]);
  const fills = new Map(edited.graphicSpec.objects.main.items.map(item =>
    [item.semanticIdentity?.[1] ?? item.properties.x, item.properties.fill]));
  assert.ok([...fills.values()].includes("#dc2626"));
  assert.equal(new Set(fills.values()).size, 2);
});

test("restating a highlight over a plot with several parts changes nothing; another request names the id to revise it by", () => {
  const values = ["North", "South"].flatMap(region => Array.from({ length: 12 }, (_, i) => ({ region, sales: 10 + i * 3 + (region === "South" ? 5 : 0) })));
  const box = chart().createCanvas().createData({ id: "d", values })
    .createBoxPlot({ id: "box", x: { field: "region" }, y: { field: "sales" } });
  const request = { target: "box", select: { field: "region", op: "eq", value: "North" }, fill: "#dc2626" };
  const once = box.highlightMarks(request);
  const twice = once.highlightMarks(request);
  assert.deepEqual(twice.materializationConfigs.highlights, once.materializationConfigs.highlights);
  assert.deepEqual(twice.graphicSpec, once.graphicSpec);
  const other = rejection(() => once.highlightMarks({ ...request, fill: "#2563eb" }));
  assert.match(other.message, /boxSelection/);
});
