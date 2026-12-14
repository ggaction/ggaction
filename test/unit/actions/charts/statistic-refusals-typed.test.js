import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A statistic a plot cannot draw is refused with the same typed reason on
// every kind, including those that summarize into their own dataset.
const long = Array.from({ length: 12 }, (_, index) => ({
  team: ["a", "b"][index % 2], axis: ["speed", "quality", "cost"][index % 3], value: 1 + index % 4, x: index
}));
const wide = [{ team: "a", speed: 1, quality: 2, cost: 3 }, { team: "b", speed: 2, quality: 1, cost: 2 }];
const base = values => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values });
const refusal = run => {
  try { run(); } catch (error) { return getErrorDetails(error); }
  assert.fail("expected a refusal");
};
const wideRadar = () => base(wide).createRadarPlot({ id: "m", wide: { fields: ["speed", "quality", "cost"] }, groupBy: "team" });

test("a wide radar summary it does not draw is refused typed, naming the action that fixes it", () => {
  for (const [run, use] of [
    [() => base(wide).createRadarPlot({ id: "m", wide: { fields: ["speed", "quality", "cost"], summary: "max" }, groupBy: "team" }),
      "createRadarPlot"],
    [() => wideRadar().editRadarPlot({ wide: { fields: ["speed", "quality", "cost"], summary: "sum" } }), "editRadarPlot"],
    [() => wideRadar().editPlot({ wide: { summary: "sum" } }), "editPlot"]
  ]) {
    const details = refusal(run);
    assert.deepEqual([details.reason, details.optionPath, details.use], ["statistic-unsupported", "wide.summary", use]);
    assert.deepEqual(details.candidates, [false, "mean", "median"]);
  }
  assert.equal(wideRadar().editPlot({ wide: { summary: "mean" } }).markConfigs.m.radarPlot.wide.summary, "mean");
});

test("self-summarizing kinds refuse an unknown statistic typed and count rows for count", () => {
  const radar = () => base(long).createRadarPlot({ id: "m", category: "axis", value: { field: "value", aggregate: "mean" },
    groupBy: "team" });
  const area = () => base(long).createAreaPlot({ id: "m", x: "x", y: { field: "value", aggregate: "sum" } });
  for (const make of [radar, area]) {
    const details = refusal(() => make().editPlot({ aggregate: "bogus" }));
    assert.deepEqual([details.reason, details.use], ["statistic-unsupported", "editPlot"]);
    assert.ok(details.candidates.includes("count"));
  }
  assert.ok(radar().editPlot({ aggregate: "count" }));
});
