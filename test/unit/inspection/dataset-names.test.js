import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getPlotComposition, listPlots } from "ggaction/inspection";

// State a later call reads names data as the author wrote it: a revised
// derived dataset by its owner, never by its physical revision (DISC-21).

const rows = [{ c: "a", v: 1 }, { c: "b", v: 3 }, { c: "a", v: 5 }, { c: "c", v: 9 }];
const revised = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createSummaryData({ id: "s", source: "d", groupBy: "c", aggregates: [{ op: "mean", field: "v", as: "mv" }] })
  .createBarPlot({ id: "m", data: "s", x: "c", y: "mv" })
  .editSummaryData({ target: "s", aggregates: [{ op: "median", field: "v", as: "mv" }] });

test("the current data and listPlots name a revised dataset by its owner", () => {
  const program = revised();
  assert.equal(program.context.currentData, "s");
  assert.deepEqual(listPlots(program).map(plot => plot.data), ["s"]);
  assert.doesNotMatch(JSON.stringify(getPlotComposition(program, { target: "m" })), /Revision\d/);
});

test("a plot appended without data reads the owner's current revision", () => {
  const program = revised().editSummaryData({ target: "s", aggregates: [{ op: "max", field: "v", as: "mv" }] });
  assert.equal(program.context.currentData, "s");
  const next = program.createBarPlot({ id: "n", x: "c", y: "mv" });
  assert.equal(next.semanticSpec.layers.find(layer => layer.id === "n").data,
    program.semanticSpec.layers.find(layer => layer.id === "m").data);
  assert.deepEqual(next.graphicSpec.objects.n.items.length, 3);
});
