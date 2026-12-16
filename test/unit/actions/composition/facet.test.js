import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat, render } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { createMockCanvasContext, findCanvasCalls } from
  "../../../support/canvas.js";

const rows = Object.freeze([
  Object.freeze({ x: 10, y: 30, group: "A", category: 4 }),
  Object.freeze({ x: 20, y: 20, group: "B", category: 6 }),
  Object.freeze({ x: 30, y: 10, group: "A", category: 8 }),
  Object.freeze({ x: 40, y: 40, group: "B", category: 4 })
]);

// The Canvas is the whole figure: two 220 by 160 cells and their gap.
function pointBase(layout = {}) {
  return chart()
    .createCanvas({ width: 456, height: 160, margin: 20, ...layout })
    .createData({ values: rows })
    .createPointMark()
    .encodeX({ field: "x", scale: { nice: false, zero: false } })
    .encodeY({ field: "y", scale: { nice: false, zero: false } })
    .encodeRadius({ value: 3 })
    .encodeColor({ field: "category", fieldType: "ordinal" });
}

function facetCanvasChildren(program) {
  return program.graphicSpec.objects.canvas.children.map(
    id => program.graphicSpec.objects[id]
  );
}

test("facets one direct-source point chart into immutable shared-scale children", () => {
  // Two 220 by 160 cells, their gap and the shared legend beside them.
  const base = pointBase({ width: 606 });
  const faceted = base.facet({
    field: "group",
    guides: { legend: "shared" }
  });

  assert.deepEqual(faceted.compositionSpec, {
    id: "facet",
    type: "facet",
    children: ["facet-cell-1", "facet-cell-2"],
    columns: 2,
    gap: 16,
    align: "center",
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    facet: {
      data: "data",
      field: "group",
      values: ["A", "B"],
      scales: {
        x: "shared",
        y: "shared",
        xOffset: "shared",
        yOffset: "shared",
        theta: "shared",
        r: "shared",
        color: "shared",
        stroke: "shared",
        size: "shared",
        shape: "shared",
        opacity: "shared",
        strokeDash: "shared",
        parallelDimensions: "shared"
      },
      guides: { axes: "each", legend: "shared" }
    }
  });
  assert.equal(base.compositionSpec, undefined);
  assert.equal(base.graphicSpec.objects.point.items.length, 4);
  assert.deepEqual(Object.values(faceted.children).map(child =>
    child.graphicSpec.objects.point.items.length
  ), [2, 2]);
  for (const child of Object.values(faceted.children)) {
    assert.deepEqual(child.resolvedScales.x.domain, [10, 40]);
    assert.deepEqual(child.resolvedScales.y.domain, [10, 40]);
    assert.deepEqual(child.resolvedScales.color.domain, [4, 6, 8]);
    assert.equal(child.actionStack.length, 0);
  }
  assert.equal(faceted.actionStack.length, 0);
  assert.deepEqual(facetCanvasChildren(faceted).slice(-2).map(graphic =>
    graphic.type
  ), ["collection", "collection"]);
  assert.deepEqual(
    faceted.graphicSpec.objects["facet-headers"].items.map(item =>
      item.properties.text
    ),
    ["A", "B"]
  );
  assert.deepEqual(
    faceted.graphicSpec.objects["facet-legend"].items.filter(
      item => item.type === "text"
    ).map(item => item.properties.text),
    ["category", "4", "6", "8"]
  );

  // The unit takes its share of the figure, the cells are retained, and the
  // figure is shared again once the legend has taken its room.
  const facetTrace = faceted.trace.children.at(-1);
  assert.equal(facetTrace.op, "facet");
  assert.deepEqual(facetTrace.children.map(node => node.op), [
    "editCanvas", "useProgram", "useProgram", "materializeComposition", "editFacetSource"
  ]);
  for (const child of Object.values(faceted.children)) {
    assert.deepEqual(child.graphicSpec.objects.canvas.properties, { width: 220, height: 160, background: "white" });
  }
  // The cells were derived again inside the facet's last share: the
  // derivation is the innermost facet step of the child's trace.
  const lastDerivation = node => (node.children ?? []).reduce((found, child) => lastDerivation(child) ?? found,
    undefined) ?? (node.op === "facet" ? node : undefined);
  const childOps = lastDerivation(faceted.children["facet-cell-1"].trace.children.at(-1))
    .children.map(node => node.op);
  assert.ok(childOps.includes("filterData"));
  assert.ok(childOps.includes("rebindLayerData"));
  assert.ok(childOps.includes("rematerializePointMark"));
});

test("renders only the materialized parent facet graphic tree", () => {
  const faceted = pointBase().facet({ field: "group" });
  const context = createMockCanvasContext();

  render(faceted, context);

  assert.equal(context.canvas.width, 456);
  assert.equal(context.canvas.height, 160);
  assert.equal(findCanvasCalls(context, "arc").length, 4);
});

test("creates, edits, and removes one parent-owned facet title", () => {
  const faceted = pointBase()
    .facet({ field: "group" })
    .createTitle({ text: "Grouped points", subtitle: "A and B" });
  const originalHeight = faceted.graphicSpec.objects.canvas.properties.height;

  assert.equal(faceted.semanticSpec.title.text, "Grouped points");
  assert.equal(faceted.graphicSpec.objects.chartTitle.type, "text");
  assert.equal(faceted.graphicSpec.objects.chartSubtitle.type, "text");
  assert.equal(Object.values(faceted.children).some(child =>
    child.graphicSpec.objects.chartTitle !== undefined
  ), false);

  const edited = faceted.editTitle({ text: "Edited title", subtitle: false });
  assert.equal(edited.graphicSpec.objects.chartTitle.properties.text, "Edited title");
  assert.equal(edited.graphicSpec.objects.chartSubtitle, undefined);
  assert.equal(faceted.semanticSpec.title.text, "Grouped points");

  const removed = edited.removeTitle();
  assert.deepEqual(removed.semanticSpec.title, {});
  assert.equal(removed.titleConfig, undefined);
  assert.equal(removed.graphicSpec.objects.chartTitle, undefined);
  // The title's room returns to the cells: the figure keeps its size.
  assert.equal(removed.graphicSpec.objects.canvas.properties.height, originalHeight);
  const cellHeight = program => Object.values(program.children)[0].graphicSpec.objects.canvas.properties.height;
  assert.ok(cellHeight(removed) > cellHeight(faceted));
});

test("aligns facet titles to the union of child plots instead of the parent Canvas", () => {
  const base = chart()
    .createCanvas({
      width: 456,
      height: 160,
      margin: { top: 20, right: 10, bottom: 20, left: 40 }
    })
    .createData({ values: rows })
    .createPointMark()
    .encodeX({ field: "x", scale: { nice: false, zero: false } })
    .encodeY({ field: "y", scale: { nice: false, zero: false } })
    .encodeRadius({ value: 3 });
  const centered = base
    .facet({ field: "group", guides: { legend: false } })
    .createTitle({ text: "Plot centered", align: "center" });
  const left = centered.editTitle({ align: "left" });
  const right = centered.editTitle({ align: "right" });
  const relaid = centered.editCompositionLayout({
    padding: { left: 10, right: 30 }
  });

  assert.equal(centered.graphicSpec.objects.canvas.properties.width, 456);
  assert.deepEqual(
    centered.graphicSpec.objects["facet-headers"].items.map(item =>
      item.properties.x
    ),
    [125, 361]
  );
  assert.equal(centered.graphicSpec.objects.chartTitle.properties.x, 243);
  assert.equal(left.graphicSpec.objects.chartTitle.properties.x, 40);
  assert.equal(right.graphicSpec.objects.chartTitle.properties.x, 446);
  // Padding takes its room from the cells: each is 200 wide, its plot 150.
  assert.equal(relaid.graphicSpec.objects.canvas.properties.width, 456);
  assert.equal(relaid.graphicSpec.objects.chartTitle.properties.x, 233);
  assert.deepEqual(
    relaid.graphicSpec.objects["facet-headers"].items.map(item =>
      item.properties.x
    ),
    [125, 341]
  );
  assert.notEqual(centered.graphicSpec.objects.chartTitle.properties.x, 228);
});

test("promotes an existing unit title to the facet parent", () => {
  const base = pointBase()
    .editCanvas({ margin: { top: 60 } })
    .createTitle({
    text: "Existing title",
    subtitle: "Promoted once"
  });
  const faceted = base.facet({ field: "group" });

  assert.equal(faceted.semanticSpec.title.text, "Existing title");
  assert.equal(faceted.graphicSpec.objects.chartTitle.properties.text, "Existing title");
  for (const child of Object.values(faceted.children)) {
    assert.deepEqual(child.semanticSpec.title, {});
    assert.equal(child.graphicSpec.objects.chartTitle, undefined);
  }
  assert.equal(base.graphicSpec.objects.chartTitle.properties.text, "Existing title");
});

test("edits facet headers and layout without changing retained children", () => {
  // Each cell is stated to be 220 by 160, so the figure is what the cells and
  // its layout make, and a layout edit keeps the cells.
  const faceted = pointBase().facet({
    field: "group",
    columns: 1,
    padding: 4
  }).editCanvas({ width: 220, height: 160, target: { childPath: [], facetSource: true } });
  const children = faceted.children;
  const edited = faceted
    .editFacetHeaders({ fontSize: 14, color: "#123456", offset: 7 })
    .editCompositionLayout({
      gap: 8,
      align: "end",
      padding: { left: 10 }
    });

  assert.equal(edited.children, children);
  assert.equal(edited.compositionSpec.gap, 8);
  assert.equal(edited.compositionSpec.align, "end");
  assert.deepEqual(edited.compositionSpec.padding, {
    top: 4, right: 4, bottom: 4, left: 10
  });
  assert.deepEqual(edited.graphicSpec.objects["facet-headers"].items.map(item => ({
    fontSize: item.properties.fontSize,
    fill: item.properties.fill,
    y: item.properties.y
  })), [
    { fontSize: 14, fill: "#123456", y: 11 },
    { fontSize: 14, fill: "#123456", y: 179 }
  ]);
  assert.equal(faceted.compositionSpec.gap, 16);
});

test("rejects clipped facet headers and shared legends atomically", () => {
  const headerRows = Object.freeze([
    Object.freeze({
      x: 0,
      y: 0,
      group: "This is a tremendously long facet header that should overflow far left and right A"
    }),
    Object.freeze({
      x: 1,
      y: 1,
      group: "This is a tremendously long facet header that should overlap its neighbour B"
    })
  ]);
  // Exact layout refuses a unit its headers do not fit; the default widens the unit for them.
  const headerUnit = layout => chart()
    .createCanvas({ width: 120, height: 100, margin: 10, ...(layout === undefined ? {} : { layout }) })
    .createData({ values: headerRows })
    .createPointMark()
    .encodeX({ field: "x", scale: { nice: false, zero: false } })
    .encodeY({ field: "y", scale: { nice: false, zero: false } })
    .encodeRadius({ value: 2 });
  const headerBase = headerUnit("strict");
  const widened = headerUnit().facet({ field: "group", gap: 0, padding: 0, guides: { legend: false } });
  assert.ok(Object.values(widened.children)[0].graphicSpec.objects.canvas.properties.width > 120);
  assert.throws(
    () => headerBase.facet({
      field: "group",
      gap: 0,
      padding: 0,
      guides: { legend: false }
    }),
    /Facet headers require sufficient non-overlapping space/
  );
  assert.equal(headerBase.compositionSpec, undefined);

  const validFacet = pointBase({ layout: "strict" }).facet({ field: "group" });
  assert.throws(
    () => validFacet.editFacetHeaders({ fontSize: 100 }),
    /Facet headers require sufficient non-overlapping space/
  );
  assert.equal(
    validFacet.graphicSpec.objects["facet-headers"].items[0]
      .properties.fontSize,
    12
  );
  // Unless the layout is exact, a header taller than the unit's margin takes
  // its room from the cells, and the figure keeps its size.
  const flat = pointBase({ height: 340 }).facet({ field: "group" });
  const tall = flat.editFacetHeaders({ fontSize: 100 });
  const cellHeight = program => Object.values(program.children)[0].graphicSpec.objects.canvas.properties.height;
  assert.equal(tall.graphicSpec.objects["facet-headers"].items[0].properties.fontSize, 100);
  assert.deepEqual(tall.graphicSpec.objects.canvas.properties, flat.graphicSpec.objects.canvas.properties);
  assert.ok(cellHeight(tall) <= cellHeight(flat) - 100);

  const legendRows = Object.freeze(Array.from({ length: 20 }, (_, index) =>
    Object.freeze({
      x: index,
      y: index % 3,
      facet: index % 2 === 0 ? "A" : "B",
      kind: `Very long category ${index}`
    })
  ));
  const legendUnit = layout => chart()
    .createCanvas({
      width: 160,
      height: 120,
      margin: { top: 30, right: 15, bottom: 15, left: 15 },
      ...(layout === undefined ? {} : { layout })
    })
    .createData({ values: legendRows })
    .createPointMark()
    .encodeX({ field: "x", scale: { nice: false, zero: false } })
    .encodeY({ field: "y", scale: { nice: false, zero: false } })
    .encodeRadius({ value: 2 })
    .encodeColor({ field: "kind", fieldType: "nominal" });
  const legendBase = legendUnit("strict");
  assert.throws(
    () => legendBase.facet({
      field: "facet",
      guides: { legend: "shared" }
    }),
    error => {
      assert.match(error.message, /Facet shared legend requires more space/);
      const details = getErrorDetails(error);
      assert.equal(details.reason, "canvas-overflow");
      assert.ok(details.canvasOverflow.bottom > 0);
      return true;
    }
  );
  assert.equal(legendBase.compositionSpec, undefined);
  // Unless the layout is exact, the composed Canvas is as wide and as tall as
  // the shared legend. The legend holds the figure's height, so the cells keep
  // theirs rather than shrinking to no purpose.
  const held = legendUnit().facet({ field: "facet", guides: { legend: "shared" } });
  const composed = held.graphicSpec.objects.canvas.properties;
  const legend = resolveConcreteGraphicBounds(held.graphicSpec, `${held.compositionSpec.id}-legend`);
  assert.ok(legend.bottom > 120 && legend.bottom <= composed.height && legend.right <= composed.width);
  assert.ok(Object.values(held.children)[0].graphicSpec.objects.canvas.properties.height >= 120);
});

test("renders an empty-string facet value with a stable visible header", () => {
  const values = Object.freeze([
    Object.freeze({ x: 0, y: 0, group: "" }),
    Object.freeze({ x: 1, y: 1, group: "A" })
  ]);
  const base = chart()
    .createCanvas({ width: 180, height: 120, margin: 20 })
    .createData({ values })
    .createPointMark()
    .encodeX({ field: "x", scale: { nice: false, zero: false } })
    .encodeY({ field: "y", scale: { nice: false, zero: false } })
    .encodeRadius({ value: 2 });

  const faceted = base.facet({ field: "group" });

  assert.deepEqual(faceted.compositionSpec.facet.values, ["", "A"]);
  assert.deepEqual(
    faceted.graphicSpec.objects["facet-headers"].items.map(
      item => item.properties.text
    ),
    ["(empty)", "A"]
  );
  assert.equal(base.compositionSpec, undefined);
});

test("validates facet scope, sources, guides, and structural edits atomically", () => {
  const base = pointBase();
  const graphics = base.graphicSpec;
  const trace = base.trace;

  assert.throws(() => base.facet(), /non-empty field/);
  assert.throws(
    () => base.facet({ field: "missing" }),
    /Facet field "missing" is missing/
  );
  assert.throws(
    () => base.facet({ field: "group", guides: { legend: true } }),
    /false, "shared", or legend options/
  );
  assert.throws(
    () => base.facet({ field: "group", columns: 0 }),
    /positive integer/
  );
  assert.equal(base.graphicSpec, graphics);
  assert.equal(base.trace, trace);

  const faceted = base.facet({ field: "group" });
  assert.throws(
    () => faceted.replaceCompositionChild({
      target: "facet-cell-1",
      program: base
    }),
    /not available on a facet/
  );
  assert.deepEqual(faceted.editFacetHeaders().graphicSpec, faceted.graphicSpec, "an edit that states nothing changes nothing");
  const titled = hconcat({ programs: [base, base] }).createTitle({ text: "Overview" });
  assert.equal(titled.semanticSpec.title.text, "Overview");
  assert.equal(titled.children["view-1"].semanticSpec.title.text, undefined);
});


test("facet parent title typography survives layout and style edits", () => {
  const faceted = pointBase().facet({ field: "group", spacing: "plot", gap: 20 })
    .createTitle({ text: "Grouped points", subtitle: "A and B",
      titleStyle: { fontStyle: "italic" }, subtitleStyle: { fontStyle: "italic" }
    });
  for (const program of [faceted, faceted.editCompositionLayout({ gap: 30 })]) {
    assert.equal(program.graphicSpec.objects.chartTitle.properties.fontStyle, "italic");
    assert.equal(program.graphicSpec.objects.chartSubtitle.properties.fontStyle, "italic");
  }
  const upright = faceted.editTitle({ titleStyle: { fontStyle: "normal" } });
  assert.equal(upright.graphicSpec.objects.chartTitle.properties.fontStyle, "normal");
  assert.equal(upright.graphicSpec.objects.chartSubtitle.properties.fontStyle, "italic");
  assert.equal(faceted.graphicSpec.objects.chartTitle.properties.fontStyle, "italic");
});
