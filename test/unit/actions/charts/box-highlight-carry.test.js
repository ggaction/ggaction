import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";
import { assertParentUntouched, assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

// A highlight on a box plot colours the box and what the box owns (its
// outliers). A later revision of what the box measures, or of how, keeps it:
// the chart is the one a highlight after the revision gives.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const rows = Array.from({ length: 80 }, (_, i) => ({
  country: COUNTRIES[i % 4],
  sales: 10 + (i * 7) % 23 + (i % 4) * 3 + (i === 5 ? 90 : 0) + (i === 42 ? 120 : 0),
  n: 1 + (i * 5) % 11 + (i === 6 ? 70 : 0) + (i === 9 ? 60 : 0)
}));
const box = () => chart().createCanvas().createData({ id: "raw", values: rows })
  .createBoxPlot({ id: "m", x: { field: "country", fieldType: "nominal" }, y: { field: "sales", fieldType: "quantitative" } });
const highlight = program => program.highlightMarks({
  id: "hl", target: "m", select: { field: "country", op: "eq", value: "KR" }, color: "#dc2626"
});
const outlierFills = program => program.graphicSpec.objects.mOutliers.items.map(item => item.properties.fill);

test("inline and saved box selections highlight the same owned outliers", () => {
  const parent = box();
  const select = { field: "country", op: "eq", value: "KR" };
  const inline = assertParentUntouched(parent, p => p.highlightMarks({ select, color: "#dc2626" }));
  const saved = parent.selectMarks({ id: "chosen", target: "m", ...select });
  const named = assertParentUntouched(saved, p => p.highlightMarks({ selection: "chosen", color: "#dc2626" }));
  assert.deepEqual(outlierFills(named).sort(), ["#111111", "#dc2626"]);
  assert.deepEqual(outlierFills(inline), outlierFills(named));
  assert.equal(named.materializationConfigs.highlights["chosen-mOutliers"].groupSelection, "chosen");
});

const REVISIONS = {
  "another measure": program => program.editBoxPlot({ target: "m", y: { field: "n", fieldType: "quantitative" } }),
  "another measure, by its role": program => program.editPlot({ value: "n" }),
  "min–max whiskers and back": program => program.editBoxPlot({ target: "m", whisker: { type: "minmax" } })
    .editBoxPlot({ target: "m", whisker: { type: "tukey" } }),
  "a wider whisker": program => program.editBoxPlot({ target: "m", whisker: { type: "tukey", factor: 0.5 } }),
  "outliers off and on": program => program.editBoxPlot({ target: "m", outliers: false }).editBoxPlot({ target: "m", outliers: true })
};

test("a highlighted box keeps its highlight, outliers included, through a revision of the plot", () => {
  const highlighted = highlight(box());
  // The KR outlier is red and the other category's is not: the highlight reaches owned marks.
  assert.deepEqual(outlierFills(highlighted).sort(), ["#111111", "#dc2626"]);
  for (const [name, revise] of Object.entries(REVISIONS)) {
    const before = stateSnapshot(highlighted.semanticSpec);
    const appended = revise(highlighted);
    const fresh = highlight(revise(box()));
    assert.equal(renderToSVG(appended), renderToSVG(fresh), name);
    assert.ok(appended.graphicSpec.objects.m.items.some(item => item.properties.fill === "#dc2626"), name);
    if (appended.graphicSpec.objects.mOutliers !== undefined) {
      assert.deepEqual(outlierFills(appended), outlierFills(fresh), name);
    }
    assertStateUnchanged(highlighted.semanticSpec, before, `${name} leaves the earlier chart`);
  }
});
