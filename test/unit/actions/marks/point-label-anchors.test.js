import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { POINT_SHAPES } from "../../../../src/grammar/pointShapes.js";

// Mark labels attach to the drawn point, whatever glyph, size, colour or
// opacity an earlier or later call chose for it.
const rows = Array.from({ length: 12 }, (_, index) => ({
  id: `r${index}`, group: ["A", "B", "C"][index % 3], x: index * 3 + (index % 4), y: 10 + ((index * 7) % 11)
}));
const KINDS = {
  scatter: p => p.createScatterPlot({ id: "main", x: "x", y: "y", color: "group" }),
  strip: p => p.createStripPlot({ id: "main", x: "group", y: "y" }),
  dot: p => p.createDotPlot({ id: "main", category: "group", value: "y", summary: "mean", orientation: "vertical" }),
  lollipop: p => p.createLollipopPlot({ id: "main", category: "group", value: "x", summary: "mean", orientation: "horizontal" })
};
const make = kind => KINDS[kind](chart().createCanvas().createData({ id: "rows", values: rows, keyField: "id" }));
const anchors = p => p.graphicSpec.objects["main-labels"].items.map(item => [item.properties.x, item.properties.y].map(v => Math.round(v * 1000) / 1000));

for (const kind of Object.keys(KINDS)) {
  test(`${kind} labels anchor on every point glyph, before or after the shape is chosen`, () => {
    const circle = anchors(make(kind).createMarkLabels());
    assert.ok(circle.length > 0);
    for (const shape of POINT_SHAPES) {
      assert.deepEqual(anchors(make(kind).encodeShape({ value: shape }).createMarkLabels()), circle, `${shape} then labels`);
      assert.deepEqual(anchors(make(kind).createMarkLabels().encodeShape({ value: shape })), circle, `labels then ${shape}`);
    }
  });

  test(`${kind} labels survive constant size, colour and opacity on a non-circle glyph`, () => {
    const count = anchors(make(kind).createMarkLabels()).length;
    for (const [op, args] of [["encodeSize", { value: 90 }], ["encodeColor", { value: "#aa3300" }], ["encodeOpacity", { value: 0.4 }]]) {
      const styled = make(kind).encodeShape({ value: "star" })[op](args);
      assert.equal(anchors(styled.createMarkLabels()).length, count, `star, ${op}, then labels`);
      assert.equal(anchors(make(kind).createMarkLabels().encodeShape({ value: "triangle-up" })[op](args)).length, count, `labels, triangle, ${op}`);
    }
  });
}

test("labels follow a field-mapped shape to each glyph's own anchor", () => {
  const circle = anchors(make("scatter").createMarkLabels());
  assert.deepEqual(anchors(make("scatter").encodeShape({ field: "group" }).createMarkLabels()), circle);
});
