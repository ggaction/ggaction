import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";

// A combination asked of a mark whose legend already explains some of its
// channels changes that legend, as editLegend does. A create never leaves an
// earlier block beside a new one that explains the same channel.

const rows = Array.from({ length: 12 }, (_, i) => ({ x: i, y: (i * 7) % 11, k: ["p", "q", "r"][i % 3] }));
const ordinalSize = { field: "k", fieldType: "ordinal", scale: { type: "ordinal", range: [40, 90, 160] } };
const scatter = encodings => chart().createCanvas({ width: 640, height: 420, margin: { top: 40, left: 60, bottom: 60, right: 240 } })
  .createData({ values: rows }).createScatterPlot({ id: "plot", x: "x", y: "y", size: ordinalSize, ...encodings });
const blocks = program => Object.entries(program.guideConfigs.legend ?? {})
  .map(([kind, config]) => [kind, config.channels ?? null, config.combine ?? null]).sort();
const quantitative = () => chart().createCanvas({ width: 1000, height: 800, margin: 250 })
  .createData({ values: [{ x: 0, y: 0, v: 0 }, { x: 1, y: 1, v: 10 }] })
  .createPointMark({ id: "p" }).encodeX({ field: "x" }).encodeY({ field: "y" })
  .encodeColor({ field: "v", fieldType: "quantitative", scale: { domain: [0, 10], range: ["black", "white"] } })
  .encodeSize({ field: "v", scale: { domain: [0, 10], range: [Math.PI, 9 * Math.PI] } });

for (const encodings of [{ shape: "k" }, { shape: "k", color: "k" }]) {
  test(`createLegend size-shape moves shape and size into one block (${Object.keys(encodings).join(", ")})`, () => {
    const program = scatter(encodings);
    const edited = program.editLegend({ target: "plot", combine: "size-shape" });
    assert.deepEqual(blocks(program.createLegend({ combine: "size-shape" })), blocks(edited));
    assert.deepEqual(blocks(program.createLegend({ target: "plot", combine: "size-shape" })), blocks(edited));
    assert.ok(blocks(edited).some(([kind, channels, combine]) => kind === "series" && combine === "size-shape" &&
      channels.includes("shape") && channels.includes("size")));
    assert.ok(!blocks(edited).some(([kind]) => kind === "size"));
  });
}

test("createLegend separate splits a combined block instead of adding a second size block", () => {
  const combined = scatter({ shape: "k" }).editLegend({ target: "plot", combine: "size-shape" });
  assert.deepEqual(blocks(combined.createLegend({ combine: "separate" })), blocks(combined.editLegend({ target: "plot", combine: "separate" })));
  const colorSize = quantitative().createLegend({ combine: "color-size" });
  assert.deepEqual(blocks(colorSize.createLegend({ combine: "separate" })), [["gradient", null, null], ["size", null, null]]);
});

test("createLegend color-size combines a mark's existing color legend", () => {
  const program = quantitative().createLegend();
  assert.deepEqual(blocks(program.createLegend({ combine: "color-size" })), [["colorSize", null, "color-size"]]);
  assert.deepEqual(blocks(program.editLegend({ combine: "color-size" })), [["colorSize", null, "color-size"]]);
});

test("a legend a combined block already explains is not drawn again", () => {
  const combined = quantitative().createLegend({ combine: "color-size" });
  assert.deepEqual(combined.createLegend().graphicSpec, combined.graphicSpec);
  const fused = scatter({ shape: "k" }).editLegend({ target: "plot", combine: "size-shape" });
  assert.deepEqual(blocks(fused.createLegend({ target: "plot", channels: ["size"] })), blocks(fused));
});

test("size-shape takes channels beyond shape and size as blocks of their own, and refuses a list without them", () => {
  const program = scatter({ shape: "k", color: "k" }).removeLegend();
  assert.deepEqual(blocks(program.createLegend({ channels: ["color", "shape", "size"], combine: "size-shape" })),
    [["color", ["color"], null], ["series", ["shape", "size"], "size-shape"]]);
  for (const call of [() => program.createLegend({ channels: ["color", "size"], combine: "size-shape" }),
    () => scatter({ shape: "k" }).editLegend({ target: "plot", channels: ["size"], combine: "size-shape" })]) {
    let caught;
    try { call(); } catch (error) { caught = error; }
    assert.deepEqual([getErrorDetails(caught)?.code, getErrorDetails(caught)?.optionPath], ["invalid-option", "channels"]);
  }
});

test("options a legend block does not have are refused typed, and the call they name works", () => {
  const categorical = scatter({ color: "k" });
  const refusal = call => { try { call(); } catch (error) { return getErrorDetails(error); } return undefined; };
  for (const [option, value] of [["gradient", { length: 120 }], ["count", 3], ["representation", "symbols"], ["clipHeight", 30]]) {
    const details = refusal(() => scatter({ shape: "k", color: "k" }).removeLegend().createLegend({ channels: ["color"] })
      .editLegend({ target: "plot", [option]: value }));
    assert.deepEqual([details?.code, details?.optionPath], ["invalid-option", option], option);
  }
  const values = refusal(() => categorical.editLegend({ target: "plot", values: [1, 2] }));
  assert.deepEqual([values.code, values.optionPath, values.use], ["invalid-option", "values", "editLegendBlock"]);
  const sampled = chart().createCanvas({ width: 640, height: 420, margin: { top: 40, left: 60, bottom: 60, right: 240 } })
    .createData({ values: rows.map((row, i) => ({ ...row, w: i })) }).createScatterPlot({ id: "plot", x: "x", y: "y", color: "k", size: "w" });
  assert.equal(refusal(() => sampled.editLegend({ target: "plot", values: [2, 6] }))?.use, "editLegendBlock");
  assert.doesNotThrow(() => sampled.editLegendBlock({ target: "plot", channel: "size", values: [2, 6] }));
});

for (const position of ["bottom", "left", "top"]) {
  test(`blocks that share the ${position} edge keep it when combined`, () => {
    const placed = scatter({ shape: "k", color: "k" }).editLegend({ position });
    for (const combined of [placed.editLegend({ target: "plot", combine: "size-shape" }), placed.createLegend({ combine: "size-shape" })]) {
      assert.ok(Object.values(combined.guideConfigs.legend).every(config => config.position === position), position);
    }
  });
}
