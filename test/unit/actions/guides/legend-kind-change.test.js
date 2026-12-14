import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// Re-encoding color with a field of another kind needs another kind of
// legend. Settings only the old kind has (an item gap, a row padding) are
// released, as editPlot releases them: the new legend is laid out as its kind
// is, where the author placed the legend.

const rows = [{ x: 1, y: 2, g: "a", q: 3 }, { x: 2, y: 4, g: "b", q: 7 }, { x: 3, y: 1, g: "a", q: 5 }];
const scatter = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "pts", x: "x", y: "y", color: "g" });

for (const [name, setting] of [["item gap", { itemGap: 30 }], ["row padding", { rowPadding: 6 }]]) {
  test(`a legend with a custom ${name} becomes a gradient for a quantitative color, as editPlot draws it`, () => {
    const tuned = scatter().editLegend({ ...setting, position: "bottom" });
    const recolored = tuned.encodeColor({ field: "q", fieldType: "quantitative" });
    assert.equal(recolored.semanticSpec.layers[0].encoding.color.field, "q");
    assert.equal(recolored.guideConfigs.legend.gradient.position, "bottom");
    assert.equal(recolored.guideConfigs.legend.color, undefined);
  });
}
