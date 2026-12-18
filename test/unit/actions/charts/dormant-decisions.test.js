import assert from "node:assert/strict";
import test from "node:test";

import { renderToSVG } from "ggaction/svg";
import { serializeProgram, deserializeProgram } from "ggaction/persistence";
import { assertParentUntouched } from "../../../support/program-state.js";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { withoutAllocatedIdentity } from "../../../support/identity-equivalence.js";

// A decision that does not apply to the chart as it is now waits for the
// thing it belongs to (a field, a part, a legend) and comes back with it; the
// same request draws the same chart through the encoder and the plot editor.

const rows = [
  { c: "A", g: "u", v: 1, w: 4 }, { c: "A", g: "w", v: 3, w: 6 },
  { c: "B", g: "u", v: 2, w: 5 }, { c: "B", g: "w", v: 6, w: 9 },
  { c: "C", g: "u", v: 5, w: 7 }, { c: "C", g: "w", v: 4, w: 8 }];
const obs = Array.from({ length: 40 }, (_, i) => ({ g: i % 2 ? "A" : "B", k: `k${i % 4}`, v: ((i * 37) % 23) + (i % 2) * 5 }));
const days = [];
for (const [i, country] of ["DE", "FR", "IT"].entries()) {
  for (let k = 0; k < 6; k += 1) days.push({ country, day: `2024-0${k + 1}-1${k}`, units: (k * 13 + i) % 47 + 3, sales: (k * 37 + i * 11) % 211 + 10 });
}
const base = values => chart().createCanvas({ width: 600, height: 450, margin: 100 }).createData({ id: "d", values });
const items = (program, id) => program.graphicSpec.objects[id]?.items ?? [];
const texts = (program, id) => items(program, id).map(item => item.properties.text).join(",");
const layer = (program, id) => program.semanticSpec.layers.find(candidate => candidate.id === id);
const drawn = program => JSON.stringify(withoutAllocatedIdentity(program.graphicSpec));

test("a listed category order comes back with its field, through either door", () => {
  const bars = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } })
    .orderCategories({ values: ["C", "A", "B"] });
  assert.equal(texts(bars.editPlot({ x: "g" }), "xAxisLabels"), "u,w");
  assert.equal(texts(bars.editPlot({ x: "g" }).editPlot({ x: "c" }), "xAxisLabels"), "C,A,B");
  assert.equal(texts(bars.encodeX({ field: "g" }).encodeX({ field: "c" }), "xAxisLabels"), "C,A,B");
  assert.equal(texts(bars.editPlot({ x: "g" }).encodeX({ field: "c" }), "xAxisLabels"), "C,A,B");
  // A newer order for the field decides over the one that waited.
  const newer = bars.editPlot({ x: "g" }).editPlot({ x: "c" }).orderCategories({ values: ["B", "C", "A"] });
  assert.equal(texts(newer.editPlot({ x: "g" }).editPlot({ x: "c" }), "xAxisLabels"), "B,C,A");
});

test("a part's paint comes back when the part is turned off and on", () => {
  const caps = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "mean" } })
    .createErrorBar({ target: "bars" }).editRuleMark({ target: "errorBarLowerCap", stroke: "#00aa00" })
    .editErrorBar({ target: "errorBar", caps: false }).editErrorBar({ target: "errorBar", caps: true });
  assert.equal(items(caps, "errorBarLowerCap")[0].properties.stroke, "#00aa00");

  const centre = base(obs).createGradientPlot({ id: "gr", x: { field: "g", fieldType: "nominal" }, y: { field: "v" } })
    .editRuleMark({ target: "grCenter", stroke: "#d62728", strokeWidth: 4 })
    .editGradientPlot({ target: "gr", center: false }).editGradientPlot({ target: "gr", center: {} });
  assert.deepEqual([items(centre, "grCenter")[0].properties.stroke, items(centre, "grCenter")[0].properties.strokeWidth], ["#d62728", 4]);

  const band = base(rows).createScatterPlot({ id: "pts", x: "v", y: "w" }).createRegression({ target: "pts" })
    .editAreaMark({ target: "ptsRegressionBands", fill: "#d62728", opacity: 0.5 })
    .editRegression({ band: false }).editRegression({ band: {} });
  assert.deepEqual([items(band, "ptsRegressionBands")[0].properties.fill, items(band, "ptsRegressionBands")[0].properties.opacity], ["#d62728", 0.5]);

  // A paint stated again in the request that brings the part back decides.
  const restated = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "mean" } })
    .createErrorBar({ target: "bars" }).editRuleMark({ target: "errorBarLowerCap", stroke: "#00aa00" })
    .editErrorBar({ target: "errorBar", caps: false }).editErrorBar({ target: "errorBar", caps: true, stroke: "#111111" });
  assert.equal(items(restated, "errorBarLowerCap")[0].properties.stroke, "#111111");
});

test("paint carries through a redraw as another kind and back", () => {
  const ecdf = base(obs).createECDFPlot({ id: "e", field: "v" }).editLineMark({ target: "e", stroke: "#d62728", strokeWidth: 4 })
    .switchMark({ to: "density" }).switchMark({ to: "ecdf" });
  assert.deepEqual([items(ecdf, "e")[0].properties.stroke, items(ecdf, "e")[0].properties.strokeWidth], ["#d62728", 4]);
  const lollipop = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } })
    .encodeOpacity({ value: 0.45 }).switchMark({ to: "lollipop" });
  assert.ok(items(lollipop, "bars").every(item => (item.properties.opacity ?? item.properties.fillOpacity) === 0.45));
});

test("an authored legend title comes back with its field", () => {
  const bars = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" }, color: "g" })
    .editLegendTitle({ title: "Grp!" });
  const title = program => Object.values(program.semanticSpec.guides.legend ?? {})[0]?.title;
  assert.equal(title(bars.removeEncoding({ channel: "color" }).encodeColor({ field: "g" })), "Grp!");
  assert.equal(title(bars.editPlot({ color: false }).editPlot({ color: "g" })), "Grp!");
  assert.equal(title(bars.removeEncoding({ channel: "color" }).encodeColor({ field: "c" })), "c");
});

test("the same request draws the same chart through the encoder and the plot editor", () => {
  const split = base(rows).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" }, color: "g" });
  assert.equal(items(split.removeEncoding({ channel: "color" }), "bars").length, 3);
  assert.equal(drawn(split.removeEncoding({ channel: "color" })), drawn(split.editPlot({ color: false })));

  const points = base(rows).createScatterPlot({ id: "pts", x: "v", y: "w", color: "g" }).editLegend({ position: "bottom" });
  const encoded = points.encodeColor({ field: "v", fieldType: "quantitative" });
  assert.deepEqual(Object.values(encoded.guideConfigs.legend).map(config => config.position), ["bottom"]);
  assert.equal(drawn(encoded), drawn(points.editPlot({ color: { field: "v", fieldType: "quantitative" } })));
});

test("an inferred position type is inferred again for a new field; a stated one stays", () => {
  const scatter = base(days).createScatterPlot({ id: "m", x: "units", y: "sales" });
  const x = program => [layer(program, "m").encoding.x.field, layer(program, "m").encoding.x.fieldType];
  assert.deepEqual(x(scatter.encodeX({ field: "country" }).encodeX({ field: "units" })), ["units", "quantitative"]);
  assert.deepEqual(x(scatter.editPlot({ x: "country" }).editPlot({ x: "units" })), ["units", "quantitative"]);
  assert.deepEqual(x(scatter.encodeX({ field: "units", fieldType: "ordinal" }).encodeX({ field: "sales" })), ["sales", "ordinal"]);
  const line = base(days).createLinePlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } });
  assert.deepEqual(x(line.encodeX({ field: "day" })), x(line.editPlot({ x: "day" })));
});

test("inferred label content follows an encoder's change as it follows the plot editor's", () => {
  const line = base(obs).createLinePlot({ id: "m", x: "k", y: { field: "v", aggregate: "sum" } }).createMarkLabels();
  const byEncoder = line.encodeColor({ field: "g" }), byEditor = line.editPlot({ color: "g" });
  assert.deepEqual(layer(byEncoder, "m-labels").encoding.text, layer(byEditor, "m-labels").encoding.text);
  assert.deepEqual(byEncoder.graphicSpec.objects["plot-main"]?.children, byEditor.graphicSpec.objects["plot-main"]?.children);
  // Content the author stated stays.
  const stated = base(obs).createLinePlot({ id: "m", x: "k", y: { field: "v", aggregate: "sum" } }).createMarkLabels({ field: "k" });
  assert.equal(layer(stated.encodeColor({ field: "g" }), "m-labels").encoding.text.field, "k");
});

test("an untargeted mark filter on a raincloud filters what the targeted one filters", () => {
  const rain = base(obs).createRaincloudPlot({ id: "rc", category: "g", value: "v" });
  const request = { field: "k", op: "eq", value: "k1" };
  const untargeted = rain.filterMarks(request), targeted = rain.filterMarks({ target: "rc", ...request });
  assert.equal(items(untargeted, "rcPoints").length, 10);
  assert.equal(drawn(untargeted), drawn(targeted));
  assert.equal(drawn(untargeted.removeMarkFilter()), drawn(rain));
});

test("binding data to a plot revises the plot; a part's binding survives its plot's revision", () => {
  const dot = base(rows).createDotPlot({ id: "plot", category: "c", value: { field: "v", aggregate: "mean" } })
    .createData({ id: "d2", values: rows.map(row => ({ ...row, v: row.v * 10 })) });
  assert.equal(drawn(dot.bindMarkData({ target: "plot", data: "d2" })), drawn(dot.editPlot({ data: "d2" })));
  assert.deepEqual(dot.bindMarkData({ target: "plot", data: "d" }).materializationConfigs.plots, dot.materializationConfigs.plots,
    "binding the data the plot reads states nothing new");

  const rain = base(obs).createRaincloudPlot({ id: "rc", category: "g", value: "v" }).createData({ id: "d2", values: obs.slice(0, 20) });
  const revised = rain.bindMarkData({ target: "rcPoints", data: "d2" }).editPlot({ side: "before" });
  assert.equal(items(revised, "rcPoints").length, 20);
  assert.equal(layer(revised, "rcPoints").data, "d2");
});

test("every per-kind plot editor makes the plot editor's revision", () => {
  const box = base(obs).createBoxPlot({ id: "box", x: "g", y: "v" }).editYAxisTicksAndLabels({ values: [0, 10, 20] })
    .editHorizontalGrid({ zIndex: 5, alongOffset: 3 });
  assert.equal(drawn(box.editBoxPlot({ x: "v", y: "g" })), drawn(box.editPlot({ x: "v", y: "g" })));
  assert.equal(texts(box.editBoxPlot({ x: "v", y: "g" }), "xAxisLabels"), "0,10,20");
  const violin = base(obs).createViolinPlot({ id: "vi", x: "g", y: "v" }).editHorizontalGrid({ zIndex: 5, alongOffset: 3 });
  const turned = violin.editViolinPlot({ x: "v", y: "g" }).guideConfigs.grid.vertical;
  assert.deepEqual([turned.zIndex, turned.alongOffset], [5, 3]);
  const dot = base(rows).createDotPlot({ id: "plot", category: "c", value: "v" });
  assert.equal(drawn(dot.editEndpointPlot({ point: { fill: "#d62728" } })), drawn(dot.editPlot({ point: { fill: "#d62728" } })));
  for (const [program, edit] of [
    [dot, p => p.editEndpointPlot({ value: "nope" })],
    [base(obs).createECDFPlot({ id: "e", field: "v" }), p => p.editECDFPlot({ weight: "nope" })]
  ]) {
    assert.throws(() => edit(program), error => getErrorDetails(error)?.reason === "field-unavailable");
  }
  const radar = base([{ n: "a", p: 1, q: 2, r: 3 }, { n: "b", p: 3, q: 1, r: 2 }])
    .createRadarPlot({ id: "rad", wide: { fields: ["p", "q", "r"] }, groupBy: "n" });
  assert.doesNotThrow(() => radar.editRadarPlot({ target: "rad", wide: { normalize: "minmax" } }));
  assert.deepEqual(radar.editThetaScale({ target: "rad", domain: ["r", "p", "q"] })
    .editRadarPlot({ target: "rad", wide: { fields: ["p", "q", "r"] } }).resolvedScales.theta.domain, ["r", "p", "q"]);
  assert.throws(() => box.editBoxPlot({ data: "missing" }), error => getErrorDetails(error)?.code === "missing-resource");
});

test("a colour taken from another field draws the same chart through either door", () => {
  const sameDrawing = (program, encoder, editor) => assert.equal(drawn(encoder(program)), drawn(editor(program)));
  const dots = base(rows).createDotPlot({ id: "dots", category: "c", value: "v", summary: "mean" });
  // A series to another series, and a series to the plot's own category.
  sameDrawing(dots.editPlot({ color: "g" }), p => p.encodeColor({ field: "c" }), p => p.editPlot({ color: "c" }));
  sameDrawing(dots.encodeColor({ field: "c" }), p => p.encodeColor({ field: "g" }), p => p.editPlot({ color: "g" }));
  // A category colour then a series leaves no remembered series for a later switch.
  assert.doesNotThrow(() => dots.editPlot({ color: "g" }).encodeColor({ field: "c" }).switchMark({ to: "lollipop" }));
  // A line coloured by a constant keeps its separate paths; a new colour field replaces them.
  const line = base(days).createLinePlot({ id: "line", x: "day", y: "sales", color: "country" })
    .encodeColor({ value: "#7c3aed" });
  sameDrawing(line, p => p.encodeColor({ field: "units", fieldType: "ordinal" }),
    p => p.editPlot({ color: { field: "units", fieldType: "ordinal" } }));
  // A colour scale nothing reads any more takes the type the new field needs.
  const dropped = base(rows).createScatterPlot({ id: "pts", x: "v", y: "w" })
    .encodeColor({ field: "w", fieldType: "quantitative" }).removeEncoding({ channel: "color" });
  assert.equal(dropped.encodeColor({ field: "g" }).semanticSpec.scales.find(scale => scale.id === "color").type, "ordinal");
});

test("legends and constant colours survive a revision that redraws the colour", () => {
  const legends = program => Object.keys(program.guideConfigs.legend ?? {}).sort().join(",");
  const sized = base(rows).createScatterPlot({ id: "pts", x: "v", y: "w", color: "g" }).encodeSize({ field: "v" });
  assert.equal(legends(sized.editPlot({ color: { field: "w", fieldType: "quantitative" } })), "gradient,size");
  const shaped = base(rows).createScatterPlot({ id: "pts", x: "v", y: "w" }).encodeShape({ field: "g" });
  assert.deepEqual(shaped.editPlot({ color: "g" }).guideConfigs.legend.series.channels, ["shape", "color"]);
  const pie = base(rows).createPiePlot({ id: "pie", category: "c", value: "v" }).encodeColor({ value: "#be123c" });
  const fills = program => [...new Set(items(program, "pie").map(item => item.properties.fill))].join(",");
  assert.equal(fills(pie.editPlot({ category: "g" })), "#be123c");
});

test("a part keeps its constant dash encoding through a change of kind and a saved program", () => {
  const box = base(obs).createBoxPlot({ id: "bx", x: "g", y: "v" })
    .editRuleMark({ target: "bxMedian", strokeDash: [6, 3] });
  const violin = assertParentUntouched(box, p => p.switchMark({ to: "violin" }));
  assert.equal(layer(violin, "bxMedian"), undefined);
  const loaded = deserializeProgram(serializeProgram(violin));
  const back = assertParentUntouched(loaded, p => p.switchMark({ to: "box" }));
  assert.deepEqual(layer(back, "bxMedian").encoding.strokeDash, { datum: [6, 3] });
  assert.match(renderToSVG(back), /stroke-dasharray="6 3"/);
  for (const p of [box, back, back.editPlot({ orientation: "horizontal" })]) {
    assert.ok(items(p, "bxMedian").length > 0);
    for (const item of items(p, "bxMedian")) assert.deepEqual(item.properties.strokeDash, [6, 3]);
    assert.deepEqual(items(p, "bxWhisker")[0].properties.strokeDash, []);
  }
  const changed = back.editRuleMark({ target: "bxMedian", strokeDash: [2, 1] })
    .switchMark({ to: "violin" }).switchMark({ to: "box" });
  assert.deepEqual(items(changed, "bxMedian")[0].properties.strokeDash, [2, 1]);
});

test("a rule switched off and back keeps a named dash, including its resolved drawing", () => {
  const plot = base(obs).createGradientPlot({ id: "gr", x: { field: "g", fieldType: "nominal" }, y: { field: "v" } })
    .editRuleMark({ target: "grCenter", strokeDash: "dashed" });
  const back = plot.editGradientPlot({ center: false }).editGradientPlot({ center: {} });
  assert.deepEqual(layer(back, "grCenter").encoding.strokeDash, { datum: "dashed" });
  assert.deepEqual(items(back, "grCenter")[0].properties.strokeDash, items(plot, "grCenter")[0].properties.strokeDash);
});

test("a line recovers a constant dash with its paint after an area plot", () => {
  const plot = base(obs).createECDFPlot({ id: "e", field: "v" })
    .editLineMark({ target: "e", stroke: "#607087", strokeWidth: 3 })
    .encodeStrokeDash({ target: "e", value: [4, 2] });
  const back = plot.switchMark({ to: "density" }).switchMark({ to: "ecdf" });
  const { stroke, strokeWidth, strokeDash } = items(back, "e")[0].properties;
  assert.deepEqual({ stroke, strokeWidth, strokeDash }, { stroke: "#607087", strokeWidth: 3, strokeDash: [4, 2] });
});

test("a transferred outline uses an area's default width only when none was stated", () => {
  const box = base(obs).createBoxPlot({ id: "bx", x: "g", y: "v" });
  for (const style of [{ stroke: "#607087" }, { stroke: "#607087", strokeWidth: 3 }, { stroke: "#607087", strokeWidth: 0 }]) {
    const painted = box.editBarMark({ target: "bx", ...style });
    const violin = assertParentUntouched(painted, p => p.switchMark({ to: "violin" }));
    assert.ok(items(violin, "bx").length > 0);
    for (const item of items(violin, "bx")) {
      assert.equal(item.properties.stroke, style.stroke);
      assert.equal(item.properties.strokeWidth, style.strokeWidth ?? 1);
    }
    assert.match(renderToSVG(violin), /stroke="#607087"/);
  }
});
