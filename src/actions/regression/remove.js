import { closedAction } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";
import { collectResourceReferences } from "../../core/resourceReferences.js";
import { findScaleConsumers } from "../../materialization/scales/consumers/common.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { plotRecord, withPlotRecord } from "../charts/plotRecord.js";
import { REGRESSION_FIT_OPTIONS, REGRESSION_PLOT_ACTION, regressionOwners } from "./resolve.js";

const OPTIONS = Object.freeze(["target"]);

// The regression a removal is about: the one of the named points, or the one
// the named mark belongs to (its band, its line, a label on either). Without a
// name, the only one. `undefined`: there is none to remove.
function resolveRegressionOwner(program, requested) {
  const owners = regressionOwners(program);
  if (requested !== undefined) {
    const id = validateUserId(requested, "removeRegression target");
    if (findLayer(program, id) === undefined) {
      throw annotateError(new Error(`removeRegression target "${id}" is not a mark of this chart.`),
        { code: "missing-resource", resourceId: id, optionPath: "target", candidates: owners.map(layer => layer.id) });
    }
    return owners.find(owner => owner.id === id) ??
      owners.find(owner => ownedClosure(program, owner.id).includes(id));
  }
  // A removal is never decided by which mark was made last.
  const selected = selectImplicitLayer(program, owners, null);
  if (selected !== undefined || owners.length === 0) return selected;
  throw annotateError(new Error("removeRegression target is ambiguous; provide target."),
    { code: "ambiguous-resource", optionPath: "target", candidates: owners.map(layer => layer.id) });
}

function unusedScale(program, id) {
  return findSemanticScale(program, id) !== undefined && findScaleConsumers(program, id).length === 0 &&
    !collectResourceReferences(program, { kind: "scale", id }).some(reference => reference.strength === "live");
}

/**
 * A regression colors its lines on a scale of its own when it is grouped by a
 * field its points are not colored by. That scale is the regression's: once
 * nothing reads it (the grouping was dropped, changed to the points' own
 * field, or the regression removed) it is removed with what made it.
 */
export function releaseRegressionColorScale(program, ownerId) {
  const own = `${ownerId}RegressionColor`;
  return unusedScale(program, own) ? program.removeScale({ id: own }) : program;
}

/**
 * The chart without the regression fitted to `ownerId`: its line and band with
 * what was attached to them, its fitted data, the color scale it made for its
 * own groups, its recipe on the points and the binding that made it follow
 * them. The points, their scales and their guides stay.
 */
export function withoutRegression(program, ownerId) {
  const { regression, ...config } = program.markConfigs[ownerId];
  let next = program._withMarkConfig(ownerId, config);
  if (findLayer(next, ownerId)?.derivedBindings?.regression !== undefined) {
    next = next.editSemantic({ property: `layer[${ownerId}].derivedBindings.regression`, remove: true });
  }
  // The line reads the fitted data without owning it; the band releases it.
  for (const part of [regression.lineId, regression.bandId]) {
    if (part !== undefined && findLayer(next, part) !== undefined) next = next.removeMark({ target: part });
  }
  if (findDataset(next, regression.dataId)?.source !== undefined) {
    next = next.releaseDerivedData({ id: regression.dataId });
  }
  next = releaseRegressionColorScale(next, ownerId);
  // The points and their data are what is left of what the author was working on.
  const { currentMark, currentData } = program.context;
  return next._withContext({
    currentMark: findLayer(next, currentMark) === undefined ? ownerId : currentMark,
    currentData: findDataset(next, currentData) === undefined ? findLayer(next, ownerId).data : currentData
  });
}

// A regression plot is a scatter plot and the regression its request fits.
// Without the regression it is that scatter plot, and its record says so: a
// later revision makes the scatter plot again, not the regression.
function asScatterPlot(program, ownerId) {
  const record = plotRecord(program, ownerId);
  if (record?.action !== REGRESSION_PLOT_ACTION) return program;
  return withPlotRecord(program, ownerId, {
    ...record,
    action: "createScatterPlot",
    options: Object.fromEntries(Object.entries(record.options).filter(([key]) => !REGRESSION_FIT_OPTIONS.includes(key))),
    scales: record.scales.filter(id => findSemanticScale(program, id) !== undefined)
  });
}

export const removeRegression = /* @__PURE__ */ closedAction(
  {
    op: "removeRegression",
    description: "Remove a regression's fitted line, band and data while keeping its points."
  }, OPTIONS,
  function (args = {}) {
    const owner = resolveRegressionOwner(this, args.target);
    // Removing a regression that is not there changes nothing.
    if (owner === undefined) return this;
    return asScatterPlot(withoutRegression(this, owner.id), owner.id);
  }
);
