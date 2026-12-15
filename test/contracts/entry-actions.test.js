import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chart as basicChart } from "../../src/basic.js";
import { chart } from "../../src/index.js";
import { hasAction } from "../../src/core/programActions.js";
import { DEFAULT_ACTION_METHODS } from "../../src/core/vocabulary.js";
import { deserializeProgram, loadProgramInSlices, serializeProgram } from "../../src/persistence.js";
import { ChartProgram } from "../../src/ChartProgram.js";
import { BasicChartProgram } from "../../src/BasicChartProgram.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const rows = [{ c: "a", v: 1 }, { c: "b", v: 2 }];
const basic = () => basicChart().createCanvas().createData({ values: rows }).createBarPlot({ x: "c", y: "v" });

// The published contract of the Basic entry: a full-entry action it does not
// have is no member of a Basic program at all, and `chart(program)` from
// `ggaction` continues the same program with every action.
test("a Basic program has no member for a full-entry action it lacks; chart(program) continues it", () => {
  const program = basic();
  const missing = DEFAULT_ACTION_METHODS.filter(name => !hasAction(program, name));
  assert.ok(missing.includes("editTitle") && missing.includes("editPlot") && missing.includes("switchMark"));
  for (const name of missing) {
    assert.equal(program[name], undefined, name);
    assert.equal(name in program, false, name);
    assert.equal(typeof chart(program)[name], "function", name);
  }
  assert.equal(hasAction(program, "editBarMark"), true);
  assert.ok(chart(program).editTitle({ text: "T" }).semanticSpec.title.text === "T");
});

// A snapshot does not record the entry that saved it: it loads as a program
// of the full entry, which has every Basic action.
test("a Basic-saved snapshot restores as a full-entry program that runs full-entry actions", async () => {
  const text = serializeProgram(basic());
  assert.equal(Object.hasOwn(JSON.parse(text), "entry"), false);
  for (const restored of [deserializeProgram(text), await loadProgramInSlices(text)]) {
    assert.ok(restored instanceof ChartProgram);
    assert.ok(!(restored instanceof BasicChartProgram));
    assert.ok(restored.editYScale({ domain: [0, 900] }) instanceof ChartProgram);
    assert.equal(restored.editTitle({ text: "T" }).semanticSpec.title.text, "T");
  }
});

// A capability question about a program is asked through hasAction, the one
// internal place that answers it.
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
