import assert from "node:assert/strict";
import test from "node:test";

import { getErrorDetails } from "../../../src/core/diagnostics.js";
import { exactPlotCanvas, layoutSpaceError, wholePixels } from "../../../src/layout/canvas.js";
import { resolveFacetLayout } from "../../../src/layout/facets.js";
import { layoutCompositionLegends } from "../../../src/layout/compositionLegend.js";

test("a sized Canvas side is whole pixels, never fewer than asked", () => {
  assert.deepEqual([400, 400.25, 660.5189174474311, 0.1 + 0.2 + 299.7].map(wholePixels), [400, 401, 661, 300]);
});

test("the Canvas around an exact plot rounds up into its right and bottom margins", () => {
  const plot = { width: 300, height: 200 };
  const whole = exactPlotCanvas(plot, { top: 30, right: 30, bottom: 60, left: 70 });
  assert.deepEqual(whole, { width: 400, height: 290, margin: { top: 30, right: 30, bottom: 60, left: 70 } });
  const rounded = exactPlotCanvas(plot, { top: 30, right: 30, bottom: 83.75, left: 66.75 });
  assert.deepEqual([rounded.width, rounded.height], [397, 314]);
  assert.deepEqual(rounded.margin, { top: 30, right: 30.25, bottom: 84, left: 66.75 });
  assert.equal(rounded.width - rounded.margin.left - rounded.margin.right, plot.width);
  assert.equal(rounded.height - rounded.margin.top - rounded.margin.bottom, plot.height);
});

test("a layout that lacks room says how much plot is missing", () => {
  assert.deepEqual(getErrorDetails(layoutSpaceError(new RangeError("too small"))), { reason: "guide-space" });
  assert.deepEqual(getErrorDetails(layoutSpaceError(new Error("too small"), { width: 12.5, height: -3 })),
    { reason: "guide-space", plotShortfall: { width: 12.5, height: 0 } });
  assert.deepEqual(getErrorDetails(layoutSpaceError(new Error("too small"), { height: 40 })).plotShortfall,
    { width: 0, height: 40 });
});

test("plot records that carry their guides make the facet gap a minimum", () => {
  const children = ["a", "b", "c", "d"].map(id => ({ id, width: 200, height: 150 }));
  const plot = { x: 40, y: 20, width: 150, height: 100 };
  const guides = { top: 4, right: 6, bottom: 30, left: 36 };
  const layout = options => resolveFacetLayout({ children, columns: 2, spacing: "plot", ...options });
  const exact = layout({ plots: children.map(({ id }) => ({ id, ...plot })) });
  const roomy = layout({ plots: children.map(({ id }) => ({ id, ...plot, guides })) });
  const placed = result => Object.fromEntries(result.children.map(cell => [cell.id, { x: cell.x + plot.x, y: cell.y + plot.y }]));
  // As written: plots 16 apart, whatever stands between them.
  assert.equal(placed(exact).b.x - placed(exact).a.x, plot.width + 16);
  // With the guides: the right guides of one column and the left guides of the next, one row's bottom and the next row's top.
  assert.equal(placed(roomy).b.x - placed(roomy).a.x, plot.width + guides.right + guides.left);
  assert.equal(placed(roomy).c.y - placed(roomy).a.y, plot.height + guides.bottom + guides.top);
  assert.equal(roomy.gap, 16, "the gap the author gave stays the stored one");
  // A gap that already holds them is kept.
  const wide = layout({ gap: 100, plots: children.map(({ id }) => ({ id, ...plot, guides })) });
  assert.equal(placed(wide).b.x - placed(wide).a.x, plot.width + 100);
  // Headers and guides stack in the gap; without the guides the headers alone still refuse a gap too small.
  const headerLayout = { outer: { top: 0, right: 0, bottom: 0, left: 0 }, cellRows: { top: [24, 24], bottom: [0, 0] } };
  assert.throws(() => layout({ headerLayout, plots: children.map(({ id }) => ({ id, ...plot })) }), /Plot spacing gap is too small for the facet headers/);
  const headed = layout({ headerLayout, plots: children.map(({ id }) => ({ id, ...plot, guides })) });
  assert.equal(placed(headed).c.y - placed(headed).a.y, plot.height + guides.bottom + 24);
});

test("collected legends anchored to one plot corner are packed away from it, and an exact position is kept", () => {
  const base = { direction: "vertical", width: 300, height: 500, children: [{ id: "a", x: 0, y: 0, width: 300, height: 250 }] };
  const plot = { x: 40, y: 20, width: 240, height: 440 };
  const legend = (id, placement) => ({ id, bounds: { left: 0, right: 60, top: 0, bottom: 50 }, placement, config: {} });
  const corner = position => layoutCompositionLegends(base, plot,
    [legend("one", { position, offset: 8 }), legend("two", { position, offset: 8 }), legend("three", { position, offset: 8 })]).frames;
  const tops = position => [...corner(position).values()].map(frame => frame.y);
  assert.deepEqual(tops("top-left"), [28, 28 + 50 + 24, 28 + 2 * (50 + 24)]);
  assert.deepEqual(tops("bottom-right"), [402, 402 - 74, 402 - 148]);
  assert.ok([...corner("top-left").values()].every(frame => frame.x === 48));
  const across = layoutCompositionLegends({ ...base, direction: "horizontal" }, plot,
    [legend("one", { position: "top-right", offset: 8 }), legend("two", { position: "top-right", offset: 8 })]).frames;
  assert.deepEqual([...across.values()].map(frame => [frame.x, frame.y]), [[212, 28], [212 - 84, 28]]);
  const exact = layoutCompositionLegends(base, plot,
    [legend("one", { at: { x: 10, y: 10 } }), legend("two", { at: { x: 10, y: 10 } })]).frames;
  assert.deepEqual([...exact.values()].map(frame => [frame.x, frame.y]), [[50, 30], [50, 30]]);
});
