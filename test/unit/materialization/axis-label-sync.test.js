import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { withDeferredAxisLabelSync } from "../../../src/materialization/guides/axisLabelSync.js";

const bars = () => chart().createCanvas().createData({ values: [{ a: "p", n: 1 }, { a: "q", n: 2 }] })
  .createBarPlot({ id: "bars", x: "a", y: { field: "n", aggregate: "sum" } });

test("a caller that edits an axis's labels itself defers the shared pass for that axis only while it runs", () => {
  const program = bars();
  let during;
  const result = withDeferredAxisLabelSync(program, "xAxis", deferred => {
    during = deferred.context.deferAxisLabelSync;
    return deferred;
  });
  assert.equal(during, "xAxis");
  assert.equal(Object.hasOwn(result.context, "deferAxisLabelSync"), false, "nothing is left deferred afterwards");
  assert.equal(Object.hasOwn(program.context, "deferAxisLabelSync"), false, "the program it started from is unchanged");
});

test("a deferral made inside another one hands the outer one back", () => {
  const outer = bars()._withContext({ deferAxisLabelSync: "yAxis" });
  let during;
  const result = withDeferredAxisLabelSync(outer, "xAxis", deferred => {
    during = deferred.context.deferAxisLabelSync;
    return deferred;
  });
  assert.equal(during, "xAxis");
  assert.equal(result.context.deferAxisLabelSync, "yAxis");
});

test("what the caller's edit changes is kept", () => {
  const result = withDeferredAxisLabelSync(bars(), "xAxis", deferred => deferred.editTitle({ text: "Sales" }));
  assert.equal(result.semanticSpec.title.text, "Sales");
  assert.equal(Object.hasOwn(result.context, "deferAxisLabelSync"), false);
});
