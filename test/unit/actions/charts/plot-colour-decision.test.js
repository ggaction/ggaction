import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// What colours a plot (a field, a constant, or nothing) is one answer. Every
// action that changes it (encodeColor, removeEncoding, editPlot, switchMark)
// reads and writes that answer, so an appended request starts from the colour
// the chart shows, whichever action set it.

const rows = ["A", "B", "C"].flatMap((cat, index) => ["u", "w"].flatMap(series => ["p", "q", "r"].map((tone, step) => ({
  cat, series, tone, v: index * 3 + step + (series === "u" ? 1 : 2)
}))));

const base = () => chart().createCanvas({ width: 640, height: 460, margin: 90 }).createData({ id: "rows", values: rows });
const bars = options => base().createBarPlot({ id: "main", x: "cat", y: { field: "v", aggregate: "sum" }, ...options });
const layer = (program, id = "main") => program.semanticSpec.layers.find(entry => entry.id === id);
const legends = program => Object.values(program.guideConfigs.legend ?? {});

test("editPlot({ color }) naming the create-time field after encodeColor changed it colours by that field", () => {
  const edited = bars({ color: "series" }).encodeColor({ field: "tone" }).editPlot({ color: "series" });
  assert.equal(layer(edited).encoding.color.field, "series");
  assert.equal(edited.graphicSpec.objects.main.items.length, 6);
  assert.deepEqual(legends(edited).map(config => config.field), ["series"]);
});

test("a colour removed, then switched twice and stated again, colours by the field with its legend", () => {
  const removed = bars({ color: "series" }).removeEncoding({ channel: "color" });
  for (const program of [
    removed.switchMark({ to: "violin" }).editPlot({ color: "series" }),
    removed.switchMark({ to: "violin" }).switchMark({ to: "bar", aggregate: "sum" }).editPlot({ color: "series" })
  ]) {
    assert.equal(layer(program).encoding.color.field, "series");
    assert.deepEqual(legends(program).map(config => config.field), ["series"]);
  }
});

test("switchMark to a summary plot keeps a colour field encodeColor bound", () => {
  const switched = bars({ color: "series" }).encodeColor({ field: "tone" }).switchMark({ to: "dot" });
  assert.equal(layer(switched).encoding.color.field, "tone");
  assert.equal(switched.graphicSpec.objects.main.items.length, 9);
});

test("a constant colour follows the mark to the colour property of another type", () => {
  const line = bars().encodeColor({ value: "#be123c" }).switchMark({ to: "line" });
  assert.equal(line.markConfigs.main.stroke, "#be123c");
  const back = line.switchMark({ to: "bar", aggregate: "sum" });
  assert.equal(back.markConfigs.main.barAppearance.fill, "#be123c");
  assert.equal(back.markConfigs.main.barAppearance.stroke, undefined);
});

test("a constant colour outranks the colour a pie derives for itself, unless the switch puts colour down", () => {
  const pie = bars().encodeColor({ value: "#be123c" }).switchMark({ to: "pie" });
  assert.equal(layer(pie).encoding.color, undefined);
  assert.equal(pie.markConfigs.main.fill, "#be123c");
  assert.deepEqual(legends(pie), []);
  const plain = bars().encodeColor({ value: "#be123c" }).switchMark({ to: "pie", color: false });
  assert.equal(layer(plain).encoding.color.field, "cat");
});

test("removeEncoding({ channel: 'color' }) removes a constant colour as it removes a field colour", () => {
  const line = base().createLinePlot({ id: "main", x: "cat", y: { field: "v", aggregate: "sum" }, color: "series" });
  const constant = line.encodeColor({ value: "#be123c" });
  assert.equal(constant.markConfigs.main.stroke, "#be123c");
  assert.equal(constant.removeEncoding({ channel: "color" }).markConfigs.main.stroke, "auto");
  assert.equal(bars().encodeColor({ value: "#be123c" }).removeEncoding({ target: "main", channel: "color" })
    .markConfigs.main.barAppearance.fill, "auto");
});

test("editPlot({ color: false }) also puts down a colour by the plot's own category", () => {
  for (const program of [
    bars().encodeColor({ field: "cat" }),
    base().createBoxPlot({ id: "main", x: { field: "cat", fieldType: "nominal" }, y: { field: "v" } }).encodeColor({ field: "cat" })
  ]) {
    const plain = program.editPlot({ color: false });
    assert.equal(layer(plain).encoding.color, undefined);
    assert.deepEqual(legends(plain), []);
  }
});

test("editPlot({ color }) keeps the legend of a field another channel shows", () => {
  const points = base().createScatterPlot({ id: "main", x: "v", y: "v", color: "series" }).encodeShape({ field: "series" });
  const edited = points.editPlot({ color: "tone" });
  const channels = legends(edited).flatMap(config => config.channels).sort();
  assert.deepEqual(channels, ["color", "shape"]);
});

test("the legend position the author chose holds for a legend drawn again later", () => {
  const moved = bars({ color: "series" }).editLegend({ position: "bottom" });
  for (const program of [
    moved.removeEncoding({ channel: "color" }).encodeColor({ field: "tone" }),
    moved.switchMark({ to: "pie", color: false }),
    moved.editPlot({ color: false }).editPlot({ color: "tone" })
  ]) {
    assert.deepEqual(legends(program).map(config => config.position), ["bottom"]);
  }
});
