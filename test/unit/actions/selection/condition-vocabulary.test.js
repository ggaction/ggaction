import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { inspectProgram } from "ggaction/inspection";
import { renderToSVG } from "ggaction/svg";

// One condition vocabulary: filterData, filterMarks and highlightMarks each
// read a condition written in row-filter words (oneOf, noneOf, range,
// predicate) or in selector words (op with value, values or min/max). A row
// filter that names a plot drawn from its rows filters what that plot draws.

const rows = ["JP", "KR", "US", "DE"].flatMap((country, index) => ["a", "b"].map((segment, s) =>
  ({ country, segment, units: index * 3 + s + 1, sales: 40 + index * 30 + s * 11 })));
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const bars = () => base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } });
const shown = program => [...renderToSVG(program).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(match => match[1])
  .filter(text => ["JP", "KR", "US", "DE"].includes(text));
const highlighted = program => Object.keys(program.materializationConfigs.highlights ?? {});

test("filterData names its rows itself and filters what the plot it targets draws", () => {
  // Without a target a filtered dataset is a subset for labels or a layer: nothing drawn changes.
  const subset = bars().filterData({ field: "country", oneOf: ["JP", "KR"] });
  assert.equal(subset.semanticSpec.datasets.at(-1).id, "dFiltered");
  assert.deepEqual(shown(subset), ["JP", "KR", "US", "DE"]);
  for (const request of [
    { field: "country", oneOf: ["JP", "KR"] },
    { id: "f", field: "country", oneOf: ["JP", "KR"] },
    { field: "country", op: "oneOf", values: ["JP", "KR"] },
    { field: "country", values: ["JP", "KR"] }
  ]) {
    const filtered = bars().filterData({ ...request, target: "m" });
    assert.deepEqual(shown(filtered), ["JP", "KR"], JSON.stringify(request));
    assert.equal(inspectProgram(filtered).findings.some(finding => finding.code === "unused-resource"), false);
  }
  assert.deepEqual(shown(bars().filterData({ target: "m", field: "country", op: "neq", value: "JP" })), ["KR", "US", "DE"]);
  // A plot that draws rows it derived (a gradient's profile) is drawn from the filtered rows too.
  const gradient = base().createGradientPlot({ id: "m", x: "country", y: "sales" });
  // The refusal on a composite mark names filterData with the plot, and following it filters what is drawn.
  assert.throws(() => gradient.filterMarks({ field: "country", op: "neq", value: "JP" }), error => {
    const details = getErrorDetails(error);
    return details.use === "filterData" && details.target === "m" && /filterData\(\{ target: "m"/.test(error.message);
  });
  assert.deepEqual(shown(gradient.filterData({ target: "m", field: "country", op: "neq", value: "JP" })), ["KR", "US", "DE"]);
  assert.throws(() => bars().filterData({ target: "zz", field: "country", oneOf: ["JP"] }),
    error => getErrorDetails(error).candidates?.includes("m"));
});

test("filterMarks and highlightMarks read row-filter words and flat selector words", () => {
  const marks = program => (renderToSVG(program).match(/<rect /g) ?? []).length;
  const all = marks(bars());
  assert.equal(marks(bars().filterMarks({ field: "country", oneOf: ["JP", "KR"] })), all - 2);
  assert.equal(marks(bars().filterMarks({ field: "country", noneOf: ["JP"] })), all - 1);
  assert.equal(marks(bars().filterMarks({ field: "country", predicate: { op: "eq", value: "US" } })), all - 3);
  for (const request of [
    { select: { field: "country", op: "eq", value: "US" } },
    { field: "country", op: "eq", value: "US" },
    { field: "country", oneOf: ["US"] },
    { field: "country", predicate: { op: "eq", value: "US" } },
    { field: "country", where: { op: "eq", value: "US" } }
  ]) assert.deepEqual(highlighted(bars().highlightMarks(request)), ["mSelection"], JSON.stringify(request));
  assert.throws(() => bars().highlightMarks({ field: "country", op: "eq", value: "US", select: { field: "country", op: "eq", value: "JP" } }),
    error => getErrorDetails(error).reason === "bad-value");
});

test("a highlight that names no mark takes the marks its plot owns, as naming the plot does", () => {
  const fitted = base().createScatterPlot({ id: "m", x: "units", y: "sales" }).createRegression();
  const select = { field: "segment", op: "eq", value: "a" };
  assert.deepEqual(highlighted(fitted.highlightMarks({ select })), highlighted(fitted.highlightMarks({ target: "m", select })));
  assert.ok(highlighted(fitted.highlightMarks({ select })).length > 1);
});

test("editRegressionLine takes the line's colour as stroke or color", () => {
  const fitted = base().createScatterPlot({ id: "m", x: "units", y: "sales" }).createRegression();
  for (const word of ["stroke", "color"]) assert.match(renderToSVG(fitted.editRegressionLine({ [word]: "crimson" })), /crimson/);
});
