// Shared tolerance assertions for computed numbers. A test names only its
// tolerance (`const close = within(1e-10)`), so every file checks closeness
// the same way: |actual - expected| <= tolerance, or, with `relative`,
// <= tolerance * max(1, |expected|). Arrays are compared element by element,
// records key by key; values that are not numbers must be equal.
import assert from "node:assert/strict";

function closeEnough(actual, expected, tolerance, relative) {
  const allowed = relative ? tolerance * Math.max(1, Math.abs(expected)) : tolerance;
  return Math.abs(actual - expected) <= allowed;
}

/** Asserts that `actual` is within `tolerance` of `expected` (numbers or arrays of numbers). */
export function assertClose(actual, expected, { tolerance = 1e-9, relative = false, message } = {}) {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), message ?? `${actual} is not a list`);
    assert.equal(actual.length, expected.length, message ?? `${actual} != ${expected}`);
    actual.forEach((value, index) => assertClose(value, expected[index], { tolerance, relative, message }));
    return;
  }
  if (expected !== null && typeof expected === "object") {
    // Records: the same keys, each value compared by these rules in turn.
    assert.ok(actual !== null && typeof actual === "object", message ?? `${actual} is not an object`);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), message);
    for (const key of Object.keys(expected)) assertClose(actual[key], expected[key], { tolerance, relative, message: message ?? key });
    return;
  }
  if (typeof expected !== "number") {
    assert.deepEqual(actual, expected, message);
    return;
  }
  assert.ok(Number.isFinite(actual) || actual === expected, message ?? `${actual} is not a finite number`);
  assert.ok(actual === expected || closeEnough(actual, expected, tolerance, relative),
    message ?? `${actual} != ${expected} (tolerance ${tolerance}${relative ? ", relative" : ""})`);
}

/**
 * An assertion `(actual, expected, toleranceOrMessage?)` with a default
 * tolerance; a number as the third argument replaces the tolerance for that
 * call, a string is the failure message.
 */
export function within(tolerance, { relative = false } = {}) {
  return (actual, expected, third) => assertClose(actual, expected, typeof third === "number"
    ? { tolerance: third, relative }
    : { tolerance, relative, message: third });
}
