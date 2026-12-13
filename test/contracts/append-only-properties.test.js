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
    finding: "FLOW-14", description: "a field colour or shape on a scatter, strip, dot or lollipop plot draws no legend",
    match: { property: "legend-missing", kind: ["scatter", "strip", "dot", "lollipop"] },
    repro: { base: "cars-dot", steps: [["encodeColor.field", { field: "cylinders" }]] }
  },
  {
    finding: "FLOW-14", description: "a legend is not drawn for editPlot({ color }) after the colour was removed",
    match: { property: "legend-missing", key: "editPlot.color" },
    repro: { base: "sales-grouped-bar", steps: [["removeEncoding.color", { channel: "color" }], ["editPlot.color", { color: "year" }]] }
  },
  {
    finding: "EDIT-07", description: "switchMark to a line drops a constant colour",
    match: { property: "color-value", key: "switchMark", kind: "line" },
    repro: { base: "sales-bar", steps: [["encodeColor.value", { value: "#be123c" }], ["switchMark", { to: "line" }]] }
  },
  {
    finding: "EDIT-14", description: "editPlot({ category }) is refused after orderCategories({ values }) (category-order-not-kept)",
    match: { invariant: "refused", property: "category-order-not-kept", key: "editPlot.category" },
    repro: {
      base: "sales-bar",
      steps: [["orderCategories", { values: ["US", "DE", "JP", "KR", "FR"] }], ["editPlot.category", { category: "segment" }]]
    }
  },
  {
    finding: "EDIT-03", description: "a mark filter on a field the summary marks do not carry draws no marks",
    match: { property: "mark-count", key: "filterMarks" },
    repro: {
      base: "cars-dot",
      steps: [["editPlot.category", { category: "cylinders" }],
        ["filterMarks", { field: "origin", op: "oneOf", values: ["Japan", "Europe"] }]]
    }
  },
  {
    finding: "EDIT-03", description: "switchMark from a filtered strip plot to a summary plot draws no marks",
    match: { property: "mark-count", key: "switchMark", after: "filterMarks" },
    repro: {
      base: "cars-strip",
      steps: [["filterMarks", { field: "cylinders", op: "oneOf", values: ["8 cyl", "4 cyl"] }],
        ["switchMark", { to: "lollipop", aggregate: "sum" }]]
    }
  },
  {
    finding: "EDIT-03", description: "switchMark to a pie is refused after a mark filter (mark-filter-not-kept)",
    match: { invariant: "refused", property: "mark-filter-not-kept" },
    repro: {
      base: "cars-strip",
      steps: [["filterMarks", { field: "cylinders", op: "oneOf", values: ["8 cyl", "4 cyl"] }],
        ["switchMark", { to: "pie", aggregate: "sum" }]]
    }
  },
  {
    finding: "FLOW-22", description: "a violin plot keeps its first axis titles after editPlot changes a role",
    match: { property: "axis-title-inferred", kind: "violin" },
    repro: { base: "gapminder-violin", steps: [["editPlot.value", { value: "pop" }]] }
  },
  {
    finding: "FLOW-22", description: "a plot switched from a violin keeps the violin's value title",
    match: { property: "axis-title-inferred", base: "gapminder-violin" },
    repro: {
      base: "gapminder-violin",
      steps: [["switchMark", { to: "bar", aggregate: "max" }], ["editPlot.value", { value: "fertility" }]]
    }
  },
  {
    finding: "API-32", description: "a series hidden by editPlot({ color: false }) still blocks switchMark to a box (series-not-kept)",
    match: { invariant: "refused", property: "series-not-kept", key: "switchMark" },
    repro: { base: "sales-grouped-bar", steps: [["editPlot.colorOff", { color: false }], ["switchMark", { to: "box" }]] }
  },
  {
    finding: "API-32", description: "editPlot({ color: false }) keeps the series of a line with a constant colour",
    match: { property: "mark-count", key: "editPlot.colorOff", kind: "line" },
    repro: { base: "sales-line", steps: [["encodeColor.value", { value: "#be123c" }], ["editPlot.colorOff", { color: false }]] }
  },
  {
    finding: "API-23", description: "removeEncoding({ channel: \"color\" }) after a constant colour is refused (missing-resource)",
    match: { invariant: "refused", property: "missing-resource", key: "removeEncoding.color" },
    repro: { base: "sales-line", steps: [["encodeColor.value", { value: "#be123c" }], ["removeEncoding.color", { channel: "color" }]] }
  },
  {
    finding: "FAIL-17", description: "a pie coloured by another field throws untyped",
    match: { invariant: "untyped-error", key: "encodeColor.field", kind: "pie" },
    repro: { base: "gapminder-pie", steps: [["encodeColor.field", { field: "year" }]] }
  },
  {
    finding: "FAIL-17", description: "a filtered histogram throws untyped when its data grows",
    match: { invariant: "untyped-error", key: "reviseData", kind: "histogram" },
    repro: {
      base: "cars-histogram",
      steps: [["filterMarks", { field: "cylinders", op: "oneOf", values: ["8 cyl", "4 cyl"] }], ["reviseData", "scale:1.5"]]
    }
  },
  {
    finding: "FAIL-17", description: "a line coloured by a field throws untyped when a series has one point",
    match: { invariant: "untyped-error", key: ["encodeColor.field", "editPlot.color"], kind: "line" },
    repro: { base: "cars-dot", steps: [["switchMark", { to: "line" }], ["encodeColor.field", { field: "origin" }]] }
  },
  {
    finding: "FAIL-17", description: "a violin coloured by a field other than its category throws untyped",
    match: { invariant: "untyped-error", kind: "violin" },
    repro: { base: "gapminder-violin", steps: [["editPlot.color", { color: "year" }]] }
  },
  {
    finding: "FAIL-17", description: "editing the title or labels of a removed axis throws untyped",
    match: {
      invariant: "untyped-error", key: ["editXAxisTitle", "editYAxisTitle", "editXAxisLabels", "editYAxisLabels"],
      after: ["removeXAxis", "removeYAxis"]
    },
    repro: { base: "gapminder-lollipop", steps: [["removeXAxis", {}], ["editXAxisTitle", { text: "Group" }]] }
  },
  {
    finding: "API-02", description: "editPlot({ color }) naming the create-time field after encodeColor changed it does nothing",
    match: { property: "mark-count", key: "editPlot.color" },
    repro: {
      base: "sales-grouped-bar",
      steps: [["encodeColor.field", { field: "year" }], ["editPlot.color", { color: "segment" }]]
    }
  },
  {
    finding: "API-02", description: "editPlot({ color }) after the colour was removed and the mark switched twice gives one colour",
    match: { property: "color-field", key: "editPlot.color" },
    repro: {
      base: "sales-grouped-bar",
      steps: [["removeEncoding.color", { channel: "color" }], ["switchMark", { to: "violin" }],
        ["switchMark", { to: "bar", aggregate: "sum" }], ["editPlot.color", { color: "segment" }]]
    }
  },
  {
    finding: "FLOW-08", description: "a category order by the plot's measure stays on the old measure after editPlot({ value })",
    match: { property: "order", key: ["editPlot.value", "editPlot.aggregate", "reviseData"] },
    repro: {
      base: "sales-bar",
      steps: [["editPlot.value", { value: "price" }], ["orderCategories", { direction: "ascending" }],
        ["editPlot.value", { value: "sales" }]]
    }
  },
  {
    finding: "API-25", description: "a removed category axis comes back when a violin plot turns",
    match: { property: "axis-removed", kind: "violin" },
    repro: {
      base: "cars-hbar",
      steps: [["editPlot.orientation", { orientation: "vertical" }], ["switchMark", { to: "violin" }],
        ["removeXAxis", {}], ["editPlot.orientation", { orientation: "horizontal" }]]
    }
  },
  {
    finding: "API-25", description: "a removed grid comes back after switchMark",
    match: { property: "grid-removed", key: "switchMark" },
    repro: {
      base: "gapminder-lollipop",
      steps: [["switchMark", { to: "box" }], ["removeGrid", {}], ["switchMark", { to: "lollipop", aggregate: "median" }]]
    }
  },
  {
    finding: "EDIT-14", description: "editPlot({ color: false }) on a box plot coloured by its category keeps the colours",
    match: { property: "color-default", key: "editPlot.colorOff" },
    repro: {
      base: "cars-box",
      steps: [["editPlot.category", { category: "cylinders" }], ["encodeColor.field", { field: "cylinders" }],
        ["editPlot.colorOff", { color: false }]]
    }
  },
  {
    finding: "FLOW-09", description: "switchMark to a summary plot is refused for a colour field it could keep (encoding-not-kept)",
    match: { invariant: "refused", property: "encoding-not-kept", key: "switchMark" },
    repro: { base: "sales-grouped-bar", steps: [["encodeColor.field", { field: "year" }], ["switchMark", { to: "dot" }]] }
  },
  {
    finding: "FLOW-09", description: "switchMark from a box plot drops its mark labels",
    match: { property: "labels", key: "switchMark" },
    repro: { base: "cars-box", steps: [["createMarkLabels", {}], ["switchMark", { to: "bar", aggregate: "max" }]] }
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
