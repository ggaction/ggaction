import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// An encoder said again changes only what the request states: every option it
// already had and the request leaves out stays, and the plot that owns the
// mark records the same thing the encoding shows, so a later editPlot keeps it.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, w: 1 + (n % 4), t: 15 + n * 0.5 });
  }
}
const base = () => chart().createCanvas({ width: 420, height: 320 }).createData({ id: "d", values: rows });
const layer = program => program.semanticSpec.layers.find(item => item.id === "p");
const transformOf = program => program.semanticSpec.datasets.find(item => item.id === layer(program).data).transform[0];

test("a restated histogram keeps its weight, bins and stack, and its plot records the same", () => {
  const weighted = base().createHistogram({ id: "p", field: "v", weight: { field: "w", kind: "frequency" } });
  const stepped = base().createHistogram({ id: "p", field: "v", binStep: 5 });
  const filled = base().createHistogram({ id: "p", field: "v", color: "s", stack: "normalize" });
  for (const [label, program, request, expect] of [
    ["field and bins", weighted, { field: "v", maxBins: 6 }, x => x.weight?.field === "w" && x.bin.maxBins === 6],
    ["bins alone", weighted, { maxBins: 6 }, x => x.weight?.field === "w" && x.bin.maxBins === 6],
    ["field alone", stepped, { field: "v" }, x => x.bin.step === 5],
    ["a stacked histogram", filled, { maxBins: 6 }, x => x.bin.maxBins === 6]
  ]) {
    const restated = program.encodeHistogram(request);
    assert.ok(expect(layer(restated).encoding.x), `${label}: ${JSON.stringify(layer(restated).encoding.x)}`);
    assert.deepEqual(layer(restated).layout, layer(program).layout, `${label}: stack kept`);
    const edited = restated.editPlot({ target: "p", color: "s" });
    assert.ok(expect(layer(edited).encoding.x), `${label}: a later editPlot keeps the restated histogram`);
  }
  const unweighted = weighted.encodeHistogram({ maxBins: 6, weight: undefined });
  assert.equal(layer(unweighted).encoding.x.weight, undefined);
  assert.equal(layer(unweighted.editPlot({ target: "p", color: "s" })).encoding.x.weight, undefined);
});

test("a histogram told one kind of bins drops the other kinds, through the encoder and through editPlot", () => {
  const stepped = base().createHistogram({ id: "p", field: "v", binStep: 5 });
  for (const program of [stepped.encodeHistogram({ maxBins: 6 }), stepped.editPlot({ target: "p", maxBins: 6 })]) {
    assert.deepEqual(layer(program).encoding.x.bin, { maxBins: 6 });
  }
  assert.throws(() => stepped.encodeHistogram({ maxBins: 6, binStep: 2 }), error =>
    getErrorDetails(error)?.code === "invalid-option" && getErrorDetails(error)?.candidates?.includes("binStep"));
  assert.throws(() => base().createBarMark({ id: "p" }).encodeHistogram({ maxBins: 6 }), error =>
    getErrorDetails(error)?.code === "invalid-option" && getErrorDetails(error)?.optionPath === "field");
});

test("a restated density or Horizon revises the transform it draws and keeps the rest", () => {
  const density = base().createDensityPlot({ id: "p", field: "v", bandwidth: 2 });
  assert.equal(transformOf(density.encodeDensity({ field: "v" })).bandwidth, 2);
  const widened = density.encodeDensity({ bandwidth: 3 });
  assert.equal(transformOf(widened).bandwidth, 3);
  assert.equal(transformOf(widened).field, "v");
  assert.equal(transformOf(widened.editPlot({ target: "p", color: "s" })).bandwidth, 3);
  assert.throws(() => density.encodeDensity({ as: ["a", "b"] }), error =>
    getErrorDetails(error)?.code === "invalid-option" && getErrorDetails(error)?.optionPath === "as" &&
    getErrorDetails(error)?.candidates.includes("bandwidth"));

  const horizon = base().createHorizonPlot({ id: "p", x: "t", y: "v", bands: 3 });
  const banded = horizon.encodeHorizon({ bands: 4 });
  assert.equal(transformOf(banded).bands, 4);
  assert.equal(transformOf(banded).y.field, "v");
  assert.equal(transformOf(banded.editPlot({ target: "p", x: "t" })).bands, 4);
});

// encoder -> [build a mark that encodes the channel with a field, a restating
// request without the field, a check on the restated encoding]
const FIELD_ENCODERS = {
  encodeColor: [b => b.createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }), { palette: "set2" }, "color"],
  encodeStroke: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }).encodeStroke({ field: "s" }), { scale: { palette: "set2" } }, "stroke"],
  encodeSize: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }).encodeSize({ field: "w" }), { scale: { range: [10, 200] } }, "size"],
  encodeShape: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }).encodeShape({ field: "s" }), { scale: { range: ["circle", "square", "diamond"] } }, "shape"],
  encodeOpacity: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }).encodeOpacity({ field: "w" }), { scale: { range: [0.2, 1] } }, "opacity"],
  encodeStrokeDash: [b => b.createLinePlot({ id: "p", x: "t", y: "v" }).encodeGroup({ field: "s" }).encodeStrokeDash({ field: "s" }), { fieldType: "nominal" }, "strokeDash"],
  encodeAngle: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }).encodeShape({ value: "triangle-up" }).encodeAngle({ field: "w" }), { fieldType: "quantitative" }, "angle"],
  encodeText: [b => b.createTextMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" }).encodeText({ field: "c" }), { format: "upper" }, "text"],
  encodeGroup: [b => b.createLinePlot({ id: "p", x: "t", y: "v" }).encodeGroup({ field: "s" }), { fieldType: "nominal" }, "group"]
};

for (const [encoder, [build, request, channel]] of Object.entries(FIELD_ENCODERS)) {
  test(`${encoder} said again without a field keeps the field it encodes`, () => {
    const program = build(base());
    const before = layer(program).encoding[channel];
    assert.ok(before?.field !== undefined, `${encoder} starts from a field`);
    let restated;
    try {
      restated = program[encoder]({ target: "p", ...request });
    } catch (error) {
      // An option the encoder refuses for its own reason is not a lost field.
      assert.doesNotMatch(error.message, /requires exactly one of/);
      return;
    }
    assert.equal(layer(restated).encoding[channel].field, before.field);
    assert.equal(layer(restated).encoding[channel].fieldType, before.fieldType);
  });
}

test("an encoder told nothing but its target, or given no field where none is encoded, refuses with a typed option error", () => {
  const scatter = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s" });
  for (const [program, encoder] of [
    [scatter, "encodeColor"], [scatter, "encodeSize"], [scatter, "encodeShape"], [scatter, "encodeOpacity"],
    [scatter, "encodeStroke"], [base().createLinePlot({ id: "p", x: "t", y: "v" }), "encodeGroup"],
    [base().createLinePlot({ id: "p", x: "t", y: "v" }), "encodeStrokeDash"]
  ]) {
    for (const request of [{}, { target: "p" }]) {
      assert.throws(() => program[encoder](request), error =>
        /requires exactly one of/.test(error.message) &&
        getErrorDetails(error)?.code === "invalid-option" && getErrorDetails(error)?.optionPath === "field", encoder);
    }
  }
  assert.throws(() => base().createScatterPlot({ id: "p", x: "u", y: "v" }).encodeColor({ palette: "set2" }), error =>
    getErrorDetails(error)?.optionPath === "field");
});
