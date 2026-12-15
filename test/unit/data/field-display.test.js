import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { serializeProgram, deserializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";
import { describe } from "../../../src/live/chart.js";

// A field's display name and format are declared once, with its data, and
// read wherever the field is shown: axis and legend titles, value labels and
// tooltips. A transform's own field (a count, a density) keeps its own name.
const rows = [{ c: "a", g: "x", v: 1200.5 }, { c: "b", g: "y", v: 3000 }, { c: "c", g: "x", v: 2500 }];
const schema = { fields: [
  { name: "c", storageType: "string", title: "Region" },
  { name: "g", storageType: "string", title: "Segment" },
  { name: "v", storageType: "number", title: "Revenue", format: "$,.0f" }
] };
const data = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "d", values: rows, schema });
const texts = program => [...renderToSVG(program).matchAll(/>([^<>]+)<\/text>/g)].map(match => match[1]);

test("axis titles, legend titles and value labels read the declared title and format", () => {
  const bars = texts(data().createBarPlot({ id: "m", x: "c", y: "v", color: "g" }));
  for (const text of ["Region", "mean(Revenue)", "Segment", "$1,000", "$3,000"]) assert.ok(bars.includes(text), text);
  const points = texts(data().createScatterPlot({ id: "m", x: "c", y: "v", size: "v" }));
  assert.ok(points.includes("Revenue") && points.includes("$1,500"), JSON.stringify(points));
  assert.ok(texts(data().createScatterPlot({ id: "m", x: "v", y: "v", color: "v" })).filter(text => text === "Revenue").length >= 3);
});

test("an authored title or format wins; a derived dataset passes its source's fields through", () => {
  const authored = texts(data().createBarPlot({ id: "m", x: "c", y: "v" }).editYAxisLabels({ format: ".1f" }).editYAxisTitle({ text: "USD" }));
  assert.ok(authored.includes("USD") && authored.includes("1000.0"), JSON.stringify(authored));
  const filtered = data().filterData({ id: "f", source: "d", field: "v", op: "gt", value: 0 }).createBarPlot({ id: "m", data: "f", x: "c", y: "v" });
  assert.ok(texts(filtered).includes("Region"));
});

test("the declaration is saved with the data and a bad one is refused where it is written", () => {
  const program = data().createBarPlot({ id: "m", x: "c", y: "v" });
  assert.deepEqual(deserializeProgram(serializeProgram(program)).graphicSpec, program.graphicSpec);
  assert.throws(() => chart().createData({ values: rows, schema: { fields: [{ name: "v", storageType: "number", format: "dollars" }] } }), /format/);
  assert.throws(() => chart().createData({ values: rows, schema: { fields: [{ name: "v", storageType: "number", title: "" }] } }),
    error => getErrorDetails(error).reason === "bad-value");
});

test("a tooltip shows the declared title and format", () => {
  const program = data().createBarPlot({ id: "m", x: "c", y: "v" });
  assert.equal(describe({ fields: { c: "a", v: 1200.5 } }, {}, program, "m"), "Region: a\nRevenue: $1,201");
  assert.equal(describe({ fields: { c: "a" } }, {}), "c: a");
});
