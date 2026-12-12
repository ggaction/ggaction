import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import "../../../examples/extension-category-mark/switch.js";

const rows = [
  { team: "A", score: 3 }, { team: "A", score: 7 }, { team: "B", score: 8 }
];

function bars() {
  return chart().createCanvas().createData({ id: "raw", values: rows })
    .createSummaryData({
      id: "scores", groupBy: ["team"],
      aggregates: [{ field: "score", op: "sum", as: "value" }]
    })
    .createBarPlot({ id: "teams", x: "team", y: "value", guides: false });
}

test("an extension switches geometry without rebuilding a summary or losing its order", () => {
  const start = bars().orderCategories({
    target: "teams", channel: "x", by: { field: "value", aggregate: "sum" }, direction: "ascending"
  });
  const point = start.switchCategoryMark({ target: "teams", to: "point", radius: 5, fill: "red" });
  assert.equal(point.semanticSpec.layers[0].mark.type, "point");
  assert.equal(point.graphicSpec.objects.teams.type, "circle");
  assert.deepEqual(point.graphicSpec.objects.teams.items.map(m => m.properties.radius), [5, 5]);
  assert.deepEqual(point.resolvedScales.x.domain, ["B", "A"]);
  assert.strictEqual(point.semanticSpec.datasets, start.semanticSpec.datasets);
  assert.equal(point.trace.children.at(-1).op, "switchCategoryMark");
  assert.ok(point.trace.children.at(-1).children.some(n => n.op === "createScatterPlot"));

  const mean = point.editSummaryData({
    target: "scores", aggregates: [{ field: "score", op: "mean", as: "value" }]
  });
  assert.deepEqual(mean.resolvedScales.x.domain, ["A", "B"]);
  const back = mean.switchCategoryMark({ to: "bar" });
  assert.equal(back.graphicSpec.objects.teams.type, "rect");
  assert.equal(back.semanticSpec.layers[0].data, mean.semanticSpec.layers[0].data);
  assert.deepEqual(back.resolvedScales.x.domain, ["A", "B"]);
  assert.equal(back.semanticSpec.datasets.length, 2);
  assert.equal(start.graphicSpec.objects.teams.type, "rect");
  assert.deepEqual(start.resolvedScales.x.domain, ["B", "A"]);
});

test("reject unsupported changes without altering the input", () => {
  const p = bars();
  const original = JSON.stringify([p.semanticSpec, p.graphicSpec, p.trace]);
  for (const options of [{}, { to: "bar" }, { to: "point", radius: 0 },
    { to: "point", target: "other" }, { to: "point", typo: 1 }]) {
    assert.throws(() => p.switchCategoryMark(options), /Switch one|Choose bar/);
  }
  assert.equal(JSON.stringify([p.semanticSpec, p.graphicSpec, p.trace]), original);
  const raw = chart().createCanvas().createData({ id: "raw", values: rows })
    .createBarPlot({ id: "scores", x: "team", y: { field: "score", aggregate: "sum" }, guides: false });
  assert.throws(() => raw.switchCategoryMark({ to: "point" }), /createSummaryData/);
});

test("repeated switches retain the filtered summary through a source revision", () => {
  const start = chart().createCanvas().createData({ id: "raw", values: rows })
    .filterData({ id: "visible", source: "raw", field: "score", range: { min: 0 } })
    .createSummaryData({
      id: "scores", source: "visible", groupBy: ["team"],
      aggregates: [{ field: "score", op: "sum", as: "value" }]
    })
    .createBarPlot({ id: "teams", x: "team", y: "value", guides: false })
    .orderCategories({
      target: "teams", channel: "x", by: { field: "value", aggregate: "sum" }, direction: "ascending"
    });
  let current = start;
  for (let i = 0; i < 10; i++) {
    if (i === 5) {
      current = current.editFilteredData({ target: "visible", range: { min: 5 }, dependents: "recompute" });
    }
    const before = current.semanticSpec.datasets;
    current = current.switchCategoryMark({ to: i % 2 ? "bar" : "point" });
    assert.strictEqual(current.semanticSpec.datasets, before);
    assert.equal(before.length, 3);
    const data = before.find(d => d.id === current.semanticSpec.layers[0].data);
    assert.deepEqual(data.values.map(r => r.value), i < 5 ? [10, 8] : [7, 8]);
    assert.deepEqual(current.resolvedScales.x.domain, i < 5 ? ["B", "A"] : ["A", "B"]);
    assert.equal(current.graphicSpec.objects.teams.type, i % 2 ? "rect" : "circle");
    assert.equal(current.graphicSpec.objects.teams.items.length, 2);
  }
  assert.deepEqual(start.resolvedScales.x.domain, ["B", "A"]);
});
