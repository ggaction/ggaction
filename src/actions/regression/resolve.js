import { requireStringValue as requireRegressionField } from "../../core/validation.js";
export { requireStringValue as requireRegressionField } from "../../core/validation.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { adviseCall, advisedError, annotateError } from "../../core/diagnostics.js";
import { currentDataId, findDataset } from "../../selectors/datasets.js";
import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";
import { isPlainObject } from "../../core/immutable.js";
import { findLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { plotOwner } from "../../selectors/markOwners.js";

// What a regression is asked for beside the points and the fields it is fitted to.
export const REGRESSION_FIT_OPTIONS = Object.freeze([
  "groupBy", "method", "degree", "span", "robustIterations",
  "confidenceMethod", "level", "confidence", "interval", "band", "line"
  , "predict", "sourceBinding", "missing", "placement"
]);

// The options that together name the model a regression is fitted by. They are
// one decision: a request that names any of them names the model.
export const REGRESSION_MODEL_OPTIONS = Object.freeze([
  "method", "degree", "span", "robustIterations", "confidenceMethod", "level", "confidence", "interval"
]);

// The plot whose own request fits a regression to the points it draws.
export const REGRESSION_PLOT_ACTION = "createRegressionPlot";

// `groupBy: true` is "grouped as the points are": what leaving `groupBy` out
// means, sayable where a grouping was named before. It is not a word, so no
// field name is taken (a column may be called "auto"); `false` is its opposite.
export const SERIES_GROUP = true;

/**
 * What a createRegression request states, said to the regression that is
 * already there: every option it gives a value, and a grouping withdrawn by
 * an explicit `undefined` as one fit for all points (`false`), which is what
 * that means on a first request.
 */
export function statedRegressionRevision(args) {
  const stated = Object.fromEntries(Object.entries(args).filter(([key, value]) => key !== "target" && value !== undefined));
  if (Object.hasOwn(args, "groupBy") && args.groupBy === undefined) stated.groupBy = false;
  return stated;
}

/** Whether a request leaves the grouping to the points: it names none, or says so. */
export function readsSeriesGroup(args) {
  return !Object.hasOwn(args, "groupBy") || args.groupBy === SERIES_GROUP;
}

/**
 * A regression that takes its grouping from its points draws one line per
 * series when every series can be fitted, and one line for all points when
 * one cannot (too few rows, no spread in x): what the points show decides,
 * never the order of the calls. `grouped` fits by the series and `overall`
 * without; when neither fits, the grouped fit's error is thrown.
 */
export function fitBySeriesOrAll(grouped, overall) {
  try {
    return grouped();
  } catch (error) {
    try { return overall(); } catch { throw error; }
  }
}

/** The regression of `id` with its grouping marked as read from its points. */
export function withInferredGroup(program, id) {
  const config = program.markConfigs[id];
  if (config.regression.groupByInferred === true) return program;
  return program._withMarkConfig(id, { ...config, regression: { ...config.regression, groupByInferred: true } });
}

/** The marks that carry a regression, in layer order. */
export function regressionOwners(program) {
  return program.semanticSpec.layers.filter(layer => program.markConfigs[layer.id]?.regression !== undefined);
}

// The mark an untargeted regression request is about, among `candidates`: the
// one being worked on, or the one the current mark belongs to (a fit line is
// the current mark right after its regression is made), or the only one.
export function impliedRegressionMark(program, candidates) {
  return selectImplicitLayer(program, candidates, plotOwner(program, program.context.currentMark));
}

export function requireRegressionObject(value, label) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
  return value;
}

// A regression is fitted to a point mark that reads a quantitative field on x
// and on y. `undefined` when `layer` is such a mark; otherwise the sentence
// that says what it lacks, for the refusal of an edit that would leave a
// regression without its points.
export function regressionSourceProblem(layer, id = layer?.id) {
  if (layer === undefined) return `the revised chart has no mark "${id}".`;
  const type = layer.mark?.type;
  if (type !== "point") {
    return `"${layer.id}" is drawn as ${/^[aeiou]/.test(type) ? "an" : "a"} ${type} mark, and a regression is fitted ` +
      "to a point mark with two quantitative positions.";
  }
  for (const channel of ["x", "y"]) {
    const encoding = layer.encoding?.[channel];
    if (encoding?.fieldType === "quantitative" && typeof encoding.field === "string") continue;
    return (typeof encoding?.field === "string"
      ? `the ${channel} position of "${layer.id}" reads "${encoding.field}" as ${encoding.fieldType}`
      : `"${layer.id}" has no field on ${channel}`) + ", and a regression is fitted to two quantitative positions.";
  }
  return typeof layer.data === "string" ? undefined : `"${layer.id}" reads no dataset.`;
}

/**
 * The one refusal of an edit that cannot keep a regression: `target` is the
 * mark the regression was fitted to, and `use` the action that takes the
 * regression off so the edit can be made.
 */
export function regressionNotKept(operation, id, cause) {
  return authoredStateNotKept(operation, {
    what: `the regression of "${id}"`, cause, target: id,
    guidance: `Remove it with removeRegression({ target: "${id}" }) before this edit.`,
    reason: "regression-not-kept", use: "removeRegression"
  });
}

/**
 * The refusal of an edit after which a regression that takes its grouping
 * from its points could not be fitted to their series: nothing says which
 * series (`candidates`), or the fit by series fails. The regression itself
 * can stay once its grouping is named, so `use` is the action that names it.
 */
export function regressionGroupNotKept(operation, id, cause, candidates) {
  return authoredStateNotKept(operation, {
    what: `the regression of "${id}" in step with the series of its points`, cause, target: id,
    guidance: `Name its grouping before this edit: editRegression({ target: "${id}", groupBy: false }) keeps one fit ` +
      "for all points, and groupBy with a field keeps one fit for each of its values.",
    reason: "regression-group-not-kept", use: "editRegression", optionPath: "groupBy",
    ...(candidates === undefined ? {} : { code: "ambiguous-resource", candidates })
  });
}

// What the mark a refusal is about lacks. Kept beside the error, not in its details.
const sourceProblems = new WeakMap();

/** The sentence a `regression-source` refusal gave for the mark that cannot hold a regression. */
export function refusedRegressionSource(error) {
  return sourceProblems.get(error);
}

// The columns of the chart's current data whose values are numbers.
function quantitativeColumns(program) {
  const rows = findDataset(program, currentDataId(program))?.values;
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const names = [...new Set(rows.slice(0, 64).flatMap(row => row !== null && typeof row === "object" ? Object.keys(row) : []))];
  return names.filter(name => !name.startsWith("__")).filter(name => {
    try { return inferFieldTypeOfValues(rows, name) === "quantitative"; } catch { return false; }
  });
}

export function findRegressionPoint(program, requested) {
  const eligible = program.semanticSpec.layers.filter(layer => regressionSourceProblem(layer) === undefined);
  if (requested !== undefined) {
    const selected = findLayer(program, requested);
    if (selected === undefined) {
      throw annotateError(new Error(`Unknown regression point target "${requested}".`),
        { code: "missing-resource", resourceId: requested, optionPath: "target", candidates: eligible.map(layer => layer.id) });
    }
    const problem = regressionSourceProblem(selected);
    // The mark is there and cannot hold a regression: the reason is what it draws.
    if (problem !== undefined) {
      const error = annotateError(new Error(`A regression cannot be fitted to "${selected.id}": ${problem}`),
        { code: "incompatible-resource", reason: "regression-source", target: selected.id, optionPath: "target",
          candidates: eligible.map(layer => layer.id) });
      sourceProblems.set(error, problem);
      throw error;
    }
    return selected;
  }
  const implied = impliedRegressionMark(program, eligible);
  if (implied !== undefined) return implied;
  if (eligible.length === 0) {
    // The call advised is tried as a caller would write it: with two
    // quantitative columns of the chart's data as its positions.
    const [x, y] = quantitativeColumns(program);
    throw adviseCall(annotateError(advisedError(
      "createRegression requires an eligible quantitative point mark: a regression is fitted to points with two " +
      "quantitative positions, and this chart has none.", " createRegressionPlot draws the points with their fit."
    ), { code: "missing-resource", reason: "missing-resource", candidates: [], use: "createRegressionPlot" }),
    y === undefined ? undefined : { x, y });
  }
  throw annotateError(new Error("createRegression target is ambiguous; provide target."),
    { code: "ambiguous-resource", optionPath: "target", candidates: eligible.map(layer => layer.id) });
}

// The fields a regression may be grouped by when its author names none: the
// nominal or ordinal fields its points are colored or shaped by.
function seriesFields(layer) {
  return [...new Set(
    [layer.encoding?.color, layer.encoding?.shape]
      .filter(encoding =>
        ["nominal", "ordinal"].includes(encoding?.fieldType)
      )
      .map(encoding => encoding.field)
  )];
}

/** Whether the regression of `id` follows its points' data and fields. */
export function followsRegressionSource(program, id) {
  return findLayer(program, id)?.derivedBindings?.regression?.mode === "follow";
}

export function inferRegressionGroup(layer, args) {
  if (!readsSeriesGroup(args)) {
    return args.groupBy === undefined || args.groupBy === false
      ? undefined
      : requireRegressionField(args.groupBy, "Regression groupBy");
  }
  const candidates = seriesFields(layer);
  if (candidates.length > 1) {
    throw annotateError(new Error("createRegression groupBy is ambiguous; provide groupBy."),
      { code: "ambiguous-resource", optionPath: "groupBy", candidates });
  }
  return candidates[0];
}

/**
 * The scale a regression's lines are colored on, for one grouping: the
 * points' own color scale when they are colored by the same field, so line
 * and points share one palette, and otherwise a scale of the regression's
 * own (made only while it is grouped).
 */
export function regressionColorScale(layer, groupBy) {
  const color = layer.encoding?.color;
  return groupBy !== undefined && color?.field === groupBy && color.scale !== undefined
    ? color.scale : `${layer.id}RegressionColor`;
}

/**
 * The grouping a regression that reads it from its points has now. One series
 * field is the grouping and none is no grouping; with several, the grouping in
 * place stays while it is still one of them, and otherwise nothing decides
 * (`ambiguous` lists the fields).
 */
export function followedRegressionGroup(layer, current) {
  const candidates = seriesFields(layer);
  if (candidates.length <= 1) return { groupBy: candidates[0] };
  return candidates.includes(current) ? { groupBy: current } : { ambiguous: candidates };
}
