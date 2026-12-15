import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chart as basicChart } from "../../src/basic.js";
import { chart } from "../../src/index.js";
import { getErrorDetails } from "../../src/core/diagnostics.js";
import { hasAction } from "../../src/core/programActions.js";
import { DEFAULT_ACTION_METHODS } from "../../src/core/vocabulary.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const rows = [{ c: "a", v: 1 }, { c: "b", v: 2 }];
const basic = () => basicChart().createCanvas().createData({ values: rows }).createBarPlot({ x: "c", y: "v" });

// The generated action index decides which names a Basic program refuses:
// every full-entry action it does not have answers with a typed refusal.
test("a Basic program answers every full-entry action it lacks with a typed refusal naming the way on", () => {
  const program = basic();
  const missing = DEFAULT_ACTION_METHODS.filter(name => !hasAction(program, name));
  assert.ok(missing.includes("editTitle") && missing.includes("editPlot") && missing.includes("switchMark"));
  for (const name of missing) {
    let error;
    try { program[name]({}); } catch (caught) { error = caught; }
    assert.ok(error instanceof Error, name);
    const details = getErrorDetails(error);
    assert.equal(details.code, "incompatible-resource", name);
    assert.equal(details.reason, "entry-action", name);
    assert.equal(details.action, name);
    assert.equal(details.expected, "ggaction");
    assert.match(error.message, /chart\(program\) from "ggaction"/);
    // The way on the message names works: the full entry runs the action.
    assert.equal(typeof chart(program)[name], "function", name);
  }
  // A stand-in is no capability: internal questions read hasAction.
  assert.equal(hasAction(program, "editPlot"), false);
  assert.equal(hasAction(program, "editBarMark"), true);
  assert.ok(chart(program).editTitle({ text: "T" }).semanticSpec.title.text === "T");
});

// A capability question about a program is asked through hasAction, so a
// refusing stand-in never reads as an action the program has.
test("no source asks whether a program has an action with typeof", async () => {
  const actions = new Set(DEFAULT_ACTION_METHODS);
  const skipped = ["src/renderers/", "src/resources/", "src/live/dom.js", "src/interaction/session.js",
    "src/interaction/pointerCapture.js", "src/grammar/schemas/", "src/inspectionDescriptors.js"];
  async function files(directory) {
    const entries = await readdir(path.join(root, directory), { withFileTypes: true });
    return (await Promise.all(entries.map(entry => entry.isDirectory() ? files(`${directory}/${entry.name}`)
      : entry.name.endsWith(".js") ? [`${directory}/${entry.name}`] : []))).flat();
  }
  const breaches = [];
  for (const file of await files("src")) {
    if (skipped.some(prefix => file.startsWith(prefix))) continue;
    const source = await readFile(path.join(root, file), "utf8");
    for (const match of source.matchAll(/typeof\s+[\w$]+\.([\w$]+)\s*[!=]==\s*"function"/g)) {
      if (actions.has(match[1])) breaches.push(`${file}: ${match[0]}`);
    }
    for (const match of source.matchAll(/typeof\s+(this|program|next|self|source|made|entered|unit|child|candidate)\[[^\]]+\]\s*[!=]==\s*"function"/g)) {
      breaches.push(`${file}: ${match[0]}`);
    }
  }
  assert.deepEqual(breaches, []);
});
