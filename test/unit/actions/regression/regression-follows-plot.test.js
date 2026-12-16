import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "../../../../src/persistence.js";

// A regression explains the points it was fitted to. What it read from them
// (their fields, their data, their series) follows them through later calls;
// what its author stated stays; and a call that would leave it without points
// to explain is refused with the call that takes it off. These tests pin that
// rule for every way the points can change afterwards.

// `v` rises with `u`, `w` falls with it. `g` has two groups of six rows, `c`
// three of four, and `k` six of two: too few rows each for a fit of its own.
const rows = Array.from({ length: 12 }, (_, i) => ({
  u: i + 1,
  v: 2 * (i + 1) + (i % 3) - 1,
  w: 40 - 3 * (i + 1) + ((i * 7) % 5) - 2,
  c: ["north", "south", "west"][i % 3],
  g: i % 2 === 0 ? "A" : "B",
  k: `k${i % 6}`
}));

const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const scatter = (options = {}) => base().createScatterPlot({ id: "pts", x: "u", y: "v", ...options });

const FOLLOW = { mode: "follow", roles: ["data", "x", "y"] };
const PARTS = ["pts", "ptsRegressionBands", "ptsRegressionLines"];

const layerIds = program => program.semanticSpec.layers.map(layer => layer.id);
const layer = (program, id = "pts") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const dataset = (program, id) => program.semanticSpec.datasets.find(candidate => candidate.id === id);
const regression = (program, id = "pts") => program.markConfigs[id]?.regression;
const binding = (program, id = "pts") => layer(program, id).derivedBindings?.regression;
const fit = (program, id = "pts") => dataset(program, regression(program, id).dataId);
const transform = (program, id = "pts") => fit(program, id).transform[0];
const lines = (program, id = "pts") => program.graphicSpec.objects[regression(program, id).lineId].items;
const bands = (program, id = "pts") => program.graphicSpec.objects[regression(program, id).bandId].items;
const snapshot = program => JSON.stringify([
  program.semanticSpec, program.graphicSpec, program.materializationConfigs, program.markConfigs, program.guideConfigs
]);
const refusal = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};

// The regression of `program` is the one a fresh request on `expected` fits.
function assertFittedLike(program, expected, message) {
  assert.deepEqual(fit(program).values, fit(expected).values, message);
  assert.deepEqual(transform(program), transform(expected), message);
  assert.deepEqual(
    lines(program).map(item => item.properties.commands),
    lines(expected).map(item => item.properties.commands),
    message
  );
}

// --- A. What the regression reads from its points follows them -------------

test("a regression that reads its fields from the points follows them; one given its fields stays", () => {
  assert.deepEqual(binding(scatter().createRegression()), FOLLOW);
  assert.deepEqual(binding(scatter().createRegression({ method: "polynomial", degree: 2 })), FOLLOW);
  assert.deepEqual(binding(base().createRegressionPlot({ id: "pts", x: "u", y: "v" })), FOLLOW);

  // Either field named is the author's statement of what the regression explains.
  assert.equal(binding(scatter().createRegression({ x: "u", y: "v" })), undefined);
  assert.equal(binding(scatter().createRegression({ y: "v" })), undefined);
  assert.equal(binding(scatter().createRegression({ x: "u" })), undefined);

  // A stated binding decides either way.
  assert.equal(binding(scatter().createRegression({ sourceBinding: "fixed" })), undefined);
  assert.deepEqual(binding(scatter().createRegression({ x: "u", y: "v", sourceBinding: "follow" })), FOLLOW);
});

test("the fitted line stays the current mark whichever way the regression is bound", () => {
  for (const options of [{}, { sourceBinding: "follow" }, { sourceBinding: "fixed" }, { x: "u", y: "v" }]) {
    const context = scatter().createRegression(options).context;
    assert.equal(context.currentMark, "ptsRegressionLines", JSON.stringify(options));
    // The fit is the regression's own table: a later plot without data reads the points' data.
    assert.equal(context.currentData, "d", JSON.stringify(options));
  }
});

test("re-encoding a position of the points fits a following regression to the new field", () => {
  const fitted = scatter().createRegression();
  const moved = fitted.encodeY({ target: "pts", field: "w" });

  assert.deepEqual(layerIds(moved), PARTS);
  assert.equal(regression(moved).y, "w");
  assert.equal(transform(moved).y, "w");
  assert.equal(layer(moved, "ptsRegressionLines").encoding.y.field, "w");
  assertFittedLike(moved, scatter({ y: "w" }).createRegression());
  // `w` falls with `u`: the fit that rose now falls.
  assert.ok(fit(fitted).values.at(-1).v > fit(fitted).values[0].v);
  assert.ok(fit(moved).values.at(-1).w < fit(moved).values[0].w);
  // The request was about the points, and they stay the mark being worked on.
  assert.equal(moved.context.currentMark, "pts");
  // The earlier chart is as it was.
  assert.equal(transform(fitted).y, "v");

  const plot = base().createRegressionPlot({ id: "pts", x: "u", y: "v" }).encodeY({ target: "pts", field: "w" });
  assert.equal(transform(plot).y, "w");
  assertFittedLike(plot, scatter({ y: "w" }).createRegression());
});

test("a regression that was given its fields keeps them when the points are re-encoded", () => {
  const fitted = scatter().createRegression({ x: "u", y: "v" });
  const moved = fitted.encodeY({ target: "pts", field: "w" });

  assert.equal(layer(moved).encoding.y.field, "w");
  assert.equal(transform(moved).y, "v");
  assert.deepEqual(fit(moved).values, fit(fitted).values);
  assert.equal(binding(moved), undefined);

  const pinned = scatter().createRegression({ sourceBinding: "fixed" }).encodeY({ target: "pts", field: "w" });
  assert.equal(transform(pinned).y, "v");
});

test("naming a field or data on editRegression pins the regression to it", () => {
  const named = scatter().createRegression().editRegression({ y: "w" });
  assert.equal(binding(named), undefined);
  assert.equal(transform(named).y, "w");
  assert.equal(layer(named).encoding.y.field, "v");
  // It stays where it was put when the points move on.
  assert.equal(transform(named.encodeY({ target: "pts", field: "u" })).y, "w");

  // Parameters are not what the regression reads from the points: it still follows.
  const tuned = scatter().createRegression().editRegression({ level: 0.9 });
  assert.deepEqual(binding(tuned), FOLLOW);
  assert.equal(transform(tuned.encodeY({ target: "pts", field: "w" })).y, "w");
});

test("a following regression is fitted to the series of its points when they are re-encoded", () => {
  const fitted = scatter().createRegression();
  assert.equal(lines(fitted).length, 1);
  assert.equal(regression(fitted).groupBy, undefined);

  const grouped = fitted.encodeColor({ target: "pts", field: "g" });
  assert.equal(regression(grouped).groupBy, "g");
  assert.equal(transform(grouped).groupBy, "g");
  assert.equal(lines(grouped).length, 2);
  assert.equal(bands(grouped).length, 2);
  assertFittedLike(grouped, scatter({ color: "g" }).createRegression());
  // Each line takes the color its series has on the points.
  assert.equal(regression(grouped).colorScale, "color");
  assert.deepEqual(
    lines(grouped).map(item => item.properties.stroke),
    lines(scatter({ color: "g" }).createRegression()).map(item => item.properties.stroke)
  );

  const regrouped = grouped.encodeColor({ target: "pts", field: "c" });
  assert.equal(regression(regrouped).groupBy, "c");
  assert.equal(lines(regrouped).length, 3);

  const ungrouped = grouped.removeEncoding({ target: "pts", channel: "color" });
  assert.equal(regression(ungrouped).groupBy, undefined);
  assert.equal(lines(ungrouped).length, 1);
  assert.deepEqual(fit(ungrouped).values, fit(fitted).values);
});

test("a grouping the author stated stays when the points are re-encoded", () => {
  const single = scatter().createRegression({ groupBy: false }).encodeColor({ target: "pts", field: "g" });
  assert.equal(regression(single).groupBy, undefined);
  assert.equal(lines(single).length, 1);

  const byRegion = scatter().createRegression({ groupBy: "c" }).encodeColor({ target: "pts", field: "g" });
  assert.equal(regression(byRegion).groupBy, "c");
  assert.equal(lines(byRegion).length, 3);

  // Stating it later pins it from then on.
  const pinned = scatter({ color: "g" }).createRegression().editRegression({ groupBy: false });
  assert.equal(lines(pinned).length, 1);
  assert.equal(lines(pinned.encodeColor({ target: "pts", field: "c" })).length, 1);
});

// A field drawn with too few rows per value (`k`) cannot give each series a
// fit: the regression is then one fit for all points, whichever came first.
const ORDERS = {
  "encodeColor then createRegression": (program, field) => program.encodeColor({ target: "pts", field }).createRegression(),
  "createRegression then encodeColor": (program, field) => program.createRegression().encodeColor({ target: "pts", field }),
  "editPlot then createRegression": (program, field) => program.editPlot({ color: field }).createRegression(),
  "createRegression then editPlot": (program, field) => program.createRegression().editPlot({ color: field }),
  "a regression plot recoloured": (program, field) =>
    base().createRegressionPlot({ id: "pts", x: "u", y: "v" }).encodeColor({ target: "pts", field })
};
const strokes = program => [...new Set(lines(program).map(item => item.properties.stroke))];

test("series the regression cannot each fit give one fit for all points, in either order", () => {
  const overall = scatter().createRegression();
  for (const [name, edit] of Object.entries(ORDERS)) {
    const recolored = edit(scatter(), "k");
    assert.equal(layer(recolored).encoding.color.field, "k", name);
    assert.equal(regression(recolored).groupBy, undefined, name);
    assert.equal(regression(recolored).groupByInferred, true, name);
    assert.equal(lines(recolored).length, 1, name);
    assert.deepEqual(fit(recolored).values, fit(overall).values, name);
    // A field whose series can each be fitted groups it again: one coloured line per series.
    const regrouped = recolored.encodeColor({ target: "pts", field: "c" });
    assert.equal(regression(regrouped).groupBy, "c", name);
    assert.equal(lines(regrouped).length, 3, name);
    assert.equal(strokes(regrouped).length, 3, name);
  }
});

test("a regression fitted by colour series draws the same chart whichever came first", () => {
  for (const field of ["c", "g", "k"]) {
    const drawn = Object.entries(ORDERS).slice(0, 4).map(([name, edit]) => {
      const program = edit(scatter(), field);
      return { name, lines: lines(program).length, strokes: strokes(program), commands: lines(program).map(item => item.properties.commands) };
    });
    for (const entry of drawn.slice(1)) {
      assert.deepEqual({ ...entry, name: undefined }, { ...drawn[0], name: undefined }, `${field}: ${entry.name}`);
    }
    // One line per series that can be fitted, coloured as its points.
    assert.equal(drawn[0].lines, { c: 3, g: 2, k: 1 }[field], field);
    if (field !== "k") {
      const program = ORDERS["createRegression then encodeColor"](scatter(), field);
      const pointPaint = new Map(program.graphicSpec.objects.pts.items.map((item, index) => [rows[index][field], item.properties.fill]));
      assert.deepEqual(new Set(strokes(program)), new Set(pointPaint.values()), field);
    }
  }
});

test("an explicit grouping and a continuous colour are not the points' series", () => {
  const stated = scatter().createRegression({ groupBy: "c" }).encodeColor({ target: "pts", field: "k" });
  assert.equal(regression(stated).groupBy, "c");
  assert.equal(lines(stated).length, 3);
  for (const edit of [
    program => program.encodeColor({ target: "pts", field: "u", fieldType: "quantitative" }).createRegression(),
    program => program.createRegression().encodeColor({ target: "pts", field: "u", fieldType: "quantitative" })
  ]) {
    const continuous = edit(scatter());
    assert.equal(regression(continuous).groupBy, undefined);
    assert.equal(lines(continuous).length, 1);
  }
  // Handed back to the points, the same rule: series it cannot fit give one fit.
  const handedBack = scatter({ color: "k" }).createRegression({ groupBy: false }).editRegression({ groupBy: true });
  assert.equal(regression(handedBack).groupBy, undefined);
  assert.equal(regression(handedBack).groupByInferred, true);
  assert.equal(lines(handedBack).length, 1);
});

// --- B. A plot revision fits the regression again ---------------------------

test("editPlot fits an attached regression again on the plot it draws", () => {
  const fitted = scatter().createRegression();

  const moved = fitted.editPlot({ y: "w" });
  assert.deepEqual(layerIds(moved), PARTS);
  assert.equal(layer(moved).encoding.y.field, "w");
  assert.equal(transform(moved).y, "w");
  assert.deepEqual(binding(moved), FOLLOW);
  assertFittedLike(moved, scatter({ y: "w" }).createRegression());
  assert.equal(moved.context.currentMark, "pts");

  const grouped = fitted.editPlot({ color: "g" });
  assert.deepEqual(layerIds(grouped), PARTS);
  assert.equal(regression(grouped).groupBy, "g");
  assert.equal(lines(grouped).length, 2);
  assertFittedLike(grouped, scatter({ color: "g" }).createRegression());

  const turned = fitted.editPlot({ orientation: "horizontal" });
  assert.equal(regression(turned).x, "v");
  assert.equal(regression(turned).y, "u");

  // The earlier chart is as it was.
  assert.deepEqual(layerIds(fitted), PARTS);
  assert.equal(transform(fitted).y, "v");
});

test("a regression that was given its fields keeps them through a revision", () => {
  for (const options of [{ x: "u", y: "v" }, { sourceBinding: "fixed" }]) {
    const fitted = scatter().createRegression(options);
    const moved = fitted.editPlot({ y: "w" });
    assert.deepEqual(layerIds(moved), PARTS);
    assert.equal(layer(moved).encoding.y.field, "w");
    assert.equal(regression(moved).x, "u");
    assert.equal(regression(moved).y, "v");
    assert.equal(binding(moved), undefined);
    assert.deepEqual(fit(moved).values, fit(fitted).values);
  }
  const followed = scatter().createRegression({ x: "u", y: "v", sourceBinding: "follow" }).editPlot({ y: "w" });
  assert.equal(regression(followed).y, "w");
  assert.deepEqual(binding(followed), FOLLOW);
});

test("the fit, its placement and its stated grouping come through a revision", () => {
  const cubic = scatter()
    .createRegression({ method: "polynomial", degree: 3, level: 0.9, interval: "prediction", placement: "plot-last" })
    .editPlot({ y: "w" });
  assert.deepEqual(regression(cubic).parameters, {
    method: "polynomial", degree: 3, confidenceMethod: "student-t", level: 0.9, interval: "prediction"
  });
  assert.equal(regression(cubic).placement, "plot-last");
  assert.equal(transform(cubic).y, "w");
  assertFittedLike(cubic, scatter({ y: "w" })
    .createRegression({ method: "polynomial", degree: 3, level: 0.9, interval: "prediction", placement: "plot-last" }));

  const loess = scatter().createRegression({ method: "loess", span: 0.6 }).editPlot({ y: "w" });
  assert.equal(regression(loess).parameters.method, "loess");
  assert.equal(regression(loess).parameters.span, 0.6);
  assert.deepEqual(layerIds(loess), ["pts", "ptsRegressionLines"]);

  const bandless = scatter().createRegression({ band: false }).editPlot({ y: "w" });
  assert.deepEqual(layerIds(bandless), ["pts", "ptsRegressionLines"]);
  assert.equal(regression(bandless).bandId, undefined);

  const byRegion = scatter().createRegression({ groupBy: "c" }).editPlot({ color: "g" });
  assert.equal(regression(byRegion).groupBy, "c");
  assert.equal(lines(byRegion).length, 3);
  const single = scatter().createRegression({ groupBy: false }).editPlot({ color: "g" });
  assert.equal(lines(single).length, 1);
});

test("what was authored on the band and the line comes through a revision", () => {
  const styled = scatter().createRegression()
    .editRegressionLine({ strokeWidth: 7 })
    .editRegressionBand({ color: "#ff0000", opacity: 0.4 });
  assert.equal(lines(styled)[0].properties.strokeWidth, 7);

  for (const [name, revise] of [
    ["editPlot y", program => program.editPlot({ y: "w" })],
    ["editPlot color", program => program.editPlot({ color: "g" })],
    ["switchMark point", program => program.switchMark({ to: "point" })]
  ]) {
    const revised = revise(styled);
    assert.deepEqual(layerIds(revised), PARTS, name);
    assert.ok(lines(revised).every(item => item.properties.strokeWidth === 7), name);
    assert.ok(bands(revised).every(item => item.properties.fill === "#ff0000"), name);
    assert.ok(bands(revised).every(item => item.properties.opacity === 0.4), name);
  }

  // A plot that fits its own regression keeps the same authored looks.
  const plot = base().createRegressionPlot({ id: "pts", x: "u", y: "v" })
    .editRegressionLine({ strokeWidth: 7 })
    .editRegressionBand({ color: "#ff0000", opacity: 0.4 })
    .editPlot({ y: "w" });
  assert.equal(lines(plot)[0].properties.strokeWidth, 7);
  assert.equal(bands(plot)[0].properties.fill, "#ff0000");
  assert.equal(bands(plot)[0].properties.opacity, 0.4);

  // Looks stated with the regression itself are its request, and come back with it.
  const requested = scatter().createRegression({ line: { strokeWidth: 6 } }).editPlot({ y: "w" });
  assert.equal(lines(requested)[0].properties.strokeWidth, 6);
  const edited = scatter().createRegression().editRegression({ line: { strokeWidth: 5 } }).editPlot({ y: "w" });
  assert.equal(lines(edited)[0].properties.strokeWidth, 5);
});

test("what reads the regression is carried with it", () => {
  // Labels on the fitted line.
  const labelled = scatter().createRegression()
    .createMarkLabels({ id: "fitLabels", source: "ptsRegressionLines", field: "u" })
    .editPlot({ y: "w" });
  assert.deepEqual(layerIds(labelled), [...PARTS, "fitLabels"]);
  assert.equal(layer(labelled, "fitLabels").source, "ptsRegressionLines");
  assert.equal(layer(labelled, "fitLabels").encoding.y.field, "w");

  // A legend made for the fitted series.
  const keyed = scatter().createRegression({ groupBy: "g" })
    .createLegend({ target: "ptsRegressionLines" })
    .editLegend({ position: "bottom" })
    .editPlot({ y: "w" });
  assert.deepEqual(
    Object.values(keyed.guideConfigs.legend).map(legend => [legend.target, legend.position]),
    [["ptsRegressionLines", "bottom"]]
  );

  // Statistics derived from the fit are derived from the new fit.
  const measured = scatter().createRegression()
    .createRegressionStatisticsData({ id: "stats", source: "ptsRegressionData" });
  const slope = program => {
    const current = program.materializationConfigs.data.regressionStatistics.stats.current;
    assert.equal(dataset(program, current).source, regression(program).dataId);
    return dataset(program, current).values[0].slope;
  };
  assert.ok(slope(measured) > 0);
  const revised = measured.editPlot({ y: "w" });
  assert.ok(slope(revised) < 0);
  assert.equal(
    slope(revised),
    slope(scatter({ y: "w" }).createRegression().createRegressionStatisticsData({ id: "stats", source: "ptsRegressionData" }))
  );
});

test("a filter on the points is the data the regression follows, and its removal the data it returns to", () => {
  const filter = { target: "pts", field: "u", op: "gt", value: 4 };
  const filtered = scatter().createRegression().filterMarks(filter);
  assert.equal(regression(filtered).source, "ptsFilteredData");
  assert.deepEqual(fit(filtered).values.map(row => row.u), [5, 6, 7, 8, 9, 10, 11, 12]);

  const restored = filtered.removeMarkFilter({ target: "pts" });
  assert.equal(regression(restored).source, "d");
  assert.deepEqual(fit(restored).values, fit(scatter().createRegression()).values);
  // Nothing of the filter is left behind.
  assert.deepEqual(restored.semanticSpec.datasets.map(candidate => candidate.id), ["d", regression(restored).dataId]);

  const revised = filtered.editPlot({ y: "w" });
  assert.equal(regression(revised).source, "ptsFilteredData");
  assert.equal(transform(revised).y, "w");
  assert.deepEqual(fit(revised).values.map(row => row.u), [5, 6, 7, 8, 9, 10, 11, 12]);
});

test("a plot that fits its own regression takes over the one attached to the points", () => {
  const cubic = scatter().createRegression({ method: "polynomial", degree: 3 }).editRegressionLine({ strokeWidth: 9 });

  const plot = cubic.switchMark({ to: "regression" });
  assert.equal(plot.materializationConfigs.plots.pts.action, "createRegressionPlot");
  assert.deepEqual(layerIds(plot), PARTS);
  assert.equal(regression(plot).parameters.method, "polynomial");
  assert.equal(regression(plot).parameters.degree, 3);
  assert.equal(lines(plot)[0].properties.strokeWidth, 9);
  // The fit is part of the plot's own request now, and later revisions keep it.
  assert.equal(plot.materializationConfigs.plots.pts.options.method, "polynomial");
  assert.equal(plot.materializationConfigs.plots.pts.options.degree, 3);
  const later = plot.editPlot({ y: "w" });
  assert.equal(regression(later).parameters.degree, 3);
  assert.equal(transform(later).y, "w");
  assert.equal(lines(later)[0].properties.strokeWidth, 9);

  // A fit stated with the switch is the author's newer word.
  const loess = cubic.switchMark({ to: "regression", method: "loess" });
  assert.equal(regression(loess).parameters.method, "loess");
});

test("a regression on points assembled from encoders follows them the same way", () => {
  const assembled = base().createPointMark({ id: "pts" }).encodeX({ field: "u" }).encodeY({ field: "v" })
    .createRegression({ target: "pts" });
  assert.deepEqual(binding(assembled), FOLLOW);
  assert.equal(transform(assembled.encodeY({ target: "pts", field: "w" })).y, "w");
  assert.equal(lines(assembled.encodeColor({ target: "pts", field: "g" })).length, 2);
});

test("an editable snapshot keeps what the regression follows", () => {
  const restored = deserializeProgram(serializeProgram(scatter().createRegression()));
  assert.deepEqual(binding(restored), FOLLOW);
  assert.equal(lines(restored.encodeColor({ target: "pts", field: "g" })).length, 2);
  assert.equal(transform(restored.editPlot({ y: "w" })).y, "w");

  const stated = deserializeProgram(serializeProgram(scatter().createRegression({ groupBy: false })));
  assert.equal(lines(stated.encodeColor({ target: "pts", field: "g" })).length, 1);
});

// --- C. What cannot hold the regression is refused, never dropped -----------

test("a revision whose plot cannot hold the regression is refused with the call that removes it", () => {
  const fitted = scatter().createRegression();
  const before = snapshot(fitted);
  const cases = [
    ["switchMark", program => program.switchMark({ to: "line" }), /"pts" is drawn as a line mark/],
    ["switchMark", program => program.switchMark({ to: "bar", x: "c" }), /"pts" is drawn as a bar mark/],
    ["editPlot", program => program.editPlot({ x: "c" }), /the x position of "pts" reads "c" as nominal/]
  ];
  for (const [name, revise, cause] of cases) {
    const refused = refusal(() => revise(fitted));
    assert.equal(refused.code, "incompatible-resource", name);
    assert.equal(refused.reason, "regression-not-kept", name);
    assert.equal(refused.use, "removeRegression", name);
    assert.equal(refused.target, "pts", name);
    assert.equal(refused.action, name);
    assert.match(refused.message, new RegExp(`^${name} cannot keep the regression of "pts": `));
    assert.match(refused.message, cause);
    assert.ok(refused.message.includes('removeRegression({ target: "pts" })'), name);
    // Nothing was dropped from the chart the request was made on.
    assert.equal(snapshot(fitted), before, name);
    assert.deepEqual(layerIds(fitted), PARTS);

    // The named call gets the author out: the same revision then goes through.
    const revised = revise(fitted.removeRegression({ target: "pts" }));
    assert.deepEqual(layerIds(revised), ["pts"], name);
  }
});

test("a fixed regression is refused the same way: a stated field does not make a line mark hold it", () => {
  const fitted = scatter().createRegression({ x: "u", y: "v" });
  const refused = refusal(() => fitted.switchMark({ to: "line" }));
  assert.equal(refused.reason, "regression-not-kept");
  assert.equal(refused.use, "removeRegression");
  assert.equal(refused.target, "pts");
});

test("re-encoding that leaves the points without two quantitative positions is refused the same way", () => {
  const cases = [
    ["encodeX", program => program.encodeX({ target: "pts", field: "c", fieldType: "nominal" }),
      /the x position of "pts" would read "c" as nominal/],
    ["encodeY", program => program.encodeY({ target: "pts", field: "g", fieldType: "nominal" }),
      /the y position of "pts" would read "g" as nominal/]
  ];
  for (const options of [{}, { x: "u", y: "v" }]) {
    const fitted = scatter().createRegression(options);
    const before = snapshot(fitted);
    // The drawn points need their y whatever the regression reads: removing
    // it is refused as a position the mark needs, before the regression.
    const removal = refusal(() => fitted.removeEncoding({ target: "pts", channel: "y" }));
    assert.equal(removal.reason, "position-required");
    assert.equal(snapshot(fitted), before);
    for (const [name, edit, cause] of cases) {
      const refused = refusal(() => edit(fitted));
      assert.equal(refused.code, "incompatible-resource", name);
      assert.equal(refused.reason, "regression-not-kept", name);
      assert.equal(refused.use, "removeRegression", name);
      assert.equal(refused.target, "pts", name);
      assert.equal(refused.action, name);
      assert.match(refused.message, cause);
      assert.ok(refused.message.includes('removeRegression({ target: "pts" })'), name);
      assert.equal(snapshot(fitted), before, name);
    }
  }
});

// --- D. removeRegression ----------------------------------------------------

test("removeRegression leaves exactly the points it was fitted to", () => {
  const points = scatter();
  const removed = points.createRegression().removeRegression({ target: "pts" });

  assert.deepEqual(layerIds(removed), ["pts"]);
  assert.deepEqual(removed.semanticSpec.datasets.map(candidate => candidate.id), ["d"]);
  assert.deepEqual(removed.semanticSpec.scales.map(scale => scale.id), ["x", "y"]);
  assert.equal(regression(removed), undefined);
  assert.equal(binding(removed), undefined);
  // The chart is the scatter plot it was before the regression: points, scales, guides and all.
  assert.equal(snapshot(removed), snapshot(points));
  assert.deepEqual(removed.context, points.context);
  assert.equal(removed.trace.children.at(-1).op, "removeRegression");
});

test("removeRegression takes the color scale the regression made for itself and leaves the points' own", () => {
  const shaped = scatter().encodeShape({ target: "pts", field: "c" }).createRegression({ target: "pts" });
  assert.equal(regression(shaped).colorScale, "ptsRegressionColor");
  assert.equal(lines(shaped).length, 3);
  assert.deepEqual(shaped.removeRegression().semanticSpec.scales.map(scale => scale.id), ["x", "y", "shape"]);

  const colored = scatter({ color: "g" });
  const removed = colored.createRegression().removeRegression();
  assert.deepEqual(removed.semanticSpec.scales.map(scale => scale.id), ["x", "y", "color"]);
  assert.equal(snapshot(removed), snapshot(colored));
});

test("removeRegression finds its regression from the points, from a part of it, or from the current mark", () => {
  const points = scatter();
  const fitted = points.createRegression();
  for (const options of [undefined, {}, { target: "pts" }, { target: "ptsRegressionLines" }, { target: "ptsRegressionBands" }]) {
    assert.equal(snapshot(fitted.removeRegression(options)), snapshot(points), JSON.stringify(options));
  }
  // Removed after later edits, it leaves the points as those edits left them.
  const later = fitted.encodeY({ target: "pts", field: "w" }).removeRegression();
  assert.deepEqual(layerIds(later), ["pts"]);
  assert.equal(layer(later).encoding.y.field, "w");
  assert.deepEqual(later.semanticSpec.datasets.map(candidate => candidate.id), ["d"]);
});

test("removeRegression with no regression to remove changes nothing", () => {
  const points = scatter();
  assert.equal(snapshot(points.removeRegression()), snapshot(points));
  assert.equal(snapshot(points.removeRegression({ target: "pts" })), snapshot(points));
  assert.deepEqual(points.removeRegression().context, points.context);
  const empty = base();
  assert.equal(snapshot(empty.removeRegression()), snapshot(empty));
});

test("removeRegression refuses a target that is no mark, and asks which when several marks have one", () => {
  const two = base().createScatterPlot({ id: "a", x: "u", y: "v" }).createRegression()
    .createPointMark({ id: "b", data: "d" }).encodeX({ target: "b", field: "u" }).encodeY({ target: "b", field: "w" })
    .createRegression({ target: "b" });
  // A removal is not decided by the regression made last.
  assert.deepEqual(refusal(() => two.removeRegression()).candidates, ["a", "b"]);
  assert.deepEqual(layerIds(two.removeRegression({ target: "b" })), ["a", "aRegressionBands", "aRegressionLines", "b"]);
  assert.deepEqual(layerIds(two.removeRegression({ target: "a" })), ["a", "b", "bRegressionBands", "bRegressionLines"]);

  const elsewhere = two.createPointMark({ id: "other", data: "d" })
    .encodeX({ target: "other", field: "u" }).encodeY({ target: "other", field: "v" });
  const ambiguous = refusal(() => elsewhere.removeRegression());
  assert.equal(ambiguous.code, "ambiguous-resource");
  assert.equal(ambiguous.optionPath, "target");
  assert.deepEqual(ambiguous.candidates, ["a", "b"]);

  const unknown = refusal(() => two.removeRegression({ target: "nope" }));
  assert.equal(unknown.code, "missing-resource");
  assert.equal(unknown.resourceId, "nope");
  assert.equal(unknown.optionPath, "target");
  assert.deepEqual(unknown.candidates, ["a", "b"]);

  assert.throws(() => two.removeRegression({ target: "a", data: "d" }), /data/);
});

test("removing the regression of a regression plot leaves a scatter plot of the same points", () => {
  const start = base();
  const plot = start.createRegressionPlot({ id: "pts", x: "u", y: "v", method: "polynomial", degree: 2 });
  const removed = plot.removeRegression();

  assert.deepEqual(layerIds(removed), ["pts"]);
  assert.deepEqual(removed.semanticSpec.datasets.map(candidate => candidate.id), ["d"]);
  // Its request is a scatter plot's now: a later revision does not fit the regression again.
  assert.deepEqual(removed.materializationConfigs.plots.pts, {
    action: "createScatterPlot", options: { id: "pts", x: "u", y: "v" }, depth: 0, scales: ["x", "y"]
  });
  // It is the chart the scatter plot of those points draws, scales and guides included.
  assert.equal(snapshot(removed), snapshot(start.createScatterPlot({ id: "pts", x: "u", y: "v" })));
  const grouped = start.createRegressionPlot({ id: "pts", x: "u", y: "v", color: "g" }).removeRegression();
  assert.equal(snapshot(grouped), snapshot(start.createScatterPlot({ id: "pts", x: "u", y: "v", color: "g" })));
  const later = removed.editPlot({ y: "w" });
  assert.deepEqual(layerIds(later), ["pts"]);
  assert.equal(layer(later).encoding.y.field, "w");
  assert.deepEqual(layerIds(removed.switchMark({ to: "line" })), ["pts"]);
});

test("a fit that statistics still read is succeeded by the next regression of the points", () => {
  const measured = scatter().createRegression()
    .createRegressionStatisticsData({ id: "stats", source: "ptsRegressionData" });
  const removed = measured.removeRegression();
  // The statistics keep the fit they were derived from.
  assert.deepEqual(layerIds(removed), ["pts"]);
  assert.deepEqual(removed.semanticSpec.datasets.map(candidate => candidate.id), ["d", "ptsRegressionData", "stats"]);

  const again = removed.encodeY({ target: "pts", field: "w" }).createRegression({ target: "pts" });
  const current = again.materializationConfigs.data.regressionStatistics.stats.current;
  assert.equal(dataset(again, current).source, regression(again).dataId);
  assert.ok(dataset(again, current).values[0].slope < 0);
  assert.equal(dataset(again, "ptsRegressionData"), undefined);
});

test("removeMark on a part of a regression names the call that removes the regression", () => {
  const fitted = scatter().createRegression();
  for (const part of ["ptsRegressionLines", "ptsRegressionBands"]) {
    const refused = refusal(() => fitted.removeMark({ target: part }));
    assert.equal(refused.code, "incompatible-resource", part);
    assert.equal(refused.reason, "owned-mark", part);
    assert.equal(refused.use, "removeRegression", part);
    assert.equal(refused.target, "pts", part);
    assert.ok(refused.message.includes('removeRegression({ target: "pts" })'), part);
  }
  // Removing the points still removes everything fitted to them.
  assert.deepEqual(layerIds(fitted.removeMark({ target: "pts" })), []);
});

test("following is a rule about every request, not part of reconciling the theme", async () => {
  const { reconcileProgramTheme } = await import("../../../../src/actions/theme/reconcile.js");
  const fitted = scatter().createRegression({ target: "pts", sourceBinding: "follow" });
  // A program whose points moved under the regression without a request (a
  // state no request leaves) is not refitted by theme reconciliation.
  const layers = fitted.semanticSpec.layers.map(layer => layer.id !== "pts" ? layer
    : { ...layer, encoding: { ...layer.encoding, y: { ...layer.encoding.y, field: "w" } } });
  const moved = fitted._clone({ semanticSpec: { ...fitted.semanticSpec, layers } });
  const reconciled = reconcileProgramTheme(moved, { source: fitted, metadata: { op: "editSemantic" } });
  assert.equal(reconciled.markConfigs.pts.regression.y, fitted.markConfigs.pts.regression.y);
  // A request refits it: the regression reads the field the points now show.
  assert.equal(fitted.encodeY({ target: "pts", field: "w" }).markConfigs.pts.regression.y, "w");
});
