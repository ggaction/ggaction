import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat, vconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A composition is several charts drawn together. A request appended to it,
// with no view named, is said to each view and lands where it is accepted:
// the author does not go back to the code that built the views.

const countries = ["JP", "KR", "US"];
const segments = ["a", "b"];
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: countries[index % 3], segment: segments[index % 2],
  sales: 10 + (index * 7) % 23, cost: 5 + (index * 3) % 11
}));
const base = () => chart().createCanvas({ width: 360, height: 260 }).createData({ id: "raw", values: rows });
const bars = () => base().createBarPlot({ id: "bars", x: "country", y: { field: "sales", aggregate: "sum" } });
const points = () => base().createScatterPlot({ id: "points", x: "sales", y: "cost" });
const pair = () => hconcat({ id: "pair", programs: [{ id: "left", program: bars() }, { id: "right", program: points() }] });
const encoding = (program, view, layer) => program.children[view].semanticSpec.layers.find(item => item.id === layer).encoding;
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return [width, height];
};

test("a request that names a mark edits the view that holds it", () => {
  const composition = pair();
  const edited = composition.encodeColor({ target: "bars", field: "country" });
  assert.equal(encoding(edited, "left", "bars").color.field, "country");
  assert.equal(edited.children.right, composition.children.right);
  // The original composition is untouched.
  assert.equal(encoding(composition, "left", "bars").color?.field, undefined);
  // What was recorded is the explicit form, so a replay does not infer again.
  const recorded = edited.trace.children.at(-1);
  assert.equal(recorded.op, "encodeColor");
  assert.equal(recorded.args.target.id, "bars");
});

test("a request only one kind of view takes edits that view", () => {
  const composition = pair();
  const edited = composition.editBarMark({ fill: "crimson" });
  assert.deepEqual([...new Set(edited.children.left.graphicSpec.objects.bars.items.map(item => item.properties.fill))], ["crimson"]);
  assert.equal(edited.children.right, composition.children.right);
  const switched = composition.switchMark({ to: "point" });
  assert.equal(switched.children.left.semanticSpec.layers.find(layer => layer.id === "bars").mark.type, "point");
  const mean = composition.editPlot({ aggregate: "mean" });
  assert.equal(encoding(mean, "left", "bars").y.aggregate, "mean");
  assert.equal(mean.children.right, composition.children.right);
});

test("a request every view takes edits every view", () => {
  const composition = pair();
  const coloured = composition.encodeColor({ field: "segment" });
  assert.equal(encoding(coloured, "left", "bars").color.field, "segment");
  assert.equal(encoding(coloured, "right", "points").color.field, "segment");
  const bare = composition.removeGrid();
  for (const view of ["left", "right"]) assert.deepEqual(Object.keys(bare.children[view].guideConfigs.grid ?? {}), []);
  const titled = composition.editXAxisTitle({ text: "Shared" });
  for (const view of ["left", "right"]) assert.equal(titled.children[view].semanticSpec.guides.axis.x.title, "Shared");
  const fitted = composition.fitCanvas();
  for (const view of ["left", "right"]) assert.notEqual(fitted.children[view].materializationConfigs.fitting, undefined);
});

test("legend edits and data revisions follow the same rule", () => {
  const coloured = pair().encodeColor({ field: "segment" });
  const below = coloured.editLegend({ position: "bottom" });
  for (const view of ["left", "right"]) assert.equal(below.children[view].guideConfigs.legend.color.position, "bottom");
  const gone = coloured.removeLegend();
  for (const view of ["left", "right"]) assert.deepEqual(Object.keys(gone.children[view].guideConfigs.legend ?? {}), []);
  const fewer = pair().reviseData({ values: rows.slice(0, 12) });
  for (const view of ["left", "right"]) {
    const revised = fewer.children[view].semanticSpec.datasets.find(dataset => dataset.id === "raw2");
    assert.equal(revised.values.length, 12);
  }
});

test("the views of a nested composition and a facet inside it are found", () => {
  const faceted = points().facet({ field: "country" });
  const outer = vconcat({ id: "outer", programs: [{ id: "top", program: pair() }, { id: "bottom", program: faceted }] });
  const edited = outer.editPointMark({ fill: "teal" });
  const fills = program => [...new Set(program.graphicSpec.objects.points.items.map(item => item.properties.fill))];
  assert.deepEqual(fills(edited.children.top.children.right), ["teal"]);
  for (const cell of Object.values(edited.children.bottom.children)) assert.deepEqual(fills(cell), ["teal"]);
  assert.equal(edited.children.top.children.left, outer.children.top.children.left);
  assert.equal(edited.children.bottom.compositionSpec.type, "facet");
});

test("a request no view takes says why, once when the views agree and per view when they differ", () => {
  const composition = pair();
  assert.throws(() => composition.encodeColor({ target: "nope", field: "country" }), error => {
    assert.match(error.message, /^Unknown color mark target "nope"\./);
    // Each view offers its own marks.
    assert.deepEqual(getErrorDetails(error).candidates, ["bars", "points"]);
    return true;
  });
  assert.throws(() => composition.editBarMark({ fil: "red" }), error => error.message === 'Unknown editBarMark option "fil".');
  assert.throws(() => composition.createReferenceLine({ x: "ZZ" }), error => {
    assert.match(error.message, /^createReferenceLine is not available on a composition ChartProgram: no view accepts it\. left: .+ right: .+/);
    assert.deepEqual(getErrorDetails(error).candidates, ["left", "right"]);
    assert.equal(getErrorDetails(error).reason, "composition");
    assert.equal(getErrorDetails(error).code, "incompatible-resource");
    return true;
  });
});

test("the Canvas of a composition is the composed one: its size is shared out among the views", () => {
  const composition = pair();
  const resized = composition.editCanvas({ width: 900, height: 400 });
  assert.deepEqual(size(resized), [900, 400]);
  // The views keep the proportions they had along the composition and share its height.
  assert.deepEqual(size(resized.children.left), size(resized.children.right));
  assert.equal(size(resized.children.left)[1], 400);
  // The same request again changes nothing more.
  assert.deepEqual(size(resized.editCanvas({ width: 900, height: 400 })), [900, 400]);
  // One side asked leaves the other as it was.
  assert.deepEqual(size(composition.editCanvas({ width: 900 })), [900, size(composition)[1]]);
  assert.deepEqual(size(composition.editCanvas({ height: 500 })), [size(composition)[0], 500]);
  // A second request to create the Canvas revises the one there is.
  assert.deepEqual(size(composition.createCanvas({ width: 800, height: 300 })), [800, 300]);
  // Everything else asked of the Canvas is asked of each view.
  const tinted = composition.editCanvas({ background: "#fafafa" });
  assert.equal(tinted.graphicSpec.objects.canvas.properties.background, "#fafafa");
  for (const view of ["left", "right"]) assert.equal(tinted.children[view].graphicSpec.objects.canvas.properties.background, "#fafafa");
  assert.throws(() => composition.editCanvas({ nope: 1 }), /Unknown editCanvas option "nope"\./);
});

test("unequal views keep their proportions, and a nested composition shares its part", () => {
  const wide = base().editCanvas({ width: 480, height: 200 }).createBarPlot({ id: "bars", x: "country", y: { field: "sales", aggregate: "sum" } });
  const narrow = base().editCanvas({ width: 240, height: 200 }).createScatterPlot({ id: "points", x: "sales", y: "cost" });
  const row = hconcat({ id: "row", gap: 0, programs: [{ id: "wide", program: wide }, { id: "narrow", program: narrow }] });
  const resized = row.editCanvas({ width: 900 });
  assert.equal(size(resized)[0], 900);
  assert.equal(Math.round(size(resized.children.wide)[0] / size(resized.children.narrow)[0]), 2);
  const outer = vconcat({ id: "outer", programs: [{ id: "top", program: row }, { id: "bottom", program: bars() }] });
  const square = outer.editCanvas({ width: 600, height: 600 });
  assert.deepEqual(size(square), [600, 600]);
  assert.equal(size(square.children.top)[0], 600);
});

test("a facet shares the size among its columns and rows", () => {
  const faceted = points().facet({ field: "country" });
  const resized = faceted.editCanvas({ width: 700, height: 300 });
  assert.deepEqual(size(resized), [700, 300]);
  const widths = new Set(Object.values(resized.children).map(cell => size(cell)[0]));
  assert.equal(widths.size, 1);
  const wrapped = points().facet({ field: "country", columns: 2 }).editCanvas({ width: 500, height: 420 });
  assert.deepEqual(size(wrapped), [500, 420]);
  // Naming the unit still sizes the unit.
  const unit = faceted.editCanvas({ target: { childPath: [], facetSource: true }, width: 200 });
  assert.equal(size(Object.values(unit.children)[0])[0], 200);
  assert.ok(size(unit)[0] > 600);
});

test("a size the views cannot be drawn in gives the nearest Canvas that draws them", () => {
  const small = pair().editCanvas({ width: 200, height: 120 });
  const [width, height] = size(small);
  assert.ok(width >= 200 && height >= 120);
  assert.ok(width < size(pair())[0]);
});
