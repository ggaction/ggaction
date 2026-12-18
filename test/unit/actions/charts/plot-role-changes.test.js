import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "ggaction";
import { chart as basicChart } from "ggaction/basic";
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";
import { assertParentUntouched, assertRefusedUntouched, requireTestLayer } from "../../../support/program-state.js";

const values = [{ c: "A", v: 1 }, { c: "B", v: 4 }, { c: "A", v: 3 }, { c: "B", v: 3 }];
const base = () => chart().createCanvas().createData({ values });
const bars = () => base().createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } });
const encoding = program => requireTestLayer(program, "bars").encoding;

function samePlot(actual, expected) {
  for (const key of ["semanticSpec", "graphicSpec", "materializationConfigs"]) {
    assert.deepEqual(actual[key], expected[key], key);
  }
  assert.equal(renderToSVG(actual), renderToSVG(expected));
}

test("a compound edit hands the revised measure to a different mark on the opposite axis", () => {
  const turned = assertParentUntouched(bars(), p => p.editPlot({ aggregate: "mean", orientation: "horizontal" }));
  const line = assertParentUntouched(turned, p => p.switchMark({ to: "line", orientation: "vertical" }));
  assert.equal(encoding(turned).x.aggregate, "mean");
  assert.equal(encoding(line).x.field, "c");
  assert.equal(encoding(line).y.field, "v");
  assert.equal(encoding(line).y.aggregate, "mean");
  assert.deepEqual(line.trace.children.slice(-2).map(node => node.op), ["editPlot", "switchMark"]);
});

test("turning then changing the statistic follows the measure, its field and its guide", () => {
  const parent = bars().editYAxis({ title: "Revenue" });
  const turned = assertParentUntouched(parent, p => p.changeOrientation({ to: "horizontal" }));
  const mean = assertParentUntouched(turned, p => p.changeAggregate({ target: "bars", to: "mean" }));
  assert.equal(encoding(mean).y.field, "c");
  assert.equal(encoding(mean).x.field, "v");
  assert.equal(encoding(mean).x.aggregate, "mean");
  assert.equal(mean.semanticSpec.guides.axis.x.title, "Revenue");
  samePlot(mean, parent.editPlot({ orientation: "horizontal" }).editPlot({ aggregate: "mean" }));
  samePlot(mean.changeOrientation({ to: "horizontal" }), mean);
  const restored = deserializeProgram(serializeProgram(mean));
  assert.equal(encoding(restored.changeOrientation({ to: "vertical" })).y.aggregate, "mean");
  assert.deepEqual(restored.trace.children.slice(-2).map(({ op, args, resolved, children }) =>
    [op, args, resolved?.target, children]), [
    ["changeOrientation", { to: "horizontal" }, "bars", []],
    ["changeAggregate", { target: "bars", to: "mean" }, undefined, []]
  ]);
});

test("parameterized statistics, counts and unsummarized points use the original plot's rules", () => {
  const parent = bars();
  const to = { op: "quantile", probability: 0.9 };
  assert.deepEqual(encoding(parent.changeAggregate({ to })).y.aggregate, to);
  assert.equal(encoding(parent.changeAggregate({ to: "count" })).y.aggregate, "count");
  const dots = base().createDotPlot({ id: "dots", category: "c", value: "v", summary: "mean" });
  const raw = dots.changeAggregate({ to: false });
  assert.equal(raw.materializationConfigs.plots.dots.options.summary, false);
  samePlot(raw, dots.editPlot({ aggregate: false }));
});

test("an interval can change between median with quartiles and mean with a confidence interval on either axis", () => {
  const interval = base().createIntervalPlot({ id: "range", data: "data", x: "c", y: { field: "v", center: "median", extent: "iqr" } });
  for (const [plot, channel] of [[interval, "y"], [interval.changeOrientation({ to: "horizontal" }), "x"]]) {
    const mean = plot.changeAggregate({ to: "mean" });
    assert.deepEqual(mean.materializationConfigs.plots.range.options[channel], { field: "v", center: "mean", extent: "ci" });
    samePlot(mean.changeAggregate({ to: "median" }), plot);
  }
});

test("only a confidence interval keeps confidence settings, and a singleton can use the median", () => {
  const interval = base().createIntervalPlot({ id: "range", x: "c", y: { field: "v", extent: "ci", level: 0.9 } });
  const median = interval.changeAggregate({ to: "median" });
  assert.equal(median.materializationConfigs.plots.range.options.y.level, undefined);
  const single = chart().createCanvas().createData({ values: values.slice(0, 2) })
    .createIntervalPlot({ x: "c", y: { field: "v", center: "median", extent: "iqr" } });
  assertRefusedUntouched(single, p => p.changeAggregate({ to: "mean" }), error => {
    const details = getErrorDetails(error);
    assert.equal(details.reason, "statistic-undefined");
    assert.equal(details.optionPath, "to");
    assert.match(error.message, /changeAggregate\(\{ to: "median" \}\)/);
    return true;
  });
});

test("a shared axis keeps its other reader and refuses an incompatible turn", () => {
  const layered = bars().createLayerPlot({ id: "dots", source: "bars", plot: { action: "createDotPlot" } });
  const changed = layered.changeAggregate({ target: "bars", to: "mean" });
  samePlot(changed, layered.editPlot({ target: "bars", aggregate: "mean" }));
  assert.equal(requireTestLayer(changed, "dots").encoding.y.scale, encoding(changed).y.scale);
  assertRefusedUntouched(changed, p => p.changeOrientation({ target: "bars", to: "horizontal" }),
    error => getErrorDetails(error).reason === "shared-scale");
});

test("one child or a list of child targets can be revised without changing the source", () => {
  const pair = hconcat({ id: "pair", programs: ["left", "right"].map(id => ({ id, program: bars() })) });
  const target = ["left", "right"].map(id => ({ childPath: [id], id: "bars" }));
  const turned = assertParentUntouched(pair, p => p.changeOrientation({ target: target[0], to: "horizontal" }));
  assert.equal(turned.children.right, pair.children.right);
  assertRefusedUntouched(turned, p => p.changeAggregate({
    target: [target[0], { ...target[1], id: "absent" }], to: "mean"
  }), error => getErrorDetails(error).reason === "missing-resource");
  const changed = turned.changeAggregate({ target, to: "mean" });
  assert.equal(encoding(changed.children.left).x.aggregate, "mean");
  assert.equal(encoding(changed.children.right).y.aggregate, "mean");
});

test("facet source changes reach each cell and survive removing the facet", () => {
  const parent = bars().orderCategories({ direction: "descending" }).filterMarks({ field: "v", op: "gt", value: 1 });
  const target = { childPath: [], facetSource: true, id: "bars" };
  const changed = parent.facet({ field: "c" })
    .changeAggregate({ target, to: "mean" })
    .changeOrientation({ target, to: "horizontal" });
  assert.equal(Object.keys(changed.children).length, 2);
  for (const cell of Object.values(changed.children)) assert.equal(encoding(cell).x.aggregate, "mean");
  const single = changed.removeFacet();
  assert.deepEqual(single.resolvedScales.y.domain, ["B", "A"]);
  samePlot(single, parent.editPlot({ aggregate: "mean" }).editPlot({ orientation: "horizontal" }));
});

test("the two full-entry actions resolve the current mark and validate their own closed options", () => {
  const parent = bars();
  for (const [action, to] of [["changeAggregate", "mean"], ["changeOrientation", "horizontal"]]) {
    assert.equal(basicChart()[action], undefined);
    const report = describeAction(parent, { action, options: { to }, execute: true });
    assert.equal(report.applicability, "supported");
    const resolved = report.checks.flatMap(check => check.findings).find(item => item.code === "resolved-target");
    assert.equal(resolved.resource.id, "bars");
    for (const [options, path] of [[{}, "to"], [{ to, extra: true }, "extra"], [{ to, target: "missing" }, "target"]]) {
      assertRefusedUntouched(parent, p => p[action](options), error => {
        const details = getErrorDetails(error);
        return details.operation === action && details.optionPath === path;
      });
    }
  }
});

test("invalid destinations and incompatible plots refuse the public to option atomically", () => {
  const parent = bars();
  const pie = base().createPiePlot({ category: "c", aggregate: "count" });
  for (const [plot, action, to, reason] of [
    [parent, "changeAggregate", { op: "quantile", probability: 2 }, "statistic-unsupported"],
    [parent, "changeAggregate", false, "statistic-unsupported"],
    [parent, "changeOrientation", "diagonal"],
    [pie, "changeOrientation", "horizontal", "single-orientation"],
    [pie, "changeAggregate", "mean", "not-a-part-of-whole"]
  ]) {
    assertRefusedUntouched(plot, p => p[action]({ to }), error => {
      const details = getErrorDetails(error);
      assert.equal(details.operation, action);
      assert.equal(details.optionPath, "to");
      if (reason) assert.equal(details.reason, reason);
      return true;
    });
  }
});

test("plot role changes name the missing destination before resolving a target", () => {
  const parent = bars();
  for (const action of ["changeAggregate", "changeOrientation"]) {
    for (const request of [undefined, {}, { target: "absent" }, { to: undefined }]) {
      assertRefusedUntouched(parent, p => p[action](request), error => {
        const details = getErrorDetails(error);
        assert.equal(details.code, "invalid-option");
        assert.equal(details.reason, "required-option");
        assert.equal(details.optionPath, "to");
        assert.deepEqual(details.candidates, ["to"]);
        return true;
      });
    }
  }
});
