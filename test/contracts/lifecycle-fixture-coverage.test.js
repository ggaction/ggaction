import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The realistic lifecycle recipes reach some actions only through fixtures they
// create and remove again (`unused*` IDs). Such a fixture draws nothing a reader
// sees, so it is not a test of the action. This file derives that list from the
// recipes as they are written and requires every such action to have a direct
// test of its own outside the realistic suites. A factor's evidence is never
// the call's own arguments in the trace ("trace-only:"): every factor changes
// the final chart (generated-lifecycle-scenarios.test.js).

const root = fileURLToPath(new URL("../../", import.meta.url));
const recipes = readFileSync(path.join(root, "test/support/scenarios/lifecycle-recipes.js"), "utf8");

function fixtureOnlyActions() {
  const actions = new Set();
  for (const match of recipes.matchAll(/\.(\w+)\(\{[^()]{0,200}?["']unused\w*["']/g)) actions.add(match[1]);
  for (const match of recipes.matchAll(/(\w+)\([^()]{0,40}\{\s*kind: "(?:create|replace)", (?:id|target): "unused/g)) actions.add(match[1]);
  return [...actions].sort();
}

function traceOnlyActions() {
  return [...new Set([...recipes.matchAll(/"trace-only:(\w+)\./g)].map(match => match[1]))].sort();
}

function directTestSources() {
  const files = [];
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(test|render)\.js$/.test(entry.name) && !entry.name.startsWith("realistic-")) files.push(file);
    }
  };
  for (const directory of ["test/unit", "test/charts"]) walk(path.join(root, directory));
  return files.map(file => readFileSync(file, "utf8"));
}

test("actions the realistic lifecycle recipes reach only through removed fixtures or trace arguments have direct tests", () => {
  const fixtureOnly = fixtureOnlyActions(), traceOnly = traceOnlyActions();
  assert.ok(fixtureOnly.length > 0, "the derivation still finds the fixture calls");
  assert.deepEqual(traceOnly, [], "no factor is evidenced by its call's trace arguments alone");
  const sources = directTestSources();
  const untested = [...new Set([...fixtureOnly, ...traceOnly])]
    .filter(action => !sources.some(source => new RegExp(`[.\\s]${action}\\(`).test(source)));
  assert.deepEqual(untested, [], "actions without a direct test outside the realistic suites");
});
