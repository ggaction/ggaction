import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A grid the author took away stays away when the plot is rebuilt (switchMark,
// editPlot), whatever the new kind draws by default, and even where the plot
// drew none when it was taken away. Turned, the decision follows the axis role,
// as a removed axis does. A grid the author asked for stays the same way.

const rows = [
  ["North", "a", 8], ["North", "b", 6], ["South", "a", 30], ["South", "b", 2],
  ["East", "a", 12], ["East", "b", 9], ["West", "a", 4], ["West", "b", 1]
].map(([region, kind, sales], index) => ({ id: `r${index}`, region, kind, sales }));
const base = () => chart().createCanvas({ width: 640, height: 420 }).createData({ id: "rows", values: rows, keyField: "id" });
const KINDS = {
  bar: () => base().createBarPlot({ id: "main", x: "region", y: { field: "sales", aggregate: "sum" } }),
  line: () => base().createLinePlot({ id: "main", x: "region", y: { field: "sales", aggregate: "mean" } }),
  dot: () => base().createDotPlot({ id: "main", category: "region", value: "sales", summary: "mean", orientation: "vertical" }),
  strip: () => base().createStripPlot({ id: "main", x: "region", y: "sales" }),
  box: () => base().createBoxPlot({ id: "main", x: { field: "region", fieldType: "nominal" }, y: { field: "sales" } }).createAxes(),
  violin: () => base().createViolinPlot({ id: "main", x: "region", y: "sales" })
};
const TARGETS = ["bar", "line", "dot", "lollipop", "strip", "box", "violin"];
const drawn = program => ["horizontal", "vertical"].filter(direction =>
  (program.graphicSpec.objects[`${direction}GridLines`]?.items?.length ?? 0) > 0);
const switched = (program, to) => program.switchMark({ to, ...(["bar", "line", "dot", "lollipop"].includes(to) ? { aggregate: "mean" } : {}) });

for (const [kind, make] of Object.entries(KINDS)) {
  test(`${kind}: a grid taken away is not drawn again by any kind the plot switches to`, () => {
    const removed = make().removeGrid();
    assert.deepEqual(drawn(removed), []);
    for (const to of TARGETS.filter(to => to !== kind)) {
      assert.deepEqual(drawn(switched(removed, to)), [], `${kind} -> ${to}`);
      assert.deepEqual(drawn(switched(switched(removed, to), kind)), [], `${kind} -> ${to} -> ${kind}`);
    }
    assert.deepEqual(drawn(removed.editPlot({ orientation: "horizontal" })), [], `${kind} turned`);
  });
}

test("a strip that drew no grid keeps the author's 'no grid' through kinds that draw one", () => {
  assert.deepEqual(drawn(switched(KINDS.strip(), "box")), ["horizontal"]);
  assert.deepEqual(drawn(switched(KINDS.strip().removeGrid(), "box")), []);
  assert.deepEqual(drawn(KINDS.strip().removeGrid().switchMark({ to: "pie", aggregate: "sum" }).switchMark({ to: "bar" })), []);
});

test("one direction taken away follows its axis role when the plot is turned", () => {
  for (const kind of ["bar", "box", "strip"]) {
    const kept = KINDS[kind]().createGrid({ horizontal: true, vertical: true }).removeGrid({ horizontal: true });
    assert.deepEqual(drawn(kept), ["vertical"]);
    // The category grid ran across x; turned, the category is on y.
    assert.deepEqual(drawn(kept.editPlot({ orientation: "horizontal" })), ["horizontal"], kind);
    assert.deepEqual(drawn(switched(kept, kind === "bar" ? "box" : "bar")), ["vertical"], kind);
  }
});

test("a grid made again after being taken away is drawn again, and the other direction stays away", () => {
  for (const kind of ["strip", "bar", "box"]) {
    const again = KINDS[kind]().removeGrid().editVerticalGrid({ color: "#c2410c" });
    for (const to of ["bar", "box", "strip", "line"].filter(to => to !== kind)) {
      const next = switched(again, to);
      assert.deepEqual(drawn(next), ["vertical"], `${kind} -> ${to}`);
      assert.deepEqual([...new Set(next.graphicSpec.objects.verticalGridLines.items.map(item => item.properties.stroke))], ["#c2410c"]);
    }
  }
});

test("a grid the author asked for on a strip survives kinds that draw none unasked", () => {
  const asked = KINDS.strip().createGrid({ horizontal: true, vertical: true });
  assert.deepEqual(drawn(switched(switched(asked, "box"), "strip")), ["horizontal", "vertical"]);
  assert.deepEqual(drawn(switched(KINDS.box().editHorizontalGrid({ color: "#c2410c" }), "strip")), ["horizontal"]);
});
