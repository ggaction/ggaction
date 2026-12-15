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

test("an axis the author removed follows its role through a turn and back (seed 336)", () => {
  const violin = chart().createCanvas({ width: 380, height: 720 })
    .createData({ id: "gapminder", values: DATASETS.gapminder.rows, keyField: "id" })
    .createViolinPlot({ id: "main", x: "region", y: "life_expect" })
    .editXAxisTitle({ text: "Measured value" }).removeYAxis();
  const shown = program => Object.keys(program.semanticSpec.guides.axis ?? {}).filter(id => program.semanticSpec.guides.axis[id]);
  const turned = violin.editPlot({ orientation: "horizontal" });
  assert.deepEqual(shown(turned), ["y"]);
  const back = turned.editPlot({ orientation: "vertical" });
  assert.deepEqual(shown(back), ["x"]);
  const title = back.graphicSpec.objects.xAxisTitle;
  assert.equal(title.items?.[0]?.properties.text ?? title.properties.text, "Measured value");
});

test("a dot or lollipop plot drawn over raw points stands on the axis the frame gives its category", () => {
  const rows = Array.from({ length: 12 }, (_, index) => ({ c: ["a", "b", "c"][index % 3], v: index * 2 + 1 }));
  const points = chart().createCanvas().createData({ id: "d", values: rows }).createScatterPlot({ id: "pts", x: "c", y: "v" });
  for (const action of ["createDotPlot", "createLollipopPlot"]) {
    const drawn = points[action]({ id: "summary", category: "c", value: "v", summary: "mean" });
    assert.equal(drawn.materializationConfigs.plots.summary.roles?.orientation ?? drawn.markConfigs.summary.endpointPlot.orientation, "vertical");
    assert.equal(drawn.graphicSpec.objects.summary.items.length, 3);
  }
  // Without a frame the kind keeps its own default.
  const alone = chart().createCanvas().createData({ id: "d", values: rows }).createDotPlot({ id: "summary", category: "c", value: "v", summary: "mean" });
  assert.equal(alone.markConfigs.summary.endpointPlot.orientation, "horizontal");
});

test("a resource plot's editor changes its own settings and keeps what other parts stored beside them (EDIT-35)", () => {
  const graph = cars()
    .createInferredGraphData({ id: "near", data: "cars", nodeKey: "id", ruleId: "two-nearest", rule: "knn", features: ["hp", "mpg"],
      metric: "euclidean", preprocess: "standardize", attributes: ["origin"], options: { k: 2, symmetrize: "union" } })
    .layoutGraph({ id: "near-layout", graph: "near", method: "force", options: { seed: 7, iterations: 60 } })
    .createGraphPlot({ id: "main" });
  const marked = graph._withMarkConfig("main", { ...graph.markConfigs.main, compositionRole: "detail" });
  const edited = marked.editGraphPlot({ nodes: { radius: 9 } });
  assert.equal(edited.markConfigs.main.compositionRole, "detail");
  assert.equal(edited.markConfigs.main.graphPlot.nodes.radius, 9);
});

test("the legend an appended encoding brings is laid out as createLegend lays it out (seed 582)", () => {
  const plain = cars({ width: 360, height: 260 })
    .createScatterPlot({ id: "main", x: "hp", y: "mpg", color: "origin" })
    .editLegend({ position: "left" }).editPlot({ color: false });
  const size = program => {
    const { width, height } = program.graphicSpec.objects.canvas.properties;
    return [width, height];
  };
  const encoded = plain.encodeColor({ field: "origin" });
  const revised = plain.editPlot({ color: "origin" });
  assert.deepEqual(size(encoded), [360, 260]);
  assert.deepEqual(size(encoded), size(revised));
  assert.deepEqual(encoded.graphicSpec.objects.colorLegendSymbols?.items?.map(item => item.properties),
    revised.graphicSpec.objects.colorLegendSymbols?.items?.map(item => item.properties));
});

test("a colour channel stated on a one-series kind names the group by its field", () => {
  const rows = ["A", "B", "C", "A", "B", "C"].map((category, index) => ({ category, value: index + 1 }));
  const plot = chart().createCanvas({ width: 320, height: 220, margin: 20 }).createData({ values: rows })
    .createECDFPlot({ id: "ecdf", field: "value", groupBy: "category", color: "category", guides: false });
  const revised = plot.editECDFPlot({ color: { field: "category", fieldType: "nominal", scale: { type: "ordinal" } } });
  assert.equal(revised.materializationConfigs.plots.ecdf.options.groupBy, "category");
  assert.equal(revised.resolvedScales.color.type, "ordinal");
});

test("a colour series after a constant colour re-roles the series the earlier colour left (seed 264)", () => {
  const plot = chart().createCanvas({ width: 380, height: 720 })
    .createData({ id: "unicode", values: DATASETS.unicode.rows, keyField: "id" })
    .createBarPlot({ id: "main", x: "category", y: { field: "value", aggregate: "sum" } })
    .encodeColor({ field: "category" }).encodeColor({ value: "#c2410c" });
  const encoded = plot.encodeColor({ field: "group" });
  const revised = plot.editPlot({ color: "group" });
  assert.deepEqual(encoded.graphicSpec.objects.main.items.map(item => item.properties),
    revised.graphicSpec.objects.main.items.map(item => item.properties));
});
