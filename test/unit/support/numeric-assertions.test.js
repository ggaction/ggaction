import assert from "node:assert/strict";
import test from "node:test";

import { assertClose, within } from "../../support/numeric-assertions.js";

test("assertClose compares numbers, lists and records within the tolerance", () => {
  assertClose(1 + 1e-12, 1, { tolerance: 1e-9 });
  assert.throws(() => assertClose(1.1, 1, { tolerance: 1e-9 }));
  assertClose([1, 2], [1, 2 + 1e-12]);
  assert.throws(() => assertClose([1], [1, 2]));
  assertClose({ x: 1 + 1e-12, label: "a", nested: { y: [2] } }, { label: "a", x: 1, nested: { y: [2] } });
  assert.throws(() => assertClose({ x: 1, extra: 0 }, { x: 1 }), "a record with other keys");
  assert.throws(() => assertClose({ label: "a" }, { label: "b" }), "values that are not numbers are equal");
  assert.throws(() => assertClose(Number.NaN, 0));
});

test("within names a tolerance; a third number replaces it, a string is the message", () => {
  const close = within(1e-3);
  close(1.0005, 1);
  close(1.5, 1, 1);
  assert.throws(() => close(1.5, 1, "message"), /message/);
  within(1e-3, { relative: true })(1000.5, 1000);
});
