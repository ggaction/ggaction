import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { getErrorDetails } from "../../../src/diagnostics.js";

const rows = [{ c: "Wholesale Widgets", v: 3 }, { c: "Mail", v: 5 }];
const strict = () => chart().createCanvas({ layout: "strict", width: 400, height: 300, margin: { top: 20, right: 20, bottom: 40, left: 60 } });
const texts = ["Wholesale Widgets", "Mail", "0", "1", "2", "3", "4", "5", "c", "v"];
const styles = [{ fontSize: 11, fontWeight: 400 }, { fontSize: 12, fontWeight: 400 }, { fontSize: 12, fontWeight: 600 }, { fontSize: 13, fontWeight: 600 }];
const profile = { schemaVersion: 1, id: "host", measurements: texts.flatMap(text => styles.map(style =>
  ({ text, width: text.length * 2, fontFamily: "sans-serif", ...style }))) };

test("a strict layout refuses on estimated widths only saying so, and measures with prepared metrics", () => {
  assert.throws(() => strict().createData({ values: rows }).createBarPlot({ x: "v", y: "c" }), error => {
    assert.equal(getErrorDetails(error).reason, "canvas-overflow");
    assert.match(error.message, /Text widths here are estimated: .* applyTextMetrics\(\{ profile \}\) measures them exactly\./);
    return true;
  });
  // The same chart, with the widths measured, fits as written.
  const measured = strict().applyTextMetrics({ profile }).createData({ values: rows }).createBarPlot({ x: "v", y: "c" });
  assert.deepEqual(measured.materializationConfigs.canvas.margin, { top: 20, right: 20, bottom: 40, left: 60 });
  // A refusal on height, which the font size decides, does not blame the estimate.
  assert.throws(() => chart().createCanvas({ layout: "strict", width: 300, height: 200, margin: 2 })
    .createTitle({ text: "Revenue", titleStyle: { fontSize: 20 } }), error => {
    assert.doesNotMatch(error.message, /estimated/);
    return true;
  });
});
