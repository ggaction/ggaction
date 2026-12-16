import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { serializeProgram, deserializeProgram } from "../../../../src/persistence.js";

function unit() {
  return chart().createCanvas({ width: 400, height: 300, margin: 100 })
    .createData({ values: [
      { group: "A", row: "R", x: 1, y: 2 },
      { group: "B", row: "R", x: 3, y: 4 }
    ] }).createScatterPlot({ x: "x", y: "y", guides: false });
}
const options = { text: "Header\nDetail", subtitle: "Notes\nMore", titleStyle: { fontSize: 12 } };
function properties(program, id) {
  const graphic = program.graphicSpec.objects[id];
  return (graphic.items ?? [graphic]).map(item => item.properties);
}
function assertShift(before, after, distance) {
  for (const id of ["chartTitle", "chartSubtitle"]) {
    assert.deepEqual(properties(after, id), properties(before, id).map(p => ({ ...p, x: p.x + distance })));
  }
  const withoutTitles = graphic => ({ ...graphic, objects: Object.fromEntries(
    Object.entries(graphic.objects).filter(([id]) => !["chartTitle", "chartSubtitle"].includes(id))
  ) });
  assert.deepEqual(withoutTitles(after.graphicSpec), withoutTitles(before.graphicSpec));
  assert.deepEqual(after.semanticSpec, before.semanticSpec);
  assert.deepEqual(Object.values(after.children).map(p => [p.semanticSpec, p.graphicSpec, p.resolvedScales]),
    Object.values(before.children).map(p => [p.semanticSpec, p.graphicSpec, p.resolvedScales]));
}

test("facet parent title and subtitle move together for every alignment and signed offset", () => {
  for (const align of ["left", "center", "right"]) for (const distance of [0, 12]) {
    const before = unit().facet({ field: "group" }).createTitle({ ...options, align, alongOffset: align === "right" ? -20 : 20 });
    const saved = serializeProgram(before);
    const after = before.editTitle({ alongOffset: before.titleConfig.alongOffset + (align === "right" ? -distance : distance) });
    assertShift(before, after, align === "right" ? -distance : distance);
    assert.equal(serializeProgram(before), saved);
    assert.deepEqual(after.editTitle({ alongOffset: before.titleConfig.alongOffset }).graphicSpec, before.graphicSpec);
    assert.deepEqual(deserializeProgram(serializeProgram(after)).graphicSpec, after.graphicSpec);
  }
});

test("creation, later edits, and promotion of an existing title converge", () => {
  const source = unit(), facetOptions = { field: "group", columns: 2 };
  const created = source.facet(facetOptions).createTitle({ ...options, alongOffset: 10 });
  const edited = source.facet(facetOptions).createTitle(options).editTitle({ alongOffset: 10 });
  const promoted = source.createTitle({ ...options, alongOffset: 10 }).facet(facetOptions);
  assert.deepEqual(created.graphicSpec, edited.graphicSpec);
  assert.deepEqual(created.graphicSpec, promoted.graphicSpec);
});

test("grouped row/column headers and side header replay retain the title displacement", () => {
  const base = unit().facetGrid({ rows: { field: "row" }, columns: { field: "group" } })
    .editFacetHeaders({ role: "row", side: "left" })
    .editFacetHeaders({ role: "column", side: "bottom" }).createTitle(options);
  for (const rematerialize of [
    p => p.editCompositionLayout({ gap: 30 }),
    p => p.editFacetHeaders({ role: "column", side: "top" }),
    p => p.editFacetScales({ x: "independent" }),
    p => p.editFacetGuides({ axes: "outer" })
  ]) {
    const expected = rematerialize(base), shifted = rematerialize(base.editTitle({ alongOffset: 9 }));
    assertShift(expected, shifted, 9);
  }
});

test("unit title resolution stays unchanged and invalid facet offsets fail atomically", () => {
  const source = unit().createTitle(options), shifted = source.editTitle({ alongOffset: 7 });
  assertShift(source, shifted, 7);
  const facet = unit().facet({ field: "group" }).createTitle(options), saved = serializeProgram(facet);
  for (const alongOffset of [NaN, Infinity, -Infinity, "7"]) {
    assert.throws(() => facet.editTitle({ alongOffset }), /finite number/);
  }
  assert.equal(serializeProgram(facet), saved);
});

test("a facet title moved or widened past the facet is held by a Canvas that grows on that side", async () => {
  const { resolveConcreteGraphicBounds: bounds } = await import("../../../../src/grammar/schemas/graphicBounds.js");
  const facet = unit().facet({ field: "group" }).createTitle(options), saved = serializeProgram(facet);
  const canvas = program => program.graphicSpec.objects.canvas.properties;
  const inside = program => ["chartTitle", "chartSubtitle"].filter(id => program.graphicSpec.objects[id] !== undefined).every(id => {
    const ink = bounds(program.graphicSpec, id, program.materializationConfigs.textMetrics), { width, height } = canvas(program);
    return ink.left >= -1e-6 && ink.top >= -1e-6 && ink.right <= width + 1e-6 && ink.bottom <= height + 1e-6;
  });
  for (const alongOffset of [-1000, 1000]) {
    const moved = facet.editTitle({ alongOffset });
    assert.ok(inside(moved), `alongOffset ${alongOffset}`);
    assert.ok(canvas(moved).width > canvas(facet).width);
    assert.equal(canvas(moved).height, canvas(facet).height, "only the side the title passes grows");
    assert.deepEqual(moved.editTitle({ alongOffset: 0 }).graphicSpec, facet.graphicSpec, "the Canvas returns once the title fits");
  }
  // A title with no width of its own wraps to the facet; one told to stay wider than the facet widens the Canvas.
  const long = unit().facet({ field: "group" }).createTitle({ text: "Long title ".repeat(100) });
  assert.ok(properties(long, "chartTitle").length > 1);
  assert.equal(canvas(long).width, canvas(unit().facet({ field: "group" })).width);
  assert.ok(properties(facet.editTitle({ subtitle: "Long subtitle ".repeat(100) }), "chartSubtitle").length > 2);
  const wide = unit().facet({ field: "group" }).createTitle({ text: "Long title ".repeat(20), maxWidth: 100000 });
  assert.equal(properties(wide, "chartTitle").length, 1);
  assert.ok(inside(wide) && canvas(wide).width > canvas(facet).width);
  assert.equal(serializeProgram(facet), saved);
});

test("four-edge facet titles reserve a lane outside shared legends and survive replay", async () => {
  const { resolveConcreteGraphicBounds: bounds } = await import("../../../../src/grammar/schemas/graphicBounds.js");
  const { textBoundsIntersect } = await import("../../../../src/core/textMetrics.js");
  const source = unit().encodeColor({ field: "group" });
  for (const position of ["top", "bottom", "left", "right"]) {
    for (const legendPosition of ["top", "bottom", "left", "right"]) {
      const base = source.facet({ field: "group", columns: 2,
        guides: { legend: { position: legendPosition } } });
      const saved = serializeProgram(base);
      const titled = base.createTitle({ ...options, position, align: "center" });
      for (const program of [titled, titled.editCompositionLayout({ gap: 30 }),
        titled.editTitle({ subtitleStyle: { fontSize: 19 } }),
        titled.editLegend({ position: legendPosition })]) {
        const canvas = program.graphicSpec.objects.canvas.properties;
        for (const id of ["chartTitle", "chartSubtitle"]) {
          const title = bounds(program.graphicSpec, id);
          assert.ok(title.left >= 0 && title.top >= 0 && title.right <= canvas.width && title.bottom <= canvas.height, JSON.stringify({position,legendPosition,id,title,canvas}));
          for (const other of Object.keys(program.graphicSpec.objects).filter(id => /legend/i.test(id))) {
            const legend = bounds(program.graphicSpec, other);
            if (legend) assert.equal(textBoundsIntersect(title, legend), false, `${position} title overlaps ${legendPosition} ${other}`);
          }
        }
        assert.deepEqual(deserializeProgram(serializeProgram(program)).graphicSpec, program.graphicSpec);
      }
      assert.equal(serializeProgram(base), saved);
      assert.deepEqual(titled.removeTitle().graphicSpec, base.graphicSpec);
    }
  }
});
