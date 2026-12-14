import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// An axis the author removed follows the role it showed: after the plot
// turns, the axis of the same role is still missing and the other one drawn.
const rows = Array.from({ length: 30 }, (_, index) => ({
  group: ["a", "b", "c"][index % 3], value: 3 + (index * 7) % 11
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const KINDS = {
  bar: program => program.createBarPlot({ id: "m", x: "group", y: { field: "value", aggregate: "sum" } }),
  dot: program => program.createDotPlot({ id: "m", category: "group", value: "value", summary: "mean", orientation: "vertical" }),
  lollipop: program => program.createLollipopPlot({ id: "m", category: "group", value: "value", summary: "mean",
    orientation: "vertical" }),
  box: program => program.createBoxPlot({ id: "m", x: { field: "group", fieldType: "nominal" }, y: { field: "value" } })
    .createAxes({}),
  violin: program => program.createViolinPlot({ id: "m", x: "group", y: "value" }),
  gradient: program => program.createGradientPlot({ id: "m", x: "group", y: "value" }),
  strip: program => program.createStripPlot({ id: "m", x: "group", y: "value" }),
  beeswarm: program => program.createBeeswarmPlot({ id: "m", x: "group", y: "value" }),
  interval: program => program.createIntervalPlot({ id: "m", x: "group", y: "value" }),
  line: program => program.createLinePlot({ id: "m", x: "group", y: { field: "value", aggregate: "mean" } }),
  histogram: program => program.createHistogram({ id: "m", field: "value" }),
  density: program => program.createDensityPlot({ id: "m", field: "value" })
};

// The field each drawn axis shows, by the field its scale positions.
function shownFields(program) {
  const layer = program.semanticSpec.layers.find(candidate => candidate.id === "m");
  return ["x", "y"].filter(channel => program.graphicSpec.objects[`${channel}AxisLine`] !== undefined)
    .map(channel => ["x", "y"].map(name => layer.encoding[name]).find(encoding =>
      encoding?.scale === program.semanticSpec.guides.axis[channel].scale)?.field);
}

for (const [kind, make] of Object.entries(KINDS)) {
  for (const removed of ["x", "y"]) {
    test(`${kind}: the axis removed from ${removed} stays removed when the plot turns`, () => {
      const made = make(base());
      const layer = made.semanticSpec.layers.find(candidate => candidate.id === "m");
      const kept = layer.encoding[removed === "x" ? "y" : "x"].field;
      const turned = made[`remove${removed.toUpperCase()}Axis`]().editPlot({ orientation: "horizontal" });
      assert.deepEqual(shownFields(turned), [kept]);
    });
  }
}

test("a violin plot switched to and turned keeps its removed category axis", () => {
  const program = base().createBarPlot({ id: "m", x: "group", y: { field: "value", aggregate: "mean" } })
    .switchMark({ to: "violin" }).removeXAxis().editPlot({ orientation: "horizontal" });
  assert.deepEqual(shownFields(program).length, 1);
  assert.equal(program.graphicSpec.objects.yAxisLine, undefined);
});
