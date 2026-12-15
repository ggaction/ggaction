import assert from "node:assert/strict";

function requireNamed(items, id, label) {
  const value = items.find(item => item.id === id);
  assert.ok(value, `Expected ${label} "${id}" to exist.`);
  return value;
}

export function requireTestDataset(program, id) {
  return requireNamed(program.semanticSpec.datasets, id, "dataset");
}

export function requireTestLayer(program, id) {
  return requireNamed(program.semanticSpec.layers, id, "layer");
}

export function requireTestScale(program, id) {
  return requireNamed(program.semanticSpec.scales, id, "scale");
}

export function requireTestCoordinate(program, id) {
  return requireNamed(program.semanticSpec.coordinates, id, "coordinate");
}

export function requireTestGraphic(program, id) {
  const graphic = program.graphicSpec.objects[id];
  assert.ok(graphic, `Expected graphic "${id}" to exist.`);
  return graphic;
}

function snapshotProgram(program) {
  return new Map(Reflect.ownKeys(program).map(property => [
    property,
    {
      reference: program[property],
      value: structuredClone(program[property])
    }
  ]));
}

function assertProgramSnapshot(program, snapshot) {
  assert.deepEqual(
    Reflect.ownKeys(program),
    [...snapshot.keys()],
    "Program state keys changed after rejection"
  );
  for (const [property, value] of snapshot) {
    const label = String(property);
    assert.strictEqual(
      program[property],
      value.reference,
      `${label} reference changed after rejection`
    );
    assert.deepEqual(
      program[property],
      value.value,
      `${label} value changed after rejection`
    );
  }
}

// Everything a program records about the chart: its meaning, its drawn
// output, the settings materialization reads, and its composition context.
export const PROGRAM_STATE_KEYS = Object.freeze([
  "semanticSpec", "graphicSpec", "resolvedScales", "materializationConfigs", "compositionSpec", "context"
]);

/** A text form of a program's state that changes when any part of it changes. */
export function programStateDigest(program) {
  return JSON.stringify(PROGRAM_STATE_KEYS.map(key => program[key]),
    (_key, value) => typeof value === "bigint" ? `${value}n` : value);
}

/**
 * Runs `operation` on a program and checks that the program it extended is
 * unchanged afterwards, whether the operation succeeds or throws.
 */
export function assertParentUntouched(program, operation, message = "the call changed the program it extended") {
  const before = programStateDigest(program);
  try {
    return operation(program);
  } finally {
    assert.equal(programStateDigest(program), before, message);
  }
}

/**
 * A refused request leaves the program it was asked of as it was:
 * `operation(program)` throws `expected` (as assert.throws matches it) and
 * every part of the program's state is unchanged.
 */
export function assertRefusedUntouched(program, operation, expected, message) {
  assertParentUntouched(program, () => assert.throws(() => operation(program), expected, message),
    message ?? "the refused call changed the program it was asked of");
}

/** A request that asks for nothing is answered with the chart as it is. */
export function assertLeavesChartUnchanged(program, operation, message) {
  const result = operation();
  assert.notEqual(result, undefined, message);
  for (const property of ["semanticSpec", "graphicSpec", "materializationConfigs"]) {
    assert.deepEqual(result[property], program[property], message ?? `${property} changed`);
  }
  return result;
}

export function assertAtomicFailures(program, cases) {
  const snapshot = snapshotProgram(program);
  for (const [position, { operation, error, inputs = [] }] of cases.entries()) {
    const inputSnapshots = inputs.map(input => structuredClone(input));
    assert.throws(operation, error, `case ${position}`);
    assertProgramSnapshot(program, snapshot);
    for (const [index, input] of inputs.entries()) {
      assert.deepEqual(
        input,
        inputSnapshots[index],
        `caller input ${index} changed after rejection`
      );
    }
  }
}
