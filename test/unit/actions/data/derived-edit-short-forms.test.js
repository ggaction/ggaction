import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A focused data editor names its dataset by kind, so the one dataset of that
// kind needs no target, and an edit flows to what was derived from it.

const rows = Array.from({ length: 24 }, (_, index) => ({
  region: ["North", "South", "East", "West"][index % 4],
  sales: 10 + (index * 7) % 23,
  step: index
}));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const filtered = () => base().filterData({ id: "recent", source: "rows", field: "step", range: { min: 0, max: 15 } });
const layerRows = (program, id) => program.semanticSpec.datasets.find(dataset =>
  dataset.id === program.semanticSpec.layers.find(layer => layer.id === id).data).values;

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return assert.fail("Expected the call to fail.");
}

test("the one filtered dataset is edited without naming it", () => {
  const plot = filtered().createBarPlot({ id: "main", data: "recent", x: "region", y: { field: "sales", aggregate: "sum" } });
  const edited = plot.editFilteredData({ field: "step", range: { min: 0, max: 7 } });
  assert.equal(layerRows(edited, "main").length, 8);
  assert.equal(Math.max(...layerRows(edited, "main").map(row => row.step)), 7);
  assert.equal(layerRows(plot, "main").length, 16);
});

test("with several the refusal lists them, and with none it says so", () => {
  const two = filtered().filterData({ id: "early", source: "rows", field: "step", range: { min: 0, max: 5 } });
  const ambiguous = failure(() => two.editFilteredData({ field: "step", range: { min: 0, max: 7 } }));
  assert.match(ambiguous.error.message, /^editFilteredData requires target\. This chart has "recent", "early": pass target\./);
  assert.equal(ambiguous.details.code, "ambiguous-resource");
  assert.deepEqual(ambiguous.details.candidates, ["recent", "early"]);
  // The ids are in candidates; use never names the refused call itself.
  assert.equal(ambiguous.details.use, undefined);
  assert.equal(two.editFilteredData({ target: "early", field: "step", range: { min: 0, max: 3 } })
    .semanticSpec.datasets.some(dataset => dataset.values?.length === 4), true);

  const none = failure(() => base().editFilteredData({ field: "step", range: { min: 0, max: 7 } }));
  assert.match(none.error.message, /^editFilteredData requires target\. This chart has no standalone filter dataset to edit\./);
  assert.equal(none.details.code, "missing-resource");
});

test("an edit flows to the datasets derived from the one it changes", () => {
  const plot = filtered()
    .createSummaryData({ id: "totals", source: "recent", groupBy: ["region"], aggregates: [{ op: "sum", field: "sales", as: "total" }] })
    .createBarPlot({ id: "main", data: "totals", x: "region", y: "total" });
  const edited = plot.editFilteredData({ field: "step", range: { min: 0, max: 3 } });
  assert.deepEqual(layerRows(edited, "main").map(row => [row.region, row.total]),
    rows.filter(row => row.step <= 3).map(row => [row.region, row.sales]));
});

test("dependents: \"reject\" is the explicit guard", () => {
  const derived = filtered()
    .createSummaryData({ id: "totals", source: "recent", groupBy: ["region"], aggregates: [{ op: "sum", field: "sales", as: "total" }] });
  assert.throws(() => derived.editFilteredData({ field: "step", range: { min: 0, max: 3 }, dependents: "reject" }),
    /Cannot edit derived dataset "recent" while derived dataset "totals" depends on it; use dependents: "recompute"\./);
});
