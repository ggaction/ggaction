import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

import { chart } from "ggaction";

// The documentation search as the site runs it (docs/assets/js/docs-search.js)
// over the committed index: the words a person types for a task, and an error
// message pasted whole, find the page that answers first. Every pasted message
// a built-in refusal throws is checked in test/contracts/refusal-contract.test.js.

const context = { document: { querySelector: () => null } };
context.globalThis = context;
vm.runInNewContext(readFileSync(new URL("../../docs/assets/js/docs-search.js", import.meta.url), "utf8"), context);
const index = JSON.parse(readFileSync(new URL("../../docs/search-index.json", import.meta.url), "utf8"));
const first = query => context.ggactionDocsSearch.rank(index, query)[0]?.url;

const TASKS = [
  ["edit chart", "/editing-charts/"],
  ["edit an existing chart", "/editing-charts/"],
  ["sort bars", "/editing-charts/"],
  ["change chart type", "/editing-charts/#one-request-one-line"],
  ["change chart kind", "/editing-charts/#one-request-one-line"],
  ["switch to line chart", "/editing-charts/#one-request-one-line"],
  ["change aggregate", "/reference/actions/charts-data/#changeaggregate"],
  ["change orientation", "/reference/actions/charts-data/#changeorientation"],
  ["change the statistic", "/editing-charts/#one-request-one-line"],
  ["make the chart bigger", "/editing-charts/#one-request-one-line"],
  ["bigger chart", "/editing-charts/#one-request-one-line"],
  ["resize", "/editing-charts/#one-request-one-line"],
  ["move the legend", "/editing-charts/#one-request-one-line"],
  ["reorder categories", "/api/position/category-ordering/"],
  ["sort categories", "/api/position/category-ordering/"],
  ["rename legend title", "/reference/actions/guides/#editlegendtitle"],
  ["filter rows", "/api/data/filtering/"],
  ["canvas-overflow", "/errors-and-recovery/#reasons"],
  ["guide-space", "/errors-and-recovery/#reasons"],
  ["chart-owned", "/errors-and-recovery/#reasons"],
  ["use its owning chart editor", "/errors-and-recovery/#reasons"],
  ["requires more right-margin", "/errors-and-recovery/#reasons"],
  ["pie chart", "/tutorials/polar-arcs/"],
  ["editLegend", "/reference/actions/guides/#editlegend"]
];

test("task words find the page that answers first", () => {
  const misses = TASKS.map(([query, url]) => [query, url, first(query)])
    .filter(([, url, found]) => !found?.startsWith(url));
  assert.deepEqual(misses, []);
});

test("a whole thrown message, recovery sentence included, finds its error row", () => {
  const rows = [{ country: "JP", sales: 1 }, { country: "KR", sales: 2 }];
  const strict = chart().createCanvas({ width: 200, height: 160, layout: "strict" }).createData({ values: rows });
  let message;
  try {
    strict.createBarPlot({ x: "country", y: "sales", color: "country" })
      .editLegend({ position: "right" }).editLegendTitle({ title: "A very long legend title for a small Canvas" });
  } catch (error) { message = error.message; }
  assert.ok(message, "the strict Canvas refuses the legend");
  const found = context.ggactionDocsSearch.rank(index, message)[0];
  assert.equal(found?.url, "/errors-and-recovery/#reasons", message);
});

test("search ranking is the one function the page runs", () => {
  const source = readFileSync(new URL("../../docs/assets/js/docs-search.js", import.meta.url), "utf8");
  assert.match(source, /const \{ searchable, rank \} = globalThis\.ggactionDocsSearch;/);
  assert.match(source, /rank\(searchableSections, input\.value\)/);
});

test("a short thrown message with no quoted name finds the reason table", async () => {
  const { sourceErrorMessages, unshapedMessage } = await import("../../scripts/generate-doc-search-index.js");
  const thrown = [];
  for (const make of [
    () => chart().createData({ values: [{ a: 1 }] }).createTablePlot({}),
    () => chart().createCanvas().createCanvas()
  ]) {
    try { make(); } catch (error) { thrown.push(error.message); }
  }
  assert.ok(thrown.includes("Table requires columns."), JSON.stringify(thrown));
  // Every message the library throws that is not shaped like one is indexed
  // (a template that is all placeholders has nothing to find it by).
  const templates = (await sourceErrorMessages()).filter(unshapedMessage);
  assert.ok(templates.length > 100);
  // An interpolated tail is a sentence of its own when the library throws it.
  const fill = template => template.replace(/<value>/g, "chartPart") + (template.endsWith("<value>") ? "." : "");
  const misses = [...thrown, ...templates.map(fill)].filter(message =>
    !context.ggactionDocsSearch.rank(index, message)[0]?.url.startsWith("/errors-and-recovery/"));
  assert.deepEqual(misses.slice(0, 20), [], `${misses.length} thrown messages find no error table`);
});
