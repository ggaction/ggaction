import { validateTextAlignment } from "../../core/validation.js";
import { textBoundsFitCanvas } from "../../core/textMetrics.js";
import { resolveGuideCollisionBlocks } from "../../materialization/guides/resources.js";
import { canvasOverflowError } from "../../layout/canvas.js";
import { annotateError } from "../../core/diagnostics.js";
import { carryLineHeight, validateFontStyle } from "../../core/font.js";
import { isPlainObject } from "../../core/immutable.js";
import {
  validateKeys,
  validateOptionObject,
  validateNonEmptyString,
  validateNonNegativeFinite,
  validatePositiveFinite
} from "../../core/validation.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { guideTextFrame } from "../../materialization/guides/canvas.js";
import { canAdoptMeasuredLayout } from "../../materialization/guides/adoptedLayout.js";
import {
  MINIMUM_WRAPPED_TITLE_WIDTH,
  alignedTextAnchor,
  alignedTitleAnchor,
  buildTitleReadingBlock,
  resolveTitleComponentBounds,
  unionTitleBounds
} from "../../layout/title.js";
import { DEFAULT_COLORS, DEFAULT_FONT_FAMILY } from "../../theme/defaults.js";
import { findCanvasGraphic } from
  "../../materialization/graphicHierarchy.js";

const OPTIONS = Object.freeze([
  "text", "subtitle", "position", "align", "offset", "alongOffset", "gap", "titleStyle",
  "subtitleStyle", "maxWidth", "wrap", "lineHeight", "subtitleLineHeight"
]);
const STYLE_OPTIONS = Object.freeze([
  "color", "fontSize", "fontFamily", "fontWeight", "fontStyle", "align"
]);
const POSITIONS = Object.freeze(["top", "bottom", "left", "right"]);
const ALIGNS = Object.freeze(["left", "center", "right"]);
const WRAPS = Object.freeze(["word", "character"]);
export const TITLE_DEFAULTS = Object.freeze({
  position: "top",
  align: "left",
  offset: 0,
  alongOffset: 0,
  gap: 8,
  titleStyle: Object.freeze({
    color: DEFAULT_COLORS.strongText,
    fontSize: 22,
    fontFamily: DEFAULT_FONT_FAMILY,
    fontWeight: 600
  }),
  subtitleStyle: Object.freeze({
    color: DEFAULT_COLORS.mutedText,
    fontSize: 14,
    fontFamily: DEFAULT_FONT_FAMILY,
    fontWeight: "normal"
  })
});
const DEFAULTS = TITLE_DEFAULTS;
const TITLE_EDGE_CLEARANCE = 8;
// Measured text widths are estimates; a wrapped line keeps a small reserve.
const WRAP_RESERVE = 0.88;

export function validateTitleString(value, label, multiline = false) {
  validateNonEmptyString(value, label);
  if (multiline && value.split(/\r\n|\r|\n/u).every(line => line === "")) {
    throw new Error(`${label} requires at least one non-empty line.`);
  }
  if (!multiline && /\r|\n/u.test(value)) {
    throw new Error(`${label} does not accept explicit newlines.`);
  }
  return value;
}

function normalizeStyle(value, defaults, label) {
  if (value !== undefined && !isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
  const style = { ...defaults, ...(value ?? {}) };
  validateKeys(style, STYLE_OPTIONS, label);
  validateTextAlignment(style, label);
  validateTitleString(style.color, `${label} color`);
  validateTitleString(style.fontFamily, `${label} fontFamily`);
  validatePositiveFinite(style.fontSize, `${label} fontSize`);
  if (!(
    (typeof style.fontWeight === "string" && style.fontWeight.length > 0) ||
    Number.isFinite(style.fontWeight)
  )) {
    throw new TypeError(`${label} fontWeight must be a non-empty string or number.`);
  }
  if (style.fontStyle !== undefined) validateFontStyle(style.fontStyle, label);
  return style;
}

function normalizeConfig(args, defaults, { hasSubtitle }) {
  const position = args.position ?? defaults.position;
  const align = args.align ?? defaults.align;
  const offset = args.offset ?? defaults.offset;
  const gap = args.gap ?? defaults.gap;
  const alongOffset = args.alongOffset ?? defaults.alongOffset ?? 0;
  const titleStyle = normalizeStyle(
    args.titleStyle,
    defaults.titleStyle,
    "createTitle.titleStyle"
  );
  const subtitleStyle = normalizeStyle(
    args.subtitleStyle,
    defaults.subtitleStyle,
    "createTitle.subtitleStyle"
  );
  const maxWidth = args.maxWidth ?? defaults.maxWidth;
  const wrap = args.wrap ?? defaults.wrap ?? (maxWidth === undefined ? undefined : "word");
  // A stored lineHeight follows a font-size edit that would outgrow it.
  const lineHeight = args.lineHeight ?? (defaults.lineHeight === undefined ? undefined : Math.max(
    carryLineHeight(defaults.lineHeight, defaults.titleStyle?.fontSize, titleStyle.fontSize),
    hasSubtitle ? carryLineHeight(defaults.lineHeight, defaults.subtitleStyle?.fontSize, subtitleStyle.fontSize) : -Infinity
  ));
  const subtitleLineHeight = args.subtitleLineHeight === undefined
    ? carryLineHeight(defaults.subtitleLineHeight, defaults.subtitleStyle?.fontSize, subtitleStyle.fontSize)
    : args.subtitleLineHeight;
  if (!POSITIONS.includes(position)) {
    throw new Error(`Unsupported title position "${position}".`);
  }
  if (!ALIGNS.includes(align)) {
    throw new Error(`Unsupported title align "${align}".`);
  }
  if (!Number.isFinite(offset)) {
    throw new TypeError("Chart title offset must be a finite number.");
  }
  if (!Number.isFinite(alongOffset)) throw new TypeError("Chart title alongOffset must be a finite number.");
  validateNonNegativeFinite(gap, "Chart title gap");
  if (maxWidth !== undefined) {
    validatePositiveFinite(maxWidth, "Chart title maxWidth");
  }
  if (wrap !== undefined && !WRAPS.includes(wrap)) {
    throw new Error(`Unsupported title wrap "${wrap}".`);
  }
  if (maxWidth === undefined && (wrap !== undefined || lineHeight !== undefined)) {
    throw new Error("Chart title wrap and lineHeight require maxWidth.");
  }
  if (lineHeight !== undefined && (
    !Number.isFinite(lineHeight) ||
    lineHeight < titleStyle.fontSize ||
    (hasSubtitle && lineHeight < subtitleStyle.fontSize)
  )) {
    throw new RangeError("Chart title lineHeight must cover every visible fontSize.");
  }
  if (subtitleLineHeight !== undefined && (
    !Number.isFinite(subtitleLineHeight) ||
    subtitleLineHeight < subtitleStyle.fontSize
  )) {
    throw new RangeError("Chart subtitleLineHeight must cover subtitleStyle.fontSize.");
  }
  return {
    position,
    align,
    offset,
    alongOffset,
    gap,
    titleStyle,
    subtitleStyle,
    ...(subtitleLineHeight === undefined ? {} : { subtitleLineHeight }),
    ...(maxWidth === undefined ? {} : { maxWidth, wrap, ...(lineHeight === undefined
      ? {}
      : { lineHeight }) })
  };
}

export function normalizeTitleOptions(args) {
  validateOptionObject(args, OPTIONS, "createTitle");
  const text = validateTitleString(args.text, "Chart title text", true);
  const subtitle = args.subtitle === undefined
    ? undefined
    : validateTitleString(args.subtitle, "Chart subtitle", true);
  return {
    text,
    subtitle,
    ...normalizeConfig(args, DEFAULTS, { hasSubtitle: subtitle !== undefined })
  };
}

export function normalizeTitleEditOptions(args, previous, semanticTitle) {
  validateOptionObject(args, OPTIONS, "editTitle", {
    allowEmpty: false,
    emptyMessage: "editTitle requires at least one change.",
    emptyError: Error
  });
  const text = args.text === undefined
    ? semanticTitle.text
    : validateTitleString(args.text, "Chart title text", true);
  const subtitle = args.subtitle === false
    ? undefined
    : args.subtitle === undefined
      ? semanticTitle.subtitle
      : validateTitleString(args.subtitle, "Chart subtitle", true);
  if (args.subtitle !== undefined && args.subtitle !== false && typeof args.subtitle !== "string") {
    throw new TypeError("Chart subtitle must be a non-empty string or false.");
  }
  return {
    text,
    subtitle,
    config: normalizeConfig(args, previous, { hasSubtitle: subtitle !== undefined })
  };
}

export function requireTitleConfig(program) {
  if (program.titleConfig === undefined) {
    throw new Error("Title component requires chart title configuration.");
  }
  return program.titleConfig;
}

// A negative offset moves the title toward the plot, or past the Canvas edge
// when the title is placed from that edge (`layout: "strict"` top and left).
// Measured from what it was placed against, neither is cured by a margin or a
// larger Canvas: the refusal names the offset that is.
function offsetRefusal(position, offset, intrusion, overEdge) {
  if (!(offset < 0 && intrusion > 1e-9 && intrusion <= -offset + 1e-9)) return undefined;
  const least = Math.ceil(offset + intrusion);
  const distance = Math.round(intrusion * 100) / 100;
  return annotateError(new Error(`Chart title requires more ${position}-margin space. Its offset ${offset} moves it ` +
    `${distance} px ${overEdge ? "past the Canvas edge" : "over the plot"}, which no margin or larger Canvas cures. ` +
    `Use editTitle({ offset: ${least} }) or a larger offset.`), {
    code: "invalid-value", reason: overEdge ? "canvas-overflow" : "guide-collision", optionPath: "offset", use: "editTitle",
    requiresExplicitCanvas: true, ...(overEdge ? { canvasOverflow: { top: 0, right: 0, bottom: 0, left: 0, [position]: intrusion } } : {})
  });
}

function validateLayout(position, titleBounds, plot, canvas, deferCanvasFit, offset, anchor) {
  if (!deferCanvasFit && !textBoundsFitCanvas(titleBounds, canvas)) {
    const beyond = { top: -titleBounds.top, left: -titleBounds.left,
      bottom: titleBounds.bottom - canvas.height, right: titleBounds.right - canvas.width }[position];
    // A title that runs past a side edge needs width, not margin on its edge.
    const across = ["top", "bottom"].includes(position) ? ["left", "right"] : ["top", "bottom"];
    const sides = across.filter(side => ({ top: -titleBounds.top, left: -titleBounds.left,
      bottom: titleBounds.bottom - canvas.height, right: titleBounds.right - canvas.width })[side] > 1e-9);
    throw (anchor === "edge" ? offsetRefusal(position, offset, beyond, true) : undefined) ??
      canvasOverflowError(beyond > 1e-9 || sides.length === 0 ? `Chart title requires more ${position}-margin space.`
        : `Chart title extends past the ${sides.join(" and ")} edge${sides.length > 1 ? "s" : ""} of the Canvas.`, [titleBounds], canvas);
  }
  const intrusion = {
    top: titleBounds.bottom - plot.y,
    bottom: plot.y + plot.height - titleBounds.top,
    left: titleBounds.right - plot.x,
    right: plot.x + plot.width - titleBounds.left
  }[position];
  if (intrusion > 0) {
    throw (anchor === "plot" ? offsetRefusal(position, offset, intrusion, false) : undefined) ??
      annotateError(new Error(`Chart title requires more ${position}-margin space.`), { reason: "guide-space" });
  }
}

export function resolveTitleLayout(program, config) {
  const plot = resolveGraphicBounds(program);
  const canvas = findCanvasGraphic(program);
  if (
    plot === undefined ||
    ![plot.x, plot.y, plot.width, plot.height].every(Number.isFinite) ||
    canvas?.type !== "canvas" ||
    !Number.isFinite(canvas.properties.width) ||
    !Number.isFinite(canvas.properties.height)
  ) {
    throw new Error("Chart title layout requires Canvas bounds and dimensions.");
  }
  const texts = {
    text: validateTitleString(program.semanticSpec.title.text, "Chart title text", true),
    subtitle: program.semanticSpec.title.subtitle === undefined
      ? undefined
      : validateTitleString(
          program.semanticSpec.title.subtitle,
          "Chart subtitle", true
        )
  };
  const automatic = program.materializationConfigs.canvas?.plot !== undefined || program.materializationConfigs.canvas?.responsive !== undefined;
  const near = ["top", "left"].includes(config.position);
  const horizontal = ["top", "bottom"].includes(config.position);
  let block = buildTitleReadingBlock(texts, config, program.materializationConfigs.textMetrics);
  const frame = guideTextFrame(program);
  if (config.maxWidth === undefined && frame !== undefined) {
    // A layout that sizes its own guides wraps a line longer than the side of
    // the Canvas it runs along, across for a top or bottom title and down for
    // a left or right one; around an exact plot that side is the plot and the
    // margins its author gave. The authored config keeps no maxWidth, so a
    // larger Canvas shows the line whole again.
    const [start, length, origin, extent] = horizontal ? [plot.x, plot.width, frame.left, frame.width]
      : [plot.y, plot.height, frame.top, frame.height];
    const anchor = alignedTextAnchor(start, length, config.align) + (config.alongOffset ?? 0) - origin;
    const room = (config.align === "right" ? anchor
      : config.align === "center" ? 2 * Math.min(anchor, extent - anchor)
      : extent - anchor) - TITLE_EDGE_CLEARANCE;
    // A line that fits stays whole; a wrapped one keeps the reserve.
    if (block.width > room && room >= MINIMUM_WRAPPED_TITLE_WIDTH) {
      block = buildTitleReadingBlock(texts, { ...config, maxWidth: room * WRAP_RESERVE, wrap: config.wrap ?? "word" },
        program.materializationConfigs.textMetrics);
    }
  }
  let titleEdge = horizontal ? plot.y + (near ? 0 : plot.height)
    : plot.x + (near ? 0 : plot.width);
  if (automatic) {
    const occupied = resolveGuideCollisionBlocks(program.graphicSpec, program.guideConfigs,
      undefined, program.materializationConfigs.textMetrics, program.markConfigs).filter(item => item.position === config.position);
    const key = horizontal ? (near ? "top" : "bottom") : (near ? "left" : "right");
    for (const item of occupied) titleEdge = near ? Math.min(titleEdge, item.bounds[key]) : Math.max(titleEdge, item.bounds[key]);
    titleEdge += (near ? -1 : 1) * (16 + config.offset);
  }
  let component;
  if (horizontal) {
    const x = alignedTextAnchor(plot.x, plot.width, config.align) + (config.alongOffset ?? 0);
    const blockTop = automatic ? titleEdge - (near ? block.height : 0)
      : config.position === "top"
      ? 16 + config.offset
      : plot.y + plot.height + config.offset;
    const left = x - (config.align === "right" ? block.width : config.align === "center" ? block.width / 2 : 0);
    component = (lines, centers, style) => ({
      lines,
      x: style.align === undefined ? x : alignedTextAnchor(left, block.width, style.align),
      y: centers.map(value => blockTop + value),
      textAlign: style.align ?? config.align,
      rotation: 0,
      explicitRotation: config.position !== "top" || lines.length > 1
    });
  } else {
    const rotation = config.position === "left" ? -Math.PI / 2 : Math.PI / 2;
    const y = alignedTitleAnchor(plot.y, plot.height, block.width, config.align) + (config.alongOffset ?? 0);
    const edge = automatic ? titleEdge + (near ? -block.height : block.height)
      : config.position === "left"
      ? 16 + config.offset
      : canvas.properties.width - 16 + config.offset;
    const mapX = value => config.position === "left" ? edge + value : edge - value;
    component = (lines, centers, style) => ({
      lines,
      x: centers.map(mapX),
      y: y + Math.sin(rotation) * (style.align === "left" ? -block.width / 2 : style.align === "right" ? block.width / 2 : 0),
      textAlign: style.align ?? "center",
      rotation,
      explicitRotation: true
    });
  }
  const title = component(block.titleLines, block.titleCenters, config.titleStyle);
  const subtitle = block.subtitleLines.length === 0
    ? undefined
    : component(block.subtitleLines, block.subtitleCenters, config.subtitleStyle);
  const titleBounds = unionTitleBounds([
    resolveTitleComponentBounds(title, config.titleStyle, program.materializationConfigs.textMetrics),
    ...(subtitle === undefined
      ? []
      : [resolveTitleComponentBounds(subtitle, config.subtitleStyle, program.materializationConfigs.textMetrics)])
  ]);
  validateLayout(
    config.position,
    titleBounds,
    plot,
    canvas.properties,
    program.context.responsiveMeasuring === true,
    config.offset,
    // What the offset is measured from on the title's side; a Canvas that
    // adopts the measured layout on refusal places it from the plot instead.
    automatic ? "plot" : canAdoptMeasuredLayout(program) ? "measured"
      : config.position === "bottom" ? "plot" : ["top", "left"].includes(config.position) ? "edge" : "canvas"
  );
  return { title, subtitle, bounds: titleBounds };
}
