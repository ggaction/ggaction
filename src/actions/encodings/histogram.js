import { assertProgramSingleY } from "../../materialization/frameState.js";
import { previewPositionSequence } from "./position/resolve.js";
import { action } from "../../core/action.js";
import { validateOptions, resolveTarget } from "./shared.js";
import { annotateError } from "../../core/diagnostics.js";

const HISTOGRAM_OPTIONS = Object.freeze([
  "field", "target", "coordinate", "orientation", "maxBins", "binStep", "binBoundaries",
  "stack", "xScale", "yScale", "weight"
]);
const ORIENTATIONS = Object.freeze(["vertical", "horizontal"]);

const encodeHistogram = /* @__PURE__ */ action(
  {
    op: "encodeHistogram",
    description: "Encode a binned count histogram with a configurable layout stack."
  },
  function (args = {}) {
    validateOptions(args, HISTOGRAM_OPTIONS, "encodeHistogram");
    const { sequence } = histogramPositionOptions(args);
    const { layer, dataset } = resolveTarget(this, args.target, ["bar"]);
    if (this.actionStack.length === 1) assertProgramSingleY(previewPositionSequence(this, layer, dataset, sequence), { allowIncomplete: true });
    // The binned position first, then the count that measures its bins.
    return sequence.reduce((next, [channel, options]) => next[channel === "x" ? "encodeX" : "encodeY"](options), this);
  }
);

/** The position a histogram is binned along: x for vertical bars, y for horizontal ones. */
export function histogramBinChannel(orientation, operation = "encodeHistogram") {
  if (orientation === undefined) return "x";
  if (!ORIENTATIONS.includes(orientation)) {
    throw annotateError(new TypeError(`${operation} orientation must be "vertical" or "horizontal".`),
      { code: "invalid-option", optionPath: "orientation", candidates: [...ORIENTATIONS] });
  }
  return orientation === "horizontal" ? "y" : "x";
}

export function histogramPositionOptions(args) {
    const binOptions = ["maxBins", "binStep", "binBoundaries"].filter(
      key => Object.hasOwn(args, key)
    );
    if (binOptions.length > 1) {
      throw new Error(
        "encodeHistogram accepts only one of maxBins, binStep, or binBoundaries."
      );
    }
    const bin = Object.hasOwn(args, "binStep")
      ? { step: args.binStep }
      : Object.hasOwn(args, "binBoundaries")
        ? { boundaries: args.binBoundaries }
        : { maxBins: args.maxBins ?? 10 };
    // One position bins the field and the other counts each bin; scales
    // keep the names of their channels.
    const binned = histogramBinChannel(args.orientation);
    const measured = binned === "x" ? "y" : "x";
    const positions = {
      [binned]: {
        field: args.field,
        bin,
        ...(args.weight === undefined ? {} : { weight: args.weight })
      },
      [measured]: {
        stack: Object.hasOwn(args, "stack") ? args.stack : "zero"
      }
    };

    for (const key of ["target", "coordinate"]) {
      if (Object.hasOwn(args, key)) positions[binned][key] = args[key];
    }
    if (Object.hasOwn(args, "target")) positions[measured].target = args.target;
    if (Object.hasOwn(args, "xScale")) positions.x.scale = args.xScale;
    if (Object.hasOwn(args, "yScale")) positions.y.scale = args.yScale;

    return { x: positions.x, y: positions.y,
      sequence: [[binned, positions[binned]], [measured, positions[measured]]] };
}

export function registerHistogramEncodingAction(ProgramClass) {
  ProgramClass.prototype.encodeHistogram = encodeHistogram;
}
