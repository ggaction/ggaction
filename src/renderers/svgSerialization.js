import { equalMeaning } from "../core/programMeaning.js";
import { visitGraphicSources } from "../grammar/schemas/graphicSources.js";
import { isBatchGraphicType } from "../grammar/schemas/batchGraphic.js";
import { resolvePrimitiveOccupiedBounds } from "../grammar/schemas/graphicBounds.js";
import { graphicClipBounds, intersectClipBounds } from "../grammar/schemas/graphicClip.js";
import { MAX_BLEND_ITEM_PIXELS, MAX_BLEND_SCENE_PIXELS, MAX_BLEND_PIXEL_WORK } from "../grammar/weightedBlend.js";
import { readPreparedShadows } from "./shadowState.js";
import { readBlendMode } from "../grammar/compositing.js";
import { patternFillGeometry, validatePatternWork } from "../grammar/patterns.js";
import { paintColorCSS } from "../grammar/color.js";
import { collectTransitionGraphics } from "./transitionScene.js";
import { isOwned } from "../core/immutable.js";
import { validateGraphicClip, translateGraphicClip } from "../grammar/schemas/graphicClip.js";
import {
  requireSingleOrderedGraphicByType,
  walkGraphicTreeEvents
} from "../grammar/schemas/graphicTree.js";
import {
  validateConcreteGraphicProperties,
  validateConcreteGraphicValue
} from "../grammar/schemas/concreteGraphic.js";
import { resolvePathCommandBounds } from
  "../grammar/schemas/graphicBounds.js";
import {
  isLinearGradientPaint,
  resolveLinearGradientCoordinates,
  validateConcreteFillPaint, isPatternPaint, isRadialGradientPaint
} from "../grammar/paint.js";
import {
  requireFiniteProperty,
  requirePathCommands,
  requireStringProperty
} from "./canvas/validation.js";
import { normalizeRendererFontWeight } from "./text.js";
import { validateRendererOptions } from "./options.js";
import { isBlendMode } from "../grammar/compositing.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const SVG_OPTIONS = new Set(["title", "description", "resourceNamespace", "shadows"]);
const RESOURCE_NAMESPACE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const TEXT_ANCHORS = Object.freeze({
  left: "start",
  start: "start",
  center: "middle",
  right: "end",
  end: "end"
});
const DOMINANT_BASELINES = Object.freeze({
  top: "text-before-edge",
  hanging: "hanging",
  middle: "middle",
  alphabetic: "alphabetic",
  ideographic: "ideographic",
  bottom: "text-after-edge"
});

const namespaceByGraphic = new WeakMap();

function resourceNamespace(graphicSpec) {
  const cached = namespaceByGraphic.get(graphicSpec);
  if (cached !== undefined) return cached;
  const serialized = JSON.stringify(graphicSpec);
  // FNV-1a 64, represented as two uint32 lanes. Products stay below 2^53;
  // retain the exact namespace without allocating BigInts per code unit.
  let high = 0xcbf29ce4, low = 0x84222325;
  for (let index = 0; index < serialized.length; index += 1) {
    low = (low ^ serialized.charCodeAt(index)) >>> 0;
    const product = low * 0x1b3;
    high = (Math.imul(high, 0x1b3) + Math.imul(low, 0x100) +
      Math.floor(product / 0x100000000)) >>> 0;
    low = product >>> 0;
  }
  const namespace = ((BigInt(high) << 32n) | BigInt(low)).toString(36);
  if (isOwned(graphicSpec)) namespaceByGraphic.set(graphicSpec, namespace);
  return namespace;
}

// XML 1.0 cannot carry these characters, escaped or not. Each is written as
// U+FFFD, the replacement character, so text that data holds never stops the
// drawing.
const UNWRITABLE = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

function escapeText(value) {
  return value
    .replace(UNWRITABLE, "\uFFFD")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttribute(value) {
  return escapeText(String(value))
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&apos;");
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    throw new TypeError("SVG renderer requires finite numeric output.");
  }
  return Object.is(value, -0) ? "0" : String(value);
}

function attributes(entries) {
  return entries
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}="${escapeAttribute(value)}"`)
    .join(" ");
}

function element(name, entries, content) {
  const serialized = attributes(entries);
  const opening = serialized.length === 0 ? `<${name}` : `<${name} ${serialized}`;
  if (content === undefined) return `${opening}/>`;
  return `${opening}>${content}</${name}>`;
}

function requireOpacity(properties, graphicId) {
  const opacity = properties.opacity ?? 1;
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
    throw new Error(`Graphic "${graphicId}" requires opacity from 0 to 1.`);
  }
  return opacity;
}

function requireStrokeDash(properties, graphicId) {
  const strokeDash = properties.strokeDash ?? [];
  if (
    !Array.isArray(strokeDash) ||
    !strokeDash.every(value => Number.isFinite(value) && value >= 0)
  ) {
    throw new Error(
      `Graphic "${graphicId}" requires a non-negative finite strokeDash array.`
    );
  }
  return strokeDash;
}

function outlineAttributes(properties) {
  const outline = properties.outline;
  if (outline === undefined) return [];
  return [["stroke", paintColorCSS(outline.color)], ["stroke-width", formatNumber(outline.width)],
    ["paint-order", "stroke fill"],
    ...strokeDetailAttributes({ ...properties, stroke: outline.color }, outline.width)];
}

function strokeAttributes(properties, strokeWidth) {
  return properties.outline === undefined
    ? [["stroke", properties.stroke], ["stroke-width", strokeWidth === undefined ? undefined : formatNumber(strokeWidth)],
        ...strokeDetailAttributes(properties, strokeWidth)]
    : outlineAttributes(properties);
}

function strokeDetailAttributes(properties, strokeWidth) {
  if (typeof properties.stroke !== "string" || !(strokeWidth > 0)) return [];
  return [
    ["stroke-linecap", Object.hasOwn(properties, "lineCap")
      ? properties.lineCap
      : undefined],
    ["stroke-linejoin", Object.hasOwn(properties, "lineJoin")
      ? properties.lineJoin
      : undefined],
    ["stroke-miterlimit", Object.hasOwn(properties, "miterLimit")
      ? formatNumber(properties.miterLimit)
      : undefined]
  ];
}

function requireCanvasGeometry(id, canvas, { nested }) {
  const properties = canvas.properties ?? {};
  const width = requireFiniteProperty(properties, "width", id);
  const height = requireFiniteProperty(properties, "height", id);
  if (width < 0 || height < 0) {
    const label = nested ? `Nested Canvas "${id}"` : "Canvas";
    throw new Error(`${label} width and height must not be negative.`);
  }
  return {
    ...(nested ? {
      x: requireFiniteProperty(properties, "x", id),
      y: requireFiniteProperty(properties, "y", id)
    } : {}),
    width,
    height
  };
}

function requireCanvasBackground(id, canvas) {
  const background = canvas.properties?.background;
  if (background === undefined) return undefined;
  if (typeof background !== "string") {
    throw new Error(
      `Graphic "${id}" requires a string background property.`
    );
  }
  return background;
}

function addLinearGradient(state, fill, bounds, graphicId) {
  const coordinates = resolveLinearGradientCoordinates(fill, bounds);
  const id =
    `ggaction-gradient-${state.resourceNamespace}-${state.gradientCount}`;
  state.gradientCount += 1;
  const stops = fill.stops.map(stop => element("stop", [
    ["offset", formatNumber(stop.offset)],
    ["stop-color", stop.color]
  ])).join("");
  state.definitions.push(element("linearGradient", [
    ["id", id],
    ["gradientUnits", "userSpaceOnUse"],
    ["x1", formatNumber(coordinates.from.x)],
    ["y1", formatNumber(coordinates.from.y)],
    ["x2", formatNumber(coordinates.to.x)],
    ["y2", formatNumber(coordinates.to.y)]
  ], stops));
  return `url(#${id})`;
}

function serializeFill(state, fill, bounds, graphicId, explicitBounds = false) {
  validateConcreteFillPaint(fill, `${graphicId}.fill`);
  if (isLinearGradientPaint(fill)) return addLinearGradient(state, fill, bounds, graphicId);
  if (isRadialGradientPaint(fill)) {
    const id = `ggaction-gradient-${state.resourceNamespace}-${state.gradientCount++}`;
    state.definitions.push(element("radialGradient", [
      ["id", id], ["gradientUnits", explicitBounds ? "userSpaceOnUse" : "objectBoundingBox"],
      ["gradientTransform", explicitBounds ? `translate(${formatNumber(bounds.left)} ${formatNumber(bounds.top)}) scale(${formatNumber(bounds.right - bounds.left)} ${formatNumber(bounds.bottom - bounds.top)})` : undefined], ["cx", formatNumber(fill.center.x)],
      ["cy", formatNumber(fill.center.y)], ["fx", formatNumber(fill.focal.x)],
      ["fy", formatNumber(fill.focal.y)], ["r", formatNumber(fill.radius)],
      ["fr", "0"], ["spreadMethod", "pad"], ["color-interpolation", "sRGB"]
    ], fill.stops.map(stop => element("stop", [["offset", formatNumber(stop.offset)],
      ["stop-color", paintColorCSS(stop.color)]])).join("")));
    return `url(#${id})`;
  }
  if (isPatternPaint(fill)) {
    const { type, origin, ...options } = fill;
    const bounded = patternFillGeometry(options, bounds, [origin.x, origin.y]);
    state.patternWork = (state.patternWork ?? 0) + bounded.workItems;
    validatePatternWork(state.patternWork);
    if (bounds.right === bounds.left || bounds.bottom === bounds.top) return "transparent";
    // Native text can extend beyond stored metrics. A single periodic tile keeps
    // its phase continuous there without clipping or measuring the actual glyph.
    const paintBounds = explicitBounds ? { left: origin.x, top: origin.y,
      right: origin.x + fill.pitch, bottom: origin.y + fill.pitch } : bounds;
    const geometry = explicitBounds ? patternFillGeometry(options, paintBounds, [origin.x, origin.y]) : bounded;
    const width = paintBounds.right - paintBounds.left, height = paintBounds.bottom - paintBounds.top;
    const id = `ggaction-pattern-${state.resourceNamespace}-${state.gradientCount++}`;
    const background = element("rect", [["x", formatNumber(paintBounds.left)], ["y", formatNumber(paintBounds.top)],
      ["width", formatNumber(width)], ["height", formatNumber(height)], ["fill", paintColorCSS(fill.background)]]);
    const foreground = geometry.commands.length === 0 ? "" : element("path", [
      ["d", serializePathData(geometry.commands)], ["fill", paintColorCSS(fill.foreground)], ["fill-rule", "nonzero"]]);
    state.definitions.push(element("pattern", [["id", id], ["patternUnits", "userSpaceOnUse"],
      ["x", formatNumber(paintBounds.left)], ["y", formatNumber(paintBounds.top)],
      ["width", formatNumber(width)], ["height", formatNumber(height)],
      ["viewBox", [paintBounds.left, paintBounds.top, width, height].map(formatNumber).join(" ")]], background + foreground));
    return `url(#${id})`;
  }
  return fill;
}

function serializeImage(state, id, properties) {
  validateConcreteGraphicProperties("image", properties);
  const image = properties.image;
  return element("image", [
    ["x", formatNumber(requireFiniteProperty(properties, "x", id))],
    ["y", formatNumber(requireFiniteProperty(properties, "y", id))],
    ["width", formatNumber(requireFiniteProperty(properties, "width", id))],
    ["height", formatNumber(requireFiniteProperty(properties, "height", id))],
    ["opacity", formatNumber(requireOpacity(properties, id))],
    ["preserveAspectRatio", "none"],
    ["href", `data:${image.mimeType};base64,${image.payload.data}`]
  ]);
}

function serializeCircle(state, graphicId, properties) {
  validateConcreteGraphicProperties("circle", properties);
  const x = requireFiniteProperty(properties, "x", graphicId);
  const y = requireFiniteProperty(properties, "y", graphicId);
  const radius = requireFiniteProperty(properties, "radius", graphicId);
  if (radius < 0) {
    throw new Error(`Graphic "${graphicId}" requires a non-negative radius.`);
  }
  if (properties.fill === undefined) throw new Error(`Graphic "${graphicId}" requires a fill property.`);
  let strokeWidth;
  if (properties.stroke !== undefined) {
    if (typeof properties.stroke !== "string") {
      throw new Error(`Graphic "${graphicId}" requires a string stroke property.`);
    }
    strokeWidth = requireFiniteProperty(properties, "strokeWidth", graphicId);
    if (strokeWidth < 0) {
      throw new Error(
        `Graphic "${graphicId}" requires a non-negative strokeWidth.`
      );
    }
  }
  return element("circle", [
    ["cx", formatNumber(x)],
    ["cy", formatNumber(y)],
    ["r", formatNumber(radius)],
    ["fill", serializeFill(state, properties.fill, { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius }, graphicId)],
    ...strokeAttributes(properties, strokeWidth),
    ["opacity", formatNumber(requireOpacity(properties, graphicId))],
    ["style", readBlendMode(properties) && readBlendMode(properties) !== "normal" ? `mix-blend-mode:${readBlendMode(properties)}` : undefined]
  ]);
}

function serializeRect(state, graphicId, properties) {
  validateConcreteGraphicProperties("rect", properties);
  const x = requireFiniteProperty(properties, "x", graphicId);
  const y = requireFiniteProperty(properties, "y", graphicId);
  const width = requireFiniteProperty(properties, "width", graphicId);
  const height = requireFiniteProperty(properties, "height", graphicId);
  const strokeWidth = requireFiniteProperty(
    properties,
    "strokeWidth",
    graphicId
  );
  if (width < 0 || height < 0 || strokeWidth < 0) {
    throw new Error(
      `Graphic "${graphicId}" requires non-negative rect dimensions and strokeWidth.`
    );
  }
  if (properties.fill === undefined) {
    throw new Error(`Graphic "${graphicId}" requires a fill property.`);
  }
  if (typeof properties.stroke !== "string") {
    throw new Error(`Graphic "${graphicId}" requires a string stroke property.`);
  }
  const fill = serializeFill(state, properties.fill, {
    left: x,
    right: x + width,
    top: y,
    bottom: y + height
  }, graphicId);
  return element("rect", [
    ["x", formatNumber(x)],
    ["y", formatNumber(y)],
    ["width", formatNumber(width)],
    ["height", formatNumber(height)],
    ["fill", fill],
    ...strokeAttributes(properties, strokeWidth),
    ["opacity", formatNumber(requireOpacity(properties, graphicId))],
    ["style", readBlendMode(properties) && readBlendMode(properties) !== "normal" ? `mix-blend-mode:${readBlendMode(properties)}` : undefined]
  ]);
}

function serializeLine(state, graphicId, properties) {
  validateConcreteGraphicProperties("line", properties);
  const strokeWidth = requireFiniteProperty(
    properties,
    "strokeWidth",
    graphicId
  );
  if (strokeWidth < 0) {
    throw new Error(
      `Graphic "${graphicId}" requires a non-negative strokeWidth.`
    );
  }
  if (typeof properties.stroke !== "string") {
    throw new Error(`Graphic "${graphicId}" requires a string stroke property.`);
  }
  const strokeDash = requireStrokeDash(properties, graphicId);
  return element("line", [
    ["x1", formatNumber(requireFiniteProperty(properties, "x1", graphicId))],
    ["y1", formatNumber(requireFiniteProperty(properties, "y1", graphicId))],
    ["x2", formatNumber(requireFiniteProperty(properties, "x2", graphicId))],
    ["y2", formatNumber(requireFiniteProperty(properties, "y2", graphicId))],
    ["fill", "none"],
    ...strokeAttributes(properties, strokeWidth),
    ["stroke-dasharray", strokeDash.length === 0
      ? undefined
      : strokeDash.map(formatNumber).join(" ")],
    ["opacity", formatNumber(requireOpacity(properties, graphicId))],
    ["style", readBlendMode(properties) && readBlendMode(properties) !== "normal" ? `mix-blend-mode:${readBlendMode(properties)}` : undefined]
  ]);
}

function serializePathData(commands) {
  return commands.map(command => {
    if (command.op === "M" || command.op === "L") {
      return `${command.op}${formatNumber(command.x)} ${formatNumber(command.y)}`;
    }
    if (command.op === "C") {
      return `C${formatNumber(command.x1)} ${formatNumber(command.y1)} ` +
        `${formatNumber(command.x2)} ${formatNumber(command.y2)} ` +
        `${formatNumber(command.x)} ${formatNumber(command.y)}`;
    }
    return "Z";
  }).join(" ");
}

function serializePath(state, graphicId, properties) {
  validateConcreteGraphicProperties("path", properties);
  const commands = requirePathCommands(properties, graphicId);
  const hasFill = properties.fill !== undefined;
  const hasStroke = properties.stroke !== undefined;
  if (!hasFill && !hasStroke) {
    throw new Error(`Graphic "${graphicId}" requires a fill or stroke property.`);
  }
  if (hasStroke && typeof properties.stroke !== "string") {
    throw new Error(`Graphic "${graphicId}" requires a string stroke property.`);
  }
  const strokeWidth = hasStroke
    ? requireFiniteProperty(properties, "strokeWidth", graphicId)
    : undefined;
  if (hasStroke && strokeWidth < 0) {
    throw new Error(
      `Graphic "${graphicId}" requires a non-negative strokeWidth.`
    );
  }
  const strokeDash = requireStrokeDash(properties, graphicId);
  let fill = "none";
  if (hasFill) {
    const bounds = resolvePathCommandBounds(commands);
    if (bounds === undefined) {
      throw new Error(`Graphic "${graphicId}" requires finite path fill bounds.`);
    }
    fill = serializeFill(state, properties.fill, bounds, graphicId);
  }
  return element("path", [
    ["d", serializePathData(commands)],
    ["fill-rule", properties.fillRule],
    ["fill", fill],
    ...strokeAttributes(properties, strokeWidth),
    ["stroke-dasharray", strokeDash.length === 0
      ? undefined
      : strokeDash.map(formatNumber).join(" ")],
    ["opacity", formatNumber(requireOpacity(properties, graphicId))],
    ["style", readBlendMode(properties) && readBlendMode(properties) !== "normal" ? `mix-blend-mode:${readBlendMode(properties)}` : undefined]
  ]);
}

function serializeText(state, graphicId, properties) {
  validateConcreteGraphicProperties("text", properties);
  if (properties.font !== undefined) {
    const font = properties.font, alias = fontRenderAlias(font);
    state.fonts ??= new Set();
    if (!state.fonts.has(alias)) {
      state.fonts.add(alias);
      state.definitions.push(element("style", [], `@font-face{font-family:"${alias}";src:url("data:${font.mimeType};base64,${font.payload.data}");font-style:${font.style};font-weight:${font.weight};}`));
    }
  }
  const x = requireFiniteProperty(properties, "x", graphicId);
  const y = requireFiniteProperty(properties, "y", graphicId);
  const fontSize = requireFiniteProperty(properties, "fontSize", graphicId);
  const rotation = properties.rotation ?? 0;
  const opacity = requireOpacity(properties, graphicId);
  const text = properties.text;
  validateConcreteGraphicValue("text", "text", text);
  const fill = serializeFill(state, properties.fill, properties.fillBounds, graphicId, true);
  const fontFamily = requireStringProperty(
    properties,
    "fontFamily",
    graphicId
  );
  const textAlign = requireStringProperty(
    properties,
    "textAlign",
    graphicId
  );
  const textBaseline = requireStringProperty(
    properties,
    "textBaseline",
    graphicId
  );
  const fontWeight = properties.fontWeight ?? "normal";
  if (fontSize <= 0) {
    throw new Error(`Graphic "${graphicId}" requires a positive fontSize.`);
  }
  if (!Number.isFinite(rotation)) {
    throw new Error(`Graphic "${graphicId}" requires a finite rotation.`);
  }
  if (
    !(
      (typeof fontWeight === "string" && fontWeight.length > 0) ||
      Number.isFinite(fontWeight)
    )
  ) {
    throw new Error(`Graphic "${graphicId}" requires a valid fontWeight.`);
  }
  if (TEXT_ANCHORS[textAlign] === undefined) {
    throw new Error(`Graphic "${graphicId}" has invalid textAlign.`);
  }
  if (DOMINANT_BASELINES[textBaseline] === undefined) {
    throw new Error(`Graphic "${graphicId}" has invalid textBaseline.`);
  }
  const rotationDegrees = rotation * 180 / Math.PI;
  return element("text", [
    ["x", formatNumber(x)],
    ["y", formatNumber(y)],
    ["fill", fill],
    ...outlineAttributes(properties),
    ["font-family", properties.font === undefined ? fontFamily : fontRenderAlias(properties.font)],
    ["font-size", formatNumber(fontSize)],
    ["font-weight", normalizeRendererFontWeight(fontWeight)],
    ["font-style", properties.fontStyle],
    ["text-anchor", TEXT_ANCHORS[textAlign]],
    ["dominant-baseline", DOMINANT_BASELINES[textBaseline]],
    ["opacity", formatNumber(opacity)],
    ["style", readBlendMode(properties) && readBlendMode(properties) !== "normal" ? `mix-blend-mode:${readBlendMode(properties)}` : undefined],
    ["transform", rotation === 0
      ? undefined
      : `rotate(${formatNumber(rotationDegrees)} ${formatNumber(x)} ${formatNumber(y)})`]
  ], properties.lines === undefined ? escapeText(text) : properties.lines.map(line =>
    element("tspan", [["x", formatNumber(x + line.x)], ["y", formatNumber(y + line.y)]], escapeText(line.text))
  ).join(""));
}

function serializeConcreteGraphic(state, id, graphic) {
  if (isBatchGraphicType(graphic.type)) {
    const output = [];
    visitGraphicSources(id, graphic, graphic.type, (rowId, row) => output.push(serializeConcreteGraphic(state, rowId, row)));
    return output.join("");
  }
  if (graphic.type === "weighted-blend") return serializeWeightedBlend(state, id, graphic.properties);
  if (Object.hasOwn(graphic.properties ?? {}, "shadow")) {
    const glyph = state.shadows?.get(id);
    if (!glyph) throw new Error(`Graphic "${id}" requires a prepared shadow glyph.`);
    if (glyph.empty) return "";
    const blend = readBlendMode(graphic.properties);
    return element("image", [["x", formatNumber(glyph.x)], ["y", formatNumber(glyph.y)],
      ["width", formatNumber(glyph.width)], ["height", formatNumber(glyph.height)],
      ["opacity", formatNumber(requireOpacity(graphic.properties, id))],
      ["preserveAspectRatio", "none"], ["href", `data:image/png;base64,${glyph.payload.payload.data}`],
      ["style", blend === undefined || blend === "normal" ? undefined : `mix-blend-mode:${blend}`]]);
  }
  if (graphic.type === "collection") {
    const items = (graphic.items ?? []).map(item =>
      serializeConcreteGraphic(state, item.id ?? id, item)
    ).join("");
    return element("g", [], items);
  }
  const properties = graphic.properties ?? {};
  if (graphic.type === "circle") {
    return serializeCircle(state, id, properties);
  }
  if (graphic.type === "rect") {
    return serializeRect(state, id, properties);
  }
  if (graphic.type === "line") {
    return serializeLine(state, id, properties);
  }
  if (graphic.type === "path") {
    return serializePath(state, id, properties);
  }
  if (graphic.type === "image") return serializeImage(state, id, properties);
  if (graphic.type === "text") {
    return serializeText(state, id, properties);
  }
  throw new Error(`SVG renderer does not support "${graphic.type}" yet.`);
}

function serializeWeightedSource(state, source) {
  let body = serializeConcreteGraphic(state, source, source);
  body = element("g", [["transform", `translate(${source.offset.map(formatNumber).join(" ")})`]], body);
  for (const clip of [source.clip, ...source.clips].reverse()) {
    const id = `ggaction-clip-${state.resourceNamespace}-${state.clipCount++}`;
    state.definitions.push(element("clipPath", [["id", id], ["clipPathUnits", "userSpaceOnUse"]], serializeClip(clip)));
    body = element("g", [["clip-path", `url(#${id})`]], body);
  }
  return body;
}
function serializeWeightedBlend(state, id, properties) {
  validateConcreteGraphicProperties("weighted-blend", properties);
  const active = properties.sources.filter(source => source.weight > 0);
  const blend = properties.blend;
  const effects = [["opacity", properties.opacity], ["style", blend === undefined || blend === "normal" ? undefined : `mix-blend-mode:${blend}`]];
  // With identical geometry, paint and clipping, premultiplied color
  // and alpha both scale linearly with the source opacity. One drawing
  // therefore also covers interrupted blends with different opacities.
  const first = active[0];
  const appearance = { ...first.properties, opacity: 1 };
  if (active.every(source => source === first || source.type === first.type &&
      equalMeaning(source.offset, first.offset) && equalMeaning(source.clip, first.clip) &&
      equalMeaning(source.clips, first.clips) && equalMeaning({ ...source.properties, opacity: 1 }, appearance))) {
    const alpha = active.reduce((sum, s) => sum + s.weight * (s.properties.opacity ?? 1), 0);
    const opacity = Math.min(1, alpha / active.reduce((sum, s) => sum + s.weight, 0));
    return element("g", effects, serializeWeightedSource(state, { ...first, properties: { ...appearance, opacity } }));
  }
  let bounds;
  for (const source of active) {
    // SVG retains native Text and its exact embedded font. The explicit source
    // viewport bounds its filter without substituting estimated glyph metrics.
    let b = source.type === "text" ? graphicClipBounds(source.clip) : resolvePrimitiveOccupiedBounds(source.type, source.properties);
    if (!b) continue;
    if (source.type !== "text") b = { left: b.left + source.offset[0], right: b.right + source.offset[0], top: b.top + source.offset[1], bottom: b.bottom + source.offset[1] };
    for (const clip of [source.clip, ...source.clips]) b = intersectClipBounds(b, graphicClipBounds(clip));
    if (b.right <= b.left || b.bottom <= b.top) continue;
    bounds = bounds ? { left: Math.min(bounds.left, b.left), right: Math.max(bounds.right, b.right), top: Math.min(bounds.top, b.top), bottom: Math.max(bounds.bottom, b.bottom) } : b;
  }
  if (!bounds || properties.opacity === 0) return "";
  const x = Math.floor(bounds.left) - 1, y = Math.floor(bounds.top) - 1;
  const width = Math.ceil(bounds.right) + 1 - x, height = Math.ceil(bounds.bottom) + 1 - y, pixels = width * height;
  state.blendPixels = (state.blendPixels ?? 0) + pixels;
  state.blendWork = (state.blendWork ?? 0) + pixels * active.length;
  if (!Number.isSafeInteger(pixels) || pixels > MAX_BLEND_ITEM_PIXELS || state.blendPixels > MAX_BLEND_SCENE_PIXELS || state.blendWork > MAX_BLEND_PIXEL_WORK) throw new RangeError("Weighted blend SVG filter exceeds its pixel budget.");
  const filterId = `ggaction-weighted-${state.resourceNamespace}-${state.clipCount++}`, filter = [];
  let queue = active.map((source, index) => {
    const sourceId = `${filterId}-source-${index}`, result = `source-${index}`;
    state.definitions.push(element("g", [["id", sourceId], ["transform", `translate(${-x} ${-y})`]], serializeWeightedSource(state, source)));
    filter.push(element("feImage", [["href", `#${sourceId}`], ["result", result]]));
    return { result, weight: source.weight };
  });
  let index = 0;
  // Balanced weighted averages avoid repeatedly attenuating an accumulated
  // eight-bit filter buffer while preserving the same premultiplied sum.
  while (queue.length > 1) {
    const next = [];
    for (let i = 0; i < queue.length; i += 2) {
      if (!queue[i + 1]) { next.push(queue[i]); continue; }
      const a = queue[i], b = queue[i + 1], weight = a.weight + b.weight, result = `sum-${index++}`;
      filter.push(element("feComposite", [["in", a.result], ["in2", b.result], ["operator", "arithmetic"],
        ["k1", 0], ["k2", a.weight / weight], ["k3", b.weight / weight], ["k4", 0], ["result", result]]));
      next.push({ result, weight });
    }
    queue = next;
  }
  state.definitions.push(element("filter", [["id", filterId], ["x", x], ["y", y], ["width", width], ["height", height],
    ["filterUnits", "userSpaceOnUse"], ["primitiveUnits", "userSpaceOnUse"], ["color-interpolation-filters", "linearRGB"]], filter.join("")));
  return element("g", effects, element("rect", [["x", x], ["y", y], ["width", width], ["height", height], ["filter", `url(#${filterId})`]]));
}

function openNestedCanvas(state, id, canvas) {
  const { x, y, width, height } = requireCanvasGeometry(
    id,
    canvas,
    { nested: true }
  );
  const clipId = `ggaction-clip-${state.resourceNamespace}-${state.clipCount}`;
  state.clipCount += 1;
  state.definitions.push(element("clipPath", [["id", clipId]], element(
    "rect",
    [
      ["x", "0"],
      ["y", "0"],
      ["width", formatNumber(width)],
      ["height", formatNumber(height)]
    ]
  )));
  const background = requireCanvasBackground(id, canvas);
  const backgroundRect = background === undefined
    ? ""
    : element("rect", [
      ["x", "0"],
      ["y", "0"],
      ["width", formatNumber(width)],
      ["height", formatNumber(height)],
      ["fill", background]
    ]);
  return `<g ${attributes([
    ["transform", `translate(${formatNumber(x)} ${formatNumber(y)})`],
    ["clip-path", `url(#${clipId})`]
  ])}>${backgroundRect}`;
}

function serializeBody(graphicSpec, rootId, rootCanvas, width, height, state) {
  const output = [];
  const background = requireCanvasBackground(rootId, rootCanvas);
  if (background !== undefined) {
    output.push(element("rect", [
      ["x", "0"],
      ["y", "0"],
      ["width", formatNumber(width)],
      ["height", formatNumber(height)],
      ["fill", background]
    ]));
  }
  walkGraphicTreeEvents(graphicSpec, {
    enter({ id, object }) {
      if (id === rootId) return;
      if (object.clip !== undefined) {
        validateGraphicClip(object.clip, object.type);
        const clipId = `ggaction-clip-${state.resourceNamespace}-${state.clipCount++}`;
        state.definitions.push(element("clipPath", [["id", clipId]], serializeClip(object.clip)));
        output.push(`<g clip-path="url(#${clipId})">`);
      }
      if (object.type === "canvas") {
        output.push(openNestedCanvas(state, id, object));
        return;
      }
      if (object.type === "collection") {
        output.push("<g>");
        return;
      }
      if (!Array.isArray(object.items)) {
        output.push(serializeConcreteGraphic(state, id, object));
      }
    },
    item({ id, object, owner }) {
      output.push(serializeConcreteGraphic(state, id, object.type === undefined ? {
        ...object, type: owner.type
      } : object));
    },
    exit({ id, object }) {
      if (
        id !== rootId &&
        (object.type === "collection" || object.type === "canvas")
      ) {
        output.push("</g>");
      }
      if (object.clip !== undefined) output.push("</g>");
    }
  });
  return output.join("");
}

function requireSVGOptions(options) {
  validateRendererOptions(options, SVG_OPTIONS, "renderToSVG options");
  for (const key of ["title", "description", "resourceNamespace"]) {
    if (
      options[key] !== undefined &&
      (typeof options[key] !== "string" || options[key].length === 0)
    ) {
      throw new TypeError(`renderToSVG ${key} must be a non-empty string.`);
    }
  }
  if (
    options.resourceNamespace !== undefined &&
    !RESOURCE_NAMESPACE.test(options.resourceNamespace)
  ) {
    throw new TypeError(
      "renderToSVG resourceNamespace must start with a letter and contain only letters, numbers, _ or -."
    );
  }
  return options;
}

export function renderToSVG(program, options = {}) {
  const resolvedOptions = requireSVGOptions(options);
  const graphicSpec = program?.graphicSpec;
  if (
    graphicSpec === null ||
    typeof graphicSpec !== "object" ||
    graphicSpec.objects === null ||
    typeof graphicSpec.objects !== "object" ||
    !Array.isArray(graphicSpec.order)
  ) {
    throw new TypeError("renderToSVG requires a program with a graphicSpec.");
  }
  const { id: rootId, object: rootCanvas } =
    requireSingleOrderedGraphicByType(graphicSpec, "canvas");
  const { width, height } = requireCanvasGeometry(
    rootId,
    rootCanvas,
    { nested: false }
  );
  let namespace = resolvedOptions.resourceNamespace;
  concreteFonts(graphicSpec);
  const state = {
    shadows: readPreparedShadows(graphicSpec, resolvedOptions.shadows),
    clipCount: 1,
    definitions: [],
    gradientCount: 1,
    // Solid, unclipped graphics do not emit local resource references. Compute
    // the exact content-derived namespace only when a clip or gradient needs it.
    get resourceNamespace() {
      return namespace ??= resourceNamespace(graphicSpec);
    }
  };
  walkGraphicTreeEvents(graphicSpec, {
    enter({object}) {
      if (object.clip !== undefined) validateGraphicClip(object.clip, object.type);
      const properties = isBatchGraphicType(object.type) ? object.properties?.appearance : object.properties;
      if (isBlendMode(readBlendMode(properties)) && readBlendMode(properties) !== "normal") state.hasBlend = true;
    },
    item({object}) { const properties = isBatchGraphicType(object.type) ? object.properties?.appearance : object.properties;
      if (isBlendMode(readBlendMode(properties)) && readBlendMode(properties) !== "normal") state.hasBlend = true; }
  });
  const body = serializeBody(
    graphicSpec,
    rootId,
    rootCanvas,
    width,
    height,
    state
  );
  const accessible = [
    resolvedOptions.title === undefined
      ? ""
      : element("title", [], escapeText(resolvedOptions.title)),
    resolvedOptions.description === undefined
      ? ""
      : element("desc", [], escapeText(resolvedOptions.description))
  ].join("");
  const definitions = state.definitions.length === 0
    ? ""
    : element("defs", [], state.definitions.join(""));
  return element("svg", [
    ["xmlns", SVG_NAMESPACE],
    ["width", formatNumber(width)],
    ["height", formatNumber(height)],
    ["viewBox", `0 0 ${formatNumber(width)} ${formatNumber(height)}`],
    ["style", state.hasBlend ? "isolation:isolate" : undefined]
  ], `${accessible}${definitions}${body}`);
}

// Internal adapter: only concrete graphics and opaque correspondence keys enter here.
export function renderTransitionGraphics(graphicSpec, identities, options = {}) {
  concreteFonts(graphicSpec);
  const prepared = readPreparedShadows(graphicSpec, options.shadows), shadows = new Map([...prepared].filter(([key]) => typeof key === "object"));
  const scene = collectTransitionGraphics(graphicSpec, identities, { onNode(id, node, _rowIndex, preparationKey) {
    const key = preparationKey ?? id;
    if (prepared.has(key)) shadows.set(node.key, prepared.get(key));
  } });
  let namespace;
  const state = { definitions: [], gradientCount: 1, clipCount: 1,
    shadows,
    get resourceNamespace() { return namespace ??= `scene-${resourceNamespace(graphicSpec)}`; } };
  const nodes = scene.nodes.map(({ properties, clips, ...node }) => {
    let svg = serializeConcreteGraphic(state, node.key, { type: node.type, properties });
    const pathClips = (clips ?? []).filter(clip => clip.type === "path");
    for (const clip of pathClips.reverse()) {
      const id = `ggaction-clip-${state.resourceNamespace}-${state.clipCount++}`;
      state.definitions.push(element("clipPath", [["id", id]], serializeClip(translateGraphicClip(clip, -node.offset[0], -node.offset[1]))));
      svg = element("g", [["clip-path", `url(#${id})`]], svg);
    }
    if (pathClips.length) {
      // The fragment applies each path clip. Applying its bounding box again
      // as node.clip would multiply fractional-edge antialias coverage.
      node.clip = (clips ?? []).filter(Array.isArray).reduce((parent, clip) => {
        const left = Math.max(parent[0], clip[0]), top = Math.max(parent[1], clip[1]);
        return [left, top, Math.max(0, Math.min(parent[0] + parent[2], clip[0] + clip[2]) - left),
          Math.max(0, Math.min(parent[1] + parent[3], clip[1] + clip[3]) - top)];
      }, [0, 0, scene.width, scene.height]);
    }
    return { ...node, svg };
  });
  return { version: 1, width: scene.width, height: scene.height,
    definitions: state.definitions.join(""), nodes };
}

function serializeClip(clip) {
  return clip.type === "path"
    ? element("path", [["d", serializePathData(clip.commands)], ["clip-rule", clip.fillRule ?? "nonzero"]])
    : element("rect", Object.entries(clip).map(([key, value]) => [key, formatNumber(value)]));
}
import { concreteFonts, fontRenderAlias } from "./fonts.js";
