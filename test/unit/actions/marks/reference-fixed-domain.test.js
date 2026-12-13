import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A literal reference widens an inferred domain. A domain that is fixed, by the
// author or by the statistic, stays as it is: a value beyond it is refused with
// the reason instead of being drawn off the plot.

const rows = ["A", "B", "C"].flatMap((group, index) => [3, 5, 8, 13].map(value => ({ group, value: value * (index + 1) })));
const start = () => chart().createCanvas().createData({ values: rows });
const bars = () => start().createBarPlot({ id: "main", x: "group", y: { field: "value", aggregate: "sum" } });

test("a reference beyond an inferred domain widens it", () => {
  const before = bars().resolvedScales.y.domain;
  const after = bars().createReferenceLine({ id: "goal", y: before[1] * 3 }).resolvedScales.y.domain;
  assert.ok(after[1] >= before[1] * 3);
});

test("a reference beyond an authored domain names the domain and the way out", () => {
  const fixed = bars().editScale({ id: "y", domain: [0, 100] });
  assert.notEqual(fixed.createReferenceLine({ id: "goal", y: 60 }).graphicSpec.objects.goal, undefined);
  let failure;
  try { fixed.createReferenceLine({ id: "goal", y: 500 }); } catch (error) { failure = error; }
  assert.match(failure.message, /y value 500 is outside the fixed domain \[0, 100\] of scale "y"/);
  assert.match(failure.message, /editScale\(\{ id: "y", domain \}\)/);
  assert.deepEqual(
    (({ reason, use, action }) => ({ reason, use, action }))(getErrorDetails(failure)),
    { reason: "outside-domain", use: "editScale", action: "createReferenceLine" }
  );
});

test("a cumulative share is a fixed domain", () => {
  const ecdf = start().createECDFPlot({ id: "main", field: "value" });
  assert.notEqual(ecdf.createReferenceLine({ id: "half", y: 0.5 }).graphicSpec.objects.half, undefined);
  assert.throws(
    () => ecdf.createReferenceLine({ id: "goal", y: 20 }),
    /y value 20 is outside the fixed domain \[0, 1\]/
  );
  // The measured values are on x, where the domain is inferred.
  assert.notEqual(ecdf.createReferenceLine({ id: "goal", x: 20 }).graphicSpec.objects.goal, undefined);
});
