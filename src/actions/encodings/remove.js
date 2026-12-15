import { hasAction } from "../../core/programActions.js";
import { validateLayerVisibility } from "../../materialization/markVisibility.js";
import {legendBlockChannels} from "../../grammar/legendBlocks.js";
import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { closedAction } from "../../core/action.js";
import { annotateError, nothingThere, stepRequired } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";

import {
  getPositionChannelDefinition,
  POSITION_ENCODING_CHANNELS
} from "../../core/vocabulary.js";
import {
  resolveBarChannels,
  resolveBarColorLayout,
  resolveBarOffsetChannel
} from "../../grammar/bars/policy.js";
import {
  getMarkMaterializationStep,
  getSourceDependentMarkSteps
} from "../../materialization/marks/index.js";
import { getMarkMaterializationPolicy } from "../../materialization/marks/policies.js";
import { findLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { ownership, plotOwner } from "../../selectors/markOwners.js";
import {
  removeLegendKinds,
  resolveCategoricalLegendRevision,
  createCategoricalLegendFromConfig
} from "../guides/legends/lifecycle.js";
import { clearMarkGraphic } from "./shared.js";
import { CHANNEL_METHODS } from "./channels.js";
import { applyDetachedScaleRematerialization } from "../../materialization/dependencies.js";
import { findDataset } from "../../selectors/datasets.js";
import { assertPathGroupCompatible, validatePathGroupAppearance } from "../../materialization/marks/grouping.js";
import { assertEncodingReleasable } from "./shared.js";
import { planLegendBlockTransitions } from "../guides/legends/transition.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { colorProperty } from "./colorProperty.js";

const OPTIONS = Object.freeze(["target", "channel"]);
const REMOVABLE_CHANNELS = Object.freeze([
  "x", "y", "x2", "y2", "xOffset", "yOffset", "theta", "radius",
  "color", "stroke", "strokeDash", "strokeWidth", "size", "shape", "group",
  "angle", "opacity", "text", "dx", "dy"
]);
const REMOVE_AXIS = Object.freeze({
  x: "removeXAxis",
  y: "removeYAxis",
  theta: "removeThetaAxis",
  radius: "removeRadialAxis"
});


function resolveTarget(program, requested, channel) {
  const candidates = program.semanticSpec.layers.filter(
    layer => (layer.encoding?.[channel] !== undefined || layer.conditionals?.[channel] !== undefined)
  );
  if (requested !== undefined) {
    const id = validateUserId(requested, "Encoding target id");
    const layer = findLayer(program, id);
    if (layer === undefined) {
      throw annotateError(new Error(`Unknown encoding target "${id}".`),
        { code: "missing-resource", resourceId: id, optionPath: "target", candidates: program.semanticSpec.layers.map(mark => mark.id) });
    }
    if (layer.encoding?.[channel] === undefined && layer.conditionals?.[channel] === undefined) {
      throw nothingThere(`Mark "${id}" has no ${channel} encoding.`);
    }
    return layer;
  }
  // Not the mark made last: the one mark that has it, with its own parts.
  const only = selectImplicitLayer(program, candidates, null);
  if (only !== undefined) return only;
  if (candidates.length === 0) {
    throw nothingThere(`removeEncoding requires an active ${channel} encoding.`);
  }
  throw annotateError(new Error(`removeEncoding ${channel} target is ambiguous; provide target.`),
    { code: "ambiguous-resource", optionPath: "target", candidates: candidates.map(layer => layer.id) });
}

// "radius" names two things a caller cannot tell apart from the chart: the
// polar position and the radius encodeRadius gives a point. Where no mark has
// the position, removing it means the point radius.
function statesPointRadius(program, target) {
  if (!hasAction(program, "removePointRadius")) return false;
  const encodes = layer => layer.encoding?.radius !== undefined || layer.conditionals?.radius !== undefined;
  const states = layer => layer.mark?.type === "point" && !encodes(layer) &&
    (program.markConfigs[layer.id]?.radius !== undefined || layer.conditionals?.pointRadius !== undefined);
  if (target !== undefined) {
    const layer = findLayer(program, target);
    return layer !== undefined && states(layer);
  }
  return !program.semanticSpec.layers.some(encodes) && program.semanticSpec.layers.some(states);
}

function statedColor(program, target) {
  const encodes = layer => layer.encoding?.color !== undefined || layer.conditionals?.color !== undefined;
  const states = layer => !encodes(layer) && colorProperty(program, layer).value !== undefined;
  // Unnamed, it is a plot's colour, not that of a part drawn for it (a label).
  const owners = ownership(program);
  const layers = target === undefined ? program.semanticSpec.layers.filter(layer => !owners.has(layer.id))
    : [findLayer(program, target)].filter(Boolean);
  if (target === undefined && program.semanticSpec.layers.some(encodes)) return undefined;
  const layer = selectImplicitLayer(program, layers.filter(states), null);
  return layer === undefined ? undefined : { id: layer.id, ...colorProperty(program, layer) };
}

function statesOwnPointRadius(program, layer) {
  return layer.mark?.type === "point" && hasAction(program, "removePointRadius") &&
    (program.markConfigs[layer.id]?.radius !== undefined || layer.conditionals?.pointRadius !== undefined);
}

// A mark drawn from its positions is never left without one it needs: without
// it the mark would draw nothing, and nothing would say why. In any
// coordinate system and for every mark, such a removal is refused before
// anything changes, and the refusal names the encoder that replaces the
// position. "radius" on a point that also states its own radius means that
// radius, the one removal that leaves the point drawn.
function assertPositionsKept(program, layer, candidate, channels, requested) {
  if (!channels.some(channel => POSITION_ENCODING_CHANNELS.includes(channel))) return undefined;
  const policy = getMarkMaterializationPolicy(layer);
  if (policy?.canMaterialize === undefined || !policy.canMaterialize(program, layer) ||
    policy.canMaterialize(program, candidate)) return undefined;
  if (requested === "radius" && statesOwnPointRadius(program, layer)) return "pointRadius";
  const channel = channels.includes(requested) ? requested : channels.find(name => POSITION_ENCODING_CHANNELS.includes(name));
  const { use, call, owner, lead = "Replace it with" } = positionReplacement(program, layer, channel);
  throw annotateError(new Error(
    `removeEncoding cannot remove the ${requested} position of mark "${layer.id}": the mark needs it to be drawn. ` +
    `${lead} ${call}, or remove the ${owner === layer.id ? "mark" : "plot"} with removeMark({ target: "${owner}" }).`
  ), { code: "incompatible-resource", reason: "position-required", resourceId: layer.id, optionPath: "channel", use });
}

// A plot's primary positions are changed through its own request, by the word
// its create action gave the position (x, y, theta, radius) or the role it
// plays; an endpoint (x2, y2) through its encoder on the mark. An offset is
// the place a series layout gives each series: a layout without offsets takes
// it away.
function positionReplacement(program, layer, channel) {
  const owner = plotOwner(program, layer.id);
  if (["xOffset", "yOffset"].includes(channel)) {
    return { use: "layoutSeries", owner, lead: "Lay its series out without offsets with",
      call: `layoutSeries({ target: "${layer.id}", mode: "stack" })` };
  }
  const record = program.materializationConfigs.plots?.[owner];
  if (record === undefined || !["x", "y", "theta", "radius"].includes(channel)) {
    const derived = derivedPositionReplacement(program, layer, channel);
    if (derived !== undefined) return { ...derived, owner: layer.id };
    const encoder = CHANNEL_METHODS[channel === "radius" ? "r" : channel];
    return { use: encoder, owner: layer.id, call: `${encoder}({ target: "${layer.id}", field })` };
  }
  const encoding = layer.encoding?.[channel];
  const option = Object.hasOwn(record.options, channel) ? channel
    : encoding?.fieldType === "quantitative" || encoding?.aggregate !== undefined ? "value" : "category";
  return { use: "editPlot", owner, call: `editPlot({ target: "${owner}", ${option}: field })` };
}

// A position a transform derives (a density, a Horizon band, a histogram
// bin) is changed by the encoder of that transform, not by a plain position.
function derivedPositionReplacement(program, layer, channel) {
  const encoding = layer.encoding?.[channel];
  if (layer.mark?.type === "bar" && ["x", "y"].some(name =>
    layer.encoding?.[name]?.bin !== undefined && layer.encoding[name].bin !== false)) {
    return { use: "encodeHistogram", call: `encodeHistogram({ target: "${layer.id}", field })` };
  }
  const transform = findDataset(program, layer.data)?.transform;
  const type = transform?.length === 1 ? transform[0].type : undefined;
  if (type === "density") {
    const option = encoding?.field !== undefined &&
      [transform[0].groupBy, transform[0].placement?.categoryField].includes(encoding.field) ? "groupBy" : "field";
    return { use: "editDensity", call: `editDensity({ target: "${layer.id}", ${option}: field })` };
  }
  if (type === "horizon") {
    return { use: "editHorizon", call: `editHorizon({ target: "${layer.id}", ${channel === "x" ? "x" : "y"}: field })` };
  }
  return undefined;
}

function activeCascade(layer, channel) {
  const channels = new Set([channel]);
  if (channel === "x") {
    channels.add("x2");
    channels.add("xOffset");
  }
  if (channel === "y") {
    channels.add("y2");
    channels.add("yOffset");
  }
  if (channel === "color" && layer.mark?.type === "bar" && layer.layout === undefined) {
    if (resolveBarColorLayout(layer) === "group") {
      channels.add(resolveBarOffsetChannel(layer));
    }
  }
  if (
    channel === "group" &&
    layer.mark?.type === "area" &&
    layer.layout === undefined &&
    layer.encoding?.color?.field !== undefined &&
    layer.encoding.color.field === layer.encoding.group?.field
  ) {
    channels.add("color");
  }
  return [...channels].filter(active => layer.encoding?.[active] !== undefined || layer.conditionals?.[active] !== undefined);
}

function removeChannelConfigs(program, target, channels) {
  let next = program;
  for (const channel of channels) {
    if (["xOffset", "yOffset"].includes(channel)) {
      next = next._withoutMaterializationConfig(["marks", target, channel]);
    }
  }
  return next;
}

function restoreBarBaseline(program, layer, channels) {
  if (layer.mark?.type !== "bar" || !channels.includes("color")) {
    return program;
  }
  const measureChannel = resolveBarChannels(layer)?.measure;
  if (
    measureChannel === undefined ||
    layer.encoding?.[measureChannel]?.stack !== "normalize"
  ) {
    return program;
  }
  return program.editSemantic({
    property: `layer[${layer.id}].encoding.${measureChannel}.stack`,
    value: "zero"
  });
}

function hasPrimaryScaleConsumer(program, channel, scale) {
  return program.semanticSpec.layers.some(
    layer => layer.encoding?.[channel]?.scale === scale
  );
}

function cleanupPositionGuides(program, removed) {
  let next = program;
  for (const { channel, scale } of removed) {
    const definition = getPositionChannelDefinition(channel);
    if (
      definition?.guideChannel === undefined ||
      hasPrimaryScaleConsumer(next, channel, scale)
    ) {
      continue;
    }
    const owners = ["x", "y"].includes(definition.guideChannel)
      ? cartesianAxisOwners(next).filter(owner => owner.channel === definition.guideChannel)
      : [{ id: definition.guideChannel, channel: definition.guideChannel,
          semantic: next.semanticSpec.guides.axis?.[definition.guideChannel] }];
    for (const owner of owners) {
      const axis = owner.semantic;
      if (axis?.scale === scale) next = next[REMOVE_AXIS[definition.guideChannel]]({
        ...axisTargetArgs(owner.id, owner.channel), scale,
        ...(axis.coordinate === undefined ? {} : { coordinate: axis.coordinate })
      });
    }
    const grid = next.semanticSpec.guides.grid?.[definition.gridDirection];
    if (grid?.scale === scale) {
      next = next.removeGrid({ [definition.gridDirection]: true });
    }
  }
  return next;
}

function reconcileCategoricalLegend(program, target, channels) {
  const entry = ["series", "color", "stroke"]
    .map(kind => [kind, program.guideConfigs.legend?.[kind]])
    .find(([, config]) =>
      config?.target === target &&
      config.channels.some(channel => channels.includes(channel))
    );
  if (entry === undefined) return program;
  const [kind, config] = entry;
  const layer = findLayer(program, target);
  const remaining = config.channels.filter(
    channel => layer.encoding?.[channel]?.scale !== undefined
  );
  if (remaining.length === 0) {
    return removeLegendKinds(program, [kind]);
  }
  const resolved = resolveCategoricalLegendRevision(program, kind, config, remaining);
  const revision = planLegendBlockTransitions(program, target, [
    { ...resolved, kind: resolved.config.kind }
  ])[0];
  const next = removeLegendKinds(program, [kind]);
  return createCategoricalLegendFromConfig(next, revision.config, revision.order);
}

function cleanupLegends(program, target, channels) {
  let next = reconcileCategoricalLegend(program, target, channels);
  const kinds = Object.entries(next.guideConfigs.legend ?? {})
    .filter(([kind, config]) => !["series", "color", "stroke"].includes(kind) &&
      config.target === target && legendBlockChannels(kind, config).some(channel => channels.includes(channel)))
    .map(([kind]) => kind);
  return kinds.length === 0 ? next : removeLegendKinds(next, kinds);
}

function rematerializeTarget(program, target) {
  const layer = findLayer(program, target);
  const step = getMarkMaterializationStep(program, layer);
  const baseline = clearMarkGraphic(program, target);
  let next = step === undefined
    ? baseline
    : baseline[step.op](step.args);
  for (const dependent of getSourceDependentMarkSteps(next, target)) {
    next = next[dependent.op](dependent.args);
  }
  return next;
}

export const removeEncoding = /* @__PURE__ */ closedAction(
  {
    op: "removeEncoding",
    description: "Remove one semantic encoding and its owned materialized state."
  }, OPTIONS,
  withGuideLayoutValidation(function (args = {}) {
    if (!REMOVABLE_CHANNELS.includes(args.channel)) {
      throw annotateError(new Error(
        `Unsupported removable encoding channel "${args.channel}".`
      ), { code: "invalid-option", optionPath: "channel", candidates: REMOVABLE_CHANNELS });
    }
    if (args.channel === "radius" && statesPointRadius(this, args.target)) {
      return this.removePointRadius(args.target === undefined ? {} : { target: args.target });
    }
    // A colour said by a constant is removed as one said by a field: the mark
    // is drawn in its default colour again.
    const constant = args.channel === "color" ? statedColor(this, args.target) : undefined;
    if (constant !== undefined) return this[constant.method]({ target: constant.id, [constant.property]: "auto" });
    const layer = resolveTarget(this, args.target, args.channel);
    if (layer.derivedBindings?.overlay && ["x", "y", "x2", "y2", "xOffset", "yOffset", "group", "pathOrder"].includes(args.channel)) {
      const source = layer.derivedBindings.overlay.source;
      throw stepRequired(`Overlay geometry follows its source; edit the source, or detach the overlay first: editOverlay({ target: "${layer.id}", follow: false }).`,
        { use: "editOverlay", target: layer.id, resourceId: source });
    }
    if (args.channel === "group" && layer.layout?.mode !== undefined && layer.layout.mode !== "overlay") {
      throw annotateError(new Error(
        `Remove active series layout before removing its group. Mark "${layer.id}" lays its series out as "${layer.layout.mode}": ` +
        `call layoutSeries({ target: "${layer.id}", mode: "overlay" }) first, then repeat this call.`
      ), { code: "incompatible-resource", reason: "series-layout", resourceId: layer.id, use: "layoutSeries" });
    }
    // An offset is the place the grouped layout gives each series. Taking it
    // away from a mark that is drawn is asking for the layout without
    // offsets, and there is one: the series are stacked.
    if (["xOffset", "yOffset"].includes(args.channel) && layer.layout?.mode === "group" &&
      hasAction(this, "layoutSeries")) {
      return this.layoutSeries({ target: layer.id, mode: "stack" });
    }
    const channels = activeCascade(layer, args.channel);
    const candidate = { ...layer, encoding: { ...layer.encoding }, conditionals: { ...layer.conditionals } };
    for (const channel of channels) { delete candidate.encoding[channel]; delete candidate.conditionals[channel]; }
    if (assertPositionsKept(this, layer, candidate, channels, args.channel) === "pointRadius") {
      return this.removePointRadius({ target: layer.id });
    }
    if (args.channel === "theta" && layer.mark.type === "arc" &&
      ["count", "sum"].includes(layer.encoding?.radius?.aggregate)) {
      throw stepRequired("Remove measured radius before removing its category theta encoding: removeEncoding({ channel: \"radius\" }).", { use: "removeEncoding" });
    }
    validateLayerVisibility(this, candidate);
    assertEncodingReleasable(this, layer.id, channels);
    for (const kind of ["series", "color", "stroke"]) {
      const config = this.guideConfigs.legend?.[kind];
      const order = this.semanticSpec.guides.legend?.[kind]?.order;
      if (config?.target === layer.id && channels.includes(order?.channel) &&
        config.channels.some(channel => !channels.includes(channel))) {
        throw stepRequired('Reset linked legend order to "scale" before removing its position encoding.', { use: "editLegend" });
      }
    }
    if (["line", "area"].includes(layer.mark?.type)) {
      const dataset = findDataset(this, layer.data);
      if (args.channel === "group") {
        assertPathGroupCompatible(this, layer, dataset, undefined);
      }
      const encoding = { ...layer.encoding };
      for (const channel of channels) delete encoding[channel];
      validatePathGroupAppearance(this, { ...layer, encoding }, dataset);
    }
    const removedPositions = channels
      .filter(channel => POSITION_ENCODING_CHANNELS.includes(channel))
      .map(channel => ({
        channel,
        scale: layer.encoding[channel].scale
      }))
      .filter(item => item.scale !== undefined);

    let next = this;
    if (args.channel === "color" && layer.derivedBindings?.overlay?.inheritColor) {
      next = next.editSemantic({ property: `layer[${layer.id}].derivedBindings.overlay`,
        value: { ...layer.derivedBindings.overlay, inheritColor: false } });
    }
    for (const channel of channels) {
      next = next.editSemantic({
        property: `layer[${layer.id}].${layer.conditionals?.[channel] === undefined ? "encoding" : "conditionals"}.${channel}`,
        remove: true
      });
    }
    next = removeChannelConfigs(next, layer.id, channels);
    next = restoreBarBaseline(next, layer, channels);
    next = cleanupLegends(next, layer.id, channels);
    next = cleanupPositionGuides(next, removedPositions);
    return applyDetachedScaleRematerialization(rematerializeTarget(next, layer.id), [layer]);
  })
);

export function registerEncodingRemovalAction(ProgramClass) {
  ProgramClass.prototype.removeEncoding = removeEncoding;
}
