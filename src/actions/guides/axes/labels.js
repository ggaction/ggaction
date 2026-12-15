import { scaleFieldFormat } from "../../../selectors/datasets.js";
import { annotateError } from "../../../core/diagnostics.js";
import { valuesFromTickConfig, assertGuideValuesInDomain } from "../../../materialization/guides/tickValues.js";
import { inferHistogramBoundaries } from "../tickValues.js";
import { withDeferredAxisLabelSync } from "../../../materialization/guides/axisLabelSync.js";
import { assertAxisFrame, previewAxisFrame } from "./frame.js";
import { canvasAdoptsLabelFallback, normalizeResponsiveLabels } from "../../../grammar/responsiveLabels.js";
import { resolveAxisLabelCandidates } from "../../../materialization/axisLabelCandidates.js";
import { materializeTextFont } from "../../../materialization/textFont.js";
import { axisTitleAllowsLabelOverlap, axisTitleFollowsLabels } from "../../../grammar/axisTextPlacement.js";
import { hasAdoptedLayout, keepsAuthoredGuideOffsets } from "../../../materialization/guides/adoptedLayout.js";

// Outside an exact layout an authored title offset outside the axis is a
// minimum, so that title moves with its labels exactly as an inferred or
// label-relative one does.
function axisTitleYieldsToLabels(program, titleConfig) {
  return axisTitleFollowsLabels(titleConfig) ||
    titleConfig !== undefined && !axisTitleAllowsLabelOverlap(titleConfig) && (hasAdoptedLayout(program) ||
      !keepsAuthoredGuideOffsets(program) && typeof titleConfig.offset === "number" && titleConfig.offset >= 0);
}
import { selectCartesianAxis, axisTargetArgs } from "../../../selectors/axes.js";
import { axisGraphicIds, hasPendingAxisTitleRematerialization } from "../../../materialization/guides/resources.js";
import { axisThemeTypography, axisThemeOffset } from "../../theme/state.js";
import { validateAxisLabelFlushThreshold, validateAxisTextPlacement } from "../../../grammar/axisTextPlacement.js";
import { withGuideLayoutValidation } from "../../../materialization/guides/layout.js";
import { action } from "../../../core/action.js";
import { duplicateGuide, guideBinding } from "../singular.js";
import { carryLineHeight } from "../../../core/font.js";
import { validateUserId } from "../../../core/identifiers.js";
import {
  sameOrderedValues,
  validateGeneratedItemLimit,
  validateTextStyle,
  validateOptionObject,
  validateNonNegativeFinite,
  validatePositiveFinite
} from "../../../core/validation.js";
import { resolveCartesianAxisFrameBounds } from "../../../materialization/coordinateBounds.js";
import { isTransformedScaleType } from "../../../grammar/scales/index.js";
import { validateTickRounding } from "../../../grammar/ticks.js";
import { resolveRotation } from "../../../grammar/rotation.js";
import { replaceGraphicItems } from "../../primitives/editGraphics.js";

import { AXIS_LABEL_FONT_WEIGHT, AXIS_LABEL_FONT_SIZES, DEFAULT_COLORS, DEFAULT_FONT_FAMILY } from
  "../../../theme/defaults.js";
import { defaultAxisPosition, validateAxisFormat, validateAxisPosition } from "./policy.js";
import { findCanvasGraphic, resolvePlotGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { resolveConcreteGraphicBounds } from
  "../../../grammar/schemas/graphicBounds.js";
import {
  normalizeDisplayLabelMap,
  normalizeDisplayColorMap,
  resolveDisplayLabelColor
} from "../../../grammar/displayLabels.js";

const OPTIONS = [
  "target", "scale", "position", "count", "values", "rounding", "offset", "format", "color",
  "fontSize", "fontFamily", "fontWeight", "rotation", "maxWidth", "wrap",
  "lineHeight", "overlap", "labelMap", "alongOffset", "flush", "flushThreshold", "colorMap", "align", "responsive"
];

const DEFAULTS = Object.freeze({
  count: 5,
  color: DEFAULT_COLORS.text,
  fontSize: AXIS_LABEL_FONT_SIZES.cartesian,
  fontFamily: DEFAULT_FONT_FAMILY,
  fontWeight: AXIS_LABEL_FONT_WEIGHT,
  rotation: 0,
  overlap: "error"
});
export { DEFAULTS as CARTESIAN_AXIS_LABEL_DEFAULTS };
export const cartesianAxisLabelOffset = channel => channel === "x" ? 18 : 12;

function normalizeLabelLayout(config, args, operation) {
  const next = { ...config };
  delete next.responsiveResult;
  if (Object.hasOwn(args, "responsive")) {
    // false removes the policy and "auto" returns to the default (none authored);
    // true is the default policy. Any Canvas measures it.
    if (args.responsive === false || args.responsive === "auto") delete next.responsive;
    else next.responsive = normalizeResponsiveLabels(args.responsive === true ? {} : args.responsive);
  }
  next.rotation = Object.hasOwn(args, "rotation")
    ? resolveRotation(args.rotation, `${operation} rotation`)
    : next.rotation ?? 0;
  next.overlap ??= "error";
  if (args.maxWidth === false) {
    if (Object.hasOwn(args, "wrap") || Object.hasOwn(args, "lineHeight")) {
      throw new Error(`${operation} cannot combine maxWidth false with wrap or lineHeight.`);
    }
    delete next.maxWidth;
    delete next.wrap;
    delete next.lineHeight;
  } else if (next.maxWidth !== undefined) {
    next.wrap ??= "word";
  }
  return next;
}

export { validateTextStyle as validateAxisTextStyle };

function validateOptions(args, operation, create) {
  validateTickRounding(args.rounding, !Object.hasOwn(args, "rounding"));
  if (Object.hasOwn(args, "rounding") && Object.hasOwn(args, "values")) {
    throw new Error(`${operation} cannot use rounding and values together.`);
  }
  validateAxisTextPlacement(args);
  validateAxisLabelFlushThreshold(args.flushThreshold, { allowReset: true });
  validateOptionObject(
    args,
    create ? OPTIONS : OPTIONS.filter(key => key !== "scale"),
    operation
  );
  if (Object.hasOwn(args, "flush") && typeof args.flush !== "boolean") throw new TypeError("Label flush must be a boolean.");
  if (Object.hasOwn(args, "alongOffset") && !Number.isFinite(args.alongOffset)) throw new TypeError("Label alongOffset must be a finite number.");
  if (Object.hasOwn(args, "count") && Object.hasOwn(args, "values")) {
    throw new Error(`${operation} cannot use count and values together.`);
  }
}

function validateConfig(channel, config) {
  validateAxisTextPlacement(config);
  validateAxisPosition(channel, config.position);
  if (config.mode === "count") {
    if (!Number.isInteger(config.count) || config.count <= 0) throw new RangeError("Label count must be a positive integer.");
    validateGeneratedItemLimit(config.count, "Label count");
  }
  if (
    config.mode === "values" &&
    (!Array.isArray(config.values) || !config.values.every(value =>
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    ))
  ) throw new TypeError("Label values must be nominal values or finite numbers.");
  if (config.mode === "values") {
    validateGeneratedItemLimit(config.values.length, "Label value count");
  }
  if (config.alongOffset !== undefined && !Number.isFinite(config.alongOffset)) throw new TypeError("Label alongOffset must be a finite number.");
  validateNonNegativeFinite(config.offset, "Label offset");
  validateTextStyle(config, "Label");
  validateAxisFormat(config.format);
  validateAxisLabelFlushThreshold(config.flushThreshold);
  if (config.flush === true && config.rotation !== 0) throw new Error("Label flush requires unrotated Cartesian labels.");
  if (!Number.isFinite(config.rotation)) {
    throw new TypeError("Label rotation must resolve to finite radians.");
  }
  if (config.maxWidth !== undefined) {
    validatePositiveFinite(config.maxWidth, "Label maxWidth");
    if (!["word", "character"].includes(config.wrap)) {
      throw new Error(`Unsupported axis label wrap "${config.wrap}".`);
    }
  } else if (config.wrap !== undefined) {
    // A wrap without a width wraps at the room each label has along the axis.
    if (!["word", "character"].includes(config.wrap)) {
      throw annotateError(new Error(`Unsupported axis label wrap "${config.wrap}".`),
        { code: "invalid-value", reason: "bad-value", optionPath: "wrap", candidates: ["word", "character"] });
    }
  } else if (config.lineHeight !== undefined) {
    throw annotateError(new Error("Axis label lineHeight requires wrap or maxWidth."),
      { code: "invalid-option", reason: "role-missing", optionPath: "lineHeight", candidates: ["wrap", "maxWidth"] });
  }
  if (config.lineHeight !== undefined && (
    !Number.isFinite(config.lineHeight) || config.lineHeight < config.fontSize
  )) {
    throw new RangeError("Axis label lineHeight must cover fontSize.");
  }
  if (!["error", "allow"].includes(config.overlap)) {
    throw new Error(`Unsupported axis label overlap policy "${config.overlap}".`);
  }
}

function normalizeAxisLabelConfig(program, config, args, operation) {
  const next = { ...config };
  // "auto" labels show values in the format their field declared with its data.
  if (next.format === "auto" || next.format === undefined) {
    const declared = scaleFieldFormat(program, next.scale);
    if (declared !== undefined) next.format = declared;
  }
  if (args.flushThreshold === "auto") delete next.flushThreshold;
  for (const [property, normalize] of [
    ["labelMap", normalizeDisplayLabelMap],
    ["colorMap", normalizeDisplayColorMap]
  ]) {
    if (!Object.hasOwn(args, property)) continue;
    if (args[property] === "auto") delete next[property];
    else next[property] = normalize(args[property], `${operation} ${property}`);
  }
  validateAxisLabelMapScale(next, program.resolvedScales[config.scale], operation);
  return next;
}

function validateAxisLabelMapScale(config, scale, operation = "Axis") {
  if (["ordinal", "band", "point"].includes(scale?.type)) return;
  for (const property of ["labelMap", "colorMap"]) {
    if (config[property] !== undefined &&
        !config[property].every(entry => Number.isFinite(entry.value))) {
      throw new TypeError(`${operation} continuous ${property} values must be finite numbers or timestamps.`);
    }
  }
}

const SAMPLE_OPTIONS = Object.freeze(["count", "values", "rounding"]);

function sharesTickSample(ticks, config) {
  if (ticks.scale !== config.scale || ticks.mode !== config.mode) return false;
  if (config.mode === "count") {
    return ticks.count === config.count && (ticks.rounding ?? "ceiling") === (config.rounding ?? "ceiling");
  }
  return sameOrderedValues(ticks.values, config.values);
}

function assertTickCompatibility(ticks, config, operation) {
  if (!ticks) return;
  if (ticks.scale !== config.scale || ticks.mode !== config.mode) throw new Error(`${operation} conflicts with axis ticks.`);
  if (config.mode === "count" && ticks.count !== config.count) throw new Error(`${operation} conflicts with axis ticks.`);
  if (config.mode === "count" && (ticks.rounding ?? "ceiling") !== (config.rounding ?? "ceiling")) {
    throw new Error(`${operation} conflicts with axis tick rounding.`);
  }
  if (config.mode === "values" && !sameOrderedValues(ticks.values, config.values)) throw new Error(`${operation} conflicts with axis ticks.`);
}

export function resolveAxisLabels(program, channel, config, axisId = channel) {
  const scale = program.resolvedScales[config.scale];
  const bounds = resolveCartesianAxisFrameBounds(program, channel, config.position, config.scale, axisId);
  const discrete = ["ordinal", "band", "point"].includes(scale?.type);
  validateAxisLabelMapScale(config, scale);
  if ((
    !["linear", "time", "ordinal", "band", "point"].includes(scale?.type) &&
    !isTransformedScaleType(scale?.type)
  ) || !bounds) throw new Error("Axis labels require a supported resolved scale and Canvas bounds.");
  if (discrete && config.mode !== "values") throw new Error("Discrete axis labels require explicit or inferred values, not count.");
  const values = valuesFromTickConfig(program, config);
  validateGeneratedItemLimit(values.length, "Label value count");
  if (discrete) {
    const domainValues = new Set(scale.domain);
    if (!values.every(value => domainValues.has(value))) throw new RangeError("Label values must be inside the scale domain.");
  } else {
    const low = Math.min(...scale.domain), high = Math.max(...scale.domain);
    if (!values.every(value => value >= low && value <= high)) throw new RangeError("Label values must be inside the scale domain.");
  }
  const title = program.graphicSpec.objects[axisGraphicIds(channel, axisId)[3]]
    ? resolveConcreteGraphicBounds(program.graphicSpec, axisGraphicIds(channel, axisId)[3], program.materializationConfigs.textMetrics)
    : undefined;
  const titleConfig = program.guideConfigs.axis?.[axisId]?.title;
  const canvasConfig = program.materializationConfigs.canvas;
  const { labelBounds, ...resolved } = resolveAxisLabelCandidates({
    values, scale, config, channel, axisId, bounds,
    profile: program.materializationConfigs.textMetrics,
    canvas: findCanvasGraphic(program)?.properties,
    edgeAligned: canvasConfig?.plot !== undefined || canvasConfig?.responsive !== undefined,
    // Around an exact plot the Canvas grows instead: the plot is its own minimum.
    responsive: canvasConfig?.responsive ?? (canvasConfig?.plot === undefined ? undefined : { minPlotSize: canvasConfig.plot }),
    margin: canvasConfig?.margin,
    measuring: program.context.responsiveMeasuring === true,
    adopted: canvasAdoptsLabelFallback(canvasConfig),
    titleBounds: title && !axisTitleAllowsLabelOverlap(titleConfig) && !axisTitleYieldsToLabels(program, titleConfig) &&
      !hasPendingAxisTitleRematerialization(program, channel, axisId) ? title : undefined
  });
  return resolved;
}

export function resolveAxisLabelEditConfig(program, channel, args, axisId = channel) {
  const op = channel === "x" ? "editXAxisLabels" : "editYAxisLabels";
  validateOptions(args, op, false);
  const previous = program.guideConfigs.axis?.[axisId]?.labels;
  if (!previous) throw new Error(`${op} requires label configuration.`);
  const explicitMode = Object.hasOwn(args, "values") || Object.hasOwn(args, "count");
  const ticks = program.guideConfigs.axis?.[axisId]?.ticks;
  const inferredValues = !explicitMode && previous.inferredValues === true &&
    ticks?.mode === "values"
    ? ticks.values
    : undefined;
  const mode = Object.hasOwn(args, "values") || inferredValues !== undefined
    ? "values"
    : Object.hasOwn(args, "count") ? "count" : previous.mode;
  let config = normalizeLabelLayout({
    ...previous,
    ...args,
    ...(inferredValues === undefined ? {} : { values: inferredValues }),
    ...(explicitMode ? { inferredValues: false } : {}),
    mode
  }, args, op);
  config = normalizeAxisLabelConfig(program, config, args, op);
  if (!Object.hasOwn(args, "lineHeight") && config.lineHeight !== undefined) {
    config.lineHeight = carryLineHeight(config.lineHeight, previous.fontSize, config.fontSize);
  }
  if (mode === "values") {
    delete config.count;
    if (!Object.hasOwn(args, "rounding")) delete config.rounding;
  } else delete config.values;
  validateConfig(channel, config);
  if (Object.hasOwn(args, "values")) assertGuideValuesInDomain(program.resolvedScales[config.scale], config.values, "Label", program);
  return config;
}

function makeEdit(channel) {
  const op = channel === "x" ? "editXAxisLabels" : "editYAxisLabels";
  return action({ op, description: `Edit concrete ${channel}-axis labels.` }, withGuideLayoutValidation(function (args = {}) {
    validateOptions(args, op, false);
    const requested = args;
    const selected = selectCartesianAxis(this, channel, args, { create: false });
    const axisId = selected.id; args = selected.options;
    const id = axisGraphicIds(channel, axisId)[2];
    if (this.graphicSpec.objects[id]?.type !== "text") {
      return this[channel === "x" ? "createXAxisLabels" : "createYAxisLabels"](requested);
    }
    let program = this;
    let config = resolveAxisLabelEditConfig(program, channel, args, axisId);
    let ticks = program.guideConfigs.axis?.[axisId]?.ticks;
    const sample = Object.fromEntries(SAMPLE_OPTIONS.filter(key => Object.hasOwn(args, key)).map(key => [key, args[key]]));
    if (ticks !== undefined && Object.keys(sample).length > 0 && !sharesTickSample(ticks, config)) {
      // Ticks and labels share one sample decision. The ticks take it first;
      // these labels then apply it together with their own options.
      const editTicks = channel === "x" ? "editXAxisTicks" : "editYAxisTicks";
      program = withDeferredAxisLabelSync(program, axisId,
        candidate => candidate[editTicks]({ ...axisTargetArgs(axisId, channel), ...sample }));
      config = resolveAxisLabelEditConfig(program, channel, args, axisId);
      ticks = program.guideConfigs.axis[axisId].ticks;
    }
    assertTickCompatibility(ticks, config, op);
    const resolved = resolveAxisLabels(program, channel, config, axisId);
    let next = program._withGuideConfig(axisId, "labels", { ...config,
      ...(resolved.responsiveResult === undefined ? {} : { responsiveResult: resolved.responsiveResult }) });
    const properties = {
      length: resolved.text.length,
      x: resolved.x,
      y: resolved.y,
      text: resolved.text,
      fill: config.colorMap === undefined ? config.color
        : resolved.text.map((_, index) => resolveDisplayLabelColor(
          resolved.values[resolved.groups[index]], config.colorMap, config.color)),
      fontSize: config.fontSize,
      fontFamily: config.fontFamily,
      fontWeight: config.fontWeight,
      textAlign: resolved.textAlign,
      textBaseline: resolved.textBaseline
    };
    const rotation = resolved.responsiveResult?.rotation ?? config.rotation;
    if (rotation !== 0) properties.rotation = rotation;
    for (const [property, value] of Object.entries(properties)) {
      next = next.editGraphics({ target: id, property, value });
    }
    // Labels that turned and are upright again carry no rotation, as labels
    // that never turned do: a Canvas narrowed and widened back draws them as
    // they were.
    const labels = next.graphicSpec.objects[id];
    if (rotation === 0 && labels.items.some(item => Object.hasOwn(item.properties, "rotation"))) {
      next = replaceGraphicItems(next, id, labels.type, labels.items.map(({ identity, properties: { rotation: _turned, ...upright } }) =>
        ({ type: labels.type, properties: upright, ...(identity === undefined ? {} : { identity }) })));
    }
    next = materializeTextFont(next, id);
    const titleConfig = next.guideConfigs.axis?.[axisId]?.title;
    if (axisTitleYieldsToLabels(next, titleConfig) && next.context.pendingRelativeTitleAxis !== axisId) {
      const editTitle = channel === "x" ? "editXAxisTitle" : "editYAxisTitle";
      next = next[editTitle](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
    }
    return next;
  }));
}

const editXAxisLabels = /* @__PURE__ */ makeEdit("x");
const editYAxisLabels = /* @__PURE__ */ makeEdit("y");

function makeCreate(channel) {
  const op = channel === "x" ? "createXAxisLabels" : "createYAxisLabels";
  const edit = channel === "x" ? "editXAxisLabels" : "editYAxisLabels";
  return action({ op, description: `Create concrete ${channel}-axis labels.` }, withGuideLayoutValidation(function (args = {}) {
    validateOptions(args, op, true);
    const selected = selectCartesianAxis(this, channel, args, { create: true });
    const axisId = selected.id; args = selected.options;
    const scale = validateUserId(args.scale ?? channel, "Scale id");
    const guideScale = this.semanticSpec.guides.axis?.[axisId]?.scale;
    if (guideScale && guideScale !== scale) throw new Error(`${op} conflicts with the existing axis scale.`);
    const id = axisGraphicIds(channel, axisId)[2];
    if (this.graphicSpec.objects[id]) throw duplicateGuide(`${op} requires missing axis labels.`, edit, guideBinding(this, "axis", axisId, "labels"));
    const ticks = this.guideConfigs.axis?.[axisId]?.ticks;
    const hasValues = Object.hasOwn(args, "values");
    const hasCount = Object.hasOwn(args, "count");
    const resolvedScale = this.resolvedScales[scale];
    // Labels made without ticks take the values the axis's own ticks would:
    // a discrete domain, or a histogram's bin boundaries.
    const inferredDiscreteValues = !hasValues && !hasCount && ticks === undefined
      ? ["ordinal", "band", "point"].includes(resolvedScale?.type)
        ? resolvedScale.domain
        : inferHistogramBoundaries(this, channel, scale)
      : undefined;
    const mode = hasValues || inferredDiscreteValues !== undefined
      ? "values"
      : hasCount ? "count" : ticks?.mode ?? "count";
    let config = normalizeLabelLayout({
      scale,
      position: defaultAxisPosition(channel),
      offset: axisThemeOffset(this.materializationConfigs.theme, "labels") ?? cartesianAxisLabelOffset(channel),
      format: "auto",
      color: DEFAULTS.color,
      fontSize: DEFAULTS.fontSize,
      fontFamily: DEFAULTS.fontFamily,
      fontWeight: DEFAULTS.fontWeight,
      ...axisThemeTypography(this.materializationConfigs.theme, "labels"),
      rotation: DEFAULTS.rotation,
      overlap: DEFAULTS.overlap,
      ...(ticks?.rounding === undefined ? {} : { rounding: ticks.rounding }),
      ...args,
      inferredValues: !hasValues && !hasCount &&
        (ticks?.inferredValues === true || inferredDiscreteValues !== undefined),
      mode
    }, args, op);
    config = normalizeAxisLabelConfig(this, config, args, op);
    if (mode === "values") {
      config.values ??= ticks?.values ?? inferredDiscreteValues;
      if (!Object.hasOwn(args, "rounding")) delete config.rounding;
    } else {
      config.count ??= ticks?.count ?? DEFAULTS.count;
    }
    validateConfig(channel, config);
    if (hasValues) assertGuideValuesInDomain(resolvedScale, config.values, "Label", this);
    assertTickCompatibility(ticks, config, op);
    resolveAxisLabels(this, channel, config, axisId);
    assertAxisFrame(previewAxisFrame(this, channel, axisId, { scale }, { labels: true }));
    return this.editSemantic({ property: `guide.axis.${axisId}.scale`, value: scale })
      .createGraphics({
        id,
        type: "text",
        length: 0,
        ...resolvePlotGraphicPlacement(this)
      })
      ._withGuideConfig(axisId, "labels", config)[edit](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
  }));
}

const createXAxisLabels = /* @__PURE__ */ makeCreate("x");
const createYAxisLabels = /* @__PURE__ */ makeCreate("y");

export function registerAxisLabelActions(Class) {
  Class.prototype.editXAxisLabels = editXAxisLabels;
  Class.prototype.editYAxisLabels = editYAxisLabels;
  Class.prototype.createXAxisLabels = createXAxisLabels;
  Class.prototype.createYAxisLabels = createYAxisLabels;
}
