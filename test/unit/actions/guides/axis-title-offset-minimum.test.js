import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { inspectProgram } from "../../../../src/inspection.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { textBoundsIntersect } from "../../../../src/core/textMetrics.js";
import { guideAnchorItems } from "../../../../src/materialization/animation/guideAnchors.js";

const rows = ["JP", "KR", "US", "DE"].flatMap((country, index) => [
  { country, sales: 10 + index * 7 }, { country, sales: 3 + index }
]);
const bars = canvas => chart().createCanvas(canvas).createData({ id: "d", values: rows })
  .createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } });
const bounds = (program, id) => resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
const labelItems = program => program.graphicSpec.objects.xAxisLabels.items.map(item => bounds(program, item.id));

test("an authored axis-title offset is a minimum: labels that grow onto it move the title out, in either order", () => {
  const text = "Country of sale";
  const first = bars().editXAxisTitle({ text, offset: 20 }).editXAxisLabels({ fontSize: 40 });
  const second = bars().editXAxisLabels({ fontSize: 40 }).editXAxisTitle({ text, offset: 20 });
  for (const program of [first, second]) {
    const title = bounds(program, "xAxisTitle");
    assert.ok(labelItems(program).every(label => !textBoundsIntersect(label, title)), "no label prints under the title");
    const finding = inspectProgram(program).findings.find(entry => entry.code === "offset-raised");
    assert.equal(finding?.reason, "guide-collision");
    assert.match(finding.message, /x-axis title is drawn .* farther out than its offset 20/);
    // A raised title depends on label ink, so animation does not claim its authored anchor.
    assert.equal(guideAnchorItems(program).find(item => item.graphicId === "xAxisTitle")?.reason, "guide-layout");
  }
  assert.deepEqual(first.graphicSpec.objects.xAxisTitle.properties, second.graphicSpec.objects.xAxisTitle.properties);
  // Where the offset holds the title clear of its labels, it is drawn as written, with no finding.
  const clear = bars().editXAxisTitle({ text, offset: 40 });
  assert.equal(inspectProgram(clear).findings.some(entry => entry.code === "offset-raised"), false);
  // A title between two labels prints onto neither, so it keeps its offset.
  const between = bars().editXAxisTitle({ text: "CTRY", offset: 20 }).editXAxisLabels({ fontSize: 40 });
  assert.ok(labelItems(between).every(label => !textBoundsIntersect(label, bounds(between, "xAxisTitle"))));
  assert.equal(inspectProgram(between).findings.some(entry => entry.code === "offset-raised"), false);
  assert.equal(guideAnchorItems(between).find(item => item.graphicId === "xAxisTitle")?.reason, undefined);
});

test("a title written inside the plot, or in an exact layout, stays where written", () => {
  const inside = bars().editXAxisTitle({ text: "CTRY", offset: -30 }).editXAxisLabels({ fontSize: 40 });
  const frameBottom = inside.graphicSpec.objects.canvas.properties.height - inside.materializationConfigs.canvas.margin.bottom;
  assert.equal(inside.graphicSpec.objects.xAxisTitle.properties.y, frameBottom - 30);
  assert.equal(inspectProgram(inside).findings.some(entry => entry.code === "offset-raised"), false);
  const strict = bars({ layout: "strict", margin: { bottom: 150 } }).editXAxisTitle({ text: "CTRY", offset: 20 });
  // The title sits between the label items, so it is drawn as written (a title
  // on a label item is refused: layout-history.test.js).
  const grown = strict.editXAxisLabels({ fontSize: 40 });
  assert.equal(grown.graphicSpec.objects.xAxisTitle.properties.y, strict.graphicSpec.objects.xAxisTitle.properties.y);
  assert.ok(labelItems(grown).every(label => !textBoundsIntersect(label, bounds(grown, "xAxisTitle"))));
});

test("an authored legend offset is a minimum around an exact plot too, in either order, and the finding names the cure", () => {
  const series = ["JP", "KR", "US", "DE"].flatMap((country, index) => [
    { country, sales: 10 + index, segment: "a" }, { country, sales: 3 + index, segment: "b" }]);
  const base = () => chart().createCanvas({ plot: { width: 400, height: 300 } }).createData({ values: series })
    .createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" }, color: "segment" });
  const programs = [base().editLegend({ position: "bottom", offset: 10 }).editXAxisLabels({ fontSize: 40 }),
    base().editXAxisLabels({ fontSize: 40 }).editLegend({ position: "bottom", offset: 10 })];
  for (const program of programs) {
    const legendTop = Math.min(...Object.keys(program.graphicSpec.objects).filter(id => /Legend/.test(id)).map(id => bounds(program, id).top));
    assert.ok(legendTop >= bounds(program, "xAxisTitle").bottom);
    assert.deepEqual(program.materializationConfigs.canvas.plot, { width: 400, height: 300 });
    const finding = inspectProgram(program).findings.find(entry => entry.code === "offset-raised" && /legend/.test(entry.message));
    assert.match(finding.message, /editLegend\(\{ offset: "auto" \}\)/);
    assert.equal(inspectProgram(program.editLegend({ offset: "auto" })).findings.some(entry => entry.code === "offset-raised"), false);
  }
  assert.deepEqual(programs[0].graphicSpec.objects.colorLegendSymbols, programs[1].graphicSpec.objects.colorLegendSymbols);
});
