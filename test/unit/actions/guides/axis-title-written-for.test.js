import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

// An authored axis title records what the axis showed when it was written.
// Whatever later edit makes the axis show another variable, the inspection
// names the title as written for the earlier one; "auto" gives the inferred
// title back on every axis title.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, index) =>
  [{ country, sales: 40 + index * 25, units: index + 3 }, { country, sales: 10 + index * 5, units: index + 1 }]);
const bars = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } });
const kept = program => inspectProgram(program).findings.filter(finding => finding.reason === "axis-title-kept");

test("every route that changes what an axis shows names an authored title kept over it", () => {
  const titled = bars().editYAxisTitle({ text: "Sales" });
  assert.deepEqual(kept(titled), []);
  for (const [label, edited] of [
    ["editPlot value", titled.editPlot({ value: "units" })],
    ["encodeY field", titled.encodeY({ field: "units" })],
    ["encodeY aggregate", titled.encodeY({ aggregate: "mean" })],
    ["switchMark then encodeY", titled.switchMark({ to: "line" }).encodeY({ field: "units" })]
  ]) {
    assert.equal(edited.semanticSpec.guides.axis.y.title, "Sales", label);
    const [finding] = kept(edited);
    assert.equal(finding?.code, "authored-state-kept", label);
    assert.equal(finding.use, "editYAxisTitle", label);
    assert.match(finding.message, /"Sales" was written for "sum\(sales\)"/, label);
  }
  // Showing the variable again, or writing a title for the new one, answers it.
  assert.deepEqual(kept(titled.encodeY({ field: "units" }).encodeY({ field: "sales" })), []);
  assert.deepEqual(kept(titled.encodeY({ field: "units" }).editYAxisTitle({ text: "Units" })), []);
});

test('"auto" gives an axis title back to the one the axis infers', () => {
  const titled = bars().editYAxisTitle({ text: "X" }).editXAxisTitle({ text: "Where" });
  assert.equal(titled.editYAxisTitle({ text: "auto" }).semanticSpec.guides.axis.y.title, "sum(sales)");
  assert.equal(titled.editXAxis({ title: "auto" }).semanticSpec.guides.axis.x.title, "country");
  const back = titled.editYAxisTitle({ text: "auto" }).encodeY({ field: "units" });
  assert.equal(back.semanticSpec.guides.axis.y.title, "sum(units)");
  assert.deepEqual(kept(back), []);
  const pie = chart().createCanvas().createData({ id: "d", values: rows })
    .createPiePlot({ id: "m", category: "country", value: "sales" });
  if (typeof pie.createThetaAxisTitle === "function" && pie.graphicSpec.objects.thetaAxisTitle !== undefined) {
    const named = pie.editThetaAxisTitle({ text: "T" }).editThetaAxisTitle({ text: "auto" });
    assert.notEqual(named.semanticSpec.guides.axis.theta.title, "auto");
  }
});
