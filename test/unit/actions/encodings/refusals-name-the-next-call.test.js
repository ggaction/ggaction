import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A request the chart cannot honour as it stands is refused with the reason
// and the exact call that clears it, and making that call lets the request
// through.

const rows = ["North", "South", "East", "West"].flatMap((region, r) =>
  ["Retail", "Online"].map((channel, c) => ({ region, channel, sales: 20 + r * 7 + c * 5 })));

const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows });
const bars = () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } });
const grouped = () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel" });
const encoding = program => program.semanticSpec.layers.find(layer => layer.id === "main").encoding;

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return assert.fail("Expected the call to fail.");
}

test("removing the group of a laid-out series names the layout call", () => {
  const { error, details } = failure(() => grouped().removeEncoding({ channel: "group" }));
  assert.match(error.message,
    /^Remove active series layout before removing its group\. .*call layoutSeries\(\{ target: "main", mode: "overlay" \}\) first/);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "series-layout");
  assert.equal(details.resourceId, "main");
  assert.equal(details.use, "layoutSeries");

  const cleared = grouped().layoutSeries({ target: "main", mode: "overlay" }).removeEncoding({ channel: "group" });
  assert.equal(encoding(cleared).group, undefined);
});

test("removing an encoding a selection reads names the selection and its removal", () => {
  const selected = grouped().highlightMarks({ select: { channel: "color", op: "eq", value: "Retail" }, color: "#dc2626" });
  const { error, details } = failure(() => selected.removeEncoding({ channel: "color" }));
  assert.match(error.message,
    /^Cannot remove color encoding while selection "mainSelection" references that channel\. Call removeMarkSelection\(\{ selection: "mainSelection" \}\) first/);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "selection-reference");
  assert.equal(details.resourceId, "mainSelection");
  assert.equal(details.use, "removeMarkSelection");

  const cleared = selected.removeMarkSelection({ selection: "mainSelection" }).removeEncoding({ channel: "color" });
  assert.equal(encoding(cleared).color, undefined);
});

test("re-encoding a mark whose highlight can no longer be answered names the selection", () => {
  const highlighted = bars().highlightMarks({ select: { field: "region", op: "eq", value: "South" }, color: "#dc2626" });
  const { error, details } = failure(() => highlighted.encodeX({ field: "channel" }));
  assert.match(error.message, /^Selection field "region" is not uniquely defined at the target item grain\./);
  assert.match(error.message, /call removeMarkSelection\(\{ selection: "mainSelection" \}\) first, then repeat this call\.$/);
  assert.equal(details.reason, "selection-grain");
  assert.equal(details.resourceId, "mainSelection");
  assert.equal(details.use, "removeMarkSelection");

  const cleared = highlighted.removeMarkSelection({ selection: "mainSelection" }).encodeX({ field: "channel" });
  assert.equal(encoding(cleared).x.field, "channel");
});

test("a highlight the changed mark can still answer is kept", () => {
  const highlighted = bars().highlightMarks({ select: { field: "region", op: "eq", value: "South" }, color: "#dc2626" });
  const mean = highlighted.encodeY({ aggregate: "mean" });
  // Bars from left to right: North, South, East, West.
  const fills = program => [...program.graphicSpec.objects.main.items]
    .sort((left, right) => left.properties.x - right.properties.x).map(item => item.properties.fill === "#dc2626");
  assert.deepEqual(fills(highlighted), [false, true, false, false]);
  assert.deepEqual(fills(mean), [false, true, false, false]);
});
