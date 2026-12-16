import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../src/index.js";
import { withGuideLayoutTransaction, withPendingRelativeAxisTitle } from "../../../src/materialization/guides/layout.js";
import { hasLegendClipGraphics, resetLegendClipGraphics } from "../../../src/materialization/legendClip.js";
import { canvasOverflowError } from "../../../src/layout/canvas.js";
import { getErrorDetails } from "../../../src/diagnostics.js";
import { assertStateUnchanged, stateSnapshot } from "../../support/program-state.js";

test("guide transactions restore caller scopes and exclude collected legend blocks from local collision checks", () => {
  const p = chart().createCanvas().createData({ values: [{ x: 1, y: 2, group: "one" }] })
    .createScatterPlot({ x: "x", y: "y", color: "group" })
    ._withContext({ pendingRelativeTitleAxis: "outer", deferGuideLayoutValidation: false,
      compositionCollectedLegends: ["color"] });
  const next = withGuideLayoutTransaction(p, candidate => withPendingRelativeAxisTitle(candidate, "inner", current => {
    assert.equal(current.context.pendingRelativeTitleAxis, "inner");
    return current;
  }));
  assert.deepEqual(next.context, p.context);
  assert.equal(p.context.pendingRelativeTitleAxis, "outer");
});

test("data-only revisions do not require a Canvas when no screen resources exist", () => {
  const p = chart().createData({ id: "observations", values: [{ value: 1 }] });
  const next = p.reviseData({ source: "observations", id: "updated", values: [{ value: 2 }] });
  assert.equal(next.semanticSpec.datasets.find(data => data.id === "updated").values[0].value, 2);
  assert.equal(next.graphicSpec.objects.canvas, undefined);
  assert.equal(p.semanticSpec.datasets.length, 1);
});

test("a responsive guide transaction restores clipped samples after an extension's temporary plain-symbol pass", () => {
  const Base = chart().constructor;
  let plain = false, calls = 0;
  class PlainSymbolPass extends Base {
    rematerializeLegend(args) {
      const next = super.rematerializeLegend(args);
      calls++;
      if (!plain) return next;
      plain = false;
      return resetLegendClipGraphics(next);
    }
  }
  const p = new PlainSymbolPass().createCanvas({ width: 800, height: 600, margin: 100, responsive: {} })
    .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
    .createScatterPlot({ x: "x", y: "y", size: "y", guides: false })
    .createLegend({ channels: ["size"], values: [2, 3], clipHeight: 10 });
  assert.equal(hasLegendClipGraphics(p), true);
  plain = true;
  calls = 0;
  const next = p.editCanvas({ width: 900 });
  assert.ok(calls >= 2);
  assert.equal(hasLegendClipGraphics(next), true);
  assert.equal(p.graphicSpec.objects.canvas.properties.width, 800);
});

test("an exact plot whose guide moves out again each time its margins grow is refused after sixteen growths, with what is still outside", () => {
  const exact = chart().createCanvas({ plot: { width: 200, height: 120 }, margin: 20 })
    .createData({ values: [{ x: 1, y: 2 }, { x: 3, y: 4 }] })
    .createScatterPlot({ x: "x", y: "y", guides: false });
  const before = stateSnapshot(exact);
  const widths = [];
  // A guide placed against the Canvas edge instead of the plot: every growth
  // of the margin it asks for moves it out by the same amount again.
  const chasing = candidate => {
    const canvas = candidate.graphicSpec.objects.canvas.properties;
    widths.push(canvas.width);
    throw canvasOverflowError("Chasing guide requires more Canvas margin space.",
      [{ left: 0, right: canvas.width + 7, top: 0, bottom: canvas.height }], canvas);
  };
  let refusal;
  try { withGuideLayoutTransaction(exact, chasing); } catch (error) { refusal = error; }
  assert.match(refusal?.message ?? "", /grew 16 times and the guides still reach past the Canvas \(right 7 px\)/);
  const details = getErrorDetails(refusal);
  assert.equal(details.reason, "layout-unsatisfied");
  assert.equal(details.canvasOverflow.right, 7);
  // The first pass and sixteen grown ones, each 7 px wider than the last.
  assert.equal(widths.length, 17);
  assert.deepEqual(widths.slice(1).map((width, index) => width - widths[index]), Array(16).fill(7));
  assertStateUnchanged(exact, before);
});
