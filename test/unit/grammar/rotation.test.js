import assert from "node:assert/strict";
import test from "node:test";

import { resolveRotation } from "../../../src/grammar/rotation.js";
import { getErrorDetails } from "../../../src/diagnostics.js";
import { chart } from "../../../src/index.js";

test("resolves legacy radians and explicit degree or radian rotations", () => {
  assert.equal(resolveRotation(Math.PI / 2), Math.PI / 2);
  assert.equal(resolveRotation({ value: 90, unit: "degrees" }), Math.PI / 2);
  assert.equal(resolveRotation({ value: Math.PI / 2, unit: "radians" }), Math.PI / 2);
});

test("rejects ambiguous or malformed rotation values", () => {
  for (const value of [Infinity, { value: 90 }, { value: 90, unit: "turns" },
    { value: Infinity, unit: "degrees" }, { value: 90, unit: "degrees", extra: true }]) {
    assert.throws(() => resolveRotation(value), /finite legacy number or/);
  }
});

test("one unit rule: a bare number is radians, and the unit words have short spellings", () => {
  assert.equal(resolveRotation({ value: 90, unit: "deg" }), Math.PI / 2);
  assert.equal(resolveRotation({ value: Math.PI, unit: "rad" }), Math.PI);
  assert.equal(resolveRotation(-2 * Math.PI), -2 * Math.PI);
  assert.equal(resolveRotation({ value: 720, unit: "degrees" }), 4 * Math.PI);
  assert.equal(resolveRotation({ value: 45, unit: "radians" }), 45);
});

test("a bare number past one full turn is refused with the degrees form, in every rotation option", () => {
  const values = [{ c: "a", v: 1, f: "u" }, { c: "b", v: 2, f: "w" }];
  const bars = chart().createCanvas().createData({ id: "d", values })
    .createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
  const requests = [
    ["editXAxisLabels", program => program.editXAxisLabels({ rotation: 45 })],
    ["editYAxisTitle", program => program.editYAxisTitle({ rotation: 90 })],
    ["editXAxis", program => program.editXAxis({ labels: { rotation: -45 } })],
    ["editTextMark", program => program.createMarkLabels().editTextMark({ target: "m-labels", rotation: 30 })],
    ["facet", program => program.facet({ field: "f", headers: { rotation: 90 } })]
  ];
  for (const [label, request] of requests) {
    assert.throws(() => request(bars), error => {
      const details = getErrorDetails(error);
      assert.match(error.message, /is a bare number, which is read as radians.*unit: "degrees"/, label);
      assert.equal(details.code, "invalid-value", label);
      assert.equal(details.reason, "rotation-unit", label);
      assert.match(details.expected, /^\{ value: -?\d+, unit: "degrees" \}$/, label);
      return true;
    }, label);
  }
  const turned = bars.editXAxisLabels({ rotation: { value: 45, unit: "degrees" } });
  assert.equal(turned.graphicSpec.objects.xAxisLabels.items[0].properties.rotation, Math.PI / 4);
  assert.deepEqual(bars.editXAxisLabels({ rotation: Math.PI / 4 }).graphicSpec, turned.graphicSpec);
});
