import { fieldTitle, shownLabels } from "../../../../selectors/datasets.js";
import { duplicateGuide, guideBinding } from "../../singular.js";
import { assertLegendBoundsInsideCanvas, resolveContinuousBounds, resolveLegendBackgroundFromBounds } from "../../../../materialization/guides/legendLayout.js";
import { legendThemeGap } from "../../../theme/state.js";
import { intrinsicLegendConfig } from "../../../../materialization/legendGroups.js";
import { resolveLegendItemLayout } from "../../../../layout/legendItems.js";
import { action, closedAction } from "../../../../core/action.js";
import { isPlainObject } from "../../../../core/immutable.js";
import {
  validateKeys,
  validateOptionObject,
  validateNonEmptyString
} from "../../../../core/validation.js";
import { formatDiscretizedIntervals } from "../../../../grammar/scales/index.js";
import { DEFAULT_COLORS, DEFAULT_FONT_FAMILY } from
  "../../../../theme/defaults.js";
import { editGraphicProperties, editLegendBackground, normalizeInitialLegendTitle, normalizeLegendBorder, normalizeItemLegendLayout, normalizeLegendTextOptions, normalizeLegendTitleOptions, resolveContinuousColorLayer, styleContinuousText, validateNonNegative, validatePositive } from "./common.js";
import { resolveLegendGraphicPlacement } from
  "../../../../materialization/graphicHierarchy.js";
import { resolveEffectiveLegendBlockConfig } from "../../../../materialization/guides/legendConfig.js";

const OPTIONS = [
  "target", "channels", "position", "align", "offset", "title",
  "symbol", "labels", "titleStyle", "itemGap", "rowPadding", "titlePadding", "direction", "border", "layout", "columns", "titlePosition"
];
const SYMBOL_OPTIONS = [
  "width", "height", "stroke", "strokeWidth"
];

export function normalizeIntervalLegend(args, theme) {
  validateOptionObject(args, OPTIONS, "createLegend");
  if (args.channels !== undefined && (
    !Array.isArray(args.channels) ||
    args.channels.length !== 1 ||
    args.channels[0] !== "color"
  )) {
    throw new Error('Interval legend requires channels: ["color"].');
  }
  const layout = normalizeItemLegendLayout({ ...args, ...(args.itemGap === undefined && legendThemeGap(theme) !== undefined ? { itemGap: legendThemeGap(theme) } : {}) });
  if (args.symbol !== undefined && !isPlainObject(args.symbol)) {
    throw new TypeError("createLegend.symbol must be a plain object.");
  }
  const source = args.symbol ?? {};
  validateKeys(source, SYMBOL_OPTIONS, "createLegend.symbol");
  const symbol = {
    width: source.width ?? 14,
    height: source.height ?? 12,
    stroke: source.stroke ?? "white",
    strokeWidth: source.strokeWidth ?? 0.5
  };
  validatePositive(symbol.width, "Legend symbol width");
  validatePositive(symbol.height, "Legend symbol height");
  validateNonNegative(symbol.strokeWidth, "Legend symbol strokeWidth");
  validateNonEmptyString(symbol.stroke, "Legend symbol stroke");
  return {
    target: args.target,
    ...layout,
    ...normalizeInitialLegendTitle(args.title),
    symbol,
    labels: normalizeLegendTextOptions(args.labels, "createLegend.labels", {
      offset: 8,
      color: DEFAULT_COLORS.text,
      fontSize: 12,
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: "normal"
    }),
    titleStyle: normalizeLegendTitleOptions(args.titleStyle, "createLegend.titleStyle", {
      color: DEFAULT_COLORS.text,
      fontSize: 13,
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: 600
    }),
    border: normalizeLegendBorder(args.border)
  };
}

export function resolveIntervalConfig(program, stored, channel = "color") {
  const label = channel === "color" ? "Interval legend" : "Stroke interval legend";
  const layer = resolveContinuousColorLayer(program, stored.target, channel);
  const encoding = layer.encoding[channel];
  if (encoding.fieldType !== "quantitative") {
    throw new Error(`${label} requires quantitative ${channel}.`);
  }
  const scale = program.resolvedScales[encoding.scale];
  if (!["quantize", "quantile", "threshold"].includes(scale?.type)) {
    throw new Error(`${label} requires a resolved discretized scale "${encoding.scale}".`);
  }
  return { encoding, scale, config: {
      ...stored,
      target: layer.id,
      scale: encoding.scale,
      ...(typeof encoding.field === "string" ? { field: encoding.field } : {}),
      title: stored.inferredTitle ? fieldTitle(program, layer.data, encoding.field) : stored.title,
      labels: shownLabels(program, layer.data, encoding.field, stored.labels)
    } };
}

export function resolveIntervalLayout(program, config, scale, label = "Interval legend") {
  config = intrinsicLegendConfig(program, config);
  const { plot, canvas } = resolveContinuousBounds(program);
  const labels = formatDiscretizedIntervals(scale.thresholds, config.labels.format);
  const layout = resolveLegendItemLayout(plot, config, labels, config.symbol, canvas, program.materializationConfigs.textMetrics);
  const occupiedBounds = layout.bounds;
  assertLegendBoundsInsideCanvas(
    occupiedBounds,
    canvas,
    `${label} layout`, config
  );
  const background = resolveLegendBackgroundFromBounds(
    occupiedBounds,
    config.border,
    canvas,
    label, config
  );
  return { labels, ...layout, background };
}

export const rematerializeIntervalLegend = /* @__PURE__ */ closedAction(
  {
    op: "rematerializeIntervalLegend",
    description: "Rematerialize a discretized color interval legend."
  }, [],
  function (args = {}) {
    const stored = this.guideConfigs.legend?.interval;
    if (stored === undefined) {
      throw new Error("Interval legend requires stored configuration.");
    }
    const { encoding, scale, config: currentConfig } = resolveIntervalConfig(this, stored);
    const config = resolveEffectiveLegendBlockConfig(this, "interval", currentConfig);
    const layout = resolveIntervalLayout(this, config, scale);
    let next = editGraphicProperties(this
      .editSemantic({ property: "guide.legend.color.scale", value: encoding.scale })
      .editSemantic({ property: "guide.legend.color.title", value: config.title })
      ._withLegendConfig("interval", currentConfig), "colorLegendSymbols", {
      length: scale.range.length,
      x: layout.symbolX,
      y: layout.itemY.map(value => value - config.symbol.height / 2),
      width: config.symbol.width,
      height: config.symbol.height,
      fill: scale.range,
      stroke: config.symbol.stroke,
      strokeWidth: config.symbol.strokeWidth,
      ...(config.blockSymbol?.opacity === undefined
        ? {}
        : { opacity: config.blockSymbol.opacity })
    });
    next = editGraphicProperties(next, "colorLegendLabels", {
      length: layout.labels.length,
      x: layout.labelX,
      y: layout.itemY,
      text: layout.labels
    });
    next = editLegendBackground(
      next,
      "colorLegendBackground",
      layout.background,
      config.border
    );
    next = styleContinuousText(next, "colorLegendLabels", config.labels);
    if (config.titleVisible === false) return next;
    next = editGraphicProperties(next, "colorLegendTitle", {
      x: layout.title.x,
      y: layout.title.y,
      text: config.title
    });
    return styleContinuousText(next, "colorLegendTitle", config.titleStyle, { align: layout.title.align });
  }
);

export function createIntervalLegendFromConfig(program, config) {
  const resolved = resolveIntervalConfig(program, config);
  resolveIntervalLayout(program, resolved.config, resolved.scale);
  let next = program
    .editSemantic({
      property: "guide.legend.color.scale",
      value: resolved.encoding.scale
    })
    .editSemantic({
      property: "guide.legend.color.title",
      value: resolved.config.title
    })
    ._withLegendConfig("interval", resolved.config);
  const placement = resolveLegendGraphicPlacement(next);
  if (resolved.config.border !== false) {
    next = next.createGraphics({
      id: "colorLegendBackground",
      type: "rect",
      ...placement
    });
  }
  next = next
    .createGraphics({
      id: "colorLegendSymbols",
      type: "rect",
      length: 0,
      ...resolveLegendGraphicPlacement(next, resolved.config.border === false
        ? {}
        : { after: "colorLegendBackground" })
    })
    .createGraphics({
      id: "colorLegendLabels",
      type: "text",
      length: 0,
      ...placement
    });
  if (resolved.config.titleVisible !== false) {
    next = next.createGraphics({
      id: "colorLegendTitle",
      type: "text",
      ...placement
    });
  }
  return next.rematerializeIntervalLegend();
}

export const createIntervalLegend = /* @__PURE__ */ action(
  {
    op: "createIntervalLegend",
    description: "Create a discretized color interval legend."
  },
  function (args = {}) {
    const config = normalizeIntervalLegend(args, this.materializationConfigs.theme);
    const resolved = resolveIntervalConfig(this, config);
    resolveIntervalLayout(this, resolved.config, resolved.scale);
    if (this.graphicSpec.objects.colorLegendSymbols !== undefined) {
      throw duplicateGuide("createIntervalLegend requires a missing interval legend.", "editLegend", guideBinding(this, "legend", "interval"));
    }
    return createIntervalLegendFromConfig(this, resolved.config);
  }
);
