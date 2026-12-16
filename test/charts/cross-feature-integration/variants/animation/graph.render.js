import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { renderToPNGBuffer } from "../../../../../src/renderers/png.js";
import { renderToPDFBuffer } from "../../../../../src/renderers/pdf.js";
import { renderToSVG } from "../../../../../src/renderers/svgSerialization.js";
import { sampleTransition } from "../../../../../src/animation/sample.js";
import { animationGraphFrame } from "../../../../support/animation-graph-frame.js";
import { testOutputURL } from "../../../../support/test-output.js";

for(const routed of [false,true])for(const rebased of [false,true])test(`renderer-ready ${rebased?"rebased":"initial"} ${routed?"routed":"native"} graph frames preserve endpoints and current node anchors`, async () => {
  const directory = testOutputURL(`png/charts/cross-feature-integration/animation/graph-${routed?"routed":"native"}/${rebased?"rebased":"native"}`);
  await mkdir(directory, { recursive: true });
  const { from, to, plan, frame, checks } = animationGraphFrame(rebased,routed);
  const png = await renderToPNGBuffer(frame), pdf = await renderToPDFBuffer(frame);
  await writeFile(new URL("graph-middle.png", directory), png.buffer);
  await writeFile(new URL("graph-middle.pdf", directory), pdf.buffer);
  await writeFile(new URL("graph-middle.svg", directory), renderToSVG(frame));
  const output = fileURLToPath(new URL("graph-middle", directory));
  execFileSync("pdftoppm", ["-r", "72", "-singlefile", "-png", `${output}.pdf`, `${output}-pdf`], { stdio: "pipe" });
  const samples = [];
  for (const bytes of [png.buffer, await readFile(`${output}-pdf.png`)]) {
    const image = await loadImage(bytes), canvas = createCanvas(300, 200), context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    samples.push(checks.map(({ point: [x, y], rgba }) => {
      const actual = [...context.getImageData(x, y, 1, 1).data];
      assert.deepEqual(actual, rgba);return actual;
    }));
  }
  for (const [time, native] of [[0, from], [100, to]]) {
    const actual = await renderToPNGBuffer(sampleTransition(plan, time)), expected = await renderToPNGBuffer(native);
    assert.deepEqual(actual.buffer, expected.buffer);
  }
  assert.doesNotMatch(pdf.buffer.toString("latin1"), /\/Subtype\s*\/Image\b/);
  await writeFile(new URL("graph-middle.json", directory), JSON.stringify({ samples }, null, 2));
});
