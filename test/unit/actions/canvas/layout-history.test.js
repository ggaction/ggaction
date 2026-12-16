import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { inspectProgram } from "ggaction/inspection";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";

import { resolveGraphicBounds } from "../../../../src/layout/canvas.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { assertClose } from "../../../support/numeric-assertions.js";

// The Canvas and its plot are a function of what the chart holds now and the
// size its author stated, never of the guides it held before: a guide that is
// added and removed again leaves exactly the chart that never had it.

const LONG = "A very long chart title that certainly does not fit on a narrow canvas at all";
const rows = Array.from({ length: 12 }, (_, index) => ({
  x: index, y: (index * 7) % 11, c: `Category ${index % 4}`, g: `Series number ${index % 3}`
}));
const canvases = {
  "a default Canvas": {},
  "a small Canvas": { width: 160, height: 120 },
  "an exact plot": { plot: { width: 400, height: 300 } },
  "a small exact plot": { plot: { width: 120, height: 90 } }
};
const kinds = {
  line: program => program.createLinePlot({ x: "x", y: "y" }),
  bar: program => program.createBarPlot({ x: "c", y: { field: "y", aggregate: "sum" } })
};
// Each pair is a sequence and the chart that sequence must equal.
const sequences = {
  "a legend, then removeLegend": [
    program => program.encodeColor({ field: "g" }).removeLegend(), program => program],
  "a long title, then removeTitle": [
    program => program.createTitle({ text: LONG }).removeTitle(), program => program],
  "a long title, then a short one": [
    program => program.createTitle({ text: LONG }).editTitle({ text: "Short" }), program => program.createTitle({ text: "Short" })],
  "a legend moved from the bottom to the right": [
    program => program.encodeColor({ field: "g" }).editLegend({ position: "bottom" }).editLegend({ position: "right" }),
    program => program.encodeColor({ field: "g" }).editLegend({ position: "right" })],
  "large axis labels, then small ones": [
    program => program.editXAxisLabels({ fontSize: 30 }).editXAxisLabels({ fontSize: 11 }), program => program.editXAxisLabels({ fontSize: 11 })],
  "a long y-axis title, then a short one": [
    program => program.editYAxisTitle({ text: LONG }).editYAxisTitle({ text: "Y" }), program => program.editYAxisTitle({ text: "Y" })],
  "a legend removed, then a background": [
    program => program.encodeColor({ field: "g" }).removeLegend().editCanvas({ background: "#eeeeee" }),
    program => program.editCanvas({ background: "#eeeeee" })]
};

const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const layout = program => ({ canvas: size(program), plot: resolveGraphicBounds(program) });

test("adding a guide and removing it again returns the Canvas and plot exactly", () => {
  for (const [canvasName, canvas] of Object.entries(canvases)) {
    for (const [kind, make] of Object.entries(kinds)) {
      const base = make(chart().createCanvas(canvas).createData({ values: rows }));
      for (const [name, [sequence, fresh]] of Object.entries(sequences)) {
        assert.deepEqual(layout(sequence(base)), layout(fresh(base)), `${canvasName}, ${kind}: ${name}`);
      }
    }
  }
});

test("removing a legend from an exact plot gives back the room it took", () => {
  const base = chart().createCanvas({ plot: { width: 400, height: 300 } }).createData({ values: rows })
    .createLinePlot({ x: "x", y: "y" });
  assert.deepEqual(size(base), { width: 500, height: 390 });
  const legend = base.encodeColor({ field: "g" });
  assert.ok(size(legend).width > 500, `the legend took room: ${size(legend).width}`);
  const removed = legend.removeLegend();
  assert.deepEqual(size(removed), { width: 500, height: 390 });
  assert.deepEqual(resolveGraphicBounds(removed), resolveGraphicBounds(base));
  assert.deepEqual(removed.materializationConfigs.canvas.margin, base.materializationConfigs.canvas.margin);
  // The plot the author gave never changes on the way.
  for (const program of [legend, removed]) {
    assert.deepEqual(program.materializationConfigs.canvas.plot, { width: 400, height: 300 });
    const plot = resolveGraphicBounds(program);
    assert.deepEqual([plot.width, plot.height], [400, 300]);
  }
  // Persisted and restored, the chart is the same chart.
  assert.deepEqual(deserializeProgram(serializeProgram(removed)).graphicSpec, removed.graphicSpec);
});

test("a grown default Canvas returns to its stated size when what grew it is removed", () => {
  const base = chart().createCanvas({ width: 160, height: 120 }).createData({ values: rows })
    .createLinePlot({ x: "x", y: "y" });
  const legend = base.encodeColor({ field: "g" });
  assert.ok(size(legend).width > 160, `the legend grew the Canvas: ${size(legend).width}`);
  const removed = legend.removeLegend();
  assert.deepEqual(layout(removed), layout(base));
  // A later edit that changes nothing about the guides keeps that size too.
  assert.deepEqual(layout(removed.editCanvas({ background: "white" })), layout(base));
});

test("margins grown around an exact plot are not kept when the plot is released", () => {
  const legend = chart().createCanvas({ plot: { width: 400, height: 300 } }).createData({ values: rows })
    .createLinePlot({ x: "x", y: "y", color: "g" });
  const outer = size(legend);
  const released = legend.editCanvas({ plot: false });
  const fresh = chart().createCanvas(outer).createData({ values: rows }).createLinePlot({ x: "x", y: "y", color: "g" });
  assert.deepEqual(layout(released), layout(fresh));
  assert.deepEqual(released.materializationConfigs.canvas.margin, { top: 30, right: 30, bottom: 60, left: 70 });
});

// Labels in drawing order: none may cross the next. Turned labels share one
// rotation, so they are apart when their anchors are at least a line apart
// across the reading direction; level labels compare their boxes.
function assertLabelsApart(program, id) {
  const profile = program.materializationConfigs.textMetrics;
  const items = program.graphicSpec.objects[id].items.filter(item => item.properties.text !== "");
  for (let index = 1; index < items.length; index += 1) {
    const [a, b] = [items[index - 1], items[index]];
    const rotation = b.properties.rotation ?? 0;
    let apart;
    if (Math.abs(rotation) > 1e-9) {
      assert.equal(a.properties.rotation, rotation, `${id}: drawn labels share one rotation`);
      const across = -(b.properties.x - a.properties.x) * Math.sin(rotation) + (b.properties.y - a.properties.y) * Math.cos(rotation);
      apart = Math.abs(across) >= b.properties.fontSize - 1e-6;
    } else {
      const [first, second] = [a, b].map(item => resolveConcreteGraphicBounds(program.graphicSpec, item.id, profile));
      apart = second.left >= first.right - 1e-6 || first.left >= second.right - 1e-6 ||
        second.top >= first.bottom - 1e-6 || first.top >= second.bottom - 1e-6;
    }
    assert.ok(apart, `${id}: labels ${index - 1} and ${index} overlap`);
  }
  return items.length;
}

test("crowded labels on an exact plot wrap, turn, or thin as on the default layout", () => {
  const months = [{ m: "January", v: 1 }, { m: "February", v: 2 }, { m: "September", v: 3 }];
  const narrow = chart().createCanvas({ plot: { width: 60, height: 300 } }).createData({ values: months })
    .createBarPlot({ x: "m", y: { field: "v", aggregate: "sum" } });
  const plot = resolveGraphicBounds(narrow);
  assert.deepEqual([plot.width, plot.height], [60, 300], "the plot keeps the size it was given");
  assert.equal(assertLabelsApart(narrow, "xAxisLabels"), 3);
  const labels = narrow.graphicSpec.objects.xAxisLabels.items.map(item => resolveConcreteGraphicBounds(narrow.graphicSpec, item.id));
  for (const bounds of labels) assert.ok(bounds.bottom <= size(narrow).height + 1e-9, "the margins grew to hold the labels");

  const many = Array.from({ length: 80 }, (_, index) => ({ c: `Category ${index}`, v: index }));
  const crowded = chart().createCanvas({ plot: { width: 300, height: 200 } }).createData({ values: many })
    .createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } });
  const drawn = assertLabelsApart(crowded, "xAxisLabels");
  assert.ok(drawn < 80, `labels were thinned: ${drawn} of 80`);
  const finding = inspectProgram(crowded).findings.find(item => item.code === "labels-adapted");
  assert.equal(finding.reason, "label-overlap");
  assert.match(finding.message, new RegExp(`every \\d+(st|nd|rd|th) label is drawn \\(${drawn} of 80\\)`));

  // Strict keeps the plot and the labels as written, and refuses.
  assert.throws(() => chart().createCanvas({ plot: { width: 60, height: 300 }, layout: "strict" }).createData({ values: months })
    .createBarPlot({ x: "m", y: { field: "v", aggregate: "sum" } }), error => getErrorDetails(error).reason === "label-overlap");
});

test("an exact plot that cannot hold an in-plot guide says which plot can, and that call works", () => {
  const groups = Array.from({ length: 40 }, (_, index) => ({ x: index % 4, y: index, g: `Group ${index % 20}` }));
  const build = canvas => chart().createCanvas(canvas).createData({ values: groups })
    .createLinePlot({ x: "x", y: "y", color: "g", guides: { legend: { position: "top-right" } } });
  let required;
  assert.throws(() => build({ plot: { width: 80, height: 60 } }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "guide-space");
    assert.equal(details.use, "editCanvas");
    assert.ok(details.plotShortfall.width > 0 || details.plotShortfall.height > 0);
    required = details.requiredPlot;
    assert.match(error.message, new RegExp(`editCanvas\\(\\{ plot: \\{ width: ${required.width}, height: ${required.height} \\} \\}\\)`));
    assert.match(error.message, /editCanvas\(\{ plot: false \}\)/);
    return true;
  });
  const larger = build({ plot: required });
  assert.deepEqual(larger.materializationConfigs.canvas.plot, required);
  // Released, the Canvas keeps its outer size as the stated size and grows.
  const small = chart().createCanvas({ plot: { width: 80, height: 60 } }).createData({ values: groups })
    .createLinePlot({ x: "x", y: "y", color: "g" });
  const released = small.editCanvas({ plot: false }).editLegend({ position: "top-right" });
  assert.equal(released.materializationConfigs.canvas.plot, undefined);
  assert.deepEqual(released.materializationConfigs.canvas.requestedSize, size(small));
});

test("long titles wrap to the frame of an exact plot instead of widening it", () => {
  const base = chart().createCanvas({ plot: { width: 400, height: 300 } }).createData({ values: rows })
    .createLinePlot({ x: "x", y: "y" });
  const titled = base.createTitle({ text: `${LONG} and then some more words to wrap` });
  assert.equal(size(titled).width, size(base).width, "the title wraps within the plot and its margins");
  const yTitled = base.editYAxisTitle({ text: LONG });
  assert.equal(size(yTitled).height, size(base).height);
  for (const program of [titled, yTitled]) {
    assert.ok(inspectProgram(program).findings.some(finding => finding.code === "title-wrapped"));
  }
  // An authored maxWidth is kept as written and is not reported.
  const authored = base.createTitle({ text: "Short title", maxWidth: 300 });
  assert.equal(inspectProgram(authored).findings.some(finding => finding.code === "title-wrapped"), false);
});

test("every automatic layout decision is reported once, and a chart that needed none reports nothing", () => {
  const plain = chart().createCanvas().createData({ values: rows }).createLinePlot({ x: "x", y: "y", color: "g" });
  assert.deepEqual(inspectProgram(plain).findings, []);
  const many = Array.from({ length: 60 }, (_, index) => ({ x: index % 4, y: index, g: `Group ${index % 30}` }));
  const legend = chart().createCanvas().createData({ values: many }).createLinePlot({ x: "x", y: "y", color: "g" });
  const wrapped = inspectProgram(legend).findings.filter(finding => finding.code === "legend-wrapped");
  assert.equal(wrapped.length, 1);
  assert.equal(wrapped[0].severity, "info");
  assert.equal(wrapped[0].resource.kind, "guide");
  assert.match(wrapped[0].message, /editLegend\(\{ columns \}\)/);
  // Columns the author wrote are not an automatic decision.
  const authored = legend.editLegend({ columns: 2 });
  assert.equal(inspectProgram(authored).findings.some(finding => finding.code === "legend-wrapped"), false);
});

test("a negative title offset that puts the title over the plot names the offset that fits", () => {
  const bar = canvas => chart().createCanvas(canvas).createData({ values: rows })
    .createBarPlot({ x: "c", y: { field: "y", aggregate: "sum" } });
  for (const canvas of [{}, { plot: { width: 300, height: 200 } }, { layout: "strict" }]) {
    let least;
    assert.throws(() => bar(canvas).createTitle({ text: "T", offset: -30 }), error => {
      assert.match(error.message, /^Chart title requires more top-margin space\. Its offset -30 moves it/);
      assert.doesNotMatch(error.message, /Growing the Canvas/, "growth cannot cure an offset and is not tried");
      const details = getErrorDetails(error);
      assert.equal(details.code, "invalid-value");
      assert.equal(details.optionPath, "offset");
      assert.equal(details.use, "editTitle");
      least = Number(/editTitle\(\{ offset: (-?\d+) \}\)/.exec(error.message)[1]);
      return true;
    });
    assert.equal(bar(canvas).createTitle({ text: "T", offset: least }).semanticSpec.title.text, "T");
  }
});

test("a long axis title in an exact-plot facet cell wraps to the cell instead of stretching the facet", () => {
  const cells = Array.from({ length: 24 }, (_, index) => ({ x: index % 6, y: (index * 7) % 11, f: `F${index % 4}` }));
  const title = "A very long y axis title that will certainly not fit beside a small facet cell plot area";
  const facet = chart().createCanvas({ plot: { width: 150, height: 100 } }).createData({ values: cells })
    .createScatterPlot({ x: "x", y: "y" }).editYAxisTitle({ text: title }).facet({ field: "f", columns: 2 });
  // One unwrapped line along a 100-pixel plot made the facet some 980 pixels tall.
  assert.ok(size(facet).height < 500, `the cells keep their height: ${size(facet).height}`);
  for (const child of Object.values(facet.children)) {
    assert.deepEqual([resolveGraphicBounds(child).width, resolveGraphicBounds(child).height], [150, 100]);
  }
  const wrapped = inspectProgram(facet).findings.filter(finding => finding.code === "title-wrapped");
  assert.equal(wrapped.length, facet.compositionSpec.children.length, "each cell reports its wrapped title");
  for (const finding of wrapped) assert.equal(finding.resource.childPath.length, 1);
});

test("sixty legend entries on a 160 by 120 Canvas grow it at the requested shape beside, above and inside the plot", () => {
  // These labels once grew a top legend's Canvas to 178 by 2519: the equal-area
  // 4:3 Canvas was a little too small, and nothing larger of that shape was tried.
  const groups = Array.from({ length: 120 }, (_, index) => ({ x: index, y: index % 5, g: `Group name G ${index % 60}` }));
  for (const position of ["right", "top", "top-left"]) {
    const program = chart().createCanvas({ width: 160, height: 120 }).createData({ values: groups })
      .createLinePlot({ x: "x", y: "y", color: "g" }).editLegend({ position });
    const grown = size(program);
    assert.deepEqual(program.materializationConfigs.canvas.requestedSize, { width: 160, height: 120 });
    assertClose(grown.width / grown.height, 4 / 3, { tolerance: 0.02, message: `${position}: ${grown.width}x${grown.height} keeps 4:3` });
    assert.ok(grown.width < 820, `${position}: ${grown.width}x${grown.height}`);
    const profile = program.materializationConfigs.textMetrics;
    for (const id of ["seriesLegendSymbols", "seriesLegendLabels"]) {
      const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, profile);
      assert.ok(bounds.left >= 0 && bounds.top >= 0 && bounds.right <= grown.width && bounds.bottom <= grown.height, `${position}: ${id}`);
    }
  }
});

test("an exact plot keeps its size when labels grow past an authored title offset: the title moves out", () => {
  // An authored offset is a minimum: the title moves past the larger labels
  // and the margins grow around the plot the author gave.
  const letters = ["a", "b", "c", "d", "e"].map((c, index) => ({ c, v: index + 1 }));
  const program = chart().createCanvas({ plot: { width: 400, height: 300 } }).createData({ values: letters })
    .createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } }).editXAxisTitle({ offset: 40 });
  const profile = program.materializationConfigs.textMetrics;
  for (const width of [400, 1600]) {
    const grown = program.editCanvas({ plot: { width, height: 300 } }).editXAxisLabels({ fontSize: 40 });
    assert.deepEqual(grown.materializationConfigs.canvas.plot, { width, height: 300 });
    const title = resolveConcreteGraphicBounds(grown.graphicSpec, "xAxisTitle", profile);
    const labels = resolveConcreteGraphicBounds(grown.graphicSpec, "xAxisLabels", profile);
    assert.ok(title.top >= labels.bottom);
    assert.ok(inspectProgram(grown).findings.some(finding => finding.code === "offset-raised"));
  }
  // An exact layout keeps the offset as written and refuses; no plot size cures it.
  const strict = chart().createCanvas({ layout: "strict", margin: { bottom: 150 } }).createData({ values: letters })
    .createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } }).editXAxisTitle({ offset: 40 });
  assert.throws(() => strict.editXAxisLabels({ fontSize: 40 }), error => {
    assert.equal(getErrorDetails(error).reason, "guide-collision");
    assert.doesNotMatch(error.message, /plot you gave/);
    return true;
  });
});

test("ink pinned to Canvas pixels takes no part in the margin solve", () => {
  // A screen-space annotation stays where its author put it whatever the
  // margins are; chasing it with the top margin never converged.
  const sales = ["JP", "KR", "US", "DE", "FR"].flatMap((country, index) =>
    [2020, 2021, 2022].map(year => ({ country, year, sales: 10 + index * 7 + year % 5 })));
  const plots = {
    "with a legend": program => program.createLinePlot({ x: "year", y: "sales", color: "country" }),
    "without a legend": program => program.createLinePlot({ x: "year", y: "sales", groupBy: "country" })
  };
  const layouts = { "a default Canvas": {}, "an exact plot": { plot: { width: 400, height: 300 } },
    "a responsive Canvas": { width: 640, height: 400, responsive: {} } };
  for (const [layoutName, canvas] of Object.entries(layouts)) {
    for (const [plotName, make] of Object.entries(plots)) {
      const base = make(chart().createCanvas(canvas).createData({ values: sales }));
      const { width, height } = size(base);
      for (const [x, y] of [[10, 10], [width - 40, 10], [10, height - 10], [width - 40, height - 10], [width / 2, height / 2]]) {
        const label = `${layoutName}, ${plotName}, (${x}, ${y})`;
        const annotated = base.createAnnotation({ text: "Note", space: "screen", x, y });
        assert.deepEqual(layout(annotated), layout(base), label);
        const [item] = annotated.graphicSpec.objects.annotation.items;
        assert.deepEqual([item.properties.x, item.properties.y], [x, y], label);
        // A later guide is laid out around the plot, not around the note.
        const titled = annotated.createTitle({ text: "Sales by year" });
        assert.deepEqual(layout(titled), layout(base.createTitle({ text: "Sales by year" })), label);
      }
    }
  }
});
