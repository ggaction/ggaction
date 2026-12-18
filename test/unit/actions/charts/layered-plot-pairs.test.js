import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";

// A second plot on the same frame shares the guides that agree and adds the
// ones that differ; it is refused only when its positions cannot be read on
// the frame's axes, and then the refusal names a call that draws it.

const values = Array.from({ length: 24 }, (_, i) => ({
  t: i, x: i % 4, y: (i * 7) % 5 + 1, v: i + 1, c: "abc"[i % 3], g: "pq"[i % 2]
}));
const base = () => chart().createCanvas().createData({ id: "d", values });

const KINDS = {
  scatter: ["createScatterPlot", { x: "x", y: "y" }],
  categoryScatter: ["createScatterPlot", { x: "c", y: "v" }],
  line: ["createLinePlot", { x: "t", y: "v" }],
  bar: ["createBarPlot", { x: "c", y: { field: "v", aggregate: "sum" } }],
  horizontalBar: ["createBarPlot", { y: "c", x: { field: "v", aggregate: "sum" } }],
  dot: ["createDotPlot", { category: "c", value: "v" }],
  lollipop: ["createLollipopPlot", { category: "c", value: "v" }],
  interval: ["createIntervalPlot", { x: "c", y: { field: "v", center: "mean", extent: "stderr" } }],
  box: ["createBoxPlot", { x: "c", y: "v" }],
  strip: ["createStripPlot", { x: "c", y: "v" }],
  ecdf: ["createECDFPlot", { value: "v" }]
};

function attempt(run) {
  try { return { program: run() }; } catch (error) { return { error, details: getErrorDetails(error) ?? {} }; }
}

const marks = program => ({ layers: program.semanticSpec.layers, scales: program.semanticSpec.scales });

function yScales(program) {
  const ids = new Set();
  for (const layer of program.semanticSpec.layers) {
    for (const channel of ["y", "y2"]) if (layer.encoding?.[channel]?.scale !== undefined) ids.add(layer.encoding[channel].scale);
  }
  return [...ids];
}

const names = Object.keys(KINDS);
for (const first of names) {
  test(`a plot added to the frame of ${first} shares it or is refused with a call that draws it`, () => {
    const [firstAction, firstOptions] = KINDS[first];
    const source = base()[firstAction]({ id: "m", ...firstOptions });
    for (const second of names) {
      const [action, options] = KINDS[second];
      const label = `${first} + ${second}`;
      const guided = attempt(() => source[action]({ id: "n", ...options }));
      const bare = attempt(() => source[action]({ id: "n", ...options, guides: false }));
      // Guides never decide whether a plot can be drawn.
      assert.equal(guided.error === undefined, bare.error === undefined, `${label}: ${guided.error?.message ?? bare.error?.message}`);
      if (guided.error !== undefined) {
        for (const refused of [guided, bare]) {
          assert.equal(refused.details.code, "incompatible-resource", `${label}: ${refused.error.message}`);
          assert.equal(refused.details.reason, "incompatible-frame", `${label}: ${refused.error.message}`);
          assert.equal(refused.details.use, "createAdjacentPlot", label);
          assert.match(refused.error.message, /createAdjacentPlot\(\{ plot: \{ action: "create[A-Za-z]+Plot"/, label);
        }
        // The call the refusal names draws the plot, written as the message writes it.
        const said = guided.error.message;
        const beside = source.createAdjacentPlot({
          plot: { action, options },
          ...(/position: "bottom"/.test(said) ? { position: "bottom" } : {}),
          ...(/share: \{ x: false, y: false \}/.test(said) ? { share: { x: false, y: false } } : {})
        });
        assert.notEqual(beside.compositionSpec, undefined, label);
        continue;
      }
      // With or without guides the marks read the same scales, and the frame has one y scale.
      assert.deepEqual(marks(guided.program), marks(bare.program), label);
      assert.equal(yScales(guided.program).length, 1, `${label}: ${yScales(guided.program)}`);
      // The guides the first plot drew stand as they were.
      assert.deepEqual(guided.program.guideConfigs.axis.y, source.guideConfigs.axis.y, label);
      assert.deepEqual(guided.program.guideConfigs.axis.x, source.guideConfigs.axis.x, label);
      // Every x scale a mark reads has an axis.
      const shown = new Set(Object.values(guided.program.semanticSpec.guides.axis).map(axis => axis.scale));
      for (const layer of guided.program.semanticSpec.layers) {
        if (layer.encoding?.x?.scale !== undefined) assert.equal(shown.has(layer.encoding.x.scale), true, `${label}: ${layer.id}`);
      }
    }
  });
}

test("plots whose positions the frame reads share its scales whatever each would have named its own", () => {
  const dots = base().createDotPlot({ id: "m", category: "c", value: "v" });
  for (const [label, joined] of [
    ["a second dot plot", dots.createDotPlot({ id: "n", category: "c", value: "y" })],
    ["a horizontal bar", dots.createBarPlot({ id: "n", y: "c", x: { field: "v", aggregate: "sum" } })],
    ["a scatter", dots.createScatterPlot({ id: "n", data: "d", x: "v", y: "c" })]
  ]) {
    const layer = joined.semanticSpec.layers.find(value => value.id === "n");
    assert.equal(layer.encoding.x.scale, "mValue", label);
    assert.equal(layer.encoding.y.scale, "mCategory", label);
    assert.deepEqual(Object.keys(joined.semanticSpec.guides.axis).sort(), ["x", "y"], label);
  }
  const bars = base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "mean" } });
  const interval = bars.createIntervalPlot({ id: "i", x: "c", y: { field: "v", center: "mean", extent: "stderr" } });
  for (const layer of interval.semanticSpec.layers) {
    assert.equal(layer.encoding.x.scale, "x", layer.id);
    assert.equal(layer.encoding.y.scale, "y", layer.id);
  }
});

test("marks that stand on bands read a point scale as its bands, in either order of calls", () => {
  const pointsFirst = base().createScatterPlot({ id: "s", x: "c", y: "v" })
    .createBarPlot({ id: "b", x: "c", y: { field: "v", aggregate: "sum" } });
  const barsFirst = base().createBarPlot({ id: "b", x: "c", y: { field: "v", aggregate: "sum" } })
    .createScatterPlot({ id: "s", x: "c", y: "v" });
  for (const program of [pointsFirst, barsFirst]) {
    assert.equal(program.semanticSpec.scales.find(scale => scale.id === "x").type, "band");
    assert.deepEqual(program.semanticSpec.scales.map(scale => scale.id), ["x", "y"]);
  }
});

test("a legend channel reads the same whether it is created with the plot, encoded after it, or the other plot is encoded first", () => {
  const legends = program => program.guideConfigs.legend;
  const channels = program => Object.fromEntries(program.semanticSpec.layers.map(layer =>
    [layer.id, Object.fromEntries(["color", "shape"].filter(channel => layer.encoding?.[channel] !== undefined)
      .map(channel => [channel, [layer.encoding[channel].field, layer.encoding[channel].scale]]))]));
  const created = base().createLinePlot({ id: "l1", x: "x", y: "y", color: "g" })
    .createScatterPlot({ id: "p1", x: "x", y: "y", shape: "g" });
  const encodedAfter = base().createLinePlot({ id: "l1", x: "x", y: "y", color: "g" })
    .createScatterPlot({ id: "p1", x: "x", y: "y" }).encodeShape({ target: "p1", field: "g" });
  const encodedFirst = base().createLinePlot({ id: "l1", x: "x", y: "y" }).encodeColor({ target: "l1", field: "g" })
    .createScatterPlot({ id: "p1", x: "x", y: "y", shape: "g" });
  const withoutGuides = base().createLinePlot({ id: "l1", x: "x", y: "y", color: "g" })
    .createScatterPlot({ id: "p1", x: "x", y: "y", shape: "g", guides: false });
  assert.deepEqual(channels(created), { l1: { color: ["g", "color"] }, p1: { shape: ["g", "shape"] } });
  for (const [label, program] of [["encoded after", encodedAfter], ["encoded first", encodedFirst], ["without guides", withoutGuides]]) {
    assert.deepEqual(channels(program), channels(created), label);
    assert.deepEqual(Object.keys(legends(program)), Object.keys(legends(created)), label);
    assert.deepEqual(legends(program).series.channels, legends(created).series.channels, label);
    assert.equal(legends(program).series.target, "l1", label);
  }
});

test("what a request states about a guide the chart already has is refused with that guide's editor", () => {
  const source = base().createScatterPlot({ id: "m", x: "x", y: "y", color: "g" });
  for (const [guides, use] of [
    [{ axes: { x: { title: { text: "Other" } } } }, "editXAxis"],
    [{ axes: { y: { title: false } } }, "editYAxis"],
    [{ legend: { title: "Other" } }, "editLegend"]
  ]) {
    const refused = attempt(() => source.createScatterPlot({ id: "n", x: "x", y: "y", color: "g", guides }));
    assert.match(refused.error.message, /^Facade guide conflict: /);
    assert.equal(refused.details.code, "incompatible-resource");
    assert.equal(refused.details.reason, "guide-conflict");
    assert.equal(refused.details.use, use);
    assert.equal(typeof source[use], "function");
  }
});

test("a plot that names no data reads the dataset its fields choose", () => {
  const A = [{ c: "a", v: 1 }, { c: "b", v: 2 }], B = [{ k: "x", w: 5 }, { k: "y", w: 3 }];
  const two = chart().createCanvas().createData({ id: "a", values: A }).createData({ id: "b", values: B });
  const data = program => program.semanticSpec.layers[0].data;
  assert.equal(data(two.createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } })), "a");
  assert.equal(data(two.createBarPlot({ x: "k", y: { field: "w", aggregate: "sum" } })), "b");
  // The data stated last is read when it has the fields, as it always was.
  const same = chart().createCanvas().createData({ id: "a", values: A }).createData({ id: "a2", values: A });
  assert.equal(data(same.createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } })), "a2");
  // Several others have them and the one stated last does not: the request is refused with their names.
  const three = same.createData({ id: "b", values: B });
  const refused = attempt(() => three.createBarPlot({ x: "c", y: { field: "v", aggregate: "sum" } }));
  assert.match(refused.error.message, /^createBarPlot requires data when multiple datasets are available: "a" and "a2"/);
  assert.equal(refused.details.code, "ambiguous-resource");
  assert.deepEqual(refused.details.candidates, ["a", "a2"]);
  assert.equal(refused.details.optionPath, "data");
  assert.equal(data(three.createBarPlot({ data: "a", x: "c", y: { field: "v", aggregate: "sum" } })), "a");
  // Data a plot made for its own marks is never what a later plot reads.
  const boxes = base().createBoxPlot({ id: "m", x: "c", y: "v" }).createBoxPlot({ id: "n", x: "c", y: "y" });
  assert.equal(boxes.semanticSpec.datasets.find(dataset => dataset.id === "nSummaryData").source, "d");
});

test("an adjacent plot suggestion follows the current fields on each chart", () => {
  const bars = base().createBarPlot({ id: "bars", ...KINDS.bar[1] });
  const options = { x: "t", y: "v" };
  const ask = () => attempt(() => bars.createRegressionPlot(options));
  const first = ask();
  assert.equal(first.details.use, "createAdjacentPlot");
  assert.deepEqual(ask().details, first.details);
  options.x = "missing";
  assert.notEqual(ask().details.use, "createAdjacentPlot");
  options.x = "t";
  assert.equal(ask().details.use, "createAdjacentPlot");
  assert.ok(base().createRegressionPlot(options).semanticSpec.layers.length);
});
