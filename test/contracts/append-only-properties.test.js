import assert from "node:assert/strict";
import test from "node:test";

import { BASES, findBase } from "../support/appendOnly/corpus.js";
import { FOUND_SEEDS, KNOWN_FAILURES as RECORDED } from "../support/appendOnly/knownFailures.js";
import { KNOWN_LAYOUT_FAILURES } from "../support/appendOnly/knownLayoutFailures.js";
import { makeStep } from "../support/appendOnly/pool.js";
import {
  describeSequence, formatRepro, generateSequence, runSequence
} from "../support/appendOnly/properties.js";
import { dailyFirstSeed, matchesKnown, mergeSeedResults, runSeedsInParallel } from "../support/appendOnly/sessions.js";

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
//      category order, title, legend, axes, grid, labels, and what the
//      structure requests decided (facet, adjacent plot, second mark, Canvas
//      size, family editor options), in every view the chart now has,
//   6. every drawn graphic lies inside the Canvas, no guide block overlaps
//      another and no guide is drawn over a plot's marks; every issue counts
//      (test/support/layoutBounds.js).
// Bases cover the common kinds and the family plots (gradient, pyramid, OHLC,
// waterfall, trail, table, calendar, tree, treemap, partition, graph); each
// sequence starts on one of four Canvas sizes.
// A failure is shrunk to the shortest sequence that still fails the same way
// and printed as a runnable program.
//
// GGACTION_APPEND_ONLY_SEQUENCES, GGACTION_APPEND_ONLY_STEPS and
// GGACTION_APPEND_ONLY_SEED run more, longer or other sequences, for example
//   GGACTION_APPEND_ONLY_SEQUENCES=3000 GGACTION_APPEND_ONLY_STEPS=12 \
//     node --test test/contracts/append-only-properties.test.js
// GGACTION_APPEND_ONLY_SEED=daily starts at a seed that moves on by the
// number of sequences every UTC day, so a scheduled CI run covers new seeds
// each day. Every failure prints the seed and the command that reruns it.
// Both the default and the daily run also take every seed in FOUND_SEEDS
// (knownFailures.js): a failure a run found once is checked by every run after.

const integer = (name, fallback) => {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new TypeError(`${name} must be a positive integer, got "${value}".`);
  return parsed;
};

// A sequence now also composes, facets, layers and resizes, and starts on one
// of four Canvas sizes, so 60 sequences cost about what 300 plot-only ones did;
// 100 start every base on every size (GGACTION_APPEND_ONLY_SEQUENCES=100).
const SEQUENCES = integer("GGACTION_APPEND_ONLY_SEQUENCES", 60);
const MAX_STEPS = integer("GGACTION_APPEND_ONLY_STEPS", 8);
const SEED_SETTING = process.env.GGACTION_APPEND_ONLY_SEED ?? "";
const FIRST_SEED = SEED_SETTING === "daily"
  ? dailyFirstSeed(Date.now(), SEQUENCES)
  : integer("GGACTION_APPEND_ONLY_SEED", 1);
// The seed runs as `{ seeds, maxSteps }` groups: the range at MAX_STEPS and,
// unless one seed range was asked for (a rerun command), each found seed at
// the length it was found with.
const seedRuns = (first, count, setting, maxSteps) => {
  const range = Array.from({ length: count }, (_, index) => first + index);
  const runs = [{ seeds: range, maxSteps }];
  if (setting !== "" && setting !== "daily") return runs;
  for (const { seed, steps } of FOUND_SEEDS) {
    if (steps === maxSteps && range.includes(seed)) continue;
    const run = runs.find(candidate => candidate !== runs[0] && candidate.maxSteps === steps);
    if (run === undefined) runs.push({ seeds: [seed], maxSteps: steps });
    else run.seeds.push(seed);
  }
  return runs;
};
// Failures the library still has: recorded ones and those the layout oracle's
// marks block found first.
const KNOWN_FAILURES = Object.freeze([...RECORDED, ...KNOWN_LAYOUT_FAILURES]);
const stepsOf = seed => seed >= FIRST_SEED && seed < FIRST_SEED + SEQUENCES
  ? MAX_STEPS : FOUND_SEEDS.find(found => found.seed === seed)?.steps ?? MAX_STEPS;
const rerun = seed => `GGACTION_APPEND_ONLY_SEED=${seed} GGACTION_APPEND_ONLY_SEQUENCES=1 GGACTION_APPEND_ONLY_STEPS=${stepsOf(seed)} ` +
  "node --test test/contracts/append-only-properties.test.js";
const REPLAY_EVERY = 3;

const sequenceOf = ({ base, canvas = "default", steps }) => ({
  base, canvas, steps: steps.map(([key, input]) => makeStep(key, input, findBase(base).dataset, findBase(base)))
});

const report = found => [
  `${found.signature} (${found.count} sequence${found.count === 1 ? "" : "s"}, first seed ${found.seed})`,
  `  rerun: ${rerun(found.seed)}`,
  `  ${found.message}`,
  `  ${found.describe}`,
  ...found.repro.split("\n").map(line => `    ${line}`)
].join("\n");

test("a daily seed range moves on every day and covers new seeds", () => {
  const day = 86_400_000;
  assert.equal(dailyFirstSeed(0, 300), 1);
  assert.equal(dailyFirstSeed(day - 1, 300), 1);
  assert.equal(dailyFirstSeed(day, 300), 301);
  assert.equal(dailyFirstSeed(2 * day + 5, 300), 601);
  // Consecutive days never repeat a seed until the span wraps.
  const today = dailyFirstSeed(20_000 * day, 300), tomorrow = dailyFirstSeed(20_001 * day, 300);
  assert.equal(tomorrow - today, 300);
  assert.ok(dailyFirstSeed(1e15, 300) >= 1 && dailyFirstSeed(1e15, 300) <= 1_000_000);
});

test("the default and the daily run include every seed a run found a failure on", () => {
  assert.ok(FOUND_SEEDS.every(({ seed, steps }) => Number.isInteger(seed) && seed >= 1 && Number.isInteger(steps) && steps >= 1));
  for (const setting of ["", "daily"]) {
    const runs = seedRuns(1, 60, setting, 8);
    for (const { seed, steps } of FOUND_SEEDS) {
      assert.ok(runs.some(run => run.maxSteps === steps && run.seeds.includes(seed)), `${setting} ${seed}`);
    }
  }
  assert.deepEqual(seedRuns(354, 1, "354", 8), [{ seeds: [354], maxSteps: 8 }]);
});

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
  const runs = seedRuns(FIRST_SEED, SEQUENCES, SEED_SETTING, MAX_STEPS);
  const found = runs.slice(1).map(run => `${run.seeds.join(", ")} at ${run.maxSteps} steps`).join("; ");
  t.diagnostic(`seeds ${FIRST_SEED}-${FIRST_SEED + SEQUENCES - 1}${found ? `; found seeds ${found}` : ""}; rerun with GGACTION_APPEND_ONLY_SEED=${FIRST_SEED} GGACTION_APPEND_ONLY_SEQUENCES=${SEQUENCES} GGACTION_APPEND_ONLY_STEPS=${MAX_STEPS}`);
  const results = [];
  for (const run of runs) results.push(await runSeedsInParallel({ ...run, replayEvery: REPLAY_EVERY, known: KNOWN_FAILURES }));
  const result = mergeSeedResults(results);
  const seeds = runs.flatMap(run => run.seeds);

  t.diagnostic(`checked ${result.sequences - result.invalid} sequences; ${result.stopped} stopped where the model could not follow (a documented refusal that succeeded, or a call after a tolerated refusal)`);
  t.diagnostic(`tolerated known failures: ${JSON.stringify(result.tolerated)}`);
  t.diagnostic(`refusals seen: ${JSON.stringify(result.refused)}`);
  assert.ok(result.invalid <= seeds.length / 10, `${result.invalid} of ${seeds.length} generated sequences were not valid for the model`);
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
    const result = runSequence(sequence, { tolerate: others, replay: entry.match.invariant === "replay" });
    if (result.failure === undefined || !matchesKnown(result.failure, base, entry)) {
      fixed.push(`${entry.finding} ${entry.description}: ${describeSequence(sequence)} -> ${
        result.failure ? `${result.failure.invariant}/${result.failure.property}@${result.failure.key}` : "passes"}\n${formatRepro(sequence)}`);
    }
  }
  assert.deepEqual(fixed, [], "these known failures no longer fail as recorded: remove or update their entries");
});
