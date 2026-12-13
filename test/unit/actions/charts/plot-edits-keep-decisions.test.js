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
