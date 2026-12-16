import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";

const COUNTRIES = ["JP", "KR", "US"];
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: COUNTRIES[index % 3], segment: index % 2 === 0 ? "a" : "b",
  sales: 10 + (index * 7) % 23, units: 1 + (index * 5) % 11, margin: 3 + (index * 3) % 13
}));
const base = chart().createCanvas().createData({ id: "raw", values: rows });
const same = (left, right) => assert.equal(renderToSVG(left), renderToSVG(right));
const refuses = (build, reason) => assert.throws(build, error => {
  assert.equal(getErrorDetails(error)?.reason, reason, error.message);
  return true;
});

test("a measure is { field, aggregate } in every create action that takes a value", () => {
  same(base.createDotPlot({ id: "m", category: "country", value: { field: "sales", aggregate: "mean" } }),
    base.createDotPlot({ id: "m", category: "country", value: "sales", summary: "mean" }));
  same(base.createLollipopPlot({ id: "m", category: "country", value: { field: "sales", aggregate: "median" } }),
    base.createLollipopPlot({ id: "m", category: "country", value: "sales", summary: "median" }));
  same(base.createDumbbellPlot({ id: "m", category: "country",
    start: { field: "units", aggregate: "mean" }, end: { field: "margin", aggregate: "mean" } }),
    base.createDumbbellPlot({ id: "m", category: "country", start: "units", end: "margin", summary: "mean" }));
  for (const create of ["createPiePlot", "createRosePlot", "createRadialBarPlot"]) {
    same(base[create]({ id: "m", category: "country", value: { field: "sales", aggregate: "sum" } }),
      base[create]({ id: "m", category: "country", value: "sales" }));
    same(base[create]({ id: "m", category: "country", value: { field: "sales" } }),
      base[create]({ id: "m", category: "country", value: "sales" }));
    same(base[create]({ id: "m", category: "country", value: { aggregate: "count" } }),
      base[create]({ id: "m", category: "country" }));
  }
});

test("a summary stated twice must agree, and a part of a whole is a count or a sum", () => {
  assert.throws(() => base.createDotPlot({ id: "m", category: "country",
    value: { field: "sales", aggregate: "mean" }, summary: "sum" }), error => {
    assert.match(error.message, /states the summary twice: value\.aggregate "mean" and summary "sum"/);
    assert.equal(getErrorDetails(error)?.optionPath, "value.aggregate");
    return true;
  });
  same(base.createDotPlot({ id: "m", category: "country", value: { field: "sales", aggregate: "mean" }, summary: "mean" }),
    base.createDotPlot({ id: "m", category: "country", value: "sales", summary: "mean" }));
  assert.throws(() => base.createPiePlot({ id: "m", category: "country", value: { field: "sales", aggregate: "mean" } }), error => {
    assert.match(error.message, /requires count without value or sum with value\. Its sectors are parts of a whole/);
    assert.deepEqual(getErrorDetails(error)?.candidates, ["count", "sum"]);
    assert.equal(getErrorDetails(error)?.reason, "not-a-part-of-whole");
    return true;
  });
});

test("editPlot reads the role words the same on every kind", () => {
  const ordinal = { field: "country", fieldType: "ordinal" };
  const plots = {
    bar: [base.createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } }),
      (field, aggregate) => base.createBarPlot({ id: "m", x: "country", y: { field, aggregate } })],
    horizontalBar: [base.createBarPlot({ id: "m", y: "country", x: { field: "sales", aggregate: "sum" } }),
      (field, aggregate) => base.createBarPlot({ id: "m", y: "country", x: { field, aggregate } })],
    line: [base.createLinePlot({ id: "m", x: ordinal, y: { field: "sales", aggregate: "sum" } }),
      (field, aggregate) => base.createLinePlot({ id: "m", x: ordinal, y: { field, aggregate } })],
    dot: [base.createDotPlot({ id: "m", category: "country", value: "sales", summary: "sum" }),
      (field, summary) => base.createDotPlot({ id: "m", category: "country", value: field, summary })],
    lollipop: [base.createLollipopPlot({ id: "m", category: "country", value: "sales", summary: "sum" }),
      (field, summary) => base.createLollipopPlot({ id: "m", category: "country", value: field, summary })]
  };
  for (const [kind, [plot, expected]] of Object.entries(plots)) {
    // One appended line, whatever the chart is.
    same(plot.editPlot({ aggregate: "mean" }), expected("sales", "mean"), `${kind} aggregate`);
    same(plot.editPlot({ summary: "mean" }), expected("sales", "mean"), `${kind} summary`);
    same(plot.editPlot({ value: "units" }), expected("units", "sum"), `${kind} value keeps its summary`);
    same(plot.editPlot({ value: { field: "units", aggregate: "mean" } }), expected("units", "mean"), `${kind} measure`);
    assert.equal(renderToSVG(plot), renderToSVG(plots[kind][0]));
  }
  const bar = plots.bar[0];
  same(bar.editPlot({ category: "segment" }), base.createBarPlot({ id: "m", x: "segment", y: { field: "sales", aggregate: "sum" } }));
  same(bar.editPlot({ value: "units", bar: { fill: "#333333" } }),
    base.createBarPlot({ id: "m", x: "country", y: { field: "units", aggregate: "sum" }, bar: { fill: "#333333" } }));
  same(base.createHistogram({ id: "m", field: "sales" }).editPlot({ value: "units" }), base.createHistogram({ id: "m", field: "units" }));
  same(base.createScatterPlot({ id: "m", x: "units", y: "sales" }).editPlot({ value: "margin" }),
    base.createScatterPlot({ id: "m", x: "units", y: "margin" }));

  const pie = base.createPiePlot({ id: "m", category: "country", value: "sales" });
  same(pie.editPlot({ value: { aggregate: "count" } }), base.createPiePlot({ id: "m", category: "country" }));
  same(pie.editPlot({ summary: "count" }), base.createPiePlot({ id: "m", category: "country" }));
  same(pie.editPlot({ value: "units" }), base.createPiePlot({ id: "m", category: "country", value: "units" }));
  refuses(() => pie.editPlot({ summary: "mean" }), "not-a-part-of-whole");
  refuses(() => base.createScatterPlot({ id: "m", x: "units", y: "sales" }).editPlot({ aggregate: "mean" }), "no-such-role");
  refuses(() => base.createHistogram({ id: "m", field: "sales" }).editPlot({ summary: "mean" }), "no-such-role");
});

test("an authored decision survives a role restated in shared words", () => {
  const authored = base.createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } })
    .orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" })
    .editBarMark({ target: "m", fill: "#663399" });
  const edited = authored.editPlot({ aggregate: "mean" });
  const layer = edited.semanticSpec.layers.find(candidate => candidate.id === "m");
  assert.equal(layer.encoding.y.aggregate, "mean");
  assert.notEqual(layer.encoding.x.categoryOrder, undefined);
  assert.ok(renderToSVG(edited).includes("#663399"));
});
