import { positionBindings } from "../../../core/encodingBindings.js";
import { normalizeOffsetScalePolicy } from "../../../grammar/bars/geometry.js";
import { binnedPositionChannel } from "../../../grammar/binnedPosition.js";

function resolveParentSlot(consumer, resolvedScales, parentChannel) {
  // A binned parent's slot is its bin, whichever position is binned.
  if (parentChannel === binnedPositionChannel(consumer.layer)) {
    return 1;
  }
  const bindings = positionBindings(consumer.layer, parentChannel);
  return (bindings.length ? bindings : [{}]).map(binding => {
    const parentScale = resolvedScales[binding.scale];
    if (Number.isFinite(parentScale?.bandwidth) && parentScale.bandwidth > 0) return parentScale.bandwidth;
    if (parentScale?.type === "point" && Number.isFinite(parentScale.step)) return Math.abs(parentScale.step);
    return undefined;
  });
}

export function resolveOffsetScalePolicy({
  scale,
  consumers,
  resolvedScales,
  markConfigs,
  id,
  channel
}) {
  const parentChannel = channel === "xOffset" ? "x" : "y";
  const slots = consumers.flatMap(consumer =>
    resolveParentSlot(consumer, resolvedScales, parentChannel)
  );
  if (
    slots.some(value => !Number.isFinite(value) || value <= 0) ||
    new Set(slots).size !== 1
  ) {
    throw new Error(
      `${channel} scale "${id}" requires one shared resolved ${parentChannel} categorical slot.`
    );
  }
  return {
    parentBandwidth: slots[0],
    ...resolveRequestedOffsetPolicy({
      scale,
      consumers,
      markConfigs,
      id,
      channel
    })
  };
}

/**
 * Resolve the requested offset policy independently from its parent slot.
 * Semantic scale fields are canonical. Consistent legacy mark-owned padding is
 * retained as a fallback until the next successful scale/encoding edit migrates
 * it into the semantic scale.
 */
export function resolveRequestedOffsetPolicy({
  scale,
  consumers = [],
  markConfigs = {},
  id = scale?.id ?? channel,
  channel = "xOffset"
}) {
  const semanticPatch = scale === undefined
    ? {}
    : Object.fromEntries(
        ["padding", "paddingInner", "paddingOuter", "align"]
          .filter(property => Object.hasOwn(scale, property))
          .map(property => [property, scale[property]])
      );
  if (
    Object.hasOwn(semanticPatch, "padding") ||
    ["paddingInner", "paddingOuter", "align"].every(
      property => Object.hasOwn(semanticPatch, property)
    )
  ) {
    return normalizeOffsetScalePolicy(semanticPatch, undefined, channel);
  }
  const legacyPolicies = consumers.map(consumer => normalizeOffsetScalePolicy(
    markConfigs[consumer.layer.id]?.[channel],
    undefined,
    channel
  ));
  const signatures = new Set(
    legacyPolicies.map(policy => JSON.stringify(policy))
  );
  if (signatures.size > 1) {
    throw new Error(
      `${channel} scale "${id}" requires one shared padding policy.`
    );
  }
  const legacy = legacyPolicies[0] ?? normalizeOffsetScalePolicy(
    {}, undefined, channel
  );
  if (scale === undefined) return legacy;
  return normalizeOffsetScalePolicy(semanticPatch, legacy, channel);
}
