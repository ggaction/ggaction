import { unionBounds } from "../core/textMetrics.js";
import { measureTextWidth, resolveTextBounds, wrapText } from "./text.js";

// A title is not wrapped to less than this: where the room for it is
// narrower, the Canvas grows instead.
export const MINIMUM_WRAPPED_TITLE_WIDTH = 96;

function lineCenters(lines, style, lineHeight, start) {
  return lines.map((_, index) => start + style.fontSize / 2 + index * lineHeight);
}

function wrapTitleLines(text, options) {
  return text.split(/\r\n|\r|\n/u).flatMap(line => line === "" ? [""] : wrapText(line, options));
}

export function buildTitleReadingBlock({ text, subtitle }, config, profile) {
  const titleLines = wrapTitleLines(text, {
    maxWidth: config.maxWidth,
    mode: config.wrap,
    style: config.titleStyle, profile
  });
  const subtitleLines = subtitle === undefined ? [] : wrapTitleLines(subtitle, {
    maxWidth: config.maxWidth,
    mode: config.wrap,
    style: config.subtitleStyle, profile
  });
  const titleLineHeight = config.lineHeight ?? config.titleStyle.fontSize * 1.2;
  const subtitleLineHeight = config.subtitleLineHeight ?? config.lineHeight ??
    config.subtitleStyle.fontSize * 1.2;
  const titleCenters = lineCenters(
    titleLines,
    config.titleStyle,
    titleLineHeight,
    0
  );
  const titleBottom = titleCenters.at(-1) + config.titleStyle.fontSize / 2;
  const subtitleStart = titleBottom + (subtitleLines.length === 0 ? 0 : config.gap);
  const subtitleCenters = lineCenters(
    subtitleLines,
    config.subtitleStyle,
    subtitleLineHeight,
    subtitleStart
  );
  const height = subtitleLines.length === 0
    ? titleBottom
    : subtitleCenters.at(-1) + config.subtitleStyle.fontSize / 2;
  const widths = [
    ...titleLines.map(line => measureTextWidth(line, config.titleStyle, profile)),
    ...subtitleLines.map(line => measureTextWidth(line, config.subtitleStyle, profile))
  ];
  return {
    titleLines,
    subtitleLines,
    titleCenters,
    subtitleCenters,
    width: widths.reduce((maximum, width) => Math.max(maximum, width), -Infinity),
    height
  };
}

export function alignedTitleAnchor(start, length, blockLength, align) {
  if (align === "left") return start + blockLength / 2;
  if (align === "center") return start + length / 2;
  return start + length - blockLength / 2;
}

export function alignedTextAnchor(start, length, align) {
  if (align === "left") return start;
  if (align === "center") return start + length / 2;
  return start + length;
}

function axisAlignedTextBounds({ x, y, text, style, align, rotation }, profile) {
  return resolveTextBounds({
    x,
    y,
    text,
    ...style,
    textAlign: align,
    textBaseline: "middle",
    rotation
  }, profile);
}


export function resolveTitleComponentBounds(component, style, profile) {
  return unionBounds(component.lines.map((text, index) => axisAlignedTextBounds({
    x: Array.isArray(component.x) ? component.x[index] : component.x,
    y: Array.isArray(component.y) ? component.y[index] : component.y,
    text,
    style,
    align: component.textAlign,
    rotation: component.rotation
  }, profile)));
}

export function unionTitleBounds(bounds) {
  return unionBounds(bounds);
}

export function paintedTitleComponent(component) {
  const indices = component.lines.flatMap((line, index) => line === "" ? [] : [index]);
  const selected = value => Array.isArray(value) ? indices.map(index => value[index]) : value;
  return {
    ...component,
    lines: indices.map(index => component.lines[index]),
    x: selected(component.x),
    y: selected(component.y)
  };
}

export { textBoundsIntersect as layoutBoundsIntersect } from "../core/textMetrics.js";


export function titleTextProperties(component, style) {
  const distributed = value => component.lines.length === 1 && Array.isArray(value) ? value[0] : value;
  return {
    x: distributed(component.x),
    y: distributed(component.y),
    text: distributed(component.lines),
    fill: style.color,
    fontSize: style.fontSize,
    fontFamily: style.fontFamily,
    fontWeight: style.fontWeight,
    ...(style.fontStyle === undefined ? {} : { fontStyle: style.fontStyle }),
    textAlign: component.textAlign,
    textBaseline: "middle"
  };
}
