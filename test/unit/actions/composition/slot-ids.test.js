import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A composition slot is addressable by the id of the plot it holds.
const rows = [{ c: "a", v: 1 }, { c: "b", v: 3 }];
const base = () => chart().createCanvas({ width: 300, height: 200 }).createData({ id: "d", values: rows });
const sales = () => base().createBarPlot({ id: "sales", x: "c", y: "v" });
const trend = () => base().createLinePlot({ id: "trend", x: "c", y: "v" });

test("a child with one plot is the slot named by that plot", () => {
  const composed = sales().hconcat(trend());
  assert.deepEqual(composed.compositionSpec.children, ["sales", "trend"]);
  assert.equal(composed.children.trend.semanticSpec.layers[0].id, "trend");
  assert.deepEqual(composed.removeCompositionChild({ target: "sales" }).compositionSpec.children, ["trend"]);
});

test("a named slot keeps its name; two children with one plot id fall back to their position", () => {
  assert.deepEqual(sales().hconcat(sales()).compositionSpec.children, ["view-1", "view-2"]);
  const named = hconcat({ programs: [{ id: "left", program: sales() }, trend()] });
  assert.deepEqual(named.compositionSpec.children, ["left", "trend"]);
});

test("an inserted child without an id takes its plot's id, or is refused with an id that runs", () => {
  const composed = sales().hconcat(trend());
  const inserted = composed.insertCompositionChild({ program: base().createAreaPlot({ id: "area", x: "c", y: "v" }) });
  assert.deepEqual(inserted.compositionSpec.children, ["sales", "trend", "area"]);
  assert.throws(() => inserted.insertCompositionChild({ program: sales() }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "role-missing");
    assert.equal(details.optionPath, "id");
    const next = inserted[details.use]({ id: details.candidates[0], program: sales() });
    assert.deepEqual(next.compositionSpec.children, ["sales", "trend", "area", "view-4"]);
    return true;
  });
});
