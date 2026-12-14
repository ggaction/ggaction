import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

const rows = Array.from({ length: 30 }, (_, index) => ({
  group: ["a", "b", "c"][index % 3], kind: ["p", "q"][index % 2], value: 3 + (index * 7) % 11
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const box = () => base().createBoxPlot({ id: "m", x: { field: "group", fieldType: "nominal" }, y: { field: "value" } });
const labelsOf = program => program.semanticSpec.layers.filter(layer => layer.mark?.type === "text" && layer.source !== undefined);

// Labels on a part the new kind does not have are the plot's labels.
for (const to of ["bar", "dot", "lollipop", "line"]) {
  test(`box plot labels follow switchMark to ${to} and show its value`, () => {
    const program = box().createMarkLabels({}).switchMark({ to, aggregate: "max" });
    const [label] = labelsOf(program);
    assert.equal(label.source, "m");
    assert.equal(program.graphicSpec.objects[label.id].items.length, to === "line" ? 1 : 3);
  });
}

test("labels a new kind cannot show are refused with removeMarkLabels", () => {
  const bar = base().createBarPlot({ id: "m", x: "group", y: { field: "value", aggregate: "sum" } });
  // Labels with inferred content are re-inferred: a box labels its median.
  assert.equal(labelsOf(bar.createMarkLabels({}).switchMark({ to: "box" }))[0].source, "mMedian");
  const program = bar.createMarkLabels({ content: "value" });
  let details;
  try { program.switchMark({ to: "box" }); } catch (error) { details = getErrorDetails(error); }
  assert.deepEqual([details?.reason, details?.use], ["labels-not-kept", "removeMarkLabels"]);
  assert.ok(program.removeMarkLabels({}).switchMark({ to: "box" }));
});

// A list of values orders the field it was stated for; a rule orders any.
const PLOTS = {
  bar: program => program.createBarPlot({ id: "m", x: "group", y: { field: "value", aggregate: "sum" } }),
  dot: program => program.createDotPlot({ id: "m", category: "group", value: "value", summary: "mean", orientation: "vertical" }),
  strip: program => program.createStripPlot({ id: "m", x: "group", y: "value" })
};
const order = program => program.semanticSpec.layers.find(layer => layer.id === "m").encoding.x.categoryOrder;
for (const [kind, make] of Object.entries(PLOTS)) {
  test(`${kind}: a new category releases a values order and keeps a rule`, () => {
    const listed = make(base()).orderCategories({ values: ["c", "a", "b"] }).editPlot({ category: "kind" });
    assert.equal(order(listed), undefined);
    // The listed order waits for its field and comes back with it.
    assert.deepEqual(order(listed.editPlot({ category: "group" })).values, ["c", "a", "b"]);
    const ruled = make(base()).orderCategories({ by: "category", direction: "descending" }).editPlot({ category: "kind" });
    assert.deepEqual(order(ruled), { by: "category", direction: "descending" });
    // A stored list skips values the revised data no longer has, through a rebuild too.
    const dropped = make(base()).orderCategories({ values: ["c", "a", "b"] })
      .reviseData({ source: "raw", values: rows.filter(row => row.group !== "a") }).editPlot({ category: "group" });
    assert.deepEqual(order(dropped).values, ["c", "a", "b"]);
    assert.throws(() => make(base()).reviseData({ source: "raw", values: rows.filter(row => row.group !== "a") })
      .orderCategories({ values: ["c", "a", "b"] }), error => getErrorDetails(error).code === "invalid-value");
  });
}

test("labels created without content follow what the new mark shows", () => {
  const rows = ["A", "B"].flatMap(country => [2020, 2021].map(year => ({ country, year: String(year), sales: year - 2000 })));
  const line = chart().createCanvas({ width: 400, height: 300 }).createData({ id: "d", values: rows })
    .createLinePlot({ id: "main", x: "year", y: "sales", color: "country" }).createMarkLabels({});
  for (const [to, expected] of [["bar", { content: "value" }], ["dot", { field: "sales" }]]) {
    const text = line.switchMark({ to, color: false }).semanticSpec.layers.find(layer => layer.id === "main-labels").encoding.text;
    assert.deepEqual({ content: text.content, field: text.field }, { content: undefined, field: undefined, ...expected }, to);
  }
  const named = line.removeMarkLabels({ target: "main-labels" }).createMarkLabels({ field: "sales" });
  assert.equal(named.switchMark({ to: "bar", color: false }).semanticSpec.layers.find(layer => layer.mark.type === "text").encoding.text.field, "sales");
});
