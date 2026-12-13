import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// What a chart showed and what an author said stay through a plot's revision
// or its redrawing as another kind, and a request that cannot be kept says so.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const rows = Array.from({ length: 72 }, (_, index) => ({
  country: COUNTRIES[index % 4],
  segment: ["a", "b"][index % 2],
  tier: ["p", "q", "r"][index % 3],
  sales: 10 + (index * 7) % 23,
  units: 1 + (index * 5) % 17
}));

const base = () => chart().createCanvas().createData({ id: "rows", values: rows });
const bars = (extra = {}) => base().createBarPlot({
  id: "main", x: "country", y: { field: "sales", aggregate: "sum" }, ...extra
});
const layer = (program, id = "main") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const legends = program => Object.values(program.guideConfigs.legend ?? {});
const details = run => {
  try { run(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("Expected the call to be refused.");
};

test("axes and grid lines the chart showed are shown for the plot that replaces it", () => {
  const plot = bars({ color: "segment" });
  for (const to of ["point", "dot", "lollipop", "strip", "beeswarm", "violin", "area"]) {
    const switched = plot.switchMark({ to });
    assert.deepEqual(Object.keys(switched.guideConfigs.axis).sort(), ["x", "y"], to);
    assert.deepEqual(Object.keys(switched.guideConfigs.grid), ["horizontal"], to);
  }
  // A kind made without guides of its own keeps the ones the chart had.
  const box = bars().switchMark({ to: "box" });
  assert.deepEqual(Object.keys(box.guideConfigs.axis).sort(), ["x", "y"]);
  assert.deepEqual(Object.keys(box.guideConfigs.grid), ["horizontal"]);
  // A chart that showed none is given none.
  const bare = bars({ guides: false }).switchMark({ to: "box" });
  assert.deepEqual(Object.keys(bare.guideConfigs.axis ?? {}), []);
  assert.deepEqual(Object.keys(bare.guideConfigs.grid ?? {}), []);
});

test("a legend follows the marks it explains under whatever name the new kind draws it", () => {
  const styled = bars({ color: "segment" }).editLegend({ position: "bottom", title: "Group" });
  for (const to of ["point", "dot", "lollipop", "strip", "area", "line", "histogram", "density", "ecdf"]) {
    const [legend] = legends(styled.switchMark({ to }));
    assert.equal(legend?.field, "segment", to);
    assert.equal(legend.position, "bottom", to);
    assert.equal(legend.title, "Group", to);
  }
  // A legend the author took away stays away, also where it would be drawn as a series legend.
  const without = bars({ color: "segment" }).removeLegend();
  for (const to of ["line", "point", "area", "histogram"]) {
    assert.deepEqual(legends(without.switchMark({ to })), [], to);
  }
});

test("the look of the chart's grid lines stays with the lines the new plot draws", () => {
  const amber = bars().editGrid({ horizontal: { color: "#f59e0b" } });
  for (const to of ["box", "point", "histogram", "density", "ecdf", "strip"]) {
    assert.equal(amber.switchMark({ to }).guideConfigs.grid.horizontal.color, "#f59e0b", to);
  }
  // A grid the author removed is not drawn again.
  for (const to of ["box", "point", "histogram"]) {
    assert.deepEqual(Object.keys(bars().removeGrid().switchMark({ to }).guideConfigs.grid ?? {}), [], to);
  }
});

test("a series is handed to every kind that can draw one, by that kind's own options", () => {
  const plot = bars({ color: "segment" });
  for (const to of ["line", "area", "point", "dot", "lollipop", "strip", "beeswarm", "box", "violin", "histogram", "density", "ecdf"]) {
    const switched = plot.switchMark({ to });
    assert.equal(layer(switched).encoding.color?.field, "segment", to);
    assert.equal(legends(switched)[0]?.field, "segment", to);
  }
  // A heatmap lays the series along its second axis.
  assert.equal(layer(plot.switchMark({ to: "heatmap" })).encoding.y.field, "segment");
});

test("a kind that cannot draw the series refuses by name and takes the plot without it when told to", () => {
  const plot = bars({ color: "segment" });
  for (const to of ["gradient", "raincloud", "pie", "rose", "radialBar"]) {
    const refused = details(() => plot.switchMark({ to }));
    assert.equal(refused.reason, "series-not-kept", to);
    assert.equal(refused.use, "switchMark", to);
    assert.equal(refused.field, "segment", to);
    assert.match(refused.message, /color: false/, to);
    const plain = plot.switchMark({ to, color: false });
    assert.deepEqual(legends(plain).filter(legend => legend.field === "segment"), [], to);
  }
  // A box or violin plot stands its series side by side, however many values it has.
  for (const to of ["box", "violin"]) {
    const three = bars({ color: "tier" }).switchMark({ to });
    assert.equal(layer(three).encoding.xOffset?.field, "tier", to);
  }
  // A series bound after the plot was made is a series all the same.
  const bound = bars().encodeColor({ target: "main", field: "segment" });
  assert.equal(details(() => bound.switchMark({ to: "gradient" })).reason, "series-not-kept");
  assert.equal(layer(bound.switchMark({ to: "gradient", color: false })).encoding.color, undefined);
  assert.equal(layer(bound.switchMark({ to: "box" })).encoding.xOffset?.field, "segment");
});

test("a plot without a category axis separates its marks by the category and gives it back", () => {
  const plot = bars();
  for (const to of ["histogram", "density", "ecdf"]) {
    const switched = plot.switchMark({ to });
    assert.equal(layer(switched).encoding.color?.field, "country", to);
    assert.equal(legends(switched)[0]?.field, "country", to);
    const back = switched.switchMark({ to: "bar" });
    assert.equal(layer(back).encoding.x.field, "country", to);
    assert.equal(layer(back).encoding.y.aggregate, "sum", to);
    assert.equal(layer(back).encoding.color, undefined, to);
    assert.deepEqual(legends(back), [], to);
    assert.equal(layer(plot.switchMark({ to, color: false })).encoding.color, undefined, to);
  }
});

test("color: false puts a plot's series down on editPlot", () => {
  const plain = bars({ color: "segment" }).editPlot({ color: false });
  assert.equal(layer(plain).encoding.color, undefined);
  assert.deepEqual(legends(plain), []);
  assert.equal(layer(plain.switchMark({ to: "line" })).encoding.color, undefined);
});

test("switchMark reads the words every kind understands and a position named alone", () => {
  const plot = bars();
  assert.equal(layer(plot.switchMark({ to: "line", aggregate: "mean" })).encoding.y.aggregate, "mean");
  assert.equal(layer(plot.switchMark({ to: "pie", aggregate: "sum" }).switchMark({ to: "bar", aggregate: "mean" }))
    .encoding.y.aggregate, "mean");
  assert.equal(layer(plot.switchMark({ to: "line", value: "units" })).encoding.y.field, "units");
  assert.equal(layer(plot.switchMark({ to: "line", category: "segment" })).encoding.x.field, "segment");
  // A histogram has no category: the one named beside the switch is it, in either spelling.
  const histogram = base().createHistogram({ id: "main", field: "sales" });
  assert.equal(details(() => histogram.switchMark({ to: "bar" })).reason, "role-missing");
  for (const named of [{ x: "country" }, { category: "country" }]) {
    const bar = histogram.switchMark({ to: "bar", ...named });
    assert.equal(layer(bar).encoding.x.field, "country");
    assert.equal(layer(bar).encoding.y.field, "sales");
  }
});

test("the words given for an axis title are the title on every axis action", () => {
  const title = (program, channel) => program.semanticSpec.guides.axis[channel].title;
  assert.equal(title(bars().editXAxis({ title: "Country" }), "x"), "Country");
  assert.equal(title(bars().editYAxis({ title: "Revenue" }), "y"), "Revenue");
  assert.equal(title(bars({ guides: false }).createAxes({ x: { title: "Country" } }), "x"), "Country");
  assert.equal(title(bars({ guides: false }).createXAxis({ title: "Country" }), "x"), "Country");
  assert.equal(title(bars({ guides: { axes: { y: { title: "Revenue" } } } }), "y"), "Revenue");
  assert.equal(title(bars({ guides: false }).createGuides({ axes: { y: { title: "Revenue" } } }), "y"), "Revenue");
  const rose = base().createRosePlot({ id: "rose", category: "country", value: { field: "sales", aggregate: "sum" } });
  assert.equal(title(rose.editRadialAxis({ title: "Revenue" }), "radius"), "Revenue");
  // The words stay through a later revision of what the axis shows.
  assert.equal(title(bars().editYAxis({ title: "Revenue" }).editPlot({ aggregate: "mean" }), "y"), "Revenue");
});

test("an axis that is not there is made where an edit says it stands", () => {
  const right = bars({ guides: false }).editYAxis({ position: "right" });
  assert.equal(right.guideConfigs.axis.y.line.position, "right");
  assert.equal(right.guideConfigs.axis.x, undefined);
});

test("box and gradient plots read a bare field name and the type its values have", () => {
  const box = base().createBoxPlot({ id: "box", x: "country", y: "sales" });
  assert.equal(layer(box, "box").encoding.x.field, "country");
  const sideways = base().createBoxPlot({ id: "box", x: "sales", y: "country" });
  assert.equal(sideways.markConfigs.box.boxPlot.orientation, "horizontal");
  assert.equal(layer(base().createGradientPlot({ id: "gradient", x: "country", y: "sales" }), "gradient").encoding.x.field, "country");
  assert.equal(layer(box, "box").encoding.y.title, "sales");
  assert.equal(layer(box.editBoxPlot({ y: "units" }), "box").encoding.y.title, "units");
  assert.equal(box.editBoxPlot({ x: "sales", y: "country" }).markConfigs.box.boxPlot.orientation, "horizontal");
});

test("the Raincloud editor is the shared revision: what was authored on the chart comes through", () => {
  const cloud = base().createRaincloudPlot({ id: "cloud", category: "country", value: "sales" });
  const scale = layer(cloud, cloud.markConfigs.cloudCloud ? "cloudCloud" : cloud.semanticSpec.layers[0].id).encoding.y.scale;
  const authored = cloud.removeGrid().editScale({ id: scale, domain: [0, 60] });
  const revised = authored.editRaincloudPlot({ target: "cloud", side: "after" });
  assert.deepEqual(Object.keys(revised.guideConfigs.grid ?? {}), []);
  assert.deepEqual(revised.semanticSpec.scales.find(candidate => candidate.id === scale).domain, [0, 60]);
  assert.equal(revised.trace.children.at(-1).op, "editRaincloudPlot");
});

test("a mark drawn against a plot's scale follows the scale through a turn and a change of kind", () => {
  const positions = (program, id) => Object.fromEntries(Object.entries(layer(program, id).encoding)
    .filter(([channel]) => /^[xy]2?$/.test(channel)).map(([channel, encoding]) => [channel, encoding.datum]));
  const scaleOn = (program, id, channel) => layer(program, id).encoding[channel].scale;
  const line = bars().createReferenceLine({ id: "target", y: 100 });
  const band = bars().createReferenceBand({ id: "range", y: [50, 100] });

  // Turned, the value axis is x: so are the line and the band, and they turn back.
  const turned = line.editPlot({ orientation: "horizontal" });
  assert.deepEqual(positions(turned, "target"), { x: 100 });
  assert.equal(scaleOn(turned, "target", "x"), layer(turned).encoding.x.scale);
  assert.deepEqual(positions(turned.editPlot({ orientation: "vertical" }), "target"), { y: 100 });
  assert.deepEqual(positions(band.editPlot({ orientation: "horizontal" }), "range"), { x: 50, x2: 100 });

  // A kind that names its scales differently is followed by the scale's successor.
  for (const to of ["lollipop", "dot"]) {
    const switched = line.switchMark({ to });
    assert.deepEqual(positions(switched, "target"), { y: 100 }, to);
    assert.equal(scaleOn(switched, "target", "y"), layer(switched).encoding.y.scale, to);
    assert.equal(switched.semanticSpec.scales.some(scale => scale.id === "y"), false, to);
  }
  // A histogram measures the value along x, on a binned scale that reaches the line.
  const histogram = line.switchMark({ to: "histogram" });
  assert.deepEqual(positions(histogram, "target"), { x: 100 });
  assert.equal(histogram.resolvedScales[scaleOn(histogram, "target", "x")].domain[1], 100);

  // A plot without an axis for the value says which mark cannot follow.
  for (const reference of [line, band, bars().createStatisticalReference({ id: "average", source: "main", axis: "y" })]) {
    const refused = details(() => reference.switchMark({ to: "pie" }));
    assert.equal(refused.reason, "reference-not-kept");
    assert.equal(refused.use, "removeMark");
  }
  const average = bars().createStatisticalReference({ id: "average", source: "main", axis: "y" });
  assert.equal(scaleOn(average.switchMark({ to: "lollipop" }), "average", "y"),
    layer(average.switchMark({ to: "lollipop" })).encoding.y.scale);
  assert.notEqual(layer(average.editPlot({ orientation: "horizontal" }), "average").encoding.x, undefined);
});

test("a reference line or band is drawn against the measured axis of a histogram", () => {
  const histogram = base().createHistogram({ id: "main", field: "sales" });
  const inside = histogram.createReferenceLine({ id: "target", x: 20 });
  assert.equal(layer(inside, "target").encoding.x.datum, 20);
  assert.deepEqual(inside.resolvedScales.x.domain, histogram.resolvedScales.x.domain);
  assert.equal(inside.graphicSpec.objects.main.items.length, histogram.graphicSpec.objects.main.items.length);
  // The axis reaches a line drawn past the bins; the bins stay as they were.
  const beyond = histogram.createReferenceLine({ id: "target", x: 60 });
  assert.equal(beyond.resolvedScales.x.domain[1], 60);
  assert.equal(beyond.graphicSpec.objects.main.items.length, histogram.graphicSpec.objects.main.items.length);
  assert.notEqual(histogram.createReferenceBand({ id: "range", x: [15, 20] }).graphicSpec.objects.range, undefined);
});
