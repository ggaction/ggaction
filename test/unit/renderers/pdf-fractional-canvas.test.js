import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../src/index.js";
import { getErrorDetails } from "../../../src/diagnostics.js";
import { renderToPDFBuffer } from "../../../src/renderers/pdf.js";

const bars = canvas => chart().createCanvas(canvas).createData({ id: "d", values: [{ c: "a", v: 1 }, { c: "b", v: 2 }] })
  .createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });

test("a Canvas of a fractional size is drawn on the smallest whole PDF page that holds it", async () => {
  for (const [width, height, page] of [[640.5, 400, [641, 400]], [640, 400, [640, 400]], [300.25, 200.75, [301, 201]]]) {
    const rendered = await renderToPDFBuffer(bars({ width, height }));
    assert.deepEqual([rendered.width, rendered.height, rendered.pages], [...page, 1]);
    assert.equal(rendered.buffer.subarray(0, 5).toString(), "%PDF-");
  }
});

test("a page no PDF can hold is refused with the size and the call that changes it", async () => {
  const huge = bars({ width: 640, height: 400 });
  const spec = { ...huge.graphicSpec, objects: { ...huge.graphicSpec.objects,
    canvas: { ...huge.graphicSpec.objects.canvas, properties: { ...huge.graphicSpec.objects.canvas.properties, width: 20000000.5 } } } };
  await assert.rejects(renderToPDFBuffer(new huge.constructor({ ...huge, graphicSpec: spec })), error => {
    const details = getErrorDetails(error);
    assert.match(error.message, /^PDF page dimensions must be positive and no larger than \d+; the Canvas is 20000000\.5×400/);
    assert.deepEqual([details.code, details.reason, details.use], ["invalid-value", "page-size", "editCanvas"]);
    return true;
  });
});
