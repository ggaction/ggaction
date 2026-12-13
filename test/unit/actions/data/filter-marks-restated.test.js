import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A filter said again needs no mode. It replaces the earlier filter about the
// same field and joins the filters about other fields; mode states either
// reading outright.

const rows = Array.from({ length: 24 }, (_, index) => ({
  region: ["North", "South", "East", "West"][index % 4],
  sales: 10 + (index * 7) % 23,
  price: 5 + (index * 3) % 11
}));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const scatter = () => base().createScatterPlot({ id: "main", x: "price", y: "sales" });
const selectors = program => program.markConfigs.main.markFilter.selectors.map(selector =>
  [selector.field, selector.op, selector.value ?? selector.values]);
const kept = program => program.graphicSpec.objects.main.items.length;
const count = predicate => rows.filter(predicate).length;

test("a filter on the same field replaces the earlier one", () => {
  const bars = base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
  const narrowed = bars.filterMarks({ field: "region", op: "oneOf", values: ["North", "South", "East"] })
    .filterMarks({ field: "region", op: "oneOf", values: ["North", "South"] });
  assert.deepEqual(selectors(narrowed), [["region", "oneOf", ["North", "South"]]]);
  assert.equal(kept(narrowed), 2);

  const widened = narrowed.filterMarks({ field: "region", op: "oneOf", values: ["North", "South", "West"] });
  assert.equal(kept(widened), 3);
});

test("a filter on another field joins the earlier one", () => {
  const filtered = scatter().filterMarks({ field: "sales", op: "gt", value: 15 })
    .filterMarks({ field: "price", op: "lt", value: 10 });
  assert.deepEqual(selectors(filtered), [["sales", "gt", 15], ["price", "lt", 10]]);
  assert.equal(kept(filtered), count(row => row.sales > 15 && row.price < 10));

  const revised = filtered.filterMarks({ field: "sales", op: "gt", value: 25 });
  assert.deepEqual(selectors(revised), [["sales", "gt", 25], ["price", "lt", 10]]);
  assert.equal(kept(revised), count(row => row.sales > 25 && row.price < 10));
});

test("mode still states either reading outright", () => {
  const first = scatter().filterMarks({ field: "sales", op: "gt", value: 15 });
  const band = first.filterMarks({ field: "sales", op: "lt", value: 25, mode: "compose" });
  assert.deepEqual(selectors(band), [["sales", "gt", 15], ["sales", "lt", 25]]);
  assert.equal(kept(band), count(row => row.sales > 15 && row.sales < 25));

  const only = first.filterMarks({ field: "price", op: "lt", value: 10, mode: "replace" });
  assert.deepEqual(selectors(only), [["price", "lt", 10]]);
  assert.equal(kept(only), count(row => row.price < 10));

  // A field filtered twice on purpose is restated as one filter.
  const restated = band.filterMarks({ field: "sales", op: "gt", value: 20 });
  assert.deepEqual(selectors(restated), [["sales", "gt", 20]]);
});

test("removing the filter restores every mark", () => {
  const filtered = scatter().filterMarks({ field: "sales", op: "gt", value: 15 })
    .filterMarks({ field: "price", op: "lt", value: 10 });
  assert.equal(kept(filtered.removeMarkFilter()), rows.length);
});
