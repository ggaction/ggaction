import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { inspectProgram } from "../../../../src/inspection.js";
import { serializeProgram } from "../../../../src/persistence.js";

// A legend setting the channel's legend now cannot show (a categorical
// legend's symbol on a gradient, a gradient's count on bins, a scatter's
// point symbol on the line legend the plot has as a line) waits, is reported
// with the call that brings it back, and is shown again when that legend is
// back, whichever request changed the legend.

const rows = [
  { x: 0, y: 0, g: "a", v: 35 },
  { x: 1, y: 1, g: "b", v: 60 },
  { x: 2, y: 0, g: "a", v: 85 },
  { x: 3, y: 2, g: "b", v: 50 }
];
const canvas = { width: 800, height: 600, margin: 120 };
const symbol = { layers: [{ type: "point", size: 9 }] };
const waiting = program => inspectProgram(program).findings.filter(finding => finding.reason === "legend-setting-waiting");
const sizeOf = (program, kind) => program.guideConfigs.legend[kind].symbol.layers[0].size;

function points() {
  return chart().createCanvas(canvas).createData({ id: "d", values: rows })
    .createPointMark({ id: "pts" }).encodeX({ target: "pts", field: "x" }).encodeY({ target: "pts", field: "y" });
}

for (const channel of ["color", "stroke"]) {
  const encode = `encode${channel[0].toUpperCase()}${channel.slice(1)}`;
  test(`a ${channel} legend's symbol waits through ${encode} and comes back`, () => {
    const custom = points()[encode]({ target: "pts", field: "g" })
      .createLegend({ target: "pts", channels: [channel], symbol });
    const before = serializeProgram(custom);
    const continuous = custom[encode]({ target: "pts", field: "v", fieldType: "quantitative" });
    assert.equal(serializeProgram(custom), before);
    assert.equal(continuous.guideConfigs.legend[channel], undefined);
    const [finding, ...rest] = waiting(continuous);
    assert.equal(rest.length, 0);
    assert.equal(finding.use, encode);
    assert.equal(finding.code, "authored-state-kept");
    assert.match(finding.message, /\(symbol\) wait/);
    const back = continuous[encode]({ target: "pts", field: "g", fieldType: "nominal" });
    assert.equal(sizeOf(back, channel), 9);
    assert.equal(waiting(back).length, 0);
  });
}

test("a symbol the request that brings the legend back states is the newer one", () => {
  const custom = points().encodeColor({ target: "pts", field: "g" }).createLegend({ target: "pts", channels: ["color"], symbol });
  const continuous = custom.encodeColor({ target: "pts", field: "v", fieldType: "quantitative" });
  const back = continuous.encodeColor({ target: "pts", field: "g", fieldType: "nominal" })
    .editLegend({ target: "pts", channel: "color", symbol: { layers: [{ type: "point", size: 4 }] } });
  assert.equal(sizeOf(back, "color"), 4);
  assert.equal(waiting(back).length, 0);
});

test("gradient-only settings wait while the scale is binned, and come back", () => {
  const gradient = points().encodeColor({ target: "pts", field: "v", fieldType: "quantitative" })
    .createLegend({ target: "pts", count: 3, gradient: { opacity: 0.7 } });
  const binned = gradient.editColorScale({ type: "quantize", range: ["red", "blue"] });
  assert.deepEqual(Object.keys(binned.guideConfigs.legend), ["interval"]);
  assert.match(waiting(binned)[0].message, /\(count, gradient\) wait/);
  const back = binned.editColorScale({ type: "sequential", range: ["red", "blue"] }).guideConfigs.legend.gradient;
  assert.deepEqual([back.count, back.gradient.opacity], [3, 0.7]);
});

test("editPlot and switchMark keep a scatter legend's symbol waiting", () => {
  const plot = chart().createCanvas(canvas).createData({ id: "d", values: rows })
    .createScatterPlot({ id: "sp", data: "d", x: "x", y: "y", color: "g" })
    .editLegend({ target: "sp", channel: "color", symbol });
  const continuous = plot.editPlot({ target: "sp", color: { field: "v", fieldType: "quantitative" } });
  assert.deepEqual(waiting(continuous).map(finding => finding.use), ["encodeColor"]);
  assert.equal(sizeOf(continuous.editPlot({ target: "sp", color: "g" }), "color"), 9);
  // A line's legend draws lines: the point symbol waits for the points.
  const line = plot.switchMark({ target: "sp", to: "line" });
  assert.deepEqual(waiting(line).map(finding => finding.use), ["switchMark"]);
  const again = line.switchMark({ target: "sp", to: "point" });
  assert.equal(sizeOf(again, "color"), 9);
  assert.equal(waiting(again).length, 0);
});
