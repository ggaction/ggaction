import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";

// A mark without both positions is an incomplete but valid assignment. A
// line, bar, area, text, tick or rect mark has no items until then and renders
// nothing; a point mark keeps its items (with their appearance) while it waits,
// and rendering it is refused with the encoder that supplies the position.
const rows = Array.from({ length: 6 }, (_, index) => ({ c: ["a", "b", "c"][index % 3], v: 10 + index, t: index }));
const base = () => chart().createCanvas({ width: 300, height: 200 }).createData({ id: "raw", values: rows });
const items = (program, id = "m") => program.graphicSpec.objects[id]?.items ?? [];
const stages = create => [
  ["none", create()],
  ["x only", create().encodeX({ field: "t" })],
  ["y only", create().encodeY({ field: "v" })]
];

test("a line, bar, area, text, tick or rect mark without both positions draws nothing", () => {
  for (const mark of ["Line", "Bar", "Area", "Text", "Tick", "Rect"]) {
    for (const [label, program] of stages(() => base()[`create${mark}Mark`]({ id: "m" }))) {
      assert.equal(items(program).length, 0, `${mark} ${label}`);
      assert.doesNotThrow(() => renderToSVG(program), `${mark} ${label}`);
    }
  }
});

test("a point mark without both positions is refused at render with the encoder that supplies one", () => {
  const refusal = program => {
    try { renderToSVG(program); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
    return assert.fail("expected the render to be refused");
  };
  for (const shape of ["circle", "square"]) {
    const [[, none], [, xOnly], [, yOnly]] = stages(() => base().createPointMark({ id: "m", shape }));
    for (const [program, missing, use] of [[none, "x", "encodeX"], [xOnly, "y", "encodeY"], [yOnly, "x", "encodeX"]]) {
      const refused = refusal(program);
      assert.match(refused.message, new RegExp(`^Graphic "m:0" requires a finite ${missing} property\\.`));
      assert.match(refused.message, /encodeTheta and encodeR on a polar mark/);
      assert.equal(refused.code, "incompatible-resource", shape);
      assert.equal(refused.reason, "position-missing", shape);
      assert.equal(refused.optionPath, missing, shape);
      assert.equal(refused.use, use, shape);
      // The call it names completes the mark, which then renders.
      const completed = use === "encodeX" ? program.encodeX({ field: "t" }) : program.encodeY({ field: "v" });
      const complete = completed.semanticSpec.layers[0].encoding.x && completed.semanticSpec.layers[0].encoding.y
        ? completed : completed.encodeY({ field: "v" });
      assert.match(renderToSVG(complete), /<svg/);
    }
  }
  // A path glyph keeps no x or y of its own, so the refusal names both pairs.
  const diamond = refusal(base().createPointMark({ id: "m", shape: "diamond" }).encodeX({ field: "t" }));
  assert.match(diamond.message, /encodeTheta and encodeR on a polar mark/);
  assert.equal(diamond.reason, "position-missing");
  assert.equal(diamond.use, undefined);
  assert.match(diamond.message, /^Graphic "m:0" requires concrete path commands\. .*encodeX and encodeY/);
});

test("a point mark keeps the appearance stated before its positions and draws it once they arrive", () => {
  const points = base().createPointMark({ id: "m", fill: "#e45756", opacity: 0.5 }).encodeY({ field: "v" });
  const drawn = points.encodeX({ field: "t" });
  assert.equal(items(drawn).length, rows.length);
  for (const item of items(drawn)) {
    assert.ok(Number.isFinite(item.properties.x) && Number.isFinite(item.properties.y));
    assert.equal(item.properties.fill, "#e45756");
    assert.equal(item.properties.opacity, 0.5);
  }
});
