import { plotMissing } from './missing.js';
import { assertFacadePositionFrame } from "./frame.js";
import { action } from "../../core/action.js";
import { isBarCategoryEncoding } from "../../grammar/bars/policy.js";
import { RECT_STYLE_PROPERTIES } from "../../grammar/roundedRect.js";
import {
  applyFacadeGuides,
  inferFacadeFieldType,
  normalizeAppearance,
  normalizeEncoding,
  normalizeFieldEncoding,
  normalizeGuides,
  normalizeTargetOptions,
  positionArgs,
  resolveFacadeData,
  resolveFacadeId,
  targetArgs,
  validateFacadeOptions
} from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "orientation", "x", "y", "color", "width", "bar", "missing", "guides"
]);
const BAR_OPTIONS = Object.freeze([
  "clip",   "fill", "opacity", "stroke", "strokeWidth", ...RECT_STYLE_PROPERTIES
]);

function normalizeBarPosition(value, label) {
  const encoding = normalizeFieldEncoding(value, label);
  if (!Object.hasOwn(encoding, "lower") && !Object.hasOwn(encoding, "upper")) return encoding;
  validateFacadeOptions(encoding, ["lower", "upper", "fieldType", "scale"], label);
  if (typeof encoding.lower !== "string" || !encoding.lower.length ||
      typeof encoding.upper !== "string" || !encoding.upper.length) {
    throw new TypeError(`${label} range requires lower and upper field names.`);
  }
  if (encoding.fieldType !== undefined && encoding.fieldType !== "quantitative") {
    throw new Error(`${label} range must be quantitative.`);
  }
  return { ...encoding, fieldType: "quantitative" };
}

export const createBarPlot = /* @__PURE__ */ action(
  {
    op: "createBarPlot",
    description: "Create a Cartesian bar plot, including interval-width X bins with Y aggregates, from existing chart data."
  },
  function (args = {}) {
    validateFacadeOptions(args, OPTIONS, "createBarPlot");
    const id = resolveFacadeId(this, args.id, {
      defaultId: "barPlot",
      operation: "createBarPlot"
    });
    const data = resolveFacadeData(this, args.data, "createBarPlot");
    const missing = plotMissing(this, data, args, ["x", "y", "color"]);
    const bar = normalizeAppearance(args.bar, BAR_OPTIONS, "createBarPlot bar");
    const x = normalizeBarPosition(args.x, "createBarPlot x");
    const y = normalizeBarPosition(args.y, "createBarPlot y");
    const xRange = Object.hasOwn(x, "lower");
    const yRange = Object.hasOwn(y, "lower");
    if (xRange && yRange) throw new Error("createBarPlot accepts only one range channel.");
    const typed = { x: x.fieldType !== undefined, y: y.fieldType !== undefined };
    x.fieldType = inferFacadeFieldType(this, data, x, "createBarPlot x");
    y.fieldType = inferFacadeFieldType(this, data, y, "createBarPlot y");
    // The position opposite a summary is the one the bars stand on: a number
    // field named there without a type is read as categories (one bar a year),
    // as the position encoders and the `category` role word read it.
    const summarized = position => position.aggregate !== undefined && position.bin === undefined;
    const standsOn = (position, other, stated) => !stated && position.fieldType === "quantitative" &&
      position.aggregate === undefined && position.bin === undefined && !Object.hasOwn(position, "lower") && summarized(other);
    if (standsOn(x, y, typed.x)) x.fieldType = "nominal";
    else if (standsOn(y, x, typed.y)) y.fieldType = "nominal";
    const color = normalizeEncoding(args.color, "createBarPlot color");
    const width = normalizeTargetOptions(args.width, "createBarPlot width");
    const guides = normalizeGuides(args.guides, "createBarPlot");
    const numeric = x.fieldType === "quantitative" && y.fieldType === "quantitative" &&
      x.bin === undefined && y.bin === undefined && x.aggregate === undefined && y.aggregate === undefined;
    if (args.orientation !== undefined && !numeric) throw new Error("createBarPlot orientation requires raw numeric positions.");
    const orientation = numeric ? args.orientation ?? (xRange ? "horizontal" : "vertical") : undefined;
    if (numeric && ((xRange && orientation !== "horizontal") || (yRange && orientation !== "vertical"))) {
      throw new Error("createBarPlot range must match its numeric measure orientation.");
    }

    if (!numeric && ((xRange && !isBarCategoryEncoding(y)) || (yRange && !isBarCategoryEncoding(x)))) {
      throw new Error("createBarPlot range requires a categorical or temporal opposite position.");
    }
    // A summary is bound before the position its bars stand on, so a type the
    // request states for that position is read against the summary, and a
    // quantitative one is refused as the position encoders refuse it.
    const positions = isBarCategoryEncoding(y) || orientation === "horizontal" || (summarized(y) && !summarized(x) && !isBarCategoryEncoding(x) && !xRange && x.bin === undefined)
      ? [["encodeY", y], [xRange ? "encodeXRange" : "encodeX", x]]
      : [["encodeX", x], [yRange ? "encodeYRange" : "encodeY", y]];
    assertFacadePositionFrame(this, { id, data, mark: { type: "bar", ...bar,
      ...(missing === undefined ? {} : { missing }), ...(orientation === undefined ? {} : { orientation }) },
      coordinate: args.coordinate, positions: positions.map(([operation, value]) => [operation[6].toLowerCase(), value]), guides });
    let next = this.createBarMark({ id, data, ...bar, ...(missing === undefined ? {} : { missing }), ...(orientation === undefined ? {} : { orientation }) });
    for (const [operation, encoding] of positions) {
      next = next[operation](positionArgs(encoding, {
        target: id, coordinate: args.coordinate
      }));
    }
    if (color !== undefined) next = next.encodeColor(targetArgs(color, id));
    if (width !== undefined) next = next.encodeBarWidth(targetArgs(width, id));
    return applyFacadeGuides(next, guides, id);
  }
);
