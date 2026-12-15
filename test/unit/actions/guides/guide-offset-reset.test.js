import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";

// Every guide offset an author can set is a minimum the layout may exceed, and
// one word gives it back: "auto". Setting an offset and then saying "auto"
// leaves the chart drawn as it was before either.

const values = Array.from({ length: 24 }, (_, i) => ({
  x: i % 4, y: (i * 7) % 5 + 1, v: i + 1, c: "abc"[i % 3], f: "uvw"[i % 3]
}));
const scatter = () => chart().createCanvas().createData({ id: "d", values })
  .createScatterPlot({ id: "m", x: "x", y: "y", color: "c", size: "v" });
const polar = () => chart().createCanvas().createData({ id: "d", values })
  .createPolarScatterPlot({ id: "m", theta: "x", radius: "y" });
const titled = () => scatter().createTitle({ text: "T" });
const faceted = () => chart().createCanvas().createData({ id: "d", values })
  .createScatterPlot({ id: "m", x: "x", y: "y" }).facet({ field: "f" });

// Row identities (and a path's topology digest of them) are made per program;
// what is drawn is compared without them.
const drawn = program => JSON.parse(JSON.stringify(program.graphicSpec)
  .replace(/:[0-9a-f]{64}/gu, "").replace(/"topology":"[0-9a-f]{64}"/gu, '"topology":""').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gu, ""));

const CASES = [
  ["x-axis title offset", scatter, p => p.editXAxisTitle({ offset: 70 }), p => p.editXAxisTitle({ offset: "auto" })],
  ["y-axis title offset", scatter, p => p.editYAxisTitle({ offset: 20 }), p => p.editYAxisTitle({ offset: "auto" })],
  ["x-axis title measured from its labels", scatter, p => p.editXAxisTitle({ offset: { from: "labels", gap: 20 } }), p => p.editXAxisTitle({ offset: "auto" })],
  ["x-axis title alongOffset", scatter, p => p.editXAxisTitle({ alongOffset: 30 }), p => p.editXAxisTitle({ alongOffset: "auto" })],
  ["x-axis title through editXAxis", scatter, p => p.editXAxis({ title: { offset: 70 } }), p => p.editXAxis({ title: { offset: "auto" } })],
  ["x-axis labels offset", scatter, p => p.editXAxisLabels({ offset: 30 }), p => p.editXAxisLabels({ offset: "auto" })],
  ["y-axis labels offset", scatter, p => p.editYAxisLabels({ offset: 30 }), p => p.editYAxisLabels({ offset: "auto" })],
  ["x-axis labels alongOffset", scatter, p => p.editXAxisLabels({ alongOffset: 9 }), p => p.editXAxisLabels({ alongOffset: "auto" })],
  ["x-axis labels through editXAxis", scatter, p => p.editXAxis({ labels: { offset: 30 } }), p => p.editXAxis({ labels: { offset: "auto" } })],
  ["x-axis ticks alongOffset", scatter, p => p.editXAxisTicks({ alongOffset: 9 }), p => p.editXAxisTicks({ alongOffset: "auto" })],
  ["x-axis frame offset", scatter, p => p.editXAxis({ offset: 12 }), p => p.editXAxis({ offset: "auto" })],
  ["legend offset", scatter, p => p.editLegend({ offset: 40 }), p => p.editLegend({ offset: "auto" })],
  ["one legend block's offset", scatter, p => p.editLegend({ channel: "color", offset: 40 }), p => p.editLegend({ channel: "color", offset: "auto" })],
  ["chart title offset", titled, p => p.editTitle({ offset: 14 }), p => p.editTitle({ offset: "auto" })],
  ["chart title alongOffset", titled, p => p.editTitle({ alongOffset: 14 }), p => p.editTitle({ alongOffset: "auto" })],
  ["polar theta-axis labels offset", polar, p => p.editThetaAxisLabels({ offset: 20 }), p => p.editThetaAxisLabels({ offset: "auto" })],
  ["polar radius-axis labels offset", polar, p => p.editRadialAxisLabels({ offset: 20 }), p => p.editRadialAxisLabels({ offset: "auto" })],
  ["facet header offset", faceted, p => p.editFacetHeaders({ offset: 30 }), p => p.editFacetHeaders({ offset: "auto" })]
];

for (const [label, base, set, reset] of CASES) {
  test(`"auto" gives the ${label} back to the layout`, () => {
    const before = base(), moved = set(before), back = reset(moved);
    assert.notDeepEqual(drawn(moved), drawn(before), "the offset moves the guide");
    assert.deepEqual(drawn(back), drawn(before), "auto draws the chart as before the offset");
    // Said of an offset nobody set, it changes nothing that is drawn.
    assert.deepEqual(drawn(reset(before)), drawn(before));
    // The request is kept as written.
    assert.match(JSON.stringify(back.trace.children.at(-1).args), /"auto"/);
  });
}

test("an axis-title offset given back is measured from its labels again", () => {
  const before = scatter();
  const back = before.editXAxisTitle({ offset: 20 }).editXAxisTitle({ offset: "auto" });
  assert.equal(back.guideConfigs.axis.x.title.inferredOffset, true);
  assert.deepEqual(back.guideConfigs.axis.x.title, before.guideConfigs.axis.x.title);
  const enlarged = back.editXAxisLabels({ fontSize: 30 });
  assert.deepEqual(drawn(enlarged), drawn(before.editXAxisLabels({ fontSize: 30 })));
});

test("an authored axis-title offset is a minimum: enlarged labels move the title out", () => {
  for (const [title, labels, graphic, side, outward] of [
    ["editXAxisTitle", "editXAxisLabels", "xAxis", "y", 1], ["editYAxisTitle", "editYAxisLabels", "yAxis", "x", -1]
  ]) {
    const placed = scatter()[title]({ offset: 20 });
    const authored = placed[labels]({ fontSize: 40 });
    const at = program => program.graphicSpec.objects[`${graphic}Title`].properties[side];
    assert.equal(authored.guideConfigs.axis[side === "y" ? "x" : "y"].title.offset, 20, "the request is kept");
    assert.ok((at(authored) - at(placed)) * outward > 0, `${title} moves out of the way of its labels: ${at(placed)} → ${at(authored)}`);
    // The same chart whichever is said first.
    assert.deepEqual(drawn(scatter()[labels]({ fontSize: 40 })[title]({ offset: 20 })), drawn(authored));
  }
});

test("an authored legend offset is a minimum for one block and for a group of blocks alike", () => {
  const sized = layout => chart()
    .createCanvas({ width: 640, height: 480, margin: { top: 30, right: 200, bottom: 180, left: 60 }, ...(layout ? { layout } : {}) })
    .createData({ id: "d", values })
    .createScatterPlot({ id: "m", x: "x", y: "y", color: "c", size: "v" }).editLegend({ position: "bottom" });
  // Every offset short of the axis lane draws the group where the lane ends,
  // which is also where a single block stands; none is refused.
  const short = [0, 4, 12, 40].map(offset => drawn(sized().editLegend({ offset })));
  for (const each of short) assert.deepEqual(each, short[0]);
  // An offset past the lane is kept as written.
  const far = drawn(sized().editLegend({ offset: 120 }));
  assert.notDeepEqual(far, short[0]);
  assert.notDeepEqual(far, drawn(sized().editLegend({ offset: 90 })));
  // Strict layout keeps the refusal for an offset inside the lane.
  assert.throws(() => sized("strict").editLegend({ offset: 12 }), /overlap; guides require more margin space/u);
});

test("a title measured from its labels stays when the labels are removed, and is measured from them again when they return", () => {
  const bars = chart().createCanvas().createData({ id: "d", values })
    .createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
  const relative = bars.editXAxisTitle({ text: "Quarter", offset: { from: "labels", gap: 6 } });
  const titleY = program => program.graphicSpec.objects.xAxisTitle.properties.y;
  const plotBottom = program => program.graphicSpec.objects.xAxisLine.properties.y1 ?? program.graphicSpec.objects.xAxisLine.items?.[0]?.properties.y1;
  const without = relative.editXAxis({ labels: false });
  assert.equal(without.graphicSpec.objects.xAxisLabels, undefined);
  assert.deepEqual(without.guideConfigs.axis.x.title.offset, { from: "labels", gap: 6 }, "the request is kept");
  assert.ok(titleY(without) < titleY(relative), "the title moves in to the axis");
  const ticks = without.guideConfigs.axis.x.ticks.length;
  const noTicks = relative.editXAxis({ ticksAndLabels: false });
  assert.equal(titleY(without) - titleY(noTicks), ticks, "it is measured from the end of the ticks, or the line without them");
  assert.ok(plotBottom(without) === undefined || titleY(without) > plotBottom(without));
  const back = without.editXAxis({ labels: {} });
  assert.equal(titleY(back), titleY(relative));
  assert.deepEqual(back.graphicSpec.objects.xAxisLabels.items.map(item => item.properties), relative.graphicSpec.objects.xAxisLabels.items.map(item => item.properties));
  // The same title when the labels were removed first.
  assert.equal(titleY(bars.editXAxis({ labels: false }).editXAxisTitle({ text: "Quarter", offset: { from: "labels", gap: 6 } })), titleY(without));
});

test("a wrap stated without a width wraps each label at the room its band gives it", () => {
  const long = [{ c: "North America and Caribbean", v: 3 }, { c: "Europe and Central Asia", v: 5 },
    { c: "Sub-Saharan Africa", v: 4 }, { c: "East Asia and Pacific", v: 6 }];
  const bars = canvas => chart().createCanvas(canvas).createData({ id: "d", values: long })
    .createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
  const lines = program => program.graphicSpec.objects.xAxisLabels.items.map(item => item.properties.text);
  const wrapped = bars({}).editXAxisLabels({ wrap: "word" });
  assert.equal(wrapped.guideConfigs.axis.x.labels.wrap, "word");
  assert.equal(wrapped.guideConfigs.axis.x.labels.maxWidth, undefined, "no width is invented for the author");
  assert.ok(lines(wrapped).includes("Caribbean") && !lines(wrapped).includes("North America and Caribbean"));
  // On a Canvas wide enough for each label in its band nothing is broken.
  assert.ok(lines(bars({ width: 1400 }).editXAxisLabels({ wrap: "word" })).includes("North America and Caribbean"));
  // By character, a label breaks inside a word where its band ends.
  assert.ok(lines(bars({}).editXAxisLabels({ wrap: "character" })).some(text => /^[a-z]/u.test(text)));
  assert.deepEqual(drawn(wrapped.editXAxisLabels({ maxWidth: false })), drawn(bars({})));
  assert.throws(() => bars({}).editXAxisLabels({ lineHeight: 20 }), /lineHeight requires wrap or maxWidth/);
});

test("\"auto\" in a plot's own axis guides draws every guide offset at its default", () => {
  const plain = { x: { title: { text: "X" } }, y: {} };
  const reset = {
    x: { offset: "auto", title: { text: "X", offset: "auto", alongOffset: "auto" },
      ticksAndLabels: { ticks: { alongOffset: "auto" }, labels: { offset: "auto", alongOffset: "auto" } } },
    y: { offset: "auto" }
  };
  for (const [action, roles] of [
    ["createScatterPlot", { x: "x", y: "y" }], ["createBarPlot", { x: "c", y: "v" }],
    ["createLinePlot", { x: "x", y: "y" }], ["createBoxPlot", { category: "c", value: "v" }],
    ["createHistogram", { x: "v" }], ["createAreaPlot", { x: "x", y: "y" }]
  ]) {
    const create = axes => chart().createCanvas().createData({ id: "d", values })[action]({ id: "m", ...roles, guides: { axes } });
    const back = create(reset);
    assert.deepEqual(drawn(back), drawn(create(plain)), action);
    assert.match(JSON.stringify(back.trace.children.at(-1).args), /"auto"/u, `${action} keeps the request as written`);
  }
});

test("\"auto\" in a polar plot's own axis guides draws the label offsets at their default", () => {
  for (const [action, roles] of [
    ["createPolarScatterPlot", { theta: "x", radius: "y" }], ["createRosePlot", { category: "c", value: "v" }]
  ]) {
    const create = labels => chart().createCanvas().createData({ id: "d", values })[action]({ id: "m", ...roles,
      guides: { axes: { theta: { ticksAndLabels: { labels } }, radius: { ticksAndLabels: { labels } } } } });
    assert.deepEqual(drawn(create({ offset: "auto" })), drawn(create({})), action);
    assert.notDeepEqual(drawn(create({ offset: 30 })), drawn(create({})), `${action} an offset moves the labels`);
  }
});
