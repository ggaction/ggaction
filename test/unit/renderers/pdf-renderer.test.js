import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inflateSync } from "node:zlib";

import { chart, hconcat } from "../../../src/index.js";
import { renderToPDF, renderToPDFBuffer } from "../../../src/renderers/pdf.js";

function completeGraphicSpec() {
  return {
    objects: {
      canvas: {
        type: "canvas",
        properties: {
          width: 160,
          height: 120,
          background: "white"
        },
        children: ["plot", "panel"]
      },
      plot: {
        type: "collection",
        items: [
          {
            id: "plot:rect",
            type: "rect",
            properties: {
              x: 10,
              y: 12,
              width: 60,
              height: 36,
              fill: {
                type: "linear-gradient",
                from: { x: 0, y: 0.5 },
                to: { x: 1, y: 0.5 },
                stops: [
                  { offset: 0, color: "rgba(10, 20, 30, 0)" },
                  { offset: 1, color: "#123456" }
                ]
              },
              stroke: "#222222",
              strokeWidth: 1,
              opacity: 0.75
            }
          },
          {
            id: "plot:circle",
            type: "circle",
            properties: {
              x: 30,
              y: 40,
              radius: 5,
              fill: "orange"
            }
          },
          {
            id: "plot:line",
            type: "line",
            properties: {
              x1: 5,
              y1: 70,
              x2: 90,
              y2: 70,
              stroke: "purple",
              strokeWidth: 3,
              strokeDash: [4, 2]
            }
          },
          {
            id: "plot:path",
            type: "path",
            properties: {
              commands: [
                { op: "M", x: 80, y: 20 },
                { op: "C", x1: 90, y1: 10, x2: 100, y2: 30, x: 110, y: 20 },
                { op: "L", x: 110, y: 50 },
                { op: "Z" }
              ],
              fill: "#abcdef",
              stroke: "#123456",
              strokeWidth: 1
            }
          },
          {
            id: "plot:text",
            type: "text",
            properties: {
              x: 80,
              y: 90,
              text: "Selectable chart text",
              fill: "#111111",
              fontFamily: "Arial",
              fontSize: 12,
              fontWeight: 600,
              textAlign: "center",
              textBaseline: "middle",
              rotation: Math.PI / 4
            }
          }
        ]
      },
      panel: {
        type: "canvas",
        properties: {
          x: 120,
          y: 70,
          width: 30,
          height: 30,
          background: "#f8fafc"
        },
        children: ["panelPoint"]
      },
      panelPoint: {
        type: "circle",
        properties: {
          x: 15,
          y: 15,
          radius: 4,
          fill: "red"
        }
      }
    },
    order: ["canvas"]
  };
}

function decodedPDFStreams(buffer) {
  const source = buffer.toString("latin1");
  const decoded = [];
  for (const match of source.matchAll(
    /stream\r?\n([\s\S]*?)\r?\nendstream/g
  )) {
    const raw = Buffer.from(match[1], "latin1");
    try {
      decoded.push(inflateSync(raw).toString("latin1"));
    } catch {
      decoded.push(raw.toString("latin1"));
    }
  }
  return decoded.join("\n");
}

test("writes one logical-size vector PDF page with metadata and text", async t => {
  const directory = await mkdtemp(join(tmpdir(), "ggaction-pdf-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "nested", "chart.pdf");
  const metadata = {
    title: "Vector chart",
    author: "ggaction",
    subject: "PDF renderer",
    keywords: ["vector", "chart"]
  };

  const result = await renderToPDF(
    { graphicSpec: completeGraphicSpec() },
    { output, metadata }
  );
  const buffer = await readFile(output);
  const source = buffer.toString("latin1");
  const content = decodedPDFStreams(buffer);

  assert.deepEqual(result, {
    output,
    width: 160,
    height: 120,
    pages: 1,
    bytes: buffer.length
  });
  assert.equal(Object.isFrozen(result), true);
  assert.deepEqual(metadata, {
    title: "Vector chart",
    author: "ggaction",
    subject: "PDF renderer",
    keywords: ["vector", "chart"]
  });
  assert.match(source, /^%PDF-/);
  assert.match(source, /\/MediaBox \[0 0 160 120\]/);
  assert.match(source, /\/Title \(Vector chart\)/);
  assert.match(source, /\/Author \(ggaction\)/);
  assert.match(source, /\/Subject \(PDF renderer\)/);
  assert.match(source, /\/Keywords \(vector, chart\)/);
  assert.doesNotMatch(source, /\/Subtype\s*\/Image/);
  assert.match(content, /\bBT\b/);
  assert.match(content, /\bT[Jj]\b/);
  assert.match(content, /\bm\b/);
  assert.match(content, /\bl\b/);
  assert.match(content, /\bc\b/);
});

test("writes explicit and reset stroke details through shared Canvas drawers", async t => {
  const directory = await mkdtemp(join(tmpdir(), "ggaction-pdf-stroke-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "stroke-details.pdf");
  const explicit = Object.freeze({
    lineCap: "round",
    lineJoin: "bevel",
    miterLimit: 3
  });
  const stroke = Object.freeze({ stroke: "black", strokeWidth: 4 });
  const graphicSpec = {
    objects: {
      canvas: {
        type: "canvas",
        properties: { width: 120, height: 120 },
        children: ["shapes"]
      },
      shapes: {
        type: "collection",
        items: [
          {
            id: "shapes:rect-explicit",
            type: "rect",
            properties: {
              x: 10, y: 10, width: 20, height: 10, fill: "white", ...stroke, ...explicit
            }
          },
          {
            id: "shapes:rect-default",
            type: "rect",
            properties: { x: 40, y: 10, width: 20, height: 10, fill: "white", ...stroke }
          },
          {
            id: "shapes:circle-explicit",
            type: "circle",
            properties: { x: 20, y: 40, radius: 5, fill: "white", ...stroke, ...explicit }
          },
          {
            id: "shapes:circle-default",
            type: "circle",
            properties: { x: 50, y: 40, radius: 5, fill: "white", ...stroke }
          },
          {
            id: "shapes:line-explicit",
            type: "line",
            properties: { x1: 10, y1: 65, x2: 30, y2: 65, ...stroke, ...explicit }
          },
          {
            id: "shapes:line-default",
            type: "line",
            properties: { x1: 40, y1: 65, x2: 60, y2: 65, ...stroke }
          },
          {
            id: "shapes:path-explicit",
            type: "path",
            properties: {
              commands: [{ op: "M", x: 10, y: 90 }, { op: "L", x: 30, y: 90 }],
              ...stroke,
              ...explicit
            }
          },
          {
            id: "shapes:path-default",
            type: "path",
            properties: {
              commands: [{ op: "M", x: 40, y: 90 }, { op: "L", x: 60, y: 90 }],
              ...stroke
            }
          }
        ]
      }
    },
    order: ["canvas"]
  };

  await renderToPDF({ graphicSpec }, { output });
  const buffer = await readFile(output);
  const source = buffer.toString("latin1");
  const content = decodedPDFStreams(buffer);

  assert.match(source, /\/LC 1\s+\/LJ 2\s+\/LW 4\s+\/ML 3/);
  assert.match(source, /\/LC 0\s+\/LJ 0\s+\/LW 4\s+\/ML 10/);
  const resources = [...source.matchAll(
    /(\d+) 0 obj\s*<<([\s\S]*?)>>\s*endobj/g
  )];
  const resourceFor = pattern => {
    const objectNumber = resources.find(([, , body]) => pattern.test(body))?.[1];
    return objectNumber === undefined
      ? undefined
      : source.match(new RegExp(`(/G\\d+)\\s+${objectNumber} 0 R`))?.[1];
  };
  const explicitResource = resourceFor(
    /\/LC 1\s+\/LJ 2\s+\/LW 4\s+\/ML 3/
  );
  const defaultResource = resourceFor(
    /\/LC 0\s+\/LJ 0\s+\/LW 4\s+\/ML 10/
  );
  assert.ok(explicitResource);
  assert.ok(defaultResource);
  assert.equal(content.split(`${explicitResource} gs`).length - 1, 4);
  assert.equal(content.split(`${defaultResource} gs`).length - 1, 4);
});

test("preserves hconcat text translations when child margins differ", async t => {
  const directory = await mkdtemp(join(tmpdir(), "ggaction-pdf-concat-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "comparison.pdf");
  const panel = (title, left) => chart()
    .createCanvas({
      width: 240,
      height: 160,
      margin: { top: 58, right: 16, bottom: 24, left },
      background: "white"
    })
    .createTitle({ text: title, position: "top", align: "left", gap: 0 });
  const comparison = hconcat({
    id: "comparison",
    programs: [
      { id: "left", program: panel("Left panel", 50) },
      { id: "right", program: panel("Right panel", 10) }
    ],
    gap: 20,
    align: "start",
    padding: 0
  });

  await renderToPDF(comparison, { output });
  const content = decodedPDFStreams(await readFile(output));

  assert.match(content, /1 0 0 1 50 27 cm[\s\S]*?\bBT\b/);
  assert.match(content, /1 0 0 1 270 27 cm[\s\S]*?\bBT\b/);
  assert.doesNotMatch(content, /1 0 0 1 10 27 cm[\s\S]*?\bBT\b/);
});

test("rejects invalid options and metadata before writing output", async t => {
  const directory = await mkdtemp(join(tmpdir(), "ggaction-pdf-invalid-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "chart.pdf");
  const program = { graphicSpec: completeGraphicSpec() };

  await assert.rejects(
    renderToPDF(program, null),
    /options must be a plain object/
  );
  await assert.rejects(
    renderToPDF(program, { output, pixelRatio: 2 }),
    /does not support option "pixelRatio"/
  );
  await assert.rejects(
    renderToPDF(program, {
      output,
      metadata: { title: "" }
    }),
    /title must be a non-empty string/
  );
  await assert.rejects(
    renderToPDF(program, {
      output,
      metadata: { keywords: ["vector", ""] }
    }),
    /keywords must be an array of non-empty strings/
  );

  await writeFile(output, "existing");
  const malformed = completeGraphicSpec();
  malformed.objects.plot.items.push({
    id: "plot:image",
    type: "image",
    properties: {}
  });
  await assert.rejects(
    renderToPDF({ graphicSpec: malformed }, { output }),
    /native geometry must be finite/
  );
  assert.equal(await readFile(output, "utf8"), "existing");

  // A fractional Canvas is drawn on the next whole page (see
  // pdf-fractional-canvas.test.js); only a size no page can hold is refused.
  for (const width of [16777216.5, Number.MAX_VALUE]) {
    const unrepresentable = completeGraphicSpec();
    unrepresentable.objects.canvas.properties.width = width;
    await assert.rejects(
      renderToPDF({ graphicSpec: unrepresentable }, { output }),
      /page dimensions must be positive and no larger than 16777216/
    );
    assert.equal(await readFile(output, "utf8"), "existing");
  }
});

test("rejects unsafe native geometry before replacing PDF output", async t => {
  const directory = await mkdtemp(join(tmpdir(), "ggaction-pdf-native-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "chart.pdf");
  await writeFile(output, "existing");
  const graphicSpec = completeGraphicSpec();
  graphicSpec.objects.plot.items.find(
    item => item.type === "circle"
  ).properties.radius = 16_777_217;

  await assert.rejects(
    renderToPDF({ graphicSpec }, { output }),
    /Canvas native geometry.*16777216/
  );
  assert.equal(await readFile(output, "utf8"), "existing");
});


test("PDF memory output preserves vector content, metadata, and preflight errors", async () => {
  const graphicSpec = completeGraphicSpec();
  const result = await renderToPDFBuffer({ graphicSpec }, { metadata: { title: "Memory chart" } });
  assert.equal(result.buffer instanceof Uint8Array, true);
  assert.equal(result.bytes, result.buffer.length);
  assert.equal(result.pages, 1);
  assert.equal(result.width, 160);
  assert.equal(result.height, 120);
  assert.equal(Object.isFrozen(result), true);
  assert.match(Buffer.from(result.buffer).toString("latin1"), /^%PDF-/);
  await assert.rejects(renderToPDFBuffer({ graphicSpec }, { output: "unused" }), /does not support option/);
  await assert.rejects(renderToPDFBuffer({ graphicSpec }, { metadata: { title: 1 } }), /non-empty string/);
  const fractional = await renderToPDFBuffer(chart().createCanvas({ width: 10.5, height: 10, margin: 0 }));
  assert.deepEqual([fractional.width, fractional.height], [11, 10]);
});
