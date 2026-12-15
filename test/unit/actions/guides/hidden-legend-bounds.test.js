import { assertEquivalentMeaning } from "../../../support/identity-equivalence.js";
import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

function base(kind) {
  const p = chart().createCanvas({ width: 1600, height: 700, margin: { right: 1100, top: 180, bottom: 180 } })
    .createData({ values: [{ x: 1, y: 1, m: 0 }, { x: 2, y: 2, m: 10 }] }).createPointMark()
    .encodeX({ field: "x" }).encodeY({ field: "y" });
  return kind === "opacity" ? p.encodeOpacity({ field: "m" }) : p.encodeColor({ field: "m", fieldType: "quantitative",
    ...(kind === "interval" ? { scale: { type: "quantize", range: ["red", "blue"] } } : {}) });
}

test("hidden continuous titles do not reject fitting Canvas sizes or enlarge borders", () => {
  for (const kind of ["gradient", "opacity", "interval"]) {
    const long = base(kind).createLegend({ title: "Long legend title ".repeat(6), border: true }).editLegend({ title: false });
    const hidden = long.editCanvas({ width: 800, margin: { right: 300 } });
    const short = base(kind).createLegend({ title: "m", border: true }).editLegend({ title: false })
      .editCanvas({ width: 800, margin: { right: 300 } });
    assertEquivalentMeaning(hidden.graphicSpec, short.graphicSpec);
    assert.equal(hidden.guideConfigs.legend[kind].titleVisible, false);
    // Exact layout refuses the long title; the default grows the Canvas for it.
    const strict = hidden.editCanvas({ layout: "strict" }), before = JSON.stringify(strict);
    assert.throws(() => strict.editLegend({ title: "Long legend title ".repeat(6) }), /margin|Canvas|fixed title and item rows/);
    assertStateUnchanged(strict, before);
    const shown = hidden.editLegend({ title: "Long legend title ".repeat(6) });
    assert.notEqual(shown.guideConfigs.legend[kind].titleVisible, false);
  }
});

test("hidden inline opacity titles do not reserve text width or title gap", () => {
  for (const position of ["top", "bottom"]) {
    const source = base("opacity").editCanvas({ width: 1800, margin: { right: 100, left: 100, top: 180, bottom: 180 } });
    const options = { position, titlePosition: "left", border: true, count: 3 };
    const long = source.createLegend({ ...options, title: "Long title ".repeat(6) }).editLegend({ title: false });
    const short = source.createLegend({ ...options, title: "m" }).editLegend({ title: false });
    assert.deepEqual(long.graphicSpec, short.graphicSpec);
  }
});

test("hidden categorical titles contribute no height, inline gap or legacy border space", () => {
  for (const kind of ["color", "series"]) for (const position of ["left", "right", "top", "bottom", "legacy-bottom"]) {
    let src = chart().createCanvas({ width: 1000, height: 800, margin: 250 })
      .createData({ values: [{ x: 0, y: 0, g: "A" }, { x: 10, y: 10, g: "B" }] })
      .createPointMark().encodeX({ field: "x" }).encodeY({ field: "y" });
    src = kind === "color" ? src.encodeColor({ field: "g" }) : src.encodeShape({ field: "g" });
    for (const border of [false, true]) {
      const options = { position: position === "legacy-bottom" ? "bottom" : position,
        layout: position === "legacy-bottom" ? position : "edge", border };
      const visible = src.createLegend(options), hidden = visible.editLegend({ title: false });
      const styled = hidden.editLegend({ titleStyle: { fontSize: 1000 } });
      assert.deepEqual(styled.graphicSpec, hidden.graphicSpec);
      assert.equal(styled.guideConfigs.legend[kind].titleStyle.fontSize, 1000);
      // A 1000px title is refused under exact layout, and by the legacy layout whose rows are fixed;
      // elsewhere the default grows the Canvas for it.
      const strict = styled.editCanvas({ layout: "strict" }), before = stateSnapshot(strict);
      assert.throws(() => strict.editLegend({ title: "auto" }), /margin|Canvas|fixed title and item rows/, `${kind}/${position}/border:${border}`);
      assertStateUnchanged(strict, before);
      if (position === "legacy-bottom") {
        assert.throws(() => styled.editLegend({ title: "auto" }), /fixed title and item rows/);
      } else {
        assert.deepEqual(styled.editLegend({ title: "auto" }).materializationConfigs.canvas.requestedSize,
          { width: 1000, height: 800 }, `${kind}/${position}/border:${border}`);
      }
      assert.deepEqual(hidden.editLegend({ title: "auto" }).graphicSpec, visible.graphicSpec);
      assert.deepEqual(styled.editCanvas({ width: 1100 }).graphicSpec, hidden.editCanvas({ width: 1100 }).graphicSpec);
      assert.deepEqual(styled.editScale({ id: "x", domain: [-5, 15] }).graphicSpec,
        hidden.editScale({ id: "x", domain: [-5, 15] }).graphicSpec);
      if (["top", "bottom"].includes(position)) {
        assert.deepEqual(hidden.editLegend({ titlePosition: "left" }).graphicSpec, hidden.graphicSpec);
        assert.deepEqual(styled.editLegend({ titlePosition: "left" }).graphicSpec, hidden.graphicSpec);
      }
    }
  }
});
