import { testOutputURL } from "../../../../support/test-output.js";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createInspectionChart } from "../../../../../examples/inspect-chart/program.js";
import { createInteractionSession } from "../../../../../src/interaction.js";
import { render } from "../../../../../src/index.js";
import { renderToSVG } from "../../../../../src/renderers/svg.js";
import { renderToPNGBuffer } from "../../../../../src/renderers/png.js";
import { renderToPDFBuffer } from "../../../../../src/renderers/pdf.js";
import { serializeGraphic, deserializeGraphic } from "../../../../../src/persistence.js";
import { ensureVariantMetadata } from "../../../../support/artifact-metadata.js";

import { createSelectionPreviewPrimitive } from "./primitive.program.js";
import { previewVariant } from "./manifest.js";
const output = testOutputURL(`charts/${previewVariant.capability}/${previewVariant.chart}`);
// Each variant owns one canonical metadata file under its own directory.
const variantMetadata = variant => ensureVariantMetadata({ scope: "charts", capability: variant.capability, chart: variant.chart,
  variant: variant.variant, kind: "user-facing", title: variant.title, userFacingCallChain: variant.publicCalls.join("\n") });
async function pixels(buffer) {
  const image = await loadImage(buffer), canvas = createCanvas(image.width, image.height);
  canvas.getContext("2d").drawImage(image, 0, 0); return canvas.getContext("2d").getImageData(0, 0, image.width, image.height).data;
}
test("selection preview and explicit primitive overlay retain exact Canvas, SVG, PNG and PDF output", async () => {
  const p = createInspectionChart().selectMarks({ id: "picked", target: "observations", items: [] })
    .highlightMarks({ selection: "picked", color: "red", bringToFront: false, dimOthers: false });
  const session = createInteractionSession({ program: p, bindings: [{ type: "brush", target: "observations", selection: "picked" }] });
  const listeners = new Map(), captures = new Set(); let pending;
  const host = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 300 }),
    addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type),
    setPointerCapture: id => captures.add(id), releasePointerCapture: id => captures.delete(id), hasPointerCapture: id => captures.has(id),
    requestAnimationFrame: fn => { pending = fn; return 1; }, cancelAnimationFrame: () => { pending = undefined; } };
  session.mount(host);
  listeners.get("pointerdown")({ pointerId: 1, pointerType: "mouse", clientX: 100, clientY: 120 });
  listeners.get("pointermove")({ pointerId: 1, pointerType: "mouse", clientX: 200, clientY: 230 }); pending();
  const actual = session.getState().previewProgram;
  const primitive = createSelectionPreviewPrimitive(p);
  assert.deepEqual(actual.graphicSpec, primitive.graphicSpec);
  const a = createCanvas(1, 1), b = createCanvas(1, 1); render(actual, a.getContext("2d")); render(primitive, b.getContext("2d"));
  assert.deepEqual(await a.encode("png"), await b.encode("png")); assert.equal(renderToSVG(actual), renderToSVG(primitive));
  // The metadata lives with the kept artifacts; this process writes its files under its own folder.
  const brush = new URL(`${previewVariant.variant}/`, output); await mkdir(brush, { recursive: true }); await variantMetadata(previewVariant);
  const png = (await renderToPNGBuffer(actual)).buffer, reference = (await renderToPNGBuffer(primitive)).buffer;
  assert.deepEqual(await pixels(png), await pixels(reference));
  assert.deepEqual((await renderToPNGBuffer(deserializeGraphic(serializeGraphic(actual)))).buffer, png);
  const data = await pixels(png), i = (150 * 420 + 150) * 4;
  assert.ok(data[i + 2] > data[i] && data[i] < 255, "Literal interior overlay sample contains blue ink");
  for (const [name, value] of [["public", actual], ["primitive", primitive]]) {
    await writeFile(new URL(`${name}.png`, brush), (await renderToPNGBuffer(value)).buffer);
    await writeFile(new URL(`${name}.pdf`, brush), (await renderToPDFBuffer(value)).buffer);
    execFileSync("pdftoppm", ["-r", "72", "-singlefile", "-png", fileURLToPath(new URL(`${name}.pdf`, brush)), fileURLToPath(new URL(`${name}-pdf`, brush))], { stdio: "pipe" });
  }
  assert.deepEqual(await pixels(await readFile(new URL("public-pdf.png", brush))), await pixels(await readFile(new URL("primitive-pdf.png", brush))));
  session.destroy(); assert.equal(session.getState().program, p); assert.equal(session.getState().previewProgram, null);
});

test("angular sector preview preserves exact primitive pixels across four renderers and offline codec", async () => {
  const { createAngularSelectionChart } = await import("../../../../../examples/polar-points/program.js");
  const { createAngularPreviewPrimitive } = await import("./primitive.program.js"), { angularPreviewVariant: variant } = await import("./manifest.js");
  const p = createAngularSelectionChart(variant.rows), session = createInteractionSession({ program: p, bindings: [{ type: "brush", axis: "theta", target: "points", selection: "picked" }] });
  const listeners = new Map(), captures = new Set(); let pending;
  const host = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
    addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type),
    setPointerCapture: id => captures.add(id), releasePointerCapture: id => captures.delete(id), hasPointerCapture: id => captures.has(id),
    requestAnimationFrame: fn => { pending = fn; return 1; }, cancelAnimationFrame: () => { pending = undefined; } };
  session.mount(host); listeners.get("pointerdown")({ pointerId: 1, pointerType: "mouse", clientX: 100, clientY: 20 });
  listeners.get("pointermove")({ pointerId: 1, pointerType: "mouse", clientX: 180, clientY: 100 }); pending();
  const actual = session.getState().previewProgram, primitive = createAngularPreviewPrimitive(p);
  assert.deepEqual(actual.graphicSpec, primitive.graphicSpec);
  const a = createCanvas(1, 1), b = createCanvas(1, 1); render(actual, a.getContext("2d")); render(primitive, b.getContext("2d"));
  assert.deepEqual(await a.encode("png"), await b.encode("png")); assert.equal(renderToSVG(actual), renderToSVG(primitive));
  const png = (await renderToPNGBuffer(actual)).buffer;
  assert.deepEqual(png, (await renderToPNGBuffer(primitive)).buffer);
  assert.deepEqual((await renderToPNGBuffer(deserializeGraphic(serializeGraphic(actual)))).buffer, png);
  const data = await pixels(png), inside = (40 * 200 + 125) * 4, outside = (140 * 200 + 150) * 4;
  assert.ok(data[inside + 2] > data[inside] && data[inside] < 255, "Upper-right sector has blue interior ink");
  assert.deepEqual([...data.slice(outside, outside + 4)], [255, 255, 255, 255]);
  const directory = new URL(`${variant.variant}/`, output); await mkdir(directory, { recursive: true }); await variantMetadata(variant);
  for (const [name, value] of [["public", actual], ["primitive", primitive]]) {
    await writeFile(new URL(`${name}.png`, directory), (await renderToPNGBuffer(value)).buffer);
    await writeFile(new URL(`${name}.pdf`, directory), (await renderToPDFBuffer(value)).buffer);
    execFileSync("pdftoppm", ["-r", "72", "-singlefile", "-png", fileURLToPath(new URL(`${name}.pdf`, directory)), fileURLToPath(new URL(`${name}-pdf`, directory))], { stdio: "pipe" });
  }
  assert.deepEqual(await pixels(await readFile(new URL("public-pdf.png", directory))), await pixels(await readFile(new URL("primitive-pdf.png", directory))));
  session.destroy(); assert.equal(session.getState().program, p);
});
