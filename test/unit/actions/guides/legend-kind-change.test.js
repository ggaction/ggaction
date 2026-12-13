import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// Re-encoding color with a field of another kind needs another kind of
// legend. Settings the new kind cannot keep stop the call with the removal
// that clears them; the call then succeeds.

const rows = [{ x: 1, y: 2, g: "a", q: 3 }, { x: 2, y: 4, g: "b", q: 7 }, { x: 3, y: 1, g: "a", q: 5 }];
const scatter = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "pts", x: "x", y: "y", color: "g" });

for (const [name, setting] of [["item gap", { itemGap: 30 }], ["row padding", { rowPadding: 6 }]]) {
  test(`a legend with a custom ${name} names removeLegend before a quantitative color`, () => {
    const tuned = scatter().editLegend(setting);
    let details;
    assert.throws(() => tuned.encodeColor({ field: "q", fieldType: "quantitative" }), error => {
      details = getErrorDetails(error);
      return /Use removeLegend\(\{ target: "pts" \}\) first, then the call again\./.test(error.message);
    });
    assert.equal(details.code, "incompatible-resource");
    assert.equal(details.reason, "legend-not-kept");
    assert.equal(details.use, "removeLegend");
    assert.equal(details.target, "pts");
    const recolored = tuned[details.use]({ target: details.target }).encodeColor({ field: "q", fieldType: "quantitative" });
    assert.equal(recolored.semanticSpec.layers[0].encoding.color.field, "q");
  });
}
