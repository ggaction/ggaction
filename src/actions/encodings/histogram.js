import { hasAction } from "../../core/programActions.js";
import { assertProgramSingleY } from "../../materialization/frameState.js";
import { previewPositionSequence } from "./position/resolve.js";
import { action } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { binnedPositionChannel } from "../../grammar/binnedPosition.js";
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
    const drawn = binnedPositionChannel(layer);
    if (drawn !== undefined && args.orientation !== undefined && histogramBinChannel(args.orientation) !== drawn) {
      return turnHistogram(this, layer, drawn, args);
    }
    const { sequence } = histogramPositionOptions(args, layer);
    if (this.actionStack.length === 1) assertProgramSingleY(previewPositionSequence(this, layer, dataset, sequence), { allowIncomplete: true });
    // The binned position first, then the count that measures its bins.
    return sequence.reduce((next, [channel, options]) => next[channel === "x" ? "encodeX" : "encodeY"](options), this);
  }
);

// A histogram already drawn and restated with the other orientation is the
// same histogram turned, not a second one binned along the other position.
// The plot revision that turns a created histogram turns it (`editPlot`
// reads bars binned along a position as a histogram): same bins and counts,
// scales and guides on the other axes, colour and stack kept. What else the
// request states is then restated on the turned histogram, which keeps what
// the request leaves out.
function turnHistogram(program, layer, drawn, args) {
  if (!hasAction(program, "editPlot")) {
    throw annotateError(new Error(
      `encodeHistogram cannot turn the histogram "${layer.id}", which is binned along ${drawn}: a drawn plot is turned by editPlot({ target: "${layer.id}", orientation: "${args.orientation}" }).`
    ), { code: "incompatible-resource", reason: "orientation-turn", optionPath: "orientation", target: layer.id, use: "editPlot" });
  }
  const { orientation, field, ...rest } = args;
  const turned = program.editPlot({ target: layer.id, orientation });
  const restated = { ...rest, ...(field === undefined || field === layer.encoding[drawn].field ? {} : { field }) };
  return Object.keys(restated).some(key => key !== "target")
    ? turned.encodeHistogram({ ...restated, target: layer.id })
    : turned;
}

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
    const drawnChannel = binnedPositionChannel(layer);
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
