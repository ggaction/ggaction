import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat, vconcat } from "ggaction";
import { assertClose } from "../../../support/numeric-assertions.js";

// A title is part of the whole figure. Adding it, or moving it along its
// side, never takes a figure under the size asked of it and never changes the
// side the title does not reach past: the views share the asked size, and a
// title that still reaches past them adds only what it passes them by.

const sizeOf = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const cellsOf = program => program.compositionSpec.children.map(id => sizeOf(program.children[id]));
const titleLines = program => {
  const title = program.graphicSpec.objects.chartTitle;
  return (title.items ?? [title]).map(item => item.properties.text);
};

const compact = () => chart().createCanvas({ width: 200, height: 140, margin: { left: 80, right: 20, top: 20, bottom: 20 } })
  .createData({ values: [{ group: "A", x: 1, y: 1 }, { group: "B", x: 2, y: 2 }] })
  .createScatterPlot({ x: "x", y: "y", guides: false })
  .facet({ field: "group", spacing: "plot", gap: 5 });

test("a title added to a plot-spaced facet leaves the figure at the asked size", () => {
  const facet = compact(), titled = facet.createTitle({ text: "Panel groups" });
  assert.deepEqual(sizeOf(facet), { width: 200, height: 140 });
  // The title wraps to the room the figure has, and the cells give up the
  // height of its two lines; nothing is asked of the width.
  assert.deepEqual(titleLines(titled), ["Panel", "groups"]);
  assert.deepEqual(sizeOf(titled), { width: 200, height: 140 });
  assert.equal(titled.materializationConfigs.canvas.settledSize, undefined);
  assert.equal(cellsOf(titled)[0].width, cellsOf(facet)[0].width);
  assert.ok(cellsOf(titled)[0].height < cellsOf(facet)[0].height);
  assert.deepEqual(sizeOf(titled.removeTitle()), { width: 200, height: 140 });
});

test("moving a title along its side keeps the asked size while the title stays inside the figure", () => {
  const titled = compact().createTitle({ text: "Panel groups" });
  for (const alongOffset of [-10, 10, 20, -100]) {
    assert.deepEqual(sizeOf(titled.editTitle({ alongOffset })), { width: 200, height: 140 }, `alongOffset ${alongOffset}`);
  }
});

test("a title moved past the views adds only what it passes them by", () => {
  const titled = compact().createTitle({ text: "Panel groups" });
  const moved = titled.editTitle({ alongOffset: 100 });
  // The views still share the asked size: the cells are the ones the figure
  // had before the title moved, and the height is not touched.
  assert.deepEqual(cellsOf(moved), cellsOf(titled));
  assert.equal(sizeOf(moved).height, 140);
  assert.ok(sizeOf(moved).width > 200 && sizeOf(moved).width < 200 + 100);
  assert.deepEqual(moved.materializationConfigs.canvas.requestedSize, { width: 200, height: 140 });
  assert.deepEqual(moved.materializationConfigs.canvas.settledSize, sizeOf(moved));
  // Farther along the figure holds the title too, at the asked size or over
  // it and never wider than the title moved by; the height is not touched.
  for (const alongOffset of [150, 400, 10000]) {
    const farther = sizeOf(titled.editTitle({ alongOffset }));
    assert.ok(farther.width >= 200 && farther.width <= sizeOf(moved).width + alongOffset - 100, `alongOffset ${alongOffset}: width ${farther.width}`);
    assert.equal(farther.height, 140, `alongOffset ${alongOffset}`);
  }
  assert.ok(sizeOf(titled.editTitle({ alongOffset: 10000 })).width > 10000);
});

test("a title moved and moved back, or made where it ends, draws the same figure", () => {
  const titled = compact().createTitle({ text: "Panel groups" });
  const back = titled.editTitle({ alongOffset: 100 }).editTitle({ alongOffset: 0 });
  assert.deepEqual(back.graphicSpec, titled.graphicSpec);
  const made = compact().createTitle({ text: "Panel groups", alongOffset: 100 });
  assert.deepEqual(sizeOf(made), sizeOf(titled.editTitle({ alongOffset: 100 })));
  assert.deepEqual(sizeOf(titled.editTitle({ alongOffset: 100 }).editCanvas({ width: 200, height: 140 })),
    sizeOf(titled.editTitle({ alongOffset: 100 })));
});

test("views that ask for an exact layout keep the refusal of a title moved past the Canvas", () => {
  const strict = compact().createTitle({ text: "Panel groups" }).editCanvas({ layout: "strict" });
  assert.throws(() => strict.editTitle({ alongOffset: 10000 }), /Composition title places text outside the Canvas\./);
});

// Every composer, asked for 520 × 300.
const ASKED = { width: 520, height: 300 };
const rows = groups => Array.from({ length: groups }, (_, g) => Array.from({ length: 6 }, (_, i) =>
  ({ group: `g${g}`, band: g % 2 === 0 ? "even" : "odd", x: i + 1, y: (i * 3 + g) % 11, y2: (i * 5 + g) % 7 }))).flat();
const unit = (canvas, groups) => chart().createCanvas(canvas).createData({ id: "d", values: rows(groups) })
  .createPointMark({ id: "points" }).encodeX({ target: "points", field: "x" }).encodeY({ target: "points", field: "y" })
  .createGuides({ legend: false });
const views = count => Array.from({ length: count }, (_, index) => ({ id: `view${index}`, program: unit({}, 2) }));
const KINDS = {
  facet: () => unit(ASKED, 3).facet({ field: "group" }),
  "plot-spaced facet": () => unit(ASKED, 3).facet({ field: "group", spacing: "plot", gap: 12 }),
  facetGrid: () => unit(ASKED, 4).facetGrid({ rows: { field: "band" }, columns: { field: "group" } }),
  repeatCharts: () => unit(ASKED, 2).repeatCharts({ channel: "y", fields: ["y", "y2"] }),
  hconcat: () => hconcat({ id: "views", programs: views(3) }).editCanvas(ASKED),
  vconcat: () => vconcat({ id: "views", programs: views(2) }).editCanvas(ASKED)
};
const LONG = "A figure title that is long enough to need more than one line of text";
// `grows`: the sides the title reaches past the views on; the other side is
// the asked one. An empty list is a title the figure holds at the asked size.
const EDITS = [
  { name: "a title", grows: [], edit: figure => figure.createTitle({ text: "Panel groups" }) },
  { name: "a long title and subtitle", grows: [], edit: figure => figure.createTitle({ text: "Panel groups", subtitle: LONG }) },
  { name: "a title moved a little", grows: [], edit: figure => figure.createTitle({ text: "Panel groups" }).editTitle({ alongOffset: 60 }) },
  { name: "a title moved a little back", grows: [], edit: figure => figure.createTitle({ text: "Panel groups" }).editTitle({ alongOffset: -60 }) },
  { name: "a title moved past the views", grows: ["width"],
    edit: figure => figure.createTitle({ text: "Panel groups" }).editTitle({ alongOffset: 500 }) },
  { name: "a centred title wider than the views", grows: ["width"],
    edit: figure => figure.createTitle({ text: LONG, align: "center", maxWidth: 700 }) },
  { name: "a title moved out and back", grows: [],
    edit: figure => figure.createTitle({ text: "Panel groups" }).editTitle({ alongOffset: 500 }).editTitle({ alongOffset: 0 }) },
  { name: "a title added and removed", grows: [], edit: figure => figure.createTitle({ text: LONG }).removeTitle() }
];

for (const [kind, build] of Object.entries(KINDS)) {
  test(`${kind}: a title never takes the figure under the asked size or changes the side it does not reach past`, () => {
    const figure = build();
    assert.deepEqual(sizeOf(figure), ASKED);
    for (const { name, grows, edit } of EDITS) {
      const size = sizeOf(edit(figure));
      for (const side of ["width", "height"]) {
        if (grows.includes(side)) assert.ok(size[side] > ASKED[side], `${name}: ${side} ${size[side]} holds the title`);
        else assertClose(size[side], ASKED[side], { tolerance: 0.5, message: `${name}: ${side} ${size[side]}, asked ${ASKED[side]}` });
      }
    }
  });
}

test("a side title moved past the views grows the height and keeps the width", () => {
  for (const kind of ["facet", "plot-spaced facet", "repeatCharts", "hconcat", "vconcat"]) {
    const size = sizeOf(KINDS[kind]().createTitle({ text: "Panel groups", position: "left" }).editTitle({ alongOffset: 400 }));
    assertClose(size.width, ASKED.width, { tolerance: 0.5, message: `${kind}: width ${size.width}` });
    assert.ok(size.height > ASKED.height, `${kind}: height ${size.height}`);
  }
});

test("a chart that stands alone grows only on the side a moved title needs", () => {
  const single = chart().createCanvas({ width: 200, height: 140 })
    .createData({ values: [{ x: 1, y: 1 }, { x: 2, y: 2 }] })
    .createScatterPlot({ x: "x", y: "y", guides: false }).createTitle({ text: "Panel groups" });
  assert.deepEqual(sizeOf(single), { width: 200, height: 140 });
  for (const alongOffset of [-10000, 10000]) {
    const size = sizeOf(single.editTitle({ alongOffset }));
    // The title does not wrap into the shape the author gave, so that shape
    // is not restored at many times the area: the width holds the title and
    // the height stays near the asked one.
    assert.ok(size.width > 10000 && size.width < 10000 + 200 + 64, `alongOffset ${alongOffset}: width ${size.width}`);
    assert.ok(size.height < 140 + 64, `alongOffset ${alongOffset}: height ${size.height}`);
  }
});
