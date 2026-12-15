import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { comparePrograms, listPlots, sameChart } from "ggaction/inspection";
import { getErrorDetails } from "ggaction/diagnostics";

const rows = [{ c: "a", v: 1, u: 2 }, { c: "b", v: 3, u: 4 }, { c: "a", v: 5, u: 1 }, { c: "b", v: 2, u: 7 }];
const base = () => chart().createCanvas().createData({ id: "d", values: rows });

test("comparePrograms says two separately built identical charts are equal, as sameChart does", () => {
  const first = base().createBarPlot({ id: "m", x: "c", y: "v" }), second = base().createBarPlot({ id: "m", x: "c", y: "v" });
  const compared = comparePrograms(first, second);
  assert.equal(sameChart(first, second), true);
  assert.equal(compared.equivalence, "equal");
  assert.deepEqual(compared.changes, []);
  // A real edit is still said, path by path.
  const edited = comparePrograms(first, first.editBarMark({ fill: "red" }));
  assert.deepEqual(edited.changes.map(change => [change.resource.id, change.differences.map(d => d.path)]), [["m", ["config.barAppearance.fill"]]]);
});

test("a graphic property stated at the value every renderer draws when it is absent is the same chart", () => {
  const scatter = base().createScatterPlot({ id: "a", x: "u", y: "v" });
  assert.equal(sameChart(scatter, scatter.editPointMark({ opacity: 1 })), true);
  assert.equal(sameChart(scatter, scatter.editPointMark({ opacity: 0.5 })), false);
});

test("a revised chart-owned dataset is named once by its role and numbered by one rule", () => {
  const dot = base().createDotPlot({ id: "m", category: "c", value: "v", summary: "mean" });
  const once = dot.reviseData({ values: rows.slice(0, 3) }), twice = once.reviseData({ values: rows.slice(0, 2) });
  assert.deepEqual(listPlots(once)[0].ownedData, ["mSummaryDataRevision1"]);
  assert.deepEqual(listPlots(twice)[0].ownedData, ["mSummaryDataRevision2"]);
  // An owner the author named is revised by the same rule, and an earlier revision is read back as stale.
  let summary = base().createSummaryData({ id: "byGroup", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "mv" }] })
    .createScatterPlot({ id: "s", data: "byGroup", x: "c", y: "mv" });
  summary = summary.editSummaryData({ target: "byGroup", aggregates: [{ op: "median", field: "v", as: "mv" }] })
    .editSummaryData({ target: "byGroup", aggregates: [{ op: "min", field: "v", as: "mv" }] });
  assert.ok(summary.semanticSpec.datasets.some(dataset => dataset.id === "byGroupSummaryDataRevision2"));
  assert.throws(() => summary.editSummaryData({ target: "byGroupSummaryDataRevision1", aggregates: [{ op: "max", field: "v", as: "mv" }] }),
    error => getErrorDetails(error).reason === "stale-revision");
  // A name that already ends in its role is not given the role twice.
  const named = base().createSummaryData({ id: "salesSummaryData", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "mv" }] })
    .createScatterPlot({ id: "s", data: "salesSummaryData", x: "c", y: "mv" })
    .editSummaryData({ target: "salesSummaryData", aggregates: [{ op: "max", field: "v", as: "mv" }] });
  assert.ok(named.semanticSpec.datasets.some(dataset => dataset.id === "salesSummaryDataRevision1"));
});
