import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { inspectProgram } from "ggaction/inspection";

// An axis title is printed in its labels' row when it meets the union of
// their text bounds, even between two labels. Every layout reads that row:
// the default layout raises an authored offset past it, and a strict Canvas,
// which keeps the offset as written, refuses the collision with a way on.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, index) =>
  [{ country, sales: 40 + index * 25 }, { country, sales: 10 + index * 5 }]);
const bars = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } });

test("a strict Canvas refuses an axis title placed in its labels' row, by either order of the two edits", () => {
  const strict = bars().editCanvas({ layout: "strict" }).editXAxisTitle({ text: "CTRY", offset: 45 });
  for (const run of [() => strict.editXAxisLabels({ fontSize: 40 }),
    () => bars().editCanvas({ layout: "strict" }).editXAxisLabels({ fontSize: 40 }).editXAxisTitle({ text: "CTRY", offset: 45 })]) {
    assert.throws(run, error => {
      const details = getErrorDetails(error);
      assert.equal(details.reason, "guide-collision");
      // The boundary names an editCanvas call it tried on this chart.
      assert.equal(details.use, "editCanvas");
      return /overlap/.test(error.message);
    });
  }
  // The way named holds: the default layout raises the offset past the labels.
  const raised = strict.editCanvas({ layout: "auto" }).editXAxisLabels({ fontSize: 40 });
  const title = raised.graphicSpec.objects.xAxisTitle.properties;
  const labels = raised.graphicSpec.objects.xAxisLabels.items.map(item => item.properties);
  assert.ok(title.y > Math.max(...labels.map(label => label.y)) + 40 * 0.8);
  assert.ok(inspectProgram(raised).findings.some(finding => finding.code === "offset-raised"));
});

test("the same row is read on the y axis", () => {
  assert.throws(() => bars().editCanvas({ layout: "strict" }).editYAxisTitle({ offset: 10 }),
    error => getErrorDetails(error).reason === "guide-collision");
});
