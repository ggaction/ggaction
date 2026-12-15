import { registerActionRecovery, registerRequestInvariant, registerRequestRecovery } from "../../core/action.js";
import { getErrorDetails } from "../../core/diagnostics.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import {
  fitBySeriesOrAll,
  followedRegressionGroup,
  refusedRegressionSource,
  regressionColorScale,
  regressionGroupNotKept,
  regressionNotKept,
  regressionSourceProblem,
  withInferredGroup
} from "./resolve.js";

// A regression that follows its points reads their dataset and their x and y
// fields, and, unless its author named a grouping, the series they are drawn
// in. After every request it is fitted again to what the points show now. A
// request that leaves the points without two quantitative positions cannot
// keep it and is refused, with the call that takes the regression off; one
// that leaves no single series (colour and shape by different fields) is
// refused with the call that names the grouping. Series it cannot fit each
// give one fit for all points (fitBySeriesOrAll).

function followedGroup(layer, config, operation) {
  if (config.groupByInferred !== true) return config.groupBy;
  const { groupBy, ambiguous } = followedRegressionGroup(layer, config.groupBy);
  if (ambiguous === undefined) return groupBy;
  throw regressionGroupNotKept(operation, layer.id,
    `its points are drawn in more than one series (${ambiguous.map(field => `"${field}"`).join(", ")}).`, ambiguous);
}

export function reconcileFollowingRegressions(program, operation = "This edit") {
  let next = program;
  for (const layer of program.semanticSpec.layers) {
    const config = next.markConfigs[layer.id]?.regression;
    if (config === undefined) continue;
    if (layer.derivedBindings?.regression?.mode !== "follow") {
      // A regression that stays where it was put keeps its grouping. Its lines
      // share the points' palette only while the points are colored by that
      // field: recolored, the points get their palette back.
      if (config.groupBy !== undefined && config.colorScale !== regressionColorScale(layer, config.groupBy)) {
        next = next.editRegression({ target: layer.id, sourceBinding: "fixed" });
      }
      continue;
    }
    const problem = regressionSourceProblem(layer);
    if (problem !== undefined) throw regressionNotKept(operation, layer.id, problem);
    const source = {
      target: layer.id, data: layer.data, x: layer.encoding.x.field, y: layer.encoding.y.field, sourceBinding: "follow"
    };
    const groupBy = followedGroup(layer, config, operation);
    const regrouped = config.groupBy !== groupBy;
    const moved = config.source !== source.data || config.x !== source.x || config.y !== source.y;
    // Lines grouped by the field the points are colored by are drawn in the points' palette.
    const recolored = groupBy !== undefined && config.colorScale !== regressionColorScale(layer, groupBy);
    if (!moved && !regrouped && !recolored) continue;
    const fitted = next;
    // By its series when each can be fitted, and otherwise one fit for all points.
    const fit = by => by !== config.groupBy ? fitted.editRegression({ ...source, groupBy: by ?? false })
      : moved || (by !== undefined && config.colorScale !== regressionColorScale(layer, by))
        ? fitted.editRegression(source) : fitted;
    try {
      next = groupBy === undefined ? fit(undefined) : fitBySeriesOrAll(() => fit(groupBy), () => fit(undefined));
    } catch (error) {
      throw regressionNotKept(operation, layer.id, error);
    }
    if (next === fitted) continue;
    // The points' own filtered data, which their filter's removal left for the fit that read it.
    const read = findDataset(next, config.source)?.transform?.[0];
    if (config.source !== source.data && read?.type === "markFilter" && read.target === layer.id) {
      next = next.releaseDerivedData({ id: config.source });
    }
    // The grouping was read from the points again: it is still theirs to change.
    if (regrouped) next = withInferredGroup(next, layer.id);
  }
  // Fitting again is not the author's request: the mark they work on stays current.
  return next === program ? program : next._withContext(program.context);
}

// Following is a rule about every request, not about appearance: it runs as
// a request invariant, after the request and before the theme reconciles what
// the request drew (the refit lines take the theme like any other mark).
registerRequestInvariant((result, { operation }) => reconcileFollowingRegressions(result, operation));

const POSITION_ENCODERS = Object.freeze({ encodeX: "x", encodeY: "y" });

/**
 * A request to read a field as anything but a quantity on x or y of points
 * that carry a regression is refused in the regression's words, whatever the
 * encoder itself objected to: with the regression in place the points cannot
 * stop being two quantitative positions.
 */
function explainLostRegressionSource(program, args, error, operation) {
  void error;
  const channel = POSITION_ENCODERS[operation];
  if (channel === undefined || program.actionStack.length !== 1) return undefined;
  if (typeof args?.fieldType !== "string" || args.fieldType === "quantitative") return undefined;
  const layer = findLayer(program, typeof args.target === "string" ? args.target : program.context.currentMark);
  if (layer === undefined || program.markConfigs[layer.id]?.regression === undefined) return undefined;
  // A field the points' data does not have is the encoder's to report.
  const rows = findDataset(program, layer.data)?.values;
  if (typeof args.field !== "string" || !Array.isArray(rows) || !rows.some(row => Object.hasOwn(row, args.field))) {
    return undefined;
  }
  throw regressionNotKept(operation, layer.id,
    `the ${channel} position of "${layer.id}" would read "${args.field}" as ${args.fieldType}, and a regression is ` +
    "fitted to two quantitative positions.");
}

registerActionRecovery(explainLostRegressionSource);

/**
 * A request that makes a plot again makes the regression its own request fits
 * again with it. When the points that come back cannot hold one, what the
 * request fails on is the regression that was there: it is refused in the same
 * words as any other edit that cannot keep a regression, with the call that
 * takes it off. A regression asked for where there was none keeps its own
 * refusal.
 */
function explainUnkeptRegression(program, error, replay, operation) {
  void replay;
  const details = getErrorDetails(error);
  // `operation` is written when an action fails: without one the refusal is the request's own.
  if (details?.reason !== "regression-source" || details.operation === undefined) return undefined;
  if (program.markConfigs[details.target]?.regression === undefined) return undefined;
  throw regressionNotKept(operation, details.target, refusedRegressionSource(error) ?? error);
}

registerRequestRecovery(explainUnkeptRegression);
