import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";

// A Canvas that cannot hold its guides and the minimum plot at the size its
// author gave grows by what is missing. The authored size stays the intent:
// every later edit starts from it, so the Canvas returns to it when it can.

const LONG_TITLE = "A fairly long chart title that describes exactly what this chart is showing to its reader";

const names = count => Array.from({ length: count }, (_, index) => `Category number ${index + 1}`);
const rows = (count, series = 3) => Array.from({ length: count * series }, (_, index) => ({
  category: names(count)[index % count], series: `series ${index % series}`, value: 3 + (index * 7) % 19, order: index
}));

const base = (canvas, count = 4) => chart().createCanvas(canvas).createData({ id: "raw", values: rows(count) });
const bars = (canvas, count) => base(canvas, count)
  .createBarPlot({ id: "main", x: "category", y: { field: "value", aggregate: "sum" } });
const points = (count, canvas) => chart().createCanvas(canvas).createData({ id: "raw", values: rows(count, 1) })
  .createScatterPlot({ id: "main", x: "order", y: "value", color: "category" });

const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
};
const requested = program => program.materializationConfigs.canvas.requestedSize;
const legendGrid = (program, axis) =>
  new Set(program.graphicSpec.objects.colorLegendLabels.items.map(item => Math.round(item.properties[axis]))).size;
const legendRows = program => legendGrid(program, "y");
const legendColumns = program => legendGrid(program, "x");

test("guides that fit leave the Canvas at its authored size with no growth recorded", () => {
  for (const program of [bars(), bars({ width: 320, height: 240 }), bars().createTitle({ text: LONG_TITLE })]) {
    assert.equal(requested(program), undefined);
  }
  assert.deepEqual(size(bars({ width: 320, height: 240 })), { width: 320, height: 240 });
});

test("a Canvas too small for its guides grows instead of refusing the edit", () => {
  const cases = {
    "a long title on a small Canvas": () => bars({ width: 320, height: 240 }).createTitle({ text: LONG_TITLE }),
    "a bottom legend on a small Canvas": () => base({ width: 320, height: 240 })
      .createBarPlot({ id: "main", x: "category", y: { field: "value", aggregate: "sum" }, color: "series" })
      .editLegend({ position: "bottom" }),
    "a chart on 240×180": () => bars({ width: 240, height: 180 }),
    "a chart on 160×120": () => bars({ width: 160, height: 120 })
  };
  for (const [name, build] of Object.entries(cases)) {
    const program = build(), grown = size(program), authored = requested(program);
    assert.notEqual(authored, undefined, name);
    assert.ok(grown.width >= authored.width && grown.height >= authored.height, name);
    assert.ok(grown.width > authored.width || grown.height > authored.height, name);
    // Everything drawn is on the grown Canvas.
    const result = program.materializationConfigs.canvas.responsiveResult;
    assert.equal(result.status, "satisfied", name);
    assert.ok(result.snapshot.occupied.right <= grown.width && result.snapshot.occupied.bottom <= grown.height, name);
    assert.doesNotThrow(() => renderToSVG(program), name);
    assert.doesNotThrow(() => deserializeProgram(serializeProgram(program)), name);
  }
});

test("a crowded category axis thins its labels and keeps the Canvas the author gave", () => {
  const drawn = (program, axis) => program.graphicSpec.objects[`${axis}AxisLabels`].items.map(item => item.properties.text);
  const builds = {
    x: count => bars(undefined, count),
    y: count => base(undefined, count).createBarPlot({ id: "main", y: "category", x: { field: "value", aggregate: "sum" } })
  };
  for (const [axis, build] of Object.entries(builds)) {
    for (const count of [80, 200, 600]) {
      const program = build(count), name = `${count} categories on ${axis}`;
      assert.deepEqual(size(program), { width: 640, height: 400 }, name);
      assert.equal(requested(program), undefined, name);
      const labels = drawn(program, axis);
      assert.ok(labels.length >= 2 && labels.length < count, `${name}: ${labels.length} labels`);
      // Every mark is still drawn; only labels are left out.
      assert.equal(program.graphicSpec.objects.main.items.length, count, name);
      assert.doesNotThrow(() => renderToSVG(program), name);
      assert.doesNotThrow(() => deserializeProgram(serializeProgram(program)), name);
    }
  }
  // Twenty names all fit once turned, so none is left out.
  assert.equal(drawn(builds.x(20), "x").length, 20);
});

test("the minimum plot follows the size the author gave", () => {
  const program = bars({ width: 160, height: 120 });
  assert.deepEqual(program.materializationConfigs.canvas.responsive.minPlotSize, { width: 80, height: 60 });
});

test("the Canvas returns to the authored size when its guides fit again", () => {
  const small = bars({ width: 320, height: 240 });
  const titled = small.createTitle({ text: LONG_TITLE });
  assert.deepEqual(requested(titled), { width: 320, height: 240 });
  const untitled = titled.removeTitle();
  assert.deepEqual(size(untitled), { width: 320, height: 240 });
  assert.equal(requested(untitled), undefined);
  const short = titled.editTitle({ text: "Sales" });
  assert.deepEqual(size(short), { width: 320, height: 240 });
});

test("the same chart has the same size whichever order it was written in", () => {
  const first = bars({ width: 320, height: 240 }).createTitle({ text: LONG_TITLE }).encodeColor({ value: "#2563eb" });
  const second = bars({ width: 320, height: 240 }).encodeColor({ value: "#2563eb" }).createTitle({ text: LONG_TITLE });
  assert.deepEqual(size(first), size(second));
  assert.equal(renderToSVG(first), renderToSVG(second));
});

test("editCanvas edits the authored size of a grown Canvas", () => {
  const grown = bars({ width: 320, height: 240 }).createTitle({ text: LONG_TITLE });
  // A background is no layout edit: the Canvas stays as it stands.
  const painted = grown.editCanvas({ background: "#f8fafc" });
  assert.deepEqual(size(painted), size(grown));
  assert.deepEqual(requested(painted), { width: 320, height: 240 });
  // A new width keeps the authored height, not the grown one.
  const wide = grown.editCanvas({ width: 900 });
  assert.equal(size(wide).width, 900);
  assert.equal(requested(wide)?.height ?? size(wide).height, 240);
  // Enlarged enough, nothing is grown any more.
  const large = grown.editCanvas({ width: 640, height: 400 });
  assert.deepEqual(size(large), { width: 640, height: 400 });
  assert.equal(requested(large), undefined);
});

test("margins that leave no plot start a grown Canvas instead of a RangeError", () => {
  const tiny = bars({ width: 120, height: 90 });
  assert.deepEqual(requested(tiny), { width: 120, height: 90 });
  const narrowed = bars().editCanvas({ width: 10 });
  assert.deepEqual(requested(narrowed), { width: 10, height: 400 });
  const padded = bars().editCanvas({ margin: 300 });
  assert.doesNotThrow(() => renderToSVG(padded));
  // Enlarging brings each back to an ordinary chart.
  assert.deepEqual(size(narrowed.editCanvas({ width: 640 })), { width: 640, height: 400 });
});

test("exact layout does not grow and says why it cannot be drawn", () => {
  assert.throws(() => bars({ width: 320, height: 240, layout: "strict" }).createTitle({ text: LONG_TITLE }));
  assert.throws(() => bars({ width: 120, height: 90, layout: "strict" }), /margins must be smaller/u);
  const grown = bars({ width: 320, height: 240 }).createTitle({ text: LONG_TITLE });
  assert.throws(() => grown.editCanvas({ layout: "strict" }));
});

test("a size that is not a positive number is refused by its own name", () => {
  for (const width of [0, -5, Number.NaN, "wide"]) {
    assert.throws(() => bars().editCanvas({ width }), error => {
      assert.match(error.message, /Canvas width must be a positive finite number/u);
      assert.equal(getErrorDetails(error).code, "invalid-value");
      return true;
    });
  }
});

test("an edge legend wraps before the Canvas grows", () => {
  for (const position of ["top", "bottom"]) {
    const five = points(5).editLegend({ position });
    assert.deepEqual(size(five), { width: 640, height: 400 }, position);
    assert.ok(legendRows(five) > 1, position);
    const seventeen = points(17).editLegend({ position });
    assert.deepEqual(size(seventeen), { width: 640, height: 400 }, position);
  }
  // A row that fits stays one row.
  const short = chart().createCanvas().createData({ id: "raw", values: rows(3, 1).map(row => ({ ...row, category: row.category.slice(-1) })) })
    .createScatterPlot({ id: "main", x: "order", y: "value", color: "category" }).editLegend({ position: "top" });
  assert.equal(legendRows(short), 1);
});

test("a side legend wraps into columns before the Canvas grows", () => {
  for (const position of ["right", "left"]) {
    const seventeen = points(17).editLegend({ position });
    assert.equal(legendColumns(seventeen), 1, position);
    assert.deepEqual(size(seventeen), { width: 640, height: 400 }, position);
    const forty = points(40).editLegend({ position });
    assert.ok(legendColumns(forty) > 1, position);
    // One column of forty entries would need a Canvas about twice as tall.
    assert.ok(size(forty).height < 500, position);
  }
});

test("a Canvas that grows around an exact plot wraps its legend the same way", () => {
  const program = chart().createCanvas({ plot: { width: 300, height: 300 }, margin: 20 })
    .createData({ id: "raw", values: rows(60, 1) })
    .createScatterPlot({ id: "main", x: "order", y: "value", color: "category", guides: false })
    .createLegend({ target: "main", channels: ["color"] });
  assert.ok(legendColumns(program) > 1);
  assert.equal(size(program).height, 340);
  assert.deepEqual(program.materializationConfigs.canvas.plot, { width: 300, height: 300 });
});

test("an authored column count is kept as written", () => {
  const authored = points(5).editLegend({ position: "top", columns: 5 });
  assert.equal(legendRows(authored), 1);
  assert.ok(size(authored).width > 640);
});

test("very long legends still draw", () => {
  for (const position of ["top", "bottom", "right", "left"]) {
    const program = points(150).editLegend({ position });
    assert.doesNotThrow(() => renderToSVG(program), position);
  }
});
