import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

// A fixed-size Canvas keeps its outer size. Guides that do not fit its
// authored margins take their space from the plot instead of failing the edit.

const LONG_TITLE = "Quarterly performance overview across all regions and customer segments";

const rows = ["JP", "KR", "US", "DE", "FR"].flatMap((country, c) => ["Consumer", "Corporate", "Home"].map((segment, s) => ({
  country, segment, sales: 120 + c * 35 + s * 60
})));

function bars(canvas) {
  return chart()
    .createCanvas(canvas)
    .createData({ id: "raw", values: rows })
    .createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } });
}

function size(program) {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return { width, height };
}

function plot(program) {
  const config = program.materializationConfigs.canvas;
  const measured = config.responsiveResult?.snapshot.plot;
  if (measured !== undefined) return measured;
  const { width, height } = size(program);
  return { left: config.margin.left, top: config.margin.top, right: width - config.margin.right, bottom: height - config.margin.bottom };
}

function titleLines(program) {
  const title = program.graphicSpec.objects.chartTitle;
  return title.items === undefined ? [title.properties.text] : title.items.map(item => item.properties.text);
}

function bounds(program, id) {
  const items = program.graphicSpec.objects[id].items.map(item => item.properties);
  return { top: Math.min(...items.map(item => item.y)), count: items.length };
}

test("a chart whose guides fit keeps its authored margins", () => {
  const program = bars();
  assert.equal(program.materializationConfigs.canvas.responsive, undefined);
  assert.equal(program.materializationConfigs.canvas.adoptedLayout, undefined);
  assert.deepEqual(program.materializationConfigs.canvas.margin, { top: 30, right: 30, bottom: 60, left: 70 });
});

test("a title that does not fit the top margin takes its space from the plot", () => {
  const before = bars();
  const titled = before.createTitle({ text: "Sales by country" });
  assert.deepEqual(size(titled), size(before));
  assert.ok(plot(titled).top > plot(before).top);
  assert.equal(plot(titled).bottom, plot(before).bottom);
  assert.equal(titled.materializationConfigs.canvas.adoptedLayout, true);
  // The authored margins stay as the author's minimum.
  assert.deepEqual(titled.materializationConfigs.canvas.margin, before.materializationConfigs.canvas.margin);
  assert.doesNotThrow(() => renderToSVG(titled));
});

test("a title wider than the Canvas wraps instead of leaving it", () => {
  const titled = bars().createTitle({ text: LONG_TITLE });
  const lines = titleLines(titled);
  assert.ok(lines.length > 1, "the long title wraps onto several lines");
  assert.equal(lines.join(" "), LONG_TITLE);
  assert.equal(titled.titleConfig.maxWidth, undefined, "no width is written into the authored title");
  assert.deepEqual(size(titled), { width: 640, height: 400 });

  // A Canvas wide enough for the line shows it whole again.
  const wide = titled.editCanvas({ width: 1200 });
  assert.deepEqual(titleLines(wide), [LONG_TITLE]);
});

test("later guides keep fitting after the layout was adopted", () => {
  const program = bars()
    .createTitle({ text: LONG_TITLE, subtitle: "Source: internal reporting, fiscal years 2023 to 2025" })
    .encodeColor({ target: "main", field: "segment" })
    .createLegend({ position: "bottom" })
    .editYAxisLabels({ fontSize: 18 })
    .editYAxisTitle({ text: "Total sales (thousands of dollars)" })
    .editLegend({ position: "right" })
    .editLegend({ position: "top" });
  assert.deepEqual(size(program), { width: 640, height: 400 });
  const area = plot(program);
  assert.ok(area.right - area.left >= 160 && area.bottom - area.top >= 120);
  assert.doesNotThrow(() => renderToSVG(program));
});

test("fitCanvas does not make the next guide fail", () => {
  const fitted = bars().fitCanvas();
  const titled = fitted.createTitle({ text: LONG_TITLE });
  assert.deepEqual(size(titled), size(fitted));
  const legend = bars().encodeColor({ target: "main", field: "segment" }).fitCanvas().createLegend();
  assert.deepEqual(size(legend), { width: 640, height: 400 });
});

test("strict layout keeps the margins exact", () => {
  const strict = bars({ layout: "strict" });
  assert.equal(strict.materializationConfigs.canvas.layout, "strict");
  // The long title runs past the right edge, which no top margin cures: the
  // message names the edge it passes, by how much, and an editCanvas call
  // that was tried here. Appending that call and the title draws the chart.
  let refusal;
  assert.throws(() => strict.createTitle({ text: LONG_TITLE }), error => { refusal = error; return true; });
  const advised = refusal.message.match(/^Chart title extends past the right edge of the Canvas\. Text widths here are estimated: .* It reaches \d+px past the right; editCanvas\((\{ width: \d+, margin: \{ top: \d+ \} \})\) holds it, or editCanvas\(\{ layout: "auto" \}\) lets the Canvas make the room\.$/);
  assert.ok(advised, refusal.message);
  const held = strict.editCanvas(Function(`return ${advised[1]}`)()).createTitle({ text: LONG_TITLE });
  assert.equal(held.materializationConfigs.canvas.layout, "strict");

  // Returning to automatic layout admits the same edit.
  assert.doesNotThrow(() => strict.editCanvas({ layout: "auto" }).createTitle({ text: LONG_TITLE }));

  // Choosing strict after the layout was adopted restores the authored margins,
  // which must then hold every guide.
  const adopted = bars().createTitle({ text: "Sales by country" });
  assert.throws(() => adopted.editCanvas({ layout: "strict" }), /more top-margin space/);
  assert.throws(() => bars({ layout: "loose" }), /Canvas layout must be "auto" or "strict"/);
});

test("an exact plot replaces an adopted layout without an extra option", () => {
  const exact = bars().createTitle({ text: LONG_TITLE }).editCanvas({ plot: { width: 500, height: 300 } });
  const config = exact.materializationConfigs.canvas;
  assert.equal(config.responsive, undefined);
  assert.equal(config.adoptedLayout, undefined);
  assert.deepEqual(config.plot, { width: 500, height: 300 });
});

test("a Canvas that cannot hold its guides grows and keeps the size it was given", () => {
  const program = bars({ width: 260, height: 200 }).createTitle({ text: LONG_TITLE })
    .encodeColor({ target: "main", field: "segment" }).createLegend({ position: "bottom" });
  const config = program.materializationConfigs.canvas;
  assert.deepEqual(config.requestedSize, { width: 260, height: 200 });
  // The minimum plot is the usual 160×120, or half of a Canvas too small for it.
  assert.deepEqual(config.responsive.minPlotSize, { width: 130, height: 100 });
  assert.ok(size(program).height > 200);
  // Canvas growth is covered in canvas-growth.test.js.
});

test("an adopted layout survives persistence and replays identically", () => {
  const program = bars().createTitle({ text: LONG_TITLE }).encodeColor({ target: "main", field: "segment" })
    .createLegend({ position: "bottom" });
  const restored = deserializeProgram(serializeProgram(program));
  assert.equal(renderToSVG(restored), renderToSVG(program));
  assert.equal(restored.materializationConfigs.canvas.adoptedLayout, true);
  // The restored program accepts further edits the same way.
  assert.equal(
    renderToSVG(restored.editLegend({ position: "right" })),
    renderToSVG(program.editLegend({ position: "right" }))
  );
});

test("the earlier program is unchanged by an adopting edit", () => {
  const before = bars();
  const snapshot = stateSnapshot([before.graphicSpec, before.materializationConfigs]);
  before.createTitle({ text: LONG_TITLE });
  assertStateUnchanged([before.graphicSpec, before.materializationConfigs], snapshot);
  assert.equal(bounds(before, "xAxisLabels").count, 5);
});
