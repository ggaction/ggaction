import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// Each refusal names its actual cause and a way out that runs on the chart it
// refused; a request with one clear reading runs.

const rows = [];
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["x", "y", "z"]) {
    rows.push({ c, s, v: c.charCodeAt(0) % 7 + s.length * 2 + (s === "y" ? 3 : 0), u: (c.charCodeAt(0) * 3) % 11,
      w: c.charCodeAt(0) % 5 });
  }
}
const start = () => chart().createCanvas().createData({ id: "d", values: rows });
const bar = () => start().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
const scatter = () => start().createScatterPlot({ id: "m", x: "u", y: "v" });

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) ?? {} }; }
  assert.fail("the call ran");
}

// `use`, called on the refused chart with the resource the refusal names, runs
// or asks only for an option the caller still has to give.
function useRuns(program, details, options = {}) {
  assert.equal(typeof program[details.use], "function", `${details.use} is on the program`);
  try {
    program[details.use]({ ...(details.target === undefined ? {} : { target: details.target }), ...options });
  } catch (error) {
    const asked = getErrorDetails(error) ?? {};
    assert.ok(["invalid-option", "invalid-value"].includes(asked.code) && asked.optionPath !== "target",
      `${details.use} fails: ${error.message}`);
  }
}

test("a request with one clear reading runs", () => {
  const a = start().createBarPlot({ id: "m", x: "c", y: "v" });
  const b = start().createBarPlot({ id: "n", x: "c", y: "v" });
  assert.equal(hconcat(a, b).compositionSpec.children.length, 2);
  const composed = a.hconcat(b).insertCompositionChild({ program: start().createBarPlot({ id: "q", x: "c", y: "v" }) });
  assert.equal(composed.compositionSpec.children.length, 3);
  assert.notEqual(chart().createCanvas({ layout: undefined }).materializationConfigs.canvas.layout, "strict");
  assert.doesNotThrow(() => scatter().encodeChannels({ channels: { x: { field: "v" }, y: { field: "u" } } }));
  assert.doesNotThrow(() => start().createGradientPlot({ id: "m", x: "c", y: "v" }).encodeColor({ value: "crimson" }));
  assert.doesNotThrow(() => bar().editCanvas({ responsive: {} }).editXAxisLabels({ responsive: { sequence: ["rotate", "wrap", "skip"] } }));
  const observed = Array.from({ length: 40 }, (_, i) => ({ g: i % 2 ? "A" : "B", v: ((i * 37) % 23) + (i % 2) * 5 }));
  const box = chart().createCanvas().createData({ id: "d", values: observed }).createBoxPlot({ id: "box", x: "g", y: "v" });
  const layered = box.createLayerPlot({ plot: { action: "createScatterPlot", options: { id: "pts", x: "g", y: "v" } } });
  assert.ok(layered.semanticSpec.layers.some(layer => layer.id === "pts"));
  const adjacent = start().createDotPlot({ id: "m", category: "c", value: "v" })
    .createAdjacentPlot({ plot: { action: "createScatterPlot", options: { id: "s", x: "u", y: "v" } } });
  assert.ok(adjacent.compositionSpec.children.includes("s"));
  assert.doesNotThrow(() => start().createHeatmap({ id: "m", x: "c", y: "s", color: "v" }).editPlot({ category: "s" }));
  assert.doesNotThrow(() => scatter().encodeColor({ field: "s" }).editLegendBlock({ position: "bottom" }));
  // A colour the interval's summary does not keep names the author's data and groupBy.
  const repeated = [...rows, ...rows.map(row => ({ ...row, v: row.v + 2 }))];
  const interval = chart().createCanvas().createData({ id: "d", values: repeated })
    .createIntervalPlot({ id: "m", x: "c", y: { field: "v", center: "mean", extent: "stderr" } });
  const unsummarized = refusal(() => interval.editPlot({ color: "s" }));
  assert.equal(unsummarized.details.reason, "field-unavailable");
  assert.deepEqual(unsummarized.details.candidates, ["c"]);
  assert.match(unsummarized.error.message, /is a column of "d".*groupBy: "s"/);
  assert.equal(interval.editPlot({ color: "s", groupBy: "s" }).graphicSpec.objects.m.items.length, 15);
});

test("restating a selection leaves the chart unchanged", () => {
  const selected = bar().selectMarks({ id: "sel", field: "c", op: "eq", value: "a" });
  const restated = selected.selectMarks({ id: "sel", field: "c", op: "eq", value: "a" });
  assert.equal(restated.semanticSpec, selected.semanticSpec);
  assert.equal(restated.graphicSpec, selected.graphicSpec);
});

test("a value the option does not take names the option and what it takes", () => {
  // margin "auto" is a word the Canvas knows: the default margins.
  assert.doesNotThrow(() => chart().createCanvas().createCanvas({ margin: "auto" }));
  assert.doesNotThrow(() => chart().createCanvas().editCanvas({ margin: "auto" }));
  for (const run of [() => chart().createCanvas().editCanvas({ margin: "wide" }), () => chart().createCanvas().editCanvas({ width: "wide" })]) {
    const { details } = refusal(run);
    assert.equal(details.reason, "bad-value");
    assert.ok(["margin", "width"].includes(details.optionPath));
  }
  const sequence = refusal(() => bar().editCanvas({ responsive: {} }).editXAxisLabels({ responsive: { sequence: ["rotate", "spin"] } })).details;
  assert.equal(sequence.optionPath, "responsive.sequence");
  assert.deepEqual(sequence.candidates, ["wrap", "skip", "rotate"]);
  const wrongType = refusal(() => bar().editBarMark({ opacity: "half" })).details;
  assert.equal(wrongType.reason, "bad-value");
  assert.equal(wrongType.optionPath, "opacity");
  const unknown = refusal(() => bar().editBarMark({ zzUnknown: 1 })).details;
  assert.ok(unknown.candidates.includes("opacity"));
});

test("an edit with nothing to edit names the call that makes it, and that call runs", () => {
  const cases = [
    [bar(), p => p.editTextMark({ fontSize: 14 }), "createMarkLabels"],
    [bar(), p => p.editAnnotation({ fontSize: 14 }), "createAnnotation"],
    [scatter(), p => p.editRegression({ method: "loess" }), "createRegression"],
    // The plot that draws points with their fit is refused in a frame whose
    // x is a bar's categories: the call that runs draws it beside the chart.
    [bar(), p => p.createRegression(), "createAdjacentPlot"],
    [start(), p => p.createRegression(), "createRegressionPlot"]
  ];
  for (const [program, run, use] of cases) {
    const { details } = refusal(() => run(program));
    assert.equal(details.use, use);
    useRuns(program, details);
  }
});

test("a refusal whose fix is another call names that call with its target", () => {
  const overlay = start().createScatterPlot({ id: "pts", x: "v", y: "w" }).createOverlay({ id: "trend", source: "pts" });
  for (const run of [p => p.encodeX({ target: "trend", field: "w" }), p => p.removeEncoding({ target: "trend", channel: "x" })]) {
    const { details, error } = refusal(() => run(overlay));
    assert.equal(details.use, "editOverlay");
    assert.equal(details.target, "trend");
    assert.match(error.message, /editOverlay\(\{ target: "trend", follow: false \}\)/);
    assert.doesNotThrow(() => overlay.editOverlay({ target: "trend", follow: false }).encodeX({ target: "trend", field: "w" }));
  }
  const coloured = bar().encodeColor({ field: "s" });
  assert.equal(refusal(() => coloured.orderCategories({ channel: "color", values: ["z", "y", "x"] })).details.use, "editColorScale");
  const gradient = start().createGradientPlot({ id: "m", x: "c", y: "v" });
  assert.equal(refusal(() => gradient.filterMarks({ target: "m", field: "c", op: "eq", value: "a" })).details.use, "filterData");
  // removeData is named where it runs: on a dataset no mark reads.
  const removal = refusal(() => start().removeResource({ kind: "dataset", id: "d" })).details;
  assert.equal(removal.use, "removeData");
  assert.equal(refusal(() => scatter().removeResource({ kind: "dataset", id: "d" })).details.use, undefined);
  assert.equal(refusal(() => scatter().switchMark({ to: "dumbbell" })).details.use, "createDumbbellPlot");
  const swapped = refusal(() => scatter().switchCategoryMark({ to: "bar" })).details;
  assert.equal(swapped.use, "switchMark");
  assert.equal(swapped.target, "m");
  const labelled = bar().createMarkLabels();
  const part = refusal(() => labelled.editPlot({ target: "m-labels", fontSize: 14 }));
  assert.equal(part.details.use, "editTextMark");
  assert.doesNotThrow(() => labelled.editTextMark({ target: "m-labels", fontSize: 14 }));
});

test("a hierarchy plot from rows says which role it still needs", () => {
  const { details, error } = refusal(() => start().createTreemapPlot({ id: "m", value: "v" }));
  assert.equal(details.reason, "role-missing");
  assert.equal(details.optionPath, "category");
  assert.match(error.message, /requires category/);
});

test("a box plot names what it draws and the switch that states a statistic", () => {
  const box = start().createBoxPlot({ id: "m", x: { field: "c" }, y: { field: "v" } });
  const { details, error } = refusal(() => box.editPlot({ aggregate: "median" }));
  assert.equal(details.reason, "no-such-role");
  assert.equal(details.use, "switchMark");
  assert.match(error.message, /draws the spread of the rows it reads/);
});

test("an ambiguous target lists the marks that could be meant", () => {
  const two = start().createScatterPlot({ id: "pts", x: "v", y: "w" }).createLinePlot({ id: "ln", x: "v", y: "w" });
  const { details } = refusal(() => two.repeatCharts({ fields: ["w", "v"], channel: "y" }));
  assert.equal(details.reason, "ambiguous-target");
  assert.deepEqual([...details.candidates].sort(), ["ln", "pts"]);
});

test("a strict Canvas that lacks room says by how much and which edit holds it", () => {
  const program = chart().createCanvas({ width: 300, height: 200, layout: "strict", margin: { left: 2 } })
    .createData({ id: "d", values: [{ c: "a", v: 123456789 }] });
  const { details, error } = refusal(() => program.createBarPlot({ id: "m", x: "c", y: "v" }));
  assert.equal(details.use, "editCanvas");
  assert.match(error.message, /\d+px past the left; editCanvas\(\{ margin: \{ left: \d+ \} \}\) holds it/);
});

test("responsive labels take their steps in any order, on any Canvas", () => {
  assert.doesNotThrow(() => bar().editXAxisLabels({ responsive: { sequence: ["rotate", "wrap", "skip"] } }));
});
