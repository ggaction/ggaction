import { markGraphicOwner } from "../../materialization/marks/policies.js";
import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { markOwnedDatasets, ownedClosure, ownership, plotOwner } from "../../selectors/markOwners.js";
import { isSourceOwnedText } from "../../grammar/text.js";
import { closedAction } from "../../core/action.js";
import { annotateError, nothingThere } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";

import { findSemanticScale } from "../../selectors/scales.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer, isChartNoteLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { applyDetachedScaleRematerialization } from "../../materialization/dependencies.js";
import { markLabelPlacementLeaderId } from "../../layout/labels.js";
import {
  getPositionChannelDefinition,
  POSITION_CHANNELS
} from "../../core/vocabulary.js";
import {
  canonicalResourcePath,
  collectResourceReferences
} from "../../core/resourceReferences.js";

const OPTIONS = Object.freeze(["target"]);
const REMOVE_AXIS = Object.freeze({
  x: "removeXAxis",
  y: "removeYAxis",
  theta: "removeThetaAxis",
  radius: "removeRadialAxis"
});

function resolveOwner(program, requested) {
  const ownerByChild = ownership(program);
  const stable = program.semanticSpec.layers.filter(
    layer => !ownerByChild.has(layer.id)
  );
  if (requested !== undefined) {
    const id = validateUserId(requested, "Mark owner id");
    const layer = findLayer(program, id);
    if (layer === undefined) {
      throw annotateError(new Error(`Unknown mark target "${id}".`),
        { code: "missing-resource", resourceId: id, optionPath: "target", candidates: stable.map(candidate => candidate.id) });
    }
    if (ownerByChild.has(id)) {
      const owner = ownerByChild.get(id);
      const regression = program.markConfigs[owner]?.regression;
      // A regression is taken off its points by its own removal; the points stay.
      if (regression !== undefined && [regression.bandId, regression.lineId].includes(id)) {
        throw annotateError(new Error(
          `Mark "${id}" is owned by "${owner}" as part of its regression. Remove the regression and keep ` +
          `"${owner}" with removeRegression({ target: "${owner}" }).`
        ), { code: "incompatible-resource", reason: "owned-mark", use: "removeRegression", target: owner, resourceId: id });
      }
      // Labels come off their mark by their own removal; any other part
      // goes with the plot that made it.
      const labels = isSourceOwnedText(layer);
      const root = plotOwner(program, id);
      throw annotateError(new Error(
        `Mark "${id}" is owned by "${owner}"; remove its stable owner.` + (labels
          ? ` Remove the labels and keep "${owner}" with removeMarkLabels({ target: "${id}" }).`
          : ` Use removeMark({ target: "${root}" }) to remove the plot with its parts.`)
      ), { code: "incompatible-resource", reason: "owned-mark", resourceId: id,
        use: labels ? "removeMarkLabels" : "removeMark", target: labels ? id : root });
    }
    return layer;
  }
  if (stable.length === 0) throw nothingThere("removeMark requires an existing mark.");
  // A removal is never decided by which mark was made last: without a name it
  // takes the one mark the chart has, with what explains it, or names them.
  const only = selectImplicitLayer(program, stable, null);
  if (only !== undefined) return only;
  const candidates = stable.filter(layer => !isChartNoteLayer(program, layer)).map(layer => layer.id);
  throw annotateError(new Error(
    `removeMark target is ambiguous; provide target (${candidates.map(id => `"${id}"`).join(" or ")}).`
  ), { code: "ambiguous-resource", optionPath: "target", candidates });
}

function externalMarkReferences(program, ids) {
  const closure = new Set(ids);
  const references = ids.flatMap(id => collectResourceReferences(program, {
    kind: "mark",
    id
  })).filter(reference => {
    if (reference.strength === "context") return false;
    if (["layer", "markConfig"].includes(reference.ownerKind)) {
      return !closure.has(reference.ownerId);
    }
    if (["selection", "highlight", "legend"].includes(reference.ownerKind)) {
      return false;
    }
    if (
      reference.ownerKind === "axis" &&
      reference.ownerId === "parallel.axes"
    ) {
      return false;
    }
    return true;
  });
  const unique = new Map(references.map(reference => [[
    reference.ownerKind,
    reference.ownerId,
    canonicalResourcePath(reference.path)
  ].join("\u0000"), reference]));
  return [...unique.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([, reference]) => reference);
}

export function ownedDerivedData(program, ids) {
  const groups = ids.map(id => markOwnedDatasets(program, id));
  // Release leaf transforms before their complete-case input chain.
  return new Set([...groups.flatMap(group => group.derived), ...groups.flatMap(group => group.leaves)]);
}

function usedPositionScales(program, ids) {
  const scales = Object.fromEntries(
    POSITION_CHANNELS.map(channel => [channel, new Set()])
  );
  for (const id of ids) {
    const layer = findLayer(program, id);
    for (const channel of POSITION_CHANNELS) {
      const scale = layer?.encoding?.[channel]?.scale;
      if (scale !== undefined) scales[channel].add(scale);
    }
  }
  return scales;
}

function cleanupSelectionState(program, ids) {
  const targets = new Set(ids);
  const selectionIds = Object.entries(program.materializationConfigs.selections ?? {})
    .filter(([, config]) => targets.has(config.target))
    .map(([id]) => id);
  let next = program;
  for (const [id, config] of Object.entries(
    program.materializationConfigs.highlights ?? {}
  )) {
    if (targets.has(config.target) || selectionIds.includes(config.selection)) {
      next = next._withoutMaterializationConfig(["highlights", id]);
    }
  }
  for (const id of selectionIds) {
    next = next._withoutMaterializationConfig(["selections", id]);
  }
  return {
    program: next,
    selectionIds
  };
}

export function removeOwnedMark(program, id, partial = false) {
  const layer = findLayer(program, id);
  if (!partial && layer === undefined) return program;
  if (program.markConfigs[id]?.graphPlot?.view?.recompute !== undefined) program = program.removeMarkFilter({ target: id });
  const cleaned = cleanupSelectionState(program, [id]);
  let next = cleaned.program;
  if (layer !== undefined) {
    next = next.editSemantic({ property: `layer[${id}]`, remove: true });
  }
  if (next.graphicSpec.objects[id] !== undefined) {
    next = next.editGraphics({ target: id, remove: true });
  }
  return next
    ._withoutMaterializationConfig(["guides", "legendGroups", id])
    ._withoutMaterializationConfig(["guides", "suppressedLegends", id])
    ._withoutMaterializationConfig(["marks", id])
    ._withContext({
      ...(program.context.currentMark === id ? { currentMark: undefined } : {}),
      ...(cleaned.selectionIds.includes(program.context.currentSelection)
        ? { currentSelection: undefined }
        : {})
    });
}

function hasScaleConsumer(program, channel, scale) {
  return program.semanticSpec.layers.some(
    layer => !isSourceOwnedText(layer) && layer.encoding?.[channel]?.scale === scale
  );
}

function cleanupPositionGuides(program, scales) {
  let next = program;
  for (const channel of POSITION_CHANNELS) {
    const definition = getPositionChannelDefinition(channel);
    const owners = ["x", "y"].includes(channel)
      ? cartesianAxisOwners(next).filter(owner => owner.channel === channel)
      : [{ id: channel, channel, semantic: next.semanticSpec.guides.axis?.[channel] }];
    for (const owner of owners) {
      const axis = owner.semantic;
      if (axis !== undefined && scales[channel].has(axis.scale) && !hasScaleConsumer(next, channel, axis.scale)) {
        next = next[REMOVE_AXIS[channel]]({ ...axisTargetArgs(owner.id, channel), scale: axis.scale,
          ...(axis.coordinate === undefined ? {} : { coordinate: axis.coordinate }) });
      }
    }
    const grid = next.semanticSpec.guides.grid?.[definition.gridDirection];
    if (
      grid !== undefined &&
      scales[channel].has(grid.scale) &&
      !hasScaleConsumer(next, channel, grid.scale)
    ) {
      next = next.removeGrid({ [definition.gridDirection]: true });
    }
  }
  return next;
}

// Frame-only proposal for native facade replacement. Share ownership and
// orphan-axis rules with removeMark; no state, graphics, or children are made.
export function previewMarkRemovalFrame(program, root) {
  const ids = ownedClosure(program, root);
  const scales = usedPositionScales(program, ids);
  const axis = { ...program.semanticSpec.guides.axis };
  const configs = { ...program.guideConfigs.axis };
  const candidate = { ...program, markConfigs: Object.fromEntries(Object.entries(program.markConfigs).filter(([id]) => !ids.includes(id))),
    guideConfigs: { ...program.guideConfigs, axis: configs },
    semanticSpec: { ...program.semanticSpec,
      layers: program.semanticSpec.layers.filter(layer => !ids.includes(layer.id)),
      guides: { ...program.semanticSpec.guides, axis } } };
  for (const owner of cartesianAxisOwners(candidate)) {
    if (scales[owner.channel].has(owner.scale) && !hasScaleConsumer(candidate, owner.channel, owner.scale)) {
      delete axis[owner.id]; delete configs[owner.id];
    }
  }
  return candidate;
}

export const removeMark = /* @__PURE__ */ closedAction(
  { op: "removeMark", description: "Remove one stable mark owner and owned state." }, OPTIONS,
  function (args = {}) {
    const owner = resolveOwner(this, args.target);
    const ids = ownedClosure(this, owner.id);
    const external = externalMarkReferences(this, ids);
    if (external.length > 0) {
      throw new Error(
        `removeMark cannot remove externally referenced marks: ${external.map(
          reference => `${reference.ownerKind} "${reference.ownerId}" at ` +
            canonicalResourcePath(reference.path)
        ).join("; ")}.`
      );
    }
    const previousLayers = ids.map(id => findLayer(this, id));
    const graphicOwners = new Map(previousLayers.map(layer => [layer.id, markGraphicOwner(layer)]));
    const derived = ownedDerivedData(this, ids);
    const ownedScales = new Set(ids.map(id => this.markConfigs[id]?.seriesOffsetScale).filter(Boolean));
    const positionScales = usedPositionScales(this, ids);
    let next = this;
    for (const id of ids) if (next.markConfigs[id]?.graphPlot?.view?.recompute !== undefined) next = next.removeMarkFilter({ target: id });

    if (ids.includes(next.guideConfigs.axis?.parallel?.axes?.target)) {
      next = next.removeParallelAxes({
        target: next.guideConfigs.axis.parallel.axes.target
      });
    }

    const legendTargets = [...new Set(Object.values(next.guideConfigs.legend ?? {})
      .filter(config => ids.includes(config?.target))
      .map(config => config.target))];
    for (const target of legendTargets) {
      next = next.removeLegend({ target });
    }

    const selectionCleanup = cleanupSelectionState(next, ids);
    next = selectionCleanup.program;
    for (const id of ids) {
      const labelLayout = next.materializationConfigs.labelLayouts?.[id];
      if (
        labelLayout?.leaderId !== undefined &&
        next.graphicSpec.objects[labelLayout.leaderId] !== undefined
      ) {
        next = next.editGraphics({ target: labelLayout.leaderId, remove: true });
      }
      const placement = next.markConfigs[id]?.labelAuthoring?.placement;
      const placementLeaderId = markLabelPlacementLeaderId(id);
      if (
        placement?.leader !== undefined &&
        placement.leader !== false &&
        next.graphicSpec.objects[placementLeaderId] !== undefined
      ) {
        next = next.editGraphics({ target: placementLeaderId, remove: true });
      }
      if (findLayer(next, id) !== undefined) {
        next = next.editSemantic({ property: `layer[${id}]`, remove: true });
      }
      const graphicOwner = graphicOwners.get(id);
      if (next.graphicSpec.objects[graphicOwner] !== undefined) {
        next = next.editGraphics({ target: graphicOwner, remove: true });
      }
      next = next._withoutMaterializationConfig(["guides", "legendGroups", id]);
      next = next._withoutMaterializationConfig(["guides", "suppressedLegends", id]);
      next = next._withoutMaterializationConfig(["marks", id]);
      next = next._withoutMaterializationConfig(["jitters", id]);
      next = next._withoutMaterializationConfig(["pointPacking", id]);
      next = next._withoutMaterializationConfig(["measureOrders", id]);
      next = next._withoutMaterializationConfig(["labelLayouts", id]);
      next = next._withoutMaterializationConfig(["plots", id]);
    }

    // What a recorded plot drew on the Canvas for itself goes with it, unless
    // a guide owner above already took it.
    for (const id of ids) {
      for (const graphic of this.materializationConfigs.plots?.[id]?.graphics ?? []) {
        if (next.graphicSpec.objects[graphic] !== undefined) next = next.editGraphics({ target: graphic, remove: true });
      }
    }
    next = cleanupPositionGuides(next, positionScales);
    for (const id of derived) {
      if (findDataset(next, id)?.source !== undefined) {
        next = next.releaseDerivedData({ id });
      }
    }
    next = applyDetachedScaleRematerialization(next, previousLayers);
    for (const id of ownedScales) {
      const references = collectResourceReferences(next, { kind: "scale", id })
        .filter(reference => reference.strength !== "context");
      if (references.length === 0 && findSemanticScale(next, id) !== undefined) next = next.removeScale({ id });
    }
    return next._withContext({
      ...(ids.includes(this.context.currentMark) ? { currentMark: undefined } : {}),
      ...(selectionCleanup.selectionIds.includes(this.context.currentSelection)
        ? { currentSelection: undefined }
        : {})
    });
  }
);
