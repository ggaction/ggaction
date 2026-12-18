import { hasAction, isLibraryProgram } from "../../core/programActions.js";
import { registerRequestRefusal } from "../../core/action.js";
import { chooseUntargetedData } from "./dataChoice.js";
import { currentAuthoredData } from "../../selectors/markOwners.js";
import { advisedError, annotateError, asFirstStep, getErrorDetails } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { isPlotCreator, isRebuildingEditor } from "./plotRecord.js";
import { isFramePolicyError } from "../../grammar/framePolicy.js";

// A plot added to a chart shares the frame of the plots already there: the
// same axes, read against the same scales. A plot whose positions cannot be
// read on those axes (a category where the frame measures, a measure of
// another kind) is refused for that reason, whichever step of making it met
// the difference first, and the refusal names the call that draws it: the
// same plot in a frame of its own beside the chart. The refusal is said only
// when that call draws, so what it offers always works; any other failure of
// the request (a field that is not there, an option that is not one) fails
// there too and keeps its own words.
const OWN_REFUSALS = Object.freeze(new Set(["duplicate-id", "ambiguous-resource", "invalid-option"]));
// What a request states about a guide the chart already has is about that guide.
const OWN_REASONS = Object.freeze(new Set(["incompatible-frame", "guide-conflict"]));
const SHARES = Object.freeze([undefined, { x: false, y: false }]);

// The trial is made on the program class that defines the action, so a class
// that extends it to observe its own requests sees the request alone.
function plain(source) {
  let defining;
  for (let proto = Object.getPrototypeOf(source); proto !== null && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    if (Object.hasOwn(proto, "createAdjacentPlot")) defining = proto;
  }
  return defining === undefined || defining === Object.getPrototypeOf(source) ? source : new defining.constructor({ ...source });
}

// The data the request read without naming it: a plot beside the chart is
// told, because there it would otherwise read the chart's.
function readData(program, operation, args) {
  if (args.data !== undefined) return undefined;
  try {
    return chooseUntargetedData(program, args, operation) ?? currentAuthoredData(program);
  } catch {
    return undefined;
  }
}

// Several refusal checks can try the same maker on one immutable chart.
// Keep only its last simple request, including an unsuccessful search. An
// editor with different fields or structured options still has to prove it.
const arrangements = new WeakMap();
function drawsBeside(program, operation, args) {
  const source = plain(program);
  const { id, ...written } = args;
  void id;
  const data = readData(program, operation, written);
  if (!isLibraryProgram(source.constructor) || !Object.values(written).every(value => typeof value === "string")) {
    return tryArrangements(source, operation, written, data);
  }
  let makers = arrangements.get(source);
  if (!makers) arrangements.set(source, makers = new Map());
  const key = JSON.stringify(Object.entries(written));
  const previous = makers.get(operation);
  if (previous?.key === key) return previous.result;
  const result = tryArrangements(source, operation, written, data);
  makers.set(operation, { key, result });
  return result;
}

function tryArrangements(source, operation, written, data) {
  for (const options of data === undefined ? [written] : [written, { ...written, data }]) {
    for (const share of SHARES) {
      for (const position of ["right", "bottom"]) {
        try {
          source.createAdjacentPlot({ position, plot: { action: operation, options }, ...(share === undefined ? {} : { share }) });
          return { position, share, ...(options === written ? {} : { data }) };
        } catch { /* The next arrangement may hold it. */ }
      }
    }
  }
  return undefined;
}

function incompatibleFrame(source, args, error, operation) {
  if (!isPlotCreator(operation) || !isPlainObject(args) || !hasAction(source, "createAdjacentPlot")) return undefined;
  if (source.compositionSpec !== undefined || !source.semanticSpec.layers.some(layer => layer.coordinate !== undefined)) return undefined;
  const details = getErrorDetails(error) ?? {};
  if (OWN_REFUSALS.has(details.code) || OWN_REASONS.has(details.reason)) return undefined;
  // A request that does not say what it draws (an option of the wrong kind,
  // a role left out) is refused for that: beside the chart it would only draw
  // by taking the roles of the plot it stands next to.
  if (error instanceof TypeError || error instanceof RangeError) return undefined;
  const beside = drawsBeside(source, operation, args);
  if (beside === undefined) return undefined;
  const said = [`plot: { action: "${operation}", options: { ${beside.data === undefined ? "" : `data: "${beside.data}", `}... } }`,
    ...(beside.position === "right" ? [] : [`position: "${beside.position}"`]),
    ...(beside.share === undefined ? [] : ["share: { x: false, y: false }"])].join(", ");
  // A frame policy refusal lists the frame's bindings: the request is told what it means for it.
  const policy = isFramePolicyError(error);
  const { use: _use, reason: _reason, optionPath: _optionPath, ...own } = details;
  void _use; void _reason; void _optionPath;
  const { resourceId: _frame, candidates: _bindings, ...plainDetails } = own;
  void _frame; void _bindings;
  const kept = policy ? plainDetails : own;
  return annotateError(advisedError(
    `${policy ? "" : `${error.message} `}${operation} adds its marks to the frame the chart already has, and these positions cannot be read on its axes.`,
    ` createAdjacentPlot({ ${said} }) draws the plot in a frame of its own beside the chart.`, { cause: error }, error.constructor),
  { ...kept, code: "incompatible-resource", reason: "incompatible-frame", use: "createAdjacentPlot" });
}
// A request that redraws a plot (a turn, another kind of mark) moves its
// positions onto other scales and leaves the marks drawn in its frame reading
// the scales it left, and the frame reads one scale an axis. The scale is
// shared: the refusal is the one a re-encoding of a shared scale gets, and it
// names the mark in the way only when the same request runs once that mark
// is removed. A request that names a scale itself asked for the second scale
// and keeps the frame's own refusal.
const REDRAWS = Object.freeze(new Set(["editPlot", "changeAggregate", "changeOrientation", "switchMark"]));
const namesScale = value => Array.isArray(value) ? value.some(namesScale)
  : isPlainObject(value) && Object.entries(value).some(([key, inner]) => /scale$/i.test(key) || namesScale(inner));

function sharedFrame(source, args, error, operation) {
  if (!isFramePolicyError(error) || !isPlainObject(args) || !hasAction(source, "removeMark")) return undefined;
  if (!(REDRAWS.has(operation) || isRebuildingEditor(operation)) || namesScale(args)) return undefined;
  if (source.compositionSpec !== undefined) return undefined;
  const { resourceId: _frame, candidates: _bindings, use: _use, reason: _reason, optionPath: _optionPath, ...own } = getErrorDetails(error) ?? {};
  void _frame; void _bindings; void _use; void _reason; void _optionPath;
  for (const { id } of source.semanticSpec.layers) {
    if (id === args.target) continue;
    try {
      source.removeMark({ target: id })[operation](args);
    } catch {
      continue;
    }
    return asFirstStep(annotateError(advisedError(
      `${operation} would move the plot's positions onto other scales, and "${id}" is drawn in the same frame and reads the scales they have now.`,
      ` removeMark({ target: "${id}" }) and then this call run here.`, { cause: error }, error.constructor),
    { ...own, code: "incompatible-resource", reason: "shared-scale", use: "removeMark", target: id,
      dependencies: [id, ...(typeof args.target === "string" ? [args.target] : [])] }));
  }
  return undefined;
}

/** Say the refusal of a plot that cannot share the chart's frame with the call that draws it. */
export function registerFrameRefusal() {
  registerRequestRefusal(incompatibleFrame);
  registerRequestRefusal(sharedFrame);
}
