import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { renderToSVG } from "ggaction/svg";

// A mark without both positions is an incomplete but valid assignment: it is
// drawn once its positions are complete, and until then it draws nothing,
// whatever its mark type.
const rows = Array.from({ length: 6 }, (_, index) => ({ c: ["a", "b", "c"][index % 3], v: 10 + index, t: index }));
const base = () => chart().createCanvas({ width: 300, height: 200 }).createData({ id: "raw", values: rows });
const items = (program, id = "m") => program.graphicSpec.objects[id]?.items ?? [];

test("a mark that never had both positions draws nothing and renders", () => {
  for (const mark of ["Point", "Line", "Bar", "Area", "Text", "Tick", "Rect"]) {
    const create = () => base()[`create${mark}Mark`]({ id: "m" });
    for (const [label, program] of [
      ["none", create()],
      ["x only", create().encodeX({ field: "t" })],
      ["y only", create().encodeY({ field: "v" })],
      ["category only", create().encodeX({ field: "c" })]
    ]) {
      assert.equal(items(program).length, 0, `${mark} ${label}`);
      assert.doesNotThrow(() => renderToSVG(program), `${mark} ${label}`);
    }
  }
});

test("a point mark is drawn once its second position arrives, with what was stated before", () => {
  const points = base().createPointMark({ id: "m", fill: "#e45756", opacity: 0.5 }).encodeY({ field: "v" });
  assert.equal(items(points).length, 0);
  const drawn = points.encodeX({ field: "t" });
  assert.equal(items(drawn).length, rows.length);
  for (const item of items(drawn)) {
    assert.ok(Number.isFinite(item.properties.x) && Number.isFinite(item.properties.y));
    assert.equal(item.properties.fill, "#e45756");
    assert.equal(item.properties.opacity, 0.5);
  }
  const square = base().createPointMark({ id: "m", shape: "square" }).encodeX({ field: "t" }).encodeY({ field: "v" });
  assert.equal(items(square).length, rows.length);
  assert.match(renderToSVG(square), /<rect/);
});
