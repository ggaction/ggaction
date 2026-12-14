import assert from "node:assert/strict";
import test from "node:test";

import { BASES, findBase } from "../support/appendOnly/corpus.js";
import { makeStep } from "../support/appendOnly/model.js";
import {
  describeSequence, formatRepro, generateSequence, runSequence
} from "../support/appendOnly/properties.js";
import { matchesKnown, runSeedsInParallel } from "../support/appendOnly/sessions.js";

// Generated append-only editing: seeded sequences of common requests appended
// to a corpus of base charts. A model of the expected chart, kept by the test
// and independent of the library, says what each call decides. After every
// call the run checks that
//   1. every earlier decision still shows unless a later call changed it,
//   2. the program it extended is unchanged (meaning, drawn output, settings),
//   3. replaying the calls, loading a saved program, and appending to a loaded
//      program draw the same graphics (every REPLAY_EVERY-th sequence),
//   4. a refusal is typed (a code other than action-failed, or a reason), and
//      the action its `use` names exists,
//   5. the drawn chart agrees with the model: mark count, fill per category,
//      category order, title, legend, axes, grid, labels.
// A failure is shrunk to the shortest sequence that still fails the same way
// and printed as a runnable program.
//
// GGACTION_APPEND_ONLY_SEQUENCES, GGACTION_APPEND_ONLY_STEPS and
// GGACTION_APPEND_ONLY_SEED run more, longer or other sequences, for example
//   GGACTION_APPEND_ONLY_SEQUENCES=3000 GGACTION_APPEND_ONLY_STEPS=12 \
//     node --test test/contracts/append-only-properties.test.js

const integer = (name, fallback) => {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new TypeError(`${name} must be a positive integer, got "${value}".`);
  return parsed;
};

const SEQUENCES = integer("GGACTION_APPEND_ONLY_SEQUENCES", 300);
const MAX_STEPS = integer("GGACTION_APPEND_ONLY_STEPS", 8);
const FIRST_SEED = integer("GGACTION_APPEND_ONLY_SEED", 1);
const REPLAY_EVERY = 3;

// Failures the library still has. Each entry names what it is, the shape of
// the failure it tolerates (see matchesKnown), and the shortest sequence that
// shows it. A tolerated failure stops checking what it is about for the rest
// of that sequence; everything else is still checked. The last test fails
// when a repro passes, so an entry is removed together with its fix.
const KNOWN_FAILURES = Object.freeze([
  {
    finding: "EDIT-twin-axis", description: "labels edited on a removed axis are drawn as five counted ticks; a plot rebuild draws the axis's own ticks again",
    match: { invariant: "door-differs", key: "encodeColor.field", after: ["editXAxisLabels", "editYAxisLabels"] },
    repro: {
      base: "cars-histogram",
      steps: [["removeXAxis", {}], ["editXAxisLabels", { color: "#7c3aed" }], ["encodeColor.field", { field: "cylinders" }]]
    }
  }
]);

const sequenceOf = ({ base, steps }) => ({
  base, steps: steps.map(([key, input]) => makeStep(key, input, findBase(base).dataset))
});

const report = found => [
  `${found.signature} (${found.count} sequence${found.count === 1 ? "" : "s"}, first seed ${found.seed})`,
  `  ${found.message}`,
  `  ${found.describe}`,
  ...found.repro.split("\n").map(line => `    ${line}`)
].join("\n");

test("generated base charts and sequences are reproducible", () => {
  assert.ok(BASES.length >= 12, "the corpus has a base chart per common kind");
  assert.deepEqual(generateSequence(17, MAX_STEPS), generateSequence(17, MAX_STEPS));
  assert.notDeepEqual(generateSequence(17, MAX_STEPS), generateSequence(17 + BASES.length, MAX_STEPS));
  for (const entry of KNOWN_FAILURES) {
    assert.equal(typeof entry.finding, "string");
    assert.ok(findBase(entry.repro.base), entry.description);
  }
});

test(`appended requests keep every earlier decision (${SEQUENCES} sequences of up to ${MAX_STEPS} calls)`, async t => {
  const seeds = Array.from({ length: SEQUENCES }, (_, index) => FIRST_SEED + index);
  const result = await runSeedsInParallel({ seeds, maxSteps: MAX_STEPS, replayEvery: REPLAY_EVERY, known: KNOWN_FAILURES });
  t.diagnostic(`checked ${result.sequences - result.invalid} sequences; ${result.stopped} stopped at a documented refusal that succeeded`);
  t.diagnostic(`tolerated known failures: ${JSON.stringify(result.tolerated)}`);
  t.diagnostic(`refusals seen: ${JSON.stringify(result.refused)}`);
  assert.ok(result.invalid <= SEQUENCES / 10, `${result.invalid} of ${SEQUENCES} generated sequences were not valid for the model`);
  assert.equal(result.unknown.length, 0,
    `append-only failures (shortest sequences that fail the same way):\n\n${result.unknown.map(report).join("\n\n")}`);
});

test("every known failure still fails as recorded", () => {
  const fixed = [];
  for (const entry of KNOWN_FAILURES) {
    const sequence = sequenceOf(entry.repro);
    const base = findBase(sequence.base);
    // Earlier failures that other entries record are tolerated; this entry's
    // own failure never is, even when another entry would also match it.
    const others = found => !matchesKnown(found, base, entry) &&
      KNOWN_FAILURES.some(other => other !== entry && matchesKnown(found, base, other));
    const result = runSequence(sequence, { tolerate: others, replay: false });
    if (result.failure === undefined || !matchesKnown(result.failure, base, entry)) {
      fixed.push(`${entry.finding} ${entry.description}: ${describeSequence(sequence)} -> ${
        result.failure ? `${result.failure.invariant}/${result.failure.property}@${result.failure.key}` : "passes"}\n${formatRepro(sequence)}`);
    }
  }
  assert.deepEqual(fixed, [], "these known failures no longer fail as recorded: remove or update their entries");
});
