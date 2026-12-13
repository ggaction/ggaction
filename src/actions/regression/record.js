import { canonicalJSON } from "../../core/contentDigest.js";
import { isPlainObject } from "../../core/immutable.js";
import { normalizeRegressionParameters } from "../../grammar/regression/index.js";
import { mergeOptions, plotRecord, registerPlotPartRevision } from "../charts/plotRecord.js";
import { resolveRegressionOwner } from "./edit.js";
import {
  findRegressionPoint, followsRegressionSource, REGRESSION_FIT_OPTIONS, REGRESSION_MODEL_OPTIONS, REGRESSION_PLOT_ACTION,
  statedRegressionRevision
} from "./resolve.js";

// A regression plot's request says where its points sit and how its regression
// is fitted. A request to the regression itself (editRegression, or
// createRegression over the regression that is there) changes how it is
// fitted, and that is part of the plot's request from then on: making the
// plot again makes the regression as it is now. The fields and data a
// regression is given are not the plot's `x` and `y` (those are the points'
// positions) and stay the regression's own state; the request records only
// whether the regression follows the points or stays where it was put, so the
// record and the regression's binding always say the same.

function pick(options, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(options, key)).map(key => [key, options[key]]));
}

function sameModel(options, parameters) {
  try {
    return canonicalJSON(normalizeRegressionParameters(options)) ===
      canonicalJSON(normalizeRegressionParameters(pick(parameters, REGRESSION_MODEL_OPTIONS)));
  } catch { return false; }
}

// The model the request names, in the fewest words that still give the model
// the regression is fitted by now: what it says when that is so; else what
// this request stated and what else it says that still holds; else the model
// in full.
function modelInRequest(options, stated, parameters) {
  const named = pick(options, REGRESSION_MODEL_OPTIONS);
  if (sameModel(named, parameters)) return named;
  const holds = (key, value) => canonicalJSON(value) ===
    canonicalJSON(parameters[key === "confidence" ? "level" : key] ?? null);
  const kept = Object.fromEntries(Object.entries(named).filter(([key, value]) =>
    Object.hasOwn(stated, key) || holds(key, value)));
  for (const candidate of [kept, { ...kept, method: parameters.method }]) {
    if (sameModel(candidate, parameters)) return candidate;
  }
  return pick(parameters, REGRESSION_MODEL_OPTIONS);
}

/**
 * The request of the plot `owner` after a request that `stated` these fit
 * options to its regression: what it stated, and whatever else the plot's
 * request must now say so that making the plot again makes the regression as
 * it is: its model, whether it has a band, its prediction grid and
 * missing-value policy, and its binding. Undefined when `owner` has no record.
 */
export function regressionInPlotRequest(program, owner, stated) {
  const record = plotRecord(program, owner);
  const config = program.markConfigs[owner]?.regression;
  if (record === undefined || config === undefined) return undefined;
  const { parameters } = config;
  const options = mergeOptions(record.options, stated);
  const model = modelInRequest(options, stated, parameters);
  for (const key of REGRESSION_MODEL_OPTIONS) {
    if (Object.hasOwn(model, key)) options[key] = model[key];
    else delete options[key];
  }
  // A band is what the model draws unless the request says `false`.
  const banded = parameters.method !== "loess" && parameters.interval !== false;
  if (config.bandId !== undefined) {
    if (options.band === false) delete options.band;
  } else if (banded) {
    options.band = false;
  } else if (isPlainObject(options.band)) {
    delete options.band;
  }
  // A grid replaces the one before it, whichever form either takes.
  if (parameters.predict === undefined) delete options.predict;
  else if (Object.hasOwn(stated, "predict")) options.predict = stated.predict;
  if (parameters.missing === undefined) delete options.missing;
  const binding = followsRegressionSource(program, owner) ? "follow" : "fixed";
  if (binding !== (options.sourceBinding ?? "follow")) options.sourceBinding = binding;
  return options;
}

function regressionPlotRevision(result, { source, operation, args }) {
  let owner;
  // The marks the request was about, read as its action read them.
  try {
    owner = operation === "createRegression" ? findRegressionPoint(source, args.target)
      : resolveRegressionOwner(source, args.target);
  } catch { return undefined; }
  if (plotRecord(result, owner.id)?.action !== REGRESSION_PLOT_ACTION) return undefined;
  // What the request said to the regression, as its action read it.
  const said = operation === "createRegression" ? statedRegressionRevision(args) : args;
  const stated = pick(said, REGRESSION_FIT_OPTIONS.filter(key => key !== "sourceBinding"));
  return { owner: owner.id, options: regressionInPlotRequest(result, owner.id, stated) };
}

export function registerRegressionPlotRevisions() {
  for (const operation of ["createRegression", "editRegression"]) {
    registerPlotPartRevision(operation, regressionPlotRevision);
  }
}
