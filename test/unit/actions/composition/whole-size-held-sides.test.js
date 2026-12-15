import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat, vconcat } from "ggaction";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { resolveGraphicBounds } from "../../../../src/layout/canvas.js";
import { assertClose } from "../../../support/numeric-assertions.js";

// The Canvas size of a facet, grid, repeat or concatenation is the whole
// figure. When it cannot hold its views on one side, only that side grows,
// by the least that draws them, and the side the figure can hold stays as
// asked. The settled size depends only on what is asked and what is drawn.

const FIELDS = ["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7"];
const rows = groups => Array.from({ length: groups }, (_, g) => Array.from({ length: 6 }, (_, i) => ({
  group: `g${g}`, band: g % 2 === 0 ? "even" : "odd", category: `k${i % 3}`, value: i + 1,
  ...Object.fromEntries(FIELDS.map((field, f) => [field, (i * (f + 3) + g) % 11]))
}))).flat();

function unit(canvas, groups, { decorated }) {
  let program = chart().createCanvas(canvas).createData({ id: "d", values: rows(groups) })
    .createPointMark({ id: "points" })
    .encodeX({ target: "points", field: "value" })
    .encodeY({ target: "points", field: "m0" });
  if (decorated) program = program.encodeColor({ target: "points", field: "category" });
  program = program.createGuides({ legend: decorated ? {} : false });
  return decorated ? program.createTitle({ text: "Whole figure" }) : program;
}

const views = (count, options) => Array.from({ length: count }, (_, index) =>
  ({ id: `view${index}`, program: unit({}, 2, { decorated: false, ...options }) }));

// Each kind builds the figure asked for `canvas` from `count` views laid out
// along `along` ("rows": one column of rows; "columns": one row of columns).
const KINDS = {
  facet: (canvas, count, along, options) => unit(canvas, count, options)
    .facet({ field: "group", columns: along === "rows" ? 1 : count }),
  facetGrid: (canvas, count, along, options) => unit(canvas, count, options).facetGrid(along === "rows"
    ? { rows: { field: "group" }, columns: { field: "band" } }
    : { rows: { field: "band" }, columns: { field: "group" } }),
  repeat: (canvas, count, along, options) => unit(canvas, 2, options)
    .repeatCharts({ channel: "y", fields: FIELDS.slice(0, count), columns: along === "rows" ? 1 : count }),
  hconcat: (canvas, count, along, options) => decorate(hconcat({ id: "views", programs: views(count, options) }), options)
    .editCanvas(canvas),
  vconcat: (canvas, count, along, options) => decorate(vconcat({ id: "views", programs: views(count, options) }), options)
    .editCanvas(canvas)
};
const decorate = (composition, { decorated }) => decorated ? composition.createTitle({ text: "Whole figure" }) : composition;

// The direction a concatenation runs in is its own: it is tried in that one.
const runs = { hconcat: "columns", vconcat: "rows" };

const SIDES = ["width", "height"];
const sizeOf = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const same = (actual, expected, message) => {
  for (const side of SIDES) assertClose(actual[side], expected[side], { tolerance: 0.5, message: `${message}: ${actual.width}x${actual.height}, expected ${expected.width}x${expected.height}` });
};
const leaves = program => program.compositionSpec === undefined ? [program]
  : program.compositionSpec.children.flatMap(id => leaves(program.children[id]));

// Asked sizes: one the views fit, one too short for six rows and one too
// narrow for six columns. `checks` are the requests made of each settled
// figure after the first two (the held side, and the grown side asked for
// three pixels less):
//   again    the asked size said again
//   exact    the grown side asked for the size it settled at, one pixel less, and more
//   inverse  another size and back
//   title    a title added and removed (or removed and added)
//   rebuild  the same figure built at another size, then asked for this one
const FITS = { name: "a size that holds its views", count: 2, canvas: { width: 700, height: 420 }, grows: [] };
const SHORT = { name: "six rows in a short figure", along: "rows", count: 6, canvas: { width: 700, height: 240 }, grows: ["height"] };
const NARROW = { name: "six columns in a narrow figure", along: "columns", count: 6, canvas: { width: 260, height: 400 }, grows: ["width"] };
const ALL = ["again", "exact", "inverse", "title", "rebuild"];
const TABLE = [
  { kind: "facet", ...FITS, checks: ["again"] },
  { kind: "facet", ...SHORT, checks: ["again", "exact", "rebuild"] },
  { kind: "facet", ...SHORT, decorated: true, checks: ["inverse", "title"] },
  { kind: "facet", ...NARROW, checks: ["again", "rebuild"] },
  { kind: "facet", ...NARROW, decorated: true, checks: ["inverse"] },
  { kind: "facetGrid", ...FITS, decorated: true, checks: ["again"] },
  { kind: "facetGrid", ...SHORT, checks: ["again", "rebuild"] },
  { kind: "facetGrid", ...SHORT, decorated: true, checks: ["inverse"] },
  // A grid of narrow columns without a legend gains its header room by fixed
  // steps, so its width is not the least; with one it is.
  { kind: "facetGrid", ...NARROW, decorated: true, checks: ["again"] },
  { kind: "repeat", ...FITS, checks: ["again"] },
  { kind: "repeat", ...SHORT, checks: ["again", "rebuild"] },
  { kind: "repeat", ...SHORT, decorated: true, checks: [] },
  { kind: "repeat", ...NARROW, checks: ["inverse"] },
  { kind: "hconcat", ...FITS, checks: ALL },
  { kind: "hconcat", ...NARROW, checks: ALL },
  { kind: "hconcat", ...NARROW, decorated: true, checks: ALL },
  { kind: "hconcat", ...NARROW, count: 8, canvas: { width: 300, height: 700 }, name: "eight columns in a narrow, tall figure", checks: ALL },
  { kind: "vconcat", ...FITS, checks: ALL },
  { kind: "vconcat", ...SHORT, checks: ALL },
  { kind: "vconcat", ...SHORT, decorated: true, checks: ALL },
  { kind: "vconcat", ...SHORT, count: 8, canvas: { width: 400, height: 300 }, name: "eight rows in a short, narrow figure", checks: ALL }
];

for (const { kind, name, along, count, canvas, grows, decorated = false, checks } of TABLE) {
  const build = KINDS[kind], direction = along ?? runs[kind] ?? "columns";
  const label = `${kind}, ${name}${decorated ? ", with a title and a legend" : ""}`;
  test(`the figure grows only on the side its views are short on: ${label}`, () => {
    const figure = build(canvas, count, direction, { decorated });
    const settled = sizeOf(figure);
    // Every side that can be held is the asked size; the other grew.
    for (const side of SIDES) {
      if (grows.includes(side)) assert.ok(settled[side] > canvas[side] + 0.5, `${side} grew: ${settled[side]}`);
      else assertClose(settled[side], canvas[side], { tolerance: 0.5, message: `${side} is held at ${canvas[side]}: ${settled.width}x${settled.height}` });
    }
    // Every view keeps a plot it can be drawn in.
    for (const leaf of leaves(figure)) {
      const plot = resolveGraphicBounds(leaf);
      assert.ok(plot.width > 0 && plot.height > 0, `plot ${plot.width}x${plot.height}`);
    }
    for (const side of grows) {
      // The side that grew is the least that draws the views: asked for a
      // few pixels less it is the same figure again.
      same(sizeOf(figure.editCanvas({ [side]: settled[side] - 3 })), settled, `asked for three pixels less ${side}`);
      if (!checks.includes("exact")) continue;
      same(sizeOf(figure.editCanvas({ [side]: settled[side] })), settled, `asked for the ${side} it settled at`);
      same(sizeOf(figure.editCanvas({ [side]: settled[side] - 1 })), settled, `asked for one pixel less ${side}`);
      // More than it needs is held as asked.
      const roomy = { ...settled, [side]: settled[side] + 40 };
      same(sizeOf(figure.editCanvas({ [side]: roomy[side] })), roomy, `asked for more ${side}`);
    }
    if (checks.includes("again")) same(sizeOf(figure.editCanvas(canvas)), settled, "the asked size said again");
    // An edit and its inverse come back to the same size.
    const other = { width: canvas.width + 180, height: canvas.height + 160 };
    if (checks.includes("inverse")) {
      same(sizeOf(figure.editCanvas(other).editCanvas(canvas)), settled, "another size and back");
    }
    if (checks.includes("title")) {
      const titled = figure.semanticSpec.title.text === undefined
        ? figure.createTitle({ text: "A passing title" }).removeTitle()
        : figure.removeTitle().createTitle({ text: "Whole figure" });
      same(sizeOf(titled), settled, "a title edited and edited back");
    }
    // Another order of the same requests builds the same figure.
    if (checks.includes("rebuild")) {
      same(sizeOf(build(other, count, direction, { decorated }).editCanvas(canvas)), settled,
        "built at another size, then asked for this one");
    }
  });
}

test("the least side a single-side search finds is the side the figure settles at", () => {
  // Four rows asked for 700 × 160: the width is held, so only heights are
  // searched. The least height the figure can be asked for and have is the
  // height it settled at when asked for less.
  const build = height => KINDS.facet({ width: 700, height }, 4, "rows", { decorated: false });
  const settled = sizeOf(build(160));
  assert.equal(settled.width, 700);
  assert.ok(settled.height > 160);
  let fails = settled.height - 8, holds = settled.height + 8;
  assert.deepEqual(sizeOf(build(holds)), { width: 700, height: holds });
  assert.deepEqual(sizeOf(build(fails)), settled);
  while (holds - fails > 1) {
    const middle = Math.floor((fails + holds) / 2);
    if (sizeOf(build(middle)).height === middle) holds = middle;
    else fails = middle;
  }
  assert.equal(settled.height, holds);
  // A height far under it is the same figure.
  assert.deepEqual(sizeOf(build(60)), settled);
});

test("a row-column grid shares the whole size among every row and column it has", () => {
  // Three groups in two bands: three rows and two columns, of which only
  // three combinations hold a cell. The rows share the height three ways.
  const grid = unit({ width: 700, height: 420 }, 3, { decorated: false })
    .facetGrid({ rows: { field: "group" }, columns: { field: "band" } });
  assert.deepEqual(sizeOf(grid), { width: 700, height: 420 });
  assert.deepEqual(sizeOf(grid.editCanvas({ height: 600 })), { width: 700, height: 600 });
  assert.deepEqual(sizeOf(grid.editCanvas({ height: 600 }).editCanvas({ height: 420 })), { width: 700, height: 420 });
});

test("a view that cannot give more leaves the rest of a concatenation to the other views", () => {
  // The first view carries long category labels and needs more width than an
  // even share; the two others give up the difference and the figure is held.
  const wide = chart().createCanvas({}).createData({ id: "d", values: rows(2).map(row =>
    ({ ...row, category: `A category with a long name ${row.category}` })) })
    .createPointMark({ id: "points" }).encodeX({ target: "points", field: "value" })
    .encodeY({ target: "points", field: "category", fieldType: "nominal" }).createGuides({ legend: false });
  const others = views(2, {});
  const figure = hconcat({ id: "views", programs: [{ id: "wide", program: wide }, ...others] });
  const narrow = sizeOf(figure.editCanvas({ width: 20, height: 400 }));
  const asked = { width: narrow.width + 60, height: 400 };
  assert.deepEqual(sizeOf(figure.editCanvas(asked)), asked);
  assert.deepEqual(sizeOf(figure.editCanvas({ width: narrow.width - 3, height: 400 })), narrow);
});

test("a strict view keeps its refusals when a share cannot hold it", () => {
  const strict = chart().createCanvas({ width: 700, height: 240, layout: "strict" })
    .createData({ id: "d", values: rows(6) }).createPointMark({ id: "points" })
    .encodeX({ target: "points", field: "value" }).encodeY({ target: "points", field: "m0" })
    .createGuides({ legend: false });
  const faceted = strict.facet({ field: "group", columns: 1 });
  // An exact layout never adopts a measured one: every cell keeps the margins
  // its author gave and no plot yields, so the cells stay at the closest
  // share they accept.
  for (const leaf of leaves(faceted)) {
    assert.equal(leaf.materializationConfigs.canvas.layout, "strict");
    assert.equal(leaf.materializationConfigs.canvas.adoptedLayout, undefined);
    assert.deepEqual(resolveGraphicBounds(leaf), resolveGraphicBounds(leaves(faceted)[0]));
  }
  assert.deepEqual(sizeOf(faceted), { width: 700, height: 1200 });
  // A size the author states that the cells refuse is refused as they refuse it.
  assert.throws(() => faceted.editCanvas({ height: 100 }), /Canvas vertical margins must be smaller than height\./);
  assert.throws(() => faceted.editCanvas({ height: 900 }), error =>
    /The y-axis labels overlap each other\./.test(error.message) && getErrorDetails(error).reason === "label-overlap");
});
