import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";

// A request with an obvious meaning is drawn; any other is refused with a
// specific reason and, where one call fixes it, a `use` that runs.

const rows = [];
let n = 0;
for (const category of ["a", "b", "c", "d"]) {
  for (const series of ["p", "q", "r"]) {
    n += 1;
    rows.push({ category, series, value: 10 + (n * 7) % 23, other: 1 + (n * 3) % 11, low: n, high: n + 5 });
  }
}
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const pie = () => base().createPiePlot({ id: "m", category: "category", value: "value" });
const layer = (program, id = "m") => program.semanticSpec.layers.find(candidate => candidate.id === id);

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  assert.fail("Expected a refusal.");
}

test("requests with an obvious meaning are drawn", () => {
  // A pie's color without a category is its category.
  assert.equal(layer(base().createPiePlot({ id: "m", color: "category", value: "value" })).encoding.color.field, "category");
  // A count of a pie's slices keeps the field it counts by.
  assert.equal(layer(pie().encodeTheta({ aggregate: "count" })).mark.type, "arc");
  // null in a series word asks for no series, as false does.
  const colored = base().createBarPlot({ id: "m", x: "category", y: { field: "value", aggregate: "sum" }, color: "series" });
  assert.equal(layer(colored.editPlot({ color: null })).encoding.color?.field, undefined);
  // A count order is the count, whichever field it names; "value" is the plotted value.
  const bars = base().createBarPlot({ id: "m", x: "category", y: { field: "value", aggregate: "sum" } });
  assert.equal(layer(bars.orderCategories({ by: { field: "value", aggregate: "count" } })).encoding.x.categoryOrder.by, "count");
  assert.doesNotThrow(() => bars.orderCategories({ by: "value", direction: "descending" }));
  // switchCategoryMark redraws what its bar/point pair does not take as switchMark does.
  assert.equal(layer(colored.switchCategoryMark({ to: "point" })).mark.type, "point");
  assert.equal(layer(bars.switchCategoryMark({ to: "line" })).mark.type, "line");
  // A regression whose value is its x field is drawn, as a scatter of it is.
  assert.doesNotThrow(() => base().createRegressionPlot({ id: "m", x: "other", y: "value" }).editPlot({ value: "other" }));
});

test("a series a part-of-whole kind cannot keep is refused with a redraw that runs", () => {
  for (const program of [pie(), base().createRosePlot({ id: "m", category: "category", value: "value" })]) {
    for (const run of [() => program.editPlot({ color: "series" }), () => program.encodeColor({ field: "series" })]) {
      const { details } = refusal(run);
      assert.equal(details.reason, "series-not-kept");
      assert.equal(details.field, "series");
      assert.equal(details.use, "switchMark");
      assert.doesNotThrow(() => program.switchMark({ target: details.target, to: "bar", color: "series" }));
    }
  }
  const created = refusal(() => base().createPiePlot({ id: "m", category: "category", value: "value", color: "series" }));
  assert.equal(created.details.reason, "series-not-kept");
  assert.equal(created.details.use, "createBarPlot");
});

test("a series a kind without series cannot draw is refused as no-series", () => {
  const program = base().createGradientPlot({ id: "m", x: "category", y: "value" });
  const { details } = refusal(() => program.editPlot({ color: "series" }));
  assert.equal(details.reason, "no-series");
  assert.equal(details.use, "switchMark");
  assert.doesNotThrow(() => program.switchMark({ target: details.target, to: "box", color: "series" }));
});

test("a field the data lacks is field-unavailable with the columns", () => {
  const { details } = refusal(() => base().createDotPlot({ id: "m", category: "absent", value: "value" }));
  assert.equal(details.reason, "field-unavailable");
  assert.equal(details.optionPath, "category");
  assert.ok(details.candidates.includes("category"));
});

test("an editor with nothing to edit names what makes it or what edits the mark there", () => {
  const scatter = base().createScatterPlot({ id: "m", x: "other", y: "value" });
  const ecdf = refusal(() => scatter.editECDFPlot({ field: "value" }));
  assert.equal(ecdf.details.reason, "missing-resource");
  assert.equal(ecdf.details.use, "createECDFPlot");
  const bar = refusal(() => scatter.editBarMark({ fill: "#123456" }));
  assert.equal(bar.details.use, "editPointMark");
  assert.doesNotThrow(() => scatter.editPointMark({ target: bar.details.target, fill: "#123456" }));
  const raincloud = refusal(() => scatter.editRaincloudPlot({ side: "left" }));
  assert.equal(raincloud.details.use, "createRaincloudPlot");
});

test("built-in refusals always have a specific code, a reason, and a request path", () => {
  const margin = refusal(() => base().editCanvas({ margin: { tpo: 10 } }));
  assert.deepEqual([margin.details.code, margin.details.reason, margin.details.optionPath],
    ["invalid-option", "unknown-option", "margin.tpo"]);
  const opacity = refusal(() => base().createScatterPlot({ id: "m", x: "other", y: "value" }).editPointMark({ opacity: 2 }));
  assert.deepEqual([opacity.details.code, opacity.details.reason, opacity.details.optionPath],
    ["invalid-value", "bad-value", "opacity"]);
  const channel = refusal(() => base().createBarPlot({ id: "m", x: "category", y: { field: "value", aggregate: "sum" }, color: "series" })
    .orderCategories({ channel: "color" }));
  assert.equal(channel.details.reason, "channel");
  assert.match(channel.error.message, /editColorScale\(\{ domain/);
});

test("a strict Canvas that lacks room names the layout that makes it", () => {
  const strict = chart().createCanvas({ width: 260, height: 200, layout: "strict" }).createData({ id: "d", values: rows });
  const { details } = refusal(() => strict.createLinePlot({ id: "m", x: "low", y: "value", color: "category" }));
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.use, "editCanvas");
  assert.doesNotThrow(() => strict.editCanvas({ layout: "auto" })
    .createLinePlot({ id: "m", x: "low", y: "value", color: "category" }));
});
