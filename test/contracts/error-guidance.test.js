import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

// A failed call should say enough for the next call to need no look at the
// code that came before: which action failed, what the chart has, and what
// to call instead when the library knows it.

const rows = ["North", "South", "East"].flatMap((region, r) =>
  [2023, 2024].map((year, y) => ({ region, year, sales: 20 + r * 7 + y * 5, price: 4 + r + y })));
const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ values: rows });
const bars = () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
const points = () => base().createScatterPlot({ id: "main", x: "price", y: "sales" });

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return assert.fail("Expected the call to fail.");
}

test("details name the invoked action and the innermost action that failed", () => {
  const { details } = failure(() => bars().createGuides({ title: { text: 3 } }));
  assert.equal(details.action, "createGuides");
  assert.notEqual(details.operation, undefined);

  const direct = failure(() => bars().createBarPlot({ id: "main", x: "region", y: "sales" }));
  assert.equal(direct.details.action, "createBarPlot");
  assert.equal(direct.details.operation, "createBarPlot");
  assert.equal(direct.details.use, "editPlot");
});

test("an id that is taken names the action that changes what has it", () => {
  const plot = failure(() => bars().createPointMark({ id: "main" }));
  assert.match(plot.error.message, /Mark "main" already exists\. Use editPlot\(\{ target: "main", \.\.\. \}\) to change it, or give the new one another id\./);
  assert.equal(plot.details.code, "duplicate-id");
  assert.equal(plot.details.resourceId, "main");

  const mark = failure(() => base().createBarMark({ id: "m" }).createBarMark({ id: "m" }));
  assert.equal(mark.details.use, "editBarMark");

  const data = failure(() => base().createData({ id: "raw", values: rows }).createData({ id: "raw", values: rows }));
  assert.match(data.error.message, /Dataset "raw" already exists\. Use reviseData\(\{ source: "raw", \.\.\. \}\) to change it/);
  assert.equal(data.details.use, "reviseData");
});

test("the one title, legend and Canvas a chart has are revised by asking for them again", () => {
  const titled = bars().createTitle({ text: "A" }).createTitle({ text: "B" });
  assert.equal(titled.graphicSpec.objects.chartTitle.properties.text, "B");
  const resized = bars().createCanvas({ width: 800 });
  assert.equal(resized.graphicSpec.objects.canvas.properties.width, 800);
  const plain = bars();
  assert.deepEqual(plain.createCanvas().graphicSpec, plain.graphicSpec);
});

test("a target of another mark type says what it is", () => {
  const { error, details } = failure(() => points().editBarMark({ target: "main", fill: "#c2410c" }));
  assert.match(error.message, /Unknown bar mark target "main"\. "main" is a point mark\./);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "mark-type");
  // The mark type is said in the message; details carry only declared keys.
  assert.equal(details.markType, undefined);

  const missing = failure(() => points().editPointMark({ target: "absent", fill: "#c2410c" }));
  assert.equal(missing.details.code, "missing-resource");
  assert.deepEqual([...missing.details.candidates], ["main"]);
});

test("an unknown scale lists the scales the chart has", () => {
  const { error, details } = failure(() => bars().editScale({ id: "value", nice: false }));
  assert.match(error.message, /Unknown scale "value"\. This chart has "x", "y"\./);
  assert.deepEqual([...details.candidates], ["x", "y"]);
});

test("a tick count on a category axis says which axis takes one", () => {
  const { error, details } = failure(() => bars().editXAxisTicks({ count: 3 }));
  assert.match(error.message, /The x axis shows categories.*set count on the y axis/);
  assert.equal(details.reason, "discrete-axis");
  assert.equal(details.channel, "x");
});

test("selecting summarized marks by a row field explains the grain", () => {
  // Every bin mixes regions, so no bar has one region of its own.
  const mixed = rows.map(row => ({ ...row, price: row.year === 2023 ? 4 : 9 }));
  const histogram = chart().createCanvas({ width: 640, height: 420 }).createData({ values: mixed })
    .createHistogram({ id: "main", field: "price" });
  const { error, details } = failure(() =>
    histogram.selectMarks({ target: "main", field: "region", op: "oneOf", values: ["North"] }));
  assert.match(error.message, /stands for several rows.*filterMarks on that field/);
  assert.equal(details.reason, "selection-grain");
  assert.equal(details.field, "region");
});

test("an executed description reports what the call would do", () => {
  const program = bars().createTitle({ text: "Sales" });

  // Static checks alone cannot say a call runs: they answer unverified.
  const staticOnly = describeAction(program, { action: "createTitle", options: { text: "Again" }, execute: false });
  assert.equal(staticOnly.applicability, "unverified");
  assert.equal(staticOnly.checks.find(check => check.name === "execution").status, "not_run");
  // By default the call is run, as with execute: true.
  const run = describeAction(program, { action: "createBarPlot", options: { id: "main", x: "region", y: "sales" } });
  assert.equal(run.applicability, "incompatible");
  assert.equal(run.checks.find(check => check.name === "execution").status, "failed");

  // The one title a chart has is revised by asking for it again.
  const revised = describeAction(program, { action: "createTitle", options: { text: "Again" }, execute: true });
  assert.equal(revised.applicability, "supported");

  const plot = { id: "main", x: "region", y: "sales" };
  const failed = describeAction(program, { action: "createBarPlot", options: plot, execute: true });
  assert.equal(failed.applicability, "incompatible");
  const execution = failed.checks.find(check => check.name === "execution");
  assert.equal(execution.status, "failed");
  assert.equal(execution.findings[0].reason, "duplicate-id");
  assert.equal(execution.findings[0].use, "editPlot");
  assert.match(execution.findings[0].message, /Use editPlot\(\{ target: "main", \.\.\. \}\) to change it/);

  const passed = describeAction(program, { action: "editTitle", options: { text: "Again" }, execute: true });
  assert.equal(passed.applicability, "supported");
  assert.equal(passed.checks.find(check => check.name === "execution").status, "passed");

  // A static failure is reported as before and is not executed.
  const unknown = describeAction(program, { action: "editTitle", options: { nope: 1 }, execute: true });
  assert.equal(unknown.applicability, "incompatible");
  assert.equal(unknown.checks.find(check => check.name === "execution").status, "not_run");
  assert.throws(() => describeAction(program, { action: "editTitle", execute: "yes" }), /execute must be a boolean/);
});

test("a category order on the wrong channel names the channel that has the categories", () => {
  const horizontal = chart().createCanvas()
    .createData({ values: [{ group: "A", value: 3 }, { group: "B", value: 5 }] })
    .createBarPlot({ id: "main", y: "group", x: { field: "value", aggregate: "sum" } });
  let failure;
  try { horizontal.orderCategories({ target: "main", channel: "x", by: { field: "value", aggregate: "sum" }, direction: "descending" }); } catch (error) { failure = error; }
  assert.match(failure.message, /target "main" on channel "x"\. Its categories are on y: omit channel or pass channel: "y"\./);
  assert.deepEqual(getErrorDetails(failure).candidates, ["y"]);
  assert.equal(horizontal.orderCategories({ by: { field: "value", aggregate: "sum" }, direction: "descending" }).semanticSpec.layers[0].encoding.y.categoryOrder.direction, "descending");
});
