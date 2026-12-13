import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "ggaction";

const COUNTRIES = ["JP", "KR", "US", "DE"];
const rows = Array.from({ length: 48 }, (_, i) => ({
  country: COUNTRIES[i % 4],
  group: ["a", "b"][i % 2],
  sales: i === 7 ? 90 : 10 + (i * 7) % 23,
  units: i === 9 ? 80 : 1 + (i * 5) % 17,
  weight: 3 + (i * 11) % 19
}));
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const stroke = (program, id) => program.graphicSpec.objects[id].items[0].properties.stroke;
const fill = (program, id) => program.graphicSpec.objects[id].items[0].properties.fill;
const layer = (program, id) => program.semanticSpec.layers.find(candidate => candidate.id === id);
const grids = program => Object.entries(program.guideConfigs.grid ?? {})
  .filter(([, config]) => config !== undefined).map(([direction]) => direction);

test("an axis several measures share names each of them until the author titles it", () => {
  const bar = base().createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } });
  const line = { id: "trend", x: "country", y: { field: "weight", aggregate: "mean" }, guides: false };
  const layered = bar.createLinePlot(line);
  assert.equal(layered.semanticSpec.guides.axis.y.title, "sum(sales) / mean(weight)");

  // Every later request that redraws the axis reads the same title rule.
  const ordered = layered.orderCategories({ target: "main", by: { field: "sales", aggregate: "sum" } });
  assert.equal(ordered.semanticSpec.guides.axis.y.title, "sum(sales) / mean(weight)");
  const revised = layered.editPlot({ target: "main", aggregate: "mean" });
  assert.deepEqual(revised.semanticSpec.guides.axis.y.title.split(" / ").sort(), ["sales", "weight"]);

  assert.equal(layered.removeMark({ target: "trend" }).semanticSpec.guides.axis.y.title, "sum(sales)");
  const titled = bar.editYAxisTitle({ text: "Revenue" }).createLinePlot(line);
  assert.equal(titled.semanticSpec.guides.axis.y.title, "Revenue");
});

test("a grid the author removed stays removed when the plot is turned or switched", () => {
  const plots = {
    bar: base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } }),
    violin: base().createViolinPlot({ id: "m", x: "country", y: "sales" }),
    line: base().createLinePlot({ id: "m", x: "country", y: { field: "sales", aggregate: "mean" } }),
    dot: base().createDotPlot({ id: "m", category: "country", value: "sales" })
  };
  for (const [kind, plot] of Object.entries(plots)) {
    assert.equal(grids(plot).length, 1, `${kind} draws a grid`);
    assert.equal(grids(plot.editPlot({ orientation: "horizontal" })).length, 1, `${kind} keeps its grid when turned`);
    const bare = plot.removeGrid();
    const turned = bare.editPlot({ orientation: "horizontal" });
    assert.deepEqual(grids(turned), [], `${kind} turned`);
    assert.deepEqual(grids(turned.editPlot({ orientation: "vertical" })), [], `${kind} turned back`);
    assert.deepEqual(grids(bare.switchMark({ to: "lollipop" })), [], `${kind} switched`);
  }
});

test("paint given to a part of a box plot is kept by every later box-plot edit", () => {
  const box = base().createBoxPlot({ id: "bx", x: "country", y: "sales" });
  const painted = box
    .editRuleMark({ target: "bxMedian", stroke: "#dc2626", strokeWidth: 3 })
    .editRuleMark({ target: "bxWhisker", stroke: "#16a34a" })
    .editRuleMark({ target: "bxWhiskerLowerCap", stroke: "#9333ea" })
    .editPointMark({ target: "bxOutliers", fill: "#2563eb" })
    .editBarMark({ target: "bx", fill: "#f59e0b" });
  const expected = { bxMedian: "#dc2626", bxWhisker: "#16a34a", bxWhiskerLowerCap: "#9333ea", bxWhiskerUpperCap: stroke(box, "bxWhiskerUpperCap") };
  const edits = {
    "editBoxPlot measure": program => program.editBoxPlot({ target: "bx", y: "units" }),
    "editBoxPlot category": program => program.editBoxPlot({ target: "bx", x: "group" }),
    "editBoxPlot whisker rule": program => program.editBoxPlot({ target: "bx", whisker: { type: "minmax" } }),
    "editPlot measure": program => program.editPlot({ target: "bx", y: "units" }),
    "editPlot turn": program => program.editPlot({ target: "bx", orientation: "horizontal" })
  };
  for (const [name, edit] of Object.entries(edits)) {
    const next = edit(painted);
    for (const [id, color] of Object.entries(expected)) assert.equal(stroke(next, id), color, `${name}: ${id}`);
    assert.equal(fill(next, "bx"), "#f59e0b", `${name}: box`);
    if (next.graphicSpec.objects.bxOutliers !== undefined) assert.equal(fill(next, "bxOutliers"), "#2563eb", `${name}: outliers`);
  }
  assert.equal(layer(edits["editBoxPlot measure"](painted), "bxOutliers").encoding.y.field, "units");
  // The plot the edits started from is unchanged.
  assert.equal(stroke(box, "bxMedian"), "#1f2937");
});

test("a box-plot edit that states a part's paint states it for that part", () => {
  const painted = base().createBoxPlot({ id: "bx", x: "country", y: "sales" })
    .editRuleMark({ target: "bxWhisker", stroke: "#16a34a" })
    .editRuleMark({ target: "bxMedian", stroke: "#dc2626" });
  const whisker = painted.editBoxPlot({ target: "bx", whisker: { stroke: "#000000" } });
  for (const id of ["bxWhisker", "bxWhiskerLowerCap", "bxWhiskerUpperCap"]) assert.equal(stroke(whisker, id), "#000000");
  assert.equal(stroke(whisker, "bxMedian"), "#dc2626");
  assert.equal(stroke(painted.editBoxPlot({ target: "bx", median: { stroke: "#0f172a" } }), "bxMedian"), "#0f172a");
  // A width stated for the median leaves the colour it was painted.
  const thin = painted.editBoxPlot({ target: "bx", median: { strokeWidth: 1 } });
  assert.equal(stroke(thin, "bxMedian"), "#dc2626");
  assert.equal(thin.graphicSpec.objects.bxMedian.items[0].properties.strokeWidth, 1);
});

test("an error bar keeps the paint of its own parts and an error-bar edit states all of them", () => {
  const bars = base()
    .createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "mean" } })
    .createErrorBar({ id: "eb", x: { field: "country" }, y: { field: "sales" } });
  const parts = ["eb", "ebLowerCap", "ebUpperCap"].filter(id => bars.graphicSpec.objects[id] !== undefined);
  assert.ok(parts.length > 1, "the error bar draws caps");
  const original = stroke(bars, "eb");
  const painted = bars.editRuleMark({ target: "eb", stroke: "#dc2626" });
  const resized = painted.editErrorBar({ target: "eb", capSize: 12 });
  assert.equal(stroke(resized, "eb"), "#dc2626");
  for (const id of parts.slice(1)) assert.equal(stroke(resized, id), original);
  const restated = painted.editErrorBar({ target: "eb", stroke: "#111827" });
  for (const id of parts) assert.equal(stroke(restated, id), "#111827");
});

test("a role restated on a summarized plot is typed from the rows the plot was made from", () => {
  const editors = { createBoxPlot: "editBoxPlot", createViolinPlot: "editViolinPlot", createGradientPlot: "editGradientPlot" };
  for (const [create, edit] of Object.entries(editors)) {
    const plot = base()[create]({ id: "p", x: "country", y: "sales" });
    for (const x of ["group", { field: "group" }]) {
      const next = plot[edit]({ target: "p", x });
      const encoding = layer(next, "p").encoding;
      assert.equal(encoding.x.field, "group", `${edit} category`);
      assert.deepEqual(next.resolvedScales[encoding.x.scale].domain, ["a", "b"], `${edit} domain`);
    }
    const turned = plot[edit]({ target: "p", x: "sales", y: "country" });
    assert.equal(layer(turned, "p").encoding.y.field, "country", `${edit} turned`);
    assert.deepEqual(turned.resolvedScales[layer(turned, "p").encoding.y.scale].domain, COUNTRIES, `${edit} turned domain`);
  }
});

test("outlier fill is stated like every other box part and kept by later plot edits", () => {
  const outlierRows = rows.map((row, i) => ({ ...row, sales: i === 5 ? 140 : i === 9 ? -60 : row.sales }));
  const box = options => chart().createCanvas().createData({ id: "d", values: outlierRows })
    .createBoxPlot({ id: "m", x: { field: "country" }, y: { field: "sales" }, ...options });
  const fills = program => [...new Set(program.graphicSpec.objects.mOutliers.items.map(item => item.properties.fill))];
  assert.deepEqual(fills(box()), ["#111111"]);
  assert.deepEqual(fills(box({ outlier: { fill: "red" } })), ["red"]);
  const edited = box().editBoxPlot({ outlier: { fill: "blue" } });
  assert.deepEqual(fills(edited), ["blue"]);
  assert.deepEqual(fills(edited.editPlot({ orientation: "horizontal" })), ["blue"]);
  assert.deepEqual(fills(box().editPointMark({ target: "mOutliers", fill: "green" }).editBoxPlot({ outlier: { shape: "circle" } })), ["green"]);
  // Outliers colored by a field keep it when another outlier property is edited.
  const encoded = box().encodeColor({ target: "mOutliers", field: "country" }).editBoxPlot({ outlier: { shape: "circle" } });
  assert.equal(encoded.semanticSpec.layers.find(layer => layer.id === "mOutliers").encoding.color.field, "country");
});
