import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";

// A gradient plot's centre line spans its band in whatever band the plot is
// drawn with, and a facet draws its relative-density legend once, as it
// draws one legend for a shared colour scale.
const rows = ["USA", "Japan", "Europe"].flatMap((origin, o) => [4, 6, 8].flatMap(cylinders =>
  Array.from({ length: 6 }, (_, i) => ({ id: `${origin}-${cylinders}-${i}`, origin, cylinders, mpg: 12 + o * 4 + cylinders + i * 1.5 }))));
const gradient = () => chart().createCanvas({ width: 900, height: 360 })
  .createData({ id: "cars", values: rows, keyField: "id" })
  .createGradientPlot({ id: "main", category: "origin", value: "mpg" });

test("faceted gradient centre lines stay within their cell's band", () => {
  const faceted = gradient().facet({ field: "cylinders" });
  for (const child of Object.values(faceted.children)) {
    const band = child.resolvedScales.x.bandwidth;
    for (const item of child.graphicSpec.objects.mainCenter.items) {
      assert.ok(item.properties.x2 - item.properties.x1 <= band, `${item.properties.x2 - item.properties.x1} > ${band}`);
    }
  }
});

test("a faceted gradient plot draws one relative-density legend", () => {
  const svg = renderToSVG(gradient().facet({ field: "cylinders" }));
  assert.equal(svg.split("Relative density").length - 1, 1);
});
