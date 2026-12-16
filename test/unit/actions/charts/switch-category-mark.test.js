import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { chart as basic } from "ggaction/basic";
import { hasAction } from "../../../../src/core/programActions.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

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

test("the full program switches geometry without rebuilding a summary or losing its order", () => {
  assert.equal(hasAction(basic(), "switchCategoryMark"), false);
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
  const original = stateSnapshot([p.semanticSpec, p.graphicSpec, p.trace]);
  for (const options of [{}, { to: "point", radius: 0 },
    { to: "point", target: "other" }, { to: "point", typo: 1 }]) {
    assert.throws(() => p.switchCategoryMark(options));
  }
  // Bars asked to be bars are the chart as it is.
  assert.deepEqual(p.switchCategoryMark({ to: "bar" }).graphicSpec, p.graphicSpec);
  assertStateUnchanged([p.semanticSpec, p.graphicSpec, p.trace], original);
  // A plot the pair does not switch is redrawn as switchMark redraws it.
  const raw = chart().createCanvas().createData({ id: "raw", values: rows })
    .createScatterPlot({ id: "scores", x: { field: "team", fieldType: "nominal" }, y: "score", guides: false });
  assert.equal(raw.switchCategoryMark({ to: "bar" }).semanticSpec.layers[0].mark.type, "bar");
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

test("keeps explicit order and scale IDs while materializing fresh point and bar styles", () => {
  const b = bars().orderCategories({ target: "teams", channel: "x", values: ["B", "A"] });
  const point = b.switchCategoryMark({ to: "point", fill: "#336699" });
  const first = point.graphicSpec.objects.teams.items[0].properties;
  assert.equal(first.fill, "#336699");
  assert.equal(first.radius, 4);
  assert.equal(first.opacity, 1);
  assert.equal(point.semanticSpec.scales.find(s => s.id === "x").type, "point");
  assert.equal(point.semanticSpec.scales.find(s => s.id === "y").nice, false);
  assert.deepEqual(point.resolvedScales.x.domain, ["B", "A"]);
  const back = point.switchCategoryMark({ target: "teams", to: "bar", fill: "#996633" });
  assert.equal(back.semanticSpec.scales.find(s => s.id === "x").type, "band");
  assert.equal(back.semanticSpec.scales.find(s => s.id === "y").nice, true);
  assert.equal(back.graphicSpec.objects.teams.items[0].properties.fill, "#996633");
  assert.deepEqual(back.resolvedScales.x.domain, ["B", "A"]);
  assert.deepEqual(back.semanticSpec.layers, b.semanticSpec.layers);
  assert.deepEqual(back.graphicSpec.objects.teams.items.map(i => i.properties.x),
    b.graphicSpec.objects.teams.items.map(i => i.properties.x));
  assert.equal(point.graphicSpec.objects.teams.type, "circle");
});

test("rejects unsupported layers and invalid styles atomically", () => {
  const b = bars();
  const point = b.switchCategoryMark({ to: "point" });
  const multi = b.createPointMark({ id: "other", data: "scores" });
  const guided = b.createAxes();
  for (const [source, options] of [
    [point, { to: "bar", radius: 2 }],
    [b, { to: "point", radius: Number.POSITIVE_INFINITY }],
    [b, { to: "point", radius: -1 }],
    [b, { to: "point", fill: 12 }]
  ]) {
    const before = JSON.stringify([source.semanticSpec, source.graphicSpec, source.resolvedScales, source.trace]);
    assert.throws(() => source.switchCategoryMark(options));
    assertStateUnchanged([source.semanticSpec, source.graphicSpec, source.resolvedScales, source.trace], before);
  }
  // Any other kind is redrawn as switchMark redraws it.
  assert.equal(b.switchCategoryMark({ to: "line" }).semanticSpec.layers[0].mark.type, "line");
  // Other layers and existing guides stay in place around the switched mark.
  const beside = multi.switchCategoryMark({ to: "point", target: "teams" });
  assert.deepEqual(beside.semanticSpec.layers.map(layer => [layer.id, layer.mark.type]).sort(),
    [["other", "point"], ["teams", "point"]]);
  const withAxes = guided.switchCategoryMark({ to: "point" });
  assert.deepEqual(Object.keys(withAxes.semanticSpec.guides.axis).sort(), ["x", "y"]);
  assert.equal(withAxes.graphicSpec.objects.teams.type, "circle");
});

test("aggregate bars keep observation-based order across a filter edit and release only the owned summary", () => {
  const b = chart().createCanvas().createData({ id: "raw", values: rows })
    .filterData({ id: "visible", field: "score", range: { min: 0 } })
    .createBarPlot({ id: "teams", x: "team", y: { field: "score", aggregate: "mean" }, guides: false })
    .orderCategories({ channel: "x", by: { field: "score", aggregate: "sum" }, direction: "ascending" });
  let dot = b.switchCategoryMark({ to: "point" });
  assert.deepEqual(dot.resolvedScales.x.domain, ["B", "A"]);
  assert.deepEqual(dot.semanticSpec.datasets.at(-1).values.map(r => r.__teams_value), [5, 8]);
  assert.ok(dot.trace.children.at(-1).children.some(n => n.op === "createDotPlot"));
  dot = dot.editFilteredData({ target: "visible", range: { min: 5 }, dependents: "recompute" });
  assert.deepEqual(dot.resolvedScales.x.domain, ["A", "B"]);
  let back = dot.switchCategoryMark({ to: "bar" });
  assert.deepEqual(back.resolvedScales.x.domain, ["A", "B"]);
  assert.equal(back.semanticSpec.layers[0].encoding.y.aggregate, "mean");
  assert.equal(back.semanticSpec.layers[0].encoding.y.field, "score");
  assert.equal(back.semanticSpec.datasets.length, 2);
  assert.equal(back.semanticSpec.layers[0].data, back.semanticSpec.datasets[1].id);
  for (const aggregate of ["sum", "median", "max", "min", "mean"]) {
    back = back.encodeY({ target: "teams", field: "score", aggregate, scale: { id: "y" } })
      .switchCategoryMark({ to: "point" }).switchCategoryMark({ to: "bar" });
    assert.equal(back.semanticSpec.layers[0].encoding.y.aggregate, aggregate);
    assert.equal(back.semanticSpec.datasets.length, 2);
  }
  assert.deepEqual(b.resolvedScales.x.domain, ["B", "A"]);
});

test("observation counts, source fields and the displayed measure have distinct order semantics", () => {
  const b = chart().createCanvas().createData({ id: "raw", values: rows })
    .createBarPlot({ id: "teams", x: "team", y: "score", guides: false })
    .orderCategories({ channel: "x", by: "count" });
  const point = b.switchCategoryMark({ to: "point" });
  assert.deepEqual(point.resolvedScales.x.domain, ["B", "A"]);
  assert.deepEqual(point.switchCategoryMark({ to: "bar" }).resolvedScales.x.domain, ["B", "A"]);
  const field = point.semanticSpec.layers[0].encoding.y.field;
  const byMeasure = point.orderCategories({ channel: "x", by: { field, aggregate: "sum" } });
  assert.deepEqual(byMeasure.resolvedScales.x.domain, ["A", "B"]);
  assert.throws(() => byMeasure.switchCategoryMark({ to: "bar" }), /source order/);
});

test("an existing named table is never mistaken for a temporary dot summary", () => {
  const source = chart().createCanvas().createData({ id: "raw", values: rows })
    .createData({ id: "teamsSummaryData", values: rows })
    .createBarPlot({ id: "teams", data: "raw", x: "team", y: "score", guides: false });
  const before = stateSnapshot([source.semanticSpec, source.graphicSpec, source.trace]);
  assert.throws(() => source.switchCategoryMark({ to: "point" }), /already exists/);
  assertStateUnchanged([source.semanticSpec, source.graphicSpec, source.trace], before);
});
