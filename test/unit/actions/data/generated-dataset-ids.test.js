import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";

const rows = [1, 2, 3, 4].map(x => ({ x, y: x * x, group: x % 2 ? "A" : "B" }));
const base = () => chart().createCanvas({ width: 500, height: 350, margin: 100 }).createData({ id: "rows", values: rows });
const filter = id => ({ id, source: "rows", field: "x", range: { min: 1 } });
const points = program => program.createScatterPlot({
  id: "points", data: "rows", x: "x", y: "y", guides: false
});

// The original ID still addresses the edited data even though the snapshot moved.
function reserve(program, id) {
  const revised = program.filterData(filter(id))
    .editFilteredData({ target: id, range: { min: 2 } });
  assert.equal(revised.semanticSpec.datasets.some(data => data.id === id), false);
  return revised;
}

test("mark filters skip logical and physical IDs and reuse a released name", () => {
  const id = "pointsFilteredData";
  const before = points(reserve(base(), id).createData({ id: id + "2", values: rows }));
  const request = { target: "points", field: "x", op: "gte", value: 3 };
  const filtered = before.filterMarks(request);
  assert.equal(filtered.semanticSpec.layers[0].data, id + "3");
  assert.equal(filtered.graphicSpec.objects.points.items.length, 2);
  assert.equal(before.graphicSpec.objects.points.items.length, 4);
  assert.throws(() => before.createData({ id, values: rows }), /already exists/);
  const restored = filtered.removeMarkFilter({ target: "points" });
  assert.deepEqual(restored.semanticSpec.datasets, before.semanticSpec.datasets);
  const reused = restored.removeData({ id }).filterMarks(request);
  assert.equal(reused.semanticSpec.layers[0].data, id);
  assert.equal(reused.graphicSpec.objects.points.items.length, 2);
});

test("recomputed window and filter revisions skip unrelated live names", () => {
  const occupied = reserve(reserve(base(), "viewFilteredDataRevision1"), "meanWindowDataRevision1");
  const before = occupied.filterData(filter("view"))
    .createWindowData({
      id: "mean", source: "view", sortBy: [{ field: "x" }],
      operations: [{ op: "movingMean", field: "y", as: "avg", frame: { preceding: 1, following: 0 } }]
    })
    .createLinePlot({ id: "trend", data: "mean", x: "x", y: "avg", guides: false });
  const result = before.editFilteredData({ target: "view", range: { min: 2 }, dependents: "recompute" });
  const data = result.semanticSpec.datasets.find(d => d.id === result.semanticSpec.layers[0].data);
  assert.equal(data.id, "meanWindowDataRevision2");
  assert.equal(data.source, "viewFilteredDataRevision2");
  assert.deepEqual(data.values.map(r => r.avg), [4, 6.5, 12.5]);
  assert.equal(before.semanticSpec.layers[0].data, "mean");
  const rebound = result.createPointMark({ id: "dots", data: "mean" });
  assert.equal(rebound.semanticSpec.layers.find(l => l.id === "dots").data, data.id);
  const original = rebound.createPointMark({ id: "other", data: "meanWindowDataRevision1" });
  assert.equal(original.semanticSpec.layers.find(l => l.id === "other").data,
    "meanWindowDataRevision1FilteredDataRevision1");
});

test("regression revisions respect logical IDs after standalone edits", () => {
  const before = points(reserve(base(), "pointsRegressionDataRevision1"))
    .createRegression({ target: "points", interval: false });
  const after = before.editRegression({ target: "points", predict: { domain: [1, 4], steps: 5 } });
  const line = after.semanticSpec.layers.find(l => l.mark.type === "line");
  assert.equal(line.data, "pointsRegressionDataRevision2");
  assert.equal(after.graphicSpec.objects[line.id].items.length, 1);
});

test("visibility names cannot shadow a revised dataset", () => {
  const before = reserve(base(), "pointsVisibleData").createScatterPlot({
    id: "points", data: "rows", x: "x", y: "y", color: "group", guides: false
  }).createLegend({ target: "points", channels: ["color"] });
  const after = before.setMarkVisibility({
    target: "points", channel: "color", values: ["B"], visible: false, scaleDomain: "visible-data"
  });
  assert.equal(after.semanticSpec.layers[0].data, "pointsVisibleData2");
  assert.equal(after.graphicSpec.objects.points.items.length, 2);
  assert.equal(after.removeMarkVisibility().semanticSpec.layers[0].data, "rows");
});

test("a revised dataset is numbered from its owner, never nested in the name", () => {
  let program = chart().createCanvas().createData({ id: "d", values: rows })
    .filterData({ id: "f", source: "d", field: "x", range: { min: 0 } })
    .createBoxPlot({ id: "m", data: "f", x: "group", y: "y" });
  for (const min of [1, 2, 0]) program = program.editFilteredData({ target: "f", range: { min } });
  const ids = program.semanticSpec.datasets.map(data => data.id);
  assert.ok(ids.includes("fFilteredDataRevision3"), ids.join());
  assert.ok(ids.some(id => /^mSummaryData\w*Revision3$/.test(id)), ids.join());
  assert.equal(ids.some(id => /Revision\d+\w*Revision/.test(id)), false, ids.join());
});
