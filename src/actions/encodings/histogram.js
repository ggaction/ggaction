import { assertProgramSingleY } from "../../materialization/frameState.js";
import { previewPositionSequence } from "./position/resolve.js";
import { action } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { validateOptions, resolveTarget } from "./shared.js";

const HISTOGRAM_OPTIONS = Object.freeze([
  "field", "target", "coordinate", "maxBins", "binStep", "binBoundaries",
  "stack", "xScale", "yScale", "weight"
]);

const encodeHistogram = /* @__PURE__ */ action(
  {
    op: "encodeHistogram",
    description: "Encode a binned count histogram with a configurable layout stack."
  },
  function (args = {}) {
    validateOptions(args, HISTOGRAM_OPTIONS, "encodeHistogram");
    const { layer, dataset } = resolveTarget(this, args.target, ["bar"]);
    const { x, y } = histogramPositionOptions(args, layer);
    if (this.actionStack.length === 1) assertProgramSingleY(previewPositionSequence(this, layer, dataset, [["x", x], ["y", y]]), { allowIncomplete: true });
    return this.encodeX(x).encodeY(y);
  }
);

// A histogram already drawn keeps what a restatement leaves out: its binned
// field, its bins, its weight, and its stack. Only what the request says
// changes, as with every other encoder; `weight: undefined` withdraws a weight.
export function histogramPositionOptions(args, layer) {
    const binOptions = ["maxBins", "binStep", "binBoundaries"].filter(
      key => Object.hasOwn(args, key)
    );
    if (binOptions.length > 1) {
      throw annotateError(new Error(
        "encodeHistogram accepts only one of maxBins, binStep, or binBoundaries."
      ), { code: "invalid-option", optionPath: binOptions[1], candidates: binOptions });
    }
    const previous = layer?.encoding?.x?.bin === undefined ? undefined : layer.encoding;
    if (args.field === undefined && previous === undefined) {
      throw annotateError(new TypeError("encodeHistogram field must be a non-empty string."),
        { code: "invalid-option", optionPath: "field" });
    }
    const bin = Object.hasOwn(args, "binStep")
      ? { step: args.binStep }
      : Object.hasOwn(args, "binBoundaries")
        ? { boundaries: args.binBoundaries }
        : Object.hasOwn(args, "maxBins") || previous === undefined ? { maxBins: args.maxBins ?? 10 } : undefined;
    const x = {
      ...(args.field === undefined ? {} : { field: args.field }),
      ...(bin === undefined ? {} : { bin }),
      ...(Object.hasOwn(args, "weight") ? { weight: args.weight } : {})
    };
    const y = Object.hasOwn(args, "stack") || previous === undefined
      ? { stack: Object.hasOwn(args, "stack") ? args.stack : "zero" }
      : {};

    for (const key of ["target", "coordinate"]) {
      if (Object.hasOwn(args, key)) x[key] = args[key];
    }
    if (Object.hasOwn(args, "target")) y.target = args.target;
    if (Object.hasOwn(args, "xScale")) x.scale = args.xScale;
    if (Object.hasOwn(args, "yScale")) y.scale = args.yScale;

    return { x, y };
}

export function registerHistogramEncodingAction(ProgramClass) {
  ProgramClass.prototype.encodeHistogram = encodeHistogram;
}
