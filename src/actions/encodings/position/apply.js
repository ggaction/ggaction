import { normalizePlotAnchor } from "../../../grammar/plotPosition.js";
import { applyTemporalUnit } from "../temporal.js";

export function applyPlotAnchor(program, id, value) {
  return program.editSemantic({ property: `layer[${id}].derivedBindings.plotAnchor`, value: normalizePlotAnchor(value) });
}

export function clearPlotPositionChannel(program, layer, channel) {
  const axis = channel === "x2" ? "x" : channel === "y2" ? "y" : channel;
  let next = program;
  for (const kind of ["plotSnapshot", "plotAnchor"]) {
    const position = layer.derivedBindings?.[kind];
    if (position?.[axis] === undefined) continue;
    const { [axis]: removed, ...rest } = position;
    void removed;
    next = next.editSemantic({ property: `layer[${layer.id}].derivedBindings.${kind}`,
      ...(Object.keys(rest).length ? { value: rest } : { remove: true }) });
  }
  return next;
}

function replaceAlternateBinding(program, target, channel, previous, usesField) {
  if (previous === undefined) return program;
  const alternate = usesField ? "datum" : "field";
  return Object.hasOwn(previous, alternate)
    ? program.editSemantic({
        property: `layer[${target}].encoding.${channel}.${alternate}`,
        remove: true
      })
    : program;
}

function reconcileInheritedRulePosition(program, {
  target,
  channel,
  layer,
  hasField
}) {
  const config = program.markConfigs[target] ?? {};
  const inherited = config.inheritedPosition;
  if (layer.mark.type !== "rule" || inherited === undefined) return program;

  let channels = inherited.channels.filter(candidate => candidate !== channel);
  let next = program;
  if (
    !hasField &&
    ["x", "y"].includes(channel) &&
    layer.encoding?.x2 === undefined &&
    layer.encoding?.y2 === undefined
  ) {
    const opposite = channel === "x" ? "y" : "x";
    if (channels.includes(opposite) && layer.encoding?.[opposite] !== undefined) {
      next = next.editSemantic({
        property: `layer[${target}].encoding.${opposite}`,
        remove: true
      });
      channels = channels.filter(candidate => candidate !== opposite);
    }
  }

  const { inheritedPosition, ...rest } = config;
  void inheritedPosition;
  return next._withMarkConfig(target, channels.length === 0
    ? rest
    : {
        ...rest,
        inheritedPosition: { ...inherited, channels }
      });
}

function applyBin(program, target, channel, previous, bin) {
  if (bin === undefined) return program;
  const [mode] = Object.keys(bin);
  let next = program;
  for (const previousMode of Object.keys(previous?.bin ?? {})) {
    if (previousMode === mode) continue;
    next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.bin.${previousMode}`,
      remove: true
    });
  }
  return next.editSemantic({
    property: `layer[${target}].encoding.${channel}.bin.${mode}`,
    value: bin[mode]
  });
}

function applyPositionWeight(
  program,
  target,
  channel,
  previous,
  bin,
  aggregate,
  weight
) {
  // A binned position (x or y) carries the weight of the rows it bins.
  const histogram = bin !== undefined;
  const arcSum = channel === "theta" && aggregate === "sum";
  if (!histogram && !arcSum) {
    return previous?.weight === undefined
      ? program
      : program.editSemantic({
          property: `layer[${target}].encoding.${channel}.weight`,
          remove: true
        });
  }
  if (weight === undefined) {
    return previous?.weight === undefined
      ? program
      : program.editSemantic({
          property: `layer[${target}].encoding.${channel}.weight`,
          remove: true
        });
  }
  return program.editSemantic({
    property: `layer[${target}].encoding.${channel}.weight`,
    value: weight
  });
}

function removeStaleArcThetaAggregate(
  program,
  target,
  channel,
  previous,
  fieldType,
  aggregate
) {
  if (
    channel !== "theta" ||
    fieldType !== "quantitative" ||
    aggregate !== undefined ||
    previous?.aggregate === undefined
  ) {
    return program;
  }
  return program.editSemantic({
    property: `layer[${target}].encoding.theta.aggregate`,
    remove: true
  });
}

function removeMeasuredRadiusAggregate(
  program,
  target,
  channel,
  previous,
  clearRadialMapping
) {
  if (
    channel !== "radius" ||
    !clearRadialMapping ||
    previous?.aggregate === undefined
  ) {
    return program;
  }
  return program.editSemantic({
    property: `layer[${target}].encoding.radius.aggregate`,
    remove: true
  });
}

export function applyPositionSemantics(program, {
  target,
  channel,
  layer,
  previous,
  field,
  datum,
  hasField,
  fieldType,
  temporalUnit,
  bin,
  aggregate,
  stack,
  weight,
  clearRadialMapping
}) {
  let next = reconcileInheritedRulePosition(clearPlotPositionChannel(program, layer, channel), {
    target,
    channel,
    layer,
    hasField
  });
  next = replaceAlternateBinding(
    next,
    target,
    channel,
    previous,
    hasField
  );
  if (hasField || datum !== undefined) {
    next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.${hasField ? "field" : "datum"}`,
      value: hasField ? field : datum
    });
  }
  next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.fieldType`,
      value: fieldType
    });

  next = applyTemporalUnit(next, target, channel, temporalUnit, previous);
  next = applyBin(next, target, channel, previous, bin);
  for (const [property, value] of Object.entries({ aggregate, stack })) {
    if (value === undefined) continue;
    next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.${property}`,
      value
    });
  }
  next = removeStaleArcThetaAggregate(
    next,
    target,
    channel,
    previous,
    fieldType,
    aggregate
  );
  next = removeMeasuredRadiusAggregate(
    next,
    target,
    channel,
    previous,
    clearRadialMapping
  );
  return applyPositionWeight(
    next,
    target,
    channel,
    previous,
    bin,
    aggregate,
    weight
  );
}
