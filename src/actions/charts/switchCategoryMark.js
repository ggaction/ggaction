import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { closedAction } from "../../core/action.js";
import { validatePositiveFinite } from "../../core/validation.js";
import { supportsEndpointSummary } from "./endpoints.js";
import { findDataset } from "../../selectors/datasets.js";
import { resolveEligibleLayer } from "../../selectors/layers.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { cartesianAxisOwners } from "../../selectors/axes.js";
import { detachOwnerIntent, reattachOwnerIntent } from "../marks/ownerIntent.js";

const OPTIONS = Object.freeze(["target", "to", "fill", "radius"]);

function switchPlan(program, target, to) {
  const layer = resolveEligibleLayer(program, {
    target, label: "switchCategoryMark",
    predicate: candidate => candidate.mark.type === (to === "point" ? "bar" : "point")
  });
  const { x, y, ...other } = layer.encoding;
  if (Object.keys(other).length || x?.fieldType !== "nominal" || y?.fieldType !== "quantitative" ||
      !x.field || !y.field || y.stack != null || x.bin || y.bin ||
      findSemanticScale(program, x.scale)?.type !== (to === "point" ? "band" : "point") ||
      findSemanticScale(program, y.scale)?.type !== "linear") {
    throw new Error("switchCategoryMark needs a nominal x group and a linear y measure.");
  }
  const dataset = findDataset(program, layer.data);
  const summary = dataset?.transform?.[0];
  const endpoint = program.markConfigs[layer.id]?.endpointPlot;
  const grouped = summary?.type === "summary" && summary.groupBy?.length === 1 &&
    summary.groupBy[0] === x.field && summary.aggregates.find(a => a.as === y.field);
  if (endpoint) {
    // Only the owning dot facade may release its derived table on removal.
    // Read the live transform, since a filter revision may have replaced its source.
    if (endpoint.kind !== "dot" || endpoint.orientation !== "vertical" || !grouped ||
        !endpoint.summary || endpoint.data !== dataset.id || endpoint.ownedData?.length ||
        !supportsEndpointSummary(grouped.op) || x.categoryOrder?.by?.field === y.field) {
      throw new Error("switchCategoryMark needs an unambiguous summarized dot and source order.");
    }
    return { layer, data: dataset.source, field: grouped.field, aggregate: grouped.op };
  }
  if (grouped && (y.aggregate === undefined || supportsEndpointSummary(y.aggregate))) {
    return { layer, data: layer.data, field: y.field };
  }
  if (to === "point" && supportsEndpointSummary(y.aggregate) && summary?.type !== "markFilter") {
    return { layer, data: layer.data, field: y.field, aggregate: y.aggregate };
  }
  throw new Error("switchCategoryMark requires aggregate bars or one row per group from createSummaryData.");
}

// The replacement recreates exactly the guides the mark displays now; their
// appearance returns with the rest of the authored state.
function displayedGuides(program, layer) {
  const axes = Object.fromEntries(["x", "y"].map(channel => [channel,
    cartesianAxisOwners(program).some(owner => owner.channel === channel && owner.config !== undefined &&
      owner.scale === layer.encoding[channel].scale) ? {} : false]));
  const grid = Object.fromEntries([["horizontal", "y"], ["vertical", "x"]].map(([direction, channel]) => [direction,
    program.guideConfigs.grid?.[direction]?.scale === layer.encoding[channel].scale ? {} : false]));
  return [...Object.values(axes), ...Object.values(grid)].every(value => value === false) ? false : { axes, grid };
}

export const switchCategoryMark = /* @__PURE__ */ closedAction(
  { op: "switchCategoryMark", description: "Switch a grouped summary between bars and points." }, OPTIONS,
  withGuideLayoutValidation(function ({ target, to, fill, radius } = {}) {
    if (to !== "bar" && to !== "point") throw new Error('switchCategoryMark to must be "bar" or "point".');
    if (radius !== undefined) {
      if (to !== "point") throw new Error("switchCategoryMark radius applies only to points.");
      validatePositiveFinite(radius, "switchCategoryMark radius");
    }
    const current = resolveEligibleLayer(this, {
      target, label: "switchCategoryMark",
      predicate: candidate => candidate.mark.type === (to === "point" ? "bar" : "point")
    });
    // The plan reads the mark without its final-item filter and borrowers.
    const detached = detachOwnerIntent(this, current.id);
    const { layer, data, field, aggregate } = switchPlan(detached.program, current.id, to);
    const { x, y } = layer.encoding;
    const base = { id: layer.id, data, coordinate: layer.coordinate, guides: displayedGuides(this, current) };
    const category = { field: x.field, fieldType: "nominal", scale: { id: x.scale } };
    const value = { field, scale: { id: y.scale } };
    const next = detached.program.removeMark({ target: layer.id })
      .editScale({ id: x.scale, type: to === "bar" ? "band" : "point" })
      .editScale({ id: y.scale, nice: to === "bar" });
    const style = fill === undefined ? {} : { fill };
    let changed;
    if (to === "bar") {
      const measure = aggregate === undefined ? value : { ...value, aggregate };
      changed = next.createBarPlot({ ...base, x: category, y: measure, bar: { ...style, stroke: false } });
    } else {
      const point = { ...style, radius: radius ?? 4, opacity: 1 };
      changed = aggregate === undefined
        ? next.createScatterPlot({ ...base, x: category, y: value, point })
        : next.createDotPlot({ ...base, category, value, orientation: "vertical", summary: aggregate, point });
    }
    return reattachOwnerIntent(changed, detached.intent, "switchCategoryMark", {
      revised: [...(fill === undefined ? [] : ["fill"]), ...(radius === undefined ? [] : ["radius"])]
    });
  })
);
