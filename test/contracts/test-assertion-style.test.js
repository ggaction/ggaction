import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Two checks every test file says the same way, through one shared helper:
// - "this value did not change" is stateSnapshot/assertStateUnchanged, and
//   "the refused call left the program as it was" is assertRefusedUntouched
//   (test/support/program-state.js), not a hand-taken JSON.stringify snapshot;
// - "these numbers are close" is within/assertClose
//   (test/support/numeric-assertions.js), not an inline Math.abs comparison or
//   a local close/near helper.

const root = fileURLToPath(new URL("../", import.meta.url));
// The helpers themselves, and this file (its comments and fixtures name the
// forms it rejects).
const HELPERS = new Set(["support/program-state.js", "support/numeric-assertions.js", "contracts/test-assertion-style.test.js"]);

let sources;
function testSources() {
  if (sources) return sources;
  const files = [];
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith(".js")) files.push(file);
    }
  };
  walk(root);
  return sources = files
    .map(file => ({ file: path.relative(root, file).split(path.sep).join("/"), source: readFileSync(file, "utf8") }))
    .filter(({ file }) => !HELPERS.has(file));
}

const lineOf = (source, index) => source.slice(0, index).split("\n").length;

// Index of the parenthesis that closes the one at `open` (strings skipped).
function closing(source, open) {
  let depth = 0;
  for (let index = open; index < source.length; index++) {
    const char = source[index];
    if (char === "\"" || char === "'" || char === "`") {
      for (index++; index < source.length && source[index] !== char; index++) if (source[index] === "\\") index++;
    } else if (char === "(") depth++;
    else if (char === ")" && --depth === 0) return index;
  }
  return -1;
}

function snapshotComparisons(source) {
  const found = [];
  const snapshots = new Map();
  for (const match of source.matchAll(/(?:\b(?:const|let)\s+|,\s*)(\w+)\s*=\s*JSON\.stringify\(/g)) {
    const open = match.index + match[0].length - 1, close = closing(source, open);
    if (close > 0) snapshots.set(match[1], [...(snapshots.get(match[1]) ?? []), source.slice(open + 1, close).trim()]);
  }
  for (const match of source.matchAll(/assert\.(?:strict)?[Ee]qual\(\s*JSON\.stringify\(/g)) {
    const open = match.index + match[0].length - 1, close = closing(source, open);
    const name = /^\s*,\s*(\w+)\s*[,)]/.exec(source.slice(close + 1, close + 80))?.[1];
    if (close > 0 && snapshots.get(name)?.includes(source.slice(open + 1, close).trim())) found.push(lineOf(source, match.index));
  }
  return found;
}

// `assert.ok(Math.abs(a - b) < t)` (or `assert.equal(..., true)`): a difference
// within a tolerance. `Math.abs(x) <= bound` is a bound, not a closeness check.
function inlineCloseness(source) {
  const found = [];
  for (const match of source.matchAll(/assert\.(?:ok|equal)\(\s*Math\.abs\(/g)) {
    const open = match.index + match[0].length - 1, close = closing(source, open);
    if (close < 0 || !/[\w)\]]\s*[-+]\s*[\w.(]/.test(source.slice(open + 1, close))) continue;
    if (!/^\s*<=?/.test(source.slice(close + 1, close + 8))) continue;
    // A tolerance combined with another condition (absolute || relative) is
    // a rule of its own, not one closeness check.
    const end = closing(source, match.index + match[0].indexOf("("));
    if (!/&&|\|\|/.test(source.slice(close + 1, end))) found.push(lineOf(source, match.index));
  }
  return found;
}

// A local helper named for closeness whose body compares a difference.
function localClosenessHelpers(source) {
  return [...source.matchAll(/function\s+((?:assert)?(?:close|near|approx|almost|nearly)\w*)\s*\([^)]*\)\s*\{[^{}]{0,400}?Math\.abs\(/gi)]
    .map(match => `${match[1]}@${lineOf(source, match.index)}`);
}

test("no test compares a JSON.stringify snapshot it took by hand", () => {
  const offenders = testSources().flatMap(({ file, source }) => snapshotComparisons(source).map(line => `${file}:${line}`));
  assert.deepEqual(offenders, [], "use stateSnapshot/assertStateUnchanged or assertRefusedUntouched (test/support/program-state.js)");
});

test("no test checks closeness with an inline Math.abs comparison", () => {
  const offenders = testSources().flatMap(({ file, source }) => inlineCloseness(source).map(line => `${file}:${line}`));
  assert.deepEqual(offenders, [], "use assertClose or within(tolerance) (test/support/numeric-assertions.js)");
});

test("no test defines a closeness helper of its own", () => {
  const offenders = testSources().flatMap(({ file, source }) => localClosenessHelpers(source).map(where => `${file}:${where}`));
  assert.deepEqual(offenders, [], "use assertClose or within(tolerance) (test/support/numeric-assertions.js)");
});

test("the style checks find what they forbid", () => {
  assert.deepEqual(snapshotComparisons("const before = JSON" + ".stringify(p);\nassert.equal(JSON.stringify(p), before);"), [2]);
  assert.deepEqual(snapshotComparisons("const a = 1, before = JSON" + ".stringify(p.graphicSpec);\nassert.equal(JSON.stringify(p.graphicSpec), before, 'm');"), [2]);
  assert.deepEqual(snapshotComparisons("assert.equal(JSON.stringify(value), '{\"a\":1}');"), []);
  assert.deepEqual(inlineCloseness("assert.ok(Math" + ".abs(a - b) < 1e-9);"), [1]);
  assert.deepEqual(inlineCloseness("assert.equal(Math" + ".abs(a - b) <= 1, true);"), [1]);
  assert.deepEqual(inlineCloseness("assert.ok(Math.abs(a - b) >= 60);"), []);
  assert.deepEqual(inlineCloseness("assert.ok(Math" + ".abs(offset) <= 15);"), []);
  assert.deepEqual(inlineCloseness("assert.ok(Math" + ".abs(a - b) <= t || Math.abs(a - b) <= r * b);"), []);
  assert.deepEqual(localClosenessHelpers("function close(a, b, t = 1e-9) {\n  assert.ok(Math" + ".abs(a - b) <= t);\n}"), ["close@1"]);
});
