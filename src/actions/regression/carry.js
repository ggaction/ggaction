import { canonicalJSON } from "../../core/contentDigest.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { mergeOptions, plotRecord, withPlotRecord } from "../charts/plotRecord.js";
import { detachPartsIntent, reattachOwnerIntent } from "../marks/ownerIntent.js";
import { withoutRegression } from "./remove.js";
import { isHeldRegressionFit, succeedRegressionFit } from "./succession.js";
import {
  REGRESSION_PLOT_ACTION, regressionGroupNotKept, regressionNotKept, regressionSourceProblem
} from "./resolve.js";

// A regression explains the points it was fitted to. When a plot revision
// makes those points again, the regression is taken down with what was
// authored on its band and line and fitted again on the replacement from the
// request stored with it: one that follows its points reads the replacement's
// fields and series, one that was given its fields keeps them. A replacement
// that is not a point mark with two quantitative positions cannot hold it, and
// the revision is refused with the call that takes the regression off.
//
// A plot whose own request fits the regression (`made`, the action the plot is
// created by) makes it again itself, from its record, and is left to do so.

const FIT = Object.freeze([
  "method", "degree", "span", "robustIterations", "confidenceMethod", "level", "confidence", "interval"
]);

// The regression as createRegression would be asked for it now.
function regressionRequest(program, id) {
  const config = program.markConfigs[id].regression;
  const follows = findLayer(program, id).derivedBindings?.regression?.mode === "follow";
  return {
    // What was read from the points is read from the replacement again.
    ...(follows ? {} : { x: config.x, y: config.y }),
    ...(follows && config.groupByInferred === true ? {} : { groupBy: config.groupBy ?? false }),
    ...config.parameters,
    ...(config.bandId === undefined ? { band: false } : {}),
    ...(Object.hasOwn(config, "placement") ? { placement: config.placement } : {}),
    sourceBinding: follows ? "follow" : "fixed"
  };
}

function once(build) {
  let state;
  return () => {
    if (state === undefined) {
      try { state = { value: build() }; } catch { state = { value: undefined }; }
    }
    return state.value;
  };
}

function fits(attempt) {
  try { attempt(); return true; } catch { return false; }
}

function withInferredGroup(program, id) {
  const config = program.markConfigs[id];
  if (config.regression.groupByInferred === true) return program;
  return program._withMarkConfig(id, { ...config, regression: { ...config.regression, groupByInferred: true } });
}

export function retainRegression(program, ownerId, made) {
  const regressions = [];
  if (made === REGRESSION_PLOT_ACTION) return { program, regressions };
  let next = program;
  for (const id of ownedClosure(program, ownerId)) {
    const config = next.markConfigs[id]?.regression;
    if (config === undefined) continue;
    const request = regressionRequest(next, id);
    const fitted = next;
    const detached = detachPartsIntent(next,
      [config.bandId, config.lineId].filter(part => part !== undefined && findLayer(next, part) !== undefined));
    regressions.push({
      id, root: id === ownerId, request, look: detached.intent, fit: config.dataId,
      // A regression that was given its fields keeps reading the data it reads.
      source: request.sourceBinding === "fixed" ? config.source : undefined,
      inferredGroup: config.groupByInferred === true,
      // What the request alone draws, to tell what was authored on the band and line since.
      baseline: once(() => withoutRegression(fitted, id).createRegression({ target: id, ...request }))
    });
    next = withoutRegression(detached.program, id);
  }
  return { program: next, regressions };
}

// The replacement is a plot that fits a regression of its own. What its
// request states is its own; everything else the regression it replaces was
// given is said to it, and recorded as part of its request.
function adoptedChanges(program, target, regression, operation) {
  const config = program.markConfigs[target].regression;
  const { x, y, ...carried } = regression.request;
  if (x !== undefined && (x !== config.x || y !== config.y)) {
    throw regressionNotKept(operation, regression.id,
      `the plot that replaces "${regression.id}" fits its regression to the fields its points show, and this one ` +
      `was given "${x}" and "${y}".`);
  }
  const stated = Object.keys(plotRecord(program, target)?.options ?? {});
  // The fit is one decision: a request that names any part of it names the fit.
  const refit = stated.some(key => FIT.includes(key));
  const own = regressionRequest(program, target);
  return Object.fromEntries(Object.entries(carried).filter(([key, value]) =>
    !stated.includes(key) && !(refit && (FIT.includes(key) || key === "band")) &&
    canonicalJSON(value ?? null) !== canonicalJSON(own[key] ?? null)));
}

function adoptRegression(program, target, changes) {
  if (Object.keys(changes).length === 0) return program;
  const next = program.editRegression({ target, ...changes });
  const record = plotRecord(next, target);
  return record === undefined ? next
    : withPlotRecord(next, target, { ...record, options: mergeOptions(record.options, changes) });
}

// The regression on the points that replace the ones it was fitted to.
function fitAgain(program, target, regression) {
  let next = program.createRegression({ target, ...regression.request });
  // What still reads the fit that was taken down reads this one.
  const fit = next.markConfigs[target].regression.dataId;
  if (regression.fit !== fit && isHeldRegressionFit(next, regression.fit)) {
    next = succeedRegressionFit(next, regression.fit, fit);
  }
  if (regression.source !== undefined && findDataset(next, regression.source) !== undefined &&
      next.markConfigs[target].regression.source !== regression.source) {
    next = next.editRegression({ target, data: regression.source });
  }
  // A grouping the request had to name to keep it is still the points' own.
  return regression.inferredGroup ? withInferredGroup(next, target) : next;
}

export function restoreRegression(program, regressions, { owner, operation }) {
  let next = program;
  for (const regression of regressions) {
    const target = regression.root ? owner : regression.id;
    const problem = regressionSourceProblem(findLayer(next, target), target);
    if (problem !== undefined) throw regressionNotKept(operation, regression.id, problem);
    const adopted = next.markConfigs[target]?.regression === undefined ? undefined
      : adoptedChanges(next, target, regression, operation);
    const replaced = next;
    try {
      next = adopted === undefined ? fitAgain(replaced, target, regression) : adoptRegression(replaced, target, adopted);
    } catch (error) {
      // A grouping read from the replacement's series is what failed when one fit for all points succeeds.
      if (adopted === undefined && !Object.hasOwn(regression.request, "groupBy") &&
          fits(() => fitAgain(replaced, target, { ...regression, request: { ...regression.request, groupBy: false } }))) {
        throw regressionGroupNotKept(operation, regression.id, error);
      }
      throw regressionNotKept(operation, regression.id, error);
    }
    next = reattachOwnerIntent(next, regression.look, operation, { baseline: regression.baseline });
  }
  return regressions.length === 0 ? next : next._withContext(program.context);
}
