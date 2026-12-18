import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../src/index.js";
import { planTransition, sampleTransition } from "../../../src/animation.js";
import { renderToSVG } from "../../../src/renderers/svg.js";

for (const formatVersion of [5, 6]) for (const remove of [false, true]) {
  test("exiting grid lines stay behind persistent bars in v" + formatVersion + (remove ? " with grid removed" : ""), () => {
    const plot = values => chart().createCanvas().createData({ id: "data", keyField: "category", values: [{ category: "a", amount: 8 }] })
      .createBarPlot({ x: { field: "category" }, y: { field: "amount", scale: { domain: [0, 10] } },
        guides: { axes: false, grid: values === false ? false : { horizontal: { values }, vertical: false } } });
    const from = plot([2, 4, 6]), to = plot(remove ? false : [2, 6]);
    const plan = planTransition({ from, to, options: { durationMs: 100, formatVersion } });
    for (const t of [1, 50, 99]) {
      const svg = renderToSVG(sampleTransition(plan, t));
      assert.equal(svg.match(/<line /g)?.length, 3);
      assert.ok(svg.lastIndexOf("<line ") < svg.indexOf("<rect ", svg.indexOf("<rect ") + 1), "grid should not cross the bar");
    }
  });
}
