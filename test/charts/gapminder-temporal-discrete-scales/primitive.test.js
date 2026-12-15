import { graphicDrawOrder } from "../../support/graphic-tree.js";
import assert from "node:assert/strict";
import test from "node:test";

import { loadGapminder } from "../../support/data.js";
import {
  createGapminderBandPointPrimitives,
  createGapminderTimePrimitives
} from "./primitive.program.js";
import {
  createBandPointReference,
  createTimeReference,
  normalizeUtcTemporalReference
} from "./reference-values.js";
import { assertClose } from "../../support/numeric-assertions.js";

const gapminder = loadGapminder();

test("normalizes temporal years and calendar strings through UTC references", () => {
  assert.equal(normalizeUtcTemporalReference(1955), Date.UTC(1955, 0, 1));
  assert.equal(
    normalizeUtcTemporalReference("1990-08-05"),
    Date.UTC(1990, 7, 5)
  );
  assert.equal(
    normalizeUtcTemporalReference("1997/08/21"),
    Date.UTC(1997, 7, 21)
  );
  assert.throws(() => normalizeUtcTemporalReference("not-a-date"), /UTC timestamp/);
});

test("locks band width, padding, and zero-bandwidth point centers", () => {
  const values = createBandPointReference(gapminder);

  assert.equal(values.rows.length, 6);
  assertClose(values.band.step, 55.666666666666664, { tolerance: 1e-10 });
  assertClose(values.band.bandwidth, 44.53333333333333, { tolerance: 1e-10 });
  assert.equal(values.band.paddingInner, 0.2);
  assert.equal(values.band.paddingOuter, 0.1);
  assert.equal(values.point.bandwidth, 0);
  assert.equal(values.point.padding, 0.5);
  assert.equal(values.point.align, 0.5);
  assert.deepEqual(values.centers, [
    127.83333333333333,
    183.5,
    239.16666666666663,
    294.8333333333333,
    350.5,
    406.16666666666663
  ]);
  values.bars.forEach((bar, index) => {
    assertClose(bar.x + bar.width / 2, values.centers[index], { tolerance: 1e-10 });
  });
});

test("authors explicit band and point semantics with primitive calls only", () => {
  const values = createBandPointReference(gapminder);
  const program = createGapminderBandPointPrimitives(gapminder);
  const scales = Object.fromEntries(
    program.semanticSpec.scales.map(scale => [scale.id, scale])
  );

  assert.deepEqual(scales.x, {
    id: "x",
    type: "band",
    domain: "auto",
    range: "auto",
    paddingInner: 0.2,
    paddingOuter: 0.1,
    align: 0.5
  });
  assert.equal(scales.countryPoint, undefined);
  assert.equal(program.semanticSpec.layers[0].encoding.x.scale, "x");
  assert.equal(program.semanticSpec.layers[1].encoding.x.scale, "x");
  assert.equal(program.semanticSpec.layers[0].encoding.y.scale, "y");
  assert.equal(program.semanticSpec.layers[1].encoding.y.scale, "y");
  assert.deepEqual(
    program.graphicSpec.objects.bar.items.map(child => child.properties.x),
    values.bars.map(bar => bar.x)
  );
  assert.deepEqual(
    program.graphicSpec.objects.point.items.map(child => child.properties.x),
    values.centers
  );
  assert.equal(
    graphicDrawOrder(program).indexOf("horizontalGridLines") <
      graphicDrawOrder(program).indexOf("bar"),
    true
  );
  assert.equal(
    graphicDrawOrder(program).indexOf("bar") <
      graphicDrawOrder(program).indexOf("point"),
    true
  );
  assert.equal(program.trace.children.every(node =>
    ["editSemantic", "createGraphics", "editGraphics"].includes(node.op)
  ), true);
});

test("locks UTC time positions and one path per line series", () => {
  const values = createTimeReference(gapminder);
  const program = createGapminderTimePrimitives(gapminder);
  const scale = program.semanticSpec.scales.find(item => item.id === "x");

  assert.deepEqual(values.xTickYears, [1960, 1970, 1980, 1990, 2000]);
  assert.deepEqual(values.xTicks, values.xTickYears.map(year => Date.UTC(year, 0, 1)));
  assert.deepEqual(values.xDomain, [Date.UTC(1955, 0, 1), Date.UTC(2005, 0, 1)]);
  assert.deepEqual(values.yDomain, [20, 80]);
  assert.equal(values.series.length, 3);
  assert.equal(values.series.every(series => series.commands.length === 11), true);
  assert.deepEqual(scale, {
    id: "x",
    type: "time",
    domain: "auto",
    range: "auto",
    nice: true
  });
  assert.deepEqual(
    program.graphicSpec.objects.line.items.map(child => child.properties.commands),
    values.series.map(series => series.commands)
  );
  assert.deepEqual(
    program.graphicSpec.objects.xAxisLabels.items.map(
      child => child.properties.text
    ),
    values.xTickYears.map(String)
  );
  assert.equal(program.trace.children.every(node =>
    ["editSemantic", "createGraphics", "editGraphics"].includes(node.op)
  ), true);
});
