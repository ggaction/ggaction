import assert from "node:assert/strict";
import test from "node:test";

import { chart as basicChart } from "ggaction/basic";
import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";
import { hasAction } from "../../../../src/core/programActions.js";

// chart(program) from the full entry continues a ggaction/basic program with
// every action: the same state, trace and history, now with the full methods.

const rows = [{ c: "a", v: 3 }, { c: "b", v: 5 }, { c: "c", v: 4 }];
const basic = () => basicChart().createCanvas({ width: 400, height: 300 }).createData({ id: "d", values: rows })
  .createBarPlot({ id: "bars", x: "c", y: "v" });

test("chart(program) continues a Basic program in the full entry with the same state", () => {
  const program = basic();
  const full = chart(program);
  assert.equal(hasAction(program, "editPlot"), false);
  assert.equal(typeof full.editPlot, "function");
  assert.deepEqual(full.semanticSpec, program.semanticSpec);
  assert.deepEqual(full.trace, program.trace);
  assert.equal(renderToSVG(full), renderToSVG(program));
  assert.equal(chart(full), full);
  const titled = full.createTitle({ text: "Sales" });
  assert.match(renderToSVG(titled), /Sales/);
  assert.equal(full.editPlot({ target: "bars", x: "v", y: "c" }).semanticSpec.layers[0].mark.type, "bar");
});

test("chart(value) with something other than a program says how to start one", () => {
  assert.throws(() => chart({ semanticSpec: {} }), error =>
    getErrorDetails(error).code === "invalid-value" && /chart\(\)/.test(error.message));
});
