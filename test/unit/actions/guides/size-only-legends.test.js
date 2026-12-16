import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

const values = Object.freeze([
  Object.freeze({ x: 1, y: 2, magnitude: 10, group: "A" }),
  Object.freeze({ x: 2, y: 3, magnitude: 20, group: "B" }),
  Object.freeze({ x: 3, y: 5, magnitude: 30, group: "A" })
]);

function sizeBase() {
  return chart()
    .createCanvas({ margin: { right: 180 } })
    .createData({ values })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" })
    .encodeSize({ field: "magnitude" });
}

function assertSizeLegend(program, count) {
  assert.deepEqual(program.semanticSpec.guides.legend.size, {
    scale: "size",
    title: "magnitude"
  });
  assert.equal(program.graphicSpec.objects.sizeLegendSymbols.items.length, count);
  assert.equal(program.graphicSpec.objects.sizeLegendLabels.items.length, count);
  const radii = program.graphicSpec.objects.sizeLegendSymbols.items.map(
    item => item.properties.radius
  );
  assert.equal(radii.every((value, index) => index === 0 || value > radii[index - 1]), true);
  assert.deepEqual(
    program.graphicSpec.objects.sizeLegendLabels.items.map(
      item => item.properties.text
    ),
    count === 4 ? ["10", "16.7", "23.3", "30"] : ["10", "15", "20", "25", "30"]
  );
}

test("rejects size legend counts above the generated item limit", () => {
  assert.throws(
    () => sizeBase().createLegend({ channels: ["size"], count: 10_001 }),
    /must not exceed 10000/
  );
  const existing = sizeBase()
    .encodeColor({ field: "group" })
    .encodeShape({ field: "group" })
    .createLegend({ target: "points", count: 3 });
  assert.throws(
    () => existing.editLegend({ count: 10_001 }),
    /must not exceed 10000/
  );
});

test("creates an explicit standalone size legend for a point mark", () => {
  const base = sizeBase();
  const program = base.createLegend({
    target: "points",
    channels: ["size"],
    position: "right",
    count: 4
  });

  assertSizeLegend(program, 4);
  assert.equal(program.semanticSpec.guides.legend.series, undefined);
  assert.equal(program.semanticSpec.guides.legend.color, undefined);
  assert.equal(base.semanticSpec.guides.legend?.size, undefined);
});

test("keeps extreme size legend samples and close-value labels distinct", () => {
  for (const domain of [[-1e308, 1e308], [1e15, 1e15 + 1]]) {
    const extreme = chart()
      .createCanvas({ width: 760, height: 460, margin: { right: 260 } })
      .createData({
        values: domain.map((magnitude, index) => ({ x: index, y: index, magnitude }))
      })
      .createPointMark({ id: "points" })
      .encodeX({ field: "x" })
      .encodeY({ field: "y" })
      .encodeSize({ field: "magnitude", scale: { domain, range: [24, 196] } })
      .createLegend({ channels: ["size"] });
    const labels = extreme.graphicSpec.objects.sizeLegendLabels.items.map(
      item => item.properties.text
    );
    assert.equal(new Set(labels).size, 5);
  }
});

test("infers one standalone size target with createLegend and createGuides", () => {
  const inferred = sizeBase().createLegend({ channels: ["size"], count: 4 });
  const automatic = sizeBase().createGuides();

  assertSizeLegend(inferred, 4);
  assertSizeLegend(automatic, 5);
  assert.ok(automatic.semanticSpec.guides.axis.x);
  assert.ok(automatic.semanticSpec.guides.axis.y);
});

test("requires a target for multiple size points and accepts an explicit one", () => {
  const multiple = sizeBase()
    .createPointMark({ id: "other" })
    .encodeX({ target: "other", field: "x", scale: { id: "otherX" } })
    .encodeY({ target: "other", field: "y", scale: { id: "y" } })
    .encodeSize({
      target: "other",
      field: "magnitude",
      scale: { id: "otherSize" }
    });

  assert.throws(
    () => multiple.createLegend({ channels: ["size"] }),
    /explicit target/
  );
  const explicit = multiple.createLegend({
    target: "other",
    channels: ["size"],
    count: 3
  });
  assert.equal(explicit.guideConfigs.legend.size.target, "other");
  assert.equal(explicit.graphicSpec.objects.sizeLegendSymbols.items.length, 3);
});

test("keeps composite point series and size legend dispatch unchanged", () => {
  const program = sizeBase()
    .encodeColor({ field: "group" })
    .encodeShape({ field: "group" })
    .createLegend({ target: "points", position: "right", count: 4 });

  assert.ok(program.semanticSpec.guides.legend.series);
  assertSizeLegend(program, 4);
  assert.equal(sizeBase().editCanvas({ margin: { left: 180 } })
    .createLegend({ channels: ["size"], position: "left" }).guideConfigs.legend.size.position, "left");
});

test("bounds ordinal size legends with an ellipsis-count summary", () => {
  const categories = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const source = chart()
    .createCanvas({ width: 640, height: 480, margin: { right: 220 } })
    .createData({ values: categories.map((category, index) => ({ x: index, y: index, category })) })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" })
    .encodeSize({ field: "category", fieldType: "nominal", scale: { domain: categories } });
  const bounded = source.createLegend({
    channels: ["size"],
    overflow: { maxItems: 3, summary: "ellipsis-count" }
  });

  assert.deepEqual(
    bounded.graphicSpec.objects.sizeLegendLabels.items.map(item => item.properties.text),
    ["A", "B", "C", "…5 entries"]
  );
  assert.equal(bounded.graphicSpec.objects.sizeLegendSymbols.items.length, 3);
  assert.deepEqual(bounded.resolvedScales.size.domain, categories);
  assert.deepEqual(bounded.guideConfigs.legend.size.overflow,
    { maxItems: 3, summary: "ellipsis-count" });

  const edited = bounded.editLegend({ overflow: { maxItems: 5 } });
  assert.deepEqual(
    edited.graphicSpec.objects.sizeLegendLabels.items.map(item => item.properties.text),
    ["A", "B", "C", "D", "E", "…3 entries"]
  );
  assert.equal(edited.graphicSpec.objects.sizeLegendSymbols.items.length, 5);
  assert.deepEqual(edited.resolvedScales.size.domain, categories);

  const snapshot = stateSnapshot(bounded);
  for (const overflow of [null, {}, { maxItems: 0 }, { maxItems: 1.5 },
    { maxItems: 2, summary: "truncate" }]) {
    assert.throws(() => bounded.editLegend({ overflow }));
    assertStateUnchanged(bounded, snapshot);
  }
  assert.throws(() => sizeBase().createLegend({
    channels: ["size"], overflow: { maxItems: 2 }
  }), /requires an ordinal scale/);
});
