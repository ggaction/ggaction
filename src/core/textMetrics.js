import { validateGeneratedItemLimit } from "./validation.js";
import { DEFAULT_FONT_FAMILY, textMetricFontWeight, textMetricKey } from "./font.js";
import { assetError } from "./assetHost.js";
import { cloneAndFreeze, isOwned } from "./immutable.js";

const measurementIndexes = new WeakMap();
const missingFontQueries = new WeakMap();

// Query text remains private: diagnostics and traces do not duplicate labels.
export function missingFontMetricQuery(error) {
  return missingFontQueries.get(error);
}

export function fontMetricBinding(profile, style) {
  if (profile?.schemaVersion !== 2) return undefined;
  const font = profile.fonts.find(binding => binding.identity.family === (style.fontFamily ?? DEFAULT_FONT_FAMILY) &&
    binding.identity.style === (style.fontStyle ?? "normal") && binding.identity.weight === textMetricFontWeight(style.fontWeight));
  if (font === undefined) throw assetError("unresolved-font", "Text metrics require one explicit font binding for the exact family, style and weight.", undefined, "Font");
  return font;
}

function measuredWidth(profile, text, style) {
  if (profile === undefined) return undefined;
  const query = { text, fontFamily: style.fontFamily ?? DEFAULT_FONT_FAMILY,
    fontSize: style.fontSize, fontWeight: textMetricFontWeight(style.fontWeight), fontStyle: style.fontStyle ?? "normal" };
  const font = fontMetricBinding(profile, style);
  let index = measurementIndexes.get(profile);
  if (index === undefined) {
    index = new Map(profile.measurements.map(measurement =>
      [textMetricKey(measurement), measurement.width]));
    if (isOwned(profile)) measurementIndexes.set(profile, index);
  }
  const width = index.get(textMetricKey(query));
  if (width === undefined && font !== undefined) {
    const error = assetError("metrics-required", "Font-bound text requires an exact prepared measurement.", undefined, "Font");
    missingFontQueries.set(error, cloneAndFreeze({ resource: font.resource, query }));
    throw error;
  }
  return width;
}

function codePointWidth(codePoint) {
  if (/\s/u.test(codePoint)) return 0.28;
  if (/[iIl.,:;!'|]/u.test(codePoint)) return 0.27;
  if (/[mwMW@#%&]/u.test(codePoint)) return 0.82;
  if (/[A-Z0-9]/u.test(codePoint)) return 0.61;
  if (/[-_]/u.test(codePoint)) return 0.34;
  if (codePoint.codePointAt(0) > 0x7f) return 1;
  return 0.47;
}

export function formatVisibleText(value) {
  return String(value) || "(empty)";
}

export function textBoundsIntersect(first, second) {
  return first.left < second.right && first.right > second.left &&
    first.top < second.bottom && first.bottom > second.top;
}

// The row (or column) a set of axis labels prints in: a title between two
// labels is still printed in their row, so an axis title is checked against
// this union and not against each label alone.
export function textBoundsRow(bounds) {
  const items = bounds.filter(Boolean);
  if (items.length === 0) return undefined;
  return items.reduce((union, item) => ({ left: Math.min(union.left, item.left), right: Math.max(union.right, item.right),
    top: Math.min(union.top, item.top), bottom: Math.max(union.bottom, item.bottom) }));
}

/** Whether a title's text bounds meet the row its axis labels print in. */
export function titleMeetsLabelRow(title, labelBounds) {
  const row = textBoundsRow(labelBounds);
  return row !== undefined && textBoundsIntersect(title, row);
}

export function textBoundsFitCanvas(bounds, canvas) {
  const epsilon = 1e-9;
  return bounds.left >= -epsilon && bounds.right <= canvas.width + epsilon &&
    bounds.top >= -epsilon && bounds.bottom <= canvas.height + epsilon;
}

export function measureTextWidth(
  text,
  { fontSize, fontFamily, fontWeight, fontStyle } = {},
  profile
) {
  if (typeof text !== "string") {
    throw new TypeError("Text measurement requires a string.");
  }
  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    throw new RangeError("Text measurement requires a positive fontSize.");
  }
  const measured = measuredWidth(profile, text, { fontSize, fontFamily, fontWeight, fontStyle });
  if (measured !== undefined) return measured;
  let joined = false;
  let width = 0;
  for (const codePoint of text) {
    if (codePoint === "\u200d") {
      joined = true;
    } else if (!/\p{Mark}|\p{Format}|\p{Emoji_Modifier}/u.test(codePoint)) {
      if (joined) joined = false;
      else width += codePointWidth(codePoint) * fontSize;
    }
  }
  const family = typeof fontFamily === "string" ? fontFamily.toLowerCase() : "";
  const familyFactor = /mono/u.test(family)
    ? 1.08
    : /serif/u.test(family) && !/sans-serif/u.test(family) ? 1.03 : 1;
  const weight = Number(fontWeight);
  width *= familyFactor * ((
    Number.isFinite(weight)
      ? weight >= 600
      : /bold|black|heavy/iu.test(fontWeight ?? "")
  ) ? 1.04 : 1);
  if (!Number.isFinite(width)) {
    throw new RangeError("Text measurement exceeds the finite numeric range.");
  }
  return width;
}

export function requireFiniteBounds(bounds, label = "Graphic") {
  if (bounds !== undefined && !Object.values(bounds).every(Number.isFinite)) {
    throw new RangeError(`${label} bounds exceed the finite numeric range.`);
  }
  return bounds;
}

export function resolveTextBounds({
  x,
  y,
  text,
  lines,
  fontSize,
  fontFamily,
  fontWeight,
  fontStyle,
  textAlign = "left",
  textBaseline = "alphabetic",
  rotation = 0
} = {}, profile) {
  if (![x, y, rotation].every(Number.isFinite)) {
    throw new TypeError("Text bounds require finite x, y, and rotation values.");
  }
  if (lines !== undefined) {
    const cosine = Math.cos(rotation), sine = Math.sin(rotation);
    const bounds = lines.map(line => resolveTextBounds({
      x: x + line.x * cosine - line.y * sine, y: y + line.x * sine + line.y * cosine,
      text: line.text, fontSize, fontFamily, fontWeight, fontStyle, textAlign, textBaseline, rotation
    }, profile));
    const union = bounds.reduce((result, bound) => ({
      left: Math.min(result.left, bound.left), right: Math.max(result.right, bound.right),
      top: Math.min(result.top, bound.top), bottom: Math.max(result.bottom, bound.bottom)
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
    return Object.freeze(requireFiniteBounds(union, "Text"));
  }
  const width = measureTextWidth(text, { fontSize, fontFamily, fontWeight, fontStyle }, profile);
  const [left, right] = textAlign === "center"
    ? [-width / 2, width / 2]
    : ["right", "end"].includes(textAlign) ? [-width, 0] : [0, width];
  const [top, bottom] = textBaseline === "middle"
    ? [-fontSize / 2, fontSize / 2]
    : ["top", "hanging"].includes(textBaseline)
      ? [0, fontSize]
      : ["bottom", "ideographic"].includes(textBaseline)
        ? [-fontSize, 0]
        : [-fontSize * 0.8, fontSize * 0.2];
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const bounds = {
    left: x + Math.min(left * cosine, right * cosine) -
      Math.max(top * sine, bottom * sine),
    right: x + Math.max(left * cosine, right * cosine) -
      Math.min(top * sine, bottom * sine),
    top: y + Math.min(left * sine, right * sine) +
      Math.min(top * cosine, bottom * cosine),
    bottom: y + Math.max(left * sine, right * sine) +
      Math.max(top * cosine, bottom * cosine)
  };
  return Object.freeze(requireFiniteBounds(bounds, "Text"));
}

export function unionBounds(bounds) {
  return bounds.reduce((union, item) => ({
    left: Math.min(union.left, item.left),
    right: Math.max(union.right, item.right),
    top: Math.min(union.top, item.top),
    bottom: Math.max(union.bottom, item.bottom)
  }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
}

// Resolve explicit hard breaks once for text marks and guide layout.
export function resolveTextLines(text, config) {
  const parts = text.split(/\r\n|\r|\n/u);
  if (parts.length === 1 && config.blockAlign !== "middle") return undefined;
  validateGeneratedItemLimit(parts.length, "Text line count");
  const lineHeight = config.lineHeight ?? config.fontSize * 1.2;
  const bounds = resolveTextBounds({ x: 0, y: 0, text: "", fontSize: config.fontSize,
    textBaseline: config.baseline, textAlign: config.align });
  const offset = config.blockAlign === "middle"
    ? -(bounds.top + bounds.bottom + (parts.length - 1) * lineHeight) / 2 : 0;
  return parts.map((text, index) => ({ text, x: 0, y: offset + index * lineHeight }));
}
