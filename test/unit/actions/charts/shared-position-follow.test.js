import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { sameChart } from "ggaction/inspection";

// One scale, one positional meaning. A plot layered over another measures
// what that plot measures on the scales they share, so a plot whose position
// on a shared scale comes to read another field takes the plots reading the
// meaning it left with it. editPlot and encodeX/Y draw the same chart.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, index) => ["Retail", "Online"].map((segment, s) =>
  ({ id: `${country}-${segment}`, country, segment, sales: 30 + index * 20 + s * 7 })));
const layered = (canvas) => chart().createCanvas(canvas).createData({ id: "sales", values: rows, keyField: "id" })
  .createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } })
  .createLayerPlot({ id: "second", source: "main", plot: { action: "createDotPlot" } });
const fields = program => Object.fromEntries(program.semanticSpec.layers.map(layer => [layer.id, layer.encoding.x.field]));

test("editPlot and encodeX re-categorise a layered bar and its layer the same way, on any Canvas", () => {
  for (const canvas of [undefined, { width: 360, height: 260 }]) {
    const doors = [
      layered(canvas).editPlot({ target: "main", category: "segment" }),
      layered(canvas).encodeX({ target: "main", field: "segment" }),
      layered(canvas).editPlot({ target: "second", x: "segment" }),
      layered(canvas).encodeX({ target: "second", field: "segment" })
    ];
    for (const program of doors) {
      assert.deepEqual(fields(program), { main: "segment", second: "segment" });
      assert.deepEqual(program.resolvedScales.x.domain, ["Retail", "Online"]);
    }
    assert.ok(sameChart(doors[0], doors[1]));
  }
});

test("a re-encoding that keeps the meaning, or names a scale of its own, moves no other plot", () => {
  const kept = layered().encodeX({ target: "main", field: "country" });
  assert.deepEqual(fields(kept), { main: "country", second: "country" });
});

test("a layer over a summarized plot follows the new source field in its own words", () => {
  const cars = ["USA", "Japan", "Europe"].flatMap((origin, o) => Array.from({ length: 4 }, (_, i) =>
    ({ id: `${origin}${i}`, origin, hp: 80 + o * 10 + i, mpg: 20 + o * 3 + i })));
  const layered = chart().createCanvas({ width: 380, height: 720 }).createData({ id: "cars", values: cars, keyField: "id" })
    .createDotPlot({ id: "main", category: "origin", value: "hp", summary: "mean", orientation: "vertical" })
    .createLayerPlot({ id: "second", source: "main", plot: { action: "createLinePlot" } });
  const edited = layered.editPlot({ target: "main", value: "mpg" });
  const y = edited.semanticSpec.layers.find(layer => layer.id === "second").encoding.y;
  assert.equal(y.field, "mpg");
  assert.equal(y.aggregate, "mean");
});
