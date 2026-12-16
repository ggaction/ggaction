import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A final-item filter narrows what a plot shows. The parts of the plot follow
// it, and what is added or edited afterwards works as on the unfiltered plot.

const REGIONS = ["North", "South", "East", "West", "Central"];
const rows = REGIONS.flatMap((region, index) => [1, 2, 3, 4].map(step => ({
  region,
  sales: 10 + index * 7 + step * (index % 2 === 0 ? 3 : 5),
  low: 5 + index * 3 + step,
  high: 30 + index * 4 + step * 2
})));
const start = () => chart().createCanvas().createData({ id: "sales", values: rows });
const keep = program => program.filterMarks({ target: "main", field: "region", op: "oneOf", values: REGIONS.slice(0, 4) });
const count = (program, id) => program.graphicSpec.objects[id].items.length;
const layer = (program, id) => program.semanticSpec.layers.find(candidate => candidate.id === id);

test("a lollipop keeps a stem for every remaining head", () => {
  const lollipop = start().createLollipopPlot({ id: "main", category: "region", value: "sales", summary: "sum" });
  const stem = lollipop.markConfigs.main.endpointPlot.roles.stemId;
  const filtered = keep(lollipop);
  assert.equal(count(filtered, "main"), 4);
  assert.equal(count(filtered, stem), 4);
  assert.equal(layer(filtered, stem).data, layer(filtered, "main").data);

  const restored = filtered.removeMarkFilter({ target: "main" });
  assert.equal(count(restored, stem), 5);
  assert.equal(layer(restored, stem).data, layer(lollipop, stem).data);
  assert.deepEqual(restored.semanticSpec.datasets.map(dataset => dataset.id), lollipop.semanticSpec.datasets.map(dataset => dataset.id));
});

test("a dumbbell keeps both ends and the connector of every remaining item", () => {
  const dumbbell = start().createDumbbellPlot({ id: "main", category: "region", start: "low", end: "high", summary: "mean" });
  const { startId, connectorId } = dumbbell.markConfigs.main.endpointPlot.roles;
  const filtered = keep(dumbbell);
  assert.deepEqual([count(filtered, "main"), count(filtered, startId), count(filtered, connectorId)], [4, 4, 4]);
});

test("a category order and a filter combine in either sequence", () => {
  const order = program => program.orderCategories({ target: "main", by: { field: "sales", aggregate: "sum" }, direction: "descending" });
  const plots = {
    lollipop: () => start().createLollipopPlot({ id: "main", category: "region", value: "sales", summary: "sum" }),
    box: () => start().createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } })
  };
  for (const [name, create] of Object.entries(plots)) {
    const first = keep(order(create()));
    const second = order(keep(create()));
    const scale = layer(first, "main").encoding[first.markConfigs.main.endpointPlot?.options?.orientation === "horizontal" ? "y" : "x"]?.scale ??
      layer(first, "main").encoding.x.scale;
    assert.equal(first.resolvedScales[scale].domain.length, 4, name);
    assert.deepEqual(second.resolvedScales[scale].domain, first.resolvedScales[scale].domain, name);
  }
});

test("a reference added to a filtered plot does not block a later plot edit", () => {
  const dots = keep(start().createDotPlot({ id: "main", category: "region", value: "sales", summary: "sum", orientation: "vertical" }));
  const unfiltered = dots.markConfigs.main.markFilter.source;
  const referenced = dots.editEndpointPlot({ target: "main", summary: "mean" })
    .createReferenceLine({ id: "goal", source: "main", y: 20 });
  assert.equal(layer(referenced, "goal").data, unfiltered);

  const flipped = referenced.editEndpointPlot({ target: "main", orientation: "horizontal" });
  assert.equal(count(flipped, "main"), 4);
  assert.notEqual(flipped.graphicSpec.objects.goal, undefined);
});

test("labels attach to a filtered plot after its statistic changed", () => {
  const dots = keep(start().createDotPlot({ id: "main", category: "region", value: "sales", summary: "sum" }))
    .editEndpointPlot({ target: "main", summary: "mean" });
  // The plot's filtered summary is its own: the data in view stays the author's.
  assert.equal(dots.context.currentData, "sales");
  assert.equal(count(dots.createMarkLabels({ id: "labels" }), "labels"), 4);
});

test("labels attach to the chart's mark when another dataset was added since", () => {
  const bars = start().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } })
    .createData({ id: "notes", values: [{ note: "unrelated" }] });
  const labeled = bars.createMarkLabels({ id: "labels" });
  assert.equal(layer(labeled, "labels").source, "main");
  assert.equal(count(labeled, "labels"), 5);
});

test("a filtered box plot follows its data when a later revision brings larger values", () => {
  // The first two years hold far larger values and one extreme row.
  const yearly = REGIONS.flatMap((region, index) => [2021, 2022, 2023, 2024].flatMap(year =>
    [1, 2, 3, 4, 5, 6].map(step => ({
      region, year,
      sales: (10 + index * 3 + step * 4) * (year < 2023 ? 6 : 1) + (year === 2022 && step === 6 && index === 1 ? 900 : 0)
    }))));
  const since = (program, year) => program.editFilteredData({ target: "recent", field: "year", range: { min: year, max: 2024 }, dependents: "recompute" });
  const box = keep(chart().createCanvas().createData({ id: "all", values: yearly })
    .filterData({ id: "recent", source: "all", field: "year", range: { min: 2021, max: 2024 } })
    .createBoxPlot({ id: "main", data: "recent", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } })
    .createTitle({ text: "Sales by region, a title the default margin has no room for" }));
  const datasets = box.semanticSpec.datasets.length;

  const narrowed = since(box, 2023);
  const widened = since(narrowed, 2022);
  const [low, high] = widened.resolvedScales.y.domain;
  const { whiskerId, outlierId } = widened.markConfigs.main.boxPlot;
  const drawn = widened.semanticSpec.datasets.find(dataset => dataset.id === layer(widened, whiskerId).data).values;
  assert.ok(drawn.every(row => row.__boxPlot_upperWhisker <= high && row.__boxPlot_lowerWhisker >= low));
  assert.ok(high > narrowed.resolvedScales.y.domain[1]);
  assert.equal(count(widened, "main"), 4);
  assert.ok(count(widened, outlierId) > 0);
  assert.equal(widened.markConfigs[outlierId].markFilter.empty, false);
  // Every replaced dataset was released.
  assert.equal(widened.semanticSpec.datasets.length, datasets);
});
