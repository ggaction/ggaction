import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";

// When a legend block goes away, the blocks that remain are laid out as if it
// had never been there: same place, whatever whole-legend edit came before.

const rows = Array.from({ length: 12 }, (_, i) => ({
  x: i, y: (i * 7) % 11, c: ["a", "b", "c"][i % 3], k: ["p", "q"][i % 2], v: i * 1.5, w: 1 + i % 5, group: i % 2 ? "A" : "B"
}));
const base = () => chart().createCanvas({ width: 640, height: 420, margin: { top: 40, left: 60, bottom: 60, right: 240 } })
  .createData({ values: rows });
const scatter = encodings => base().createScatterPlot({ id: "plot", x: "x", y: "y", ...encodings });
const gradient = encodings => base().createGradientPlot({ id: "plot", x: { field: "group", fieldType: "nominal" }, y: "y", ...encodings });

function legendPlacement(program) {
  const placed = {};
  for (const [id, graphic] of Object.entries(program.graphicSpec.objects)) {
    if (!/Legend/.test(id)) continue;
    const properties = graphic.items?.[0]?.properties ?? graphic.properties;
    placed[id] = [properties.x ?? properties.x1, properties.y ?? properties.y1];
  }
  return placed;
}

test("a gradient plot's density legend returns to its place when the hue legend goes, by every route", () => {
  const never = legendPlacement(gradient({}));
  const colored = gradient({ color: "group" });
  assert.notDeepEqual(legendPlacement(colored).plotDensityLegend, never.plotDensityLegend);
  assert.deepEqual(legendPlacement(colored.removeLegend({ target: "plot", channels: ["color"] })), never);
  assert.deepEqual(legendPlacement(colored.removeLegend({ target: "plot" })), never);
  assert.deepEqual(legendPlacement(colored.removeEncoding({ target: "plot", channel: "color" })), never);
  assert.deepEqual(legendPlacement(colored.editPlot({ target: "plot", color: false })), never);
});

const cases = {
  "series and size": { color: "c", size: "w" },
  "color and shape": { color: "c", shape: "k" },
  // A numeric colour field now reads quantitative; this case pins the categorical block it was written against.
  "gradient and size": { color: { field: "v", fieldType: "nominal" }, size: "w" }
};

for (const position of ["right", "bottom", "left", "top"]) {
  for (const [name, encodings] of Object.entries(cases)) {
    test(`${name} legends on the ${position} edge: the remaining block stands where it would alone`, () => {
      const place = program => position === "right" ? program : program.editLegend({ target: "plot", position });
      for (const channel of Object.keys(encodings)) {
        const { [channel]: _removed, ...rest } = encodings;
        const removed = place(scatter(encodings)).removeLegend({ target: "plot", channels: [channel] });
        assert.deepEqual(legendPlacement(removed), legendPlacement(place(scatter(rest))), channel);
      }
    });
  }
}

test("a size block absorbed by a combined create returns to its own place when the categorical block goes", () => {
  const sized = scatter({ color: "c", size: "w" }).removeLegend()
    .createLegend({ target: "plot", channels: ["size"], position: "left" });
  const combined = sized.createLegend({ target: "plot", channels: ["color", "size"], position: "bottom" });
  assert.deepEqual(legendPlacement(combined.removeLegend({ target: "plot", channels: ["color"] })), legendPlacement(sized));
});
