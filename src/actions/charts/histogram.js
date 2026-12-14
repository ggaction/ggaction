import { assertFacadePositionFrame } from "./frame.js";
import { histogramBinChannel, histogramPositionOptions } from "../encodings/histogram.js";
import { action } from "../../core/action.js";
import { validateNonEmptyString } from "../../core/validation.js";
import { RECT_STYLE_PROPERTIES } from "../../grammar/roundedRect.js";
import {
  applyFacadeGuides,
  normalizeAppearance,
  normalizeEncoding,
  normalizeGuides,
  resolveFacadeData,
  resolveFacadeId,
  targetArgs,
  validateFacadeOptions
} from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "field", "orientation", "maxBins", "binStep",
  "binBoundaries", "stack", "xScale", "yScale", "weight", "color", "bar", "guides"
]);
const BAR_OPTIONS = Object.freeze([
  "clip",   "fill", "opacity", "stroke", "strokeWidth", ...RECT_STYLE_PROPERTIES
]);
const HISTOGRAM_OPTIONS = Object.freeze([
  "orientation", "maxBins", "binStep", "binBoundaries", "stack", "xScale", "yScale", "weight"
]);

export const createHistogram = /* @__PURE__ */ action(
  {
    op: "createHistogram",
    description: "Create a binned count histogram from existing chart data."
  },
  function (args = {}) {
    validateFacadeOptions(args, OPTIONS, "createHistogram");
    const id = resolveFacadeId(this, args.id, {
      defaultId: "histogram",
      operation: "createHistogram"
    });
    const data = resolveFacadeData(this, args.data, "createHistogram");
    const field = validateNonEmptyString(args.field, "createHistogram field");
    const bar = normalizeAppearance(args.bar, BAR_OPTIONS, "createHistogram bar");
    const color = normalizeEncoding(args.color, "createHistogram color");
    const guides = normalizeGuides(args.guides, "createHistogram");
    const histogram = Object.fromEntries(
      HISTOGRAM_OPTIONS
        .filter(key => Object.hasOwn(args, key))
        .map(key => [key, args[key]])
    );

    histogramBinChannel(args.orientation, "createHistogram");
    const positions = histogramPositionOptions({ field, ...histogram });
    assertFacadePositionFrame(this, { id, data, mark: { type: "bar", ...bar }, coordinate: args.coordinate,
      positions: positions.sequence, guides });
    let next = this
      .createBarMark({ id, data, ...bar })
      .encodeHistogram({
        field,
        target: id,
        ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }),
        ...histogram
      });
    if (color !== undefined) next = next.encodeColor(targetArgs(color, id));
    return applyFacadeGuides(next, guides, id);
  }
);
