import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { compositionChannel } from "../../../../src/selectors/plotComposition.js";

// A mark filter hides rows; the categories of the field are still the field's.
// Ordering them names any category the plot's rows have, and an order that
// follows the plot's own summary works the same with or without the filter.

const rows = [
  ["North", "a", 8], ["North", "b", 6], ["South", "a", 30], ["South", "b", 2],
  ["East", "a", 12], ["East", "b", 9], ["West", "a", 4], ["West", "b", 1]
].map(([region, kind, sales], index) => ({ id: `r${index}`, region, kind, sales }));
const ALL = ["West", "East", "South", "North"];

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows, keyField: "id" });
const KINDS = {
  bar: () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }),
  line: () => base().createLinePlot({ id: "main", x: "region", y: { field: "sales", aggregate: "mean" } }),
  strip: () => base().createStripPlot({ id: "main", x: "region", y: "sales" }),
  dot: () => base().createDotPlot({ id: "main", category: "region", value: "sales", summary: "mean", orientation: "vertical" }),
  lollipop: () => base().createLollipopPlot({ id: "main", category: "region", value: "sales", summary: "sum", orientation: "vertical" }),
  box: () => base().createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } }),
  pie: () => base().createPiePlot({ id: "main", category: "region", value: "sales" })
};
const domain = program => {
  const encoding = program.semanticSpec.layers.find(layer => layer.id === "main").encoding;
  return program.resolvedScales[(encoding.theta ?? encoding.x).scale].domain;
};
const FILTERS = {
  "hiding categories": { field: "region", op: "oneOf", values: ["North", "South"] },
  "hiding rows beneath the summary": { field: "kind", op: "oneOf", values: ["a"] }
};

for (const [kind, make] of Object.entries(KINDS)) {
  for (const [label, filter] of Object.entries(FILTERS)) {
    test(`${kind}: a list naming a category the filter hides is accepted (${label}) and holds when the filter goes`, () => {
      const filtered = make().filterMarks(filter);
      const ordered = filtered.orderCategories({ values: ALL });
      assert.deepEqual(domain(ordered), ALL.filter(value => domain(filtered).includes(value)));
      assert.deepEqual(domain(ordered.removeMarkFilter()), ALL);
      assert.deepEqual(domain(make().orderCategories({ values: ALL })), ALL);
    });

    test(`${kind}: a value no row has is still refused under a filter (${label})`, () => {
      const filtered = make().filterMarks(filter);
      let error;
      try { filtered.orderCategories({ values: ["Mars", ...ALL] }); } catch (caught) { error = caught; }
      assert.match(error?.message ?? "", /Unknown category order value "Mars"/);
      const details = getErrorDetails(error);
      assert.equal(details.code, "invalid-value");
      assert.deepEqual([...details.candidates].sort(), [...ALL].sort());
    });
  }
}

for (const kind of ["bar", "line", "dot", "lollipop", "pie"]) {
  test(`${kind}: an order that follows the plot's summary works the same under a mark filter`, () => {
    for (const filter of Object.values(FILTERS)) {
      const filtered = KINDS[kind]().filterMarks(filter);
      const followed = filtered.orderCategories({ direction: "descending" });
      assert.deepEqual(domain(followed.removeMarkFilter()), domain(KINDS[kind]().orderCategories({ direction: "descending" })));
    }
  });
}

test("a mark filter changes no channel's meaning: a filtered dot still draws mean(sales)", () => {
  for (const filter of Object.values(FILTERS)) {
    const filtered = KINDS.dot().filterMarks(filter);
    const layer = filtered.semanticSpec.layers.find(candidate => candidate.id === "main");
    const meaning = compositionChannel(filtered, layer.encoding.y, layer.data);
    assert.equal(meaning.field, "sales");
    assert.deepEqual(meaning.measurement.operations, ["mean"]);
  }
});
