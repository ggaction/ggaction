import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { getErrorDetails } from "ggaction/diagnostics";

import { renderToSVG } from "../../src/renderers/svg.js";
import { CHART_KINDS, ROWS } from "../support/appendOnly/requests.js";

// The "One request, one line" table of docs/editing-charts.md, run on every
// chart kind it names. A row works on every kind unless its note says which
// kind refuses; a refusal is typed and the call in its `use` exists. A row
// added to the table without a case here fails, so the table cannot claim a
// call nobody ran.

const hub = readFileSync(new URL("../../docs/editing-charts.md", import.meta.url), "utf8");
const table = hub.split("## One request, one line")[1].split(/\n## /)[0];
const ROWS_OF_TABLE = table.split("\n").filter(line => /^\| [^-`|][^|]*\| `/.test(line))
  .map(line => ({ request: line.split("|")[1].trim(), line }));

const AXES = ["bar", "line", "scatter", "histogram", "dot", "lollipop", "box", "violin", "ecdf"];
const NO_LEGEND_FIELD = ["bar", "histogram", "dot", "lollipop", "box", "violin"];

// request → [call, kinds it applies to (default all), kinds its note says refuse]
const CASES = {
  "Set or change the title": [p => p.editTitle({ text: "Sales" })],
  "Set or change an axis title": [p => p.editXAxisTitle({ text: "X" }).editYAxisTitle({ text: "Y" }), AXES],
  "Give every mark one color": [p => p.encodeColor({ value: "#dc2626" })],
  "Color by a field": [p => p.encodeColor({ field: "segment" }), undefined, ["pie"]],
  "Change opacity": [p => p.encodeOpacity({ value: 0.5 })],
  "Order categories by what the plot shows": [p => p.orderCategories({ direction: "descending" }),
    ["bar", "dot", "lollipop", "pie"]],
  "Order categories by another measure": [p => p.orderCategories({ by: { field: "price", aggregate: "mean" },
    direction: "descending" }), ["bar", "dot", "lollipop", "box", "violin", "pie"]],
  "Show another statistic (aggregate) of the same field": [p => p.encodeY({ aggregate: "mean" }), ["bar", "line"]],
  "Change or switch the chart type, such as to a line or dot chart": [(p, kind) =>
    p.switchMark(["histogram", "ecdf"].includes(kind) ? { to: "line", x: "country" } : { to: "line" })],
  "Show only some marks": [p => p.filterMarks({ field: "country", op: "neq", value: "US" }).removeMarkFilter()],
  "Add data labels": [p => p.createMarkLabels()],
  "Add a reference line": [(p, kind) => p.createReferenceLine({ y: kind === "ecdf" ? 0.5 : 100 }), AXES],
  "Add or take off a trend line (scatter plot)": [p => p.createRegression().removeRegression(), ["scatter"]],
  "Facet by another field, or return to one chart": [p => p.facet({ field: "segment" }).removeFacet()],
  "Add a note": [p => p.createAnnotation({ text: "Note", space: "screen", x: 40, y: 40 })],
  "Move or create the legend": [p => p.editLegend({ position: "bottom" }), undefined, NO_LEGEND_FIELD],
  "Style axis labels": [p => p.editXAxisLabels({ fontSize: 12, color: "#333333" })
    .editYAxisLabels({ fontSize: 12, color: "#333333" }), AXES],
  "Style the grid": [p => p.editHorizontalGrid({ color: "#eeeeee" }).editVerticalGrid({ color: "#eeeeee" }), AXES],
  "Resize": [p => p.editCanvas({ width: 800, height: 500 })],
  "Tighten margins to the content": [p => p.fitCanvas()],
  "Change the theme": [p => p.applyTheme({ theme: "dark" })],
  "Replace the rows": [p => p.reviseData({ values: ROWS.slice(0, 60) })],
  "Remove a guide": [p => p.removeTitle().removeLegend().removeGrid()]
};

test("every row of the editing hub table has a case", () => {
  assert.deepEqual(ROWS_OF_TABLE.map(row => row.request).filter(request => !(request in CASES)), []);
  assert.ok(ROWS_OF_TABLE.length >= 20);
});

for (const { request, line } of ROWS_OF_TABLE) {
  const [call, kinds = Object.keys(CHART_KINDS), refused = []] = CASES[request] ?? [];
  if (call === undefined) continue;
  test(`hub row "${request}" works on the kinds it names`, () => {
    const breaches = [];
    for (const kind of kinds) {
      let result;
      try { result = call(CHART_KINDS[kind](), kind); }
      catch (error) { result = error; }
      if (refused.includes(kind)) {
        const details = getErrorDetails(result) ?? {};
        if (!(result instanceof Error)) breaches.push(`${kind}: the note says refused, but the call ran`);
        else if (details.code === undefined || details.code === "action-failed") breaches.push(`${kind}: untyped ${result.message}`);
        else if (details.use !== undefined && typeof CHART_KINDS[kind]()[details.use] !== "function") {
          breaches.push(`${kind}: use ${details.use} is not on the program`);
        }
      } else if (result instanceof Error) {
        breaches.push(`${kind}: ${result.message}`);
      } else {
        assert.match(renderToSVG(result), /<svg/);
      }
    }
    assert.deepEqual(breaches, []);
    if (refused.length > 0) assert.match(line, /\(/, "a row some kinds refuse says so in a note");
  });
}

test("hub rule 3: editLegend creates a legend for a field and names encodeColor without one", () => {
  const legendless = CHART_KINDS.scatter().removeLegend();
  const created = legendless.editLegend({ position: "bottom" });
  assert.ok(Object.keys(created.guideConfigs.legend ?? {}).length > 0 ||
    Object.keys(created.graphicSpec.objects).some(id => /Legend/.test(id)));
  assert.throws(() => CHART_KINDS.bar().editLegend({ position: "bottom" }), error =>
    getErrorDetails(error)?.reason === "missing-resource" && getErrorDetails(error)?.use === "encodeColor");
  assert.match(hub, /`editLegend` creates the legend of a field shown by color, stroke, shape,\s+or size/);
});
