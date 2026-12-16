import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";
import { headerSpaceLacksWidth } from "../../../../src/materialization/facetHeaders.js";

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
  const snapshot = stateSnapshot(parent.graphicSpec);
  const edited = parent
    .fitCanvas()
    .encodeColor({ value: "#0f766e" })
    .editXAxisTitle({ text: "Product line" })
    .createReferenceLine({ y: 60 })
    .removeXAxis();
  assert.equal(edited.compositionSpec.children.length, 3);
  assertStateUnchanged(parent.graphicSpec, snapshot);
});

test("a unit with no room above its plot gains room for the facet headers", () => {
  // The Canvas is the whole figure: three 300-wide cells and their gaps.
  const fitted = unit().editCanvas({ width: 932, height: 262 }).fitCanvas();
  const top = fitted.materializationConfigs.canvas.margin.top;
  const parent = fitted.facet({ field: "region" });
  assert.equal(parent.compositionSpec.children.length, 3);
  // The unit keeps the margin it was fitted to and stands lower in the facet,
  // so every header has a line of clear space between it and the plot. The
  // lane is taken from the cells: the figure keeps the unit's height.
  assert.equal(cells(parent)[0].materializationConfigs.canvas.margin.top, top);
  const height = program => program.graphicSpec.objects.canvas.properties.height;
  assert.equal(height(parent), height(fitted));
  assert.ok(height(cells(parent)[0]) < height(fitted));
  const header = parent.graphicSpec.objects[`${parent.compositionSpec.id}-headers`].items[0].properties;
  const plotTop = height(parent) - height(cells(parent)[0]) + top;
  assert.ok(header.y + header.fontSize / 2 + header.fontSize <= plotTop + 1e-9);

  // A strict layout keeps the margin its author gave and reports the conflict.
  const strict = chart().createCanvas({ width: 300, height: 240, layout: "strict",
    margin: { top: 9, right: 20, bottom: 50, left: 60 } }).createData({ values: rows })
    .createBarPlot({ id: "main", x: "product", y: { field: "sales", aggregate: "sum" } });
  assert.throws(() => strict.facet({ field: "region" }), error => {
    assert.equal(getErrorDetails(error).reason, "facet-header-space");
    return true;
  });
});

test("an edit said to a composition of charts lands on every view, or on the one named", () => {
  const pair = hconcat({ programs: [unit(), unit()] });
  const [first, second] = pair.compositionSpec.children;
  const title = (program, id) => program.children[id].semanticSpec.guides.axis.x.title;
  const both = pair.editXAxisTitle({ text: "Product" });
  assert.deepEqual([title(both, first), title(both, second)], ["Product", "Product"]);
  const one = pair.editXAxisTitle({ target: { childPath: [first] }, text: "Product" });
  assert.equal(title(one, first), "Product");
  assert.equal(one.children[second], pair.children[second]);
});

// Headers wider than their panels need the panels wider, not taller: the
// figure grows sideways only, and a refusal for room above the plots is told
// apart from one for room beside the headers.
const headerRows = labels => labels.flatMap((facet, index) => [{ facet, x: index, y: index + 1 }, { facet, x: index + 1, y: index }]);
const headerUnit = (labels, canvas) => chart().createCanvas(canvas)
  .createData({ id: "rows", values: headerRows(labels) })
  .createScatterPlot({ id: "points", x: "x", y: "y", guides: false });
const headerMargin = { top: 54, right: 72, bottom: 76, left: 76 };

test("a facet whose headers are wider than its panels grows sideways, and keeps its height", () => {
  const labels = [1, 2, 3, 4, 5, 6].map(index => `Panel ${index} with a long header`);
  const unit = headerUnit(labels, { width: 420, height: 320, margin: headerMargin });
  const before = stateSnapshot(unit);
  const faceted = unit.facet({ field: "facet", columns: 3 });
  const canvas = faceted.graphicSpec.objects.canvas.properties;
  assert.ok(canvas.width > 420, `width ${canvas.width}`);
  assert.equal(canvas.height, 320);
  // Every header is drawn whole, inside the figure.
  const drawn = faceted.graphicSpec.objects["facet-headers"].items.map(item => item.properties);
  assert.deepEqual(drawn.map(properties => properties.text).sort(), labels);
  for (const properties of drawn) assert.ok(properties.x >= 0 && properties.x <= canvas.width, properties.text);
  // The same request again draws the same figure.
  assert.deepEqual(unit.facet({ field: "facet", columns: 3 }).graphicSpec.objects.canvas.properties, canvas);
  assertStateUnchanged(unit, before);
});

test("a strict facet short of room above its plots is refused for height, not for width", () => {
  const unit = headerUnit(["a", "b", "c", "d", "e", "f"], { layout: "strict", width: 420, height: 320, margin: { ...headerMargin, top: 4 } });
  let refusal;
  try { unit.facet({ field: "facet", columns: 3 }); } catch (error) { refusal = error; }
  assert.equal(getErrorDetails(refusal)?.reason, "facet-header-space");
  assert.equal(headerSpaceLacksWidth(refusal), false);
  assert.equal(headerSpaceLacksWidth(new Error("another refusal")), false);
});
