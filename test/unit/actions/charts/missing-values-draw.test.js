import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { inspectProgram } from "ggaction/inspection";

// A row with a missing value is left out and the rest is drawn, on every plot
// kind; inspectProgram says how many rows were left out. `missing` takes the
// same words everywhere: "skip" (also "drop"), "error", and "break" on paths.

const rows = [];
for (let n = 0; n < 12; n += 1) rows.push({ c: "abcd"[n % 4], u: n, v: 10 + (n * 7) % 23 });
rows[5] = { ...rows[5], v: null };
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const skipped = p => inspectProgram(p).findings.filter(finding => finding.reason === "missing-skipped");

test("an item plot leaves out a row with a missing value and says so", () => {
  for (const make of [
    p => p.createScatterPlot({ id: "m", x: "u", y: "v" }),
    p => p.createBarPlot({ id: "m", x: "c", y: "v" }),
    p => p.createHeatmap({ id: "m", x: "c", y: "u", color: "v" })
  ]) {
    const findings = skipped(make(base()));
    assert.equal(findings.length, 1);
    assert.match(findings[0].message, /leaves out 1 row with a missing "v"/);
    assert.deepEqual(findings[0].resource, { kind: "mark", id: "m" });
  }
});

test("missing: \"error\" refuses the row, and a complete dataset reports nothing", () => {
  assert.throws(() => base().createScatterPlot({ id: "m", x: "u", y: "v", missing: "error" }), /missing at row 5/);
  const complete = chart().createCanvas().createData({ values: rows.filter(row => row.v !== null) })
    .createScatterPlot({ id: "m", x: "u", y: "v" });
  assert.deepEqual(skipped(complete), []);
});

test("drop is the same word as skip, and other words name the accepted ones", () => {
  const shared = base();
  assert.deepEqual(shared.createBarPlot({ id: "m", x: "c", y: "v", missing: "drop" }).semanticSpec,
    shared.createBarPlot({ id: "m", x: "c", y: "v", missing: "skip" }).semanticSpec);
  assert.throws(() => shared.createBarPlot({ id: "m", x: "c", y: "v", missing: "zero" }), error =>
    getErrorDetails(error).optionPath === "missing" && getErrorDetails(error).candidates.includes("skip"));
});

test("a line takes missing as every plot does and breaks at the missing row", () => {
  const paths = p => p.graphicSpec.objects.m.items.length;
  const shared = base();
  const drawn = shared.createLinePlot({ id: "m", x: "u", y: "v" });
  assert.equal(paths(drawn), 2);
  assert.deepEqual(shared.createLinePlot({ id: "m", x: "u", y: "v", missing: "skip" }).semanticSpec.layers[0].mark.missing, "break");
  assert.equal(paths(shared.createLinePlot({ id: "m", x: "u", y: "v", missing: "skip" })), 2);
  assert.throws(() => shared.createLinePlot({ id: "m", x: "u", y: "v", missing: "error" }), /row 5/);
});
