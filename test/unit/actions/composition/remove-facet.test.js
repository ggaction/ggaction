import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";

// Faceting is an edit like any other: an appended removeFacet returns to the
// one chart the facet drew, with everything authored after the facet kept.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, c) => ["a", "b"].flatMap((segment, s) =>
  [2023, 2024].map((year, y) => ({ country, segment, year, units: 3 + c * 5 + s * 3 + y, sales: 20 + c * 11 + s * 7 + y * 5 }))));
const data = canvas => chart().createCanvas(canvas).createData({ id: "d", values: rows });
const bars = canvas => data(canvas).createBarPlot({ id: "bars", x: "country", y: { field: "sales", aggregate: "sum" } });
const points = canvas => data(canvas).createScatterPlot({ id: "points", x: "units", y: "sales" });

const same = (actual, expected, label) => {
  for (const key of ["semanticSpec", "graphicSpec", "resolvedScales", "guideConfigs", "titleConfig"]) {
    assert.deepEqual(actual[key], expected[key], `${label}: ${key}`);
  }
  assert.equal(actual.compositionSpec, undefined, label);
  assert.equal(renderToSVG(actual), renderToSVG(expected), label);
};

const edits = {
  color: program => program.encodeColor({ field: "segment" }),
  aggregate: program => program.editPlot({ aggregate: "mean" }),
  filter: program => program.filterMarks({ field: "country", op: "neq", value: "KR" }),
  title: program => program.createTitle({ text: "Sales by country" }),
  legend: program => program.encodeColor({ field: "segment" }).editLegend({ position: "bottom" }),
  style: program => program.editBarMark({ fill: "#0f766e" })
};

test("chart, facet, edit, removeFacet equals chart, edit", () => {
  for (const [name, edit] of Object.entries(edits)) {
    for (const form of [
      program => program.facet({ field: "segment" }),
      program => program.facet({ field: "year", columns: 1 }),
      program => program.facetGrid({ rows: { field: "segment" }, columns: { field: "year" } })
    ]) {
      const unit = bars();
      same(edit(form(unit)).removeFacet(), edit(unit), name);
    }
  }
});

test("a stated Canvas, an asked size and the parent title come back to the chart", () => {
  const stated = bars({ width: 500, height: 300 }), unit = points();
  same(stated.facet({ field: "segment" }).removeFacet(), stated, "stated");
  same(unit.facet({ field: "segment" }).editCanvas({ width: 900 }).removeFacet(), unit.editCanvas({ width: 900 }), "asked");
  const titled = unit.createTitle({ text: "Before" });
  same(titled.facet({ field: "segment" }).removeFacet(), titled, "title before");
  same(unit.repeatCharts({ channel: "x", fields: ["units", "year"] }).removeFacet(), unit, "repeat");
  same(unit.facet({ field: "country", columns: 2, guides: { axes: "outer" } }).removeFacet(), unit, "outer axes");
  const coloured = unit.encodeColor({ field: "segment" });
  same(coloured.facet({ field: "year", guides: { legend: "shared" } }).removeFacet(), coloured, "shared legend");
});

test("the chart after removeFacet takes further edits like the chart before", () => {
  const unit = bars();
  const unfaceted = unit.facet({ field: "segment" }).encodeColor({ field: "country" }).removeFacet();
  same(unfaceted.editLegend({ position: "top" }).editPlot({ orientation: "horizontal" }),
    unit.encodeColor({ field: "country" }).editLegend({ position: "top" }).editPlot({ orientation: "horizontal" }), "after");
  assert.equal(unfaceted.trace.children.at(-1).op, "removeFacet");
});

test("removeFacet asks for nothing on a chart that is not faceted and refuses options", () => {
  // Like any removal with nothing to remove, the request is recorded and the
  // chart stays as it is.
  const unit = bars(), kept = unit.removeFacet();
  for (const key of ["semanticSpec", "graphicSpec", "resolvedScales", "materializationConfigs"]) assert.equal(kept[key], unit[key]);
  assert.equal(kept.trace.children.at(-1).op, "removeFacet");
  assert.throws(() => bars().facet({ field: "segment" }).removeFacet({ field: "segment" }), error => {
    assert.match(error.message, /^Unknown removeFacet option "field"\./);
    assert.equal(getErrorDetails(error).code, "invalid-option");
    return true;
  });
});

test("removeFacet on a concatenation returns each facet view to its chart", () => {
  const left = points();
  const pair = hconcat({ id: "pair", programs: [
    { id: "left", program: left.facet({ field: "segment" }) },
    { id: "right", program: bars() }
  ] });
  const unfaceted = pair.removeFacet();
  assert.equal(unfaceted.children.left.compositionSpec, undefined);
  assert.deepEqual(unfaceted.children.left.semanticSpec, left.semanticSpec);
  assert.equal(unfaceted.children.right.semanticSpec, pair.children.right.semanticSpec);
  const plain = hconcat({ id: "plain", programs: [{ id: "left", program: points() }, { id: "right", program: bars() }] });
  const unchanged = plain.removeFacet();
  assert.equal(unchanged.graphicSpec, plain.graphicSpec);
  assert.equal(unchanged.children, plain.children);
});
