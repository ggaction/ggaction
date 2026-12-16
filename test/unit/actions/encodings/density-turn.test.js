import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A baseline density is turned by saying where its density runs: editDensity
// or encodeDensity with the other `densityChannel`. The curve, the value
// scale and the density scale go to the other axes, as they do for a
// createDensityPlot plot turned by editPlot({ orientation }), whether the
// density was made from an area mark and its encoder or by the plot action.
const rows = Array.from({ length: 40 }, (_, index) => ({ v: 1 + (index * 7) % 23, g: "abc"[index % 3] }));
const base = () => chart().createCanvas({ width: 500, height: 360 }).createData({ id: "d", values: rows });
const assembled = (options = {}) => base().createAreaMark({ id: "m", data: "d" }).encodeDensity({ target: "m", field: "v", ...options });
const facade = (options = {}) => base().createDensityPlot({ id: "m", data: "d", field: "v", guides: false, ...options });
const layer = program => program.semanticSpec.layers.find(candidate => candidate.id === "m");
const curves = program => program.graphicSpec.objects.m.items.map(item => item.properties);
const positions = program => Object.fromEntries(["x", "y"].map(channel => {
  const { field, fieldType, scale } = layer(program).encoding[channel];
  return [channel, { field, fieldType, scale: program.resolvedScales[scale] }];
}));

test("a density made from an area mark is turned by its encoder or its editor", () => {
  const vertical = assembled();
  const reference = facade().editPlot({ orientation: "horizontal" });
  const direct = assembled({ densityChannel: "x" });
  assert.equal(layer(vertical).encoding.y.field, "v_density");
  for (const [route, turned] of Object.entries({
    editDensity: vertical.editDensity({ target: "m", densityChannel: "x" }),
    encodeDensity: vertical.encodeDensity({ target: "m", densityChannel: "x" }),
    encodeDensityWithField: vertical.encodeDensity({ target: "m", field: "v", densityChannel: "x" })
  })) {
    assert.equal(layer(turned).encoding.x.field, "v_density", route);
    assert.equal(layer(turned).encoding.y.field, "v_value", route);
    assert.deepEqual(positions(turned), positions(direct), route);
    assert.deepEqual(curves(turned), curves(direct), route);
    assert.deepEqual(curves(turned), curves(reference), route);
    assert.deepEqual(turned.resolvedScales, reference.resolvedScales, route);
    // The value's scale and the density's scale changed places.
    assert.deepEqual(turned.resolvedScales.y.domain, vertical.resolvedScales.x.domain, route);
    assert.deepEqual(turned.resolvedScales.x.domain, vertical.resolvedScales.y.domain, route);
  }
  assert.equal(layer(vertical).encoding.x.field, "v_value", "the program it was appended to is unchanged");
});

test("turning a density back gives the density it started as", () => {
  for (const options of [{}, { groupBy: "g" }, { bandwidth: 2, valueScale: { domain: [0, 30] } }]) {
    const vertical = assembled(options);
    const back = vertical.editDensity({ target: "m", densityChannel: "x" }).editDensity({ target: "m", densityChannel: "y" });
    assert.deepEqual(positions(back), positions(vertical), JSON.stringify(options));
    assert.deepEqual(curves(back), curves(vertical), JSON.stringify(options));
    assert.deepEqual(back.resolvedScales, vertical.resolvedScales, JSON.stringify(options));
  }
});

test("a turn keeps the value scale the density was given, on the value's new axis", () => {
  const vertical = assembled({ valueScale: { domain: [0, 30], nice: false } });
  const turned = vertical.editDensity({ target: "m", densityChannel: "x" });
  assert.deepEqual(vertical.resolvedScales.x.domain, [0, 30]);
  assert.deepEqual(turned.resolvedScales.y.domain, [0, 30]);
  assert.equal(turned.resolvedScales.x.domain[0], 0, "the density's own scale starts at zero");
  // A value scale stated with the turn is the turned density's.
  const restated = vertical.editDensity({ target: "m", densityChannel: "x", valueScale: { domain: [0, 50] } });
  assert.deepEqual(restated.resolvedScales.y.domain, [0, 50]);
});

test("a createDensityPlot plot takes the same turn from the density's own editor", () => {
  const plot = base().createDensityPlot({ id: "m", data: "d", field: "v" });
  const byPlot = plot.editPlot({ orientation: "horizontal" });
  for (const turned of [plot.editDensity({ densityChannel: "x" }), plot.encodeDensity({ densityChannel: "x" })]) {
    assert.deepEqual(curves(turned), curves(byPlot));
    assert.deepEqual(turned.resolvedScales, byPlot.resolvedScales);
    const text = id => turned.graphicSpec.objects[id].properties.text;
    assert.equal(text("yAxisTitle"), byPlot.graphicSpec.objects.yAxisTitle.properties.text);
    assert.equal(text("xAxisTitle"), byPlot.graphicSpec.objects.xAxisTitle.properties.text);
  }
});
