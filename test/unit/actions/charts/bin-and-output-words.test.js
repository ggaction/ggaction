import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { sameChart } from "ggaction/inspection";

// Bin counts and output field names are written one way across actions: a
// heatmap reads a histogram's `maxBins` as its `bins`, and `as` is read by
// role ({ <role>: field }) where a transform stores a list, and as a list in
// role order where it stores roles.

const rows = [{ a: 1, b: 2 }, { a: 2, b: 3 }, { a: 5, b: 1 }, { a: 3, b: 3 }];
const data = () => chart().createCanvas().createData({ id: "d", values: rows });

test("createHeatmap reads bin.maxBins as bins and refuses a step with the count to write", () => {
  const counted = data().createHeatmap({ x: "a", y: "b", bin: { maxBins: 2 } });
  const binned = data().createHeatmap({ x: "a", y: "b", bin: { bins: 2 } });
  assert.equal(sameChart(counted, binned), true);
  assert.throws(() => data().createHeatmap({ x: "a", y: "b", bin: { step: 1 } }), error => {
    const details = getErrorDetails(error);
    return details.optionPath === "bin.step" && details.candidates.includes("bins") && details.use === "createHeatmap";
  });
});

test("output fields are read by role where a list is stored, and as a list where roles are stored", () => {
  const density = data().createDensityData({ id: "k", source: "d", field: "a", as: { value: "v", density: "dd" } });
  assert.deepEqual(Object.keys(density.semanticSpec.datasets.at(-1).values[0]), ["v", "dd"]);
  const folded = data().createFoldData({ id: "k", source: "d", fields: ["a", "b"], as: ["kk", "vv"] });
  assert.deepEqual(Object.keys(folded.semanticSpec.datasets.at(-1).values[0]), ["a", "b", "kk", "vv"]);
  const flattened = chart().createData({ id: "d", values: [{ l: [1, 2] }] }).createFlattenData({ id: "k", source: "d", fields: ["l"], as: { l: "item" } });
  assert.deepEqual(flattened.semanticSpec.datasets.at(-1).values.map(row => row.item), [1, 2]);
});

test("an order that lists values reads a direction word as those values sorted", () => {
  const values = [{ g: "a", k: "x", v: 1 }, { g: "a", k: "z", v: 3 }, { g: "a", k: "y", v: 2 },
    { g: "b", k: "x", v: 2 }, { g: "b", k: "z", v: 5 }, { g: "b", k: "y", v: 4 }];
  const radar = order => chart().createCanvas().createData({ id: "d", values })
    .createRadarPlot({ id: "m", category: "k", value: "v", color: "g", order });
  assert.equal(sameChart(radar("descending"), radar(["z", "y", "x"])), true);
  assert.equal(sameChart(radar("ascending"), radar(["x", "y", "z"])), true);
});
