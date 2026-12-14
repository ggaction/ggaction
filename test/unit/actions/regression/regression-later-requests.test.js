import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A chart is edited by appending calls. These tests pin what a later request
// means for a regression that is already there: asking for it again, turning
// its plot, revising a plot that fits it itself, editing the regression of
// such a plot, handing its grouping back to the points, and taking it off a
// faceted chart. One rule runs through all of them: what the request states
// decides, what the regression read from its points follows them, and what
// cannot be kept is refused with the call that gets the author out.

// `v` rises with `u`, `w` falls with it. `g` has two groups of six rows and
// `c` three of four.
const rows = Array.from({ length: 12 }, (_, i) => ({
  u: i + 1,
  v: 2 * (i + 1) + (i % 3) - 1,
  w: 40 - 3 * (i + 1) + ((i * 7) % 5) - 2,
  c: ["north", "south", "west"][i % 3],
  g: i % 2 === 0 ? "A" : "B"
}));

const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const scatter = (options = {}) => base().createScatterPlot({ id: "pts", x: "u", y: "v", ...options });
const regressionPlot = (options = {}) => base().createRegressionPlot({ id: "pts", x: "u", y: "v", ...options });

const FOLLOW = { mode: "follow", roles: ["data", "x", "y"] };
const PARTS = ["pts", "ptsRegressionBands", "ptsRegressionLines"];

const layerIds = program => program.semanticSpec.layers.map(layer => layer.id);
const scaleIds = program => program.semanticSpec.scales.map(scale => scale.id);
const datasetIds = program => program.semanticSpec.datasets.map(dataset => dataset.id);
const layer = (program, id = "pts") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const dataset = (program, id) => program.semanticSpec.datasets.find(candidate => candidate.id === id);
const regression = (program, id = "pts") => program.markConfigs[id]?.regression;
const binding = (program, id = "pts") => layer(program, id).derivedBindings?.regression;
const fit = (program, id = "pts") => dataset(program, regression(program, id).dataId);
const transform = (program, id = "pts") => fit(program, id).transform[0];
const lines = (program, id = "pts") => program.graphicSpec.objects[regression(program, id).lineId].items;
const record = (program, id = "pts") => program.materializationConfigs.plots[id];
const lastRequest = program => program.trace.children.at(-1);
const state = program => JSON.stringify([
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

// --- Asking for the regression again ---------------------------------------

test("createRegression on points that have a regression revises that regression", () => {
  const fitted = scatter().createRegression();

  // A request that states nothing leaves the chart as it is.
  for (const again of [fitted.createRegression(), fitted.createRegression({ target: "pts" })]) {
    assert.equal(state(again), state(fitted));
    assert.equal(lastRequest(again).op, "createRegression");
    assert.deepEqual(lastRequest(again).children, []);
  }

  // What the request states is said to the regression that is there.
  const loess = fitted.createRegression({ method: "loess" });
  assert.deepEqual(layerIds(loess), ["pts", "ptsRegressionLines"]);
  assert.equal(regression(loess).parameters.method, "loess");
  assert.deepEqual(binding(loess), FOLLOW);
  assert.deepEqual(lastRequest(loess).children.map(child => child.op), ["editRegression"]);
  assertFittedLike(loess, scatter().createRegression({ method: "loess" }));
  // One fit is left, not the first one beside the second.
  assert.deepEqual(datasetIds(loess).filter(id => id.startsWith("ptsRegression")), [regression(loess).dataId]);

  const grouped = fitted.createRegression({ groupBy: "g" });
  assert.deepEqual(layerIds(grouped), PARTS);
  assert.equal(lines(grouped).length, 2);
  assert.equal(regression(grouped).groupBy, "g");

  // Fields named here are the author's, as they are on a first request.
  const pinned = fitted.createRegression({ x: "u", y: "w" });
  assert.equal(regression(pinned).y, "w");
  assert.equal(binding(pinned), undefined);
  assertFittedLike(pinned, scatter().createRegression({ x: "u", y: "w" }));
});

test("what was authored on the regression stays when it is asked for again", () => {
  const authored = scatter().createRegression({ method: "polynomial", degree: 2 })
    .editRegressionLine({ strokeWidth: 9 })
    .editRegressionBand({ color: "#aa3377" });
  const again = authored.createRegression({ level: 0.8 });

  assert.equal(regression(again).parameters.level, 0.8);
  // The earlier request is still what it was fitted by.
  assert.equal(regression(again).parameters.method, "polynomial");
  assert.equal(regression(again).parameters.degree, 2);
  assert.equal(lines(again)[0].properties.strokeWidth, 9);
  assert.equal(again.graphicSpec.objects.ptsRegressionBands.items[0].properties.fill, "#aa3377");
  // The earlier chart is as it was.
  assert.equal(regression(authored).parameters.level, 0.95);
});

test("an untargeted request is about the regression of the points being worked on", () => {
  // Two scatter plots, each with a regression; the second was made last, and
  // its fitted line is the current mark.
  const two = scatter().createRegression()
    .createScatterPlot({ id: "other", data: "d", x: "u", y: "w" })
    .createRegression({ target: "other" });
  assert.equal(two.context.currentMark, "otherRegressionLines");

  const edited = two.editRegression({ level: 0.8 });
  assert.equal(regression(edited, "other").parameters.level, 0.8);
  assert.equal(regression(edited, "pts").parameters.level, 0.95);

  const again = two.createRegression({ level: 0.7 });
  assert.equal(regression(again, "other").parameters.level, 0.7);
  assert.equal(regression(again, "pts").parameters.level, 0.95);
});

test("a mark that cannot hold a regression is refused by what it draws, and a missing one by name", () => {
  const bars = base().createBarPlot({ id: "bars", x: "c", y: "v" });
  const unfit = refusal(() => bars.createRegression({ target: "bars" }));
  assert.equal(unfit.code, "incompatible-resource");
  assert.equal(unfit.reason, "regression-source");
  assert.equal(unfit.target, "bars");
  assert.equal(unfit.optionPath, "target");
  assert.match(unfit.message, /A regression cannot be fitted to "bars": "bars" is drawn as a bar mark/);

  const missing = refusal(() => scatter().createRegression({ target: "nowhere" }));
  assert.equal(missing.code, "missing-resource");
  assert.equal(missing.resourceId, "nowhere");
  assert.deepEqual(missing.candidates, ["pts"]);

  // A regression plot asked for on a category is refused the same way.
  const plot = refusal(() => base().createRegressionPlot({ id: "pts", x: "c", y: "v" }));
  assert.equal(plot.reason, "regression-source");
  assert.equal(plot.target, "pts");
  assert.match(plot.message, /the x position of "pts" reads "c" as nominal/);
});

// --- Turning the plot -------------------------------------------------------

test("a regression that was given its fields turns with its plot", () => {
  const fitted = scatter().createRegression({ x: "u", y: "w" }).editRegressionLine({ strokeWidth: 7 });
  const turned = fitted.editPlot({ orientation: "horizontal" });

  // The points trade their axes, and the fields the regression was given trade places with them.
  assert.equal(layer(turned).encoding.x.field, "v");
  assert.equal(layer(turned).encoding.y.field, "u");
  assert.deepEqual(layerIds(turned), PARTS);
  assert.equal(regression(turned).x, "w");
  assert.equal(regression(turned).y, "u");
  assert.equal(binding(turned), undefined);
  assert.equal(layer(turned, "ptsRegressionLines").encoding.x.field, "w");
  assert.equal(layer(turned, "ptsRegressionLines").encoding.y.field, "u");
  assert.equal(layer(turned, "ptsRegressionLines").encoding.x.scale, layer(turned).encoding.x.scale);
  assert.equal(layer(turned, "ptsRegressionLines").encoding.y.scale, layer(turned).encoding.y.scale);
  // It is the regression those fields give on the turned points.
  assertFittedLike(turned, base().createScatterPlot({ id: "pts", x: "v", y: "u" }).createRegression({ x: "w", y: "u" }));
  assert.equal(lines(turned)[0].properties.strokeWidth, 7);
  // The earlier chart is as it was.
  assert.equal(regression(fitted).x, "u");
  assert.equal(regression(fitted).y, "w");
});

test("a following regression and a regression plot turn by reading the turned points", () => {
  const followed = scatter().createRegression().editPlot({ orientation: "horizontal" });
  assert.equal(regression(followed).x, "v");
  assert.equal(regression(followed).y, "u");
  assert.deepEqual(binding(followed), FOLLOW);

  const plot = regressionPlot().editPlot({ orientation: "horizontal" });
  assert.equal(regression(plot).x, "v");
  assert.equal(regression(plot).y, "u");
  assertFittedLike(plot, followed);
});

test("fields restated without a turn leave a regression that was given its fields where it was", () => {
  const fitted = scatter().createRegression({ x: "u", y: "w" });
  const restated = fitted.editPlot({ x: "v", y: "u" });
  assert.equal(layer(restated).encoding.x.field, "v");
  assert.equal(regression(restated).x, "u");
  assert.equal(regression(restated).y, "w");
  assert.deepEqual(fit(restated).values, fit(fitted).values);
});

// --- Revising a plot that fits its own regression ---------------------------

test("a regression plot revised onto a category is refused with the call that takes the regression off", () => {
  const plot = regressionPlot();
  const before = state(plot);

  for (const [label, revise] of [
    ["editPlot", () => plot.editPlot({ x: "c" })],
    ["editPlot", () => plot.editPlot({ y: "c" })]
  ]) {
    const refused = refusal(revise);
    assert.equal(refused.code, "incompatible-resource", label);
    assert.equal(refused.reason, "regression-not-kept", label);
    assert.equal(refused.use, "removeRegression", label);
    assert.equal(refused.target, "pts", label);
    assert.match(refused.message, /^editPlot cannot keep the regression of "pts": /, label);
    assert.match(refused.message, /reads "c" as nominal, and a regression is fitted to two quantitative positions\./, label);
    assert.match(refused.message, /removeRegression\(\{ target: "pts" \}\) before this edit\.$/, label);
  }
  assert.equal(state(plot), before);

  // The call it names makes the same revision possible.
  const revised = plot.removeRegression().editPlot({ x: "c" });
  assert.deepEqual(layerIds(revised), ["pts"]);
  assert.equal(layer(revised).encoding.x.field, "c");
});

// --- Editing the regression of a regression plot ----------------------------

test("fields given to the regression of a regression plot stay the regression's, and the plot's request keeps its points", () => {
  const plot = regressionPlot();
  const pinned = plot.editRegression({ y: "w" });

  // The points are where the plot's request put them; the regression reads what it was given.
  assert.equal(layer(pinned).encoding.y.field, "v");
  assert.equal(regression(pinned).y, "w");
  assert.equal(binding(pinned), undefined);
  // The request says the same as the binding: the regression no longer follows.
  assert.deepEqual(record(pinned).options, { id: "pts", x: "u", y: "v", sourceBinding: "fixed" });

  // A later revision of the plot draws the points it asks for and keeps the regression's fields.
  const colored = pinned.editPlot({ color: "g" });
  assert.equal(layer(colored).encoding.y.field, "v");
  assert.equal(layer(colored).encoding.color.field, "g");
  assert.equal(regression(colored).x, "u");
  assert.equal(regression(colored).y, "w");
  assert.equal(binding(colored), undefined);
  assert.equal(record(colored).options.y, "v");
  assert.equal(record(colored).options.sourceBinding, "fixed");
  assert.deepEqual(fit(colored).values, fit(pinned).values);

  // Turned, the fields it was given turn with the plot.
  const turned = pinned.editPlot({ orientation: "horizontal" });
  assert.equal(layer(turned).encoding.x.field, "v");
  assert.equal(regression(turned).x, "w");
  assert.equal(regression(turned).y, "u");
});

test("the same holds when the plot is revised first and the regression edited after", () => {
  const plot = regressionPlot().editPlot({ y: "w" });
  assert.equal(regression(plot).y, "w");
  assert.deepEqual(binding(plot), FOLLOW);

  const pinned = plot.editRegression({ y: "v" });
  assert.equal(layer(pinned).encoding.y.field, "w");
  assert.equal(regression(pinned).y, "v");
  assert.equal(binding(pinned), undefined);
  assert.equal(record(pinned).options.y, "w");
  assert.equal(record(pinned).options.sourceBinding, "fixed");

  const colored = pinned.editPlot({ color: "g" });
  assert.equal(layer(colored).encoding.y.field, "w");
  assert.equal(regression(colored).y, "v");
  assert.equal(binding(colored), undefined);

  // Handed back to the points, it reads them again, and the request says so.
  const followed = colored.editRegression({ sourceBinding: "follow" });
  assert.equal(regression(followed).y, "w");
  assert.deepEqual(binding(followed), FOLLOW);
  assert.equal(record(followed).options.sourceBinding, "follow");
  assert.equal(regression(followed.editPlot({ y: "v" })).y, "v");
});

test("a regression pinned to the fields its points show stays pinned through a revision", () => {
  const pinned = regressionPlot().editRegression({ y: "v" });
  assert.equal(binding(pinned), undefined);
  const moved = pinned.editPlot({ color: "g" });
  assert.equal(binding(moved), undefined);
  assert.equal(regression(moved).y, "v");
});

test("how the regression of a regression plot is fitted is part of the plot's request, whichever call said it", () => {
  for (const [label, say] of [
    ["editRegression", plot => plot.editRegression({ method: "polynomial", degree: 2 })],
    ["createRegression", plot => plot.createRegression({ method: "polynomial", degree: 2 })]
  ]) {
    const said = say(regressionPlot());
    assert.equal(record(said).options.method, "polynomial", label);
    assert.equal(record(said).options.degree, 2, label);
    // Its points are still the plot's to place.
    assert.equal(record(said).options.x, "u", label);
    assert.equal(record(said).options.y, "v", label);
    const revised = said.editPlot({ y: "w" });
    assert.equal(regression(revised).parameters.degree, 2, label);
    assert.equal(transform(revised).y, "w", label);
  }
});

test("the plot's request makes its regression again as it was last fitted, whatever the fit was changed from", () => {
  for (const [label, start, edit] of [
    ["LOESS, then linear", { method: "loess", span: 0.5 }, { method: "linear" }],
    ["a styled band, then LOESS", { band: { color: "#aa3377" } }, { method: "loess" }],
    ["a cubic, then exponential", { method: "polynomial", degree: 3 }, { method: "exp" }],
    ["a confidence, then a level", { confidence: 0.9 }, { level: 0.8 }],
    ["no interval, then a mean interval", { interval: false }, { interval: "mean" }],
    ["a prediction grid, then other values", { predict: { domain: [0, 13], steps: 20 } }, { predict: { values: [1, 2, 3, 4] } }],
    ["a prediction grid, then none", { predict: { domain: [0, 13], steps: 20 } }, { predict: false }]
  ]) {
    for (const [call, say] of [
      ["editRegression", plot => plot.editRegression(edit)],
      ["createRegression", plot => plot.createRegression(edit)]
    ]) {
      const said = say(regressionPlot(start));
      const revised = said.editPlot({ y: "w" });
      assert.deepEqual(regression(revised).parameters, regression(said).parameters, `${label}, ${call}`);
      assert.equal(regression(revised).bandId, regression(said).bandId, `${label}, ${call}`);
      assert.equal(transform(revised).y, "w", `${label}, ${call}`);
    }
  }

  // A grouping withdrawn by createRegression is one fit for all points, there and in the plot's request.
  const single = regressionPlot({ color: "g" }).createRegression({ groupBy: undefined });
  assert.equal(lines(single).length, 1);
  assert.equal(record(single).options.groupBy, false);
  assert.equal(lines(single.editPlot({ y: "w" })).length, 1);
});

test("a regression plot revised to follow its points again reads them, and its request says so", () => {
  const followed = regressionPlot().editRegression({ y: "w" }).editPlot({ sourceBinding: "follow" });
  assert.equal(regression(followed).y, "v");
  assert.deepEqual(binding(followed), FOLLOW);
  assert.equal(record(followed).options.sourceBinding, "follow");
  assert.equal(regression(followed.editPlot({ y: "w" })).y, "w");
});

test("a regression plot made another kind is that kind alone, however its regression was bound", () => {
  for (const [label, plot] of [["following", regressionPlot()], ["given its fields", regressionPlot().editRegression({ y: "w" })]]) {
    for (const to of ["point", "line"]) {
      const switched = plot.switchMark({ to });
      assert.deepEqual(layerIds(switched), ["pts"], `${label}, ${to}`);
      assert.equal(regression(switched), undefined, `${label}, ${to}`);
      assert.equal(datasetIds(switched).some(id => id.startsWith("ptsRegression")), false, `${label}, ${to}`);
    }
  }
});

test("a request to another regression leaves a regression plot's request alone", () => {
  const two = regressionPlot()
    .createScatterPlot({ id: "other", data: "d", x: "u", y: "w" })
    .createRegression({ target: "other" });
  const edited = two.editRegression({ target: "other", level: 0.8, y: "v" });
  assert.deepEqual(record(edited, "pts").options, record(two, "pts").options);
  assert.equal(record(edited, "other").action, "createScatterPlot");
  assert.equal(record(edited, "other").options.y, "w");
});

// --- Handing the grouping back to the points --------------------------------

test("groupBy: true hands a named grouping back to the series of the points", () => {
  const single = scatter({ color: "g" }).createRegression({ groupBy: false });
  assert.equal(lines(single).length, 1);
  assert.equal(regression(single).groupByInferred, undefined);

  const followed = single.editRegression({ groupBy: true });
  assert.equal(regression(followed).groupBy, "g");
  assert.equal(regression(followed).groupByInferred, true);
  assert.equal(lines(followed).length, 2);
  assertFittedLike(followed, scatter({ color: "g" }).createRegression());

  // From then on it is regrouped with them.
  const recolored = followed.encodeColor({ target: "pts", field: "c" });
  assert.equal(regression(recolored).groupBy, "c");
  assert.equal(lines(recolored).length, 3);
  const plain = recolored.removeEncoding({ target: "pts", channel: "color" });
  assert.equal(regression(plain).groupBy, undefined);
  assert.equal(lines(plain).length, 1);
});

test("groupBy: true on a first request is the grouping an omitted groupBy reads", () => {
  const colored = scatter({ color: "g" });
  assert.equal(state(colored.createRegression({ groupBy: true })), state(colored.createRegression()));
  const plain = scatter();
  assert.equal(state(plain.createRegression({ groupBy: true })), state(plain.createRegression()));

  const plot = regressionPlot({ color: "g", groupBy: false });
  assert.equal(lines(plot).length, 1);
  const followed = plot.editRegression({ groupBy: true });
  assert.equal(lines(followed).length, 2);
  assert.equal(record(followed).options.groupBy, true);
  // The plot made again reads the series it then has.
  assert.equal(lines(followed.editPlot({ color: "c" })).length, 3);
});

test("groupBy: true is refused when the points are drawn in more than one series", () => {
  const both = scatter({ color: "g", shape: "c" }).createRegression({ groupBy: false });
  const before = state(both);
  const refused = refusal(() => both.editRegression({ groupBy: true }));
  assert.equal(refused.code, "ambiguous-resource");
  assert.equal(refused.optionPath, "groupBy");
  assert.equal(refused.target, "pts");
  assert.deepEqual(refused.candidates, ["g", "c"]);
  assert.equal(state(both), before);
  // Named, the grouping is fitted.
  assert.equal(lines(both.editRegression({ groupBy: "c" })).length, 3);
});

test("a field may be called anything: only true stands for the points' series", () => {
  const named = base().createData({ id: "named", values: rows.map(row => ({ ...row, auto: row.c })) })
    .createScatterPlot({ id: "pts", data: "named", x: "u", y: "v", color: "g" });
  const byField = named.createRegression({ groupBy: "auto" });
  assert.equal(regression(byField).groupBy, "auto");
  assert.equal(regression(byField).groupByInferred, undefined);
  assert.equal(lines(byField).length, 3);
  assert.equal(lines(byField.editRegression({ groupBy: true })).length, 2);
});

// --- The color scale a regression makes for itself --------------------------

test("the color scale a regression made for its groups is removed when nothing reads it", () => {
  const own = scatter().createRegression({ groupBy: "g" });
  assert.deepEqual(scaleIds(own), ["x", "y", "ptsRegressionColor"]);
  assert.equal(regression(own).colorScale, "ptsRegressionColor");

  // The grouping is dropped: the scale goes with it.
  const single = own.editRegression({ groupBy: false });
  assert.deepEqual(scaleIds(single), ["x", "y"]);
  assert.equal(lines(single).length, 1);

  // The points take up the same field: lines and points share the points' palette.
  const shared = own.encodeColor({ target: "pts", field: "g" });
  assert.deepEqual(scaleIds(shared), ["x", "y", "color"]);
  assert.equal(regression(shared).colorScale, "color");
  assert.equal(layer(shared, "ptsRegressionLines").encoding.color.scale, "color");
  assert.equal(lines(shared).length, 2);
  assert.deepEqual(
    lines(shared).map(item => item.properties.stroke),
    lines(scatter({ color: "g" }).createRegression()).map(item => item.properties.stroke)
  );

  // Grouped by a field the points are not colored by, it has its own again.
  const apart = scatter({ color: "g" }).createRegression().editRegression({ groupBy: "c" });
  assert.deepEqual(scaleIds(apart), ["x", "y", "color", "ptsRegressionColor"]);
  assert.equal(layer(apart, "ptsRegressionLines").encoding.color.scale, "ptsRegressionColor");
  assert.equal(lines(apart).length, 3);
});

test("a series taken off the points leaves the regression ungrouped and nothing of its own behind", () => {
  const start = scatter();
  const fitted = start.createRegression();
  const plain = fitted.encodeColor({ target: "pts", field: "g" }).removeEncoding({ target: "pts", channel: "color" });

  assert.equal(lines(plain).length, 1);
  assert.equal(regression(plain).groupBy, undefined);
  assert.equal(regression(plain).colorScale, "ptsRegressionColor");
  assert.equal(layer(plain, "ptsRegressionLines").encoding.color, undefined);
  assert.equal(scaleIds(plain).includes("ptsRegressionColor"), false);
  // One fit is left. The scale encodeColor made for the points is the points':
  // removeEncoding keeps a named scale on every mark, with or without a regression.
  assert.deepEqual(datasetIds(plain).filter(id => id.startsWith("ptsRegression")), [regression(plain).dataId]);
  assert.deepEqual(
    scaleIds(plain),
    scaleIds(start.encodeColor({ target: "pts", field: "g" }).removeEncoding({ target: "pts", channel: "color" }))
  );
});

test("a regression that stays where it was put gives the points' palette back when they are recolored", () => {
  const fitted = scatter({ color: "g" }).createRegression({ sourceBinding: "fixed" });
  assert.equal(layer(fitted, "ptsRegressionLines").encoding.color.scale, "color");
  const strokes = lines(fitted).map(item => item.properties.stroke);

  const recolored = fitted.encodeColor({ target: "pts", field: "c" });
  // It keeps the grouping it was fitted with, on a scale of its own: the
  // points' palette holds the points' categories only.
  assert.equal(regression(recolored).groupBy, "g");
  assert.equal(lines(recolored).length, 2);
  assert.equal(layer(recolored, "ptsRegressionLines").encoding.color.scale, "ptsRegressionColor");
  assert.deepEqual(recolored.resolvedScales.color.domain, ["north", "south", "west"]);
  assert.deepEqual(lines(recolored).map(item => item.properties.stroke), strokes);
  assert.deepEqual(fit(recolored).values, fit(fitted).values);
});

// --- A faceted chart --------------------------------------------------------

test("removeRegression on a faceted chart takes the regression off every panel", () => {
  const faceted = scatter().createRegression().facet({ field: "g" });
  const panels = program => Object.values(program.children);
  assert.equal(panels(faceted).length, 2);
  for (const panel of panels(faceted)) assert.deepEqual(layerIds(panel), PARTS);

  const removed = faceted.removeRegression();
  assert.equal(panels(removed).length, 2);
  for (const panel of panels(removed)) {
    assert.deepEqual(layerIds(panel), ["pts"]);
    assert.equal(regression(panel), undefined);
    assert.deepEqual(datasetIds(panel).filter(id => id.startsWith("ptsRegression")), []);
  }
  // The chart the facet was made from is the scatter plot again.
  assert.deepEqual(layerIds(removed), ["pts"]);
  assert.equal(removed.compositionSpec.type, "facet");
  // It is the faceted scatter plot, and a regression can be fitted to it again.
  const again = removed.createRegression();
  for (const panel of panels(again)) assert.deepEqual(layerIds(panel), PARTS);
  // Removing it once more changes nothing.
  assert.equal(state(removed.removeRegression()), state(removed));
});
