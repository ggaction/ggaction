import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { renderToSVG } from "ggaction/svg";
import { assertParentUntouched, assertRefusedUntouched } from "../../support/program-state.js";

const points = chart().createCanvas()
  .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 4 }] })
  .createScatterPlot({ x: "x", y: "y", guides: false });
const legend = points.encodeSize({ field: "y" }).createLegend({ channels: ["size"] });

for (const [base, original, preferred, options] of [
  [points, "encodeRadius", "encodePointRadius", { value: 4 }],
  [legend, "editLegendLayout", "editLegend", { position: "bottom" }],
  [legend, "editLegendSymbols", "editLegend", { count: 3 }],
  [legend, "editLegendBorder", "editLegend", { border: true }]
]) {
  test(`${original} and ${preferred} agree on output and preserve authored names`, () => {
    const prior = assertParentUntouched(base, program => program[original](options));
    const next = assertParentUntouched(base, program => program[preferred](options));
    assert.equal(prior.trace.children.at(-1).op, original);
    assert.equal(next.trace.children.at(-1).op, preferred);
    for (const key of ["semanticSpec", "graphicSpec", "materializationConfigs"]) {
      assert.deepEqual(next[key], prior[key], key);
    }
    assert.equal(renderToSVG(next), renderToSVG(prior));
    assertRefusedUntouched(base, program => program[original]({ ...options, title: "Other" }), /title/);
  });
}
