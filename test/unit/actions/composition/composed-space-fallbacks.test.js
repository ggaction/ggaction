import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat, vconcat } from "../../../../src/index.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { resolveTextBounds } from "../../../../src/core/textMetrics.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";
import { assertClose } from "../../../support/numeric-assertions.js";

const points = Array.from({ length: 40 }, (_, index) => ({
  x: index, y: (index * 7) % 11, g: ["a", "b", "c"][index % 3], panel: `Panel ${index % 4}`
}));
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"].map((month, index) => ({ month, value: index + 1 }));
const size = program => program.graphicSpec.objects.canvas.properties;
const overlap = (a, b) => a.left < b.right - 1e-7 && a.right > b.left + 1e-7 && a.top < b.bottom - 1e-7 && a.bottom > b.top + 1e-7;
const line = (canvas, legend) => chart().createCanvas(canvas).createData({ values: points })
  .createLinePlot({ x: "x", y: "y", color: "g", ...(legend === undefined ? {} : { guides: { legend } }) });
const scatter = canvas => chart().createCanvas({ width: 640, height: 400, ...canvas }).createData({ values: points })
  .createScatterPlot({ x: "x", y: "y" });

function textBounds(program) {
  const bounds = [];
  for (const [id, object] of Object.entries(program.graphicSpec.objects)) {
    if (object.type === "text" && object.properties?.text !== "") bounds.push(resolveConcreteGraphicBounds(program.graphicSpec, id));
    for (const item of object.items ?? []) {
      if (item.type === "text" && item.properties.text !== "") bounds.push(resolveConcreteGraphicBounds(program.graphicSpec, item.id));
    }
  }
  return bounds.filter(Boolean);
}

function assertTextInside(program) {
  const { width, height } = size(program);
  for (const bounds of textBounds(program)) {
    assert.ok(bounds.left >= -1e-6 && bounds.top >= -1e-6 && bounds.right <= width + 1e-6 && bounds.bottom <= height + 1e-6,
      `text leaves the ${width}×${height} Canvas: ${JSON.stringify(bounds)}`);
  }
}

test("a composed Canvas has whole pixels a side, never fewer than its content needs", () => {
  const small = { width: 320, height: 240 };
  const composed = [
    hconcat({ programs: [line(small), line(small)], legends: "collect" }),
    vconcat({ programs: [line(small), scatter({ width: 240, height: 180 })], align: "plot" }),
    scatter().facet({ field: "panel", spacing: "content", gap: 0 })
  ];
  for (const program of composed) {
    const { width, height } = size(program);
    assert.ok(Number.isInteger(width) && Number.isInteger(height), `${width}×${height}`);
    assertTextInside(program);
    assert.match(renderToSVG(program), new RegExp(`width="${width}" height="${height}"`));
  }
});

test("collected legends from the same plot corner line up along the composition", () => {
  const corner = position => line({ width: 320, height: 240 }, { position });
  for (const [compose, position, axis] of [[hconcat, "top-left", "x"], [hconcat, "bottom-right", "x"],
    [vconcat, "top-left", "y"], [vconcat, "bottom-right", "y"]]) {
    const program = compose({ programs: [corner(position), corner(position), corner(position)], legends: "collect" });
    const frames = Object.entries(program.graphicSpec.objects)
      .filter(([id, object]) => object.type === "canvas" && id !== "canvas" && id.endsWith("legend"))
      .map(([, object]) => object.properties)
      .map(frame => ({ left: frame.x, right: frame.x + frame.width, top: frame.y, bottom: frame.y + frame.height }));
    assert.equal(frames.length, 3);
    frames.forEach((frame, index) => frames.slice(0, index).forEach(other =>
      assert.ok(!overlap(frame, other), `${position} legends overlap in ${compose.name}`)));
    // They step away from their corner along the direction the charts are placed in.
    const starts = frames.map(frame => axis === "x" ? frame.left : frame.top);
    const forward = axis === "x" ? position.endsWith("left") : position.startsWith("top");
    assert.deepEqual(starts, [...starts].sort((a, b) => forward ? a - b : b - a));
    const cross = frames.map(frame => axis === "x" ? frame.top : frame.left);
    assert.ok(cross.every(value => Math.abs(value - cross[0]) < 1e-6));
    assertTextInside(program);
  }
});

test("a title beside a composition wraps to the side it runs along", () => {
  const small = () => scatter({ width: 240, height: 180 });
  const text = "Quarterly performance overview across regions";
  for (const position of ["left", "right"]) {
    const composed = hconcat({ programs: [small(), small()] }).createTitle({ text, position });
    const title = composed.graphicSpec.objects.chartTitle;
    assert.ok(title.items.length > 1, "the title keeps one line");
    assertTextInside(composed);
    const faceted = scatter().facet({ field: "panel", columns: 2 }).createTitle({ text: `${text} ${text}`, position });
    assert.ok(faceted.graphicSpec.objects.chartTitle.items.length > 1);
    assertTextInside(faceted);
  }
  // A title with room on its side stays whole.
  const tall = hconcat({ programs: [scatter(), scatter()] }).createTitle({ text: "Overview", position: "left" });
  assert.equal(tall.graphicSpec.objects.chartTitle.items, undefined);
});

test("charts aligned by plot inside a composition keep the label fallback of a default Canvas", () => {
  const bar = () => chart().createCanvas({ width: 320, height: 240 }).createData({ values: months })
    .createBarPlot({ x: "month", y: "value" });
  for (const compose of [hconcat, vconcat]) {
    const program = compose({ programs: [bar(), line({ width: 640, height: 400 })], align: "plot" });
    const { width, height } = size(program);
    assert.ok(Number.isInteger(width) && Number.isInteger(height));
    assertTextInside(program);
  }
  // The alignment draws the bar chart around an exact plot extent. There its
  // twelve month names turn or thin instead of refusing, and the Canvas that
  // grows around the plot has whole pixels a side.
  const exact = chart().createCanvas({ plot: { width: 200, height: 120 } }).createData({ values: months })
    .createBarPlot({ x: "month", y: "value" });
  assert.ok(["rotate", "skip", "wrap"].includes(exact.guideConfigs.axis.x.labels.responsiveResult.stage));
  assert.ok(Number.isInteger(size(exact).width) && Number.isInteger(size(exact).height));
  const plot = exact.materializationConfigs.canvas.margin;
  assert.equal(size(exact).width - plot.left - plot.right, 200);
  assert.equal(size(exact).height - plot.top - plot.bottom, 120);
  assertTextInside(exact);
  // The same chart on a strict Canvas keeps its labels as written and refuses.
  const strict = chart().createCanvas({ plot: { width: 200, height: 120 }, layout: "strict" }).createData({ values: months });
  assert.throws(() => strict.createBarPlot({ x: "month", y: "value" }), /x-axis labels overlap each other/);
});

test("a plot-spaced facet parts its plots by what stands between them", () => {
  for (const options of [{ columns: 2 }, {}]) {
    const program = scatter().facet({ field: "panel", spacing: "plot", ...options });
    assert.equal(program.compositionSpec.gap, 16, "the authored gap stays the intent");
    assertTextInside(program);
    const plots = Object.keys(program.graphicSpec.objects).filter(id => id.endsWith("_plot-background"))
      .map(id => resolveConcreteGraphicBounds(program.graphicSpec, id));
    assert.equal(plots.length, 4);
    plots.forEach((plot, index) => plots.slice(0, index).forEach(other => assert.ok(!overlap(plot, other))));
    for (const bounds of textBounds(program)) {
      assert.ok(plots.filter(plot => overlap(plot, bounds)).length <= 1);
    }
  }
  // An authored gap that already holds them is kept as written.
  const wide = scatter().facet({ field: "panel", spacing: "plot", gap: 120 });
  const lefts = Object.keys(wide.graphicSpec.objects).filter(id => id.endsWith("_plot-background"))
    .map(id => resolveConcreteGraphicBounds(wide.graphicSpec, id)).sort((a, b) => a.left - b.left);
  assert.equal(wide.compositionSpec.gap, 120);
  lefts.slice(1).forEach((plot, index) => assertClose(plot.left - lefts[index].right, 120, { tolerance: 1e-6 }));
  // A unit that asked for exact layout keeps the gap as written and refuses.
  assert.throws(() => scatter({ layout: "strict" }).facet({ field: "panel", columns: 2, spacing: "plot" }),
    /Plot spacing gap is too small/);
});

test("a facet header its unit's top margin cannot hold gets a lane above the unit", () => {
  const headers = program => program.graphicSpec.objects[`${program.compositionSpec.id}-headers`].items
    .filter(item => item.properties.text !== "").map(item => resolveTextBounds(item.properties));
  const plots = program => Object.entries(program.graphicSpec.objects).filter(([id]) => id.endsWith("_canvas"))
    .map(([, cell], index) => {
      const margin = program.children[program.compositionSpec.children[index]].materializationConfigs.canvas.margin;
      const { x, y, width, height } = cell.properties;
      return { left: x + margin.left, right: x + width - margin.right, top: y + margin.top, bottom: y + height - margin.bottom };
    });
  // The Canvas is the whole figure: two 640 by 400 cells and one gap each way.
  const figure = { width: 2 * 640 + 16, height: 2 * 400 + 16 };
  const large = scatter(figure).facet({ field: "panel", columns: 2, headers: { fontSize: 30 } });
  const edited = scatter(figure).facet({ field: "panel", columns: 2 }).editFacetHeaders({ fontSize: 30 });
  assert.deepEqual(size(edited), size(large));
  for (const program of [large, edited]) {
    const { width, height } = size(program);
    for (const header of headers(program)) {
      assert.ok(header.top >= 0 && header.left >= 0 && header.right <= width && header.bottom <= height);
      assert.ok(plots(program).every(plot => !overlap(header, plot)), "a header covers a plot");
    }
    // The cells keep their width and the margins their author gave; the lane
    // is taken from their height, so the figure keeps its size.
    const unit = Object.values(program.children)[0];
    assert.deepEqual(size(unit).width, 640);
    assert.ok(size(unit).height < 400);
    assert.deepEqual(unit.materializationConfigs.canvas.margin.top, 30);
    assert.deepEqual([width, height], [figure.width, figure.height]);
  }
  // A header the margin holds stands where it always did, with no lane.
  const plain = scatter(figure).facet({ field: "panel", columns: 2 });
  assert.equal(size(plain).height, 2 * 400 + 16);
  assert.equal(size(Object.values(plain.children)[0]).height, 400);
  // A strict unit keeps its header where it was written and refuses.
  assert.throws(() => scatter({ layout: "strict" }).facet({ field: "panel", columns: 2, headers: { fontSize: 30 } }),
    /Facet headers require sufficient non-overlapping space above every child plot/);
  // A cell whose header is blanked draws none and shares the lane of its row.
  const blank = chart().createCanvas({ width: 320, height: 240 })
    .createData({ values: [{ x: 1, y: 2, panel: "Blank" }, { x: 2, y: 1, panel: "Named" }, { x: 3, y: 3, panel: "Blank" }] })
    .createScatterPlot({ x: "x", y: "y" })
    .facet({ field: "panel", headers: { fontSize: 30, labelMap: [{ value: "Blank", label: "" }] } });
  assert.equal(headers(blank).length, 1);
  assert.ok(plots(blank).every(plot => !overlap(headers(blank)[0], plot)));
  assert.equal(new Set(plots(blank).map(plot => plot.top)).size, 1);
});

const headerBounds = program => program.graphicSpec.objects[`${program.compositionSpec.id}-headers`].items
  .filter(item => item.properties.text !== "")
  .map(item => ({ text: item.properties.text, ...resolveTextBounds(item.properties, program.materializationConfigs.textMetrics) }));
const named = Array.from({ length: 40 }, (_, index) => ({
  x: index, y: (index * 7) % 11, panel: `${["Northern", "Southern"][index % 2]} region of the survey`
}));
const turned = { role: "column", side: "left", rotation: { value: -90, unit: "degrees" } };

test("a turned header beside its panel wraps to the panel before the facet is refused", () => {
  // The Canvas is the whole figure: two 240 by 180 panels side by side.
  const unit = (canvas, values = named) => chart().createCanvas({ width: 496, height: 180, ...canvas })
    .createData({ values }).createScatterPlot({ x: "x", y: "y" });
  const plotHeight = 180 - 30 - 60;
  for (const program of [
    unit().facet({ field: "panel" }).editFacetHeaders(turned),
    unit().facet({ field: "panel", headers: { column: { side: "left", rotation: -Math.PI / 2 } } }),
    unit().facet({ field: "panel", spacing: "plot", gap: 10 }).editFacetHeaders(turned)
  ]) {
    const headers = headerBounds(program);
    assert.equal(headers.length, 2);
    for (const header of headers) {
      assert.match(header.text, /\n/, "the name is longer than the panel is tall, so it takes a second line");
      assert.equal(header.text.replaceAll("\n", " "), named.find(row => header.text.startsWith(row.panel.slice(0, 8))).panel);
      assert.ok(header.bottom - header.top <= plotHeight + 1e-6);
      assert.ok(header.left >= 0 && header.top >= 0 && header.right <= size(program).width && header.bottom <= size(program).height);
    }
    assert.equal(Object.values(program.children)[0].graphicSpec.objects.canvas.properties.height, 180, "the panels keep their size");
    assert.ok(renderToSVG(program).includes("<svg"));
  }
  // A name the panel holds is drawn as written, on one line.
  const short = unit({}, named.map(row => ({ ...row, panel: row.panel.slice(0, 5) }))).facet({ field: "panel" }).editFacetHeaders(turned);
  for (const header of headerBounds(short)) assert.doesNotMatch(header.text, /\n/);
  // A unit that asked for exact layout keeps the header as written and refuses.
  const strict = unit({ layout: "strict" }).facet({ field: "panel" });
  assert.throws(() => strict.editFacetHeaders(turned), /Facet role headers require sufficient non-overlapping reserved space\./);
});

test("a facet header offset is the least the header stands off: an axis title in its lane sends it out", () => {
  const regions = Array.from({ length: 24 }, (_, index) => ({ x: index, y: (index * 5) % 9, region: index % 2 === 0 ? "North" : "South" }));
  // The Canvas is the whole figure: two 215 by 110 panels in one column.
  const facet = (canvas, gap = 25) => chart().createCanvas({ width: 262, height: 260, margin: { left: 80, top: 20, right: 15, bottom: 30 }, ...canvas })
    .createData({ values: regions }).createScatterPlot({ x: "x", y: "y", guides: { axes: { y: { title: false } } } })
    .facet({ field: "region", columns: 1, headers: { fontSize: 12, column: { side: "left", offset: 35, rotation: -Math.PI / 2 } } })
    .editCompositionLayout({ spacing: "plot", gap })
    .editFacetHeaders({ role: "column", title: { text: "Region", offset: 64 } });
  const titles = program => Object.keys(program.graphicSpec.objects).filter(id => id.endsWith("_yAxisTitle"))
    .map(id => resolveConcreteGraphicBounds(program.graphicSpec, id));
  const written = facet();
  const before = headerBounds(written);
  assert.equal(titles(written).length, 0);
  // The axis title takes the lane the headers were written into.
  const titled = written.createYAxisTitle({ text: "Yield" });
  const after = headerBounds(titled), axisTitles = titles(titled);
  assert.equal(axisTitles.length, 2);
  for (const [index, header] of after.entries()) {
    assert.equal(header.text, before[index].text);
    for (const title of axisTitles) assert.ok(!overlap(header, title), `${header.text} stands clear of the axis title`);
    assert.ok(header.left >= -1e-6 && header.right <= size(titled).width + 1e-6);
  }
  const region = after.find(header => header.text === "Region");
  for (const header of after.filter(item => item !== region)) {
    assert.ok(header.right <= Math.min(...axisTitles.map(title => title.left)), "the header moved out past the axis title");
    assert.ok(region.right <= header.left, "and its own title moved out with it");
  }
  // Without the axis title the written offsets are exact.
  const plotLeft = Math.min(...Object.keys(written.graphicSpec.objects).filter(id => id.endsWith("_plot-background"))
    .map(id => resolveConcreteGraphicBounds(written.graphicSpec, id).left));
  for (const header of before.filter(item => item.text !== "Region")) assertClose(plotLeft - header.right, 35, { tolerance: 1e-6 });
  // A unit that asked for exact layout keeps the written offset and refuses
  // the collision, in a gap that holds its axes.
  const strict = facet({ layout: "strict", height: 150, margin: { left: 80, top: 20, right: 15, bottom: 60 } }, 90);
  assert.ok(headerBounds(facet({}, 90).createYAxisTitle({ text: "Yield" })).length === 3);
  assert.throws(() => strict.createYAxisTitle({ text: "Yield" }), /Plot spacing gap is too small for the retained facet guides or headers\./);
});
