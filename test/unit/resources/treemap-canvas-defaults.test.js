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
