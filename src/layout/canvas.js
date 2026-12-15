import { annotateError } from "../core/diagnostics.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import {
  validateNonEmptyString,
  validateNonNegativeFinite,
  validatePositiveFinite,
  validateOptionObject,
  validateBoolean
} from "../core/validation.js";

const MARGIN_KEYS = Object.freeze(["top", "right", "bottom", "left"]);

export const DEFAULT_MARGIN = cloneAndFreeze({
  top: 30,
  right: 30,
  bottom: 60,
  left: 70
});

export const DEFAULT_CANVAS = cloneAndFreeze({
  width: 640,
  height: 400,
  background: "white",
  margin: DEFAULT_MARGIN
});

function validateMarginValue(value, key) {
  validateNonNegativeFinite(value, `Canvas margin.${key}`);
}

// `"auto"` is the margin the default layout starts from and grows to hold the
// guides, for the whole Canvas or for one side.
export function normalizeMargin(margin, base = DEFAULT_MARGIN) {
  if (margin === "auto") return DEFAULT_MARGIN;
  if (Number.isFinite(margin)) {
    if (margin < 0) {
      throw annotateError(new RangeError("Canvas margin must not be negative."),
        { code: "invalid-value", reason: "bad-value", optionPath: "margin" });
    }

    return cloneAndFreeze({
      top: margin,
      right: margin,
      bottom: margin,
      left: margin
    });
  }

  if (!isPlainObject(margin)) {
    throw annotateError(new TypeError('Canvas margin must be a number, "auto" or a plain object.'),
      { code: "invalid-value", reason: "bad-value", optionPath: "margin" });
  }

  const keys = Object.keys(margin);

  if (keys.length === 0) {
    throw annotateError(new TypeError("Canvas margin object must contain at least one side."),
      { code: "invalid-value", reason: "bad-value", optionPath: "margin", candidates: [...MARGIN_KEYS] });
  }

  for (const key of keys) {
    if (!MARGIN_KEYS.includes(key)) {
      throw annotateError(new Error(`Unknown canvas margin option "${key}". It takes ${MARGIN_KEYS.join(", ")}.`),
        { code: "invalid-option", reason: "unknown-option", optionPath: `margin.${key}`, candidates: [...MARGIN_KEYS] });
    }

    if (margin[key] !== "auto") validateMarginValue(margin[key], key);
  }

  return cloneAndFreeze({
    ...base,
    ...Object.fromEntries(Object.entries(margin).map(([key, value]) => [key, value === "auto" ? DEFAULT_MARGIN[key] : value]))
  });
}

export function normalizePlotBorder(value) {
  if (value === false) return false;
  validateOptionObject(value, ["color", "lineWidth", "underlay"], "Canvas plotBorder");
  if (value.underlay !== undefined) validateBoolean(value.underlay, "Canvas plotBorder underlay");
  const { underlay, ...style } = value;
  const border = { color: "#ddd", lineWidth: 1, ...style,
    ...(underlay === true ? { underlay: true } : {}) };
  validateNonEmptyString(border.color, "Canvas plotBorder color");
  validatePositiveFinite(border.lineWidth, "Canvas plotBorder lineWidth");
  return cloneAndFreeze(border);
}

export function validateCanvasState({ width, height, background, margin, plotBorder = false }) {
  validatePositiveFinite(width, "Canvas width");
  validatePositiveFinite(height, "Canvas height");

  validateNonEmptyString(background, "Canvas background");

  for (const key of MARGIN_KEYS) {
    validateMarginValue(margin[key], key);
  }

  if (margin.left + margin.right >= width) {
    throw annotateError(new RangeError(`Canvas horizontal margins must be smaller than width. ${margin.left} + ${margin.right} ` +
      `leave no plot in ${width}.`), { code: "invalid-value", reason: "bad-value", optionPath: "margin" });
  }

  if (margin.top + margin.bottom >= height) {
    throw annotateError(new RangeError(`Canvas vertical margins must be smaller than height. ${margin.top} + ${margin.bottom} ` +
      `leave no plot in ${height}.`), { code: "invalid-value", reason: "bad-value", optionPath: "margin" });
  }
  if (plotBorder !== false && plotBorder.lineWidth >= Math.min(
    width - margin.left - margin.right, height - margin.top - margin.bottom
  )) {
    throw new RangeError("Canvas plotBorder lineWidth must be smaller than both plot dimensions.");
  }
}

export function createGraphicBounds({ width, height, margin }) {
  return cloneAndFreeze({
    x: margin.left,
    y: margin.top,
    width: width - margin.left - margin.right,
    height: height - margin.top - margin.bottom
  });
}

export function resolveGraphicBounds(program) {
  const canvas = program.graphicSpec.objects.canvas;
  const margin = program.materializationConfigs.canvas?.margin;
  if (
    canvas?.type !== "canvas" ||
    !Number.isFinite(canvas.properties.width) ||
    !Number.isFinite(canvas.properties.height) ||
    margin === undefined
  ) {
    throw new Error("Graphical layout requires Canvas dimensions and margin.");
  }
  const responsive = program.context?.responsivePlot ??
    program.materializationConfigs.canvas?.responsiveResult?.snapshot.plot;
  if (program.materializationConfigs.canvas?.responsive !== undefined && responsive !== undefined) {
    return cloneAndFreeze({ x: responsive.left, y: responsive.top,
      width: responsive.right - responsive.left, height: responsive.bottom - responsive.top });
  }
  return createGraphicBounds({
    width: canvas.properties.width,
    height: canvas.properties.height,
    margin
  });
}


// Structured measurements let explicit layout policies retry a domain action.
// Invalid geometry is deliberately not recoverable by allocating more margin.
export function resolveCanvasOverflow(bounds, canvas) {
  if (!canvas || ![canvas.width, canvas.height].every(value => Number.isFinite(value) && value > 0) ||
    !Array.isArray(bounds) || bounds.some(item => !item ||
      ![item.left, item.right, item.top, item.bottom].every(Number.isFinite) ||
      item.left > item.right || item.top > item.bottom)) return undefined;
  const overflow = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const item of bounds) {
    overflow.top = Math.max(overflow.top, -item.top);
    overflow.right = Math.max(overflow.right, item.right - canvas.width);
    overflow.bottom = Math.max(overflow.bottom, item.bottom - canvas.height);
    overflow.left = Math.max(overflow.left, -item.left);
  }
  return Object.values(overflow).some(value => value > 1e-9)
    ? cloneAndFreeze(overflow) : undefined;
}

// Room is only short when there is a Canvas and the guide has a place: no
// Canvas, or bounds that are not numbers, is no layout's to make room for, and
// is said as what it is rather than as a guide that does not fit.
export function canvasOverflowError(message, bounds, canvas) {
  if (!canvas || ![canvas.width, canvas.height].every(value => Number.isFinite(value) && value > 0)) {
    return annotateError(new Error(`${message} The chart has no Canvas with a positive finite width and height to place it in.`),
      { code: "missing-resource", reason: "missing-resource", resourceId: "canvas" });
  }
  if (!Array.isArray(bounds) || bounds.some(item => !item ||
    ![item.left, item.right, item.top, item.bottom].every(Number.isFinite) || item.left > item.right || item.top > item.bottom)) {
    return annotateError(new Error(`${message} Its extent did not resolve to finite bounds, so it cannot be placed.`),
      { code: "invalid-value", reason: "bad-value" });
  }
  const error = new Error(message);
  const overflow = resolveCanvasOverflow(bounds, canvas);
  // Inside the Canvas but short of margin: still a guide-space failure.
  return overflow === undefined ? annotateError(error, { reason: "guide-space" }) : annotateError(error, {
    reason: "canvas-overflow", canvasOverflow: overflow
  });
}

// A layout that lacks room says so in one shape, so a Canvas that may adopt
// measured layout makes the room or grows instead of refusing. `plotShortfall`
// is how much wider and taller the plot has to be, when the layout measured it.
export function layoutSpaceError(error, plotShortfall) {
  return annotateError(error, { reason: "guide-space", ...(plotShortfall === undefined ? {} : { plotShortfall: {
    width: Math.max(0, plotShortfall.width ?? 0), height: Math.max(0, plotShortfall.height ?? 0)
  } }) });
}

// Two guides drawn over each other: the layout lacks the room to part them.
export function guideCollisionError(error) {
  return annotateError(error, { reason: "guide-collision" });
}

// Exact inner dimensions opt in to domain-owned automatic guide margins.
export function resolveCanvasPlot(args, previous) {
  const plot = Object.hasOwn(args, "plot") ? args.plot : previous;
  if (plot === undefined || plot === false) return undefined;
  validateOptionObject(plot, ["width", "height"], "Canvas plot");
  validatePositiveFinite(plot.width, "Canvas plot width");
  validatePositiveFinite(plot.height, "Canvas plot height");
  if (Object.hasOwn(args, "width") || Object.hasOwn(args, "height")) {
    throw annotateError(new Error("Canvas plot dimensions cannot be combined with fixed outer dimensions: give the plot " +
      "size (plot: { width, height }) or the Canvas size (width, height), not both."),
    { code: "invalid-option", reason: "bad-option", optionPath: "plot", candidates: ["plot", "width", "height"] });
  }
  return cloneAndFreeze(plot);
}

// A Canvas the layout sizes has whole pixels a side, never fewer than it needs:
// page and raster output cannot draw a fraction of one.
export function wholePixels(extent) {
  return Math.abs(extent - Math.round(extent)) < 1e-9 ? Math.round(extent) : Math.ceil(extent);
}

// The Canvas around an exact plot is the plot and its margins, rounded up to
// whole pixels so every renderer can draw it. What rounding adds joins the
// right and bottom margins: the plot stays exactly the size its author gave.
export function exactPlotCanvas(plot, margin) {
  const width = wholePixels(plot.width + margin.left + margin.right), height = wholePixels(plot.height + margin.top + margin.bottom);
  return { width, height, margin: {
    ...margin,
    right: margin.right + (width - plot.width - margin.left - margin.right),
    bottom: margin.bottom + (height - plot.height - margin.top - margin.bottom)
  } };
}
