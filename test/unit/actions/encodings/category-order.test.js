import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { resolveStoredSelection } from
  "../../../../src/materialization/selection/state.js";
import { assertLeavesChartUnchanged } from "../../../support/program-state.js";

const rows = Object.freeze([
  Object.freeze({ category: "Beta", value: 3, group: "East" }),
  Object.freeze({ category: "Alpha", value: 10, group: "East" }),
  Object.freeze({ category: "Gamma", value: 4, group: "East" }),
  Object.freeze({ category: "Beta", value: 2, group: "West" }),
  Object.freeze({ category: "Alpha", value: 1, group: "West" }),
  Object.freeze({ category: "Gamma", value: 8, group: "West" })
]);

function barBase({ horizontal = false, values = rows } = {}) {
  let program = chart()
    .createCanvas({
      width: 420,
      height: 300,
      margin: { top: 24, right: 24, bottom: 60, left: 70 }
    })
    .createData({ id: "rows", values })
    .createBarMark({ id: "bars" });
  program = horizontal
    ? program
        .encodeY({ target: "bars", field: "category", fieldType: "nominal" })
        .encodeX({
          target: "bars",
          field: "value",
          fieldType: "quantitative",
          aggregate: "sum"
        })
    : program
        .encodeX({ target: "bars", field: "category", fieldType: "nominal" })
        .encodeY({
          target: "bars",
          field: "value",
          fieldType: "quantitative",
          aggregate: "sum"
        });
  return program.createGuides();
}

function axisLabels(program, channel) {
  return program.graphicSpec.objects[`${channel}AxisLabels`].items.map(
    item => item.properties.text
  );
}

test("stores summary intent and rematerializes domain, bar geometry, axis, and selection items", () => {
  const automatic = barBase();
  const ordered = automatic
    .selectMarks({ id: "all", target: "bars", channel: "x", op: "gte", value: 0 })
    .orderCategories({
      target: "bars",
      channel: "x",
      by: { field: "value", aggregate: "sum" },
      direction: "descending"
    });
  const layer = ordered.semanticSpec.layers.find(item => item.id === "bars");

  assert.deepEqual(layer.encoding.x.categoryOrder, {
    by: { field: "value", aggregate: "sum" },
    direction: "descending"
  });
  assert.deepEqual(automatic.resolvedScales.x.domain, ["Beta", "Alpha", "Gamma"]);
  assert.deepEqual(ordered.resolvedScales.x.domain, ["Gamma", "Alpha", "Beta"]);
  assert.deepEqual(axisLabels(ordered, "x"), ["Gamma", "Alpha", "Beta"]);
  assert.notDeepEqual(
    ordered.graphicSpec.objects.bars,
    automatic.graphicSpec.objects.bars
  );
  assert.deepEqual(
    resolveStoredSelection(ordered, "all").items.map(item => item.channels.x),
    ["Gamma", "Alpha", "Beta"]
  );
  assert.deepEqual(
    ordered.trace.children.at(-1).children.map(child => child.op),
    [
      "editSemantic",
      "rematerializeScale",
      "rematerializeBarMark",
      "editXAxisLine",
      "editXAxisTicks",
      "editXAxisLabels",
      "editXAxisTitle"
    ]
  );
  assert.equal(automatic.semanticSpec.layers[0].encoding.x.categoryOrder, undefined);
});

test("reassigns, removes, and restores the automatic order immutably", () => {
  const automatic = barBase();
  const explicitValues = ["Gamma"];
  const explicit = automatic.orderCategories({
    target: "bars",
    channel: "x",
    values: explicitValues
  });
  explicitValues[0] = "Alpha";
  const category = explicit.orderCategories({
    target: "bars",
    channel: "x",
    by: "category"
  });
  const restored = category.removeCategoryOrder({ target: "bars", channel: "x" });

  assert.deepEqual(explicit.resolvedScales.x.domain, ["Gamma", "Beta", "Alpha"]);
  assert.deepEqual(explicit.semanticSpec.layers[0].encoding.x.categoryOrder.values, ["Gamma"]);
  assert.deepEqual(category.resolvedScales.x.domain, ["Alpha", "Beta", "Gamma"]);
  assert.equal(restored.semanticSpec.layers[0].encoding.x.categoryOrder, undefined);
  assert.deepEqual(restored.resolvedScales.x.domain, automatic.resolvedScales.x.domain);
  assert.deepEqual(restored.graphicSpec, automatic.graphicSpec);
  assert.deepEqual(
    restored.trace.children.at(-1).children.map(child => child.op),
    [
      "editSemantic",
      "rematerializeScale",
      "rematerializeBarMark",
      "editXAxisLine",
      "editXAxisTicks",
      "editXAxisLabels",
      "editXAxisTitle"
    ]
  );

  const inferred = explicit
    .createPointMark({ id: "current", data: "rows" })
    .encodeX({ target: "current", field: "value", scale: { id: "current-x" } })
    .removeCategoryOrder({ channel: "x" });
  assert.equal(inferred.semanticSpec.layers[0].encoding.x.categoryOrder, undefined);
});

test("supports horizontal bars, categorical points, and inferred unique targets", () => {
  const horizontal = barBase({ horizontal: true }).orderCategories({
    channel: "y",
    by: "category",
    direction: "descending"
  });
  assert.deepEqual(horizontal.resolvedScales.y.domain, ["Gamma", "Beta", "Alpha"]);
  assert.deepEqual(axisLabels(horizontal, "y"), ["Gamma", "Beta", "Alpha"]);

  const points = chart()
    .createCanvas({ width: 320, height: 240, margin: 40 })
    .createData({ id: "rows", values: rows })
    .createPointMark({ id: "points" })
    .encodeX({ field: "category", fieldType: "ordinal" })
    .encodeY({ field: "value" })
    .orderCategories({ channel: "x", values: ["Alpha"] });
  assert.deepEqual(points.resolvedScales.x.domain, ["Alpha", "Beta", "Gamma"]);
});

test("uses one compatible assignment for shared consumers and rejects incompatible sharing", () => {
  const shared = barBase()
    .createPointMark({ id: "points", data: "rows" })
    .encodeX({
      target: "points",
      field: "category",
      fieldType: "nominal",
      scale: { id: "x" }
    })
    .encodeY({ target: "points", field: "value", scale: { id: "y" } })
    .orderCategories({ target: "bars", channel: "x", values: ["Alpha"] });
  assert.deepEqual(shared.resolvedScales.x.domain, ["Alpha", "Beta", "Gamma"]);

  const incompatible = barBase()
    .createPointMark({ id: "points", data: "rows" })
    .encodeX({
      target: "points",
      field: "group",
      fieldType: "nominal",
      scale: { id: "x" }
    })
    .encodeY({ target: "points", field: "value", scale: { id: "y" } });
  assert.throws(
    () => incompatible.orderCategories({ target: "bars", channel: "x", by: "category" }),
    /incompatible shared consumer/
  );
});

test("replays computed order through shared and independent facet scale policies", () => {
  const ordered = barBase().orderCategories({
    target: "bars",
    channel: "x",
    by: { field: "value", aggregate: "sum" },
    direction: "descending"
  });
  const shared = ordered.facet({ field: "group", scales: { x: "shared" } });
  const independent = ordered.facet({ field: "group", scales: { x: "independent" } });

  for (const child of Object.values(shared.children)) {
    assert.deepEqual(child.resolvedScales.x.domain, ["Gamma", "Alpha", "Beta"]);
  }
  assert.deepEqual(
    Object.values(independent.children).map(child => child.resolvedScales.x.domain),
    [["Alpha", "Gamma", "Beta"], ["Gamma", "Beta", "Alpha"]]
  );
});

test("rejects invalid targets, channels, assignments, and values atomically", () => {
  const base = barBase();
  const snapshot = base.semanticSpec;
  assert.throws(
    () => base.orderCategories({ target: "bars", channel: "color", by: "category" }),
    /channel must be x, y, or theta/
  );
  assert.throws(
    () => base.orderCategories({ target: "bars", channel: "y", by: "category" }),
    /Unknown categorical position mark target/
  );
  assert.throws(
    () => base.orderCategories({ target: "bars", channel: "x", values: ["Unknown"] }),
    /Unknown category order value/
  );
  assert.throws(
    () => base.orderCategories({ target: "bars", channel: "x", values: ["Alpha", "Alpha"] }),
    /must be unique/
  );
  assertLeavesChartUnchanged(base, () => base.removeCategoryOrder({ target: "bars", channel: "x" }),
    "removing a category order that is not there changes nothing");
  assert.throws(
    () => base.orderCategories({ target: "bars", channel: "x", by: "category", unknown: true }),
    /Unknown orderCategories option/
  );
  const explicitScale = barBase().editScale({
    id: "x",
    domain: ["Alpha", "Beta", "Gamma"]
  });
  // An explicit domain holds the categories; a later order rule sequences them.
  assert.deepEqual(
    explicitScale.orderCategories({ target: "bars", channel: "x", by: "category", direction: "descending" })
      .resolvedScales.x.domain,
    ["Gamma", "Beta", "Alpha"]
  );

  const ambiguous = base
    .createPointMark({ id: "points", data: "rows" })
    .encodeX({ target: "points", field: "category", fieldType: "nominal" })
    .encodeY({ target: "points", field: "value" })
    .createPointMark({ id: "current", data: "rows" })
    .encodeX({ target: "current", field: "value", scale: { id: "current-x" } });
  assert.throws(
    () => ambiguous.orderCategories({ channel: "x", by: "category" }),
    /target is ambiguous/
  );
  assert.equal(base.semanticSpec, snapshot);
});


test("native filtered category order retains typed authored intent and skips absent stored values", () => {
  const p = barBase({ horizontal: true, values: [
    { category: 1, value: 2 }, { category: "1", value: 3 }, { category: false, value: 5 }
  ] }).orderCategories({ target: "bars", channel: "y", values: [false, "1"] });
  const source = p.semanticSpec.datasets[0], order = p.semanticSpec.layers[0].encoding.y.categoryOrder;
  const filtered = p.filterMarks({ target: "bars", field: "category", op: "neq", value: "1" });
  assert.deepEqual(filtered.resolvedScales.y.domain, [false, 1]);
  assert.equal(filtered.semanticSpec.layers[0].encoding.y.categoryOrder, order);
  assert.equal(filtered.semanticSpec.datasets[0], source);
  assert.deepEqual(filtered.removeMarkFilter({ target: "bars" }).resolvedScales.y.domain, [false, "1", 1]);
  // A list orders the field's categories: one the filter hides is still one;
  // only a value no row has is refused.
  assert.deepEqual(filtered.orderCategories({ target: "bars", channel: "y", values: ["1"] }).resolvedScales.y.domain, [1, false]);
  assert.throws(() => filtered.orderCategories({ target: "bars", channel: "y", values: ["Missing"] }), /Unknown category/);
  // A stored list is applied to the categories that exist: absent values are skipped.
  const stale = filtered.editSemantic({ property: "layer[bars].encoding.y.categoryOrder", value: { values: ["Missing", 1] } });
  assert.deepEqual(stale.rematerializeScale({ id: "y" }).resolvedScales.y.domain, [1, false]);
});

test("a mark with categories on two axes says which one, unless only one is ordered", () => {
  const cells = chart().createCanvas().createData({ values: ["p", "q", "r"].flatMap(a => ["u", "v"].map(b => ({ a, b, n: a.charCodeAt(0) + b.charCodeAt(0) }))) })
    .createHeatmap({ id: "cells", x: "a", y: "b", color: "n" });
  const order = program => {
    const { x, y } = program.semanticSpec.layers.find(layer => layer.id === "cells").encoding;
    return { x: x.categoryOrder?.values, y: y.categoryOrder?.values };
  };
  assert.throws(() => cells.orderCategories({ values: ["r", "q", "p"] }),
    /orderCategories channel is ambiguous for mark "cells"; provide channel \(x or y\)\./);
  const columns = cells.orderCategories({ channel: "x", values: ["r", "q", "p"] });
  assert.deepEqual(order(columns), { x: ["r", "q", "p"], y: undefined });
  // One ordered axis is the one a removal means, named mark or not.
  assert.deepEqual(order(columns.removeCategoryOrder()), { x: undefined, y: undefined });
  assert.deepEqual(order(columns.removeCategoryOrder({ target: "cells" })), { x: undefined, y: undefined });
  const both = columns.orderCategories({ channel: "y", values: ["v", "u"] });
  assert.throws(() => both.removeCategoryOrder(), /removeCategoryOrder channel is ambiguous for mark "cells"/);
  assert.throws(() => both.removeCategoryOrder({ target: "cells" }), /removeCategoryOrder channel is ambiguous for mark "cells"/);
  assert.deepEqual(order(both.removeCategoryOrder({ channel: "y" })), { x: ["r", "q", "p"], y: undefined });
});
