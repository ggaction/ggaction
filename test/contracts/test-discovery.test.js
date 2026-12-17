import {
  COVERAGE_ARGUMENTS, coverageJoinArguments, createTestOutputCapture, hashUntrackedInputs, missingCoverageShards, parseCoverageJoin
} from "../../scripts/run-tests.js";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import {
  classifyTestFile,
  collectTestFiles,
  matchesCapabilityEntry,
  parseTestShard,
  TEST_CAPABILITIES,
  TEST_FILE_TIMEOUT_MS,
  supportsTestTimeout,
  planTestRun
} from "../../scripts/run-tests.js";
import { collectReachableModules } from "../support/module-imports.js";
import { REALISTIC_TIMINGS, NORMAL_TIMINGS, partitionNormalTests } from "../../scripts/test-sharding.js";

const testRunnerArguments = (...args) => planTestRun(...args).args;
const testRoot = fileURLToPath(new URL("../", import.meta.url));
const ciWorkflow = readFileSync(
  new URL("../../.github/workflows/ci.yml", import.meta.url),
  "utf8"
);
const searchWorkflow = readFileSync(
  new URL("../../.github/workflows/append-only-search.yml", import.meta.url),
  "utf8"
);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  });
}

test("discovers every normal, render, and browser test recursively exactly once", () => {
  const candidates = walk(testRoot).filter(file =>
    file.endsWith(".test.js") ||
    file.endsWith(".render.js") ||
    file.endsWith(".browser.js")
  );
  const discovered = [
    ...collectTestFiles("all", testRoot),
    ...collectTestFiles("realistic", testRoot),
    ...collectTestFiles("render", testRoot),
    ...collectTestFiles("browser", testRoot),
    ...collectTestFiles("installed", testRoot)
  ];

  assert.deepEqual(new Set(discovered), new Set(candidates));
  assert.equal(new Set(discovered).size, discovered.length);
  for (const file of candidates) {
    assert.notEqual(
      classifyTestFile(file, testRoot),
      undefined,
      path.relative(testRoot, file)
    );
  }
});

test("separates network-backed corpus sweeps from source coverage", () => {
  const normal = collectTestFiles("all", testRoot);
  const realistic = collectTestFiles("realistic", testRoot);

  // Derived, not pinned: every realistic file has a scheduling weight, and
  // every weight names a realistic file (scripts/test-sharding.js).
  assert.deepEqual(
    realistic.map(file => path.relative(testRoot, file).split(path.sep).join("/")).sort(),
    Object.keys(REALISTIC_TIMINGS).sort()
  );
  assert.equal(realistic.every(file => file.endsWith(".test.js")), true);
  assert.equal(realistic.some(file => file.endsWith(
    `${path.sep}dataset-fixtures.test.js`
  )), true);
  for (const name of [
    "realistic-edge-routes.test.js",
    "realistic-graph-drag.test.js",
    "realistic-projections.test.js",
    "realistic-geographic-marks.test.js",
    "realistic-geographic-join.test.js",
    "realistic-pyramid-plots.test.js",
    "realistic-ohlc-plots.test.js",
    "realistic-waterfall-plots.test.js",
    "realistic-geographic-levels.test.js",
    "realistic-geographic-annotations.test.js",
    "realistic-geographic-encodings.test.js",
    "realistic-geographic-camera.test.js",
    "realistic-geographic-transitions.test.js",
    "realistic-guide-transitions.test.js",
    "realistic-axis-label-reflow.test.js",
    "realistic-animation-timeline.test.js",
    "realistic-cartesian-transitions.test.js",
    "realistic-calendar-plots.test.js",
    "realistic-axis-facet-owner-witness.test.js",
    "realistic-layer-plot.test.js",
    "realistic-row-selection.test.js",
    "realistic-logical-selection.test.js",
    "realistic-combined-legend-witness.test.js",
    "realistic-legend-option-witness.test.js",
    "realistic-data-color-contracts.test.js",
    "realistic-conditional-lifecycle.test.js",
    "realistic-structured-paints.test.js",
    "realistic-mark-outlines.test.js",
    "realistic-hierarchy-lifecycle.test.js",
    "realistic-partition-lifecycle.test.js",
    "realistic-inferred-graphs.test.js",
    "realistic-mark-blends.test.js",
    "realistic-mark-shadows.test.js",
    "realistic-flow-layouts.test.js",
    "realistic-contours.test.js",
    "realistic-responsive-layout.test.js",
    "realistic-stream-baselines.test.js",
    "realistic-polar-transitions.test.js",
    "realistic-trail-plots.test.js",
    "realistic-table-plots.test.js",
    "realistic-composition-recipes.test.js"
  ]) {
    assert.equal(realistic.some(file => file.endsWith(`${path.sep}${name}`)), true);
  }
  assert.equal(normal.some(file => realistic.includes(file)), false);
  assert.deepEqual(
    new Set(collectTestFiles("coverage", testRoot)),
    new Set(normal)
  );
});

test("keeps Chromium and installed-package files out of the default suite and runs them in CI", () => {
  const normal = collectTestFiles("all", testRoot).map(file => path.relative(testRoot, file).split(path.sep).join("/"));
  const browser = collectTestFiles("browser", testRoot).map(file => path.relative(testRoot, file).split(path.sep).join("/"));
  const installed = collectTestFiles("installed", testRoot).map(file => path.relative(testRoot, file).split(path.sep).join("/"));
  for (const file of ["docs/executable-browser-programs.test.js", "docs/interaction-regressions.test.js", "unit/support/failure-artifacts.test.js"]) {
    assert.equal(normal.includes(file), false, file);
    assert.equal(browser.includes(file), true, file);
  }
  assert.deepEqual(installed, ["contracts/installed-native-families.test.js"]);
  // The scenario factors need no corpus, so they run in the default suite.
  assert.equal(normal.includes("contracts/generated-scenario-effective-factors.test.js"), true);
  // No default-suite file launches Chromium itself.
  for (const file of normal) {
    assert.doesNotMatch(readFileSync(path.join(testRoot, file), "utf8"), /chromium\.launch\(/, file);
  }
  const coverageJob = ciWorkflow.slice(ciWorkflow.indexOf("\n  coverage-shards:"), ciWorkflow.indexOf("\n  coverage:"));
  const examplesJob = ciWorkflow.slice(ciWorkflow.indexOf("\n  browser-examples:"), ciWorkflow.indexOf("\n  rendering:"));
  const renderingJob = ciWorkflow.slice(ciWorkflow.indexOf("\n  rendering:"), ciWorkflow.indexOf("\n  test:"));
  const spreadJob = ciWorkflow.slice(ciWorkflow.indexOf("\n  node-spread:"), ciWorkflow.indexOf("\n  realistic-data:"));
  assert.match(coverageJob, /node-version: 22/);
  assert.match(coverageJob, /npm run test:coverage/);
  assert.match(renderingJob, /node-version: 20/);
  assert.match(examplesJob, /node-version: 20/);
  assert.match(examplesJob, /npm run test:browser/);
  assert.match(renderingJob, /npm run test:render/);
  assert.match(spreadJob, /node-version: \[20, 24\]/);
  assert.match(spreadJob, /-- npm test/);
  // The daily seeds of the append-only search depend on the date, not on a
  // commit: they run on a schedule, and no CI job draws them.
  assert.doesNotMatch(ciWorkflow, /GGACTION_APPEND_ONLY_SEED/);
  assert.match(searchWorkflow, /^on:\n  schedule:\n    - cron: /m);
  assert.doesNotMatch(searchWorkflow, /^  (pull_request|push):/m);
  assert.match(searchWorkflow, /GGACTION_APPEND_ONLY_SEQUENCES: 300/);
  assert.match(searchWorkflow, /GGACTION_APPEND_ONLY_SEED: daily/);
  assert.match(searchWorkflow, /test\/contracts\/append-only-properties\.test\.js/);
  assert.match(ciWorkflow, /npm run test:installed/);
});

test("shards realistic CI after preparing its dataset cache once", () => {
  assert.match(ciWorkflow, /^\s{2}realistic-data:\s*$/m);
  assert.match(ciWorkflow, /^\s{4}needs: realistic-data\s*$/m);
  assert.match(ciWorkflow, /^\s{8}shard: \[1, 2, 3, 4, 5, 6, 7\]\s*$/m);
  assert.match(
    ciWorkflow,
    /npm run test:realistic -- --shard=\$\{\{ matrix\.shard \}\}\/7/
  );
  const coverageJob = ciWorkflow.slice(
    ciWorkflow.indexOf("\n  coverage-shards:"),
    ciWorkflow.indexOf("\n  documentation:")
  );
  assert.doesNotMatch(coverageJob, /dataset|test:realistic/i);
});

test("does not discover programs or support modules as tests", () => {
  for (const file of walk(testRoot)) {
    if (
      file.endsWith(".test.js") ||
      file.endsWith(".render.js") ||
      file.endsWith(".browser.js")
    ) continue;
    assert.equal(classifyTestFile(file, testRoot), undefined);
  }
});

test("keeps every test module reachable from a suite or module-script entry", () => {
  const moduleEntries = walk(testRoot).filter(file =>
    file.endsWith(".html") || classifyTestFile(file, testRoot) !== undefined
  );
  const reachable = collectReachableModules(moduleEntries, { boundary: testRoot });
  const modules = walk(testRoot).filter(file => file.endsWith(".js"));

  assert.deepEqual(
    modules.filter(file => !reachable.has(file)).map(file => path.relative(testRoot, file)),
    []
  );
});

test("requires every active gate to expose a complete reviewable slice", () => {
  const gateRoot = path.join(testRoot, "gates");
  const gates = (existsSync(gateRoot)
    ? readdirSync(gateRoot, { withFileTypes: true })
    : [])
    .filter(entry => entry.isDirectory())
    .map(entry => ({ entry, files: walk(path.join(gateRoot, entry.name)) }))
    .filter(gate => gate.files.length > 0);

  for (const { entry: gate, files } of gates) {
    assert.equal(
      files.some(file => file.endsWith(".test.js")),
      true,
      `${gate.name} must contain an executable contract test`
    );
    assert.equal(
      files.some(file => file.endsWith(".render.js")),
      true,
      `${gate.name} must contain an executable visual render entry`
    );
    assert.equal(
      files.some(file => /(?:manifest|primitive\.program)\.js$/.test(file)),
      true,
      `${gate.name} must contain a manifest or primitive program`
    );
  }
});

test("keeps stable tests independent from active gate implementations", () => {
  const stableModules = walk(testRoot).filter(file =>
    file.endsWith(".js") &&
    !file.startsWith(path.join(testRoot, "gates") + path.sep)
  );

  for (const file of stableModules) {
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /(?:^|["'])[^"'\n]*\bgates\//m,
      path.relative(testRoot, file)
    );
  }
});

test("keeps stable tests independent from implementation roadmap records", () => {
  const implementationRecordPath = ["agent_docs", "impl"].join("/");
  const stableModules = walk(testRoot).filter(file =>
    file.endsWith(".js") &&
    !file.startsWith(path.join(testRoot, "gates") + path.sep)
  );

  for (const file of stableModules) {
    const source = readFileSync(file, "utf8").replaceAll(
      `${implementationRecordPath}/AGENTS.md`,
      ""
    );
    assert.equal(
      source.includes(implementationRecordPath),
      false,
      path.relative(testRoot, file)
    );
  }
});

test("selects tests by chart, capability, or relative path", () => {
  const histogram = collectTestFiles("all", testRoot, [
    "chart:cars-histogram"
  ]);
  assert.equal(histogram.length > 0, true);
  assert.equal(histogram.every(file => file.includes(
    `${path.sep}charts${path.sep}cars-histogram${path.sep}`
  )), true);

  const selection = collectTestFiles("all", testRoot, [
    "capability:selection"
  ]);
  assert.equal(selection.length > 0, true);
  assert.equal(selection.every(file =>
    TEST_CAPABILITIES.selection.some(entry =>
      matchesCapabilityEntry(
        path.relative(testRoot, file).split(path.sep).join("/"),
        entry
      )
    )
  ), true);

  const scales = collectTestFiles("all", testRoot, ["unit/actions/scales"]);
  assert.equal(scales.length > 0, true);
  assert.equal(scales.every(file => file.includes(
    `${path.sep}unit${path.sep}actions${path.sep}scales${path.sep}`
  )), true);

  assert.deepEqual(collectTestFiles("all", testRoot, ["scales"]), []);
  assert.deepEqual(
    collectTestFiles("all", testRoot, ["contracts/test-discovery.test.js"]),
    [path.join(testRoot, "contracts", "test-discovery.test.js")]
  );
});

test("caps file concurrency without changing file order or coverage policy", () => {
  const files = Object.freeze([
    "/repository/test/unit/example.test.js",
    "/repository/test/contracts/example.test.js"
  ]);
  const current = { nodeVersion: "20.20.2" };

  assert.deepEqual(testRunnerArguments("all", files, undefined, current), [
    "--test",
    "--test-concurrency=4",
    "--test-timeout=2700000",
    ...files
  ]);
  assert.deepEqual(testRunnerArguments("coverage", files, undefined, current), [
    "--test",
    "--test-concurrency=4",
    "--test-timeout=2700000",
    "--experimental-test-coverage",
    "--test-coverage-include=src/**/*.js",
    "--test-coverage-lines=94",
    "--test-coverage-branches=89",
    "--test-coverage-functions=98",
    ...files
  ]);
  assert.deepEqual(testRunnerArguments("realistic", files, undefined, current), [
    "--max-old-space-size=512",
    "--test",
    "--test-concurrency=2",
    "--test-timeout=2700000",
    ...files
  ]);
  assert.deepEqual(
    testRunnerArguments("realistic", files, { index: 2, total: 7 }, current),
    [
      "--max-old-space-size=512",
      "--test",
      "--test-concurrency=2",
      "--test-timeout=2700000",
      files[0]
    ]
  );
  // A file that never finishes is cut and named rather than holding the run
  // to its deadline; a Node without the flag runs as before.
  assert.equal(TEST_FILE_TIMEOUT_MS, 45 * 60 * 1000);
  assert.deepEqual(
    ["20.10.0", "20.11.0", "21.1.0", "21.2.0", "22.0.0", "24.3.0"].map(supportsTestTimeout),
    [false, true, false, true, true, true]
  );
  assert.deepEqual(testRunnerArguments("all", files, undefined, { nodeVersion: "20.10.0" }), [
    "--test",
    "--test-concurrency=4",
    ...files
  ]);
  assert.deepEqual(files, [
    "/repository/test/unit/example.test.js",
    "/repository/test/contracts/example.test.js"
  ]);
});

test("validates realistic shard coordinates before invoking Node", () => {
  assert.deepEqual(parseTestShard("--shard=1/7"), { index: 1, total: 7 });
  assert.deepEqual(parseTestShard("--shard=7/7"), { index: 7, total: 7 });
  for (const value of [
    "--shard",
    "--shard=0/7",
    "--shard=8/7",
    "--shard=1/0",
    "--shard=one/seven"
  ]) {
    assert.throws(() => parseTestShard(value), /Invalid test shard/);
  }
});

test("the two browser jobs run every browser file exactly once", () => {
  const files = collectTestFiles("browser");
  const selected = [1, 2].flatMap(index => planTestRun("browser", files, { index, total: 2 }).selected);
  assert.deepEqual(selected.sort(), files);
});

for (const total of [4, 7]) {
  test(`the default suite runs once across ${total} shards without losing or repeating a file`, () => {
    const files = collectTestFiles("all");
    const shards = partitionNormalTests(files, total);
    assert.deepEqual(shards.flatMap(shard => shard.files).sort(), files);
    assert.deepEqual(partitionNormalTests([...files].reverse(), total), shards);
    const known = new Set(files.map(file => path.relative(testRoot, file).split(path.sep).join("/")));
    for (const file of Object.keys(NORMAL_TIMINGS)) assert.ok(known.has(file), file);
    const slowest = Object.keys(NORMAL_TIMINGS)
      .sort((a, b) => NORMAL_TIMINGS[b] - NORMAL_TIMINGS[a]).slice(0, shards.length)
      .map(file => path.join(testRoot, file));
    for (const shard of shards) {
      assert.equal(shard.files.filter(file => slowest.includes(file)).length, 1);
    }
    const weights = shards.map(shard => shard.estimatedMs);
    assert.ok(Math.max(...weights) / Math.min(...weights) < 1.05, weights.join(", "));
    for (const { index, files: expected } of shards) {
      for (const suite of ["all", "coverage"]) {
        const plan = planTestRun(suite, files, { index, total: shards.length });
        assert.deepEqual(plan.selected, expected);
        assert.deepEqual(plan.args.filter(arg => arg.endsWith(".test.js")), expected);
      }
    }
  });
}

test("quick checks are explicit normal files and accept additional focused selectors", () => {
  const quick = collectTestFiles("all", testRoot, ["capability:quick"]);
  assert.ok(quick.length > 0);
  assert.equal(quick.length, TEST_CAPABILITIES.quick.length);
  assert.ok(TEST_CAPABILITIES.quick.every(entry => entry.type === "file"));
  const extra = "contracts/test-discovery.test.js";
  assert.deepEqual(collectTestFiles("all", testRoot, ["capability:quick", extra]),
    [...quick, path.join(testRoot, extra)].sort());
});

test("a coverage shard records without reporting, and the joined run reports from one file under the thresholds", () => {
  const files = ["a.test.js", "b.test.js"];
  const shard = testRunnerArguments("coverage", files, { index: 1, total: 2 }, { nodeVersion: "22.20.0" });
  assert.deepEqual(shard.filter(argument => argument.startsWith("--experimental") || argument.startsWith("--test-coverage")), []);
  assert.deepEqual(shard.filter(argument => argument.endsWith(".test.js")), ["a.test.js"]);
  const joined = coverageJoinArguments();
  assert.deepEqual(joined.slice(0, -1), ["--test", ...COVERAGE_ARGUMENTS]);
  assert.equal(path.relative(path.join(testRoot, ".."), joined.at(-1)), path.join("scripts", "coverage-join.js"));
  assert.deepEqual(COVERAGE_ARGUMENTS.slice(1), testRunnerArguments("coverage", files, undefined, { nodeVersion: "22.20.0" })
    .filter(argument => argument.startsWith("--test-coverage")));
  assert.equal(parseCoverageJoin("--join=4"), 4);
  for (const value of ["--join", "--join=0", "--join=four", "--join=1/4"]) {
    assert.throws(() => parseCoverageJoin(value), /Invalid coverage join/);
  }
  // A join is refused unless every shard recorded, passed, and together ran every file once.
  const recorded = { 1: { status: 0, files: ["a"] }, 2: { status: 0, files: ["b"] } };
  const read = shards => ({ index }) => shards[index];
  assert.deepEqual(missingCoverageShards(2, ["a", "b"], read(recorded)), []);
  assert.match(missingCoverageShards(2, ["a", "b"], read({ 1: recorded[1] })).join("; "), /shard 2\/2 recorded nothing; 1 test files ran in no shard, b among them/);
  assert.match(missingCoverageShards(2, ["a", "b"], read({ ...recorded, 2: { status: 1, files: ["b"] } })).join("; "), /shard 2\/2 failed \(1\)/);
  assert.match(missingCoverageShards(2, ["a", "b"], read({ ...recorded, 2: { status: 0, files: ["a", "b"] } })).join("; "), /more than one shard/);
  const runner = fileURLToPath(new URL("../../scripts/run-tests.js", import.meta.url));
  for (const [args, message] of [[["all", "--join=4"], /--join=<shards> makes the report of a coverage run/],
    [["coverage", "--shard=1/4", "--join=4"], /--join=<shards> makes the report of a coverage run/],
    [["coverage", "unit/grammar"], /Coverage requires the complete normal test suite/]]) {
    const refused = spawnSync(process.execPath, [runner, ...args], { encoding: "utf8", timeout: 30_000 });
    assert.equal(refused.status, 1, args.join(" "));
    assert.match(refused.stderr, message);
  }
});

test("maps every named capability entry to an exact file or prefix", () => {
  const discovered = [
    ...collectTestFiles("all", testRoot),
    ...collectTestFiles("realistic", testRoot),
    ...collectTestFiles("render", testRoot),
    ...collectTestFiles("browser", testRoot),
    ...collectTestFiles("installed", testRoot)
  ];
  assert.deepEqual(Object.keys(TEST_CAPABILITIES), [...Object.keys(TEST_CAPABILITIES)].sort());
  for (const [name, entries] of Object.entries(TEST_CAPABILITIES)) {
    assert.equal(entries.length > 0, true, name);
    for (const entry of entries) {
      assert.equal(["file", "prefix"].includes(entry.type), true, name);
      assert.equal(typeof entry.path, "string", name);
      assert.equal(entry.path.length > 0, true, name);
      assert.equal(
        discovered.some(file => matchesCapabilityEntry(
          path.relative(testRoot, file).split(path.sep).join("/"),
          entry
        )),
        true,
        `${name}: ${entry.type} ${entry.path}`
      );
    }
    assert.equal(
      ["all", "realistic", "render", "browser", "installed"].some(suite =>
        collectTestFiles(suite, testRoot, [`capability:${name}`]).length > 0
      ),
      true,
      name
    );
  }
  assert.throws(
    () => collectTestFiles("all", testRoot, ["capability:unknown"]),
    /Unknown test capability/
  );
});

test("assigns every normal test file to at least one named capability", () => {
  const unowned = collectTestFiles("all", testRoot).filter(file => {
    const relative = path.relative(testRoot, file).split(path.sep).join("/");
    return !Object.values(TEST_CAPABILITIES).some(entries =>
      entries.some(entry => matchesCapabilityEntry(relative, entry))
    );
  });

  assert.deepEqual(unowned.map(file => path.relative(testRoot, file)), []);
});

test("validates every selector before short-circuit matching", () => {
  for (const selectors of [
    ["unit", "contracts", "charts", "docs", "gates", "capability:does-not-exist"],
    ["capability:does-not-exist", "unit"]
  ]) assert.throws(() => collectTestFiles("all", undefined, selectors), /Unknown test capability/);
});

test("runner rejects each unmatched selector before executing any selected tests", () => {
  const runner = fileURLToPath(new URL("../../scripts/run-tests.js", import.meta.url));
  for (const invalid of ["unit/no-such-test.test.js", "unit/no-such-directory", "contracts/test-discovery.test.js"]) {
    const result = spawnSync(process.execPath, [runner, "unit", "unit/support/test-sharding.test.js", invalid], { encoding: "utf8", timeout: 30_000 });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(`Test selector "${invalid}" matches no tests in suite "unit".`), result.stderr);
    assert.doesNotMatch(result.stdout, /# tests|Subtest:/);
  }
});


test("coverage capture preserves UTF-8 markers across every byte boundary", () => {
  const report = "ℹ src | | | |\nℹ  example.js | 100 | 90 | 100 |\n";
  const bytes = Buffer.from(report);
  for (let split = 1; split < bytes.length; split++) {
    const capture = createTestOutputCapture();
    capture.write(bytes.subarray(0, split));
    capture.write(bytes.subarray(split));
    assert.equal(capture.toString(), report);
  }
  const stdout = createTestOutputCapture(), stderr = createTestOutputCapture();
  for (const byte of bytes) { stdout.write(Buffer.from([byte])); stderr.write("diagnostic\n"); }
  assert.equal(stdout.toString(), report);
  assert.equal(stderr.toString(), "diagnostic\n".repeat(bytes.length));
});

test("coverage provenance hashes untracked symlinks without reading their directory", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ggaction-coverage-inputs-"));
  try {
    writeFileSync(path.join(directory, "source.js"), "export const value = 1;\n");
    symlinkSync(directory, path.join(directory, "dependencies"), "junction");
    const hash = value => createHash("sha256").update(value).digest("hex");
    assert.deepEqual(hashUntrackedInputs(["source.js", "dependencies"], directory), {
      "source.js": hash("export const value = 1;\n"),
      dependencies: hash(`symlink\0${readlinkSync(path.join(directory, "dependencies"))}`)
    });
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
