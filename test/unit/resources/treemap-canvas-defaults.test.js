import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { renderToSVG } from "ggaction/svg";

// A treemap needs no layout id and no pixel size: it fills the Canvas plot area.
const rows = [{ r: "A", c: "a1", v: 3 }, { r: "A", c: "a2", v: 5 }, { r: "B", c: "b1", v: 4 }];
const base = () => chart().createCanvas({ width: 400, height: 300, margin: 20 })
  .createData({ id: "d", values: rows })
  .createHierarchyData({ id: "h", data: "d", groupFields: ["r", "c"], value: "v" });

test("createTreemapPlot with no layout lays out the hierarchy over the plot area", () => {
  const shared = base();
  const auto = shared.createTreemapPlot();
  const explicit = shared.layoutHierarchy({ id: "treemapPlotLayout", method: "treemap",
    options: { size: [360, 260], padding: 0, method: "squarify" } }).createTreemapPlot({ layout: "treemapPlotLayout" });
  assert.equal(renderToSVG(auto), renderToSVG(explicit));
  assert.deepEqual(auto.semanticSpec.resources.map(resource => resource.id), ["h", "treemapPlotLayout"]);
});

test("a treemap layout states the defaults it took, and stated options win", () => {
  const layout = base().layoutHierarchy({ id: "L", method: "treemap", options: { padding: 4 } }).semanticSpec.resources.at(-1);
  assert.deepEqual(layout.options.options, { size: [360, 260], padding: 4, method: "squarify" });
});

test("a treemap is made from rows with category and value, like every other plot", async () => {
  const { getErrorDetails } = await import("ggaction/diagnostics");
  const { serializeProgram, deserializeProgram } = await import("ggaction/persistence");
  const regions = [{ r: "EU", c: "FR", v: 5 }, { r: "EU", c: "DE", v: 8 }, { r: "AS", c: "JP", v: 9 }, { r: "AS", c: "KR", v: 4 }];
  const fromData = () => chart().createCanvas({ width: 400, height: 300 }).createData({ id: "d", values: regions });
  const fromRows = fromData().createTreemapPlot({ category: ["r", "c"], value: "v" });
  const fromHierarchy = fromData().createHierarchyData({ id: "treemapPlotHierarchy", data: "d", groupFields: ["r", "c"], value: "v" })
    .layoutHierarchy({ id: "treemapPlotLayout", hierarchy: "treemapPlotHierarchy", method: "treemap" })
    .createTreemapPlot({ layout: "treemapPlotLayout" });
  assert.deepEqual(fromRows.graphicSpec.objects.treemapPlot.items.map(item => item.properties),
    fromHierarchy.graphicSpec.objects.treemapPlot.items.map(item => item.properties));
  assert.equal(fromData().createTreemapPlot({ category: "c", value: "v" }).graphicSpec.objects.treemapPlot.items.length, 4);
  assert.deepEqual(deserializeProgram(serializeProgram(fromRows)).graphicSpec, fromRows.graphicSpec);
  assert.throws(() => fromData().createTreemapPlot({ category: "c" }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "role-missing");
    assert.equal(details.optionPath, "value");
    assert.equal(fromData()[details.use ?? details.action]({ category: "c", value: "v" }).semanticSpec.layers[0].mark.type, "treemap");
    return true;
  });
});
