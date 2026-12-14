import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// Every note a create action makes has the remover named after it. Each is
// removeMark limited to its own kind: what is not there changes nothing, and a
// target of another kind is left alone.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23 });
  }
}
const bar = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows })
  .createBarPlot({ id: "m", x: "c", y: "v" });
const ids = p => p.semanticSpec.layers.map(layer => layer.id);

const notes = [
  ["removeReferenceLine", p => p.createReferenceLine({ y: 20 })],
  ["removeReferenceBand", p => p.createReferenceBand({ y: [10, 20] })],
  ["removeStatisticalReference", p => p.createStatisticalReference({ source: "m", axis: "y" })],
  ["removeAnnotation", p => p.createAnnotation({ text: "note", x: "a", y: 20 })],
  ["removeAnnotation", p => p.createAnnotation({ text: "note", anchor: "plot-center" })]
];

for (const [remover, create] of notes) {
  test(`${remover} takes away what its create made, as removeMark does`, () => {
    const made = create(bar());
    const id = made.semanticSpec.layers.at(-1).id;
    const removed = made[remover]();
    assert.deepEqual(ids(removed), ["m"]);
    assert.deepEqual(removed.semanticSpec, made.removeMark({ target: id }).semanticSpec);
    assert.deepEqual(made[remover]({ target: id }).semanticSpec, removed.semanticSpec);
  });

  test(`${remover} returns the chart unchanged when it has no such note`, () => {
    const p = bar();
    assert.deepEqual(p[remover]().semanticSpec, p.semanticSpec);
    // A mark of another kind is not this remover's to take.
    assert.deepEqual(create(p)[remover]({ target: "m" }).semanticSpec, create(p).semanticSpec);
  });
}

test("a reference line remover leaves annotations and labels", () => {
  const p = bar().createMarkLabels().createAnnotation({ text: "note", x: "a", y: 20 }).createReferenceLine({ id: "r", y: 20 });
  assert.deepEqual(ids(p.removeReferenceLine()), ["m", "m-labels", "annotation"]);
  assert.deepEqual(ids(p.removeAnnotation()), ["m", "m-labels", "r"]);
});

test("with several notes and none made last, the remover names the candidates", () => {
  const p = bar().createReferenceLine({ id: "r1", y: 20 }).createReferenceLine({ id: "r2", y: 25 })
    .createAnnotation({ text: "note", x: "a", y: 20 });
  assert.throws(() => p.removeReferenceLine(), error => {
    const details = getErrorDetails(error);
    assert.equal(details.code, "ambiguous-resource");
    assert.deepEqual(details.candidates, ["r1", "r2"]);
    return true;
  });
  assert.deepEqual(ids(p.removeReferenceLine({ target: "r1" })), ["m", "r2", "annotation"]);
});
