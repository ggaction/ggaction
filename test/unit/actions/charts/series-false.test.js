import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// `false` in a series word (color, groupBy, split) means no series, on every
// kind, made afresh or edited, whichever word the kind spells its series with.
// A word whose `false` the kind reads itself keeps that meaning: a
// regression's `groupBy: false` draws one fit across its coloured points.
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: ["JP", "KR", "US"][index % 3],
  seg: ["a", "b"][index % 2],
  t: index,
  sales: 10 + (index * 7) % 40
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const layer = (program, id = "m") => program.semanticSpec.layers.find(candidate => candidate.id === id);
// Whether any mark of the plot is told apart by the series field "seg".
const splitBySeg = program => program.semanticSpec.layers.some(candidate =>
  Object.values(candidate.encoding ?? {}).some(encoding => encoding?.field === "seg" || encoding?.fields?.includes("seg")));

const KINDS = {
  bar: extra => base().createBarPlot({ id: "m", x: "country", y: "sales", ...extra }),
  line: extra => base().createLinePlot({ id: "m", x: "t", y: "sales", ...extra }),
  area: extra => base().createAreaPlot({ id: "m", x: "t", y: "sales", ...extra }),
  scatter: extra => base().createScatterPlot({ id: "m", x: "t", y: "sales", ...extra }),
  strip: extra => base().createStripPlot({ id: "m", x: "country", y: "sales", ...extra }),
  box: extra => base().createBoxPlot({ id: "m", x: "country", y: "sales", ...extra }),
  violin: extra => base().createViolinPlot({ id: "m", x: "country", y: "sales", ...extra }),
  histogram: extra => base().createHistogram({ id: "m", field: "sales", ...extra }),
  density: extra => base().createDensityPlot({ id: "m", field: "sales", ...extra }),
  ecdf: extra => base().createECDFPlot({ id: "m", field: "sales", ...extra }),
  polarLine: extra => base().createPolarLinePlot({ id: "m", theta: "t", radius: "sales", ...extra })
};

test("false in any series word makes a plot without a series, on every kind", () => {
  for (const [kind, make] of Object.entries(KINDS)) {
    const plain = make({});
    for (const word of ["color", "groupBy", "split"]) {
      const made = make({ [word]: false });
      assert.deepEqual(layer(made).encoding, layer(plain).encoding, `${kind} ${word}: false`);
    }
  }
});

test("false in any series word puts the series down on edit, on every kind", () => {
  for (const [kind, make] of Object.entries(KINDS)) {
    const word = ["density", "ecdf"].includes(kind) ? "groupBy" : "color";
    const split = make({ [word]: "seg" });
    assert.ok(splitBySeg(split), kind);
    for (const down of ["color", "groupBy", "split"]) {
      assert.equal(splitBySeg(split.editPlot({ [down]: false })), false, `${kind} editPlot ${down}: false`);
    }
  }
});

test("a kind without a series reads false in a series word as nothing to put down", () => {
  const pie = base().createPiePlot({ id: "m", category: "country", value: "sales" });
  assert.deepEqual(layer(pie.editPlot({ groupBy: false })).encoding, layer(pie).encoding);
  const horizon = base().createHorizonPlot({ id: "m", x: "t", y: "sales" });
  assert.deepEqual(layer(base().createHorizonPlot({ id: "m", x: "t", y: "sales", color: false })).encoding,
    layer(horizon).encoding);
  // The colours a kind draws for itself are not a series it puts down.
  assert.equal(layer(horizon.editPlot({ groupBy: false })).encoding.color?.field,
    layer(horizon).encoding.color.field);
});

test("a regression keeps its own groupBy: false, made or edited: one fit across the coloured points", () => {
  const fits = program => program.semanticSpec.layers.filter(candidate => /Regression/.test(candidate.id))
    .map(candidate => candidate.encoding.group?.field ?? candidate.encoding.color?.field);
  const grouped = base().createRegressionPlot({ id: "m", x: "t", y: "sales", color: "seg" });
  assert.ok(fits(grouped).includes("seg"));
  const made = base().createRegressionPlot({ id: "m", x: "t", y: "sales", color: "seg", groupBy: false });
  const edited = grouped.editPlot({ groupBy: false });
  for (const program of [made, edited]) {
    assert.equal(layer(program).encoding.color.field, "seg");
    assert.ok(fits(program).every(field => field === undefined));
  }
  // Its colour word still puts the series down.
  assert.equal(layer(grouped.editPlot({ color: false })).encoding.color, undefined);
});
