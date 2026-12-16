import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A plot edit appended to a chart keeps every decision made on the plot before
// it, and a request it cannot honor is refused with a reason and a call that
// works. Each test runs the appended sequence and compares what is drawn with
// a chart built independently, the decision stated after the plot is final.

const observations = Array.from({ length: 40 }, (_, index) => ({
  group: index % 2 ? "A" : "B",
  kind: `k${index % 4}`,
  value: ((index * 37) % 23) + (index % 2) * 5,
  weight: (index * 11) % 7
}));

const cells = [
  { cat: "A", series: "u", v: 1, w: 4 }, { cat: "A", series: "w", v: 3, w: 6 },
  { cat: "B", series: "u", v: 2, w: 5 }, { cat: "B", series: "w", v: 6, w: 9 },
  { cat: "C", series: "u", v: 5, w: 7 }, { cat: "C", series: "w", v: 4, w: 8 }
];

const base = values => chart().createCanvas({ width: 640, height: 460, margin: 90 }).createData({ id: "rows", values });

// What the chart draws, without the identities of the items.
function drawn(program, ids = Object.keys(program.graphicSpec.objects)) {
  return Object.fromEntries(ids.filter(id => program.graphicSpec.objects[id] !== undefined).sort().map(id => {
    const object = program.graphicSpec.objects[id];
    return [id, { type: object.type, properties: object.properties, children: object.children,
      items: object.items?.map(item => item.properties) }];
  }));
}

function refusal(run) {
  try { run(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("Expected the call to be refused.");
}

const keep = { target: "rc", field: "kind", op: "eq", value: "k1" };

test("a filter on a raincloud's observations stays through every later plot edit", () => {
  const plot = (options = {}) => base(observations).createRaincloudPlot({ id: "rc", category: "group", value: "value", ...options });
  const filtered = plot().filterMarks(keep);
  assert.equal(filtered.graphicSpec.objects.rcPoints.items.length, 10);
  for (const [edit, options] of [
    [program => program.editPlot({ side: "after" }), { side: "after" }],
    [program => program.editRaincloudPlot({ side: "after" }), { side: "after" }],
    [program => program.editPlot({ orientation: "horizontal" }), { orientation: "horizontal" }],
    [program => program.encodeColor({ target: "rc", value: "#333333" }), { color: { value: "#333333" } }]
  ]) {
    const appended = edit(filtered);
    const independent = plot(options).filterMarks(keep);
    assert.equal(appended.graphicSpec.objects.rcPoints.items.length, 10);
    assert.deepEqual(drawn(appended), drawn(independent));
    // The other order draws the same chart.
    assert.deepEqual(drawn(edit(plot()).filterMarks(keep)), drawn(independent));
    assert.deepEqual(appended.semanticSpec.datasets.map(dataset => dataset.id),
      independent.semanticSpec.datasets.map(dataset => dataset.id));
    assert.deepEqual(appended.markConfigs.rcCloud.raincloudPlot.sourceFilter.selectors,
      independent.markConfigs.rcCloud.raincloudPlot.sourceFilter.selectors);
  }
  // Naming other data replaces the filtered observations, as before.
  const reread = filtered.editRaincloudPlot({ data: "rows" });
  assert.equal(reread.graphicSpec.objects.rcPoints.items.length, 40);
  assert.deepEqual(drawn(filtered.removeMarkFilter({ target: "rc" })), drawn(plot()));
});

test("a raincloud filter that the redrawn plot cannot hold is refused with the call that releases it", () => {
  const filtered = base(observations).createRaincloudPlot({ id: "rc", category: "group", value: "value" }).filterMarks(keep);
  const refused = refusal(() => filtered.switchMark({ to: "violin" }));
  assert.equal(refused.reason, "mark-filter-not-kept");
  assert.equal(refused.use, "removeMarkFilter");
  assert.match(refused.message, /removeMarkFilter\(\{ target: "rc" \}\)/);
  const released = filtered.removeMarkFilter({ target: "rc" }).switchMark({ to: "violin" });
  assert.equal(released.semanticSpec.layers[0].mark.type, "area");
});

test("jitter and packing stay through plot edits in either order", () => {
  const jitter = { target: "s", channel: "x", maxOffset: { band: 0.1 }, seed: 7 };
  const strip = (options = {}) => base(observations).createStripPlot({ id: "s", x: "group", y: "value", ...options });
  for (const [edit, options] of [
    [program => program.editPlot({ color: "kind" }), { color: "kind" }],
    [program => program.editPlot({ x: "kind" }), { x: "kind" }],
    [program => program.editPlot({ y: "value" }), {}]
  ]) {
    const independent = strip(options).jitterPoints(jitter);
    assert.deepEqual(drawn(edit(strip().jitterPoints(jitter))), drawn(independent));
    assert.deepEqual(drawn(edit(strip()).jitterPoints(jitter)), drawn(independent));
  }
  const pack = { target: "s", channel: "x", padding: 1 };
  assert.deepEqual(drawn(strip().packPoints(pack).editPlot({ x: "kind" })), drawn(strip({ x: "kind" }).packPoints(pack)));

  const scatter = base(cells).createScatterPlot({ id: "pts", x: "v", y: "w" });
  const shaken = { target: "pts", channel: "both", maxOffset: { pixels: 10 }, seed: 3 };
  assert.deepEqual(drawn(scatter.jitterPoints(shaken).editPlot({ y: "v" })),
    drawn(base(cells).createScatterPlot({ id: "pts", x: "v", y: "v" }).jitterPoints(shaken)));
  // Packing taken off a beeswarm stays off; packing set afresh is kept.
  const swarm = (options = {}) => base(observations).createBeeswarmPlot({ id: "b", x: "group", y: "value", ...options });
  assert.deepEqual(drawn(swarm().removePointPacking({ target: "b" }).editPlot({ color: "kind" })),
    drawn(swarm({ color: "kind" }).removePointPacking({ target: "b" })));
  const tight = { target: "b", channel: "x", padding: 3 };
  assert.deepEqual(drawn(swarm().removePointPacking({ target: "b" }).packPoints(tight).editPlot({ color: "kind" })),
    drawn(swarm({ color: "kind" }).removePointPacking({ target: "b" }).packPoints(tight)));
});

test("jitter follows the points' category axis when the plot turns", () => {
  const strip = (options = {}) => base(observations).createStripPlot({ id: "s", x: "group", y: "value", ...options });
  const turned = strip().jitterPoints({ target: "s", channel: "x", maxOffset: { band: 0.1 }, seed: 7 })
    .editPlot({ orientation: "horizontal" });
  assert.equal(turned.materializationConfigs.jitters.s.channel, "y");
  assert.deepEqual(drawn(turned),
    drawn(strip({ x: "value", y: "group" }).jitterPoints({ target: "s", channel: "y", maxOffset: { band: 0.1 }, seed: 7 })));
});

test("color: false puts down a series bound after the plot was made", () => {
  const makers = {
    bar: () => base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } }),
    scatter: () => base(cells).createScatterPlot({ id: "m", x: "v", y: "w" }),
    dot: () => base(cells).createDotPlot({ id: "m", category: "cat", value: "v" }),
    line: () => base(cells).createLinePlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } })
  };
  for (const [kind, make] of Object.entries(makers)) {
    const plain = make().encodeColor({ field: "series" }).editPlot({ color: false });
    assert.equal(plain.semanticSpec.layers.find(layer => layer.id === "m").encoding.color, undefined, kind);
    assert.deepEqual(drawn(plain), drawn(make()), kind);
  }
  const dots = makers.dot().encodeColor({ field: "series" }).editEndpointPlot({ color: false });
  assert.deepEqual(drawn(dots), drawn(makers.dot()));
});

test("a grid styled on a plot drawn without axes stays through editPlot", () => {
  const box = (options = {}) => base(observations).createBoxPlot({ id: "box", x: "group", y: "value", ...options });
  for (const [edit, options] of [
    [program => program.editPlot({ y: "value" }), {}],
    [program => program.editPlot({ y: "weight" }), { y: "weight" }],
    [program => program.editPlot({ x: "kind" }), { x: "kind" }]
  ]) {
    const appended = edit(box().editVerticalGrid({ color: "#00aa00" }));
    assert.equal(appended.guideConfigs.grid.vertical.color, "#00aa00");
    assert.deepEqual(drawn(appended), drawn(box(options).editVerticalGrid({ color: "#00aa00" })));
    assert.deepEqual(drawn(appended), drawn(box().editVerticalGrid({ color: "#00aa00" }).editBoxPlot(options.x === undefined
      ? { y: options.y ?? "value" } : { x: options.x })));
  }
});

test("listed ticks return when the axis shows their variable again after editPlot", () => {
  const bars = base(cells).createBarPlot({ id: "bars", x: "cat", y: { field: "v", aggregate: "sum" } })
    .editXAxisTicksAndLabels({ values: ["A", "C"] });
  const labels = program => program.graphicSpec.objects.xAxisLabels.items.map(item => item.properties.text);
  assert.deepEqual(labels(bars.editPlot({ x: "series" })), ["u", "w"]);
  const back = bars.editPlot({ x: "series" }).editPlot({ x: "cat" });
  assert.deepEqual(labels(back), ["A", "C"]);
  assert.deepEqual(drawn(back), drawn(bars.encodeX({ field: "series" }).encodeX({ field: "cat" })));

  const dots = base(cells).createDotPlot({ id: "plot", category: "cat", value: "v" }).editXAxisTicksAndLabels({ values: [1, 3, 5] });
  for (const edit of ["editPlot", "editEndpointPlot"]) {
    const returned = dots[edit]({ value: "w" })[edit]({ value: "v" });
    assert.deepEqual(labels(returned), ["1", "3", "5"], edit);
    assert.deepEqual(drawn(returned), drawn(dots), edit);
  }
  const scatter = base(cells).createScatterPlot({ id: "pts", x: "v", y: "w" }).editXAxisTicksAndLabels({ values: [2, 4] });
  assert.deepEqual(drawn(scatter.editPlot({ x: "w" }).editPlot({ x: "v" })), drawn(scatter));
});

test("what the plot edit states wins over the appearance it replaces", () => {
  const bars = (options = {}) => base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" },
    color: "series", ...options });
  const cases = [
    [program => program.editBarMark({ fill: "#0000ff" }), { bar: { fill: "#00aa00" } }, "fill"],
    [program => program.editLegend({ position: "top" }), { guides: { legend: { position: "bottom" } } }, "legend"],
    [program => program.editHorizontalGrid({ color: "#ff0000" }), { guides: { grid: { horizontal: { color: "#0000ff" } } } }, "grid"],
    [program => program.editYAxisTitle({ text: "Written" }), { guides: { axes: { y: { title: "Stated" } } } }, "title"],
    [program => program.editScale({ id: "y", domain: [0, 50] }), { y: { field: "v", aggregate: "sum", scale: { domain: [0, 30] } } }, "domain"]
  ];
  for (const [author, request, label] of cases) {
    if (label === "fill") {
      const plain = (options = {}) => base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" }, ...options });
      assert.deepEqual(drawn(author(plain()).editPlot(request)), drawn(plain(request)), label);
      continue;
    }
    assert.deepEqual(drawn(author(bars()).editPlot(request)), drawn(bars(request)), label);
  }
  // An edit that states nothing about the appearance keeps what the author set.
  assert.deepEqual(drawn(bars().editLegend({ position: "top" }).editPlot({ aggregate: "mean" })),
    drawn(bars({ y: { field: "v", aggregate: "mean" } }).editLegend({ position: "top" })));
});

test("an inferred axis title follows the field and an authored one stays with an inspection finding", async () => {
  const { inspectProgram } = await import("ggaction/inspection");
  const violin = (options = {}) => base(observations).createViolinPlot({ id: "vi", x: "group", y: "value", ...options });
  const title = (program, axis) => program.semanticSpec.guides.axis[axis].title;
  assert.equal(title(violin().editPlot({ y: "weight" }), "y"), "weight");
  assert.equal(title(violin().editPlot({ x: "kind" }), "x"), "kind");
  assert.deepEqual(drawn(violin().editPlot({ y: "weight" })), drawn(violin({ y: "weight" })));

  const bars = base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } })
    .editYAxisTitle({ text: "Sales" });
  const moved = bars.editPlot({ value: "w" });
  assert.equal(title(moved, "y"), "Sales");
  const [finding] = inspectProgram(moved).findings.filter(item => item.reason === "axis-title-kept");
  assert.equal(finding.code, "authored-state-kept");
  assert.equal(finding.use, "editYAxisTitle");
  assert.deepEqual(finding.resource, { kind: "guide", id: "y" });
  assert.match(finding.message, /"Sales" was written for "sum\(v\)".*"sum\(w\)"/);
  // The named call answers the finding; so does showing the variable again.
  const rewritten = moved.editYAxisTitle({ text: "Weight" });
  assert.equal(inspectProgram(rewritten).findings.some(item => item.reason === "axis-title-kept"), false);
  assert.equal(inspectProgram(moved.editPlot({ value: "v" })).findings.some(item => item.reason === "axis-title-kept"), false);
  assert.equal(inspectProgram(bars).findings.some(item => item.reason === "axis-title-kept"), false);
});

test("a category order by the plot's own measure follows a changed statistic; a named order stays", () => {
  const rows = [
    { cat: "A", v: 10, w: 1 }, { cat: "A", v: 0, w: 1 },
    { cat: "B", v: 4, w: 9 }, { cat: "B", v: 4, w: 9 }, { cat: "B", v: 4, w: 9 },
    { cat: "C", v: 6, w: 5 }
  ];
  const bars = aggregate => base(rows).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate } });
  const labels = program => program.graphicSpec.objects.xAxisLabels.items.map(item => item.properties.text);
  const sorted = bars("sum").orderCategories({ direction: "descending" });
  assert.deepEqual(labels(sorted), ["B", "A", "C"]);
  for (const aggregate of ["mean", "max"]) {
    const appended = sorted.editPlot({ aggregate });
    const independent = bars(aggregate).orderCategories({ direction: "descending" });
    assert.deepEqual(drawn(appended), drawn(independent), aggregate);
    assert.deepEqual(drawn(bars("sum").editPlot({ aggregate }).orderCategories({ direction: "descending" })), drawn(independent));
  }
  assert.deepEqual(labels(sorted.editPlot({ aggregate: "mean" })), ["C", "A", "B"]);
  // An order that names its statistic keeps it.
  const named = bars("sum").orderCategories({ by: { field: "v", aggregate: "sum" }, direction: "descending" });
  assert.deepEqual(labels(named.editPlot({ aggregate: "mean" })), ["B", "A", "C"]);
  const dots = base(rows).createDotPlot({ id: "d", category: "cat", value: "v", summary: "sum" }).orderCategories({ direction: "descending" });
  const order = program => program.semanticSpec.layers.find(layer => layer.encoding?.y?.categoryOrder)?.encoding.y.categoryOrder;
  assert.deepEqual(order(dots.editEndpointPlot({ summary: "mean" })).by, { field: "v", aggregate: "mean" });
});

test("a dot, lollipop or pie made with value: { field, aggregate } takes a new statistic", () => {
  for (const [make, summary, expected] of [
    [options => base(cells).createDotPlot({ id: "m", category: "cat", ...options }), "sum", { summary: "sum" }],
    [options => base(cells).createLollipopPlot({ id: "m", category: "cat", ...options }), "max", { summary: "max" }],
    [options => base(cells).createPiePlot({ id: "m", category: "cat", ...options }), "count", { aggregate: "count" }]
  ]) {
    const made = make({ value: { field: "v", aggregate: summary === "count" ? "sum" : "mean" } });
    const independent = make(summary === "count" ? expected : { value: "v", ...expected });
    assert.deepEqual(drawn(made.editPlot({ aggregate: summary })), drawn(independent));
    if (summary !== "count") {
      assert.deepEqual(drawn(made.editPlot({ value: { aggregate: summary } })), drawn(independent));
      assert.deepEqual(drawn(made.editEndpointPlot({ summary })), drawn(independent));
    }
  }
});

test("a statistic editPlot is given takes effect or is refused with what the plot draws", () => {
  const bars = () => base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } });
  const quantile = { op: "quantile", probability: 0.9 };
  assert.deepEqual(drawn(bars().editPlot({ aggregate: quantile })),
    drawn(base(cells).createBarPlot({ id: "m", x: "cat", y: { field: "v", aggregate: quantile } })));
  const line = () => base(cells).createLinePlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } });
  assert.deepEqual(drawn(line().editPlot({ aggregate: false })), drawn(base(cells).createLinePlot({ id: "m", x: "cat", y: "v" })));
  const dots = () => base(cells).createDotPlot({ id: "m", category: "cat", value: "v", summary: "sum" });
  assert.deepEqual(drawn(dots().editPlot({ aggregate: false })),
    drawn(base(cells).createDotPlot({ id: "m", category: "cat", value: "v", summary: false })));

  for (const [run, optionPath, value] of [
    [() => bars().editPlot({ aggregate: false }), "aggregate"],
    [() => bars().editPlot({ aggregate: null }), "aggregate"],
    [() => bars().editPlot({ summary: "auto" }), "summary"],
    [() => bars().editPlot({ y: { field: "v", aggregate: false } }), "y.aggregate"],
    [() => dots().editPlot({ aggregate: quantile }), "aggregate"],
    [() => base(cells).createPiePlot({ id: "m", category: "cat", value: "v" }).editPlot({ aggregate: false }), "aggregate"]
  ]) {
    void value;
    const refused = refusal(run);
    assert.equal(refused.reason, "statistic-unsupported", refused.message);
    assert.equal(refused.optionPath, optionPath);
    assert.equal(refused.use, "editPlot");
    assert.ok(refused.candidates.length > 0);
  }
  // The call the refusal names works.
  const named = refusal(() => dots().editPlot({ aggregate: quantile }));
  assert.match(named.message, /editPlot\(\{ aggregate: "mean" \}\)/);
  dots().editPlot({ aggregate: named.candidates[0] });

  // A kind that takes no statistic says so, whatever else the call changes.
  for (const run of [
    () => base(cells).createScatterPlot({ id: "m", x: "v", y: "w" }).editPlot({ value: { field: "v", aggregate: "mean" } }),
    () => base(cells).createScatterPlot({ id: "m", x: "v", y: "w" }).editPlot({ y: { field: "w", aggregate: "mean" } }),
    () => base(cells).createHistogram({ id: "m", field: "v" }).editPlot({ value: { field: "w", aggregate: "mean" } }),
    () => base(observations).createBoxPlot({ id: "m", x: "group", y: "value" }).editPlot({ aggregate: "mean" })
  ]) {
    assert.equal(refusal(run).reason, "no-such-role");
  }
  // A heatmap summarizes its rows first, so a statistic takes effect there.
  assert.deepEqual(drawn(base(cells).createHeatmap({ id: "m", x: "cat", y: "series", color: "v" })
    .editPlot({ value: { field: "w", aggregate: "mean" } })),
  drawn(base(cells).createHeatmap({ id: "m", x: "cat", y: "series", color: { field: "w", aggregate: "mean" } })));
  // Two statistics in one call leave nothing to draw.
  const twice = refusal(() => bars().editPlot({ value: { field: "v", aggregate: "max" }, summary: "sum" }));
  assert.equal(twice.reason, "statistic-stated-twice");
  assert.equal(twice.use, "editPlot");
});

test("editRaincloudPlot and editECDFPlot take every option their create actions take", () => {
  const ecdf = (options = {}) => base(observations).createECDFPlot({ id: "e", field: "value", ...options });
  const stated = { line: { strokeWidth: 4 }, guides: { axes: { x: {}, y: false } } };
  assert.deepEqual(drawn(ecdf().editECDFPlot(stated)), drawn(ecdf(stated)));
  assert.deepEqual(drawn(ecdf().editECDFPlot(stated)), drawn(ecdf().editPlot(stated)));
  const rain = (options = {}) => base(observations).createRaincloudPlot({ id: "rc", category: "group", value: "value", ...options });
  const turned = { guides: { axes: { x: false, y: {} } }, side: "after" };
  assert.deepEqual(drawn(rain().editRaincloudPlot(turned)), drawn(rain(turned)));
  assert.deepEqual(drawn(rain().editRaincloudPlot(turned)), drawn(rain().editPlot(turned)));
});

test("a series put down with color: false is not handed to a later switch", () => {
  const rows = Array.from({ length: 30 }, (_, index) => ({ cat: ["A", "B", "C", "D", "E"][index % 5],
    series: ["u", "w", "x", "y", "z"][Math.floor(index / 6) % 5], v: (index * 7) % 11 }));
  const lines = () => base(rows).createLinePlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" }, color: "series" });
  const appended = () => base(rows).createLinePlot({ id: "m", x: "cat", y: { field: "v", aggregate: "sum" } })
    .encodeColor({ field: "series" });
  for (const to of ["violin", "box"]) {
    for (const make of [lines, appended]) {
      const switched = make().editPlot({ color: false }).switchMark({ to });
      assert.equal(switched.materializationConfigs.plots.m.roles?.series, undefined, to);
      assert.deepEqual(drawn(switched), drawn(make().switchMark({ to, color: false })), to);
    }
  }
});
