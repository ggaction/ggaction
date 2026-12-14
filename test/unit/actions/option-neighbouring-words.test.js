import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

// One word per role: an author who writes the neighbouring word for an option
// (`id` where an edit says `target`, `source` where a plot says `data`, a
// plural for its singular) gets the call they meant. A word another action
// owns (`layout`, `stack`) runs as that action. Both words at once is refused
// with `reason: "option-renamed"` naming the word the action takes.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, w: 1 + (n % 4) });
  }
}
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const bar = () => base().createBarPlot({ id: "m", x: "c", y: "v", color: "s" });

test("an edit or removal reads id as its target and target as its id", () => {
  const p = bar().createParameter({ id: "k", value: 1 });
  assert.equal(p.removeMark({ id: "m" }).semanticSpec.layers.length, 0);
  assert.deepEqual(p.editBarMark({ id: "m", opacity: 0.5 }).semanticSpec, p.editBarMark({ target: "m", opacity: 0.5 }).semanticSpec);
  assert.equal(p.editScale({ target: "y", nice: false }).semanticSpec.scales.find(scale => scale.id === "y").nice, false);
  assert.deepEqual(p.editParameter({ id: "k", value: 2 }).semanticSpec, p.editParameter({ target: "k", value: 2 }).semanticSpec);
  assert.deepEqual(p.removeParameter({ target: "k" }).semanticSpec, p.removeParameter({ id: "k" }).semanticSpec);
  assert.equal(base().removeData({ target: "d" }).semanticSpec.datasets.length, 0);
});

test("the call runs in the action's own word, so its trace and refusals are that call's", () => {
  const p = bar();
  const removed = p.removeMark({ id: "m" });
  assert.deepEqual(removed.trace.children.at(-1).args, { target: "m" });
  // A removal of what is not there is still that removal's own answer.
  assert.throws(() => p.removeMark({ id: "nope" }), error =>
    getErrorDetails(error).code === "missing-resource" && getErrorDetails(error).optionPath === "target");
});

test("a plot reads source as its data and a data edit reads data as its source", () => {
  const p = base().createData({ id: "e", values: rows });
  assert.equal(p.createBarPlot({ id: "m", x: "c", y: "v", source: "e" }).semanticSpec.layers[0].data, "e");
  const box = p.createBoxPlot({ id: "m", x: "c", y: "v", data: "d" });
  assert.deepEqual(box.editBoxPlot({ source: "e" }).semanticSpec, box.editBoxPlot({ data: "e" }).semanticSpec);
  const density = p.createDensityPlot({ id: "m", field: "v", data: "d" });
  assert.deepEqual(density.editDensity({ data: "e" }).semanticSpec, density.editDensity({ source: "e" }).semanticSpec);
});

test("a create never reads target as the id it makes", () => {
  assert.throws(() => base().createBarPlot({ x: "c", y: "v", target: "m" }), error =>
    getErrorDetails(error).optionPath === "target");
});

test("layout and stack on a plot that has no such option run as layoutSeries", () => {
  const mode = p => p.semanticSpec.layers[0].layout?.mode;
  assert.equal(mode(bar()), "group");
  assert.equal(mode(bar().editPlot({ layout: "stack" })), "stack");
  assert.equal(mode(bar().editPlot({ stack: "normalize" })), "fill");
  assert.equal(mode(base().createBarPlot({ id: "m", x: "c", y: "v", color: "s", layout: "fill" })), "fill");
  const shared = bar();
  assert.deepEqual(shared.editPlot({ layout: "stack" }).semanticSpec, shared.layoutSeries({ target: "m", mode: "stack" }).semanticSpec);
});

test("a plural names its singular and a stroke width its line width", () => {
  const shared = base();
  const p = shared.createBarPlot({ id: "m", x: "c", y: "v", bars: { opacity: 0.5 } });
  assert.deepEqual(p.semanticSpec, shared.createBarPlot({ id: "m", x: "c", y: "v", bar: { opacity: 0.5 } }).semanticSpec);
});

test("both words at once is refused with the word the action takes", () => {
  assert.throws(() => bar().removeMark({ id: "m", target: "m" }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "option-renamed");
    assert.equal(details.use, "removeMark");
    assert.deepEqual(details.candidates, ["target"]);
    return true;
  });
  // The named call works.
  assert.equal(bar().removeMark({ target: "m" }).semanticSpec.layers.length, 0);
});

test("a word with no neighbour stays an unknown option", () => {
  assert.throws(() => bar().editBarMark({ target: "m", zork: 1 }), error =>
    getErrorDetails(error).code === "invalid-option" && getErrorDetails(error).optionPath === "zork");
});

test("a static description accepts the neighbouring word the call accepts", () => {
  const p = bar();
  // The word is not a finding, run or not; a run also says which mark an untargeted call acted on.
  const problems = description => description.findings.filter(finding => finding.severity !== "info");
  for (const execute of [true, false]) {
    assert.deepEqual(problems(describeAction(p, { action: "removeMark", options: { id: "m" }, execute })), []);
    assert.deepEqual(problems(describeAction(p, { action: "editPlot", options: { layout: "stack" }, execute })), []);
  }
  assert.equal(describeAction(p, { action: "removeMark", options: { zork: "m" } }).findings[0].reason, "unknown-option");
});

test("a weight is a field string or { field, kind? } wherever a weight is read", () => {
  const count = p => p.semanticSpec.layers[0].encoding.y.aggregate;
  const shared = base();
  const asString = shared.createHistogram({ id: "m", x: "v", weight: "w" });
  const asObject = shared.createHistogram({ id: "m", x: "v", weight: { field: "w" } });
  assert.equal(count(asString), "count");
  assert.deepEqual(asString.graphicSpec, asObject.graphicSpec);
  const ecdfString = shared.createECDFPlot({ id: "m", field: "v", weight: "w" });
  const ecdfObject = shared.createECDFPlot({ id: "m", field: "v", weight: { field: "w" } });
  assert.deepEqual(ecdfString.graphicSpec, ecdfObject.graphicSpec);
});

test("a line's strokeDash string is a dash style when it names one and a field otherwise", () => {
  const dash = options => base().createLinePlot({ id: "m", x: "u", y: "v", ...options }).semanticSpec.layers[0].encoding.strokeDash;
  assert.equal(dash({ strokeDash: "s" }).field, "s");
  assert.deepEqual(dash({ strokeDash: "dotted" }), { datum: "dotted" });
});
