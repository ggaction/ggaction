import assert from "node:assert/strict";
import test from "node:test";

import { getErrorDetails } from "../../../../src/diagnostics.js";
import { chart } from "../../../../src/index.js";
import { sameChart } from "../../../../src/inspection.js";
import { assertRefusedUntouched } from "../../../support/program-state.js";

// A bar stands on the position opposite its summary: a number field named
// there is read as categories, one bar a value, whichever door states it and
// in either order. A count asked of an encoded channel keeps its field.

const rows = Array.from({ length: 24 }, (_, index) => ({
  id: index, region: ["north", "south", "west"][index % 3], v: (index * 7) % 19 + 1, year: 2000 + (index % 4)
}));
const start = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "d", values: rows, keyField: "id" });
const layer = program => program.semanticSpec.layers.find(entry => entry.id === "main");
const bars = program => program.graphicSpec.objects.main.items;
const YEARS = 4;

test("a number field opposite a summary draws one bar a value through every door", () => {
  const plotted = start().createBarPlot({ id: "main", x: "year", y: { field: "v", aggregate: "sum" } });
  const summarized = () => start().createBarPlot({ id: "main", x: "region", y: { field: "v", aggregate: "sum" } });
  const doors = {
    createBarPlot: plotted,
    "encodeX on a summarized bar": summarized().encodeX({ field: "year" }),
    "editPlot x": summarized().editPlot({ x: "year" }),
    "encodeY then encodeX": start().createBarMark({ id: "main", data: "d" }).encodeY({ field: "v", aggregate: "sum" }).encodeX({ field: "year" }),
    "encodeX then encodeY": start().createBarMark({ id: "main", data: "d" }).encodeX({ field: "year" }).encodeY({ field: "v", aggregate: "sum" })
  };
  for (const [door, program] of Object.entries(doors)) {
    assert.equal(bars(program).length, YEARS, door);
    assert.equal(layer(program).encoding.x.field, "year", door);
    assert.notEqual(layer(program).encoding.x.fieldType, "quantitative", door);
    assert.equal(layer(program).encoding.y.aggregate, "sum", door);
  }
  // The plot doors draw the same chart.
  assert.ok(sameChart(doors["encodeX on a summarized bar"], doors["editPlot x"]));
  // Horizontal: the bars stand on y.
  const horizontal = start().createBarPlot({ id: "main", y: "year", x: { field: "v", aggregate: "sum" } });
  assert.equal(bars(horizontal).length, YEARS);
  assert.equal(layer(horizontal).encoding.y.field, "year");
});

test("a type stated for the field opposite a summary is kept", () => {
  for (const fieldType of ["ordinal", "temporal"]) {
    const program = start().createBarPlot({ id: "main", x: { field: "year", fieldType }, y: { field: "v", aggregate: "sum" } });
    assert.equal(layer(program).encoding.x.fieldType, fieldType);
    assert.equal(bars(program).length, YEARS);
  }
});

// A bar cannot stand on a continuous position beside a summary. A type the
// author states is never changed silently: every door refuses it alike and
// says how the field is read as categories.
test("a stated quantitative type opposite a summary is refused alike by createBarPlot, editPlot and encodeX", () => {
  const stated = { field: "year", fieldType: "quantitative" };
  const summarized = () => start().createBarPlot({ id: "main", x: "region", y: { field: "v", aggregate: "sum" } });
  for (const run of [
    () => start().createBarPlot({ id: "main", x: stated, y: { field: "v", aggregate: "sum" } }),
    () => summarized().editPlot({ x: stated }),
    () => summarized().encodeX(stated)
  ]) assert.throws(run, /requires a quantitative field opposite a categorical position\. A number field the bars stand on is read as categories/);
  for (const fieldType of ["ordinal", "nominal"]) {
    assert.equal(layer(start().createBarPlot({ id: "main", x: { field: "year", fieldType }, y: { field: "v", aggregate: "sum" } })).encoding.x.fieldType, fieldType);
  }
});

test("encodeY({ aggregate: \"count\" }) keeps the encoded field on a bar and a line, as editPlot does", () => {
  for (const [kind, make] of [
    ["bar", () => start().createBarPlot({ id: "main", x: "region", y: { field: "v", aggregate: "mean" } })],
    ["line", () => start().createLinePlot({ id: "main", x: "year", y: { field: "v", aggregate: "mean" } })]
  ]) {
    const program = make();
    const counted = program.encodeY({ aggregate: "count" });
    assert.equal(layer(counted).encoding.y.field, "v", kind);
    assert.equal(layer(counted).encoding.y.aggregate, "count", kind);
    assert.ok(sameChart(counted, program.editPlot({ aggregate: "count" })), kind);
  }
  // Three regions of eight rows: every bar counts eight.
  const counted = start().createBarPlot({ id: "main", x: "region", y: { field: "v", aggregate: "mean" } }).encodeY({ aggregate: "count" });
  const heights = bars(counted).map(bar => bar.properties.height);
  assert.equal(new Set(heights.map(height => height.toFixed(6))).size, 1);
});

test("a count on a bar binned along x counts its bins", () => {
  const binned = start().createBarPlot({ id: "main", x: { field: "v", bin: {} }, y: { field: "year", aggregate: "mean" } });
  const counted = binned.encodeY({ aggregate: "count" });
  assert.equal(layer(counted).encoding.y.aggregate, "count");
  // The count is of the binned rows: the histogram of the same field draws the same bars.
  const histogram = start().createHistogram({ id: "main", x: "v" });
  assert.deepEqual(bars(counted).map(bar => bar.properties.height), bars(histogram).map(bar => bar.properties.height));
});

test("a count on a point plot is refused with a reason and the chart is untouched", () => {
  for (const program of [
    start().createScatterPlot({ id: "main", x: "year", y: "v" }),
    start().createDotPlot({ id: "main", x: "region", y: { field: "v", aggregate: "mean" } })
  ]) {
    assertRefusedUntouched(program, current => current.encodeY({ aggregate: "count" }), error => {
      const details = getErrorDetails(error);
      return typeof details?.code === "string" && typeof details.reason === "string";
    });
  }
});
