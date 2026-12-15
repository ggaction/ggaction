import { isPlainObject } from "../../core/immutable.js";
import { annotateError } from "../../core/diagnostics.js";
import { assertFacadeBindingFrame, assertFacadePositionFrame } from "./frame.js";
import { framePositionScaleId } from "../encodings/position/frameScale.js";
import { resolveErrorBar } from "../errorBars/create.js";
import { intervalPositionBindings } from "../intervals/resolve.js";
import { action } from "../../core/action.js";
import { validateNonNegativeFinite } from "../../core/validation.js";
import { findDataset } from "../../selectors/datasets.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import {
  applyFacadeGuides,
  inferFacadeFieldType,
  normalizeAppearance,
  normalizeEncoding,
  normalizeFieldEncoding,
  normalizeGuides,
  resolveFacadeData,
  resolveFacadeId,
  targetArgs,
  validateFacadeOptions
} from "./shared.js";

const INTERVAL_OPTIONS = Object.freeze([
  "id", "data", "coordinate", "x", "y", "xOffset", "yOffset", "groupBy",
  "color", "point", "errorBar", "guides"
]);
const POINT_OPTIONS = Object.freeze([
  "maxItems",
  "clip",   "shape", "fill", "opacity", "stroke", "strokeWidth", "radius",
  ...STROKE_STYLE_PROPERTIES
]);
const ERROR_BAR_OPTIONS = Object.freeze([
  "caps", "capSize", "stroke", "strokeWidth", "strokeDash", "opacity",
  ...STROKE_STYLE_PROPERTIES
]);

function intervalChannel(program, coordinate, value, operation, channel, id, data) {
  const encoding = normalizeFieldEncoding(value, `${operation} ${channel}`);
  let fieldType = channel === "y" ? "quantitative" : undefined;
  if (fieldType === undefined) {
    try { fieldType = inferFacadeFieldType(program, data, encoding, `${operation} ${channel}`); } catch { /* The plot says so itself. */ }
  }
  return {
    ...encoding,
    scale: {
      ...(encoding.scale ?? {}),
      id: framePositionScaleId(program, { coordinate, channel, said: encoding.scale?.id, own: `${id}${channel.toUpperCase()}`, fieldType })
    }
  };
}

function centerField(program, config) {
  if (config.intervalMode === "explicit") return config.centerField;
  const dataset = findDataset(program, config.data);
  const transform = dataset?.transform?.[0];
  if (transform?.type !== "interval") {
    throw new Error(`Interval plot requires interval provenance for dataset "${config.data}".`);
  }
  return transform.as.center;
}

function applyIntervalPointPositions(program, id, config) {
  const vertical = config.orientation === "vertical";
  const positionChannel = vertical ? "x" : "y";
  const intervalChannelName = vertical ? "y" : "x";
  let next = program[positionChannel === "x" ? "encodeX" : "encodeY"]({
    target: id,
    field: config.positionField,
    fieldType: config.positionFieldType,
    ...(config.positionTemporalUnit === undefined
      ? {}
      : { temporalUnit: config.positionTemporalUnit }),
    coordinate: config.coordinate,
    scale: { id: config.positionScale }
  });
  next = next[intervalChannelName === "x" ? "encodeX" : "encodeY"]({
    target: id,
    field: centerField(next, config),
    fieldType: "quantitative",
    coordinate: config.coordinate,
    scale: { id: config.intervalScale }
  });
  if (config.offset !== undefined) {
    next = next[config.offset.channel === "xOffset" ? "encodeXOffset" : "encodeYOffset"]({
      target: id,
      field: config.offset.field,
      fieldType: config.offset.fieldType,
      scale: { id: config.offset.scale },
      paddingInner: config.offset.paddingInner,
      paddingOuter: config.offset.paddingOuter
    });
  }
  return next;
}

// A colour field the author's rows have but the interval's summary does not
// (it summarizes by its category alone) is said as such: the summary keeps a
// field it groups by, which `groupBy` names.
function assertColourSummarized(program, color, summary, source, operation) {
  if (typeof color?.field !== "string" || summary === source) return;
  const columns = rows => [...new Set((rows ?? []).slice(0, 64).flatMap(row => isPlainObject(row) ? Object.keys(row) : []))];
  const kept = columns(findDataset(program, summary)?.values).filter(name => !name.startsWith("__"));
  if (kept.length === 0 || kept.includes(color.field) || !columns(findDataset(program, source)?.values).includes(color.field)) return;
  const grouped = kept.filter(name => columns(findDataset(program, source)?.values).includes(name));
  throw annotateError(new Error(`${operation} color "${color.field}" is a column of "${source}", but the interval summarizes ` +
    `its rows by ${grouped.map(name => `"${name}"`).join(", ") || "its position"} alone, so no interval has one "${color.field}". ` +
    `groupBy: "${color.field}" summarizes by it as well.`), {
    code: "invalid-value", reason: "field-unavailable", optionPath: "color", field: color.field, candidates: grouped
  });
}

export const createIntervalPlot = /* @__PURE__ */ action(
  {
    op: "createIntervalPlot",
    description: "Create a center point and matching statistical or explicit interval."
  },
  function (args = {}) {
    const operation = "createIntervalPlot";
    validateFacadeOptions(args, INTERVAL_OPTIONS, operation);
    const id = resolveFacadeId(this, args.id, { defaultId: "intervalPlot", operation });
    const data = resolveFacadeData(this, args.data, operation);
    const x = intervalChannel(this, args.coordinate, args.x, operation, "x", id, data);
    const y = intervalChannel(this, args.coordinate, args.y, operation, "y", id, data);
    const point = normalizeAppearance(args.point, POINT_OPTIONS, `${operation} point`);
    const { radius, ...pointAppearance } = point;
    if (radius !== undefined) validateNonNegativeFinite(radius, `${operation} point radius`);
    const errorBar = normalizeAppearance(
      args.errorBar,
      ERROR_BAR_OPTIONS,
      `${operation} errorBar`
    );
    const color = normalizeEncoding(args.color, `${operation} color`);
    const guides = normalizeGuides(args.guides, operation);
    const intervalId = `${id}Interval`;

    const intervalOptions = {
      id: intervalId,
      data,
      x,
      y,
      ...(args.xOffset === undefined ? {} : { xOffset: args.xOffset }),
      ...(args.yOffset === undefined ? {} : { yOffset: args.yOffset }),
      ...(Object.hasOwn(args, "groupBy") ? { groupBy: args.groupBy } : {}),
      ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }),
      ...errorBar
    };
    const planned = resolveErrorBar(this, intervalOptions);
    assertFacadeBindingFrame(this, { id, data: planned.dataId, mark: { type: "point" }, coordinate: planned.coordinate,
      bindings: intervalPositionBindings(planned, true), guides });
    let next = this.createErrorBar(intervalOptions);
    const config = next.markConfigs[intervalId]?.errorBar;
    if (config === undefined) {
      throw new Error(`Interval plot child "${intervalId}" has no interval owner configuration.`);
    }
    next = next.createPointMark({ id, data: config.data, ...pointAppearance });
    next = applyIntervalPointPositions(next, id, config);
    if (radius !== undefined) next = next.encodePointRadius({ target: id, value: radius });
    if (color !== undefined) {
      assertColourSummarized(next, color, config.data, data, operation);
      next = next.encodeColor(targetArgs(color, id));
    }
    next = next._withMarkConfig(id, {
      ...next.markConfigs[id],
      intervalPlot: { intervalId, materialized: true }
    });
    return applyFacadeGuides(next, guides, id, guides);
  }
);

const REGRESSION_OPTIONS = Object.freeze([
  "id", "data", "coordinate", "x", "y", "color", "size", "shape", "point",
  "groupBy", "method", "degree", "span", "robustIterations", "confidenceMethod", "level", "confidence",
  "interval", "band", "line", "placement", "predict", "sourceBinding", "missing", "guides"
]);

export const createRegressionPlot = /* @__PURE__ */ action(
  {
    op: "createRegressionPlot",
    description: "Create a scatter plot with a fitted regression line and optional interval band."
  },
  function (args = {}) {
    const operation = "createRegressionPlot";
    validateFacadeOptions(args, REGRESSION_OPTIONS, operation);
    const id = resolveFacadeId(this, args.id, { defaultId: "regressionPlot", operation });
    const data = resolveFacadeData(this, args.data, operation);
    const guides = normalizeGuides(args.guides, operation);
    assertFacadePositionFrame(this, { id, data, mark: { type: "point" }, coordinate: args.coordinate,
      positions: [["x", normalizeFieldEncoding(args.x, `${operation} x`)], ["y", normalizeFieldEncoding(args.y, `${operation} y`)]], guides });
    let next = this.createScatterPlot({
      id,
      data,
      x: args.x,
      y: args.y,
      ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }),
      ...(args.color === undefined ? {} : { color: args.color }),
      ...(args.size === undefined ? {} : { size: args.size }),
      ...(args.shape === undefined ? {} : { shape: args.shape }),
      ...(args.point === undefined ? {} : { point: args.point }),
      guides: false
    });
    const regression = Object.fromEntries([
      "groupBy", "method", "degree", "span", "robustIterations", "confidenceMethod", "level",
      "confidence", "interval", "band", "line", "placement", "predict", "sourceBinding", "missing"
    ].filter(key => Object.hasOwn(args, key)).map(key => [key, args[key]]));
    next = next.createRegression({ target: id, ...regression });
    return applyFacadeGuides(next, guides, id, guides);
  }
);
