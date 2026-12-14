import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// Each summarizing kind draws one list of statistics, the same when the plot
// is made, edited and switched to; any other is refused with that list.
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: ["JP", "KR", "US"][index % 3],
  seg: ["a", "b"][index % 2],
  t: index % 6,
  sales: 10 + (index * 7) % 40
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};

const ENDPOINTS = ["mean", "median", "sum", "min", "max", false];
const MADE = {
  dot: summary => base().createDotPlot({ id: "m", category: "country", value: "sales", summary }),
  lollipop: summary => base().createLollipopPlot({ id: "m", category: "country", value: "sales", aggregate: summary }),
  dumbbell: summary => base().createDumbbellPlot({ id: "m", category: "country", start: "sales", end: "t", summary })
};

test("a dot, lollipop or dumbbell plot refuses a statistic outside its list, typed with the list", () => {
  for (const [kind, make] of Object.entries(MADE)) {
    for (const statistic of ENDPOINTS) make(statistic);
    for (const statistic of ["q1", "count", { op: "quantile", probability: 0.5 }]) {
      const refused = details(() => make(statistic));
      assert.equal(refused.code, "invalid-value", `${kind} ${JSON.stringify(statistic)}`);
      assert.equal(refused.reason, "statistic-unsupported", kind);
      assert.deepEqual(refused.candidates, ENDPOINTS, kind);
    }
  }
});

test("create, edit and switch check one list per kind", () => {
  const made = details(() => MADE.dot("q1"));
  const edited = details(() => MADE.dot("mean").editPlot({ aggregate: "q1" }));
  const switched = details(() => base().createBarPlot({ id: "m", x: "country", y: "sales" }).switchMark({ to: "dot", aggregate: "q1" }));
  for (const refused of [made, edited, switched]) {
    assert.equal(refused.reason, "statistic-unsupported");
    assert.deepEqual(refused.candidates, made.candidates);
  }
  // A bar draws any aggregate but not raw values; a line draws raw values too.
  const bar = details(() => base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "bogus" } }));
  assert.equal(bar.reason, "statistic-unsupported");
  assert.ok(bar.candidates.includes("q1") && !bar.candidates.includes(false));
  assert.equal(details(() => base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: false } })).reason,
    "statistic-unsupported");
  const raw = base().createLinePlot({ id: "m", x: "t", y: { field: "sales", aggregate: false } });
  assert.deepEqual(raw.semanticSpec.layers[0].encoding.y.aggregate, undefined);
  assert.equal(details(() => base().createLinePlot({ id: "m", x: "t", y: { field: "sales", aggregate: "bogus" } })).optionPath,
    "y.aggregate");
});

test("a quantile takes its probability as probability, and p as the same", () => {
  const quantile = probability => ({ op: "quantile", probability });
  const byName = base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: quantile(0.9) } });
  const byP = base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: { op: "quantile", p: 0.9 } } });
  assert.deepEqual(byP.semanticSpec.layers[0].encoding.y.aggregate, quantile(0.9));
  assert.deepEqual(byP.semanticSpec.datasets.at(-1).values, byName.semanticSpec.datasets.at(-1).values);
  assert.deepEqual(base().createBarPlot({ id: "m", x: "country", y: "sales" })
    .editPlot({ aggregate: { op: "quantile", p: 0.25 } }).semanticSpec.layers[0].encoding.y.aggregate, quantile(0.25));
  const twice = details(() => base().createBarPlot({ id: "m", x: "country",
    y: { field: "sales", aggregate: { op: "quantile", p: 0.25, probability: 0.5 } } }));
  assert.equal(twice.reason, "role-conflict");
  // A statistical reference reads probability as its p.
  const scatter = base().createScatterPlot({ id: "s", x: "t", y: "sales" });
  const band = statistics => scatter.createReferenceBand({ id: "middle", source: "s", axis: "y", statistics });
  const byReferenceP = band([{ op: "quantile", p: 0.25 }, { op: "quantile", p: 0.75 }]);
  const byReferenceName = band([quantile(0.25), quantile(0.75)]);
  assert.deepEqual(byReferenceName.semanticSpec, byReferenceP.semanticSpec);
  assert.deepEqual(byReferenceName.graphicSpec, byReferenceP.graphicSpec);
});
