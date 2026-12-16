import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";
import { buildActionRelationshipPrograms } from "../../../../scripts/action-relationship-source.js";

// One table serves every kind: two categories, two measures, enough rows for
// the statistical kinds, and per-country sums and means that are easy to state.
const COUNTRIES = ["JP", "KR", "US"];
const SEGMENTS = ["a", "b"];
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: COUNTRIES[index % 3],
  seg: SEGMENTS[index % 2],
  sales: 10 + (index * 7) % 40,
  price: 1 + (index * 3) % 11
}));
const total = (country, field) => rows.filter(row => row.country === country)
  .reduce((sum, row) => sum + row[field], 0);
const mean = (country, field) => total(country, field) / rows.filter(row => row.country === country).length;

const base = () => chart().createCanvas({ width: 720, height: 480 }).createData({ id: "raw", values: rows });
const nominal = field => ({ field, fieldType: "nominal" });
const quantitative = field => ({ field, fieldType: "quantitative" });

// The create request of each kind for the same question: sales by country.
const KINDS = {
  bar: p => p.createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } }),
  line: p => p.createLinePlot({ id: "main", x: nominal("country"), y: { field: "sales", aggregate: "sum" } }),
  dot: p => p.createDotPlot({ id: "main", category: "country", value: "sales", summary: "sum" }),
  lollipop: p => p.createLollipopPlot({ id: "main", category: "country", value: "sales", summary: "sum" }),
  pie: p => p.createPiePlot({ id: "main", category: "country", value: "sales" }),
  rose: p => p.createRosePlot({ id: "main", category: "country", value: "sales" }),
  radialBar: p => p.createRadialBarPlot({ id: "main", category: "country", value: "sales" }),
  box: p => p.createBoxPlot({ id: "main", x: nominal("country"), y: quantitative("sales") }),
  violin: p => p.createViolinPlot({ id: "main", x: nominal("country"), y: quantitative("sales") }),
  gradient: p => p.createGradientPlot({ id: "main", x: nominal("country"), y: quantitative("sales") }),
  strip: p => p.createStripPlot({ id: "main", x: nominal("country"), y: "sales" }),
  beeswarm: p => p.createBeeswarmPlot({ id: "main", x: nominal("country"), y: "sales" }),
  histogram: p => p.createHistogram({ id: "main", field: "sales" }),
  density: p => p.createDensityPlot({ id: "main", field: "sales" }),
  ecdf: p => p.createECDFPlot({ id: "main", field: "sales" })
};
const CATEGORY_KINDS = ["bar", "line", "dot", "lollipop", "pie", "rose", "radialBar", "box", "violin", "gradient",
  "strip", "beeswarm"];
const FIELD_KINDS = ["histogram", "density", "ecdf"];

const layer = (program, id = "main") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const record = (program, id = "main") => program.materializationConfigs.plots?.[id];
const owner = program => Object.keys(program.materializationConfigs.plots ?? {})[0];
const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};
const snapshot = program => JSON.stringify([program.semanticSpec, program.graphicSpec, program.materializationConfigs]);

test("every kind that draws a category and a value is redrawn as every other and back", () => {
  for (const from of CATEGORY_KINDS) {
    const start = KINDS[from](base());
    const before = snapshot(start);
    for (const to of CATEGORY_KINDS) {
      const switched = start.switchMark({ to });
      assert.equal(switched.trace.children.at(-1).op, "switchMark", `${from} to ${to}`);
      const back = switched.switchMark({ to: from });
      assert.equal(record(back, owner(back)).action, record(start, owner(start)).action, `${from} to ${to} and back`);
    }
    assert.equal(snapshot(start), before, `${from} is unchanged by switches made from it`);
  }
});

test("a switch keeps the fields, the statistic and the values they produce", () => {
  const bars = KINDS.bar(base());
  const points = bars.switchMark({ to: "dot" });
  const id = owner(points);
  assert.equal(record(points, id).action, "createDotPlot");
  assert.deepEqual(record(points, id).roles.value, { field: "sales", aggregate: "sum" });
  const drawn = points.semanticSpec.datasets.find(dataset => dataset.id === layer(points, id).data).values;
  for (const country of COUNTRIES) {
    const row = drawn.find(candidate => candidate.country === country);
    assert.ok(Object.values(row).includes(total(country, "sales")), `${country} total`);
  }
  // A kind without a statistic of its own draws the same totals from a summary.
  const area = bars.switchMark({ to: "area" });
  const summarized = area.semanticSpec.datasets.find(dataset => dataset.id === layer(area).data).values;
  assert.deepEqual(Object.fromEntries(summarized.map(row => [row.country, row.sales])),
    Object.fromEntries(COUNTRIES.map(country => [country, total(country, "sales")])));
  const again = area.switchMark({ to: "bar" });
  assert.equal(layer(again).encoding.y.aggregate, "sum");
  assert.equal(again.semanticSpec.datasets.length, bars.semanticSpec.datasets.length);
});

test("a kind that lacks a role names it, offers the fields that fit, and takes it in the same call", () => {
  for (const from of FIELD_KINDS) {
    const start = KINDS[from](base());
    const refused = details(() => start.switchMark({ to: "bar" }));
    assert.equal(refused.reason, "role-missing", from);
    assert.equal(refused.role, "along");
    assert.equal(refused.optionPath, "x");
    assert.deepEqual([...refused.candidates].sort(), ["country", "seg"]);
    assert.match(refused.message, /switchMark\(\{ to: "bar", x: "(country|seg)" \}\)/);
    const given = start.switchMark({ to: "bar", x: "country", y: { field: "sales", aggregate: "mean" } });
    assert.equal(layer(given).encoding.x.field, "country");
    assert.equal(layer(given).encoding.y.aggregate, "mean");
  }
  const sectors = details(() => KINDS.bar(base()).editPlot({ y: { aggregate: "mean" } }).switchMark({ to: "pie" }));
  assert.equal(sectors.reason, "not-a-total");
  assert.deepEqual([...sectors.candidates], ["sum", "count"]);
  const unknown = details(() => KINDS.bar(base()).switchMark({ to: "sparkle" }));
  assert.equal(unknown.optionPath, "to");
  assert.ok(unknown.candidates.includes("line") && unknown.candidates.includes("violin"));
});

test("restating a plot's own request leaves every kind as it was drawn", () => {
  for (const [kind, create] of Object.entries(KINDS)) {
    const start = create(base());
    const id = owner(start);
    const { id: _id, ...options } = record(start, id).options;
    void _id;
    const restated = start.editPlot({ target: id, ...options });
    assert.equal(renderToSVG(restated), renderToSVG(start), kind);
    assert.deepEqual(restated.semanticSpec.scales.map(scale => scale.id), start.semanticSpec.scales.map(scale => scale.id), kind);
    assert.deepEqual(restated.semanticSpec.datasets.map(dataset => dataset.id),
      start.semanticSpec.datasets.map(dataset => dataset.id), kind);
  }
});

test("restating the request of every recorded plot in the action corpus redraws the same picture", () => {
  let checked = 0;
  for (const [index, program] of buildActionRelationshipPrograms().entries()) {
    if (program.compositionSpec?.type !== undefined) continue;
    for (const [id, stored] of Object.entries(program.materializationConfigs.plots ?? {})) {
      const { id: _id, data: _data, ...options } = stored.options;
      void _id; void _data;
      if (Object.keys(options).length === 0) continue;
      let expected;
      try { expected = renderToSVG(program, { resourceNamespace: "restated" }); } catch { continue; }
      const restated = program.editPlot({ target: id, ...options });
      assert.equal(renderToSVG(restated, { resourceNamespace: "restated" }), expected, `${index}: ${stored.action} "${id}"`);
      checked += 1;
    }
  }
  assert.ok(checked >= 56, `checked ${checked} recorded plots`);
});

test("a decision the redrawn plot cannot express is refused the same way for every kind of decision", () => {
  const bars = KINDS.bar(base());
  // A filter on a field states rows, so every kind keeps it. A filter on a
  // channel of the drawn bars cannot be said of a line's one path.
  assert.equal(layer(bars.filterMarks({ field: "country", op: "eq", value: "JP" }).switchMark({ to: "line" })).mark.type, "line");
  const cases = [
    [bars.filterMarks({ channel: "y", op: "gte", value: 0 }), "mark-filter-not-kept", "removeMarkFilter"]
  ];
  for (const [program, reason, use] of cases) {
    assert.throws(() => program.switchMark({ to: "line" }), error => {
      const details = getErrorDetails(error);
      assert.match(error.message, /^switchMark cannot keep /);
      assert.equal(details.reason, reason);
      assert.equal(details.use, use);
      assert.equal(details.target, "main");
      assert.equal(details.action, "switchMark");
      return true;
    });
    // The named action releases the decision and the same call then succeeds.
    assert.equal(layer(program[use]({ target: "main" }).switchMark({ to: "line" })).mark.type, "line");
  }
});

test("a radar revised to two dimensions is still a plot editPlot can redraw", () => {
  const rows = [
    { team: "A", speed: 3, quality: 5, cost: 2 }, { team: "B", speed: 4, quality: 2, cost: 5 }
  ];
  const radar = chart().createCanvas().createData({ id: "raw", values: rows })
    .createRadarPlot({ id: "profile", wide: { fields: ["speed", "quality", "cost"] }, groupBy: "team", color: "team" })
    .editRadarPlot({ wide: { fields: ["speed", "quality"] } });
  const restated = radar.editPlot({ color: "team" });
  assert.equal(renderToSVG(restated, { resourceNamespace: "radar" }), renderToSVG(radar, { resourceNamespace: "radar" }));
  const direct = chart().createCanvas().createData({ id: "raw", values: rows })
    .createRadarPlot({ id: "profile", wide: { fields: ["speed", "quality"] }, groupBy: "team", color: "team" });
  assert.equal(direct.graphicSpec.objects.profile.items.length, 2);
});

test("editPlot revises one option and keeps the rest of the request", () => {
  const bars = KINDS.bar(base());
  const meanBars = bars.editPlot({ y: { aggregate: "mean" } });
  assert.deepEqual([layer(meanBars).encoding.y.field, layer(meanBars).encoding.y.aggregate], ["sales", "mean"]);
  const heights = meanBars.semanticSpec.datasets.find(dataset => dataset.id === "raw").values.length;
  assert.equal(heights, rows.length);
  assert.equal(layer(bars.editPlot({ y: { field: "price" } })).encoding.y.aggregate, "sum");
  assert.equal(layer(bars.editPlot({ x: "seg" })).encoding.x.field, "seg");
  assert.equal(layer(bars.editPlot({ color: "seg" })).encoding.color.field, "seg");
  const pie = KINDS.pie(base());
  assert.equal(record(pie.editPlot({ value: "price" })).options.value, "price");
  assert.equal(record(pie.editPlot({ category: "seg" })).options.category, "seg");
  const histogram = KINDS.histogram(base()).editPlot({ field: "price", maxBins: 5 });
  assert.equal(layer(histogram).encoding.x.field, "price");
  assert.throws(() => bars.editPlot({ id: "other" }));
  assert.deepEqual(bars.editPlot({}).graphicSpec, bars.graphicSpec, "an edit that states nothing changes nothing");
  assert.equal(details(() => bars.editPlot({ target: "missing", x: "seg" })).code, "missing-resource");
});

test("orientation means the same for every kind that has two", () => {
  const horizontal = KINDS.bar(base()).editPlot({ orientation: "horizontal" });
  assert.deepEqual([layer(horizontal).encoding.y.field, layer(horizontal).encoding.x.field], ["country", "sales"]);
  assert.equal(layer(horizontal).encoding.x.aggregate, "sum");
  const twice = horizontal.editPlot({ orientation: "horizontal" }).editPlot({ orientation: "vertical" });
  assert.deepEqual([layer(twice).encoding.x.field, layer(twice).encoding.y.field], ["country", "sales"]);
  for (const kind of ["box", "dot", "lollipop", "violin", "strip"]) {
    const turned = KINDS[kind](base()).editPlot({ orientation: "horizontal" });
    assert.equal(layer(turned, owner(turned)).encoding.y.field, "country", kind);
  }
  const switched = KINDS.lollipop(base()).switchMark({ to: "bar", orientation: "horizontal" });
  assert.equal(layer(switched).encoding.y.field, "country");
  const bins = KINDS.histogram(base()).editPlot({ orientation: "horizontal" });
  assert.deepEqual([layer(bins).encoding.y.field, layer(bins).encoding.x.aggregate], ["sales", "count"]);
  // A density plot turns with its own densityChannel.
  assert.deepEqual(layer(KINDS.density(base()).editPlot({ orientation: "horizontal" })).encoding,
    layer(base().createDensityPlot({ id: "main", field: "sales", densityChannel: "x" })).encoding);
  for (const kind of ["ecdf", "pie"]) {
    assert.equal(details(() => KINDS[kind](base()).editPlot({ orientation: "horizontal" })).reason, "single-orientation", kind);
  }
  assert.equal(details(() => KINDS.bar(base()).editPlot({ orientation: "sideways" })).optionPath, "orientation");
});

test("what was authored on a plot is handed to the rebuilt plot, and what its request drew is not", () => {
  const bars = KINDS.bar(base())
    .editBarMark({ fill: "#e45756" })
    .editYAxis({ title: { text: "Revenue" } })
    .editScale({ id: "y", domain: [0, 900] })
    .orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" })
    .removeGrid({ horizontal: true });
  const order = [...COUNTRIES].sort((left, right) => total(right, "sales") - total(left, "sales"));
  for (const next of [bars.editPlot({ y: { aggregate: "mean" } }), bars.switchMark({ to: "lollipop" }),
    bars.switchMark({ to: "dot" }).switchMark({ to: "bar" })]) {
    const id = owner(next);
    assert.equal(next.semanticSpec.guides.axis.y.title, "Revenue");
    assert.deepEqual(next.resolvedScales[layer(next, id).encoding.x.scale].domain, order);
    assert.equal(next.guideConfigs.grid?.horizontal, undefined, "a removed grid stays removed");
  }
  assert.deepEqual(bars.editPlot({ y: { field: "price" } }).resolvedScales.y.domain.slice(0, 1), [0]);
  assert.deepEqual(bars.switchMark({ to: "line" }).resolvedScales.y.domain, [0, 900]);
  const recolored = bars.editPlot({ y: { aggregate: "mean" } });
  assert.ok(recolored.graphicSpec.objects.main.items.every(item => item.properties.fill === "#e45756"));
  // An axis added to a plot made without guides is drawn again.
  const bare = base().createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" }, guides: false })
    .createXAxis().editPlot({ y: { aggregate: "mean" } });
  assert.ok(bare.guideConfigs.axis.x !== undefined);
  assert.equal(bare.guideConfigs.axis.y, undefined);
});

test("a revision made through another editor is part of the request a later rebuild starts from", () => {
  const density = base().createDensityPlot({ id: "main", field: "sales", steps: 32 }).editDensity({ target: "main", steps: 48 });
  assert.equal(record(density).options.steps, 48);
  const grouped = density.editPlot({ groupBy: "seg", color: "seg" });
  const transform = grouped.semanticSpec.datasets.find(dataset => dataset.id === layer(grouped).data).transform[0];
  assert.equal(transform.steps, 48);
  const box = KINDS.box(base()).editBoxPlot({ y: quantitative("price") }).editPlot({ width: { band: 0.4 } });
  assert.equal(record(box).options.y.field, "price");
  const encoded = KINDS.bar(base()).encodeY({ field: "price", aggregate: "mean" });
  assert.deepEqual(record(encoded).options.y, { field: "price", aggregate: "mean" });
  const kept = encoded.editPlot({ color: "seg" });
  assert.deepEqual([layer(kept).encoding.y.field, layer(kept).encoding.y.aggregate], ["price", "mean"]);
  const endpoint = KINDS.dot(base()).editEndpointPlot({ summary: "mean" });
  assert.equal(record(endpoint).options.summary, "mean");
  const drawn = endpoint.semanticSpec.datasets.find(dataset => dataset.id === layer(endpoint).data).values;
  for (const country of COUNTRIES) {
    assert.ok(Object.values(drawn.find(row => row.country === country)).some(value =>
      typeof value === "number" && Math.abs(value - mean(country, "sales")) < 1e-9), country);
  }
});

test("a rebuilt plot keeps its place among the marks drawn with it, and what follows it", () => {
  const two = KINDS.bar(base())
    .createLinePlot({ id: "trend", x: nominal("country"), y: { field: "sales", aggregate: "sum" }, guides: false });
  const parent = program => Object.values(program.graphicSpec.objects).find(object => object.children?.includes("trend"));
  const before = parent(two).children;
  assert.ok(before.indexOf("main") < before.indexOf("trend"));
  assert.deepEqual(parent(two.switchMark({ target: "main", to: "point" })).children, before);
  assert.deepEqual(parent(two.editPlot({ target: "main", bar: { fill: "#e45756" } })).children, before);
  assert.equal(two.editPlot({ line: { strokeWidth: 4 } }).markConfigs.trend.strokeWidth, 4, "the last plot is the implicit one");

  const followed = base().createBarPlot({ id: "main", x: "country", y: "sales", guides: false })
    .createOverlay({ id: "follow", source: "main" }).editLineMark({ target: "follow", stroke: "#111111" });
  const revised = followed.editPlot({ bar: { fill: "#e45756" } });
  assert.equal(layer(revised, "follow").derivedBindings.overlay.source, "main");
  assert.equal(revised.markConfigs.follow.stroke, "#111111");
  assert.equal(snapshot(followed.removeMark({ target: "follow" }).removeMark({ target: "main" })),
    snapshot(revised.removeMark({ target: "follow" }).removeMark({ target: "main" })), "removal leaves nothing of either behind");
});

test("removing a plot removes everything its request made", () => {
  const empty = base();
  for (const [kind, create] of Object.entries(KINDS)) {
    const made = create(base());
    const removed = made.removeMark({ target: owner(made) });
    assert.deepEqual(removed.semanticSpec.layers, [], kind);
    assert.deepEqual(removed.semanticSpec.datasets.map(dataset => dataset.id), ["raw"], kind);
    assert.deepEqual(removed.materializationConfigs.plots ?? {}, {}, kind);
    assert.deepEqual(Object.keys(removed.graphicSpec.objects).filter(id => !Object.hasOwn(empty.graphicSpec.objects, id) &&
      !/^plot-/.test(id)), [], kind);
  }
});
