import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A facet is one unit drawn several times. An edit appended to the facet is
// an edit of that unit: the author does not go back to the code before it.

const rows = ["North", "South", "East"].flatMap((region, r) =>
  ["A", "B", "C", "D"].flatMap((product, p) =>
    [2023, 2024].map((year, y) => ({ region, product, year, sales: 20 + r * 7 + p * 5 + y * 3 }))));
const unit = () => chart().createCanvas({ width: 300, height: 240 }).createData({ values: rows })
  .createBarPlot({ id: "main", x: "product", y: { field: "sales", aggregate: "sum" } });
const faceted = () => unit().facet({ field: "region" });
const cells = program => program.compositionSpec.children.map(id => program.children[id]);
const fills = child => child.graphicSpec.objects.main.items.map(item => item.properties.fill);

test("a unit edit appended to a facet edits every cell", () => {
  const parent = faceted();
  const edited = parent.encodeColor({ value: "#0f766e" });
  assert.equal(edited.compositionSpec.type, "facet");
  assert.deepEqual(edited.compositionSpec.children, parent.compositionSpec.children);
  for (const child of cells(edited)) assert.deepEqual([...new Set(fills(child))], ["#0f766e"]);
  for (const child of cells(parent)) assert.notDeepEqual([...new Set(fills(child))], ["#0f766e"]);
  assert.equal(edited.trace.children.at(-1).op, "editFacetSource");
});

test("the appended edit equals the same edit written before the facet", () => {
  const steps = [
    program => program.editXAxisTitle({ text: "Product line" }),
    program => program.orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" }),
    program => program.createMarkLabels(),
    program => program.editYAxisLabels({ fontSize: 13 })
  ];
  for (const step of steps) {
    const after = step(faceted());
    const before = step(unit()).facet({ field: "region" });
    assert.deepEqual(
      cells(after).map(child => Object.keys(child.graphicSpec.objects).sort()),
      cells(before).map(child => Object.keys(child.graphicSpec.objects).sort())
    );
    assert.deepEqual(
      cells(after).map(child => child.graphicSpec.objects.main.items.map(item => item.properties)),
      cells(before).map(child => child.graphicSpec.objects.main.items.map(item => item.properties))
    );
  }
});

test("appended edits compose and leave the earlier facet unchanged", () => {
  const parent = faceted();
  const snapshot = JSON.stringify(parent.graphicSpec);
  const edited = parent
    .fitCanvas()
    .encodeColor({ value: "#0f766e" })
    .editXAxisTitle({ text: "Product line" })
    .createReferenceLine({ y: 60 })
    .removeXAxis();
  assert.equal(edited.compositionSpec.children.length, 3);
  assert.equal(JSON.stringify(parent.graphicSpec), snapshot);
});

test("a unit with no room above its plot gains room for the facet headers", () => {
  const fitted = unit().fitCanvas();
  const top = fitted.materializationConfigs.canvas.margin.top;
  const parent = fitted.facet({ field: "region" });
  assert.equal(parent.compositionSpec.children.length, 3);
  assert.ok(cells(parent)[0].materializationConfigs.canvas.margin.top > top);

  // A strict layout keeps the margin its author gave and reports the conflict.
  const strict = chart().createCanvas({ width: 300, height: 240, layout: "strict",
    margin: { top: 9, right: 20, bottom: 50, left: 60 } }).createData({ values: rows })
    .createBarPlot({ id: "main", x: "product", y: { field: "sales", aggregate: "sum" } });
  assert.throws(() => strict.facet({ field: "region" }), error => {
    assert.equal(getErrorDetails(error).reason, "facet-header-space");
    return true;
  });
});

test("a composition of different charts asks which child an edit is for", () => {
  const pair = hconcat({ programs: [unit(), unit()] });
  assert.throws(() => pair.editXAxisTitle({ text: "Product" }), error => {
    assert.match(error.message, /is not available on a composition ChartProgram\. Name the view it edits: target: \{ childPath: \["/);
    assert.deepEqual(getErrorDetails(error).candidates, pair.compositionSpec.children);
    assert.equal(getErrorDetails(error).reason, "composition");
    return true;
  });
  const [first] = pair.compositionSpec.children;
  const edited = pair.editXAxisTitle({ target: { childPath: [first] }, text: "Product" });
  assert.equal(edited.compositionSpec.children.length, 2);
});
