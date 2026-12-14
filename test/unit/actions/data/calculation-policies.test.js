import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/ChartProgram.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";

test("summary identity policy distinguishes row count from valid numeric values", () => {
  const program = chart()
    .createData({ id: "source", values: [
      { group: "A", value: null },
      { group: "A", value: 2 },
      { group: "B", value: null },
      { group: "B", value: 4 },
      { group: "C", value: null },
      { group: "C", value: null }
    ] })
    .createSummaryData({
      id: "summary",
      groupBy: "group",
      aggregates: [
        { op: "count", as: "count" },
        { op: "valid", field: "value", as: "valid" },
        { op: "sum", field: "value", as: "sum" },
        { op: "mean", field: "value", as: "mean" },
        { op: "median", field: "value", as: "median" }
      ],
      missing: "drop",
      empty: "identity"
    });

  assert.deepEqual(program.semanticSpec.datasets.at(-1).values, [
    { group: "A", count: 2, valid: 1, sum: 2, mean: 2, median: 2 },
    { group: "B", count: 2, valid: 1, sum: 4, mean: 4, median: 4 },
    { group: "C", count: 2, valid: 0, sum: 0, mean: null, median: null }
  ]);
  const report = program.materializationConfigs.calculations.datasets.summary;
  assert.equal(report.owner.id, "summary");
  assert.deepEqual(report.inputs, [{ kind: "data", id: "source" }]);
  assert.deepEqual(
    report.units.find(unit => unit.group.group === "C" && unit.role === "mean"),
    {
      role: "mean",
      group: { group: "C" },
      inputRows: 2,
      usedRows: 0,
      excludedRows: 2,
      excludedByReason: { "missing-value": 2 }
    }
  );
});

test("bin missing policy reports exclusions and includes the final boundary", () => {
  const program = chart()
    .createData({ id: "source", values: [
      { value: 0 }, { value: 5 }, { value: 10 },
      { value: 15 }, { value: 20 }, { value: null }
    ] })
    .createBinData({
      id: "bins",
      field: "value",
      boundaries: [0, 10, 20],
      missing: "drop"
    });

  assert.deepEqual(program.semanticSpec.datasets.at(-1).values.map(row => row.count), [2, 3]);
  assert.deepEqual(program.materializationConfigs.calculations.datasets.bins.units, [{
    role: "count",
    group: {},
    inputRows: 6,
    usedRows: 5,
    excludedRows: 1,
    excludedByReason: { "missing-value": 1 }
  }]);
});

test("calculation reports follow derived revisions and are removed with owners", () => {
  const initial = chart()
    .createData({ id: "source", values: [{ value: 1 }, { value: null }, { value: 3 }] })
    .createSummaryData({
      id: "summary",
      aggregates: [{ op: "sum", field: "value", as: "sum" }],
      missing: "drop",
      empty: "identity"
    });
  const edited = initial.editSummaryData({
    target: "summary",
    aggregates: [{ op: "mean", field: "value", as: "mean" }]
  });
  const current = edited.materializationConfigs.data.summary.summary.current;

  assert.equal(edited.materializationConfigs.calculations.datasets.summary, undefined);
  assert.equal(edited.materializationConfigs.calculations.datasets[current].owner.id, current);
  assert.deepEqual(edited.materializationConfigs.calculations.datasets[current].inputs, [
    { kind: "data", id: "source" }
  ]);

  const removed = edited.removeData({ id: "summary" });
  assert.equal(removed.materializationConfigs.calculations?.datasets?.[current], undefined);
});

test("explicit missing:error rejects nullable statistical inputs atomically", () => {
  const source = chart().createData({
    id: "source",
    values: [{ value: 1 }, { value: null }]
  });
  assert.throws(
    () => source.createIntervalData({
      id: "interval",
      field: "value",
      missing: "error"
    }),
    /is missing/
  );
  assert.equal(source.semanticSpec.datasets.length, 1);
});

test("summary omit policy leaves out the groups whose statistic is undefined", () => {
  const source = chart().createData({ id: "source", values: [
    { group: "A", value: 1 }, { group: "A", value: 5 },
    { group: "B", value: 4 },
    { group: "C", value: 2 }, { group: "C", value: 8 }
  ] });
  const aggregates = [{ op: "stdev", field: "value", as: "spread" }];
  const kept = source.createSummaryData({ id: "summary", groupBy: "group", aggregates });
  assert.deepEqual(kept.semanticSpec.datasets[1].values.map(row => row.group), ["A", "B", "C"]);
  assert.equal(kept.semanticSpec.datasets[1].values[1].spread, undefined);

  const omitted = source.createSummaryData({ id: "summary", groupBy: "group", aggregates, empty: "omit" });
  assert.deepEqual(omitted.semanticSpec.datasets[1].values.map(row => row.group), ["A", "C"]);
  assert.equal(omitted.semanticSpec.datasets[1].transform[0].empty, "omit");
  // A group is kept only when every statistic asked for is defined for it.
  const both = source.createSummaryData({ id: "summary", groupBy: "group", empty: "omit",
    aggregates: [{ op: "mean", field: "value", as: "mean" }, ...aggregates] });
  assert.deepEqual(both.semanticSpec.datasets[1].values.map(row => row.group), ["A", "C"]);
  // A statistic every group defines omits nothing.
  const means = source.createSummaryData({ id: "summary", groupBy: "group", empty: "omit",
    aggregates: [{ op: "mean", field: "value", as: "mean" }] });
  assert.deepEqual(means.semanticSpec.datasets[1].values.map(row => row.group), ["A", "B", "C"]);
  assert.throws(() => source.createSummaryData({ id: "summary", groupBy: "group", aggregates, empty: "drop" }),
    /Summary empty must be "null", "identity" or "omit"\./);
});

test("summary omit policy refuses a statistic no group defines, naming it and a statistic that is defined", () => {
  const source = chart().createData({ id: "source", values: [{ group: "A", value: 1 }, { group: "B", value: 4 }] });
  const request = op => ({ id: "summary", groupBy: "group", empty: "omit", aggregates: [{ op, field: "value", as: "spread" }] });
  let refusal;
  try { source.createSummaryData(request("stdev")); } catch (error) { refusal = error; }
  assert.match(refusal.message, /^The statistic stdev\(value\) is undefined for every one of the 2 groups: it needs at least two finite values of "value" in a group, and no group has two\./);
  assert.match(refusal.message, /createSummaryData\(\{ aggregates: \[\{ op: "mean" \}\] \}\)/);
  assert.deepEqual({ ...getErrorDetails(refusal), candidates: undefined, operation: undefined, action: undefined }, {
    code: "invalid-value", reason: "statistic-undefined", statistic: "stdev", field: "value", use: "createSummaryData",
    candidates: undefined, operation: undefined, action: undefined
  });
  assert.equal(source.createSummaryData(request("mean")).semanticSpec.datasets[1].values.length, 2);
});

test("a mark that needs a number in every row names the summary statistic that left a row without one", () => {
  const rows = [
    { group: "A", value: 1 }, { group: "A", value: 5 }, { group: "B", value: 4 }, { group: "C", value: 2 }, { group: "C", value: 8 }
  ];
  const base = chart().createCanvas({ width: 320, height: 240 }).createData({ id: "source", values: rows });
  const summarized = op => base.createSummaryData({ id: "summary", source: "source", groupBy: "group",
    aggregates: [{ op, field: "value", as: "spread" }] });
  // A point mark with encoders reads every row; a complete plot leaves a row
  // without a value out (its `missing` default) and reports it.
  const scatter = program => program.createPointMark({ id: "points", data: "summary" })
    .encodeX({ field: "group", fieldType: "nominal" }).encodeY({ field: "spread" });
  const plotted = summarized("stdev").createScatterPlot({ id: "points", data: "summary",
    x: { field: "group", fieldType: "nominal" }, y: "spread" });
  assert.equal(plotted.graphicSpec.objects.points.items.length, 2);
  assert.throws(() => summarized("stdev").createScatterPlot({ id: "points", data: "summary", missing: "error",
    x: { field: "group", fieldType: "nominal" }, y: "spread" }), /field "spread" is missing at row 1/);
  const refusalOf = action => { try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; } return undefined; };

  const read = refusalOf(() => scatter(summarized("stdev")));
  assert.equal(read.code, "invalid-value");
  assert.equal(read.reason, "statistic-undefined");
  assert.equal(read.statistic, "stdev");
  assert.equal(read.use, "editSummaryData");
  assert.equal(read.target, "summary");
  assert.match(read.message, /^Field "spread" must contain a finite number at row 1\. The summary "summary" has groups whose stdev\(value\) is undefined/);
  assert.match(read.message, /editSummaryData\(\{ target: "summary", empty: "omit" \}\), then this call again\.$/);
  const followed = scatter(summarized("stdev").editSummaryData({ target: "summary", empty: "omit" }));
  assert.equal(followed.graphicSpec.objects.points.items.length, 2);
  assert.deepEqual(followed.resolvedScales.x.domain, ["A", "C"]);

  // The append-only case: the summary drew with a mean and is given the statistic.
  const drawn = scatter(summarized("mean"));
  const aggregates = [{ op: "stdev", field: "value", as: "spread" }];
  const revised = refusalOf(() => drawn.editSummaryData({ target: "summary", aggregates }));
  assert.equal(revised.reason, "statistic-undefined");
  assert.equal(revised.use, "editSummaryData");
  assert.match(revised.message, /Leave those groups out in the same call: editSummaryData\(\{ empty: "omit" \}\)\.$/);
  const omitted = drawn.editSummaryData({ target: "summary", aggregates, empty: "omit" });
  assert.equal(omitted.graphicSpec.objects.points.items.length, 2);
  assert.deepEqual(omitted.resolvedScales.x.domain, ["A", "C"]);

  // Rows of an author's own data without a value are not a statistic's doing.
  const raw = refusalOf(() => chart().createCanvas({ width: 320, height: 240 })
    .createData({ id: "source", values: [{ group: "A", value: 1 }, { group: "B", value: null }] })
    .createPointMark({ data: "source" }).encodeX({ field: "group", fieldType: "nominal" }).encodeY({ field: "value" }));
  assert.equal(raw.reason, "bad-value");
  assert.equal(raw.statistic, undefined);
  assert.equal(raw.message, 'Field "value" must contain a finite number at row 1.');
});
