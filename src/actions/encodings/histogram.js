import { assertProgramSingleY } from "../../materialization/frameState.js";
import { previewPositionSequence } from "./position/resolve.js";
import { action } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { validateOptions, resolveTarget } from "./shared.js";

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
    const { layer, dataset } = resolveTarget(this, args.target, ["bar"]);
    const { sequence } = histogramPositionOptions(args, layer);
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

// A histogram already drawn keeps what a restatement leaves out: its binned
// field, its orientation, its bins, its weight, and its stack. Only what the
// request says changes, as with every other encoder; `weight: undefined`
// withdraws a weight.
export function histogramPositionOptions(args, layer) {
    const binOptions = ["maxBins", "binStep", "binBoundaries"].filter(
      key => Object.hasOwn(args, key)
    );
    if (binOptions.length > 1) {
      throw annotateError(new Error(
        "encodeHistogram accepts only one of maxBins, binStep, or binBoundaries."
      ), { code: "invalid-option", optionPath: binOptions[1], candidates: binOptions });
    }
    const drawnChannel = ["x", "y"].find(channel => layer?.encoding?.[channel]?.bin !== undefined);
    const binned = args.orientation === undefined && drawnChannel !== undefined
      ? drawnChannel
      : histogramBinChannel(args.orientation);
    const previous = drawnChannel === binned ? layer.encoding : undefined;
    if (args.field === undefined && previous === undefined) {
      throw annotateError(new TypeError("encodeHistogram field must be a non-empty string."),
        { code: "invalid-option", optionPath: "field" });
    }
    const bin = Object.hasOwn(args, "binStep")
      ? { step: args.binStep }
      : Object.hasOwn(args, "binBoundaries")
        ? { boundaries: args.binBoundaries }
        : Object.hasOwn(args, "maxBins") || previous === undefined ? { maxBins: args.maxBins ?? 10 } : undefined;
    // One position bins the field and the other counts each bin; scales
    // keep the names of their channels.
    const measured = binned === "x" ? "y" : "x";
    const positions = {
      [binned]: {
        ...(args.field === undefined ? {} : { field: args.field }),
        ...(bin === undefined ? {} : { bin }),
        ...(Object.hasOwn(args, "weight") ? { weight: args.weight } : {})
      },
      [measured]: Object.hasOwn(args, "stack") || previous === undefined
        ? { stack: Object.hasOwn(args, "stack") ? args.stack : "zero" }
        : {}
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
