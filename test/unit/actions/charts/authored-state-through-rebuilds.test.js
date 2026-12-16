import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// Editors that replace an owner's marks (endpoint, ECDF, and category-mark
// switches) must hand every later-authored decision to the replacement.

const rows = [
  { country: "KR", segment: "a", sales: 90, price: 4 },
  { country: "KR", segment: "b", sales: 30, price: 9 },
  { country: "KR", segment: "a", sales: 15, price: 2 },
  { country: "US", segment: "a", sales: 80, price: 7 },
  { country: "JP", segment: "b", sales: 40, price: 3 },
  { country: "JP", segment: "a", sales: 20, price: 8 },
  { country: "DE", segment: "b", sales: 10, price: 6 }
];

const bySum = { by: { field: "sales", aggregate: "sum" }, direction: "descending" };

function base() {
  return chart().createCanvas({ width: 640, height: 440, margin: { top: 40, right: 140, bottom: 110, left: 80 } })
    .createData({ id: "raw", values: rows });
}

function dots(options = {}) {
  return base().createDotPlot({
    id: "main", category: "country", value: "sales", summary: "sum", orientation: "vertical", ...options
  });
}

function layer(program, id = "main") {
  return program.semanticSpec.layers.find(candidate => candidate.id === id);
}

function categoryDomain(program) {
  return program.resolvedScales[layer(program).encoding.x.scale].domain;
}

function snapshot(program) {
  return JSON.stringify([program.semanticSpec, program.graphicSpec, program.resolvedScales, program.materializationConfigs]);
}

test("a source-field category order survives a statistic change on every authoring route", () => {
  const direct = dots().orderCategories({ target: "main", channel: "x", ...bySum });
  const switched = base()
    .createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" }, guides: false })
    .orderCategories({ target: "main", channel: "x", ...bySum })
    .switchCategoryMark({ target: "main", to: "point" });
  for (const start of [direct, switched]) {
    assert.deepEqual(categoryDomain(start), ["KR", "US", "JP", "DE"]);
    const mean = start.editEndpointPlot({ target: "main", summary: "mean" });
    // The dots show means; the order still ranks countries by total sales.
    assert.deepEqual(layer(mean).encoding.x.categoryOrder, bySum);
    assert.deepEqual(categoryDomain(mean), ["KR", "US", "JP", "DE"]);
    assert.equal(mean.markConfigs.main.endpointPlot.summary, "mean");
    assert.equal(mean.trace.children.at(-1).op, "editEndpointPlot");
  }
});

test("a filter appended after the statistic change recomputes the kept order", () => {
  const edited = dots().orderCategories({ target: "main", channel: "x", ...bySum })
    .editEndpointPlot({ target: "main", summary: "mean" })
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["JP", "DE", "US"] });
  assert.deepEqual(layer(edited).encoding.x.categoryOrder, bySum);
  assert.deepEqual(categoryDomain(edited), ["US", "JP", "DE"]);
});

test("an order by observation count reads observations, not summary rows", () => {
  const counted = dots().orderCategories({ target: "main", channel: "x", by: "count", direction: "descending" });
  assert.deepEqual(categoryDomain(counted), ["KR", "JP", "US", "DE"]);
  const filtered = counted.filterMarks({ target: "main", field: "country", op: "oneOf", values: ["US", "JP", "DE"] });
  assert.deepEqual(categoryDomain(filtered), ["JP", "US", "DE"]);
});

test("a removed order does not return with a later owner edit", () => {
  const released = dots().orderCategories({ target: "main", channel: "x", ...bySum })
    .removeCategoryOrder({ target: "main", channel: "x" })
    .editEndpointPlot({ target: "main", summary: "max" });
  assert.equal(layer(released).encoding.x.categoryOrder, undefined);
});

test("mark, guide, selection, and filter decisions survive an endpoint statistic change", () => {
  const authored = dots()
    .orderCategories({ target: "main", channel: "x", ...bySum })
    .editPointMark({ target: "main", fill: "#c2410c", opacity: 0.45, stroke: "#111827", strokeWidth: 2 })
    .editXAxis({ line: { color: "#b91c1c", lineWidth: 3 }, title: { text: "Market" } })
    .editYAxis({ labels: { color: "#b91c1c" } })
    .editGrid({ horizontal: { color: "#f59e0b", lineWidth: 2 } })
    .highlightMarks({ id: "focus", target: "main", select: { field: "country", op: "eq", value: "DE" }, color: "#dc2626" })
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["JP", "KR", "US", "DE"] });
  const edited = authored.editEndpointPlot({ target: "main", summary: "mean" });

  const config = edited.markConfigs.main;
  assert.deepEqual(
    [config.fill, config.opacity, config.stroke, config.strokeWidth],
    ["#c2410c", 0.45, "#111827", 2]
  );
  assert.equal(edited.semanticSpec.guides.axis.x.title, "Market");
  assert.equal(edited.guideConfigs.axis.x.line.color, "#b91c1c");
  assert.equal(edited.guideConfigs.axis.x.line.lineWidth, 3);
  assert.equal(edited.guideConfigs.axis.y.labels.color, "#b91c1c");
  assert.equal(edited.guideConfigs.grid.horizontal.color, "#f59e0b");
  assert.deepEqual(Object.keys(edited.materializationConfigs.highlights), ["focus"]);
  assert.deepEqual(config.markFilter.selectors, authored.markConfigs.main.markFilter.selectors);
  assert.deepEqual(categoryDomain(edited), ["KR", "US", "JP", "DE"]);
  // The highlighted item keeps its paint in the rebuilt graphics.
  const fills = edited.graphicSpec.objects.main.items.map(item => item.properties.fill);
  assert.equal(fills.filter(fill => fill === "#dc2626").length, 1);
  // The inferred value title follows the new statistic.
  assert.equal(edited.semanticSpec.guides.axis.y.title, "mean(sales)");
});

test("an orientation flip moves scale-bound decisions with their scale", () => {
  const authored = dots()
    .orderCategories({ target: "main", channel: "x", ...bySum })
    .editXAxis({ line: { color: "#b91c1c", lineWidth: 3 }, title: { text: "Market" } })
    .editGrid({ horizontal: { color: "#f59e0b", lineWidth: 2 } })
    .createReferenceLine({ id: "goal", source: "main", y: 100 });
  const flipped = authored.editEndpointPlot({ target: "main", orientation: "horizontal" });

  assert.deepEqual(layer(flipped).encoding.y.categoryOrder, bySum);
  assert.equal(flipped.semanticSpec.guides.axis.y.title, "Market");
  assert.equal(flipped.guideConfigs.axis.y.line.color, "#b91c1c");
  assert.equal(flipped.guideConfigs.grid.vertical.color, "#f59e0b");
  // The literal reference stays on the value scale, now horizontal.
  assert.deepEqual(layer(flipped, "goal").encoding.x, layer(authored, "goal").encoding.y);
  assert.equal(layer(flipped, "goal").encoding.y, undefined);
  const rule = flipped.graphicSpec.objects.goal.items[0].properties;
  assert.equal(rule.x1, rule.x2);
});

test("labels attached to a replaced mark return with their content and appearance", () => {
  const labelled = dots()
    .createMarkLabels({ id: "values", source: "main", field: "__main_value", dy: -12 })
    .editTextMark({ target: "values", fill: "#b91c1c", fontSize: 14 });
  const edited = labelled.editEndpointPlot({ target: "main", summary: "mean" });
  assert.deepEqual(layer(edited, "values").encoding.text, layer(labelled, "values").encoding.text);
  assert.equal(edited.markConfigs.values.fill, "#b91c1c");
  assert.equal(edited.markConfigs.values.fontSize, 14);
  assert.equal(edited.markConfigs.values.dy, -12);
  assert.equal(edited.graphicSpec.objects.values.items.length, 4);
});

test("a category-mark switch keeps guides, labels, filter, and style in both directions", () => {
  const bars = base()
    .createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } })
    .orderCategories({ target: "main", channel: "x", ...bySum })
    .editBarMark({ target: "main", fill: "#0f766e", opacity: 0.7 })
    .editXAxis({ title: { text: "Market" } })
    .createMarkLabels({ id: "values", source: "main" })
    .editTextMark({ target: "values", fill: "#b91c1c" })
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["KR", "US", "JP"] });
  const points = bars.switchCategoryMark({ target: "main", to: "point" });

  assert.equal(layer(points).mark.type, "point");
  assert.deepEqual(Object.keys(points.semanticSpec.guides.axis).sort(), ["x", "y"]);
  assert.equal(points.semanticSpec.guides.axis.x.title, "Market");
  assert.equal(points.markConfigs.main.fill, "#0f766e");
  assert.equal(points.markConfigs.main.opacity, 0.7);
  assert.deepEqual(categoryDomain(points), ["KR", "US", "JP"]);
  assert.deepEqual(points.markConfigs.main.markFilter.selectors, bars.markConfigs.main.markFilter.selectors);
  // A value label keeps showing the mark's value under its new field name.
  assert.equal(layer(points, "values").encoding.text.field, layer(points).encoding.y.field);
  assert.equal(points.markConfigs.values.fill, "#b91c1c");

  const back = points.switchCategoryMark({ target: "main", to: "bar" });
  assert.equal(layer(back).mark.type, "bar");
  assert.equal(layer(back, "values").encoding.text.content, "value");
  assert.equal(back.markConfigs.main.barAppearance.fill, "#0f766e");
  assert.equal(back.semanticSpec.guides.axis.x.title, "Market");
  assert.deepEqual(categoryDomain(back), ["KR", "US", "JP"]);
  assert.equal(back.semanticSpec.datasets.some(dataset => dataset.transform?.[0]?.type === "summary"), false);
});

test("an ECDF edit keeps scale, guide, and legend decisions", () => {
  const authored = base()
    .createECDFPlot({ id: "main", field: "sales", groupBy: "country", color: "country" })
    .editScale({ id: "mainProbability", domain: [0, 2] })
    .editLineMark({ target: "main", strokeWidth: 3, opacity: 0.5 })
    .editXAxis({ title: { text: "Revenue" } })
    .editLegendTitle({ title: "Market" });
  const edited = authored.editECDFPlot({ target: "main", field: "price" });
  assert.deepEqual(edited.resolvedScales.mainProbability.domain, [0, 2]);
  assert.equal(edited.markConfigs.main.strokeWidth, 3);
  assert.equal(edited.markConfigs.main.opacity, 0.5);
  assert.equal(edited.semanticSpec.guides.axis.x.title, "Revenue");
  assert.equal(edited.semanticSpec.guides.legend.series.title, "Market");
  assert.equal(edited.markConfigs.main.ecdfPlot.options.field, "price");

  const regrouped = authored.editLegend({ position: "bottom" })
    .editECDFPlot({ target: "main", groupBy: "segment", color: "segment" });
  assert.equal(regrouped.guideConfigs.legend.series.position, "bottom");
  assert.equal(regrouped.semanticSpec.guides.legend.series.title, "Market");
});

test("a decision the revised plot cannot honor is reported with its resolving action", () => {
  const authored = base()
    .createECDFPlot({ id: "main", field: "sales", groupBy: "country", color: "country" })
    .highlightMarks({ id: "focus", target: "main", select: { field: "country", op: "eq", value: "KR" }, color: "#dc2626" });
  assert.throws(
    () => authored.editECDFPlot({ target: "main", groupBy: "segment", color: "segment" }),
    error => /editECDFPlot cannot keep selection "focus" on "main"/.test(error.message) &&
      /removeMarkSelection\(\{ selection: "focus" \}\)/.test(error.message)
  );
  // Releasing the decision first lets the same edit through.
  const released = authored.removeMarkSelection({ selection: "focus" })
    .editECDFPlot({ target: "main", groupBy: "segment", color: "segment" });
  assert.deepEqual(released.markConfigs.main.ecdfPlot.options.groupBy, ["segment"]);
});

test("owner rebuilds leave the parent untouched and replay deterministically", () => {
  const build = () => dots()
    .orderCategories({ target: "main", channel: "x", ...bySum })
    .editPointMark({ target: "main", fill: "#c2410c" })
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["JP", "KR", "US"] });
  const parent = build();
  const before = snapshot(parent);
  const branches = [
    parent.editEndpointPlot({ target: "main", summary: "mean" }),
    parent.editEndpointPlot({ target: "main", summary: "max" }),
    parent.editEndpointPlot({ target: "main", orientation: "horizontal" }),
    parent.switchCategoryMark({ target: "main", to: "bar" })
  ];
  assert.equal(snapshot(parent), before);
  assert.equal(new Set(branches.map(snapshot)).size, branches.length);
  // The same edit from the same parent gives the same chart, whatever ran between.
  assert.equal(snapshot(parent.editEndpointPlot({ target: "main", summary: "mean" })), snapshot(branches[0]));
  assert.equal(snapshot(parent.switchCategoryMark({ target: "main", to: "bar" })), snapshot(branches[3]));
});

test("a grid added on the category axis of an endpoint plot is drawn again after a rebuild", () => {
  const lollipop = base().createLollipopPlot({
    id: "main", category: "country", value: "sales", summary: "sum", orientation: "horizontal"
  });
  assert.deepEqual(Object.keys(lollipop.guideConfigs.grid), ["vertical"]);
  const gridded = lollipop.editGrid({ horizontal: { color: "#f59e0b", lineWidth: 2 } });
  const rebuilt = gridded.editEndpointPlot({ target: "main", summary: "mean" });
  assert.equal(rebuilt.guideConfigs.grid.horizontal.color, "#f59e0b");
  assert.equal(rebuilt.guideConfigs.grid.horizontal.lineWidth, 2);
  assert.equal(rebuilt.guideConfigs.grid.horizontal.scale, gridded.guideConfigs.grid.horizontal.scale);
  assert.notEqual(rebuilt.graphicSpec.objects.horizontalGridLines, undefined);

  // The category scale moves to x with the orientation: so does its grid.
  const turned = gridded.editEndpointPlot({ target: "main", orientation: "vertical" });
  const category = gridded.guideConfigs.grid.horizontal.scale;
  assert.equal(turned.guideConfigs.grid.vertical?.scale, category);
  assert.equal(turned.guideConfigs.grid.vertical.color, "#f59e0b");
});
