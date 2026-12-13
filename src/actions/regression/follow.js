import { registerActionRecovery } from "../../core/action.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import {
  followedRegressionGroup,
  regressionGroupNotKept,
  regressionNotKept,
  regressionSourceProblem
} from "./resolve.js";

// A regression that follows its points reads their dataset and their x and y
// fields, and, unless its author named a grouping, the series they are drawn
// in. After every request it is fitted again to what the points show now. A
// request that leaves the points without two quantitative positions cannot
// keep it and is refused, with the call that takes the regression off; one
// that leaves no single series to fit is refused with the call that names the
// grouping.

function followedGroup(layer, config, operation) {
  if (config.groupByInferred !== true) return config.groupBy;
  const { groupBy, ambiguous } = followedRegressionGroup(layer, config.groupBy);
  if (ambiguous === undefined) return groupBy;
  throw regressionGroupNotKept(operation, layer.id,
    `its points are drawn in more than one series (${ambiguous.map(field => `"${field}"`).join(", ")}).`, ambiguous);
}

function fits(attempt) {
  try { attempt(); return true; } catch { return false; }
}

export function reconcileFollowingRegressions(program, operation = "This edit") {
  let next = program;
  for (const layer of program.semanticSpec.layers) {
    if (layer.derivedBindings?.regression?.mode !== "follow") continue;
    const config = next.markConfigs[layer.id]?.regression;
    if (config === undefined) continue;
    const problem = regressionSourceProblem(layer);
    if (problem !== undefined) throw regressionNotKept(operation, layer.id, problem);
    const source = {
      target: layer.id, data: layer.data, x: layer.encoding.x.field, y: layer.encoding.y.field, sourceBinding: "follow"
    };
    const groupBy = followedGroup(layer, config, operation);
    const regrouped = config.groupBy !== groupBy;
    const moved = config.source !== source.data || config.x !== source.x || config.y !== source.y;
    if (!moved && !regrouped) continue;
    const fitted = next;
    try {
      next = fitted.editRegression({ ...source, ...(regrouped ? { groupBy: groupBy ?? false } : {}) });
    } catch (error) {
      // Fitted without the new grouping, the regression would have stayed.
      if (regrouped && (!moved || fits(() => fitted.editRegression(source)))) {
        throw regressionGroupNotKept(operation, layer.id, error);
      }
      throw regressionNotKept(operation, layer.id, error);
    }
    // The points' own filtered data, which their filter's removal left for the fit that read it.
    const read = findDataset(next, config.source)?.transform?.[0];
    if (config.source !== source.data && read?.type === "markFilter" && read.target === layer.id) {
      next = next.releaseDerivedData({ id: config.source });
    }
    if (regrouped) {
      // The grouping was read from the points again: it is still theirs to change.
      const owner = next.markConfigs[layer.id];
      next = next._withMarkConfig(layer.id, { ...owner, regression: { ...owner.regression, groupByInferred: true } });
    }
  }
  // Fitting again is not the author's request: the mark they work on stays current.
  return next === program ? program : next._withContext(program.context);
}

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
