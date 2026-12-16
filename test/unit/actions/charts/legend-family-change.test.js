import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A legend that changes family as its channel takes another kind of field (a
// colour legend that becomes a gradient, and back) keeps what its author set
// on it, and editPlot draws it as the encoder does: one transition rule.

const rows = [
  { c: "A", g: "u", v: 1, w: 4 }, { c: "A", g: "w", v: 3, w: 6 },
  { c: "B", g: "u", v: 2, w: 5 }, { c: "B", g: "w", v: 6, w: 9 },
  { c: "C", g: "u", v: 5, w: 7 }, { c: "C", g: "w", v: 4, w: 8 }
];

const base = () => chart().createCanvas({ width: 600, height: 450, margin: 100 }).createData({ id: "d", values: rows });

function legends(program) {
  return Object.fromEntries(Object.entries(program.materializationConfigs.guides?.legend ?? {})
    .map(([kind, config]) => [kind, config]));
}

const plots = {
  categorical: () => base().createScatterPlot({ id: "pts", x: "v", y: "w", color: "g" }),
  gradient: () => base().createScatterPlot({ id: "pts", x: "v", y: "w", color: "v" }),
  bar: () => base().createBarPlot({ id: "pts", x: "c", y: "v", color: "g" }),
  line: () => base().createLinePlot({ id: "pts", x: "v", y: "w", color: "g" })
};

for (const [name, make] of Object.entries(plots)) {
  test(`an authored legend on a ${name} plot survives every colour field, through editPlot as through encodeColor`, () => {
    const program = make().editLegend({
      title: "Grp!", position: "bottom", labels: { fontSize: 15, color: "#ff0000" }, titleStyle: { fontWeight: "bold" }
    });
    for (const field of ["g", "v", "w"]) {
      const edited = legends(program.editPlot({ color: field }));
      const encoded = legends(program.encodeColor({ field }));
      assert.deepEqual(Object.keys(edited), Object.keys(encoded), `${name} → ${field}`);
      for (const [kind, config] of Object.entries(edited)) {
        assert.equal(config.title, "Grp!", `${name} → ${field} (${kind})`);
        assert.equal(config.position, "bottom");
        assert.equal(config.labels.fontSize, 15);
        assert.equal(config.labels.color, "#ff0000");
        assert.equal(config.titleStyle.fontWeight, "bold");
        assert.deepEqual(config, encoded[kind], `${name} → ${field}: one legend whichever action carries the colour`);
      }
    }
  });
}

test("editLegendTitle then editPlot({ color }) to a continuous field keeps the words (EDIT-09)", () => {
  const program = plots.categorical().editLegendTitle({ title: "Grp!" });
  const edited = program.editPlot({ color: "v" });
  assert.equal(edited.materializationConfigs.guides.legend.gradient.title, "Grp!");
  assert.equal(edited.semanticSpec.guides.legend.color.title, "Grp!");
});
