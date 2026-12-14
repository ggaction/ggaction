import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A mark filter on a field states which rows to show. Where each drawn mark
// summarizes several rows (a mean, a total, a box, a bin), the rows are kept
// before they are summarized, whatever the kind of plot, and the filter keeps
// doing so when the plot is rebuilt or its data changes. The oracle is the
// same plot drawn from rows filtered by hand, plus summaries written out here.

const rows = [
  { region: "North", kind: "a", sales: 10 }, { region: "North", kind: "b", sales: 30 },
  { region: "North", kind: "c", sales: 50 }, { region: "South", kind: "a", sales: 20 },
  { region: "South", kind: "b", sales: 60 }, { region: "South", kind: "c", sales: 90 },
  { region: "East", kind: "c", sales: 40 }, { region: "East", kind: "a", sales: 8 },
  { region: "East", kind: "b", sales: 14 }
];
const keep = { field: "kind", op: "oneOf", values: ["a", "b"] };
const kept = values => values.filter(row => row.kind !== "c");

const base = values => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values });
const PLOTS = {
  dot: program => program.createDotPlot({ id: "main", category: "region", value: "sales", summary: "mean" }),
  lollipop: program => program.createLollipopPlot({ id: "main", category: "region", value: "sales", summary: "sum" }),
  bar: program => program.createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }),
  pie: program => program.createPiePlot({ id: "main", category: "region", value: "sales", aggregate: "sum" }),
  box: program => program.createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } }),
  histogram: program => program.createHistogram({ id: "main", field: "sales" })
};
const drawn = program => program.graphicSpec.objects.main.items.map(item => item.properties);
const layerRows = program => {
  const data = program.semanticSpec.layers.find(layer => layer.id === "main").data;
  return program.semanticSpec.datasets.find(dataset => dataset.id === data).values;
};

for (const [kind, make] of Object.entries(PLOTS)) {
  test(`a ${kind} filtered by a field its marks do not carry draws the summaries of the kept rows`, () => {
    const filtered = make(base(rows)).filterMarks(keep);
    assert.deepEqual(drawn(filtered), drawn(make(base(kept(rows)))));
    assert.deepEqual(drawn(filtered.removeMarkFilter({ target: "main" })), drawn(make(base(rows))));
  });

  test(`a filtered ${kind} keeps the rows it names when its data changes`, () => {
    const grown = [...rows, { region: "East", kind: "c", sales: 130 }, { region: "North", kind: "a", sales: 120 }];
    const revised = make(base(rows)).filterMarks(keep).reviseData({ values: grown });
    assert.deepEqual(drawn(revised), drawn(make(base(kept(grown)))));
  });
}

test("filtered rows change the summarized value, not only the number of marks", () => {
  const means = program => Object.fromEntries(layerRows(program).map(row => [row.region, row.__main_value]));
  const dot = PLOTS.dot(base(rows));
  assert.deepEqual(means(dot), { North: 30, South: (20 + 60 + 90) / 3, East: (40 + 8 + 14) / 3 });
  assert.deepEqual(means(dot.filterMarks(keep)), { North: 20, South: 40, East: 11 });
  // A field the marks do carry still selects whole marks.
  assert.deepEqual(means(dot.filterMarks(keep).filterMarks({ field: "region", op: "oneOf", values: ["North", "East"] })),
    { North: 20, East: 11 });
});

test("switching a filtered strip plot to a summary plot summarizes the kept rows", () => {
  const strip = values => base(values).createStripPlot({ id: "main", x: "region", y: "sales" });
  for (const to of ["lollipop", "pie", "dot", "box", "bar"]) {
    const request = { to, ...(to === "box" ? {} : { aggregate: to === "dot" ? "mean" : "sum" }) };
    assert.deepEqual(drawn(strip(rows).filterMarks(keep).switchMark(request)),
      drawn(strip(kept(rows)).switchMark(request)), to);
  }
});

test("a summary plot rebuilt with another category keeps filtering its rows", () => {
  const filtered = PLOTS.dot(base(rows)).filterMarks(keep).editPlot({ target: "main", category: "kind" });
  const sums = Object.fromEntries(layerRows(filtered).map(row => [row.kind, row.__main_value]));
  assert.deepEqual(sums, { a: (10 + 20 + 8) / 3, b: (30 + 60 + 14) / 3 });
});

test("removing a plot filtered beneath its summary releases the filtered rows", () => {
  for (const kind of ["dot", "box"]) {
    const removed = PLOTS[kind](base(rows)).filterMarks(keep).removeMark({ target: "main" });
    assert.deepEqual(removed.semanticSpec.datasets.map(dataset => dataset.id), ["rows"], kind);
  }
});

test("a drawn-channel filter joined to a rows filter is refused with the call that releases it", () => {
  const filtered = PLOTS.dot(base(rows)).filterMarks(keep);
  assert.throws(() => filtered.filterMarks({ channel: "x", op: "gt", value: 25 }), error => {
    const details = getErrorDetails(error);
    return details.reason === "selection-grain" && details.use === "removeMarkFilter";
  });
  const released = filtered.removeMarkFilter({ target: "main" }).filterMarks({ channel: "x", op: "gt", value: 25 });
  assert.equal(released.graphicSpec.objects.main.items.length, 2);
});
