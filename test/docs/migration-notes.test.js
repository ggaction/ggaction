import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

// The 0.0.30 column and the "to keep" column of docs/migrating-to-0.0.30.md,
// run against this release. The 0.0.29 column was run against that release
// when the page was written.

const page = readFileSync(new URL("../../docs/migrating-to-0.0.30.md", import.meta.url), "utf8");
const rows = [
  { country: "JP", segment: "a", sales: 10, price: 3, units: 4 }, { country: "JP", segment: "b", sales: 30, price: 5, units: 2 },
  { country: "KR", segment: "a", sales: 20, price: 4, units: 7 }, { country: "KR", segment: "b", sales: 25, price: 6, units: 1 },
  { country: "US", segment: "a", sales: 15, price: 2, units: 3 }, { country: "US", segment: "b", sales: null, price: 7, units: 5 }];
const complete = rows.filter(row => row.sales !== null);
const start = (values = rows, canvas) => chart().createCanvas(canvas).createData({ values });
const bars = values => start(values).createBarPlot({ id: "bars", x: "country", y: { field: "sales", aggregate: "sum" } });
const size = program => { const { width, height } = program.graphicSpec.objects.canvas.properties; return `${width}x${height}`; };
const reason = call => { try { call(); } catch (error) { return getErrorDetails(error)?.reason; } return "accepted"; };

test("the migration page is linked from the changelog and the manifest", () => {
  assert.match(readFileSync(new URL("../../CHANGELOG.md", import.meta.url), "utf8"), /migrating-to-0\.0\.30/);
  assert.match(readFileSync(new URL("../../docs/_data/pages.yml", import.meta.url), "utf8"), /url: \/migrating-to-0\.0\.30\//);
});

test("calls whose result changes behave as the 0.0.30 column says, and the fixes run", () => {
  assert.equal(reason(() => bars(complete).editXAxisLabels({ rotation: 45 })), "rotation-unit");
  assert.equal(bars(complete).editXAxisLabels({ rotation: { value: 45, unit: "degrees" } }).trace.children.at(-1).op, "editXAxisLabels");
  const faceted = start(rows, { width: 300, height: 200 }).createScatterPlot({ x: "price", y: "units" }).facet({ field: "segment" });
  assert.equal(size(faceted), "300x200");
  assert.equal(size(faceted.editCanvas({ width: 300, height: 200, target: { childPath: [], facetSource: true } })), "616x200");
  const labelled = bars(complete).createMarkLabels();
  assert.equal(labelled.encodeColor({ value: "#dc2626" }).graphicSpec.objects.bars.items[0].properties.fill, "#dc2626");
  const textFill = labelled.editTextMark({ fill: "#dc2626" });
  assert.notEqual(textFill.graphicSpec.objects.bars.items[0].properties.fill, "#dc2626");
  const two = start(complete).createScatterPlot({ id: "a", x: "price", y: "units" }).createScatterPlot({ id: "b", x: "price", y: "sales" });
  assert.equal(reason(() => two.removeMark()), "ambiguous-target");
  assert.deepEqual(two.removeMark({ target: "b" }).semanticSpec.layers.map(layer => layer.id), ["a"]);
  const points = start().createScatterPlot({ id: "pts", x: "price", y: "units" });
  assert.equal(points.encodeColor({ field: "units" }).semanticSpec.layers[0].encoding.color.fieldType, "quantitative");
  assert.equal(points.encodeColor({ field: "units", fieldType: "nominal" }).semanticSpec.layers[0].encoding.color.fieldType, "nominal");
  const guides = program => Object.keys(program.graphicSpec.objects).filter(id => /Axis|Grid/.test(id)).length;
  const box = { x: { field: "country", fieldType: "nominal" }, y: { field: "sales" } };
  assert.ok(guides(start(complete).createBoxPlot(box)) > 0);
  assert.equal(guides(start(complete).createBoxPlot({ ...box, guides: false })), 0);
  const label = options => {
    const program = start([{ k: "a", v: 1 }, { k: "a", v: 2 }, { k: "a", v: 2 }])
      .createBarPlot({ id: "b", x: "k", y: { field: "v", aggregate: "mean" } }).createMarkLabels(options);
    return program.graphicSpec.objects["b-labels"].items[0].properties.text;
  };
  assert.equal(label(), "1.667");
  assert.equal(label({ format: ".6f" }), "1.666667");
  assert.equal(reason(() => start().createBarPlot({ x: "country", y: "nope" })), "field-unavailable");
  const program = bars(complete);
  assert.equal(describeAction(program, { action: "editTitle", options: { text: "T" } }).applicability, "supported");
  assert.equal(describeAction(program, { action: "editTitle", options: { text: "T" }, execute: false }).applicability, "unverified");
});

test("calls that used to be refused draw, and the stated way back refuses", () => {
  assert.equal(size(start(complete, { width: 200, height: 150 }).createBarPlot({ x: "country", y: { field: "sales", aggregate: "sum" } })
    .editTitle({ text: "A long title for a small chart that will not fit" })), "300x225");
  assert.equal(size(bars.call(null, complete).editCanvas({ width: 120, height: 90 })) !== "120x90", true);
  assert.notEqual(reason(() => start(complete, { width: 120, height: 90, layout: "strict" })
    .createBarPlot({ x: "country", y: { field: "sales", aggregate: "sum" } })), "accepted");
  assert.equal(start().createScatterPlot({ id: "pts", x: "price", y: "sales" }).graphicSpec.objects.pts.items.length, 5);
  assert.notEqual(reason(() => start().createScatterPlot({ id: "pts", x: "price", y: "sales", missing: "error" })), "accepted");
  const filtered = start().createScatterPlot({ id: "pts", x: "price", y: "units" }).filterMarks({ field: "price", op: "gt", value: 2 });
  assert.equal(filtered.filterMarks({ field: "price", op: "gt", value: 5 }).graphicSpec.objects.pts.items.length, 2);
  assert.equal(filtered.filterMarks({ field: "price", op: "lt", value: 6, mode: "compose" }).graphicSpec.objects.pts.items.length, 3);
  const titled = start(complete).createScatterPlot({ x: "price", y: "units" }).createTitle({ text: "A" }).createTitle({ text: "B" });
  assert.equal(titled.graphicSpec.objects.chartTitle.properties?.text ?? titled.graphicSpec.objects.chartTitle.items?.[0]?.properties.text, "B");
  const revised = start(complete).createScatterPlot({ x: "price", y: "units" }).reviseData({ values: complete.slice(0, 3) })
    .reviseData({ values: complete.slice(0, 2) });
  assert.match(page, /`sales`, `sales2`, `sales3`/);
  assert.equal(revised.semanticSpec.datasets.length >= 1, true);
});
