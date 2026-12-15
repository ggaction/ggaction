import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A plot rebuilt from its record keeps what the author edited on the guides
// attached to it: the chart title, facet headers and annotations, with and
// without another layer on the same scales.

const rows = Array.from({ length: 24 }, (_, index) => ({ c: ["a", "b", "c"][index % 3], g: ["p", "q"][index % 2], v: index * 2 + 1 }));
const base = layered => {
  const program = chart().createCanvas({ width: 700, height: 500 }).createData({ id: "d", values: rows })
    .createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } }).createTitle({ text: "T0" });
  return layered ? program.createLayerPlot({ id: "second", source: "m", plot: { action: "createDotPlot" } }) : program;
};
const props = (program, id) => {
  const object = program.graphicSpec.objects[id];
  return object.items?.[0]?.properties ?? object.properties;
};
const revisions = [["editPlot", program => program.editPlot({ target: "m", color: "g" })],
  ["switchMark", program => program.switchMark({ target: "m", to: "line" })]];

for (const layered of [false, true]) {
  for (const [name, revise] of revisions) {
    test(`${name} keeps the author's title, facet headers and annotation${layered ? " beside another layer" : ""}`, () => {
      const titled = revise(base(layered).editTitle({ text: "Mine", titleStyle: { fontSize: 22 } }));
      assert.equal(props(titled, "chartTitle").text, "Mine");
      assert.equal(props(titled, "chartTitle").fontSize, 22);
      const headed = revise(base(layered).facet({ field: "g" }).editFacetHeaders({ fontSize: 18, color: "#f00" }));
      assert.equal(props(headed, "facet-headers").fontSize, 18);
      assert.equal(props(headed, "facet-headers").fill, "#f00");
      const noted = revise(base(layered).createAnnotation({ id: "note", text: "hi", x: "b", y: 10 })
        .editAnnotation({ target: "note", fontSize: 20, fill: "#f00" }));
      assert.equal(props(noted, "note").fontSize, 20);
      assert.equal(props(noted, "note").fill, "#f00");
    });
  }
}
