import { action } from "../../core/action.js";
import { conditionalPositionTemplate, positionBindings, uniquePositionBinding } from "../../core/encodingBindings.js";
import { validateColorLayout } from "../../grammar/seriesLayout.js";
import { deriveAreaSeries, deriveDensityAreaSeries, layoutDensityAreaSeries } from "../../grammar/areaSeries.js";
import { readSeriesIdentity } from "../../grammar/pathSeries.js";
import { BAR_GRAINS, resolveBarChannels, resolveBarGrain } from "../../grammar/bars/policy.js";
import { deriveBarAggregates } from "../../grammar/bars/aggregate.js";
import { findSemanticScale, hasSemanticScaleReferences } from "../../selectors/scales.js";
import { findUpstreamTransform } from "../../materialization/dataProvenance.js";
import { resolveOffsetScaleDefinition } from "../scales/definitions.js";
import { resolveScalePreview } from "../scales/preview.js";
import { getPositionEncodingMaterializationSteps } from "../../materialization/marks/index.js";
import { resolveTarget, setEncodingProperties, validateOptions } from "./shared.js";

export function stackLayoutMode(stack) {
  return stack === "normalize" ? "fill" : stack === "center" ? "center" : stack === null ? "overlay" : "stack";
}

export function resolveSeriesLayoutPlan(program, { id: target, layer, dataset }, requestedMode) {
  const mode = validateColorLayout(requestedMode);
  const positions = ["x", "y", "x2", "y2", "xOffset", "yOffset"];
  const conditionals = Object.fromEntries(Object.entries(layer.conditionals ?? {}).map(([channel, definition]) => {
    if (!["x", "y"].includes(channel)) return [channel, definition];
    const withoutStack = ({ stack: _stack, ...value }) => value;
    return [channel, { ...definition, conditions: definition.conditions.map(condition => ({ ...condition, value: withoutStack(condition.value) })), otherwise: withoutStack(definition.otherwise) }];
  }));
  const template = conditionalPositionTemplate({ ...layer, conditionals }, positions);
  const encoding = Object.fromEntries(Object.entries(template.encoding ?? {}).map(([key, value]) => [key, { ...value }]));
  const group = encoding.group;
  const color = encoding.color;
  if (group === undefined && color?.field !== undefined && ["nominal", "ordinal"].includes(color.fieldType)) {
    encoding.group = { field: color.field, fieldType: "nominal", inferredFrom: "color" };
  }
  for (const channel of ["x", "y"]) if (encoding[channel]) delete encoding[channel].stack;
  if (color) delete color.layout;
  const updated = { ...layer, conditionals, layout: { mode }, encoding };
  const density = findUpstreamTransform(program, dataset, "density");
  const horizon = findUpstreamTransform(program, dataset, "horizon");
  let endpoint, offset, offsetScale, offsetChannel;
  if (layer.mark.type === "area") {
    if (horizon !== undefined) throw new Error("Horizon owns its layout; layoutSeries is not supported.");
    if (mode === "group") throw new Error("Area does not support group layout.");
    if (density !== undefined) layoutDensityAreaSeries(deriveDensityAreaSeries(dataset.values, updated, density), mode);
    else {
      if (mode !== "overlay" && encoding.x2 === undefined && encoding.y2 === undefined && encoding.y?.fieldType === "quantitative") {
        endpoint = { channel: "y2", datum: 0, fieldType: "quantitative", scale: encoding.y.scale };
        encoding.y2 = { datum: 0, fieldType: "quantitative", scale: encoding.y.scale };
      }
      if (encoding.x?.scale === undefined || encoding.y?.scale === undefined) throw new Error("Area layout requires complete positions.");
      deriveAreaSeries(dataset.values, updated);
    }
  } else {
    const channels = resolveBarChannels(updated), grain = resolveBarGrain(updated);
    if (grain === undefined || encoding.x?.scale === undefined || encoding.y?.scale === undefined) throw new Error("Series layout requires a complete bar.");
    if (mode === "center") throw new Error("Centered bars are not supported.");
    if (mode === "wiggle") throw new Error("Wiggle is supported only for vertical area series.");
    // A ranged bar spans its own interval: its series overlap or stand side
    // by side in the category band, never on top of each other.
    if (grain === BAR_GRAINS.ranged && !["overlay", "group"].includes(mode)) throw new Error("Ranged bars support only overlay or group layout.");
    if (grain === BAR_GRAINS.centered && mode !== "overlay") throw new Error("Numeric-center bars support only overlay layout.");
    if (grain === BAR_GRAINS.aggregate) deriveBarAggregates(dataset.values, updated);
    if (mode === "group" && [BAR_GRAINS.aggregate, BAR_GRAINS.ranged].includes(grain)) {
      if (encoding.group === undefined) throw new Error("Grouped bars require a group encoding.");
      readSeriesIdentity(dataset.values, updated);
      offsetChannel = `${channels.category}Offset`;
      const existingOffset = layer.conditionals?.[offsetChannel] === undefined ? encoding[offsetChannel] : uniquePositionBinding(layer, offsetChannel);
      offsetScale = resolveOffsetScaleDefinition(program, { id: existingOffset?.scale ?? offsetChannel }, offsetChannel);
      offset = { ...(encoding.group.field === undefined ? {} : { field: encoding.group.field }), fieldType: encoding[offsetChannel]?.fieldType ?? "nominal", scale: offsetScale.id };
      encoding[offsetChannel] = offset;
    } else for (const channel of ["xOffset", "yOffset"]) delete encoding[channel];
  }
  const scales = offsetScale === undefined ? program.semanticSpec.scales
    : [...program.semanticSpec.scales.filter(scale => scale.id !== offsetScale.id), offsetScale];
  const storedUpdated = { ...updated, encoding: Object.fromEntries(Object.entries(encoding).filter(([channel]) => conditionals[channel] === undefined)),
    conditionals: Object.fromEntries(Object.entries(conditionals).filter(([channel]) => !["xOffset", "yOffset"].includes(channel) || channel === offsetChannel)) };
  const preview = { ...program, markConfigs: program.markConfigs, canvasConfig: program.canvasConfig,
    resolvedScales: { ...program.resolvedScales },
    semanticSpec: { ...program.semanticSpec, scales,
      layers: program.semanticSpec.layers.map(item => item.id === target ? storedUpdated : item) } };
  for (const id of new Set(positions.flatMap(channel => positionBindings(storedUpdated, channel).map(binding => binding.scale)).filter(Boolean))) {
    preview.resolvedScales[id] = resolveScalePreview(preview, id).resolvedScale;
  }
  return { target, layer, mode, encoding, group, color, conditionals, updated, endpoint, offset, offsetScale, offsetChannel };
}

// Store the already validated final policy before aggregate position children.
// The existing public layout action still owns complete-policy materialization.
export function applySeriesLayoutMode(program, target, mode) {
  return program.editSemantic({ property: `layer[${target}].layout.mode`, value: mode });
}

export const layoutSeries = /* @__PURE__ */ action({ op: "layoutSeries", description: "Assign series placement independently of color." }, function (args = {}) {
  validateOptions(args, ["target", "mode"], "layoutSeries");
  const resolved = resolveTarget(this, args.target, ["bar", "area"], "series mark");
  const { target, layer, mode, encoding, group, color, conditionals, updated, endpoint, offset, offsetScale, offsetChannel } = resolveSeriesLayoutPlan(this, resolved, args.mode);
  let next = applySeriesLayoutMode(this, target, mode);
  if (group === undefined && encoding.group !== undefined) next = setEncodingProperties(next, target, "group", encoding.group);
  for (const channel of ["x", "y"]) if (Object.hasOwn(layer.encoding?.[channel] ?? {}, "stack")) {
    next = next.editSemantic({ property: `layer[${target}].encoding.${channel}.stack`, remove: true });
  }
  for (const channel of ["x", "y"]) if (layer.conditionals?.[channel] !== undefined) {
    next = next.editSemantic({ property: `layer[${target}].conditionals.${channel}`, value: conditionals[channel] });
  }
  if (color && Object.hasOwn(layer.encoding.color, "layout")) next = next.editSemantic({ property: `layer[${target}].encoding.color.layout`, remove: true });
  if (endpoint !== undefined) {
    next = next[endpoint.channel === "y2" ? "encodeY2" : "encodeX2"]({ target, datum: 0 });
  }
  if (layer.mark.type === "bar") {
    for (const channel of ["xOffset", "yOffset"]) {
      if (layer.encoding?.[channel] !== undefined) next = next.editSemantic({ property: `layer[${target}].encoding.${channel}`, remove: true });
      if (layer.conditionals?.[channel] !== undefined && channel !== offsetChannel) next = next.editSemantic({ property: `layer[${target}].conditionals.${channel}`, remove: true });
      if (channel !== offsetChannel) next = next._withoutMaterializationConfig(["marks", target, channel]);
    }
    if (offset !== undefined && layer.conditionals?.[offsetChannel] === undefined) {
      next = offset.field === undefined
        ? setEncodingProperties(next, target, offsetChannel, offset).createScale(offsetScale)
        : next[offsetChannel === "xOffset" ? "encodeXOffset" : "encodeYOffset"]({ target, field: offset.field, fieldType: offset.fieldType, scale: offsetScale });
      next = next._withoutMaterializationConfig(["marks", target, offsetChannel]);
      if (findSemanticScale(this, offsetScale.id) === undefined) next = next._withMarkConfig(target, { ...next.markConfigs[target], seriesOffsetScale: offsetScale.id });
    } else if (offset === undefined) {
      const owned = next.markConfigs[target]?.seriesOffsetScale;
      if (owned !== undefined) {
        const referenced = hasSemanticScaleReferences(next.semanticSpec, owned);
        if (!referenced) next = next.editSemantic({ property: `scale[${owned}]`, remove: true });
        next = next._withoutMaterializationConfig(["marks", target, "seriesOffsetScale"]);
      }
    }
  }
  for (const step of getPositionEncodingMaterializationSteps(next, updated, encoding.y.scale)) next = next[step.op](step.args);
  return next;
});

export function registerSeriesLayoutAction(ProgramClass) {
  ProgramClass.prototype.layoutSeries = layoutSeries;
}
