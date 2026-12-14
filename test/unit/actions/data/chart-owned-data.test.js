import assert from "node:assert/strict";
import test from "node:test";

import { action, registerExtension } from "ggaction/extension";
import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A table a plot makes for its own marks is changed through the plot: a data
// call that names it is refused with the plot and the call that changes it.

const rows = [
  { c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 },
  { c: "a", g: "y", v: 5, u: 1 }, { c: "b", g: "x", v: 2, u: 7 }
];
const start = () => chart().createCanvas().createData({ id: "d", values: rows });
const dot = () => start().createDotPlot({ id: "m", category: "c", value: "v", summary: "mean" });

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  assert.fail("expected a refusal");
}

test("editing a plot's summary names the plot and its editor", () => {
  const { error, details } = refusal(() => dot().editSummaryData({ target: "mSummaryData", groupBy: ["g"] }));
  assert.match(error.message, /It belongs to "m"\. Use editPlot\(\{ target: "m", \.\.\. \}\) instead\./);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "chart-owned");
  assert.equal(details.resourceId, "mSummaryData");
  assert.equal(details.target, "m");
  assert.equal(details.use, "editPlot");
  // The named call works on the named plot.
  const revised = dot()[details.use]({ target: details.target, aggregate: "sum" });
  assert.equal(revised.materializationConfigs.plots.m.options.summary ?? revised.materializationConfigs.plots.m.options.aggregate, "sum");
});

test("removing a plot's table names the call that removes the plot with it", () => {
  const { details } = refusal(() => dot().removeData({ id: "mSummaryData" }));
  assert.equal(details.reason, "chart-owned");
  assert.equal(details.use, "removeMark");
  assert.equal(details.target, "m");
  const removed = dot().removeMark({ target: "m" });
  assert.equal(removed.semanticSpec.datasets.some(dataset => dataset.id === "mSummaryData"), false);
});

test("a summary an extension action creates for its author stays the author's", () => {
  registerExtension({
    name: "chart-owned-data-test",
    actions: {
      createAuthorSummary: action({ op: "createAuthorSummary", description: "Summarize for the author." }, function () {
        return this.createSummaryData({ id: "s", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "m" }] });
      })
    }
  });
  const edited = start().createAuthorSummary().editSummaryData({ target: "s", aggregates: [{ op: "sum", field: "v", as: "m" }] });
  const current = edited.semanticSpec.datasets.at(-1);
  assert.equal(current.transform[0].aggregates[0].op, "sum");
});

test("a request appended without data reads the author's data, not a plot's own table", () => {
  const program = dot();
  assert.equal(program.context.currentData, "d");
  const summary = program.createSummaryData({ id: "s", groupBy: "g", aggregates: [{ op: "sum", field: "u", as: "t" }] });
  assert.equal(summary.semanticSpec.datasets.find(dataset => dataset.id === "s").source, "d");
});

test("a plot drawn from the author's summary table names that table's editor", () => {
  const program = start().createSummaryData({ id: "s", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "m" }] })
    .createScatterPlot({ id: "pts", data: "s", x: "c", y: "m" });
  const { error, details } = refusal(() => program.editPlot({ aggregate: "median" }));
  assert.equal(details.reason, "no-such-role");
  assert.equal(details.use, "editSummaryData");
  assert.equal(details.target, "s");
  assert.match(error.message, /editSummaryData\(\{ target: "s", aggregates \}\)/);
  const edited = program[details.use]({ target: details.target, aggregates: [{ op: "median", field: "v", as: "m" }] });
  assert.equal(edited.semanticSpec.datasets.at(-1).transform[0].aggregates[0].op, "median");
});
