import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// editCanvas says what the Canvas should be. It does not depend on whether a
// Canvas was made earlier, or on whether it was sized by its plot.

const rows = ["North", "South", "East", "West"].map((region, index) => ({ region, sales: 20 + index * 7 }));
const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return [width, height];
};

test("editCanvas on a chart with no Canvas makes the one it describes", () => {
  const made = chart().editCanvas({ width: 500, height: 300 });
  assert.deepEqual(size(made), [500, 300]);
  assert.deepEqual(made.graphicSpec, chart().createCanvas({ width: 500, height: 300 }).graphicSpec);
  assert.throws(() => chart().editCanvas({ wdth: 500 }), /Unknown editCanvas option "wdth"\./);
});

test("an outer size replaces the exact plot size the Canvas was made with", () => {
  const plot = chart().createCanvas({ plot: { width: 300, height: 200 } })
    .createData({ values: rows })
    .createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
  assert.deepEqual(plot.materializationConfigs.canvas.plot, { width: 300, height: 200 });

  const resized = plot.editCanvas({ width: 640, height: 400 });
  assert.deepEqual(size(resized), [640, 400]);
  assert.equal(resized.materializationConfigs.canvas.plot, undefined);
  assert.equal(resized.graphicSpec.objects.main.items.length, 4);

  const wider = plot.editCanvas({ width: 640 });
  assert.equal(size(wider)[0], 640);
  assert.equal(size(wider)[1], size(plot)[1]);
});

test("a plot size replaces an outer size, and one request cannot state both", () => {
  const outer = chart().createCanvas({ width: 640, height: 400 });
  assert.deepEqual(outer.editCanvas({ plot: { width: 300, height: 200 } }).materializationConfigs.canvas.plot,
    { width: 300, height: 200 });
  assert.throws(() => outer.editCanvas({ width: 640, plot: { width: 300, height: 200 } }),
    /Canvas plot dimensions cannot be combined with fixed outer dimensions\./);
});
