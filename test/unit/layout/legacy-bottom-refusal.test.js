import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { getErrorDetails } from "../../../src/diagnostics.js";

test("a legacy-bottom legend whose rows reach its fixed title is refused with the call that places them", () => {
  const rows = [{ x: 1, y: 2, g: "a" }, { x: 2, y: 3, g: "b" }];
  const legacy = chart().createCanvas({ margin: { bottom: 140 } }).createData({ values: rows })
    .createScatterPlot({ x: "x", y: "y", color: "g" }).editLegend({ position: "bottom", layout: "legacy-bottom" });
  assert.throws(() => legacy.editLegendLabels({ fontSize: 40 }), error => {
    const details = getErrorDetails(error);
    assert.deepEqual([details.code, details.reason, details.use], ["incompatible-resource", "unsupported-request", "editLegend"]);
    assert.match(error.message, /editLegend\(\{ layout: "edge" \}\) places the rows below the title\.$/);
    return true;
  });
  const edge = legacy.editLegend({ layout: "edge" }).editLegendLabels({ fontSize: 40 });
  assert.equal(edge.guideConfigs.legend.color.layout, "edge");
});
