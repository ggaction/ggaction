import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { resolveTextBounds } from "../../../../src/core/textMetrics.js";

const rows = Array.from({ length: 40 }, (_, index) => ({ x: index % 10, y: (index * 7) % 13, t: index * 1234.5, s: (index * 3) % 17 + 1 }));
const scatter = (canvas = {}, size = true) => chart().createCanvas(canvas).createData({ values: rows })
  .createScatterPlot({ id: "m", x: "x", y: "y", color: { field: "t", fieldType: "quantitative" }, ...(size ? { size: "s" } : {}) });

test("a scatter with a quantitative colour and a size field draws a gradient and a size legend", () => {
  const program = scatter();
  assert.deepEqual(Object.keys(program.guideConfigs.legend).sort(), ["gradient", "size"]);
  assert.ok(program.graphicSpec.objects.sizeLegendSymbols.items.length > 1);
  const kept = program.removeLegend({ channels: ["color"] });
  assert.deepEqual(Object.keys(kept.guideConfigs.legend), ["size"]);
});

test("a bottom gradient legend draws its labels apart", () => {
  for (const program of [scatter({}, false).editLegend({ position: "bottom" }),
    scatter({ width: 200, height: 160 }, false).editLegend({ position: "bottom", count: 10 })]) {
    const labels = program.graphicSpec.objects.colorGradientLabels.items
      .map(item => resolveTextBounds(item.properties, program.materializationConfigs.textMetrics));
    for (let index = 1; index < labels.length; index += 1) assert.ok(labels[index].left >= labels[index - 1].right);
  }
});
