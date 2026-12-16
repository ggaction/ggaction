import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { closedAction } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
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
    throw annotateError(new Error("switchCategoryMark needs a nominal x group and a linear y measure. " +
      `switchMark({ target: "${layer.id}", to: "${to === "point" ? "dot" : "bar"}" }) redraws the plot as another kind.`),
    { code: "incompatible-resource", reason: "unsupported-request", target: layer.id, use: "switchMark" });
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
      throw annotateError(new Error("switchCategoryMark needs an unambiguous summarized dot and source order. " +
        `switchMark({ target: "${layer.id}", to: "bar" }) redraws the plot as another kind.`),
      { code: "incompatible-resource", reason: "unsupported-request", target: layer.id, use: "switchMark" });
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

// Any other plot, and any other kind, is redrawn the way switchMark redraws
// it: "point" is a dot plot, which draws the summary as points, and the fill
// and radius are the new marks' own.
function viaSwitchMark(program, { target, to, fill, radius }) {
  const kind = to === "point" ? "dot" : to;
  const style = { ...(fill === undefined ? {} : { fill }), ...(radius === undefined ? {} : { radius }) };
  const mark = Object.keys(style).length === 0 ? {} : kind === "bar" ? { bar: style } : { point: style };
  return program.switchMark({ ...(target === undefined ? {} : { target }), to: kind, ...mark });
}

export const switchCategoryMark = /* @__PURE__ */ closedAction(
  { op: "switchCategoryMark", description: "Switch a grouped summary between bars and points." }, OPTIONS,
  withGuideLayoutValidation(function ({ target, to, fill, radius } = {}) {
    if (typeof to !== "string") {
      throw annotateError(new Error('switchCategoryMark to must be "bar", "point" or a kind switchMark draws.'),
        { code: "invalid-option", reason: "bad-value", optionPath: "to", candidates: ["bar", "point"] });
    }
    if (radius !== undefined) {
      if (to === "bar") {
        throw annotateError(new Error("switchCategoryMark radius applies only to points."),
          { code: "invalid-option", reason: "bad-option", optionPath: "radius" });
      }
      validatePositiveFinite(radius, "switchCategoryMark radius");
    }
    if (to !== "bar" && to !== "point") return viaSwitchMark(this, { target, to, fill, radius });
    let current, detached, plan;
    try {
      current = resolveEligibleLayer(this, {
        target, label: "switchCategoryMark",
        predicate: candidate => candidate.mark.type === (to === "point" ? "bar" : "point")
      });
      // The plan reads the mark without its final-item filter and borrowers.
      detached = detachOwnerIntent(this, current.id);
      plan = switchPlan(detached.program, current.id, to);
    } catch (planned) {
      // What the pair cannot switch, switchMark redraws; when it cannot
      // either, the pair's own reason is the one that says why.
      try { return viaSwitchMark(this, { target, to, fill, radius }); }
      catch { throw planned; }
    }
    const { layer, data, field, aggregate } = plan;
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
