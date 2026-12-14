import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

// A waterfall's running total and an OHLC series are read in row order, so
// their categories take no category order. orderCategories says so and names
// the call that sets the positions; describeAction agrees.

const stages = [{ x: "a", r: "delta", v: 5 }, { x: "b", r: "delta", v: -3 }, { x: "c", r: "total", v: 2 }];
const prices = [{ t: "a", o: 1, h: 4, l: 0, c: 3 }, { t: "b", o: 3, h: 5, l: 2, c: 2 }, { t: "c", o: 2, h: 6, l: 1, c: 5 }];
const charts = {
  waterfall: () => chart().createCanvas().createData({ id: "d", values: stages })
    .createWaterfallPlot({ id: "p", x: "x", role: "r", value: "v" }),
  ohlc: () => chart().createCanvas().createData({ id: "d", values: prices })
    .createOHLCPlot({ id: "p", x: "t", open: "o", high: "h", low: "l", close: "c" })
};

for (const [kind, build] of Object.entries(charts)) {
  test(`orderCategories on a ${kind} plot names editXScale`, () => {
    const program = build();
    let details;
    assert.throws(() => program.orderCategories({ values: ["c", "b", "a"] }), error => {
      details = getErrorDetails(error);
      return /draws them in the order of its rows/.test(error.message);
    });
    assert.equal(details.code, "incompatible-resource");
    assert.equal(details.reason, "data-order");
    assert.equal(details.use, "editXScale");
    assert.equal(details.target, "p");
    const reordered = program[details.use]({ target: details.target, domain: ["c", "b", "a"] });
    assert.deepEqual([...reordered.resolvedScales[reordered.semanticSpec.layers[0].encoding.x.scale].domain], ["c", "b", "a"]);
    const description = describeAction(program, { action: "orderCategories", options: { values: ["c", "b", "a"] }, execute: true });
    assert.equal(description.applicability, "incompatible");
    assert.equal(description.findings.at(-1).use, "editXScale");
  });
}
