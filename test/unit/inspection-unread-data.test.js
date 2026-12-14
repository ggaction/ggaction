import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

// A derived dataset nothing reads changes no picture; inspectProgram says so.
const base = () => chart().createCanvas().createData({ id: "d", values: [{ a: "x", v: 1 }, { a: "y", v: 2 }] });
const unread = program => inspectProgram(program).findings.filter(finding => finding.reason === "unread-data");

test("a filter no mark reads is reported with the calls that settle it", () => {
  const filtered = base().filterData({ id: "f", source: "d", field: "a", oneOf: ["x"] });
  const [finding] = unread(filtered);
  assert.deepEqual(finding.resource, { kind: "dataset", id: "f" });
  assert.equal(finding.code, "unused-resource");
  assert.match(finding.message, /data: "f"/);
  assert.match(finding.message, /removeData\(\{ id: "f" \}\)/);
  assert.deepEqual(unread(filtered.createBarPlot({ data: "f", x: "a", y: "v" })), []);
  assert.deepEqual(unread(filtered.removeData({ id: "f" })), []);
});

test("data a chart derives for its own marks is not reported", () => {
  for (const program of [base().createHistogram({ x: "v" }), base().createBoxPlot({ x: "a", y: "v" }),
    base().createBarPlot({ x: "a", y: "v", aggregate: "mean" })]) {
    assert.deepEqual(unread(program), []);
  }
});
