import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A request a plot's own roles can express is drawn whichever editor carries
// it, and a role given a field it cannot read is refused in the words of the
// request, before anything is taken apart, with the fields that fit.

const obs = Array.from({ length: 40 }, (_, i) => ({
  g: i % 2 ? "A" : "B", k: `k${i % 4}`, v: ((i * 37) % 23) + (i % 2) * 5, w: i
}));
const base = () => chart().createCanvas({ width: 600, height: 450, margin: 100 }).createData({ id: "d", values: obs });
const encoding = (program, id = "e") => program.semanticSpec.layers.find(layer => layer.id === id).encoding;

const oneSeriesKinds = {
  ecdf: start => base().createECDFPlot({ id: "e", field: "v", ...start }),
  density: start => base().createDensityPlot({ id: "e", field: "v", ...start })
};

for (const [kind, make] of Object.entries(oneSeriesKinds)) {
  for (const start of [{}, { color: "g" }, { groupBy: "g" }]) {
    for (const edit of [{ groupBy: "k" }, { color: "k" }, { split: "k" }]) {
      test(`a ${kind} made with ${JSON.stringify(start)} takes editPlot(${JSON.stringify(edit)}): one series word, one series`, () => {
        const edited = encoding(make(start).editPlot(edit));
        assert.equal(edited.group.field, "k");
        // A coloured series stays coloured; a series the request colours is coloured.
        if (start.color !== undefined || edit.color !== undefined || edit.split !== undefined) assert.equal(edited.color.field, "k");
      });
    }
  }
}

test("a line grouped within its colours takes a colour the groups would split, through editPlot as through encodeColor", () => {
  const program = base().createLinePlot({ id: "e", x: "w", y: "v", groupBy: "g" });
  const edited = program.editPlot({ color: "k" });
  const encoded = program.encodeColor({ field: "k" });
  assert.equal(encoding(edited).color.field, "k");
  assert.equal(encoding(edited).group, undefined);
  assert.deepEqual(encoding(encoded), encoding(edited));
  // As the plot made with both draws it.
  const made = base().createLinePlot({ id: "e", x: "w", y: "v", groupBy: "g", color: "k" });
  assert.deepEqual(encoding(made), encoding(edited));
});

test("a colour the groups do not split keeps the groups", () => {
  const program = base().createLinePlot({ id: "e", x: "w", y: "v", groupBy: "k" });
  assert.equal(encoding(program.editPlot({ color: "g" })).group.field, "k");
});

const rows = [{ c: "A", g: "u", v: 1, w: 4 }, { c: "A", g: "w", v: 3, w: 6 }, { c: "B", g: "u", v: 2, w: 5 }, { c: "B", g: "w", v: 6, w: 9 }];
const small = () => chart().createCanvas({ width: 600, height: 450, margin: 100 }).createData({ id: "d", values: rows });

const mistyped = [
  ["dot", () => small().createDotPlot({ id: "plot", category: "c", value: "v" }), { value: "g" }, ["editEndpointPlot"]],
  ["lollipop", () => small().createLollipopPlot({ id: "plot", category: "c", value: "v" }), { value: "g" }, ["editEndpointPlot"]],
  ["bar", () => small().createBarPlot({ id: "plot", x: "c", y: "v" }), { y: "g" }, []],
  ["ecdf", () => small().createECDFPlot({ id: "plot", field: "v" }), { field: "g" }, ["editECDFPlot"]],
  ["ecdf weight", () => small().createECDFPlot({ id: "plot", field: "v" }), { weight: "g" }, ["editECDFPlot"]],
  ["density", () => small().createDensityPlot({ id: "plot", field: "v" }), { field: "g" }, []],
  ["box", () => small().createBoxPlot({ id: "plot", x: "c", y: "v" }), { y: "g" }, ["editBoxPlot"]],
  ["violin", () => small().createViolinPlot({ id: "plot", x: "c", y: "v" }), { y: "g" }, ["editViolinPlot"]],
  ["raincloud", () => small().createRaincloudPlot({ id: "plot", x: "c", y: "v" }), { y: "g" }, []],
  ["area", () => small().createAreaPlot({ id: "plot", x: "w", y: "v" }), { y: "g" }, []],
  ["histogram", () => small().createHistogram({ id: "plot", field: "v" }), { field: "g" }, []],
  ["pie", () => small().createPiePlot({ id: "plot", category: "c", value: "v" }), { value: "g" }, []],
  ["interval", () => small().createIntervalPlot({ id: "plot", x: "c", y: { field: "v", center: "mean", extent: "stderr" } }), { y: "g" }, []],
  ["dumbbell", () => small().createDumbbellPlot({ id: "plot", category: "c", start: "v", end: "w" }), { start: "g" }, []],
  ["pyramid", () => small().createPyramidPlot({ id: "plot", stage: "c", value: "v" }), { value: "g" }, []],
  ["rug", () => small().createRugPlot({ id: "plot", x: "v" }), { x: "g" }, []]
];

for (const [name, make, edit, editors] of mistyped) {
  test(`a ${name} role given a field of words is refused as field-type, and its use runs (EDIT-16)`, () => {
    const program = make();
    for (const operation of ["editPlot", ...editors]) {
      let details;
      assert.throws(() => program[operation](edit), error => {
        details = getErrorDetails(error);
        assert.equal(details.reason, "field-type", `${operation}: ${error.message}`);
        assert.equal(details.action, operation);
        return true;
      });
      const [key] = Object.keys(edit);
      assert.equal(details.optionPath, key);
      assert.ok(details.candidates.length > 0);
      assert.ok(!details.candidates.includes("g"));
      assert.equal(details.use, operation);
      assert.ok(program[details.use]({ ...(details.target ? { target: details.target } : {}), [key]: details.candidates[0] }).semanticSpec);
    }
  });
}

test("a field whose type a role takes either way is drawn, not refused", () => {
  assert.ok(small().createScatterPlot({ id: "plot", x: "v", y: "w" }).editPlot({ x: "g" }).semanticSpec);
  assert.ok(small().createLinePlot({ id: "plot", x: "w", y: "v" }).editPlot({ y: "g" }).semanticSpec);
});
