import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// Every create action draws the guides that apply to its marks unless told
// `guides: false`; and a createGuides() that states nothing draws each
// applicable guide the chart does not show, whatever kind of guide it is,
// leaving the guides it shows as they are. A legend removed with
// `suppress: true` stays removed.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, t: 15 + n * 0.5 });
  }
}
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const shown = program => ({
  axis: Object.keys(program.semanticSpec.guides?.axis ?? {}).sort(),
  grid: Object.keys(program.semanticSpec.guides?.grid ?? {}).sort(),
  legend: Object.keys(program.semanticSpec.guides?.legend ?? {}).sort()
});

const REMOVE_AXIS = { x: "removeXAxis", y: "removeYAxis", theta: "removeThetaAxis", radius: "removeRadialAxis" };
const CREATES = {
  scatter: b => b.createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }),
  line: b => b.createLinePlot({ id: "p", x: "t", y: "v", color: "s" }),
  bar: b => b.createBarPlot({ id: "p", x: "c", y: { field: "v", aggregate: "sum" }, color: "s" }),
  histogram: b => b.createHistogram({ id: "p", field: "v" }),
  box: b => b.createBoxPlot({ id: "p", x: "c", y: "v" }),
  horizontalBox: b => b.createBoxPlot({ id: "p", x: "v", y: "c" }),
  violin: b => b.createViolinPlot({ id: "p", x: "c", y: "v" }),
  dot: b => b.createDotPlot({ id: "p", category: "c", value: "v" }),
  heatmap: b => b.createHeatmap({ id: "p", x: "c", y: "s", color: "v" }),
  polarScatter: b => b.createPolarScatterPlot({ id: "p", theta: "u", radius: "v", color: "s" })
};

for (const [kind, create] of Object.entries(CREATES)) {
  test(`${kind}: created with its guides, and createGuides() brings back each one removed`, () => {
    const program = create(base());
    const full = shown(program);
    assert.ok(full.axis.length > 0, `${kind} is created with axes`);
    assert.deepEqual(shown(create(base().editCanvas({ width: 480 }))), full);

    // Each guide removed alone comes back alone; the others stay as they were.
    const removals = [
      ...full.axis.map(channel => ["axis", channel, p => p[REMOVE_AXIS[channel]]()]),
      ...full.grid.map(direction => ["grid", direction, p => p.removeGrid({ [direction]: true })]),
      ...(full.legend.length > 0 ? [["legend", "*", p => p.removeLegend({ target: "p" })]] : [])
    ];
    for (const [collection, key, remove] of removals) {
      const removed = remove(program);
      assert.notDeepEqual(shown(removed), full, `${kind}: removing ${collection} ${key}`);
      assert.deepEqual(shown(removed.createGuides()), full, `${kind}: createGuides() after removing ${collection} ${key}`);
    }
    assert.deepEqual(shown(program.createGuides()), full);
  });
}

test("a createGuides() that finds every guide shown leaves the chart as it is", () => {
  for (const create of Object.values(CREATES)) {
    const program = create(base());
    const again = program.createGuides();
    assert.deepEqual(again.semanticSpec, program.semanticSpec);
    assert.deepEqual(again.guideConfigs, program.guideConfigs);
  }
});

test("a guide shown keeps what it was told when createGuides() brings back another", () => {
  const program = CREATES.scatter(base()).editXAxis({ title: { text: "Across" } }).editLegend({ target: "p", position: "bottom" });
  const restored = program.removeYAxis().removeGrid().createGuides();
  assert.equal(restored.semanticSpec.guides.axis.x.title, "Across");
  assert.equal(restored.guideConfigs.legend.color.position, "bottom");
  assert.deepEqual(shown(restored), shown(program));
});

test("a legend removed with suppress stays removed while createGuides() brings back the rest", () => {
  for (const create of [CREATES.scatter, CREATES.bar, CREATES.polarScatter]) {
    const program = create(base()).removeLegend({ target: "p", suppress: true }).removeGrid();
    const restored = program.createGuides();
    assert.deepEqual(shown(restored).legend, []);
    assert.ok(shown(restored).grid.length > 0);
  }
});

test("guides: false creates none, and the box plot follows the same default", () => {
  for (const create of [
    b => b.createBoxPlot({ id: "p", x: "c", y: "v", guides: false }),
    b => b.createScatterPlot({ id: "p", x: "u", y: "v", guides: false })
  ]) {
    assert.deepEqual(shown(create(base())), { axis: [], grid: [], legend: [] });
  }
  const box = CREATES.box(base());
  assert.deepEqual(shown(box), shown(base().createBoxPlot({ id: "p", x: "c", y: "v", guides: {} })));
  assert.deepEqual(shown(box).axis, ["x", "y"]);
});
