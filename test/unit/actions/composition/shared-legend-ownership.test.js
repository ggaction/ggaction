import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { unionConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";

// A shared color legend explains one shared scale. Every view whose color
// block it collects owns it equally: an edit said to any of them reaches it,
// whichever view is placed first, and a neighbour keeps its placement.

const rows = Array.from({ length: 12 }, (_, i) => ({ x: i, y: (i * 7) % 11, c: ["a", "b", "c"][i % 3], w: 1 + i % 4 }));
const base = () => chart().createCanvas({ width: 500, height: 360, margin: { top: 40, left: 60, bottom: 60, right: 140 } })
  .createData({ values: rows });
const source = encodings => base().createScatterPlot({ id: "plot", x: "x", y: "y", color: "c", ...encodings });
const NEIGHBOURS = ["createBarPlot", "createScatterPlot", "createLinePlot"];
const adjacent = (program, position, action, options = {}) =>
  program.createAdjacentPlot({ id: "side", position, plot: { action, options: { color: "c", ...options } }, share: { color: true } });

function shared(program) {
  const ids = Object.keys(program.graphicSpec.objects).filter(id => /shared-color-legend$/.test(id));
  if (ids.length === 0) return undefined;
  const parts = ids.flatMap(id => program.graphicSpec.objects[id].children ?? []).map(id => {
    const graphic = program.graphicSpec.objects[id];
    return (graphic.items ?? [graphic]).map(item => [item.properties?.text, item.properties?.fontSize]);
  });
  return { bounds: unionConcreteGraphicBounds(program.graphicSpec, ids, program.materializationConfigs.textMetrics), parts };
}

const EDITS = [
  ["editLegend", { title: "Category" }], ["editLegend", { position: "bottom" }], ["editLegend", { at: { x: 10, y: 10 } }],
  ["editLegendLabels", { fontSize: 15 }], ["editLegendTitle", { fontSize: 16 }], ["editLegendLayout", { offset: 30 }],
  ["editLegend", { channel: "color", position: "top-left" }], ["removeLegend", {}], ["removeLegend", { channels: ["color"] }]
];

for (const position of ["right", "left", "top"]) {
  for (const action of NEIGHBOURS) {
    test(`an edit to either view's color legend reaches the shared legend (${action} placed ${position})`, () => {
      const composed = adjacent(source(), position, action);
      for (const [method, options] of EDITS) {
        const bySource = composed[method]({ target: "plot", ...options });
        const byNeighbour = composed[method]({ target: "side", ...options });
        assert.notDeepEqual(shared(bySource), shared(composed), `${method} ${JSON.stringify(options)}`);
        assert.deepEqual(shared(bySource), shared(byNeighbour), `${method} ${JSON.stringify(options)}`);
      }
    });
  }
}

for (const action of NEIGHBOURS) {
  test(`a shared neighbour keeps a legend placed with at (${action})`, () => {
    for (const position of ["right", "left", "top", "bottom"]) {
      const placed = source().editLegend({ target: "plot", at: { x: 20, y: 20 } });
      const composed = adjacent(placed, position, action);
      const { bounds } = shared(composed);
      const moved = adjacent(source(), position, action).editLegend({ target: "plot", at: { x: 20, y: 20 } });
      assert.deepEqual(shared(moved).bounds, bounds, position);
    }
  });
}

test("blocks of a group placed with at keep their stack when a composition collects them", () => {
  const placed = source({ size: "w" }).editLegend({ target: "plot", at: { x: 20, y: 20 } });
  const composed = placed.createAdjacentPlot({ id: "side", plot: { action: "createLinePlot", options: {} } });
  const ids = kind => Object.keys(composed.graphicSpec.objects).filter(id => id.endsWith(`_${kind}LegendTitle`));
  const top = kind => unionConcreteGraphicBounds(composed.graphicSpec, ids(kind), composed.materializationConfigs.textMetrics).top;
  const unit = kind => placed.graphicSpec.objects[`${kind}LegendTitle`].properties.y;
  assert.equal(top("size") - top("color"), unit("size") - unit("color"));
});

test("a legend a composition collects can move to any edge of its view", () => {
  const composed = source().createAdjacentPlot({ id: "side", plot: { action: "createLinePlot", options: {} } });
  for (const position of ["bottom", "top", "left", "right"]) {
    assert.doesNotThrow(() => composed.editLegend({ target: "plot", position }), position);
  }
});

test("one block takes an anchor, never a whole-group placement, and the refusal names the call that works", () => {
  const program = source({ size: "w" });
  for (const option of [{ at: { x: 10, y: 10 } }, { blockLayout: "row" }]) {
    let caught;
    try { program.editLegend({ target: "plot", channel: "color", ...option }); } catch (error) { caught = error; }
    const details = getErrorDetails(caught);
    assert.equal(details.code, "invalid-option");
    assert.equal(details.reason, "group-placement");
    assert.equal(details.optionPath, Object.keys(option)[0]);
    assert.equal(details.use, "editLegend");
    assert.doesNotThrow(() => program.editLegend({ target: "plot", ...option }));
    assert.doesNotThrow(() => program.editLegend({ target: "plot", channel: "color", position: "top-left" }));
  }
});

test("sharing a channel a view does not encode, and a malformed plot.inherit, are refused typed", () => {
  const program = source();
  const details = call => { try { call(); } catch (error) { return getErrorDetails(error); } return undefined; };
  assert.deepEqual([details(() => program.createAdjacentPlot({ id: "side", share: { size: true } }))?.code,
    details(() => program.createAdjacentPlot({ id: "side", share: { size: true } }))?.optionPath], ["invalid-option", "share.size"]);
  assert.equal(details(() => program.createAdjacentPlot({ id: "side", plot: { action: "createBarPlot", inherit: false } }))?.optionPath,
    "plot.inherit");
  assert.doesNotThrow(() => program.createAdjacentPlot({ id: "side", plot: { action: "createBarPlot", options: { x: "c", y: "y" }, inherit: { color: false } } }));
});
