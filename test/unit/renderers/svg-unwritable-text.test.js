import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { renderToSVG } from "../../../src/renderers/svg.js";

test("text XML cannot carry is drawn with the replacement character instead of stopping the drawing", () => {
  const values = [{ name: "A\u0001", value: 1 }, { name: "B\uD800", value: 2 }, { name: "C<&>￾", value: 3 }];
  const svg = renderToSVG(chart().createCanvas().createData({ values }).createBarPlot({ x: "name", y: "value" })
    .createTitle({ text: "Bell\u0007 & tab\tkept" }));
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF￾￿]/u.test(svg));
  for (const text of ["A�", "B�", "C&lt;&amp;&gt;�", "Bell� &amp; tab\tkept"]) {
    assert.ok(svg.includes(`>${text}<`), JSON.stringify(text));
  }
});
