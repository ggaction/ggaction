import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { chart as basicChart } from "ggaction/basic";
import { getErrorDetails } from "ggaction/diagnostics";

// A histogram is turned the same way however it was made. encodeHistogram
// said again with the other orientation transposes the histogram it finds
// (the turn editPlot({ orientation }) makes for a createHistogram plot), and
// keeps what the restatement leaves out: the field, the bins, the colour, the
// stack.
const rows = Array.from({ length: 40 }, (_, index) => ({ v: 1 + (index * 7) % 23, g: "abc"[index % 3], w: 1 + index % 4 }));
const base = () => chart().createCanvas({ width: 500, height: 360 }).createData({ id: "d", values: rows });
const assembled = (options = {}) => base().createBarMark({ id: "h", data: "d" }).encodeHistogram({ target: "h", field: "v", ...options });
const facade = (options = {}) => base().createHistogram({ id: "h", data: "d", field: "v", guides: false, ...options });
const layer = program => program.semanticSpec.layers.find(candidate => candidate.id === "h");
const bars = program => program.graphicSpec.objects.h.items.map(item => {
  const { x, y, width, height, fill } = item.properties;
  return { x, y, width, height, fill };
});
// The bins and their counts, read from the drawn bars: [bin start, bin end, count].
const bins = program => {
  const binned = layer(program).encoding.x.bin !== undefined ? "x" : "y";
  const [position, length, measure, extent] = binned === "x" ? ["x", "width", "y", "height"] : ["y", "height", "x", "width"];
  const scale = program.resolvedScales[layer(program).encoding[binned].scale];
  const count = program.resolvedScales[layer(program).encoding[binned === "x" ? "y" : "x"].scale];
  const invert = (resolved, pixel) => resolved.domain[0] + (pixel - resolved.range[0]) /
    (resolved.range[1] - resolved.range[0]) * (resolved.domain[1] - resolved.domain[0]);
  return program.graphicSpec.objects.h.items.map(item => {
    const start = invert(scale, item.properties[position]), end = invert(scale, item.properties[position] + item.properties[length]);
    const low = invert(count, item.properties[measure]), high = invert(count, item.properties[measure] + item.properties[extent]);
    return [Math.min(start, end), Math.max(start, end), Math.abs(high - low)].map(value => Math.round(value * 1e6) / 1e6);
  }).sort((left, right) => left[0] - right[0] || left[2] - right[2]);
};
const positions = program => Object.fromEntries(["x", "y"].map(channel => {
  const { field, bin, aggregate, stack, scale } = layer(program).encoding[channel];
  return [channel, { field, bin, aggregate, stack, scale: program.resolvedScales[scale] }];
}));
const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};

test("a histogram made from a bar mark and its encoder is turned by restating the orientation", () => {
  const vertical = assembled();
  const turned = vertical.encodeHistogram({ target: "h", field: "v", orientation: "horizontal" });
  const reference = facade().editPlot({ orientation: "horizontal" });

  assert.equal(layer(vertical).encoding.x.bin !== undefined, true);
  assert.equal(layer(turned).encoding.y.bin !== undefined, true);
  assert.equal(layer(turned).encoding.x.bin, undefined);
  assert.deepEqual(positions(turned), positions(reference));
  assert.deepEqual(bars(turned), bars(reference));
  assert.deepEqual(turned.resolvedScales, reference.resolvedScales);
  // The same bins with the same counts as before the turn, on the other axis.
  assert.deepEqual(bins(turned), bins(vertical));
  assert.deepEqual(turned.resolvedScales.y.domain, vertical.resolvedScales.x.domain);
  assert.deepEqual(turned.resolvedScales.x.domain, vertical.resolvedScales.y.domain);
  // The histogram made horizontal in the first place is the same chart.
  const direct = base().createBarMark({ id: "h", data: "d" }).encodeHistogram({ target: "h", field: "v", orientation: "horizontal" });
  assert.deepEqual(bars(turned), bars(direct));
  assert.deepEqual(vertical.semanticSpec.layers[0].encoding.x.field, "v", "the program it was appended to is unchanged");
});

test("a restatement that names only the orientation keeps the field and the bins", () => {
  const vertical = assembled({ maxBins: 5 });
  const turned = vertical.encodeHistogram({ target: "h", orientation: "horizontal" });
  const reference = facade({ maxBins: 5 }).editPlot({ orientation: "horizontal" });

  assert.equal(layer(turned).encoding.y.field, "v");
  assert.deepEqual(layer(turned).encoding.y.bin, layer(vertical).encoding.x.bin);
  assert.deepEqual(bins(turned), bins(vertical));
  assert.deepEqual(bars(turned), bars(reference));
  assert.deepEqual(turned.resolvedScales, reference.resolvedScales);
  // The only bar mark is the target when none is named.
  assert.deepEqual(bars(vertical.encodeHistogram({ orientation: "horizontal" })), bars(turned));
});

test("turning back gives the histogram it started as", () => {
  for (const options of [{}, { binStep: 4 }, { binBoundaries: [0, 6, 12, 18, 24] }]) {
    const vertical = assembled(options);
    const back = vertical.encodeHistogram({ target: "h", orientation: "horizontal" })
      .encodeHistogram({ target: "h", orientation: "vertical" });
    assert.deepEqual(positions(back), positions(vertical), JSON.stringify(options));
    assert.deepEqual(bars(back), bars(vertical), JSON.stringify(options));
    assert.deepEqual(back.resolvedScales, vertical.resolvedScales, JSON.stringify(options));
  }
  // The orientation it already has changes nothing.
  const vertical = assembled();
  assert.deepEqual(bars(vertical.encodeHistogram({ target: "h", orientation: "vertical" })), bars(vertical));
});

test("a turn keeps the colour, the stack, the weight, and the guides, and moves the guides with their axes", () => {
  const coloured = assembled({ maxBins: 6, stack: "normalize" }).encodeColor({ target: "h", field: "g" }).createGuides();
  const turned = coloured.encodeHistogram({ target: "h", orientation: "horizontal" });
  const reference = base().createHistogram({ id: "h", data: "d", field: "v", maxBins: 6, stack: "normalize", color: "g" })
    .editPlot({ orientation: "horizontal" });

  assert.equal(layer(turned).encoding.color.field, "g");
  assert.equal(layer(coloured).layout.mode, "fill");
  assert.equal(layer(turned).layout.mode, "fill");
  assert.deepEqual(turned.resolvedScales.color, coloured.resolvedScales.color);
  assert.deepEqual(bars(turned), bars(reference));
  assert.deepEqual(turned.resolvedScales, reference.resolvedScales);
  assert.deepEqual(bins(turned), bins(coloured));
  const text = (program, id) => program.graphicSpec.objects[id].properties.text;
  assert.equal(text(coloured, "xAxisTitle"), "v");
  assert.equal(text(turned, "yAxisTitle"), "v");
  assert.equal(text(turned, "xAxisTitle"), text(coloured, "yAxisTitle"));
  assert.deepEqual(Object.keys(turned.graphicSpec.objects).filter(id => /Legend/.test(id)),
    Object.keys(coloured.graphicSpec.objects).filter(id => /Legend/.test(id)));
  // A histogram without guides gains none by turning.
  assert.deepEqual(Object.keys(assembled().encodeHistogram({ orientation: "horizontal" }).graphicSpec.objects)
    .filter(id => /Axis|Grid/.test(id)), []);

  const weighted = assembled({ weight: { field: "w", kind: "frequency" } });
  const weightedTurned = weighted.encodeHistogram({ target: "h", orientation: "horizontal" });
  assert.deepEqual(layer(weightedTurned).encoding.y.weight, layer(weighted).encoding.x.weight);
  assert.equal(layer(weightedTurned).encoding.y.weight.field, "w");
  assert.deepEqual(bins(weightedTurned), bins(weighted));
});

test("a turn keeps every stack the encoder draws", () => {
  for (const stack of ["zero", "normalize", null]) {
    const coloured = assembled({ maxBins: 6, stack }).encodeColor({ target: "h", field: "g" });
    const turned = coloured.encodeHistogram({ target: "h", orientation: "horizontal" });
    const direct = base().createBarMark({ id: "h", data: "d" })
      .encodeHistogram({ target: "h", field: "v", maxBins: 6, stack, orientation: "horizontal" }).encodeColor({ target: "h", field: "g" });
    assert.equal(layer(turned).layout.mode, layer(coloured).layout.mode, String(stack));
    assert.deepEqual(bars(turned), bars(direct), String(stack));
  }
});

test("a scale stated for the measured field goes to the other axis with it, however the histogram was made", () => {
  const xScale = { domain: [0, 40] };
  const turnedAssembled = assembled({ maxBins: 6, xScale }).encodeHistogram({ target: "h", orientation: "horizontal" });
  const turnedPlot = facade({ maxBins: 6, xScale }).editPlot({ orientation: "horizontal" });
  for (const turned of [turnedAssembled, turnedPlot]) {
    assert.deepEqual(turned.resolvedScales.y.domain, [0, 40]);
    assert.deepEqual(turned.resolvedScales.x.domain, assembled({ maxBins: 6, xScale }).resolvedScales.y.domain);
  }
  assert.deepEqual(bars(turnedAssembled), bars(turnedPlot));
  // Turned back, the scale is the x scale again.
  const back = turnedPlot.editPlot({ orientation: "vertical" });
  assert.deepEqual(back.resolvedScales.x.domain, [0, 40]);
  assert.deepEqual(bars(back), bars(facade({ maxBins: 6, xScale })));
  // A scale the turning request states is the scale of the turned plot.
  const restated = facade({ maxBins: 6, xScale }).editPlot({ orientation: "horizontal", xScale: { domain: [0, 20] } });
  assert.deepEqual(restated.resolvedScales.x.domain, [0, 20]);
  assert.deepEqual(restated.resolvedScales.y.domain, [0, 40]);
});

test("a turn stated with other changes makes both", () => {
  const vertical = assembled();
  const turned = vertical.encodeHistogram({ target: "h", orientation: "horizontal", maxBins: 4 });
  const reference = base().createBarMark({ id: "h", data: "d" })
    .encodeHistogram({ target: "h", field: "v", orientation: "horizontal", maxBins: 4 });
  assert.deepEqual(bars(turned), bars(reference));
  assert.deepEqual(turned.resolvedScales, reference.resolvedScales);
  assert.throws(() => vertical.encodeHistogram({ target: "h", orientation: "horizontal", maxBins: 0 }));
  assert.throws(() => vertical.encodeHistogram({ target: "h", orientation: "diagonal" }), /orientation must be "vertical" or "horizontal"/);
});

test("editPlot turns the assembled histogram too, and a createHistogram plot takes the encoder's turn", () => {
  const vertical = assembled({ maxBins: 5 });
  const byEncoder = vertical.encodeHistogram({ target: "h", orientation: "horizontal" });
  const byPlot = vertical.editPlot({ target: "h", orientation: "horizontal" });
  assert.deepEqual(bars(byPlot), bars(byEncoder));
  assert.deepEqual(byPlot.resolvedScales, byEncoder.resolvedScales);
  assert.deepEqual(layer(byPlot).encoding.y.bin, layer(vertical).encoding.x.bin);

  const plot = facade();
  assert.deepEqual(bars(plot.encodeHistogram({ orientation: "horizontal" })), bars(plot.editPlot({ orientation: "horizontal" })));
});

test("a program without editPlot refuses the turn by naming it", () => {
  const vertical = basicChart().createCanvas({ width: 500, height: 360 }).createData({ id: "d", values: rows })
    .createBarMark({ id: "h", data: "d" }).encodeHistogram({ target: "h", field: "v" });
  const refused = details(() => vertical.encodeHistogram({ target: "h", orientation: "horizontal" }));
  assert.equal(refused.code, "incompatible-resource");
  assert.equal(refused.reason, "orientation-turn");
  assert.equal(refused.optionPath, "orientation");
  assert.equal(refused.target, "h");
  assert.equal(refused.use, undefined, "a call the program lacks is said in the message only");
  assert.match(refused.message, /editPlot\(\{ target: "h", orientation: "horizontal" \}\)/);
  // What the entry does have still works: the same orientation, other bins.
  assert.equal(vertical.encodeHistogram({ target: "h", orientation: "vertical", maxBins: 4 }).semanticSpec.layers[0].encoding.x.field, "v");
});

test("bars binned along a position and measured by a statistic turn like the bar plot made of them", () => {
  const properties = program => program.graphicSpec.objects.h.items.map(item => item.properties);
  const bin = { maxBins: 4 };
  const measured = { field: "w", aggregate: "mean" };
  const bars = base().createBarMark({ id: "h", data: "d" }).encodeX({ target: "h", field: "v", bin }).encodeY({ target: "h", ...measured });
  const plot = base().createBarPlot({ id: "h", data: "d", x: { field: "v", bin }, y: measured, guides: false });
  const turned = bars.editPlot({ target: "h", orientation: "horizontal" });
  const reference = plot.editPlot({ orientation: "horizontal" });
  assert.deepEqual(layer(turned).encoding.y.bin, bin);
  assert.equal(layer(turned).encoding.x.aggregate, "mean");
  assert.deepEqual(properties(turned), properties(reference));
  assert.deepEqual(turned.resolvedScales, reference.resolvedScales);
  const back = turned.editPlot({ target: "h", orientation: "vertical" });
  assert.deepEqual(properties(back), properties(bars));
  assert.deepEqual(back.resolvedScales, bars.resolvedScales);
});
