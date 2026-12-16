import { readPreparedImages } from "./imageRendering.js";
import { readPreparedShadows } from "./shadowState.js";
import { readPreparedFonts } from "./fontRendering.js";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { loadNativeBackend, nativeFontResolver, prepareNativeImages, prepareNativeFonts, prepareNativeShadows } from "./nativeBackend.js";

import {
  drawResolvedGraphicSpec,
  requireProgramGraphicSpec,
  resolveGraphicRenderTarget
} from "./canvas/index.js";
import { preflightCanvasGraphicSpec } from "./canvas/native.js";
import { validateRendererOptions } from "./options.js";
import { annotateError } from "../core/diagnostics.js";

const PDF_OPTIONS = new Set(["output", "metadata"]);
const BUFFER_OPTIONS = new Set(["metadata"]);
const PDF_METADATA = new Set([
  "title",
  "author",
  "subject",
  "keywords"
]);
const MAX_PDF_DIMENSION = 16_777_216;

function requireMetadata(metadata) {
  if (metadata === undefined) return undefined;
  validateRendererOptions(metadata, PDF_METADATA, "renderToPDF metadata");

  const resolved = {};
  for (const key of ["title", "author", "subject"]) {
    const value = metadata[key];
    if (
      value !== undefined &&
      (typeof value !== "string" || value.length === 0)
    ) {
      throw new TypeError(
        `renderToPDF metadata ${key} must be a non-empty string.`
      );
    }
    if (value !== undefined) resolved[key] = value;
  }

  if (metadata.keywords !== undefined) {
    if (
      !Array.isArray(metadata.keywords) ||
      !metadata.keywords.every(keyword =>
        typeof keyword === "string" && keyword.length > 0
      )
    ) {
      throw new TypeError(
        "renderToPDF metadata keywords must be an array of non-empty strings."
      );
    }
    resolved.keywords = metadata.keywords.join(", ");
  }

  return resolved;
}

// A page is whole points. A Canvas of a fractional size is drawn on the
// smallest whole page that holds it, as the raster renderers draw it on whole
// pixels; nothing of it is cut and nothing in it moves.
function resolvePDFPage(target) {
  const page = { width: Math.ceil(target.width), height: Math.ceil(target.height) };
  if (![target.width, target.height].every(value => Number.isFinite(value) && value > 0) ||
      ![page.width, page.height].every(value => Number.isSafeInteger(value) && value <= MAX_PDF_DIMENSION)) {
    throw annotateError(new RangeError(
      `PDF page dimensions must be positive and no larger than ${MAX_PDF_DIMENSION}; the Canvas is ${target.width}×${target.height}. ` +
      "Use editCanvas({ width, height }) for a size a page can hold."
    ), { code: "invalid-value", reason: "page-size", use: "editCanvas", limit: MAX_PDF_DIMENSION });
  }
  return page;
}

export async function renderToPDFBuffer(program, options = {}) {
  validateRendererOptions(options, BUFFER_OPTIONS, "renderToPDFBuffer options");
  const metadata = requireMetadata(options.metadata);
  const graphicSpec = requireProgramGraphicSpec(program);
  const target = resolveGraphicRenderTarget(graphicSpec);
  const page = resolvePDFPage(target);
  preflightCanvasGraphicSpec(target);
  const { PDFDocument, createCanvas, GlobalFonts, loadImage } = await loadNativeBackend();
  const images = readPreparedImages(graphicSpec, await prepareNativeImages(program, loadImage));
  const fonts = await prepareNativeFonts(program, GlobalFonts);
  const document = new PDFDocument(metadata);
  let buffer, shadows;
  try {
    shadows = await prepareNativeShadows(program, { createCanvas, loadImage, fonts });
    const context = document.beginPage(page.width, page.height);
    drawResolvedGraphicSpec(target, context, {createCanvas, images, shadows: readPreparedShadows(graphicSpec, shadows, 1), fontAliases: readPreparedFonts(graphicSpec, fonts), resolveFontFamily: nativeFontResolver(GlobalFonts)});
    document.endPage();
    buffer = document.close();
  } finally { shadows?.dispose(); fonts.dispose(); }
  return Object.freeze({
    buffer, width: page.width, height: page.height, pages: 1, bytes: buffer.length
  });
}

export async function renderToPDF(program, options = {}) {
  validateRendererOptions(options, PDF_OPTIONS, "renderToPDF options");
  if (typeof options.output !== "string" || options.output.length === 0) {
    throw new TypeError("renderToPDF requires a non-empty output path.");
  }
  const { buffer, ...result } = await renderToPDFBuffer(program, { metadata: options.metadata });
  const output = resolve(options.output);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, buffer);
  return Object.freeze({ output, ...result });
}
