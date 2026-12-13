import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// "Make the marks half transparent" is one call whatever mark the chart draws.

const rows = ["A", "B", "C"].flatMap((group, index) => [1, 2].map(step => ({ group, step, value: 4 + index * 3 + step })));
const start = () => chart().createCanvas().createData({ values: rows });
const opacities = program => program.graphicSpec.objects.main.items.map(item => item.properties.opacity);

test("one constant opacity applies to arcs as to other marks", () => {
  const pie = start().createPiePlot({ id: "main", category: "group", value: "value" });
  const faded = pie.encodeOpacity({ value: 0.4 });
  assert.deepEqual(opacities(faded), [0.4, 0.4, 0.4]);
  assert.deepEqual(opacities(pie.encodeOpacity({ target: "main", value: 0.4 })), [0.4, 0.4, 0.4]);
  // The colors by field are untouched.
  assert.deepEqual(faded.graphicSpec.objects.main.items.map(item => item.properties.fill),
    pie.graphicSpec.objects.main.items.map(item => item.properties.fill));

  const bars = start().createBarPlot({ id: "main", x: "group", y: { field: "value", aggregate: "sum" } });
  assert.deepEqual(opacities(bars.encodeOpacity({ value: 0.4 })), [0.4, 0.4, 0.4]);
});

test("an opacity by field on arcs is still refused with the supported marks", () => {
  const pie = start().createPiePlot({ id: "main", category: "group", value: "value" });
  assert.throws(() => pie.encodeOpacity({ field: "value" }), /point, rule, line, area, bar or rect mark/);
  assert.throws(() => pie.encodeOpacity({ value: 2 }), /opacity/i);
});
