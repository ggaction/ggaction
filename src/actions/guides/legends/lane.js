import { resolveLegendBackgroundFromBounds } from "../../../materialization/guides/legendLayout.js";
import { guideCanvasProperties, legendBlocksMayLeavePlot } from "../../../materialization/guides/canvas.js";
import { translateGraphic } from "../../../materialization/graphicTranslation.js";
import { editLegendBorderBounds } from "../../../materialization/legendBorder.js";
import { resolveLegendAxisOffset, effectiveLegendOffsetConfig } from "../../../materialization/guides/resources.js";
import { resolveLegendGroupPlacement } from "../../../layout/legendGroup.js";
import { localLegendPlacement, legendGroup } from "../../../materialization/legendGroups.js";
import { editLegendBackground } from "./continuous/common.js";
import { existingIds, unionLegendBounds, blockDescriptor, groupBlocks, edgeKinds, horizontalGroups, hasLegendLane, hasSideLegendLane, hasHorizontalLegendLane, legendGroupKinds } from "../../../materialization/guides/legendLaneState.js";
export { hasLegendLane, hasSideLegendLane, hasHorizontalLegendLane };
import { action } from "../../../core/action.js";
import { noOptions } from "../../../core/validation.js";
import {
  unionConcreteGraphicBounds
} from "../../../grammar/schemas/graphicBounds.js";
import { resolveGraphicBounds, canvasOverflowError } from "../../../layout/canvas.js";
import {
  resolveHorizontalLegendLane,
  resolveHorizontalLegendGroup,
  resolveSingleHorizontalLegendPlacement,
  isHorizontalEdgeLegend,
  resolveSideLegendLane,
  resolveSingleSideLegendPlacement
} from "../../../layout/legendLane.js";

// Use the declared text-box top as the renderer anchor. A middle SVG baseline
// depends on the font's x-height and otherwise protrudes above that box.
function alignLegendTextBoxes(program, ids) {
  const normalize = properties => properties.textBaseline === "middle"
    ? { ...properties, y: properties.y - properties.fontSize / 2, textBaseline: "top" }
    : properties;
  let next = program;
  for (const id of ids) {
    const graphic = next.graphicSpec.objects[id];
    if (graphic.type !== "text") continue;
    if (graphic.items !== undefined) {
      if (!graphic.items.some(item => item.properties.textBaseline === "middle")) continue;
      next = next.editGraphics({ target: id, property: "items", value: graphic.items.map(item => ({
        type: item.type ?? graphic.type, properties: normalize(item.properties)
      })) });
    } else if (graphic.properties.textBaseline === "middle") {
      next = next.editGraphics({ target: id, property: "y", value: normalize(graphic.properties).y })
        .editGraphics({ target: id, property: "textBaseline", value: "top" });
    }
  }
  return next;
}

// A block a composition collects is drawn by its parent, in the parent's
// frame: the view's own Canvas does not have to hold it.
function laneCanvas(program, canvas, kinds) {
  const collected = program.context.compositionCollectedLegends;
  return kinds.length > 0 && kinds.every(kind => collected?.includes(kind)) ? { ...canvas, deferCanvasFit: true } : canvas;
}

function applyHorizontalPlan(program, groups, plan) {
  let next = program;
  const byId = new Map(groups.map(group => [group.id, group]));
  for (const placement of plan.placements) {
    const group = byId.get(placement.id);
    if (group.titleId !== undefined) {
      next = translateGraphic(next, group.titleId, placement.dx, placement.titleDy);
    }
    for (const id of group.contentIds) {
      next = translateGraphic(next, id, placement.dx, placement.contentDy);
    }
    if (placement.background !== undefined) {
      next = editLegendBorderBounds(next, placement.background.id, placement.background);
    }
  }
  if (plan.background !== undefined) {
    next = editLegendBorderBounds(next, plan.background.id, plan.background);
  }
  return next;
}

export const rematerializeSideLegendLane = /* @__PURE__ */ action(
  {
    op: "rematerializeSideLegendLane",
    description: "Align and stack every right or left legend block."
  },
  function (args = {}) {
    noOptions(args, "rematerializeSideLegendLane");
    const intrinsic = this.context.facetLegendIntrinsic === true;
    const plot = resolveGraphicBounds(this);
    const canvas = guideCanvasProperties(this);
    if (plot === undefined || canvas === undefined) {
      throw new Error("Legend lane requires resolved Canvas and plot bounds.");
    }
    const configs = this.guideConfigs.legend ?? {};
    const plans = ["right", "left"].flatMap(side => {
      const entries = edgeKinds(this, side);
      if (entries.length === 0) return [];
      if (entries.length === 1) return [{ side, entries }];
      const blocks = entries.map(([kind, config]) => {
        const effective = effectiveLegendOffsetConfig(this, kind, config);
        // Preserve each family's native lane gap; inheritance selects the edge
        // and inference policy, not a replacement for the stored block offset.
        const placement = { ...config, position: side, inferredOffset: effective.inferredOffset };
        return blockDescriptor(this, kind, { ...config,
          offset: resolveLegendAxisOffset(this, placement, plot) });
      });
      const plan = resolveSideLegendLane({
        side,
        plot,
        canvas: laneCanvas(this, canvas, entries.map(([kind]) => kind)),
        groups: groupBlocks(blocks, configs),
        allowOverflow: intrinsic
      });
      return [{ plan, blocks, side, entries }];
    });
    let next = this;
    for (const { plan, blocks, side, entries } of plans) {
      if (plan === undefined) continue;
      const byId = new Map(blocks.map(block => [block.id, block]));
      for (const placement of plan.placements) {
        const block = byId.get(placement.id);
        if (block.titleId !== undefined) {
          next = translateGraphic(
            next,
            block.titleId,
            placement.titleDx,
            placement.dy
          );
          if (!block.preserveAlignment) next = next.editGraphics({
            target: block.titleId, property: "textAlign", value: "left"
          });
        }
        for (const id of block.symbolIds) {
          next = translateGraphic(
            next,
            id,
            placement.symbolDx,
            placement.dy
          );
        }
        next = translateGraphic(
          next,
          block.labelId,
          placement.labelDx,
          placement.dy
        );
        if (!block.preserveAlignment && !block.preserveLabelAlignment) next = next.editGraphics({
          target: block.labelId, property: "textAlign", value: "left"
        });
      }
      if (intrinsic) continue;
      for (const block of blocks) {
        if (block.backgroundId === undefined || plan.backgrounds.some(item => item.id === block.backgroundId)) continue;
        const bounds = unionLegendBounds(next, block.foregroundIds);
        const background = resolveLegendBackgroundFromBounds([bounds], block.border, canvas, "Legend");
        next = editLegendBackground(next, block.backgroundId, background, block.border);
      }
      for (const background of plan.backgrounds) {
        next = editLegendBorderBounds(next, background.id, background);
      }
    }
    // Facet parents own block placement and fitting, but the native alignment
    // of symbols and labels within each block must survive promotion/editing.
    if (intrinsic) return plans.filter(({ entries }) => entries.length > 1).reduce((p, { entries }) =>
      alignLegendTextBoxes(p, entries.flatMap(([kind]) => existingIds(p, kind))), next);
    for (const { side, entries } of plans) {
      const ids = entries.flatMap(([kind]) => existingIds(next, kind));
      next = alignLegendTextBoxes(next, ids);
      let bounds = unionLegendBounds(next, ids);
      // A single block bypasses the shared-lane planner. Re-anchor inferred
      // offsets from current axis paint, without accumulating earlier shifts.
      if (entries.length === 1) {
        const [kind, config] = entries[0];
        const effective = effectiveLegendOffsetConfig(next, kind, config);
        const offset = resolveLegendAxisOffset(next, effective, plot);
        if (effective.inferredOffset === true && offset !== effective.offset) {
          const dx = side === "left" ? plot.x - offset - bounds.right
            : plot.x + plot.width + offset - bounds.left;
          for (const id of ids) next = translateGraphic(next, id, dx, 0);
          bounds = unionLegendBounds(next, ids);
        }
      }
      if (entries.length > 1) {
        const automaticOffsets = entries.map(([kind, config]) =>
          effectiveLegendOffsetConfig(next, kind, config)
        ).filter(config => config.inferredOffset === true).map(config => ({
          base: config.offset, resolved: resolveLegendAxisOffset(next, config, plot)
        })).filter(offset => offset.resolved > offset.base);
        if (automaticOffsets.length > 0) {
          const offset = Math.max(...automaticOffsets.map(value => value.resolved));
          const dx = side === "right" ? plot.x + plot.width + offset - bounds.left
            : plot.x - offset - bounds.right;
          for (const id of ids) next = translateGraphic(next, id, dx, 0);
          bounds = unionLegendBounds(next, ids);
        }
      }
      const { dy } = resolveSingleSideLegendPlacement({ side, plot, canvas: laneCanvas(next, canvas, entries.map(([kind]) => kind)), bounds });
      for (const id of ids) next = translateGraphic(next, id, 0, dy);
    }
    for (const [owner, config] of Object.entries(next.markConfigs)) {
      if (config.gradientPlot?.materialized &&
          next.graphicSpec.objects[`${owner}DensityLegend`]) {
        next = next.rematerializeGradientPlotLegend({ owner });
      }
    }
    return next;
  }
);

export const rematerializeHorizontalLegendLane = /* @__PURE__ */ action(
  {
    op: "rematerializeHorizontalLegendLane",
    description: "Pack and align every top or bottom legend block."
  },
  function (args = {}) {
    noOptions(args, "rematerializeHorizontalLegendLane");
    if (this.context.facetLegendIntrinsic === true) return this;
    const plot = resolveGraphicBounds(this);
    const canvas = guideCanvasProperties(this);
    if (plot === undefined || canvas === undefined) {
      throw new Error("Legend lane requires resolved Canvas and plot bounds.");
    }
    const configs = this.guideConfigs.legend ?? {};
    let next = this;
    for (const edge of ["top", "bottom"]) {
      const entries = edgeKinds(next, edge).filter(
        ([, config]) => isHorizontalEdgeLegend({ ...config, position: edge })
      ).map(([kind, config]) => [kind, effectiveLegendOffsetConfig(next, kind, config)]);
      if (entries.length === 0) continue;
      const edgeCanvas = laneCanvas(next, canvas, entries.map(([kind]) => kind));
      if (entries.length === 1) {
        const [kind, config] = entries[0];
        const ids = existingIds(next, kind);
        const bounds = unionConcreteGraphicBounds(next.graphicSpec, ids, next.materializationConfigs.textMetrics);
        const { dx, dy } = resolveSingleHorizontalLegendPlacement({
          plot, canvas: edgeCanvas, config: { ...config, offset: resolveLegendAxisOffset(next, config, plot) }, bounds
        });
        for (const id of ids) next = translateGraphic(next, id, dx, dy);
        continue;
      }
      for (const [kind, config] of entries) {
        if (config.inferredOffset !== true || resolveLegendAxisOffset(next, config, plot) === config.offset) continue;
        const ids = existingIds(next, kind);
        const bounds = unionConcreteGraphicBounds(next.graphicSpec, ids, next.materializationConfigs.textMetrics);
        const { dx, dy } = resolveSingleHorizontalLegendPlacement({ plot, canvas: edgeCanvas,
          config: { ...config, offset: resolveLegendAxisOffset(next, config, plot) }, bounds });
        for (const id of ids) next = translateGraphic(next, id, dx, dy);
      }
      let groups = groupBlocks(entries.map(([kind, config]) =>
        blockDescriptor(next, kind, config)), configs);
      for (const group of groups.filter(group => group.blocks.length > 1)) {
        const config = configs[group.blocks[0].kind];
        const children = horizontalGroups(next, group.blocks.map((block, index) => ({
          id: block.id, blocks: [block], border: index === 0 ? false : block.border,
          backgroundId: index === 0 ? undefined : block.backgroundId
        }))).map(child => ({ ...child, element: child.content }));
        const plan = resolveHorizontalLegendGroup({ edge, plot, canvas: edgeCanvas, groups: children,
          allowOverflow: legendBlocksMayLeavePlot(next),
          align: config.align, offset: resolveLegendAxisOffset(next, config, plot), border: group.border,
          backgroundId: group.backgroundId });
        next = applyHorizontalPlan(next, children, plan);
      }
      if (groups.length < 2) continue;
      groups = groupBlocks(entries.map(([kind, config]) =>
        blockDescriptor(next, kind, config)), configs);
      const horizontal = horizontalGroups(next, groups);
      const plan = resolveHorizontalLegendLane({
        edge,
        plot,
        canvas: edgeCanvas,
        groups: horizontal,
        allowOverflow: legendBlocksMayLeavePlot(next)
      });
      next = applyHorizontalPlan(next, horizontal, plan);
    }
    return next;
  }
);

export const rematerializeLegendGroups = /* @__PURE__ */ action(
  { op: "rematerializeLegendGroups", description: "Place each opted-in target legend group from occupied bounds." },
  function (args = {}) {
    noOptions(args, "rematerializeLegendGroups");
    if (this.context.facetLegendIntrinsic === true) return this;
    let next = this;
    const plot = resolveGraphicBounds(next);
    const canvas = guideCanvasProperties(next);
    for (const [target, group] of Object.entries(next.guideConfigs.legendGroups ?? {})) {
      const entries = legendGroupKinds(next, target);
      next = alignLegendTextBoxes(next, entries.flatMap(([kind]) => existingIds(next, kind)));
      const blocks = entries.map(([kind]) => ({ id: kind, ids: existingIds(next, kind),
        bounds: unionLegendBounds(next, existingIds(next, kind)) }));
      const effectiveGroup = group.placement.at !== undefined ? group : { ...group, placement: { ...group.placement,
        offset: resolveLegendAxisOffset(next, { ...group.placement, inferredOffset: group.inferredOffset }, plot) } };
      const collected = blocks.length > 0 && blocks.every(block => next.context.compositionCollectedLegends?.includes(block.id));
      const placements = resolveLegendGroupPlacement({ blocks, group: effectiveGroup, plot, canvas,
        deferCanvasFit: collected, deferPlotFit: collected,
        allowOverflow: legendBlocksMayLeavePlot(next) });
      for (const placement of placements) {
        const block = blocks.find(item => item.id === placement.id);
        for (const id of block.ids) next = translateGraphic(next, id, placement.dx, placement.dy);
      }
    }
    for (const [kind, config] of Object.entries(next.guideConfigs.legend ?? {})) {
      const placement = localLegendPlacement(config);
      if (placement === undefined) continue;
      // Choosing the current outside edge is still a lane placement. Only an
      // explicit fine offset overrides its packed position; otherwise this
      // final pass would move an edited block back over its new siblings.
      if (placement.position === config.position && config.inferredOffset !== false &&
          ["top", "bottom", "left", "right"].includes(config.position) && !legendGroup(next, config.target)) {
        const along = placement.alongOffset ?? 0;
        if (along) {
          const horizontal = ["top", "bottom"].includes(config.position);
          const ids = existingIds(next, kind), bounds = unionLegendBounds(next, ids);
          const dx = horizontal ? along : 0, dy = horizontal ? 0 : along;
          const shifted = { left: bounds.left + dx, right: bounds.right + dx, top: bounds.top + dy, bottom: bounds.bottom + dy };
          if (!canvas.deferCanvasFit && !next.context.compositionCollectedLegends?.includes(kind) && (shifted.left < 0 || shifted.top < 0 || shifted.right > canvas.width || shifted.bottom > canvas.height))
            throw canvasOverflowError("Legend group requires more Canvas space.", [shifted], canvas);
          for (const id of ids) next = translateGraphic(next, id, dx, dy);
        }
        continue;
      }
      const ids = existingIds(next, kind);
      next = alignLegendTextBoxes(next, ids);
      const group = {placement: {...placement, offset: resolveLegendAxisOffset(next, placement, plot)},
        inferredOffset: config.inferredOffset, blockLayout: "column"};
      const [shift] = resolveLegendGroupPlacement({blocks: [{id: kind, bounds: unionLegendBounds(next, ids)}], group, plot, canvas,
        deferCanvasFit: next.context.compositionCollectedLegends?.includes(kind),
        deferPlotFit: next.context.compositionCollectedLegends?.includes(kind),
        allowOverflow: legendBlocksMayLeavePlot(next)});
      for (const id of ids) next = translateGraphic(next, id, shift.dx, shift.dy);
    }
    return next;
  }
);
