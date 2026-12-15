import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../../src/index.js";
import { serializeProgram, deserializeProgram } from "../../../../src/persistence.js";
import { resolveFacetProgramLayout } from "../../../../src/materialization/facets.js";
import { measureFacetContentChildren } from "../../../../src/materialization/facetContentBounds.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { resolveGraphicBounds } from "../../../../src/layout/canvas.js";
import { resolveTextBounds } from "../../../../src/core/textMetrics.js";
import { within } from "../../../support/numeric-assertions.js";

const OFFSET = 11;
const close = within(1e-9);
const whole = value => Math.abs(value - Math.round(value)) < 1e-9;

// A panel whose data tops out at 100 gets a tick label on the plot top; one that
// tops out at 93 has only the line stroke past it. With 11.5 px labels every
// side of the view ends on a fraction of a pixel in at least one panel.
function unit(tops, canvas = {}) {
  const values = Object.entries(tops).flatMap(([panel, top]) =>
    [0, 1, 2, 3].map(x => ({ panel, x, y: x === 3 ? top : x * 20 })));
  return chart().createCanvas({ plot: { width: 140, height: 140 }, ...canvas }).createData({ values })
    .createLinePlot({ x: "x", y: { field: "y", scale: { nice: false, zero: true } }, guides: false })
    .createAxes({ y: { ticksAndLabels: { labels: { fontSize: 11.5 } } } });
}
const GRID = { A: 100, B: 93, C: 93, D: 100 };
function facet(source, options = {}) {
  return source.facet({ field: "panel", columns: 2, spacing: "content", scales: { y: "independent" },
    guides: { axes: { x: "outer", y: "each" } }, ...options,
    headers: { anchor: "view", offset: OFFSET, ...options.headers } });
}
// Plot boxes, header boxes and the plot-relative view of every cell, read from
// the materialized placement and the header graphics.
function geometry(program) {
  const { layout, plots } = resolveFacetProgramLayout(program);
  const plotById = new Map(plots.map(plot => [plot.id, plot]));
  const views = new Map(measureFacetContentChildren(program).map(child => [child.id, child.bounds]));
  const items = program.graphicSpec.objects[`${program.compositionSpec.id}-headers`].items;
  return layout.children.map((cell, index) => {
    const plot = plotById.get(cell.id), left = cell.x + plot.x, top = cell.y + plot.y;
    return { plot: { left, top, right: left + plot.width, bottom: top + plot.height },
      header: resolveTextBounds(items[index].properties, program.materializationConfigs.textMetrics),
      view: views.get(cell.id) };
  });
}
// How far the header stands off the plot origin on its side, and the outward
// whole-pixel view edge the content flow packs the cell by on that side.
const STANDOFF = {
  top: cell => [cell.plot.top - cell.header.bottom, Math.ceil(-cell.view.top), -cell.view.top],
  left: cell => [cell.plot.left - cell.header.right, Math.ceil(-cell.view.left), -cell.view.left],
  bottom: cell => [cell.header.top - cell.plot.top, Math.ceil(cell.view.bottom), cell.view.bottom],
  right: cell => [cell.header.left - cell.plot.left, Math.ceil(cell.view.right), cell.view.right]
};

test("a view header stands off the whole-pixel edge its cell is packed by, on every side", () => {
  const plain = facet(unit(GRID));
  const cases = [["top", plain], ...["top", "bottom", "left", "right"].map(side =>
    [side, plain.editFacetHeaders({ role: "column", side })])];
  for (const [side, program] of cases) {
    const cells = geometry(program).map(STANDOFF[side]);
    assert.ok(cells.some(([, , exact]) => !whole(exact)), `${side}: no panel ends on a fraction`);
    for (const [distance, packed] of cells) close(distance, packed + OFFSET);
  }
});

test("headers of one packed row share a line while each plot keeps its own origin", () => {
  const cells = geometry(facet(unit(GRID)));
  const [, , third, fourth] = cells;
  close(third.header.bottom, fourth.header.bottom);
  close(third.header.top, fourth.header.top);
  // The second-row plots differ by the whole pixels their content needs above them.
  const above = cell => Math.ceil(-cell.view.top);
  assert.notEqual(above(third), above(fourth));
  close(fourth.plot.top - third.plot.top, above(fourth) - above(third));
  // The first row shares the plot origin, so its headers differ by whole pixels only.
  close(cells[0].plot.top, cells[1].plot.top);
  close(cells[1].header.bottom - cells[0].header.bottom, above(cells[0]) - above(cells[1]));

  const column = geometry(facet(unit({ A: 100, B: 100, C: 93 }), { columns: 1 }));
  for (const cell of column) {
    assert.ok(whole(cell.header.top - column[0].header.top), `${cell.header.top - column[0].header.top}`);
    assert.ok(whole(cell.plot.top - column[0].plot.top));
  }
});

test("header edges are rebuilt identically by edits and by a saved program", () => {
  const source = unit(GRID), created = facet(source), saved = serializeProgram(created);
  const edited = source.facet({ field: "panel", columns: 2, spacing: "content", scales: { y: "independent" },
    guides: { axes: { x: "outer", y: "each" } } }).editFacetHeaders({ anchor: "view", offset: OFFSET });
  assert.deepEqual(geometry(edited), geometry(created));

  const restored = deserializeProgram(saved);
  assert.deepEqual(restored.graphicSpec, created.graphicSpec);
  assert.deepEqual(geometry(restored), geometry(created));
  const change = program => program.editCompositionLayout({ gap: { x: 30, y: 40 } });
  assert.deepEqual(change(restored).graphicSpec, change(created).graphicSpec);
  const [, , third, fourth] = geometry(change(restored));
  close(third.header.bottom, fourth.header.bottom);
  assert.equal(serializeProgram(created), saved);
});

test("plot spacing and the mark-only anchor keep their exact edges; a strict unit still refuses", () => {
  // Plot spacing does not pack by whole pixels: the header stands off the exact view.
  const spaced = geometry(facet(unit(GRID), { spacing: "plot", gap: 80 })).map(STANDOFF.top);
  assert.ok(spaced.some(([, , exact]) => !whole(exact)));
  for (const [distance, , exact] of spaced) close(distance, exact + OFFSET);

  // The mark-only anchor measures the marks and the plot, never the guides.
  const marks = facet(unit(GRID), { headers: { anchor: "content" } });
  const ids = marks.compositionSpec.children;
  geometry(marks).forEach((cell, index) => {
    const child = marks.children[ids[index]];
    const line = resolveConcreteGraphicBounds(child.graphicSpec, "linePlot", child.materializationConfigs.textMetrics);
    const over = resolveGraphicBounds(child).y - line.top;
    assert.ok(over > 0 && !whole(over));
    close(cell.plot.top - cell.header.bottom, over + OFFSET);
  });

  const strict = unit(GRID, { layout: "strict" });
  assert.deepEqual(geometry(facet(strict)), geometry(facet(unit(GRID))));
  assert.throws(() => facet(strict, { spacing: "plot", gap: 10 }),
    /^Error: Plot spacing gap is too small for the facet headers\./);
});
