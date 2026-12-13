import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A create action whose default id is taken invents no numbered id: it is
// refused with duplicate-id, the resource that has the role in `target`, and
// the call that changes it in `use`. That call works on that resource.

const rows = [{ c: "a", v: 1 }, { c: "b", v: 3 }];
const start = () => chart().createCanvas().createData({ values: rows });

function refusal(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  assert.fail("expected a refusal");
}

const cases = [
  ["a second plot", program => program.createBarPlot({ x: "c", y: "v" }), "editPlot", "barPlot"],
  ["a second reference line", program => program.createBarPlot({ id: "m", x: "c", y: "v" }).createReferenceLine({ y: 2 }),
    "editRuleMark", "referenceLine"],
  ["a second annotation", program => program.createBarPlot({ id: "m", x: "c", y: "v" })
    .createAnnotation({ text: "Note", space: "screen", x: 10, y: 10 }), "editAnnotation", "annotation"]
];

for (const [name, build, use, target] of cases) {
  test(`${name} without id names the one there is`, () => {
    const program = build(start());
    const request = name.includes("plot") ? p => p.createBarPlot({ x: "c", y: "v" })
      : name.includes("reference") ? p => p.createReferenceLine({ y: 3 })
      : p => p.createAnnotation({ text: "Other", space: "screen", x: 20, y: 20 });
    const { details } = refusal(() => request(program));
    assert.equal(details.code, "duplicate-id");
    assert.equal(details.optionPath, "id");
    assert.equal(details.use, use);
    assert.equal(details.target, target);
    assert.ok(program[use]({ target }) !== undefined);
  });
}

test("a second dataset without id names the source and reviseData", () => {
  const { error, details } = refusal(() => start().createData({ values: rows }));
  assert.match(error.message, /use reviseData\(\{ source: "data", \.\.\. \}\)/);
  assert.equal(details.use, "reviseData");
  assert.equal(details.target, "data");
});

test("a dataset id taken by a derived dataset names editDerivedData", () => {
  const program = start().createSummaryData({ id: "s", groupBy: "c", aggregates: [{ op: "sum", field: "v", as: "t" }] });
  const { details } = refusal(() => program.createData({ id: "s", values: rows }));
  assert.equal(details.code, "duplicate-id");
  assert.equal(details.use, "editDerivedData");
});

test("a part a plot names after its id is never taken from the author", () => {
  const program = start().createPointMark({ id: "mStem" });
  const { error, details } = refusal(() => program.createLollipopPlot({ id: "m", category: "c", value: "v" }));
  assert.match(error.message, /Mark "mStem" already exists\. createLollipopPlot makes "mStem"/);
  assert.equal(details.code, "duplicate-id");
  assert.equal(details.resourceId, "mStem");
  assert.equal(details.use, undefined);
});
