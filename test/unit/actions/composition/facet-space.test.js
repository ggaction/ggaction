import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";

// A facet is laid out from the unit it repeats. Whatever the unit's size, the
// facet composes: the unit gains the room its headers need, a title wraps to
// the facet, and a legend request reaches the legend the panels draw.

const LONG_TITLE = "A fairly long chart title that describes exactly what this chart is showing to its reader";
const rows = (panels, name = index => `Panel with a long name ${index}`) =>
  Array.from({ length: panels * 6 }, (_, index) => ({
    panel: name(index % panels), category: `cat ${index % 3}`, value: 3 + (index * 7) % 19, order: index
  }));
const unit = (canvas, panels = 3, name) => chart().createCanvas(canvas).createData({ id: "raw", values: rows(panels, name) })
  .createBarPlot({ id: "main", x: "category", y: { field: "value", aggregate: "sum" }, color: "category" });
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const firstChild = program => Object.values(program.children)[0];
const childLegends = program => Object.values(program.children)
  .map(child => Object.keys(child.graphicSpec.objects).filter(id => /legend/iu.test(id)).length);

test("a unit of any size can be faceted", () => {
  for (const [width, height] of [[640, 400], [320, 240], [200, 150], [120, 90], [60, 40]]) {
    for (const panels of [3, 12]) {
      const facet = unit({ width, height }, panels).facet({ field: "panel" });
      assert.equal(Object.keys(facet.children).length, panels, `${width}x${height}/${panels}`);
      assert.match(renderToSVG(facet), /<svg/u);
    }
  }
});

test("a unit that already has room for its headers is not resized", () => {
  // The Canvas is the whole figure: three 320 by 240 cells and their gaps.
  const facet = unit({ width: 3 * 320 + 2 * 16, height: 240 }).facet({ field: "panel" });
  assert.deepEqual(size(firstChild(facet)), { width: 320, height: 240 });
});

test("a unit too short for its headers gains the height they need", () => {
  const facet = unit({ width: 200, height: 150 }).facet({ field: "panel" });
  // The figure gains the height; the cells give what they can of it.
  assert.ok(size(facet).height > 150);
  assert.deepEqual(facet.materializationConfigs.canvas.settledSize, size(facet));
});

test("a header wider than its panel widens the panel", () => {
  const short = unit({ width: 200, height: 150 }).facet({ field: "panel" });
  const long = unit({ width: 200, height: 150 }, 3,
    index => `An extremely long panel header that keeps going and going for a while ${index}`).facet({ field: "panel" });
  assert.ok(size(firstChild(long)).width > size(firstChild(short)).width);
});

test("exact layout still refuses a unit that cannot hold its guides", () => {
  assert.throws(() => unit({ width: 200, height: 150, layout: "strict", margin: 10 }).facet({ field: "panel" }));
});

test("a title wider than the facet wraps to it", () => {
  // The Canvas is the whole figure: three panels with room to spare in height.
  const facet = unit({ width: 767, height: 300 }).facet({ field: "panel" });
  const titled = facet.createTitle({ text: LONG_TITLE });
  assert.ok(titled.graphicSpec.objects.chartTitle.items.length > 1);
  // The title's lines take their room from the cells: the figure keeps its size.
  assert.deepEqual(size(titled), size(facet));
  assert.ok(size(firstChild(titled)).height < size(firstChild(facet)).height);
  // A title that fits stays on one line, and an authored width is kept.
  const figure = { width: 3 * 640 + 2 * 16, height: 400 };
  const wide = unit(figure).facet({ field: "panel" }).createTitle({ text: LONG_TITLE });
  assert.equal(wide.graphicSpec.objects.chartTitle.items, undefined);
  const authored = unit(figure).facet({ field: "panel" }).createTitle({ text: LONG_TITLE, maxWidth: 300 });
  assert.ok(authored.graphicSpec.objects.chartTitle.items.length > 1);
});

test("a legend request on a facet without a parent legend reaches the legend its panels draw", () => {
  const facet = unit({ width: 320, height: 240 }).facet({ field: "panel" });
  assert.equal(facet.compositionSpec.facet.guides.legend, false);
  assert.deepEqual(childLegends(facet), [3, 3, 3]);

  const moved = facet.editLegend({ position: "bottom" });
  assert.equal(firstChild(moved).guideConfigs.legend.color.position, "bottom");
  assert.deepEqual(childLegends(moved), [3, 3, 3]);
  assert.equal(moved.compositionSpec.facet.guides.legend, false);

  const titled = facet.editLegend({ title: "Category" });
  assert.equal(firstChild(titled).graphicSpec.objects.colorLegendTitle.properties.text, "Category");

  const removed = facet.removeLegend();
  assert.deepEqual(childLegends(removed), [0, 0, 0]);
  assert.deepEqual(childLegends(removed.removeLegend()), [0, 0, 0]);
  assert.match(renderToSVG(moved), /<svg/u);
});

test("a parent legend is still the one a legend request edits", () => {
  // The Canvas is the whole figure: three 320 by 240 panels and the legend beside them.
  const shared = unit({ width: 992, height: 240 }).facet({ field: "panel", guides: { legend: "shared" } });
  const moved = shared.editLegend({ position: "bottom" });
  assert.notEqual(moved.compositionSpec.facet.guides.legend, false);
  // The legend below takes its room from the cells: the figure keeps its size.
  assert.deepEqual(size(moved), size(shared));
  assert.ok(size(firstChild(moved)).height < size(firstChild(shared)).height);
});

test("a refused facet says why", () => {
  let failure;
  try { unit({ width: 200, height: 150, layout: "strict", margin: 10 }).facet({ field: "panel" }); } catch (error) { failure = error; }
  assert.ok(failure instanceof Error);
  assert.notEqual(getErrorDetails(failure), undefined);
});
