import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { resolveTextBounds } from "../../../../src/core/textMetrics.js";
import { assertClose } from "../../../support/numeric-assertions.js";

const rows = scale => Array.from({ length: 40 }, (_, index) => ({ x: index, y: (index * 7) % 19, m: index * scale + 0.123456 }));

function plot({ scale = 1, width = 640, height = 400, position, channel = "color" } = {}) {
  const base = chart().createCanvas({ width, height }).createData({ values: rows(scale) })
    .createScatterPlot({ id: "points", x: "x", y: "y", guides: channel === "color" ? undefined : false,
      ...(channel === "color" ? { color: { field: "m", fieldType: "quantitative" } } : {}) });
  const encoded = channel === "color" ? base
    : base.encodeStroke({ target: "points", field: "m", fieldType: "quantitative" }).createLegend({ channels: ["stroke"] });
  return position === undefined ? encoded : encoded.editLegend({ position });
}

const labels = (program, channel = "color") => program.graphicSpec.objects[`${channel}GradientLabels`].items.map(item => item.properties);

function separation(program, channel = "color") {
  const bounds = labels(program, channel).map(label => resolveTextBounds(label, program.materializationConfigs.textMetrics));
  const vertical = new Set(labels(program, channel).map(label => label.x)).size === 1;
  const [start, end] = vertical ? ["top", "bottom"] : ["left", "right"];
  bounds.sort((a, b) => a[start] - b[start]);
  return Math.min(...bounds.slice(1).map((bound, index) => bound[start] - bounds[index][end]));
}

const numbers = (program, channel) => labels(program, channel).map(label => Number(label.text));

for (const position of ["bottom", "top", "right", "left"]) {
  for (const scale of [1, 1234567.891]) {
    for (const [width, height] of [[640, 400], [320, 240], [200, 150]]) {
      test(`a ${position} gradient legend keeps its labels apart for values of size ${scale} on ${width}x${height}`, () => {
        const program = plot({ scale, width, height, position });
        const texts = labels(program).map(label => label.text);
        assert.ok(texts.length >= 2, "the extent stays labelled");
        assert.ok(separation(program) >= 4 - 1e-8, `labels run together: ${texts.join(" | ")}`);
        const values = numbers(program);
        assert.ok(values[0] < 1 && values.at(-1) > 30 * scale, "both ends of the domain are labelled");
      });
    }
  }
}

test("labels left out of a linear gradient leave the rest evenly placed", () => {
  const program = plot({ position: "bottom" });
  const at = labels(program).map(label => label.x);
  const steps = at.slice(1).map((x, index) => x - at[index]);
  for (const step of steps) assertClose(step, steps[0], { tolerance: 1e-6, message: `uneven steps: ${steps}` });
  assert.equal(program.graphicSpec.objects.colorGradientTicks.items.length, at.length, "one tick per label");
});

test("a gradient with room for every label keeps every label", () => {
  assert.equal(labels(plot({ position: "right" })).length, 5);
  assert.equal(labels(plot({ scale: 1234567.891, position: "right" })).length, 5);
});

test("labels the author listed are drawn as listed, close or not", () => {
  const program = plot({ scale: 1234567.891, position: "bottom" })
    .editLegend({ values: [0.123456, 12000000, 24000000, 36000000, 48000000] });
  assert.equal(labels(program).length, 5);
});

test("a stroke gradient keeps its labels apart the same way", () => {
  const program = plot({ scale: 1234567.891, channel: "stroke" }).editLegend({ position: "bottom" });
  assert.ok(separation(program, "stroke") >= 4 - 1e-8);
  assert.ok(labels(program, "stroke").length >= 2);
});
