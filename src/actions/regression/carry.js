import { canonicalJSON } from "../../core/contentDigest.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { plotRecord, withPlotRecord } from "../charts/plotRecord.js";
import { detachPartsIntent, reattachOwnerIntent } from "../marks/ownerIntent.js";
import { regressionInPlotRequest } from "./record.js";
import { withoutRegression } from "./remove.js";
import { isHeldRegressionFit, succeedRegressionFit } from "./succession.js";
import {
  followsRegressionSource as follows, REGRESSION_FIT_OPTIONS, REGRESSION_MODEL_OPTIONS as MODEL, REGRESSION_PLOT_ACTION,
  regressionGroupNotKept, regressionNotKept, regressionSourceProblem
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
// created by) makes it again itself, from its record. Its request says how the
// regression is fitted, not to what: one that follows its points is theirs to
// place, and one that stays where it was put is carried like any other, and
// its fields and data said to the regression the plot makes again. Made as
// another kind (`making`), the plot is that kind alone: the regression its
// request fitted goes with the request, as it always has.
//
// A plot that is turned turns what is drawn against its axes. The fields a
// regression was given trade places with the axes they were drawn on, as the
// points' own do: it still explains the vertical field by the horizontal one.

// The regression as createRegression would be asked for it now.
function regressionRequest(program, id) {
  const config = program.markConfigs[id].regression;
  const following = follows(program, id);
  return {
    // What was read from the points is read from the replacement again.
    ...(following ? {} : { x: config.x, y: config.y }),
    ...(following && config.groupByInferred === true ? {} : { groupBy: config.groupBy ?? false }),
    ...config.parameters,
    ...(config.bandId === undefined ? { band: false } : {}),
    ...(Object.hasOwn(config, "placement") ? { placement: config.placement } : {}),
    sourceBinding: following ? "follow" : "fixed"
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

export function retainRegression(program, ownerId, made, making = made) {
  const regressions = [];
  let next = program;
  for (const id of ownedClosure(program, ownerId)) {
    const config = next.markConfigs[id]?.regression;
    if (config === undefined) continue;
    if (made === REGRESSION_PLOT_ACTION && id === ownerId && (making !== REGRESSION_PLOT_ACTION || follows(next, id))) {
      continue;
    }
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
// request states about the fit is its own; everything else the regression it
// replaces was given is said to it. The fields a regression was given are not
// the plot's to state: its request names the points' positions. They are said
// to a regression that stays where it was put; one the request has follow its
// points reads theirs.
function adoptedChanges(program, target, regression) {
  const config = program.markConfigs[target].regression;
  const { x, y, ...carried } = regression.request;
  const stated = Object.keys(plotRecord(program, target)?.options ?? {});
  // The model is one decision: a request that names any part of it names the model.
  const refit = stated.some(key => MODEL.includes(key));
  const own = regressionRequest(program, target);
  const binding = stated.includes("sourceBinding") ? own.sourceBinding : carried.sourceBinding;
  return {
    ...Object.fromEntries(Object.entries(carried).filter(([key, value]) =>
      !stated.includes(key) && !(refit && (MODEL.includes(key) || key === "band")) &&
      canonicalJSON(value ?? null) !== canonicalJSON(own[key] ?? null))),
    ...(binding === "fixed" && x !== undefined && (x !== config.x || y !== config.y) ? { x, y } : {})
  };
}

// What the adopted regression was told that its plot's request can say is
// part of that request from now on. Fields of its own, and a grouping it read
// from its points, are not: they stay the regression's.
function adoptRegression(program, target, changes, regression) {
  if (Object.keys(changes).length === 0) return program;
  const next = program.editRegression({ target, ...changes });
  const record = plotRecord(next, target);
  const said = Object.fromEntries(Object.entries(changes).filter(([key]) =>
    REGRESSION_FIT_OPTIONS.includes(key) && key !== "sourceBinding" && !(key === "groupBy" && regression.inferredGroup)));
  return record === undefined ? next
    : withPlotRecord(next, target, { ...record, options: regressionInPlotRequest(next, target, said) });
}

// The regression on the points that replace the ones it was fitted to.
function fitAgain(program, target, regression) {
  const next = program.createRegression({ target, ...regression.request });
  // What still reads the fit that was taken down reads this one.
  const fit = next.markConfigs[target].regression.dataId;
  return regression.fit !== fit && isHeldRegressionFit(next, regression.fit)
    ? succeedRegressionFit(next, regression.fit, fit) : next;
}

// What a regression keeps whichever way it came back: the dataset it was
// given, unless it now follows its points, and a grouping that is still its
// points' own.
function withOwnState(program, target, regression) {
  let next = program;
  if (regression.source !== undefined && !follows(next, target) && findDataset(next, regression.source) !== undefined &&
      next.markConfigs[target].regression.source !== regression.source) {
    next = next.editRegression({ target, data: regression.source });
  }
  // A grouping the request had to name to keep it is still the points' own.
  return regression.inferredGroup ? withInferredGroup(next, target) : next;
}

// The request on a plot that was turned: fields it names trade places.
function turned(request) {
  return request.x === undefined ? request : { ...request, x: request.y, y: request.x };
}

export function restoreRegression(program, regressions, { owner, operation, fromAxis, toAxis }) {
  let next = program;
  const turns = fromAxis !== undefined && toAxis !== undefined && fromAxis !== toAxis;
  for (const retained of regressions) {
    const regression = turns ? { ...retained, request: turned(retained.request) } : retained;
    const target = regression.root ? owner : regression.id;
    const problem = regressionSourceProblem(findLayer(next, target), target);
    if (problem !== undefined) throw regressionNotKept(operation, regression.id, problem);
    const adopted = next.markConfigs[target]?.regression === undefined ? undefined
      : adoptedChanges(next, target, regression);
    const replaced = next;
    const again = given => withOwnState(adopted === undefined ? fitAgain(replaced, target, given)
      : adoptRegression(replaced, target, adopted, given), target, given);
    try {
      next = again(regression);
    } catch (error) {
      // A grouping read from the replacement's series is what failed when one fit for all points succeeds.
      if (adopted === undefined && !Object.hasOwn(regression.request, "groupBy") &&
          fits(() => again({ ...regression, request: { ...regression.request, groupBy: false } }))) {
        throw regressionGroupNotKept(operation, regression.id, error);
      }
      throw regressionNotKept(operation, regression.id, error);
    }
    next = reattachOwnerIntent(next, regression.look, operation, { baseline: regression.baseline });
  }
  return regressions.length === 0 ? next : next._withContext(program.context);
}
