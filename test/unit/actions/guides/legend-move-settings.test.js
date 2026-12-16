import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

const rows = Array.from({ length: 12 }, (_, index) => ({
  x: index, y: (index * 5) % 7, g: ["a", "b", "c"][index % 3], n: index + 1
}));
const base = encoding => chart().createCanvas({ width: 640, height: 400 }).createData({ values: rows })
  .createScatterPlot({ x: "x", y: "y", ...encoding, guides: false }).createAxes();
const config = program => Object.values(program.guideConfigs.legend)[0];

test("a legend that moves to a side drops the alignment and title position only an edge has", () => {
  for (const encoding of [{ color: "g" }, { color: { field: "n", fieldType: "quantitative" } }, { size: "n" }]) {
    for (const side of ["left", "right", "top-right", "bottom-left"]) {
      const aligned = base(encoding).createLegend({ position: "bottom", align: "left" });
      const moved = aligned.editLegend({ position: side });
      assert.deepEqual([config(moved).position, config(moved).align], [side, "center"]);
      assert.deepEqual(moved.graphicSpec, aligned.editLegend({ position: side, align: "center" }).graphicSpec);
      // Back on an edge the alignment is the edge's default: what a side dropped is not remembered.
      assert.equal(config(moved.editLegend({ position: "top" })).align, "center");
    }
  }
  const beside = base({ color: "g" }).createLegend({ position: "bottom", titlePosition: "left" });
  assert.equal(config(beside.editLegend({ position: "right" })).titlePosition, "top");
  assert.equal(config(beside.editLegend({ position: "top" })).titlePosition, "left", "an edge keeps what an edge has");
});

test("a legend that moves keeps the settings every side has", () => {
  const styled = base({ color: "g" }).createLegend({ position: "bottom", columns: 2, itemGap: 30,
    labels: { fontSize: 14 }, border: true });
  const moved = config(styled.editLegend({ position: "right" }));
  assert.deepEqual([moved.columns, moved.itemGap, moved.labels.fontSize, moved.direction],
    [2, 30, 14, "vertical"]);
  assert.notEqual(moved.border, false);
});

test("a setting written with the move is judged as written", () => {
  const legend = base({ color: "g" }).createLegend({ position: "bottom" });
  const before = stateSnapshot(legend);
  assert.throws(() => legend.editLegend({ position: "right", align: "left" }), /Side legends currently require center alignment/);
  assert.throws(() => legend.editLegend({ position: "right", titlePosition: "left" }), /Side legends require a top title/);
  assert.throws(() => legend.editLegend({ position: "top-left", align: "right" }), /In-plot legends require center alignment/);
  assertStateUnchanged(legend, before);
});

test("a value a side or corner legend cannot take names the option and a placement that takes it", async () => {
  const { getErrorDetails } = await import("../../../../src/diagnostics.js");
  const families = { categorical: { color: "g" }, gradient: { color: { field: "n", fieldType: "quantitative" } }, size: { size: "n" } };
  for (const [family, encoding] of Object.entries(families)) {
    const legend = base(encoding).createLegend({ position: "right" });
    for (const [optionPath, value] of [["align", "left"], ["titlePosition", "left"]]) {
      if (family === "gradient" && optionPath === "titlePosition") continue;
      let use;
      assert.throws(() => legend.editLegend({ [optionPath]: value }), error => {
        const details = getErrorDetails(error);
        assert.deepEqual([details.code, details.reason, details.optionPath, details.use],
          ["invalid-value", "fixed-placement", optionPath, "editLegend"], `${family} ${optionPath}`);
        use = /editLegend\((\{.*\})\)\.$/.exec(error.message)[1];
        return true;
      });
      // The call the message names is accepted as written.
      const options = { position: "bottom", [optionPath]: value };
      assert.equal(use, `{ position: "bottom", ${optionPath}: "${value}" }`);
      assert.equal(config(legend.editLegend(options))[optionPath], value, `${family} ${optionPath}`);
    }
  }
});
