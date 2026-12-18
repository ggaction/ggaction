import { lstatSync, readFileSync, readlinkSync, readdirSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { runCheck } from "./run-check.js";
import { partitionNormalTests, partitionTestFiles } from "./test-sharding.js";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  assertCriticalCoverage,
  assertSourceCoverage,
  CRITICAL_COVERAGE_FLOORS,
  parseCoverageTable
} from "./coverage-policy.js";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const testRoot = path.join(repositoryRoot, "test");
const capabilityRegistry = JSON.parse(readFileSync(
  path.join(testRoot, "capabilities.json"),
  "utf8"
));

if (capabilityRegistry.version !== 2) {
  throw new Error("test/capabilities.json must use contract version 2.");
}

function normalizeCapabilityEntry(name, entry) {
  if (
    entry === null ||
    typeof entry !== "object" ||
    !["file", "prefix"].includes(entry.type) ||
    typeof entry.path !== "string" ||
    entry.path.length === 0 ||
    entry.path.startsWith("/") ||
    entry.path.includes("\\") ||
    entry.path.split("/").includes("..")
  ) {
    throw new Error(`Invalid test capability entry for "${name}".`);
  }
  return Object.freeze({ type: entry.type, path: entry.path });
}

export const TEST_CAPABILITIES = Object.freeze(Object.fromEntries(
  Object.entries(capabilityRegistry.capabilities).map(([name, entries]) => [
    name,
    Object.freeze(entries.map(entry => normalizeCapabilityEntry(name, entry)))
  ])
));
const REALISTIC_TEST_ENTRIES = TEST_CAPABILITIES.realistic ?? Object.freeze([]);
// Normal-suite files that need what `npm test` does not set up run with the
// suite that has it: a file that launches Chromium runs with the browser
// suite, a file that installs the packed package into consumers runs with the
// installed suite (CI runs both; see .github/workflows/ci.yml).
const EXPLICIT_TEST_ENTRIES = Object.freeze([
  ["browser", TEST_CAPABILITIES["browser-runtime"] ?? Object.freeze([])],
  ["installed", TEST_CAPABILITIES["installed-package"] ?? Object.freeze([])],
  ["realistic", REALISTIC_TEST_ENTRIES]
]);

const NORMAL_SUITES = Object.freeze([
  "unit",
  "contracts",
  "charts",
  "gates",
  "docs"
]);
const SPECIAL_SUITES = Object.freeze(["browser", "installed", "realistic", "render"]);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  });
}

export function classifyTestFile(file, root = testRoot) {
  const relative = path.relative(root, file);
  const normalized = relative.split(path.sep).join("/");
  const [owner] = relative.split(path.sep);
  if (
    file.endsWith(".render.js") &&
    (owner === "charts" || owner === "gates")
  ) {
    return "render";
  }
  if (file.endsWith(".browser.js") && owner === "browser") return "browser";
  if (file.endsWith(".test.js")) {
    const explicit = EXPLICIT_TEST_ENTRIES.find(([, entries]) =>
      entries.some(entry => matchesCapabilityEntry(normalized, entry)));
    if (explicit !== undefined) return explicit[0];
  }
  if (file.endsWith(".test.js") && NORMAL_SUITES.includes(owner)) return owner;
  return undefined;
}

export function matchesCapabilityEntry(relative, entry) {
  return entry.type === "file"
    ? relative === entry.path
    : relative.startsWith(entry.path);
}

function matchesSelector(file, root, selector) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (selector.startsWith("chart:")) {
    return relative.startsWith(`charts/${selector.slice("chart:".length)}/`);
  }
  if (selector.startsWith("capability:")) {
    const name = selector.slice("capability:".length);
    const paths = TEST_CAPABILITIES[name];
    if (!paths) {
      throw new Error(
        `Unknown test capability "${name}". Expected one of: ` +
        `${Object.keys(TEST_CAPABILITIES).join(", ")}.`
      );
    }
    return paths.some(entry => matchesCapabilityEntry(relative, entry));
  }
  const value = selector.replace(/^test\//, "").replace(/\\/g, "/");
  if (value.endsWith(".js")) return relative === value;
  const prefix = value.endsWith("/") ? value : `${value}/`;
  return relative.startsWith(prefix);
}

export function collectTestFiles(suite = "all", root = testRoot, selectors = []) {
  for (const selector of selectors) {
    if (selector.startsWith("capability:") && !Object.hasOwn(TEST_CAPABILITIES, selector.slice(11))) {
      throw new Error(`Unknown test capability "${selector.slice(11)}".`);
    }
  }
  const requested = suite === "all" || suite === "coverage"
    ? new Set(NORMAL_SUITES)
    : new Set([suite]);
  return walk(root)
    .filter(file => requested.has(classifyTestFile(file, root)))
    .filter(file => selectors.length === 0 || selectors.some(
      selector => matchesSelector(file, root, selector)
    ))
    .sort();
}

function coverageSummary(output) {
  const coverage = parseCoverageTable(output).get("all files");
  if (coverage === undefined) return "Coverage thresholds passed.\n";
  return `Coverage: ${coverage.lines}% lines, ${coverage.branches}% branches, ` +
    `${coverage.functions}% functions; ` +
    `${Object.keys(CRITICAL_COVERAGE_FLOORS).length} critical floors passed.\n`;
}

export function parseTestShard(argument) {
  const match = /^--shard=(\d+)\/(\d+)$/.exec(argument);
  if (match === null) {
    throw new Error(
      `Invalid test shard "${argument}". Expected --shard=<index>/<total>.`
    );
  }
  const index = Number(match[1]);
  const total = Number(match[2]);
  if (!Number.isSafeInteger(index) || !Number.isSafeInteger(total) || index < 1 || total < 1 || index > total) {
    throw new Error(
      `Invalid test shard "${argument}". Expected 1 <= index <= total.`
    );
  }
  return Object.freeze({ index, total });
}

// A file whose process never ends (a handle left open after a failure, a
// native call that stalls) reports nothing and holds every later file's
// report until the whole check deadline passes. The runner cuts such a file
// and names it. The slowest file takes about 25 minutes on a slow CI machine.
export const TEST_FILE_TIMEOUT_MS = 45 * 60 * 1000;

// node --test-timeout exists from Node 20.11 (and 21.2).
export function supportsTestTimeout(version = process.versions.node) {
  const [major, minor] = version.split(".").map(Number);
  return major > 21 || (major === 21 && minor >= 2) || (major === 20 && minor >= 11);
}

// Coverage dealt over runners. A shard runs its files with V8 recording what
// they execute (`coverage --shard=<i>/<n>`), keeping what was recorded of the
// library under RAW_COVERAGE; `coverage --join=<n>` then makes the one report
// the thresholds are held against from what every shard recorded.
export const RAW_COVERAGE = ".artifacts/coverage/raw";
export const COVERAGE_ARGUMENTS = Object.freeze([
  "--experimental-test-coverage",
  "--test-coverage-include=src/**/*.js",
  "--test-coverage-lines=94",
  "--test-coverage-branches=89",
  "--test-coverage-functions=98"
]);
const coverageJoinFile = path.join(repositoryRoot, "scripts/coverage-join.js");

export function parseCoverageJoin(argument) {
  const match = /^--join=(\d+)$/.exec(argument);
  const total = match === null ? NaN : Number(match[1]);
  if (!Number.isSafeInteger(total) || total < 1) {
    throw new Error(`Invalid coverage join "${argument}". Expected --join=<shards>.`);
  }
  return total;
}

/** The report of a joined coverage run: the join file alone, under the thresholds. */
export function coverageJoinArguments() {
  return ["--test", ...COVERAGE_ARGUMENTS, coverageJoinFile];
}

const shardDirectory = ({ index, total }) => path.join(repositoryRoot, RAW_COVERAGE, `${index}-of-${total}`);

// V8 records every script a process loads. The report reads the library's
// alone, so only those are kept: what a shard hands on is a fraction as large.
function keepLibraryCoverage(directory) {
  const library = new URL("../src/", import.meta.url).href;
  for (const name of readdirSync(directory)) {
    if (!/^coverage-\d+-\d{13}-\d+\.json$/.test(name)) continue;
    const file = path.join(directory, name);
    let recorded;
    // A process a test stops while it is writing leaves half a record: it is
    // not what the suite covers.
    try { recorded = JSON.parse(readFileSync(file, "utf8")); } catch { rmSync(file); continue; }
    const result = recorded.result.filter(script => script.url.startsWith(library));
    if (result.length === 0) rmSync(file);
    else writeFileSync(file, JSON.stringify({ result, timestamp: recorded.timestamp }));
  }
}

/** What every shard of a joined coverage run must have recorded, or the reason it is not all there. */
export function missingCoverageShards(total, expected, read) {
  const problems = [], seen = [];
  for (let index = 1; index <= total; index += 1) {
    const shard = read({ index, total });
    if (shard === undefined) { problems.push(`shard ${index}/${total} recorded nothing`); continue; }
    if (shard.status !== 0) problems.push(`shard ${index}/${total} failed (${shard.status})`);
    seen.push(...shard.files);
  }
  const absent = expected.filter(file => !seen.includes(file));
  if (absent.length > 0) problems.push(`${absent.length} test files ran in no shard, ${absent[0]} among them`);
  if (seen.length !== new Set(seen).size) problems.push("a test file ran in more than one shard");
  return problems;
}

function selectShard(suite, files, shard) {
  const partition = suite === "all" || suite === "coverage" ? partitionNormalTests : partitionTestFiles;
  return partition(files, shard.total)[shard.index - 1];
}

export function planTestRun(suite, files, shard, { nodeVersion = process.versions.node } = {}) {
  const partition = shard === undefined ? undefined : selectShard(suite, files, shard);
  const selected = partition?.files ?? files;
  const concurrency = suite === "realistic" ? 2 : 4;
  // Keep long synchronous corpus sweeps under regular GC pressure. Private
  // generation/execution children retain their separately explicit heap limits.
  const args = [
    ...(suite === "realistic" ? ["--max-old-space-size=512"] : []),
    "--test", `--test-concurrency=${concurrency}`,
    ...(supportsTestTimeout(nodeVersion) ? [`--test-timeout=${TEST_FILE_TIMEOUT_MS}`] : [])
  ];
  // A shard of a coverage run only records; the joined run reports.
  if (suite === "coverage" && shard === undefined) args.push(...COVERAGE_ARGUMENTS);
  args.push(...selected);
  return { args, selected, partition };
}

// Decode only after joining a stream's bytes: a data event can split the
// multi-byte info marker used by Node's coverage table at any byte boundary.
export function createTestOutputCapture() {
  const chunks = [];
  return {
    write(chunk) { chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); },
    toString() { return Buffer.concat(chunks).toString("utf8"); }
  };
}

export function hashUntrackedInputs(files, root = repositoryRoot) {
  return Object.fromEntries(files.map(file => {
    const target = path.join(root, file);
    // Hash the checkout's link identity without following dependency directories.
    const input = lstatSync(target).isSymbolicLink()
      ? `symlink\0${readlinkSync(target)}` : readFileSync(target);
    return [file, createHash("sha256").update(input).digest("hex")];
  }));
}

async function run(suite, selectors, shard, join) {
  const files = collectTestFiles(suite, testRoot, selectors);
  if (files.length === 0) {
    if (suite === "gates" && selectors.length === 0) {
      process.stdout.write("No active gate tests.\n");
      return;
    }
    const suffix = selectors.length === 0 ? "" : ` matching ${selectors.join(", ")}`;
    throw new Error(`No test files found for suite "${suite}"${suffix}.`);
  }
  for (const selector of selectors) {
    if (!files.some(file => matchesSelector(file, testRoot, selector))) {
      throw new Error(`Test selector "${selector}" matches no tests in suite "${suite}".`);
    }
  }
  const coverage = suite === "coverage" && shard === undefined;
  const relative = list => list.map(file => path.relative(repositoryRoot, file).split(path.sep).join("/"));
  if (join !== undefined) {
    const problems = missingCoverageShards(join, relative(files), ({ index, total }) => {
      try { return JSON.parse(readFileSync(path.join(shardDirectory({ index, total }), "shard.json"), "utf8")); }
      catch { return undefined; }
    });
    if (problems.length > 0) throw new Error(`Coverage cannot be joined: ${problems.join("; ")}.`);
    process.env.GGACTION_COVERAGE_RAW = path.join(repositoryRoot, RAW_COVERAGE);
  }
  if (suite === "coverage" && shard !== undefined) {
    rmSync(shardDirectory(shard), { recursive: true, force: true });
    mkdirSync(shardDirectory(shard), { recursive: true });
    process.env.NODE_V8_COVERAGE = shardDirectory(shard);
  }
  const { args, partition, selected } = planTestRun(suite, files, shard);
  if (partition !== undefined) {
    process.stdout.write(`${JSON.stringify({ shard, files: partition.files.map(file => path.relative(testRoot, file)), estimatedMs: partition.estimatedMs })}\n`);
    if (partition.files.length === 0) {
      process.stdout.write("No files assigned to this shard.\n");
      return;
    }
  }
  if (suite === "realistic") args.unshift("--import", path.join(repositoryRoot, "scripts/test-file-metrics.js"));
  const stdout = createTestOutputCapture(), stderr = createTestOutputCapture();
  const code = await runCheck(`suite-${suite}`, process.execPath, join === undefined ? args : coverageJoinArguments(), {
    cwd: repositoryRoot,
    discovery: { suite, selectors, files: relative(selected) },
    ...(coverage ? { stdout, stderr } : {})
  });
  if (suite === "coverage" && shard !== undefined) {
    keepLibraryCoverage(shardDirectory(shard));
    writeFileSync(path.join(shardDirectory(shard), "shard.json"), JSON.stringify({
      ...shard, status: code, node: process.version,
      files: relative(selected)
    }, null, 2));
  }
  if (coverage) {
    const output = stdout.toString() + stderr.toString();
    const directory = path.join(repositoryRoot, ".artifacts/coverage");
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "report.log"), output);
    const git = args => spawnSync("git", args, { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }).stdout?.trim();
    writeFileSync(path.join(directory, "receipt.json"), JSON.stringify({
      node: process.version, platform: process.platform, arch: process.arch,
      status: code, files: files.map(file => path.relative(repositoryRoot, file)),
      sourceCommit: git(["rev-parse", "HEAD"]),
      workingTree: git(["status", "--porcelain"]),
      untrackedSha256: hashUntrackedInputs((git(["ls-files", "--others", "--exclude-standard", "-z"]) ?? "").split("\0").filter(Boolean)),
      trackedDiffSha256: createHash("sha256").update(git(["diff", "HEAD", "--binary"]) ?? "").digest("hex")
    }, null, 2));
    // Preserve machine-readable metrics even when a threshold later rejects them.
    writeFileSync(path.join(directory, "metrics.json"), JSON.stringify(Object.fromEntries(parseCoverageTable(output)), null, 2));
    if (code === 0) {
      assertSourceCoverage(output);
      assertCriticalCoverage(output);
      process.stdout.write(coverageSummary(output));
    } else process.stdout.write(output);
  }
  process.exitCode = code;
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const requested = process.argv[2] ?? "all";
  const accepted = new Set([
    ...NORMAL_SUITES,
    ...SPECIAL_SUITES,
    "all",
    "coverage"
  ]);
  const suite = accepted.has(requested) ? requested : "all";
  const arguments_ = accepted.has(requested)
    ? process.argv.slice(3)
    : process.argv.slice(2);
  const shardArguments = arguments_.filter(argument => argument.startsWith("--shard"));
  if (shardArguments.length > 1) {
    throw new Error("Only one --shard=<index>/<total> option is allowed.");
  }
  const shard = shardArguments.length === 0
    ? undefined
    : parseTestShard(shardArguments[0]);
  const joinArguments = arguments_.filter(argument => argument.startsWith("--join"));
  if (joinArguments.length > 1 || joinArguments.length === 1 && (suite !== "coverage" || shard !== undefined)) {
    throw new Error("--join=<shards> makes the report of a coverage run dealt over shards: it is given once, to coverage, without --shard.");
  }
  const join = joinArguments.length === 0 ? undefined : parseCoverageJoin(joinArguments[0]);
  const selectors = arguments_.filter(argument => !argument.startsWith("--shard") && !argument.startsWith("--join"));
  if (suite === "coverage" && selectors.length > 0) {
    throw new Error("Coverage requires the complete normal test suite.");
  }
  await run(suite, selectors, shard, join);
}
