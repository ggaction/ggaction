import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { getMarkItems } from "../../../../src/inspection.js";
import { serializeProgram } from "../../../../src/persistence.js";

// A bar is binned along one position, x or y, and measured along the other
// by a count or an aggregate. Binning y is binning x with the channels traded.
const rows = Object.freeze(Array.from({ length: 48 }, (_, index) => Object.freeze({
  value: 2 + (index * 7) % 37 + (index % 5) * 0.4,
  other: index % 9,
  group: ["a", "b", "c"][index % 3],
  weight: 1 + index % 4,
  when: `2020-01-0${1 + index % 9}`
})));

const bars = () => chart()
  .createCanvas({ width: 480, height: 480 })
  .createData({ id: "rows", values: rows })
  .createBarMark({ id: "bars" });

const TRADED = Object.freeze({ x: "y", x2: "y2", y: "x", y2: "x2" });
const trade = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [TRADED[key] ?? key, value]));
const channels = program => getMarkItems(program, { target: "bars" }).map(item => item.channels);
const encoding = program => program.semanticSpec.layers[0].encoding;

// The rectangle along each position as fractions of that position's range.
function placements(program) {
  const along = (channel, start, end) => {
    const { range: [from, to] } = program.resolvedScales[encoding(program)[channel].scale];
    return [start, end].map(pixel => Number(((pixel - from) / (to - from)).toFixed(9))).sort((a, b) => a - b);
  };
  return program.graphicSpec.objects.bars.items.map(({ properties: { x, y, width, height } }) =>
    ({ x: along("x", x, x + width), y: along("y", y, y + height) }));
}

function assertTransposed(vertical, horizontal) {
  assert.ok(channels(vertical).length > 0);
  assert.deepEqual(channels(horizontal), channels(vertical).map(trade));
  assert.deepEqual(placements(horizontal), placements(vertical).map(trade));
  assert.deepEqual(horizontal.resolvedScales.y.domain, vertical.resolvedScales.x.domain);
  assert.deepEqual(horizontal.resolvedScales.x.domain, vertical.resolvedScales.y.domain);
}

test("a bar binned on y and counted on x is the x-binned bar transposed", () => {
  const vertical = bars().encodeX({ field: "value", bin: {} }).encodeY({ aggregate: "count" });
  const horizontal = bars().encodeY({ field: "value", bin: {} }).encodeX({ aggregate: "count" });
  assertTransposed(vertical, horizontal);
  assert.deepEqual(encoding(horizontal).x, {
    field: "value", fieldType: "quantitative", aggregate: "count", scale: "x"
  });
  assert.deepEqual(encoding(horizontal).y.bin, { maxBins: 10 });
  // The binned position's scale is not anchored at zero; the count's is.
  const [binned, count] = ["y", "x"].map(id => horizontal.semanticSpec.scales.find(scale => scale.id === id));
  assert.deepEqual([binned.nice, binned.zero, count.nice, count.zero], [true, false, true, true]);
});

test("the count may be encoded before the binned position", () => {
  const binnedFirst = bars().encodeY({ field: "value", bin: {} }).encodeX({ aggregate: "count" });
  const countFirst = bars().encodeX({ field: "value", aggregate: "count" }).encodeY({ field: "value", bin: {} });
  assert.deepEqual(channels(countFirst), channels(binnedFirst));
  assert.deepEqual(placements(countFirst), placements(binnedFirst));
});

test("an aggregate of another field measures a y-binned bar along x", () => {
  const vertical = bars().encodeX({ field: "value", bin: {} }).encodeY({ field: "other", aggregate: "mean" });
  const horizontal = bars().encodeY({ field: "value", bin: {} }).encodeX({ field: "other", aggregate: "mean" });
  assertTransposed(vertical, horizontal);
});

test("weights on a binned y count each row by its weight", () => {
  const weight = { field: "weight", kind: "frequency" };
  const vertical = bars().encodeX({ field: "value", bin: {}, weight }).encodeY({ aggregate: "count" });
  const horizontal = bars().encodeY({ field: "value", bin: {}, weight }).encodeX({ aggregate: "count" });
  assertTransposed(vertical, horizontal);
  assert.deepEqual(encoding(horizontal).y.weight, weight);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  assert.equal(channels(horizontal).reduce((sum, item) => sum + item.x2 - item.x, 0), total);
});

test("a color series stacks along the count of a y-binned bar", () => {
  const vertical = bars().encodeX({ field: "value", bin: {} }).encodeY({ aggregate: "count" })
    .encodeColor({ field: "group" }).layoutSeries({ mode: "stack" });
  const horizontal = bars().encodeY({ field: "value", bin: {} }).encodeX({ aggregate: "count" })
    .encodeColor({ field: "group" }).layoutSeries({ mode: "stack" });
  assertTransposed(vertical, horizontal);
  assert.deepEqual(channels(horizontal).slice(0, 3).map(item => item.color), ["a", "b", "c"]);
});

test("the binned y axis carries its bin boundaries", () => {
  const program = bars().encodeY({ field: "value", bin: { boundaries: [0, 10, 25, 50] } })
    .encodeX({ aggregate: "count" }).createGuides({});
  const labels = id => program.graphicSpec.objects[id].items.map(item => item.properties.text);
  assert.deepEqual(labels("yAxisLabels"), ["0", "10", "25", "50"]);
  assert.equal(program.graphicSpec.objects.verticalGridLines?.items.length > 0, true);
});

test("a bar is binned along one position and measured along the other", () => {
  const binned = bars().encodeY({ field: "value", bin: {} });
  const saved = serializeProgram(binned);
  assert.throws(() => binned.encodeX({ field: "value", bin: {} }),
    /Bar x encoding does not support bin while its y encoding is binned/);
  assert.throws(() => binned.encodeX({ field: "other", aggregate: "count" }),
    /Count bar x field must match the binned y field/);
  assert.equal(serializeProgram(binned), saved);
  assert.throws(() => bars().encodeX({ field: "group", fieldType: "nominal" }).encodeY({ field: "value", bin: {} }),
    /does not support bin opposite a categorical x position/);
  assert.throws(() => bars().encodeY({ field: "when", fieldType: "temporal", bin: {} }), /quantitative field/);
  assert.throws(() => bars().encodeY({ field: "value", bin: {}, aggregate: "mean" }),
    /Binned bar y encoding does not support aggregate or stack/);
  assert.throws(() => bars().encodeY({ field: "value", bin: {} }).encodeX({
    aggregate: "count", weight: { field: "weight", kind: "frequency" }
  }), /weight is supported only for arc theta encoding or a binned histogram position/);
});

test("a line is still binned along x alone", () => {
  const line = chart().createCanvas({ width: 200, height: 200 }).createData({ values: rows }).createLineMark();
  assert.throws(() => line.encodeY({ field: "value", bin: {} }), /Line y encoding does not support bin/);
  const polygon = line.encodeX({ field: "value", bin: {} }).encodeY({ field: "value", aggregate: "count" });
  assert.ok(polygon.graphicSpec.objects[polygon.semanticSpec.layers[0].id].items.length > 0);
});
