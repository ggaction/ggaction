import { requireStringValue as requireRegressionField } from "../../core/validation.js";
export { requireStringValue as requireRegressionField } from "../../core/validation.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { isPlainObject } from "../../core/immutable.js";
import { findLayer } from "../../selectors/layers.js";
import { annotateError } from "../../core/diagnostics.js";

// What a regression is asked for beside the points and the fields it is fitted to.
export const REGRESSION_FIT_OPTIONS = Object.freeze([
  "groupBy", "method", "degree", "span", "robustIterations",
  "confidenceMethod", "level", "confidence", "interval", "band", "line"
  , "predict", "sourceBinding", "missing", "placement"
]);

// The plot whose own request fits a regression to the points it draws.
export const REGRESSION_PLOT_ACTION = "createRegressionPlot";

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

export function findRegressionPoint(program, requested) {
  const eligible = program.semanticSpec.layers.filter(layer =>
    layer.mark?.type === "point" &&
    layer.encoding?.x?.fieldType === "quantitative" &&
    layer.encoding?.y?.fieldType === "quantitative"
  );
  if (requested !== undefined) {
    const selected = findLayer(program, requested);
    if (selected === undefined || !eligible.includes(selected)) {
      throw annotateError(new Error(`Unknown regression point target "${requested}".`), {
        code: selected === undefined ? "missing-resource" : "incompatible-resource", optionPath: "target",
        resourceId: requested, candidates: eligible.map(layer => layer.id)
      });
    }
    return selected;
  }
  const current = findLayer(program, program.context.currentMark);
  if (current !== undefined && eligible.includes(current)) return current;
  if (eligible.length === 1) return eligible[0];
  if (eligible.length === 0) {
    throw annotateError(new Error(
      "createRegression requires an eligible quantitative point mark."
    ), { code: "missing-resource" });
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

export function inferRegressionGroup(layer, args) {
  if (Object.hasOwn(args, "groupBy")) {
    return args.groupBy === undefined || args.groupBy === false
      ? undefined
      : requireRegressionField(args.groupBy, "Regression groupBy");
  }
  const candidates = seriesFields(layer);
  if (candidates.length > 1) {
    throw new Error("createRegression groupBy is ambiguous; provide groupBy.");
  }
  return candidates[0];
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
