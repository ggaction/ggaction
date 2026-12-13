import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { describeAction } from "ggaction/inspection";

// A call without target changes the mark the current-mark rule picks.
// describeAction with execute: true names that mark, so the choice is seen
// before the call is appended.

const rows = [{ c: "a", v: 1, u: 2 }, { c: "b", v: 3, u: 4 }, { c: "c", v: 2, u: 5 }];
const start = () => chart().createCanvas().createData({ id: "d", values: rows });

const resolved = description => description.checks.find(check => check.name === "target")?.findings ?? [];

test("a targetless edit reports the mark made last", () => {
  const two = start().createBarPlot({ id: "bars", x: "c", y: "v" }).createLinePlot({ id: "trend", x: "c", y: "v" });
  const description = describeAction(two, { action: "encodeColor", options: { value: "#c2410c" }, execute: true });
  assert.equal(description.applicability, "supported");
  assert.deepEqual(resolved(description).map(finding => [finding.code, finding.reason, finding.resource.id]),
    [["resolved-target", "current-mark", "trend"]]);
});

test("a targetless edit of one mark type reports the one mark it applies to", () => {
  const two = start().createBarPlot({ id: "bars", x: "c", y: "v" }).createLinePlot({ id: "trend", x: "c", y: "v" });
  const description = describeAction(two, { action: "editBarMark", options: { fill: "#0f766e" }, execute: true });
  assert.deepEqual(resolved(description).map(finding => [finding.reason, finding.resource.id]), [["only-candidate", "bars"]]);
});

test("a named target adds no resolved-target check", () => {
  const two = start().createBarPlot({ id: "bars", x: "c", y: "v" }).createLinePlot({ id: "trend", x: "c", y: "v" });
  const description = describeAction(two, { action: "encodeColor", options: { target: "bars", value: "#c2410c" }, execute: true });
  assert.deepEqual(resolved(description), []);
});

test("a request the mark made last cannot take names the marks that take it", () => {
  const program = start().createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } })
    .createScatterPlot({ id: "pts", x: "c", y: "u" });
  const description = describeAction(program, { action: "editPlot", options: { aggregate: "mean" }, execute: true });
  assert.equal(description.applicability, "incompatible");
  assert.deepEqual(description.findings.at(-1).candidates, ["bars"]);
});

test("an inspection target on a dataset is the data action's target", () => {
  const program = start().createSummaryData({ id: "s", groupBy: "c", aggregates: [{ op: "sum", field: "v", as: "t" }] });
  const description = describeAction(program, { action: "editSummaryData", target: { kind: "data", id: "s" },
    options: { aggregates: [{ op: "mean", field: "v", as: "t" }] } });
  assert.equal(description.applicability, "supported");
  const executed = describeAction(program, { action: "editSummaryData", target: { kind: "data", id: "s" },
    options: { aggregates: [{ op: "mean", field: "v", as: "t" }] }, execute: true });
  assert.equal(executed.applicability, "supported");
});
