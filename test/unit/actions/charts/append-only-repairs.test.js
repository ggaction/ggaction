import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";

import { DATASETS } from "../../../support/appendOnly/corpus.js";

// The failures the generated append-only test recorded in
// test/support/appendOnly/knownFailures.js, each now drawn by one rule.

const cars = (canvas = {}) => chart().createCanvas(canvas)
  .createData({ id: "cars", values: DATASETS.cars.rows, keyField: "id" });

test("labels made on a removed axis take the values the axis's own ticks would (EDIT-twin-axis)", () => {
  const plot = cars().createHistogram({ id: "main", field: "mpg" });
  const own = plot.guideConfigs.axis.x.labels.values;
  const edited = plot.removeXAxis().editXAxisLabels({ color: "#7c3aed" });
  assert.deepEqual(edited.guideConfigs.axis.x.labels.values, own);
  const byEncoder = edited.encodeColor({ field: "cylinders" });
  const byPlot = edited.editPlot({ color: "cylinders" });
  assert.deepEqual(byEncoder.graphicSpec.objects.xAxisLabels, byPlot.graphicSpec.objects.xAxisLabels);
});

test("a strict Canvas refuses the legend an encoding brings as editPlot does (strict-door-differs)", () => {
  const strict = cars({ width: 380, height: 720 })
    .createBoxPlot({ id: "main", x: { field: "origin", fieldType: "nominal" }, y: { field: "mpg" } })
    .createAxes({}).editCanvas({ layout: "strict" });
  const refusal = call => { try { call(); } catch (error) { return getErrorDetails(error); } assert.fail("not refused"); };
  const byEncoder = refusal(() => strict.encodeColor({ field: "origin" }));
  const byPlot = refusal(() => strict.editPlot({ color: "origin" }));
  assert.equal(byEncoder.reason, byPlot.reason);
  assert.equal(byEncoder.use, "editCanvas");
  const roomy = strict.editCanvas({ layout: "auto" }).encodeColor({ field: "origin" });
  assert.ok(roomy.semanticSpec.guides.legend.color);
});

test("mark labels name the plot they label by target on a chart with a second mark (mark-labels-no-target)", () => {
  const p = cars().createScatterPlot({ id: "main", x: "hp", y: "mpg" })
    .createLayerPlot({ id: "second", source: "main", plot: { action: "createLinePlot" } });
  const labelled = p.createMarkLabels({ target: "main" });
  assert.equal(labelled.semanticSpec.layers.at(-1).source, "main");
  assert.deepEqual(labelled.removeMarkLabels({ target: "main" }).semanticSpec.layers.map(layer => layer.id), ["main", "second"]);
});

test("a graph node is selected by an attribute as the data names it, and a name the graph also uses is refused typed (graph-filter-draws-nothing)", () => {
  const graph = cars()
    .createInferredGraphData({ id: "near", data: "cars", nodeKey: "id", ruleId: "two-nearest", rule: "knn", features: ["hp", "mpg"],
      metric: "euclidean", preprocess: "standardize", attributes: ["origin", "cylinders"], options: { k: 2, symmetrize: "union" } })
    .layoutGraph({ id: "near-layout", graph: "near", method: "force", options: { seed: 7, iterations: 60 } })
    .createGraphPlot({ id: "main" });
  const nodes = program => program.graphicSpec.objects.main.items.filter(item => item.type === "circle").length;
  const usa = DATASETS.cars.rows.filter(row => row.origin === "USA").length;
  assert.equal(nodes(graph.filterMarks({ field: "attribute:origin", op: "oneOf", values: ["USA"] })), usa);
  const eight = DATASETS.cars.rows.filter(row => row.cylinders === "8 cyl").length;
  assert.equal(nodes(graph.filterMarks({ field: "cylinders", op: "oneOf", values: ["8 cyl"] })), eight);
  let details;
  try { graph.filterMarks({ field: "origin", op: "oneOf", values: ["USA"] }); } catch (error) { details = getErrorDetails(error); }
  assert.equal(details.reason, "ambiguous-field");
  assert.deepEqual(details.candidates, ["attribute:origin", "origin"]);
  assert.equal(nodes(graph[details.use]({ field: details.candidates[0], op: "oneOf", values: ["USA"] })), usa);
});

test("a gradient plot without its center saves and loads (gradient-center-off-does-not-load)", () => {
  const off = cars().createGradientPlot({ id: "main", category: "origin", value: "mpg" }).editGradientPlot({ center: false });
  const loaded = deserializeProgram(serializeProgram(off));
  assert.deepEqual(loaded.graphicSpec, off.graphicSpec);
  const on = off.editGradientPlot({ center: {} });
  assert.ok(on.semanticSpec.layers.some(layer => layer.id === "mainCenter"));
});

test("an ordered category scale keeps the categories another mark draws when one plot is filtered (layered-filter-domain)", () => {
  const p = chart().createCanvas().createData({ id: "unicode", values: DATASETS.unicode.rows, keyField: "id" })
    .createBarPlot({ id: "main", x: "category", y: { field: "value", aggregate: "sum" } })
    .orderCategories({ direction: "descending" })
    .createLayerPlot({ id: "second", source: "main", plot: { action: "createDotPlot" } });
  const all = p.resolvedScales.x.domain;
  const filtered = p.filterMarks({ target: "main", field: "group", op: "oneOf", values: ["그룹 0", "그룹 2"] });
  const domain = filtered.resolvedScales.x.domain;
  assert.deepEqual([...domain].sort(), [...all].sort());
  assert.ok(filtered.graphicSpec.objects.main.items.length > 0);
});
