import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { renderToSVG } from "../../src/renderers/svg.js";
import { createEditedSales } from "../../examples/edit-by-appending/program.js";

// The walkthrough example edits only by appending; each step draws what the
// same request written at creation draws.
const rows = [
  { region: "North", revenue: 120 }, { region: "North", revenue: 80 },
  { region: "South", revenue: 60 }, { region: "East", revenue: 150 }, { region: "West", revenue: 90 }
];
const base = () => chart().createCanvas({ width: 640, height: 400 }).createData({ id: "sales", values: rows });

test("the appending walkthrough draws what each request draws from the start", () => {
  const { horizontal, averaged, dots, retitled } = createEditedSales(rows);
  const title = program => program.createTitle({ text: "Revenue by region" });
  assert.equal(renderToSVG(horizontal), renderToSVG(title(base().createBarPlot({
    category: "region", value: { field: "revenue", aggregate: "sum" }, orientation: "horizontal"
  }))));
  assert.equal(renderToSVG(averaged), renderToSVG(title(base().createBarPlot({
    category: "region", value: { field: "revenue", aggregate: "mean" }, orientation: "horizontal"
  }))));
  assert.equal(dots.semanticSpec.layers[0].mark.type, "point");
  // One dot per region, at the mean the bars showed.
  assert.equal(dots.graphicSpec.objects.barPlot.items.length, 4);
  assert.equal(retitled.semanticSpec.layers[0].mark.type, "point");
});

test("the switch-category-mark walkthrough keeps the order rule and its datasets as its page says", async () => {
  const { switchManagedSummary, switchExplicitSummary } = await import("../../examples/switch-category-mark/program.js");
  const { dots, restored } = switchManagedSummary();
  assert.deepEqual(dots.resolvedScales.x.domain, ["B", "A"]);
  assert.equal(restored.semanticSpec.datasets.length, 1);
  const { points, back } = switchExplicitSummary();
  assert.deepEqual(points.resolvedScales.x.domain, ["B", "A"]);
  assert.deepEqual(back.resolvedScales.x.domain, ["A", "B"]);
});
