import { isPlainObject } from "../../../core/immutable.js";
import { fieldTitle } from "../../../selectors/datasets.js";
import { annotateError, getErrorDetails, nothingStated } from "../../../core/diagnostics.js";
import { isGuideSpaceError } from "../../../materialization/guides/adoptedLayout.js";
import { resolveSizeLegendLayout } from "../../../materialization/guides/legendSamples.js";
import { conditionalLegendLayer } from "../../../materialization/legendEncodings.js";
import {colorSizeChannels} from "../../../grammar/colorSizeLegend.js";
import { splitGuideVisibility, patchGuideVisibility } from "../../../materialization/guides/visibility.js";
import { patchLegendItemsOffset } from "../../../grammar/legendItemsOffset.js";
import {resolveColorSizeEdit,createColorSizeLegendFromConfig} from './colorSize.js';
import {prepareLegendSpacingEdit,patchLegendSpacing,validateLegendSpacing} from "../../../grammar/legendSpacing.js";
import {patchLegendClipHeight, validateLegendClip} from "../../../grammar/legendClip.js";
import { validateLegendCombine, validateMappedSizeShapeSymbol, LEGEND_COMBINATION_CHANNELS } from "../../../grammar/legendCombinations.js";
import { legendBlockDescriptors } from "./target.js";
import { editFacetParentLegend } from "../../../materialization/facetGuides/edit.js";
import { localLegendPosition, localLegendPlacement } from "../../../materialization/legendGroups.js";
import { mergeLegendTitleStyle } from "../../../grammar/legendTitleStyle.js";
import { recordLegendOffsetIntent } from "./group.js";
import { OFFSET_RESET, legendOffsetDefault } from "../offsetReset.js";
import { sizeShapeChannels } from "./combine.js";
import { prepareLegendGroup, sharedLegendPlacement } from "./group.js";
import { PLOT_LEGEND_POSITIONS } from "../../../layout/legend.js";
import { carriedLegendSettings } from "./carriedSettings.js";
import { withGuideLayoutValidation } from "../../../materialization/guides/layout.js";
import { resolveLegendStepConfig } from "./creation.js";
import { normalizeLegendOrder } from "../../../grammar/categoryOrder.js";
import { resolveDefinition } from "./categorical/resolve.js";
import { action } from "../../../core/action.js";
import {
  validateOptionObject
} from "../../../core/validation.js";
import { normalizeLegendOverflow, normalizeOptions } from "./categorical/options.js";
import { resolveLegendSymbol } from "./categorical/recipes.js";
import { resolveLayout } from "./categorical/layout.js";
import { resolveLegendCreationPlan } from "./categorical/actions.js";
import { categoricalSymbolIds, reconcileCategoricalSymbols, createCategoricalLegendFromConfig, resolveCategoricalLegendRevision, removeLegendKinds } from "./lifecycle.js";
import { normalizeColorSymbols } from "./continuous/colorSymbols.js";
import { readLegendSampling } from "../../../grammar/legendSampling.js";
import { createGradientLegendFromConfig } from "./continuous/gradient.js";
import { normalizeLegendGradient } from "../../../grammar/legendGradient.js";
import { normalizeItemLegendLayout, normalizeLegendBorder, normalizeLegendTextOptions, normalizeLegendTitleOptions, normalizeContinuousLegend } from "./continuous/common.js";
import { normalizeOpacitySymbol, createOpacityLegendFromConfig } from "./continuous/opacity.js";
import { normalizeIntervalLegend, resolveIntervalConfig, resolveIntervalLayout, createIntervalLegendFromConfig } from "./continuous/interval.js";
import {
  createStrokeGradientLegendFromConfig,
  createStrokeIntervalLegendFromConfig,
  resolveStrokeIntervalConfig,
  resolveStrokeIntervalLayout
} from "./continuous/stroke.js";
import { findLegendLayer as findLayer } from "../../../materialization/legendEncodings.js";
import { resolveLegendGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { resolveLegendBlock, resolveLegendTarget, validateLegendChannels } from "./target.js";
import { legendTargets } from "../../../materialization/legendTargets.js";
import { missingGuide } from "../singular.js";
import { isEnumeratedSizeScaleType } from "../../../grammar/scales/index.js";
import { SIZE_LEGEND_LABELS, SIZE_LEGEND_TITLE_STYLE, createSizeLegendFromConfig } from "./size.js";
import {
  STROKE_WIDTH_LEGEND_LABELS,
  STROKE_WIDTH_LEGEND_TITLE_STYLE,
  resolveStrokeWidthLegendLayout,
  createStrokeWidthLegendFromConfig
} from "./strokeWidth.js";
import { normalizeLegendSampling } from "../../../grammar/legendSampling.js";
import { patchLegendBlockOverride } from "./blocks.js";
import { LEGEND_POSITIONS } from "../../../core/vocabulary.js";
import { planLegendBlockTransitions } from "./transition.js";

const OPTIONS = Object.freeze([
  "target", "channel", "channels", "position", "layout", "align", "direction", "columns", "offset", "alongOffset",
  "titlePosition", "title", "symbol", "labels", "titleStyle", "itemGap", "rowPadding", "titlePadding",
  "border", "count", "values", "gradient", "representation", "order", "overflow", "blockLayout", "at", "combine", "clipHeight", "itemsOffset"
]);

// A symbol style written after one the author gave revises it: what it
// leaves out stays as they set it (a whole symbol, with layers, replaces it).
function revisedSymbol(previous, requested) {
  if (!isPlainObject(requested) || Object.hasOwn(requested, "layers") || previous.inferredSymbol !== false ||
    !Array.isArray(previous.symbol?.layers) || previous.symbol.layers.length !== 1) return requested;
  const { type, ...style } = previous.symbol.layers[0];
  return requested.type !== undefined && requested.type !== type ? requested : { ...style, ...requested };
}

function mergeObject(previous, patch) {
  return patch === undefined
    ? previous
    : { ...previous, ...patch };
}

function mergeBorder(previous, patch) {
  if (patch === undefined) return previous;
  if (patch === false || patch === true) return patch;
  return previous === false ? patch : { ...previous, ...patch };
}

function reconcileGraphic(program, id, shouldExist, definition) {
  const exists = program.graphicSpec.objects[id] !== undefined;
  if (exists && !shouldExist) return program.editGraphics({ target: id, remove: true });
  if (!exists && shouldExist) {
    return program.createGraphics({
      id,
      ...definition,
      ...resolveLegendGraphicPlacement(program, {
        ...(definition.before === undefined ? {} : { before: definition.before }),
        ...(definition.after === undefined ? {} : { after: definition.after })
      })
    });
  }
  return program;
}

function resolveColorRepresentationEdit(program, previous, args) {
  const representation = args.representation ?? previous.representation ?? "gradient";
  if (!["gradient", "symbols"].includes(representation)) throw new Error("Legend representation must be gradient or symbols.");
  const allowed = ["target", "representation", "position", "align", "offset", "title", "labels", "titleStyle", "titlePosition", "border", "count", "values", ...(representation === "symbols" ? ["symbol", "itemGap", "layout", "direction", "columns"] : ["gradient", "direction"])];
  for (const key of Object.keys(args)) if (!allowed.includes(key)) throw new Error(`Color ${representation} legend does not accept ${key}.`);
  const switching = (previous.representation ?? "gradient") !== representation;
  const titleMode = args.title;
  const title = titleMode === "auto" ? (layer => fieldTitle(program, layer?.data, layer?.encoding?.color?.field))(findLayer(program, previous.target)) : typeof titleMode === "string" ? titleMode : previous.title;
  const carried = carriedLegendSettings(previous, args);
  const common = {
    target: previous.target, position: args.position ?? previous.position,
    align: args.align ?? carried.align, offset: args.offset ?? previous.offset,
    title, labels: mergeObject(previous.labels, args.labels), titleStyle: mergeLegendTitleStyle(previous.titleStyle, args.titleStyle, { edit: true }),
    border: mergeBorder(previous.border, args.border),
    titlePosition: args.titlePosition ?? (switching && (representation === "gradient" || previous.titlePosition === "bottom") ? "top" : carried.titlePosition)
  };
  let normalized;
  if (representation === "symbols") {
    if (args.symbol !== undefined && args.symbol !== "auto") validateOptionObject(args.symbol, ["type", "radius", "stroke", "strokeWidth"], "Sampled color symbol");
    const priorSampling = readLegendSampling(previous);
    const sample = switching ? priorSampling.mode === "values"
      ? { values: priorSampling.values } : { count: priorSampling.count } : {};
    for (const key of ["values", "count"]) if (Object.hasOwn(args, key)) sample[key] = args[key];
    if (Object.hasOwn(args, "values")) delete sample.count;
    if (Object.hasOwn(args, "count")) sample.count = args.count;
    normalized = normalizeColorSymbols({ ...common, ...sample,
      layout: args.layout ?? (switching ? undefined : carried.layout),
      direction: args.direction ?? (switching ? undefined : carried.direction),
      columns: args.columns ?? (switching ? undefined : carried.columns),
      itemGap: args.itemGap ?? (switching ? undefined : previous.itemGap),
      symbol: args.symbol === "auto" ? "auto" : args.symbol === undefined ? (switching ? undefined : previous.symbol) : { ...(switching ? {} : previous.symbol), ...args.symbol }
    }, switching ? { count: previous.count } : previous, "edit");
  } else {
    const sampling = normalizeLegendSampling(args, {
      previous, operation: "edit", label: "Gradient legend"
    });
    normalized = normalizeContinuousLegend({ ...common,
      ...(args.direction === "auto" ? {} : args.direction !== undefined
        ? { direction: args.direction } : previous.gradientDirection === undefined ? {} : { direction: previous.gradientDirection }),
      count: sampling.count }, "gradient");
    if (sampling.mode === "values") normalized.sampling = sampling;
    const gradient = normalizeLegendGradient(args.gradient, switching ? undefined : previous.gradient);
    normalized.gradient = gradient;
  }
  const { representation: _rep, sampling: _sampling, symbol: _symbol, layout: _layout, direction: _direction, columns: _columns, gradient: _gradient, count: _count, ...retained } = previous;
  const blockOverrides = switching && representation === "gradient" && previous.blockOverrides !== undefined
    ? Object.fromEntries(Object.entries(previous.blockOverrides).map(([key, value]) => {
      const { symbol: _symbol, labelMap: _labelMap, ...common } = value; return [key, common];
    })) : previous.blockOverrides;
  if (representation === "gradient" && args.direction === "auto") delete retained.gradientDirection;
  return { config: { ...retained, ...normalized,
    ...(blockOverrides === undefined ? {} : { blockOverrides }),
    inferredTitle: titleMode === "auto" ? true : typeof titleMode === "string" ? false : previous.inferredTitle,
    titleVisible: titleMode === false ? false : titleMode === undefined ? previous.titleVisible !== false : true
  }, titleMode, title, titleVisible: titleMode === false ? false : titleMode === undefined ? previous.titleVisible !== false : true };
}

function resolveContinuousEdit(program, kind, previous, args) {
  ({previous,args}=prepareLegendSpacingEdit(previous,args));
  if (kind === "gradient" && (previous.representation === "symbols" || args.representation !== undefined)) return resolveColorRepresentationEdit(program, previous, args);
  const gradient = ["gradient", "strokeGradient"].includes(kind);
  const allowed = gradient
    ? ["target", "position", "align", "offset", "title", "labels",
      "titleStyle", "titlePosition", "border", "count", "values", "gradient", "representation", "direction"]
    : ["target", "position", "align", "offset", "title", "symbol", "labels",
      "titleStyle", "titlePosition", "itemGap", "border", "count", "values"];
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) throw new Error(`${kind} legend does not accept ${key}.`);
  }
  const titleMode = args.title;
  const inferredTitle = titleMode === "auto"
    ? true
    : typeof titleMode === "string" ? false : previous.inferredTitle;
  const titleVisible = titleMode === false ? false
    : titleMode === undefined ? previous.titleVisible !== false : true;
  const layer = findLayer(program, previous.target);
  const channel = kind === "gradient" ? "color"
    : kind === "strokeGradient" ? "stroke" : "opacity";
  const inferred = layer?.encoding?.[channel]?.field;
  const title = titleMode === "auto"
    ? inferred
    : typeof titleMode === "string" ? titleMode : previous.title;
  const carried = carriedLegendSettings(previous, args);
  const titlePosition = args.titlePosition ?? carried.titlePosition ?? "top";
  const enteringInline = kind === "opacity" &&
    titlePosition === "left" && previous.titlePosition !== "left";
  const labels = mergeObject(previous.labels, args.labels);
  const sampling = normalizeLegendSampling(args, {
    previous,
    operation: "edit",
    label: gradient ? "Gradient legend" : "Opacity legend"
  });
  const normalized = normalizeContinuousLegend({
    target: previous.target,
    position: args.position ?? previous.position,
    align: args.align ?? carried.align,
    offset: args.offset ?? previous.offset,
    ...(gradient ? { count: sampling.count,
      ...(args.direction === "auto" ? {} : args.direction !== undefined ? { direction: args.direction }
        : previous.gradientDirection === undefined ? {} : { direction: previous.gradientDirection }) } : {}),
    titlePosition,
    title,
    labels: enteringInline && args.labels?.offset === undefined
      ? { ...labels, offset: 8 }
      : labels,
    titleStyle: mergeLegendTitleStyle(previous.titleStyle, args.titleStyle, { edit: true }),
    border: mergeBorder(previous.border, args.border),
    ...(kind === "opacity" ? {
      itemGap: args.itemGap ?? (enteringInline ? 20 : previous.itemGap),
      symbol: args.symbol ?? previous.symbol
    } : {})
  }, gradient ? "gradient" : kind);
  const { count: _legacyCount, ...canonicalPrevious } = previous;
  const { sampling: _priorSampling, ...gradientPrevious } = previous;
  const config = {
    ...(gradient ? gradientPrevious : canonicalPrevious),
    ...normalized,
    ...(gradient && sampling.mode !== "values" ? {} : { sampling }),
    inferredTitle,
    titleVisible
  };
  if (gradient) {
    if (args.direction === "auto") delete config.gradientDirection;
    const gradient = normalizeLegendGradient(args.gradient, previous.gradient);
    config.gradient = gradient;
  } else {
    config.symbol = normalizeOpacitySymbol(args.symbol ?? previous.symbol);
  }
  return { config, titleMode, title, titleVisible };
}

function editContinuous(program, kind, previous, args) {
  const { config, titleMode, title, titleVisible } = resolveContinuousEdit(program, kind, previous, args);
  if (kind === "gradient" && (previous.representation ?? "gradient") !== (config.representation ?? "gradient")) {
    return createGradientLegendFromConfig(removeLegendKinds(program, [kind]), config).rematerializeLegend();
  }
  const prefix = kind === "gradient" ? "colorGradient"
    : kind === "strokeGradient" ? "strokeGradient" : "opacityLegend";
  const semanticKind = kind === "gradient" ? "color"
    : kind === "strokeGradient" ? "stroke" : "opacity";
  let next = program;
  if (titleMode === "auto" || typeof titleMode === "string") {
    next = next.editSemantic({
      property: `guide.legend.${semanticKind}.title`,
      value: title
    });
  }
  next = next._withLegendConfig(kind, config);
  next = reconcileGraphic(next, `${prefix}Background`, config.border !== false, {
    type: "rect",
    before: ["gradient", "strokeGradient"].includes(kind)
      ? `${prefix}${config.representation === "symbols" ? "Symbols" : "Strips"}`
      : "opacityLegendSymbols"
  });
  next = reconcileGraphic(next, `${prefix}Title`, titleVisible, { type: "text" });
  return next.rematerializeLegend();
}

function resolveIntervalEdit(program, previous, args, channel = "color") {
  ({previous,args}=prepareLegendSpacingEdit(previous,args));
  for (const key of Object.keys(args)) {
    if (![
      "target", "position", "align", "direction", "offset", "title",
      "symbol", "labels", "titleStyle", "itemGap", "border", "layout", "columns", "titlePosition"
    ].includes(key)) {
      throw new Error(`interval legend does not accept ${key}.`);
    }
  }
  const titleMode = args.title;
  const layer = findLayer(program, previous.target);
  const inferredTitle = titleMode === "auto"
    ? true
    : typeof titleMode === "string" ? false : previous.inferredTitle;
  const titleVisible = titleMode === false
    ? false
    : titleMode === undefined ? previous.titleVisible !== false : true;
  const title = titleMode === "auto"
    ? layer?.encoding?.[channel]?.field
    : typeof titleMode === "string" ? titleMode : previous.title;
  const carried = carriedLegendSettings(previous, args);
  const normalized = normalizeIntervalLegend({
    target: previous.target,
    position: args.position ?? previous.position,
    align: args.align ?? carried.align,
    direction: args.direction ?? carried.direction,
    layout: args.layout === undefined ? carried.layout : args.layout,
    columns: args.columns ?? carried.columns,
    titlePosition: args.titlePosition ?? carried.titlePosition,
    offset: args.offset ?? previous.offset,
    title,
    symbol: mergeObject(previous.symbol, args.symbol),
    labels: mergeObject(previous.labels, args.labels),
    titleStyle: mergeLegendTitleStyle(previous.titleStyle, args.titleStyle, { edit: true }),
    itemGap: args.itemGap ?? previous.itemGap,
    border: mergeBorder(previous.border, args.border)
  });
  const config = {
    ...previous,
    ...normalized,
    inferredTitle,
    titleVisible,
    ...(channel === "stroke" && args.symbol?.strokeWidth !== undefined
      ? { inferredStrokeWidth: false }
      : {})
  };
  const resolved = channel === "stroke"
    ? resolveStrokeIntervalConfig(program, config)
    : resolveIntervalConfig(program, config);
  (channel === "stroke" ? resolveStrokeIntervalLayout : resolveIntervalLayout)(
    program,
    resolved.config,
    resolved.scale
  );
  return { normalized, config, titleMode, title, titleVisible };
}

function editInterval(program, previous, args, channel = "color") {
  const kind = channel === "stroke" ? "strokeInterval" : "interval";
  const prefix = channel === "stroke" ? "strokeInterval" : "colorLegend";
  const { normalized, config, titleMode, title, titleVisible } = resolveIntervalEdit(program, previous, args, channel);
  let next = program._withLegendConfig(kind, config);
  if (titleMode === "auto" || typeof titleMode === "string") {
    next = next.editSemantic({
      property: `guide.legend.${channel}.title`,
      value: title
    });
  }
  next = reconcileGraphic(next, `${prefix}Title`, titleVisible, {
    type: "text"
  });
  next = reconcileGraphic(
    next,
    `${prefix}Background`,
    normalized.border !== false,
    { type: "rect", before: `${prefix}Symbols` }
  );
  return next.rematerializeLegend();
}

function resolveSampledLegendEdit(program, kind, previous, args, preserveAppearance = false) {
  ({previous,args}=prepareLegendSpacingEdit(previous,args));
  const size = kind === "size";
  const label = size ? "size" : "stroke-width";
  const allowed = ["target", "title", "count", "values", "labels", "titleStyle",
    "position", "layout", "align", "direction", "columns", "titlePosition", "offset", "itemGap", "border"];
  if (size) allowed.push("overflow");
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) {
      throw new Error(`${label} legend does not accept ${key}.`);
    }
  }
  const discrete = size &&
    isEnumeratedSizeScaleType(program.resolvedScales[previous.scale]?.type);
  const ordinalSize = size && program.resolvedScales[previous.scale]?.type === "ordinal";
  if (args.overflow !== undefined && !ordinalSize) {
    throw new Error("Size legend overflow requires an ordinal scale.");
  }
  if (discrete && (args.count !== undefined || args.values !== undefined)) {
    throw new Error("Discrete size legends do not support count or exact values.");
  }
  const sampling = discrete ? undefined : normalizeLegendSampling(args, {
    previous,
    operation: "edit",
    label: `${size ? "Size" : "Stroke-width"} legend`
  });
  const layer = findLayer(program, previous.target);
  const titleMode = args.title;
  const inferredTitle = titleMode === "auto"
    ? true
    : typeof titleMode === "string" ? false : previous.inferredTitle;
  const titleVisible = titleMode === false
    ? false
    : titleMode === undefined ? previous.titleVisible !== false : true;
  const title = titleMode === "auto"
    ? layer?.encoding?.[kind]?.field
    : typeof titleMode === "string" ? titleMode : previous.title;
  const { count: _legacyCount, ...continuousPrevious } = previous;
  const canonicalPrevious = discrete ? previous : continuousPrevious;
  const config = {
    ...canonicalPrevious,
    title,
    inferredTitle,
    titleVisible,
    ...(discrete ? {} : { sampling }),
    ...(ordinalSize && (args.overflow !== undefined || previous.overflow !== undefined)
      ? { overflow: normalizeLegendOverflow(args.overflow === undefined ? previous.overflow : args.overflow) }
      : {}),
    ...(size ? { inheritAppearance: preserveAppearance && previous.inheritAppearance === true,
      ...(args.position === undefined ? {} : { inheritPosition: false }) } : {}),
    labels: normalizeLegendTextOptions(
      args.labels,
      "editLegend.labels",
      previous.labels ?? (size ? SIZE_LEGEND_LABELS : STROKE_WIDTH_LEGEND_LABELS)
    ),
    titleStyle: normalizeLegendTitleOptions(
      args.titleStyle,
      "editLegend.titleStyle",
      previous.titleStyle ?? (size ? SIZE_LEGEND_TITLE_STYLE : STROKE_WIDTH_LEGEND_TITLE_STYLE), true
    )
  };
  Object.assign(config, normalizeItemLegendLayout({ ...carriedLegendSettings(previous, args), ...args, titleStyle: config.titleStyle }));
  config.border = normalizeLegendBorder(mergeBorder(previous.border, args.border));
  (size ? resolveSizeLegendLayout : resolveStrokeWidthLegendLayout)(program, config);
  return { config, titleMode, title, titleVisible };
}

function editSampledLegend(program, kind, previous, args, preserveAppearance = false) {
  const { config, titleMode, title, titleVisible } = resolveSampledLegendEdit(program, kind, previous, args, preserveAppearance);
  const prefix = kind === "size" ? "sizeLegend" : "strokeWidthLegend";
  let next = program;
  if (titleMode === "auto" || typeof titleMode === "string") {
    next = next.editSemantic({
      property: `guide.legend.${kind}.title`,
      value: title
    });
  }
  next = next._withLegendConfig(kind, config);
  next = reconcileGraphic(next, `${prefix}Background`, config.border !== false, {
    type: "rect", before: `${prefix}Symbols`
  });
  next = reconcileGraphic(next, `${prefix}Title`, titleVisible, {
    type: "text", after: `${prefix}Labels`
  });
  return next.rematerializeLegend();
}

// A whole-legend layout as the size block takes it, else its edge alone.
function sizeBlockLayout(size, args) {
  const layout = Object.fromEntries(["position", "layout", "align", "direction", "columns", "titlePosition", "offset"]
    .filter(key => args[key] !== undefined && args[key] !== "auto").map(key => [key, args[key]]));
  for (const said of Object.keys(layout).length ? [layout, ...(layout.position ? [{ position: layout.position }] : [])] : []) {
    try {
      return normalizeItemLegendLayout({ ...carriedLegendSettings(size, said), ...said, titleStyle: size.titleStyle });
    } catch { /* next */ }
  }
  return {};
}

function resolveCompanionSizeEdit(program, previous, size, args) {
  if (size === undefined) return undefined;
  const discrete = isEnumeratedSizeScaleType(
    program.resolvedScales[size.scale]?.type
  );
  if (discrete && (args.count !== undefined || args.values !== undefined)) {
    throw new Error("Discrete size legends do not support count or exact values.");
  }
  const sampling = discrete ? undefined : normalizeLegendSampling(args, {
    previous: size,
    operation: "edit",
    label: "Size legend"
  });
  const { count: _legacyCount, ...continuousSize } = size;
  const canonicalSize = discrete ? size : continuousSize;
  const config = {
    ...canonicalSize,
    ...(discrete ? {} : { sampling }),
    ...(args.overflow !== undefined && program.resolvedScales[size.scale]?.type === "ordinal"
      ? { overflow: normalizeLegendOverflow(args.overflow) } : {})
  };
  // Recorded on a following size block, so it stays when its sibling goes.
  if (size.inheritPosition !== false) Object.assign(config, sizeBlockLayout(config, args));
  if (args.labels === undefined && args.titleStyle === undefined) return config;
  const labels = size.inheritAppearance
    ? { ...previous.labels, offset: size.labels.offset } : size.labels ?? SIZE_LEGEND_LABELS;
  const titleStyle = size.inheritAppearance
    ? previous.titleStyle : size.titleStyle ?? SIZE_LEGEND_TITLE_STYLE;
  return { ...config, inheritAppearance: false,
    labels: normalizeLegendTextOptions(args.labels, "editLegend.labels", labels),
    titleStyle: normalizeLegendTitleOptions(args.titleStyle, "editLegend.titleStyle", titleStyle, true) };
}

const MULTI_BLOCK_VALUES = "A target with multiple legend blocks requires a channel block selector for exact values.";
function blockOption(message, optionPath, use) {
  return annotateError(new Error(message), { code: "invalid-option", reason: "block-option", optionPath, ...(use === undefined ? {} : { use }) });
}

function resolveCategoricalEdit(program, kind, previous, size, args, storedOrder = program.semanticSpec.guides.legend?.[kind]?.order) {
  if (size !== undefined) size=patchLegendSpacing(size,args);
  ({previous,args}=prepareLegendSpacingEdit(previous,args));
  if (args.values !== undefined) {
    throw blockOption("Combined and categorical legends require a channel block selector for exact values.", "values", "editLegendBlock");
  }
  if (args.gradient !== undefined) {
    throw blockOption("Categorical legends do not accept gradient.", "gradient");
  }
  if (args.count !== undefined && size === undefined) {
    throw blockOption("Legend count requires an existing size legend.", "count");
  }
  const titleMode = args.title;
  const inferredTitle = titleMode === "auto"
    ? true
    : typeof titleMode === "string" ? false : previous.inferredTitle;
  const titleVisible = titleMode === false ? false
    : titleMode === undefined ? previous.titleVisible !== false : true;
  const title = titleMode === "auto"
    ? previous.field
    : typeof titleMode === "string" ? titleMode : previous.title;
  const mergedLabels = mergeObject(previous.labels, args.labels);
  if (mergedLabels.format !== undefined && mergedLabels.format !== "auto" && size === undefined) {
    throw new Error("Categorical legend labels do not accept format.");
  }
  const { format: _sizeFormat, ...categoricalLabels } = mergedLabels;
  const inferredSymbol = args.symbol === undefined
    ? previous.inferredSymbol
    : args.symbol === "auto";
  const carried = carriedLegendSettings(previous, args);
  const normalized = normalizeOptions({
    target: previous.target,
    channels: previous.channels,
    ...(args.overflow === undefined && previous.overflow === undefined ? {} : { overflow: args.overflow === undefined ? previous.overflow : args.overflow }),
    layout: args.layout === undefined ? carried.layout : args.layout,
    position: args.position ?? previous.position,
    align: args.align ?? carried.align,
    direction: args.direction ?? carried.direction,
    ...(args.columns === undefined && carried.columns === undefined
      ? {} : { columns: args.columns ?? carried.columns }),
    offset: args.offset ?? previous.offset,
    titlePosition: args.titlePosition ?? carried.titlePosition,
    title,
    symbol: args.symbol === undefined ? previous.symbol
      : resolveLegendSymbol(
          program,
          findLayer(program, previous.target),
          previous.channels,
          revisedSymbol(previous, args.symbol),
          kind
        ),
    labels: categoricalLabels,
    titleStyle: mergeLegendTitleStyle(previous.titleStyle, args.titleStyle, { edit: true }),
    itemGap: args.itemGap ?? previous.itemGap,
    border: mergeBorder(previous.border, args.border)
  }, kind, { internalSymbol: inferredSymbol });
  const config = {
    ...previous,
    ...normalized,
    inferredTitle,
    inferredSymbol,
    titleVisible
  };
  validateLegendSpacing(kind,config);
  const order = args.order === undefined
    ? storedOrder
    : normalizeLegendOrder(args.order);
  // Resolve the final domain before changing semantic/config/graphic state.
  resolveDefinition(program, findLayer(program, previous.target), previous.channels, title, order);
  return { config, order, titleMode, title, titleVisible, sizeConfig: resolveCompanionSizeEdit(program, previous, size, args) };
}

function editCategorical(program, kind, previous, size, args) {
  if (previous.combine === "size-shape") validateMappedSizeShapeSymbol(args.symbol);
  const { config, order, titleMode, title, titleVisible, sizeConfig } = resolveCategoricalEdit(program, kind, previous, size, args);
  const newSymbols = categoricalSymbolIds(config);
  let next = program;
  if (titleMode === "auto" || typeof titleMode === "string") {
    next = next.editSemantic({
      property: `guide.legend.${kind}.title`,
      value: title
    });
  }
  if (args.order !== undefined) {
    if (order === "scale") {
      if (program.semanticSpec.guides.legend?.[kind]?.order !== undefined) {
        next = next.editSemantic({ property: `guide.legend.${kind}.order`, remove: true });
      }
    } else {
      next = next.editSemantic({ property: `guide.legend.${kind}.order`, value: order });
    }
  }
  next = next._withLegendConfig(kind, config);
  next = reconcileCategoricalSymbols(next, previous, config);
  next = reconcileGraphic(next, `${kind}LegendBackground`,
    config.border !== false, {
      type: "rect",
      before: [...newSymbols][0]
    });
  const titleId = `${kind}LegendTitle`;
  next = reconcileGraphic(next, titleId, titleVisible, {
    type: "text",
    ...(next.graphicSpec.objects.sizeLegendSymbols === undefined
      ? {} : { before: next.graphicSpec.objects.sizeLegendBackground === undefined
        ? "sizeLegendSymbols" : "sizeLegendBackground" })
  });
  if (size !== undefined) {
    next = next._withLegendConfig("size", sizeConfig);
  }
  return next.rematerializeLegend();
}


function editColorSize(program,previous,args) {
 const config=resolveColorSizeEdit(program,previous,args);
 let next=program._withLegendConfig('colorSize',config);
 next=reconcileGraphic(next,'colorSizeLegendBackground',config.border!==false,{type:'rect',before:'colorSizeLegendSymbols'});
 next=reconcileGraphic(next,'colorSizeLegendTitle',config.titleVisible!==false,{type:'text',after:'colorSizeLegendLabels'});
 return next.rematerializeLegend();
}

const LEGEND_LAYOUT_KEYS = Object.freeze(["position", "layout", "align", "direction", "columns", "offset",
  "titlePosition", "itemGap", "rowPadding", "titlePadding"]);

function isLayoutOnly(patch) {
  const keys = Object.keys(patch).filter(key => key !== "target" && patch[key] !== undefined);
  return keys.length > 0 && keys.every(key => LEGEND_LAYOUT_KEYS.includes(key));
}

// A layout request without channels lays out every legend block of the target.
function editEveryBlockLayout(program, target, args, patch) {
  let next = program;
  const entries = Object.entries(next.guideConfigs.legend ?? {}).filter(([, config]) => config?.target === target);
  for (const [kind] of entries) {
    const previous = next.guideConfigs.legend[kind];
    const { target: _target, ...familyPatch } = patch;
    if (localLegendPosition(previous) !== undefined) {
      for (const key of ["position", "align", "offset"]) delete familyPatch[key];
    }
    if (["gradient", "strokeGradient", "opacity"].includes(kind) && previous.representation !== "symbols") {
      for (const key of kind === "opacity" ? ["layout", "columns", "direction"] : ["layout", "columns"]) {
        if (Object.hasOwn(args, key)) throw new Error(`${kind} legend does not accept ${key}.`);
        delete familyPatch[key];
      }
    }
    if (["gradient", "strokeGradient"].includes(kind) && previous.representation !== "symbols") delete familyPatch.itemGap;
    if (["series", "color", "stroke"].includes(kind)) next = editCategorical(next, kind, previous, undefined, familyPatch);
    else if(kind==='colorSize')next=editColorSize(next,previous,familyPatch);
    else if (["size", "strokeWidth"].includes(kind)) next = editSampledLegend(next, kind, previous, familyPatch, true);
    else if (["interval", "strokeInterval"].includes(kind)) next = editInterval(next, previous, familyPatch, kind === "strokeInterval" ? "stroke" : "color");
    else next = editContinuous(next, kind, previous, familyPatch);
  }
  return next.rematerializeLegend();
}

function editLegendContent(program, target, args, positionIntent = {position: args.position}) {
  validateLegendChannels(args.channels, "editLegend");
  const { channels, target: _target, combine: requestedCombine, ...patch } = args;
  const previous = program.guideConfigs.legend ?? {};
  const removed = Object.keys(previous).filter(kind => previous[kind].target === target);
  let view = removed.reduce((next, kind) => next._withoutMaterializationConfig(["guides", "legend", kind]), program);
  const colorRepresentation = requestedCombine === "color-size" && patch.representation === undefined ? undefined : patch.representation ?? (channels.includes("color") && previous.gradient?.target === target ? previous.gradient.representation : undefined);
  if (patch.representation !== undefined && !channels.includes("color")) throw new Error("Legend representation requires selected continuous color.");
  const oldCombined = Object.values(previous).find(config=>config.target===target&&["size-shape","color-size","color-size-shape"].includes(config.combine));
  const pairChannels=oldCombined?.combine?.startsWith('color-size')?colorSizeChannels(oldCombined):['shape','size'];
  const hasPair = pairChannels.every(channel=>channels.includes(channel));
  if (oldCombined && requestedCombine === undefined && !hasPair && channels.some(channel=>pairChannels.includes(channel))) {
    throw new Error("An edited combined legend keeps its combination; explicitly choose separate to split it.");
  }
  const combine = requestedCombine ?? (oldCombined && hasPair ? oldCombined.combine : undefined);
  let creation;
  if (requestedCombine === "separate" && oldCombined) {
    const pair = channels.filter(channel=>pairChannels.includes(channel));
    const plans = [...(oldCombined.combine.startsWith('color-size')?pair.map(channel=>[channel]):[pair]), ...channels.filter(channel=>!pairChannels.includes(channel)).map(channel=>[channel])]
      .filter(channels=>channels.length).map(channels=>resolveLegendCreationPlan(view,{target,channels}));
    creation = {steps: plans.flatMap(plan=>plan.steps),
      ...(program.guideConfigs.legendGroups?.[target] === undefined ? {} : {legendGroup:{target,config:program.guideConfigs.legendGroups[target]}})};
  } else creation = resolveLegendCreationPlan(view, { target, channels,
    ...(combine === undefined ? {} : {combine}),
    ...(combine === "color-size-shape" ? {values: patch.values ?? oldCombined?.sampling?.values} : {}),
    ...(colorRepresentation === undefined ? {} : { representation: colorRepresentation }) }, program.semanticSpec.layers.map(layer => conditionalLegendLayer(layer)), channels);
  if (creation.legendGroup !== undefined) view = view._withMaterializationConfig(
    ["guides", "legendGroups", target], creation.legendGroup.config);
  const oldCategorical = removed.find(kind =>
    ["series", "color", "stroke"].includes(kind)
  );
  let plans = creation.steps.map(step => {
    const descriptor = resolveLegendStepConfig(view, step);
    const { kind } = descriptor;
    if (previous[kind] !== undefined && previous[kind].target !== target) {
      throw new Error(`Legend ${kind} content already belongs to another target.`);
    }
    if (descriptor.config.combine === "size-shape" && previous.series?.combine !== "size-shape" || descriptor.kind==='colorSize'&&previous.colorSize?.target!==target) return descriptor;
    if (oldCombined?.combine==='color-size' && ['gradient','size'].includes(kind)) {
      const keys=['title','inferredTitle','titleVisible','labels','titleStyle','position','align','offset','border'];
      const shared=Object.fromEntries(keys.map(key=>[key,oldCombined[key]]));
      if(kind==='size')Object.assign(shared,Object.fromEntries(['sampling','direction','columns','titlePosition','itemGap','layout','clipHeight'].map(key=>[key,oldCombined[key]])),{inheritAppearance:false});
      return {...descriptor,config:{...descriptor.config,...shared}};
    }
    if (kind === "size" && oldCombined) {
      const shared = Object.fromEntries(["title", "inferredTitle", "titleVisible", "labels", "titleStyle", "position", "align", "direction", "columns", "offset", "titlePosition", "itemGap", "border", "layout", "clipHeight"].map(key=>[key,oldCombined[key]]));
      return {...descriptor,config:{...descriptor.config,...shared,inheritAppearance:false}};
    }
    if (["series", "color", "stroke"].includes(kind) && oldCategorical !== undefined) {
      const priorKind = previous[kind]?.target === target ? kind : oldCategorical;
      const order = patch.order === undefined ? program.semanticSpec.guides.legend?.[priorKind]?.order
        : normalizeLegendOrder(patch.order);
      return { ...resolveCategoricalLegendRevision(view, priorKind, previous[priorKind],
        descriptor.config.channels, { order, validateLayout: false }), kind };
    }
    return { ...descriptor, config: previous[kind]?.target === target ? previous[kind] : descriptor.config };
  });
  const categorical = plans.find(plan =>
    ["series", "color", "stroke"].includes(plan.kind)
  );
  const size = plans.find(plan => plan.kind === "size");
  if(oldCombined?.combine==='color-size-shape'&&requestedCombine==='separate') {
    for(const plan of plans) {
      const shared=Object.fromEntries(['title','labels','titleStyle','position','align','direction','offset','border','itemGap','titlePosition'].map(key=>[key,oldCombined[key]]));
      const edits={...shared,...patch};
      if(['series','color','stroke'].includes(plan.kind)) {
        const result=resolveCategoricalEdit(view,plan.kind,plan.config,undefined,edits,plan.order);
        plan.config=result.config;plan.order=result.order;
      } else if(plan.kind==='size')plan.config=resolveSampledLegendEdit(view,'size',plan.config,edits).config;
      else plan.config=resolveIntervalEdit(view,plan.config,edits,plan.kind==='strokeInterval'?'stroke':'color').config;
    }
  } else if (patch.representation !== undefined || plans.some(plan => plan.kind === "gradient" && plan.config.representation === "symbols")) {
    const color = plans.find(plan => plan.kind === "gradient");
    if (color === undefined) throw blockOption("Legend representation requires continuous color.", "representation");
    color.config = resolveContinuousEdit(view, "gradient", color.config, patch).config;
  } else if (categorical !== undefined) {
    if (size !== undefined && previous.size?.target !== target) {
      size.config = { ...size.config, inheritAppearance: categorical.config.position === "left" ||
        patch.position === "left" || patch.labels !== undefined || patch.titleStyle !== undefined };
    }
    const edited = resolveCategoricalEdit(view, categorical.kind, categorical.config, size?.config, patch, categorical.order);
    categorical.config = edited.config;
    categorical.order = edited.order;
    if (size !== undefined) {
      size.config = edited.sizeConfig;
      if (categorical.config.layout === "legacy-bottom") {
        throw new Error('Combined size legends require layout "edge".');
      }
    }
  } else {
    const plan = plans[0];
    if(plan.kind==='colorSize')plan.config=resolveColorSizeEdit(view,plan.config,patch);
    else if (oldCombined?.combine==='color-size' && requestedCombine==='separate') {
      for(const split of plans){
        split.config=split.kind==='size'?resolveSampledLegendEdit(view,'size',split.config,patch).config:
          resolveContinuousEdit(view,split.kind,split.config,Object.fromEntries(Object.entries(patch).filter(([key])=>!['values','itemGap','layout','columns'].includes(key)))).config;
      }
    }
    else if (plan.kind === "size" || plan.kind === "strokeWidth") {
      plan.config = resolveSampledLegendEdit(view, plan.kind, plan.config, patch).config;
    } else if (["interval", "strokeInterval"].includes(plan.kind)) {
      plan.config = resolveIntervalEdit(
        view,
        plan.config,
        patch,
        plan.kind === "strokeInterval" ? "stroke" : "color"
      ).config;
    }
    else plan.config = resolveContinuousEdit(view, plan.kind, plan.config, patch).config;
  }
  plans = planLegendBlockTransitions(program, target, plans, positionIntent.position, args);
  // The complete final content and styles are validated before removing resources.
  for (const { kind, config } of plans) view = view._withLegendConfig(kind, config);
  if (categorical !== undefined) resolveLayout(view, categorical.config);
  let next = removeLegendKinds(program, removed);
  if (creation.legendGroup !== undefined) next = next._withMaterializationConfig(
    ["guides", "legendGroups", target], creation.legendGroup.config);
  for (const { kind, config, order } of plans) {
    if (["series", "color", "stroke"].includes(kind)) {
      next = createCategoricalLegendFromConfig(next, config, order);
    }
    else next = ({ colorSize:createColorSizeLegendFromConfig,size: createSizeLegendFromConfig, strokeWidth: createStrokeWidthLegendFromConfig,
      gradient: createGradientLegendFromConfig, opacity: createOpacityLegendFromConfig,
      interval: createIntervalLegendFromConfig,
      strokeGradient: createStrokeGradientLegendFromConfig,
      strokeInterval: createStrokeIntervalLegendFromConfig })[kind](next, config);
  }
  return next.rematerializeLegend();
}

function editLegendImplementation(args = {}, skipGroup = false, positionIntent = {position: args.position}) {
    validateOptionObject(args, OPTIONS, "editLegend");
    const changes = Object.keys(args).filter(key => key !== "target" && key !== "channel");
    if (changes.length === 0) {
      throw nothingStated(new Error("editLegend requires at least one change."));
    }
    if (args.title !== undefined && args.title !== false && args.title !== "auto" && (
      typeof args.title !== "string" || args.title.length === 0
    )) {
      throw new TypeError('editLegend title must be a non-empty string, "auto", or false.');
    }
    const target = resolveLegendTarget(this, args.target, "editLegend");
    if (Object.hasOwn(args, "channel")) {
      if (Object.hasOwn(args, "channels")) {
        throw new Error("editLegend cannot combine channel and channels.");
      }
      if (Object.hasOwn(args, "combine")) throw new Error("Selected legend edits cannot change combine.");
      if (args.blockLayout !== undefined || args.at !== undefined) {
        const optionPath = args.at !== undefined ? "at" : "blockLayout";
        throw annotateError(new Error("Selected legend blocks do not accept whole-group blockLayout or at. " +
          `Leave out channel to place the whole legend, or give the block a position of its own.`),
        { code: "invalid-option", reason: "group-placement", optionPath, target, use: "editLegend" });
      }
      let program = this;
      const descriptor = resolveLegendBlock(program, args, "editLegend");
      if (Object.hasOwn(args, "alongOffset")) {
        if (!Number.isFinite(args.alongOffset)) throw new TypeError("Legend alongOffset must be finite.");
        const inherited = program.guideConfigs.legendGroups?.[target]?.placement;
        if (args.position === undefined && localLegendPlacement(descriptor.config) === undefined && inherited?.at) {
          throw annotateError(new Error("Free legend placement requires position before alongOffset."), { code: "invalid-option", reason: "role-missing", optionPath: "position" });
        }
        program = program._withLegendConfig(descriptor.kind, { ...descriptor.config,
          blockOverrides: patchLegendBlockOverride(descriptor.config, descriptor.key, { alongOffset: args.alongOffset }) });
        const { alongOffset: _along, ...rest } = args;
        args = { ...rest, ...(rest.position === undefined && inherited?.position && !localLegendPlacement(descriptor.config)
          ? { position: inherited.position, align: rest.align ?? inherited.align, offset: rest.offset ?? inherited.offset } : {}) };
      }
      const selectedPositionChanged = Object.hasOwn(args, "position");
      const previousPosition = localLegendPlacement(descriptor.config)?.position
        ?? program.guideConfigs.legendGroups?.[target]?.placement.position ?? descriptor.config.position;
      const resetDirection = selectedPositionChanged && args.position !== previousPosition;
      if (selectedPositionChanged) {
        if (args.position !== "inherit" && !LEGEND_POSITIONS.includes(args.position)) throw new Error("Selected legend position requires an anchor or inherit.");
        const blockOverrides = patchLegendBlockOverride(program.guideConfigs.legend[descriptor.kind], descriptor.key,
          args.position === "inherit" ? {removePosition: true} : {position: args.position});
        const {blockOverrides: _old, ...config} = descriptor.config;
        program = program._withLegendConfig(descriptor.kind, blockOverrides === undefined ? config : {...config, blockOverrides});
        const {position: _position, ...rest} = args;
        args = rest;
      }
      const size = program.guideConfigs.legend?.size;
      const categorical = ["series", "color", "stroke"]
        .map(kind => program.guideConfigs.legend?.[kind])
        .find(config => config?.target === target);
      // A selected edit must not propagate through legacy shared typography.
      if (size?.target === target && size.inheritAppearance === true && categorical &&
          (descriptor.kind === "size" || ["series", "color", "stroke"].includes(descriptor.kind))) {
        program = program._withLegendConfig("size", {
          ...size, inheritAppearance: false,
          labels: { ...categorical.labels, offset: size.labels.offset },
          titleStyle: { ...categorical.titleStyle }
        });
      }
      const { kind } = descriptor;
      const config = program.guideConfigs.legend[kind];
      const { channel: _channel, ...patch } = args;
      // Validate layout leaves in the local frame without adding another stored
      // placement owner. The existing family frame is restored after editing.
      const local = localLegendPlacement(config);
      const { alongOffset: _localShift, ...familyFrame } = local ?? {};
      const selectedFrame = local === undefined ? config : {...config, ...familyFrame};
      const selected = resetDirection && !["gradient", "strokeGradient", "opacity"].includes(kind)
        ? {...selectedFrame, direction: undefined} : selectedFrame;
      const finish = result => local === undefined ? result : result._withLegendConfig(kind, {
        ...result.guideConfigs.legend[kind], position: config.position,
        ...(patch.align === undefined ? {align: config.align} : {}),
        ...(patch.offset === undefined ? {offset: config.offset, inferredOffset: config.inferredOffset} : {})
      }).rematerializeLegend();
      if (["series", "color", "stroke"].includes(kind)) {
        return finish(editCategorical(program, kind, selected, undefined, patch));
      }
      if(kind==='colorSize')return finish(editColorSize(program,selected,patch));
      if (["size", "strokeWidth"].includes(kind)) {
        return finish(editSampledLegend(program, kind, selected, patch));
      }
      if (["interval", "strokeInterval"].includes(kind)) {
        return finish(editInterval(program, selected, patch, kind === "strokeInterval" ? "stroke" : "color"));
      }
      return finish(editContinuous(program, kind, selected, patch));
    }
    const existingGroup = this.guideConfigs.legendGroups?.[target];
    const needsGroup = !skipGroup && (existingGroup !== undefined || args.blockLayout !== undefined || args.at !== undefined || args.alongOffset !== undefined ||
      PLOT_LEGEND_POSITIONS.includes(args.position) && Object.values(this.guideConfigs.legend ?? {}).some(config => config.target === target && config.kind === undefined));
    if (needsGroup) {
      const prepared = prepareLegendGroup(this, args, target, { corner: PLOT_LEGEND_POSITIONS.includes(args.position) });
      const { channels, ...patch } = prepared.options;
      if (channels !== undefined) return editLegendContent(prepared.program, target, prepared.options, positionIntent);
      const layoutOnly = Object.keys(patch).every(key => key === "target" || LEGEND_LAYOUT_KEYS.includes(key));
      if (layoutOnly) return editEveryBlockLayout(prepared.program, target, args, patch);
      if (args.combine === undefined && Object.values(this.guideConfigs.legend ?? {}).some(config=>config.target===target&&["size-shape","color-size","color-size-shape"].includes(config.combine))) {
        if(args.values!==undefined&&legendBlockDescriptors(prepared.program,target).length>1)throw blockOption(MULTI_BLOCK_VALUES, 'values', 'editLegendBlock');
        let edited = prepared.program;
        const shared = {...args};
        for (const key of ["position","align","offset","blockLayout","at"]) delete shared[key];
        for (const block of legendBlockDescriptors(edited, target)) {
          edited = editLegendImplementation.call(edited,{...shared,target,channel:block.channels[0]},true);
        }
        return edited.rematerializeLegend();
      }
      // Shared appearance edits still use their established owner. Preserve the
      // local frame when a whole-group anchor accompanies those edits.
      let edited = editLegendImplementation.call(prepared.program, prepared.options, true, positionIntent);
      for (const [kind, previous] of Object.entries(this.guideConfigs.legend ?? {})) {
        if (previous.target !== target || localLegendPosition(previous) === undefined || edited.guideConfigs.legend[kind] === undefined) continue;
        edited = edited._withLegendConfig(kind, {...edited.guideConfigs.legend[kind],
          position: previous.position, align: previous.align, offset: previous.offset,
          inferredOffset: previous.inferredOffset,
          ...(args.direction === undefined ? {direction: previous.direction} : {})});
      }
      return edited.rematerializeLegend();
    }
    if (Object.hasOwn(args, "combine")) {
      validateLegendCombine(args.combine);
      if (args.combine === "size-shape" && args.channels !== undefined &&
        !(args.channels.includes("size") && args.channels.includes("shape"))) {
        throw sizeShapeChannels(args.channels);
      }
      // A combined block takes the encoded channels it explains from their blocks.
      const layer = findLayer(this, target);
      const combined = (LEGEND_COMBINATION_CHANNELS[args.combine] ?? [])
        .filter(channel => layer?.encoding?.[channel]?.scale !== undefined);
      const channels = args.channels ?? [...new Set([
        ...legendBlockDescriptors(this, target).flatMap(block=>block.channels), ...combined])];
      // The blocks it joins keep the edge they share.
      const { at: _at, ...shared } = ["position", "at", "align", "offset", "alongOffset"].some(key => args[key] !== undefined)
        ? {} : sharedLegendPlacement(this, target);
      return editLegendContent(this, target, {...shared, ...args, channels}, {position: args.position ?? shared.position});
    }
    if (args.channels !== undefined) return editLegendContent(this, target, args, positionIntent);
    const configs = this.guideConfigs.legend ?? {};
    const ownedKinds = Object.keys(configs).filter(
      kind => configs[kind]?.target === target
    );
    if (args.representation !== undefined) {
      if (configs.gradient?.target !== target) throw blockOption("Legend representation requires continuous color.", "representation");
      return editContinuous(this, "gradient", configs.gradient, args);
    }
    if (configs.gradient?.target === target && configs.gradient.representation === "symbols" && ownedKinds.length > 1) {
      throw new Error("Multiple legend blocks require editLegendBlock with an explicit channel for appearance or samples.");
    }
    if (args.values !== undefined && ownedKinds.length > 1) {
      throw blockOption(MULTI_BLOCK_VALUES, "values", "editLegendBlock");
    }
    const categoricalKinds = ["series", "color", "stroke"].filter(
      kind => configs[kind]?.target === target
    );
    if (categoricalKinds.length > 1) {
      // Where the legend stands is one decision for all its blocks.
      if (isLayoutOnly(args)) return editEveryBlockLayout(this, target, args, args);
      const channels = [...new Set(legendBlockDescriptors(this, target).flatMap(block => block.channels))];
      throw annotateError(new Error(
        "editLegend requires channels when a target owns multiple categorical legend blocks."
      ), { code: "invalid-option", reason: "ambiguous-legend-block", optionPath: "channels", target,
        candidates: channels, use: "editLegendBlock" });
    }
    const categoricalKind = categoricalKinds[0];
    if (categoricalKind !== undefined) {
      return editCategorical(
        this,
        categoricalKind,
        configs[categoricalKind],
        configs.size?.target === target ? configs.size : undefined,
        args
      );
    }
    if(configs.colorSize?.target===target)return editColorSize(this,configs.colorSize,args);
    if (configs.interval?.target === target) {
      return editInterval(this, configs.interval, args);
    }
    if (configs.strokeInterval?.target === target) {
      return editInterval(this, configs.strokeInterval, args, "stroke");
    }
    if (configs.strokeWidth?.target === target) {
      return editSampledLegend(this, "strokeWidth", configs.strokeWidth, args);
    }
    if (configs.size?.target === target) {
      return editSampledLegend(this, "size", configs.size, args);
    }
    const continuousKind = ["gradient", "strokeGradient", "opacity"].find(
      kind => configs[kind]?.target === target
    );
    return editContinuous(this, continuousKind, configs[continuousKind], args);
}

// Explicit all-block selection differs from omitted channel: omitted selectors
// retain independently positioned blocks, while all reunites them at one anchor.
function editAllLegendBlocks(program, args) {
  validateOptionObject(args, [...OPTIONS, "visible"], "editLegend");
  if (["channels", "combine", "representation"].some(key => Object.hasOwn(args, key))) {
    throw new Error('editLegend channel "all" edits existing blocks without replacing their content.');
  }
  const target = resolveLegendTarget(program, args.target, "editLegend");
  const blocks = legendBlockDescriptors(program, target);
  if (!blocks.length) throw new Error('editLegend channel "all" requires an existing legend.');
  const {channel: _channel, target: _target, ...patch} = args;
  if (!Object.keys(patch).length) throw nothingStated(new Error("editLegend requires at least one change."));
  const placementKeys = ["position", "blockLayout", "at", "layout", "align", "offset", "alongOffset"];
  const placement = Object.fromEntries(Object.entries(patch).filter(([key]) => placementKeys.includes(key)));
  const appearance = Object.fromEntries(Object.entries(patch).filter(([key]) => !placementKeys.includes(key)));
  let next = program;
  if (Object.keys(placement).length) {
    const reanchor = placement.position !== undefined || placement.at !== undefined;
    if (reanchor) for (const block of blocks) {
      const {blockOverrides: _old, ...config} = block.config;
      const blockOverrides = patchLegendBlockOverride(block.config, block.key, {removePosition: true});
      next = next._withLegendConfig(block.kind, {...config,
        ...(blockOverrides === undefined ? {} : {blockOverrides}),
        // A prior local edge may have normalized a horizontal item flow.
        direction: undefined});
    }
    next = next.editLegend({target, ...placement,
      blockLayout: placement.blockLayout ?? program.guideConfigs.legendGroups?.[target]?.blockLayout ??
        (["top", "bottom"].includes(placement.position) ? "row" : "column")});
  }
  if (Object.keys(appearance).length) for (const block of blocks) {
    const perBlock = {...appearance};
    // Item spacing applies to discrete entries, not continuous gradient strips.
    if (block.family === "gradient") delete perBlock.itemGap;
    if (Object.keys(perBlock).length) next = next.editLegend({target, channel: block.channels[0], ...perBlock});
  }
  return next;
}

// No legend for the requested mark yet: the edit is the request to make one.
// Where the legend goes decides its inferred spacing, so placement options
// create it there; the remaining options are then an ordinary edit.
const CREATION_PLACEMENT = Object.freeze(["position", "direction", "layout", "align", "columns", "titlePosition", "blockLayout", "at"]);
function missingLegendTarget(program, args) {
  const targets = legendTargets(program);
  const changes = Object.keys(args).some(key => !["target", "channel"].includes(key));
  if (!changes) return false;
  return args.target === undefined ? targets.length === 0
    : typeof args.target === "string" && !targets.includes(args.target) && findLayer(program, args.target) !== undefined;
}

function createMissingLegend(program, args) {
  const placement = Object.fromEntries(CREATION_PLACEMENT
    .filter(key => Object.hasOwn(args, key) && args[key] !== "auto" && args[key] !== "inherit")
    .map(key => [key, args[key]]));
  let created;
  try {
    created = program.createLegend({ ...(args.target === undefined ? {} : { target: args.target }), ...placement });
  } catch (error) {
    // The legend can be made but needs room: that is the layout's to settle.
    if (isGuideSpaceError(error)) throw error;
    // What stopped the legend names the call that comes first.
    const first = getErrorDetails(error)?.use;
    throw missingGuide(`editLegend found no legend to edit and could not make one. ${error.message}`,
      { resource: "legend", ...(first === undefined ? {} : { use: first }) });
  }
  const rest = Object.fromEntries(Object.entries(args).filter(([key]) => !Object.hasOwn(placement, key)));
  return Object.keys(rest).some(key => !["target", "channel"].includes(key)) ? created.editLegend(rest) : created;
}

// "auto" gives a legend offset back to the layout. The legend's own editor
// places every part that follows the offset; the blocks are then marked as
// measured again, each at its kind's default.
function resetLegendOffsets(program, args) {
  const { offset, alongOffset, ...rest } = args;
  const target = resolveLegendTarget(program, args.target, "editLegend");
  const kinds = (args.channel === undefined || args.channel === "all" ? legendBlockDescriptors(program, target)
    : [resolveLegendBlock(program, args, "editLegend")]).map(block => block.kind);
  const grouped = program.guideConfigs.legendGroups?.[target] !== undefined;
  const stated = { ...rest,
    ...(offset === OFFSET_RESET ? (kinds.length === 0 ? {} : { offset: legendOffsetDefault(kinds[0], program.guideConfigs.legend[kinds[0]]) })
      : offset === undefined ? {} : { offset }),
    ...(alongOffset === OFFSET_RESET ? (grouped ? { alongOffset: 0 } : {}) : alongOffset === undefined ? {} : { alongOffset }) };
  let next = Object.keys(stated).some(key => !["target", "channel"].includes(key)) ? program.editLegend(stated) : program;
  if (offset !== OFFSET_RESET) return next;
  for (const kind of kinds) {
    const config = next.guideConfigs.legend?.[kind];
    if (config !== undefined) next = next._withLegendConfig(kind, { ...config, offset: legendOffsetDefault(kind, config), inferredOffset: true });
  }
  const group = next.guideConfigs.legendGroups?.[target];
  if (group !== undefined && group.placement?.at === undefined) {
    next = next._withMaterializationConfig(["guides", "legendGroups", target], { ...group, inferredOffset: true });
  }
  return next.rematerializeLegend();
}

export const editLegend = /* @__PURE__ */ action(
  { op: "editLegend", description: "Edit one or all legend blocks, creating the legend when its mark has none.", scope: "any" },
  withGuideLayoutValidation(function (args = {}) {
    if (this.compositionSpec !== undefined) return editFacetParentLegend(this, "editLegend", args);
    if (missingLegendTarget(this, args)) return createMissingLegend(this, args);
    if (args.offset === OFFSET_RESET || args.alongOffset === OFFSET_RESET) return resetLegendOffsets(this, args);
    if (args.channel === "all") return editAllLegendBlocks(this, args);
    const split = splitGuideVisibility(args, ["labels", "titleStyle"]);
    if (Object.keys(split.visibility).length) {
      const target = resolveLegendTarget(this, args.target, "editLegend");
      const blocks = args.channel === undefined ? legendBlockDescriptors(this, target)
        : [resolveLegendBlock(this, args, "editLegend")];
      if (!blocks.length) throw new Error("Visibility requires an existing legend.");
      const changed = Object.keys(split.args).some(key => !["target", "channel"].includes(key));
      let next = changed ? editLegend.call(this, split.args) : this;
      for (const block of blocks) next = patchGuideVisibility(next, "legend", block.kind, split.visibility);
      return next;
    }
    validateOptionObject(args, OPTIONS, "editLegend");
    if (Object.hasOwn(args, "itemsOffset")) {
      const { itemsOffset, ...rest } = args;
      // Validate before executing any companion edit; all failures are atomic.
      patchLegendItemsOffset({}, itemsOffset);
      const changed = Object.keys(rest).some(key => !["target", "channel"].includes(key));
      let next = changed ? editLegend.call(this, rest) : this;
      const target = resolveLegendTarget(next, args.target, "editLegend");
      const blocks = args.channel === undefined ? legendBlockDescriptors(next, target)
        : [resolveLegendBlock(next, args, "editLegend")];
      if (!blocks.length) throw new Error("Legend itemsOffset requires an existing legend block.");
      for (const block of blocks) next = next._withLegendConfig(block.kind,
        patchLegendItemsOffset(next.guideConfigs.legend[block.kind], itemsOffset));
      return next.rematerializeLegend();
    }
    if (!Object.hasOwn(args, "clipHeight")) return recordLegendOffsetIntent(this, editLegendImplementation.call(this, args), args);
    const {clipHeight, ...rest} = args;
    const changed = Object.keys(rest).some(key => !["target", "channel"].includes(key));
    let view = this;
    if (clipHeight === "auto") {
      const target = resolveLegendTarget(view, args.target, "editLegend");
      const blocks = args.channel === undefined ? legendBlockDescriptors(view, target)
        : [resolveLegendBlock(view, args, "editLegend")];
      for (const block of blocks) view = view._withLegendConfig(block.kind,
        patchLegendClipHeight(block.config, "auto"));
    }
    let next = changed ? editLegendImplementation.call(view, rest) : view;
    const target = resolveLegendTarget(next, args.target, "editLegend");
    const descriptors = args.channel === undefined
      ? legendBlockDescriptors(next, target)
      : [resolveLegendBlock(next, args, "editLegend")];
    if (!descriptors.length) throw new Error("Legend clipHeight requires an existing legend block.");
    for (const descriptor of descriptors) {
      const config = patchLegendClipHeight(next.guideConfigs.legend[descriptor.kind], clipHeight);
      validateLegendClip(descriptor.kind, config);
      next = next._withLegendConfig(descriptor.kind, config);
    }
    return recordLegendOffsetIntent(this, next.rematerializeLegend(), args);
  })
);
