import assert from "node:assert/strict";
import test from "node:test";

import {
  CURVE_INTERPOLATIONS,
  buildAreaCurvePathCommands,
  buildCurvePathCommands,
  validateCurveInterpolation
} from "../../../src/grammar/curveCommands.js";
import { assertClose } from "../../support/numeric-assertions.js";

const points = Object.freeze([
  Object.freeze({ x: 0, y: 0 }),
  Object.freeze({ x: 3, y: 3 }),
  Object.freeze({ x: 6, y: 0 })
]);

test("exposes and validates the closed curve vocabulary", () => {
  assert.deepEqual(CURVE_INTERPOLATIONS, [
    "linear", "step", "step-before", "step-after",
    "basis", "cardinal", "monotone", "monotone-steffen", "natural"
  ]);
  assert.equal(validateCurveInterpolation("natural"), "natural");
  assert.throws(
    () => validateCurveInterpolation("smooth"),
    /Unsupported curve interpolation/
  );
  assert.equal(Object.isFrozen(CURVE_INTERPOLATIONS), true);
});

test("builds exact linear and step-family command fixtures", () => {
  assert.deepEqual(buildCurvePathCommands(points), [
    { op: "M", x: 0, y: 0 },
    { op: "L", x: 3, y: 3 },
    { op: "L", x: 6, y: 0 }
  ]);
  assert.deepEqual(buildCurvePathCommands(points, "step"), [
    { op: "M", x: 0, y: 0 },
    { op: "L", x: 1.5, y: 0 },
    { op: "L", x: 1.5, y: 3 },
    { op: "L", x: 3, y: 3 },
    { op: "L", x: 4.5, y: 3 },
    { op: "L", x: 4.5, y: 0 },
    { op: "L", x: 6, y: 0 }
  ]);
  assert.deepEqual(buildCurvePathCommands(points, "step-before"), [
    { op: "M", x: 0, y: 0 },
    { op: "L", x: 0, y: 3 },
    { op: "L", x: 3, y: 3 },
    { op: "L", x: 3, y: 0 },
    { op: "L", x: 6, y: 0 }
  ]);
  assert.deepEqual(buildCurvePathCommands(points, "step-after"), [
    { op: "M", x: 0, y: 0 },
    { op: "L", x: 3, y: 0 },
    { op: "L", x: 3, y: 3 },
    { op: "L", x: 6, y: 3 },
    { op: "L", x: 6, y: 0 }
  ]);
});

test("builds exact basis and cardinal cubic command fixtures", () => {
  assert.deepEqual(buildCurvePathCommands(points, "basis"), [
    { op: "M", x: 0, y: 0 },
    { op: "C", x1: 1 / 6, y1: 1 / 6, x2: 1 / 3, y2: 1 / 3, x: 0.5, y: 0.5 },
    { op: "C", x1: 1, y1: 1, x2: 2, y2: 2, x: 3, y: 2 },
    { op: "C", x1: 4, y1: 2, x2: 5, y2: 1, x: 5.5, y: 0.5 },
    {
      op: "C",
      x1: 5.5 + 0.5 / 3,
      y1: 0.5 - 0.5 / 3,
      x2: 5.5 + 1 / 3,
      y2: 0.5 - 1 / 3,
      x: 6,
      y: 0
    }
  ]);
  assert.deepEqual(buildCurvePathCommands(points, "cardinal"), [
    { op: "M", x: 0, y: 0 },
    { op: "C", x1: 0.5, y1: 0.5, x2: 2, y2: 3, x: 3, y: 3 },
    { op: "C", x1: 4, y1: 3, x2: 5.5, y2: 0.5, x: 6, y: 0 }
  ]);
});

test("builds exact monotone and natural cubic command fixtures", () => {
  assert.deepEqual(buildCurvePathCommands(points, "monotone"), [
    { op: "M", x: 0, y: 0 },
    { op: "C", x1: 1, y1: 1, x2: 2, y2: 3, x: 3, y: 3 },
    { op: "C", x1: 4, y1: 3, x2: 5, y2: 1, x: 6, y: 0 }
  ]);
  assert.deepEqual(buildCurvePathCommands(points, "natural"), [
    { op: "M", x: 0, y: 0 },
    { op: "C", x1: 1, y1: 1.5, x2: 2, y2: 3, x: 3, y: 3 },
    { op: "C", x1: 4, y1: 3, x2: 5, y2: 1.5, x: 6, y: 0 }
  ]);
});

test("builds monotone cubics for strictly decreasing x values", () => {
  assert.deepEqual(buildCurvePathCommands([...points].reverse(), "monotone"), [
    { op: "M", x: 6, y: 0 },
    { op: "C", x1: 5, y1: 1, x2: 4, y2: 3, x: 3, y: 3 },
    { op: "C", x1: 2, y1: 3, x2: 1, y2: 1, x: 0, y: 0 }
  ]);
});

test("keeps every curve family finite across the full numeric range", () => {
  const maximum = Number.MAX_VALUE;
  const extreme = [
    { x: maximum / 2, y: -maximum },
    { x: maximum * 0.75, y: 0 },
    { x: maximum, y: maximum }
  ];

  for (const curve of CURVE_INTERPOLATIONS) {
    const commands = buildCurvePathCommands(extreme, curve);
    assert.equal(commands.every(command => Object.values(command).every(value =>
      typeof value !== "number" || Number.isFinite(value)
    )), true, curve);
  }
  assert.equal(buildCurvePathCommands([
    { x: 0, y: 0 },
    { x: Number.MIN_VALUE, y: 1 },
    { x: Number.MIN_VALUE * 2, y: 2 }
  ], "monotone").every(command => Object.values(command).every(value =>
    typeof value !== "number" || Number.isFinite(value)
  )), true);
});

test("keeps a valid two-point monotone cubic and falls back for other short curves", () => {
  const pair = [{ x: 0, y: 1 }, { x: 2, y: 3 }];
  const linear = buildCurvePathCommands(pair);
  for (const curve of ["basis", "cardinal", "natural"]) {
    assert.deepEqual(buildCurvePathCommands(pair, curve), linear);
  }
  assert.deepEqual(buildCurvePathCommands(pair, "monotone"), [
    { op: "M", x: 0, y: 1 },
    {
      op: "C",
      x1: 0.6666666666666666,
      y1: 1.6666666666666665,
      x2: 1.3333333333333335,
      y2: 2.3333333333333335,
      x: 2,
      y: 3
    }
  ]);
  assert.throws(
    () => buildCurvePathCommands([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 2, y: 2 }
    ], "monotone"),
    /strictly monotonic x/
  );
  assert.throws(
    () => buildCurvePathCommands([{ x: 0, y: 0 }], "linear"),
    /at least two finite/
  );
});

test("owns every generated command without retaining caller points", () => {
  const caller = [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 4, y: 1 }];
  const commands = buildCurvePathCommands(caller, "monotone");
  caller[0].x = 99;

  assert.equal(commands[0].x, 0);
  assert.equal(Object.isFrozen(commands), true);
  assert.equal(commands.every(Object.isFrozen), true);
});

test("builds closed areas from two independently interpolated boundaries", () => {
  const lower = points;
  const upper = points.map(point => ({ x: point.x, y: point.y + 4 }));

  for (const curve of CURVE_INTERPOLATIONS) {
    const commands = buildAreaCurvePathCommands(lower, upper, curve);
    assert.equal(commands[0].op, "M");
    assert.equal(commands.at(-1).op, "Z");
    assert.equal(commands.filter(command => command.op === "M").length, 1);
    assert.deepEqual(
      commands.slice(0, buildCurvePathCommands(lower, curve).length),
      buildCurvePathCommands(lower, curve)
    );
  }

  assert.deepEqual(buildAreaCurvePathCommands(lower, upper), [
    { op: "M", x: 0, y: 0 },
    { op: "L", x: 3, y: 3 },
    { op: "L", x: 6, y: 0 },
    { op: "L", x: 6, y: 4 },
    { op: "L", x: 3, y: 7 },
    { op: "L", x: 0, y: 4 },
    { op: "Z" }
  ]);
});

test("orients monotone area interpolation along a vertical independent axis", () => {
  const lower = points.map(point => ({ x: point.y, y: point.x }));
  const upper = lower.map(point => ({ x: point.x + 4, y: point.y }));
  const commands = buildAreaCurvePathCommands(
    lower,
    upper,
    "monotone",
    { independentAxis: "y" }
  );

  assert.equal(commands.some(command => command.op === "C"), true);
  assert.equal(commands.at(-1).op, "Z");
});

test("rejects curve and area command expansion before oversized allocation", () => {
  const makePoints = count => Array.from(
    { length: count },
    (_, index) => ({ x: index, y: index % 2 })
  );

  assert.equal(buildCurvePathCommands(makePoints(10_000), "step").length, 29_998);
  assert.throws(
    () => buildCurvePathCommands(makePoints(10_001), "step"),
    /Curve path command count must not exceed 30000/
  );
  assert.equal(
    buildAreaCurvePathCommands(makePoints(14_999), makePoints(14_999)).length,
    29_999
  );
  assert.throws(
    () => buildAreaCurvePathCommands(makePoints(15_000), makePoints(15_000)),
    /Area path command count must not exceed 30000/
  );
});

test("cardinal tension contracts tangents while retaining endpoints and the default curve", () => {
  const ordinary = buildCurvePathCommands(points, "cardinal");
  assert.deepEqual(buildCurvePathCommands(points, "cardinal", 0), ordinary);
  const halfway = buildCurvePathCommands(points, "cardinal", 0.5);
  assert.deepEqual(halfway[1], { op: "C", x1: 0.25, y1: 0.25, x2: 2.5, y2: 3, x: 3, y: 3 });
  const taut = buildCurvePathCommands(points, "cardinal", 0.9);
  assertClose(taut[1].x1, 0.05, { tolerance: 1e-12 });
  assertClose(taut[1].x2, 2.9, { tolerance: 1e-12 });
  assert.deepEqual(buildCurvePathCommands(points, "cardinal", 1), [
    { op: "M", x: 0, y: 0 },
    { op: "C", x1: 0, y1: 0, x2: 3, y2: 3, x: 3, y: 3 },
    { op: "C", x1: 3, y1: 3, x2: 6, y2: 0, x: 6, y: 0 }
  ]);
  assert.deepEqual(buildCurvePathCommands(points.slice(0, 2), "cardinal", 0.9),
    [{ op: "M", x: 0, y: 0 }, { op: "L", x: 3, y: 3 }]);
  assert.ok(buildCurvePathCommands([points[0], points[0], points[1]], "cardinal", 0.9)
    .every(command => Object.values(command).every(value => typeof value !== "number" || Number.isFinite(value))));
  for (const tension of [-1, 1.1, NaN, Infinity, "0.5", null]) {
    assert.throws(() => buildCurvePathCommands(points, "cardinal", tension), /tension/u);
  }
  assert.throws(() => buildCurvePathCommands(points, "basis", 0.5), /requires cardinal/u);
});
