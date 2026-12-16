import { assertProgramSingleY } from "../../materialization/frameState.js";
import { annotateError } from "../../core/diagnostics.js";
import { ownedChildren, plotOwner } from "../../selectors/markOwners.js";
import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { DEFAULT_TICK_COUNT } from "../guides/tickValues.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { typedPosition } from "./fieldTypes.js";
import { fieldTypeOf, fieldTypeRefused } from "../charts/fieldFit.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { resolvePositionScaleDefinition } from "../scales/definitions.js";

const POSITION_CHANNELS = Object.freeze(["x", "y", "x2", "y2"]);

// Validate the final native position handoff before data revision or removal.
// The projection updates only frame-relevant bindings; it is never materialized.
export function assertDistributionFrame(program, owner, candidate, additional = []) {
  const owned = new Set(), pending = [owner.id, ...additional];
  while (pending.length) {
    const id = pending.pop();
    if (owned.has(id)) continue;
    owned.add(id);
    for (const child of ownedChildren(program, id)) if (!owned.has(child)) pending.push(child);
  }
  const layers = program.semanticSpec.layers.map(layer => {
    if (!owned.has(layer.id)) return layer;
    const encoding = { ...layer.encoding };
    for (const channel of ["x", "y", "x2", "y2"]) {
      if (encoding[channel] === undefined) continue;
      const axis = channel[0];
      encoding[channel] = { ...encoding[channel], fieldType: candidate[axis].fieldType, scale: candidate[axis].scale };
    }
    return { ...layer, encoding };
  });
  const axis = Object.fromEntries(Object.entries(program.semanticSpec.guides.axis ?? {}).map(([id, guide]) => {
    const channel = guide.channel ?? id;
    return [id, ["x", "y"].includes(channel) && guide.scale === candidate.previous[channel].scale
      ? { ...guide, scale: candidate[channel].scale } : guide];
  }));
  assertProgramSingleY({ ...program, guideConfigs: program.guideConfigs,
    semanticSpec: { ...program.semanticSpec, layers, guides: { ...program.semanticSpec.guides, axis } } }, { allowIncomplete: true });
}

export function currentDistributionPositions(owner, current) {
  const vertical = current.orientation === "vertical";
  const categoryEncoding = owner.encoding[vertical ? "x" : "y"];
  const measureEncoding = owner.encoding[vertical ? "y" : "x"];
  const category = {
    field: current.category,
    fieldType: current.categoryType ?? categoryEncoding.fieldType,
    scale: categoryEncoding.scale
  };
  const measure = {
    field: current.measure,
    fieldType: "quantitative",
    scale: measureEncoding.scale
  };
  return {
    x: vertical ? category : measure,
    y: vertical ? measure : category,
    categoryScale: category.scale,
    measureScale: measure.scale
  };
}

export function resolveDistributionScalePlan(program, {
  channel,
  fieldType,
  requested,
  fallback,
  defaults
}) {
  const options = requested === undefined
    ? { id: fallback }
    : typeof requested === "string"
      ? { id: requested }
      : { ...requested, id: requested.id ?? fallback };
  const existing = findSemanticScale(program, options.id);
  return {
    id: options.id,
    definition: resolvePositionScaleDefinition(
      program,
      channel,
      fieldType,
      options,
      defaults
    ),
    create: existing === undefined,
    edit: existing !== undefined && typeof requested === "object" &&
      Object.keys(requested).some(key => key !== "id")
      ? options
      : undefined
  };
}

export function resolveDistributionRoles(program, owner, current, args, {
  operation,
  resolvePosition,
  normalize,
  quantitativeDefaults,
  defaultFieldType = false
}) {
  const previous = currentDistributionPositions(owner, current);
  // The rows a role is read from are the plot's source, not the summary its
  // marks draw: a field named for a role lives where the plot was made from.
  const rows = findDataset(program, args.data ?? current.source ?? owner.data);
  const position = channel => {
    let value = Object.hasOwn(args, channel)
      ? resolvePosition(args[channel], channel, operation)
      : previous[channel];
    if (typeof value?.field !== "string" || value.field.length === 0) {
      throw new TypeError(`${operation} ${channel} field must be a non-empty string.`);
    }
    // A restated field takes the type its values have in the data the plot
    // will read; a type is assumed only where no value can be read.
    if (Object.hasOwn(args, channel)) value = typedPosition(rows, value, `${operation} ${channel}`);
    if (defaultFieldType) {
      value = { fieldType: value.fieldType ?? "quantitative", ...value };
    }
    return value;
  };
  const positions = normalize(position("x"), position("y"));
  if (positions.orientation === undefined) {
    // A restated position whose field is of another type than the one it
    // replaced is that mistake (charts/fieldFit.js).
    for (const channel of ["x", "y"].filter(key => Object.hasOwn(args, key))) {
      const before = previous[channel], now = position(channel);
      if (now.field === before?.field || now.fieldType === undefined) continue;
      const discrete = type => ["nominal", "ordinal"].includes(type);
      if (discrete(now.fieldType) === discrete(before.fieldType)) continue;
      const values = rows?.values;
      throw fieldTypeRefused({ operation, target: plotOwner(program, owner.id), key: channel, field: now.field,
        holds: fieldTypeOf(values, now.field), reads: fieldTypeOf(values, before.field) ?? before.fieldType, rows: values,
        fallback: before.field });
    }
    throw annotateError(new Error(
      `${operation} requires one categorical axis and one quantitative axis.`
    ), { code: "invalid-value", candidates: ["x", "y"] });
  }
  const vertical = positions.orientation === "vertical";
  const plan = channel => resolveDistributionScalePlan(program, {
    channel,
    fieldType: positions[channel].fieldType,
    requested: positions[channel].scale,
    fallback: previous[vertical === (channel === "x")
      ? "categoryScale"
      : "measureScale"],
    defaults: ["ordinal", "nominal"].includes(positions[channel].fieldType)
      ? { discreteType: "band" }
      : quantitativeDefaults
  });
  const xScale = plan("x");
  const yScale = plan("y");
  const candidate = {
    orientation: positions.orientation,
    x: { ...positions.x, scale: xScale.id },
    y: { ...positions.y, scale: yScale.id },
    xScale,
    yScale,
    category: vertical ? positions.x.field : positions.y.field,
    categoryType: vertical ? positions.x.fieldType : positions.y.fieldType,
    measure: vertical ? positions.y.field : positions.x.field,
    previous
  };
  assertDistributionFrame(program, owner, candidate);
  return candidate;
}

function setCartesianProperties(program, id, channel, properties) {
  for (const [property, value] of Object.entries(properties)) {
    program = program.editSemantic({
      property: `layer[${id}].encoding.${channel}.${property}`,
      value
    });
  }
  return program;
}

export function setCartesianPosition(program, id, channel, {
  field,
  fieldType,
  scale,
  title
}) {
  return setCartesianProperties(program, id, channel, {
    field,
    fieldType,
    scale,
    ...(title === undefined ? {} : { title })
  });
}

export function setCartesianRange(
  program,
  id,
  channel,
  lower,
  upper,
  scale,
  title
) {
  program = setCartesianPosition(program, id, channel, {
    field: lower,
    fieldType: "quantitative",
    scale,
    title
  });
  return setCartesianProperties(program, id, `${channel}2`, {
    field: upper,
    fieldType: "quantitative",
    scale
  });
}

export function updateDistributionPositions(
  program,
  owner,
  current,
  candidate,
  { owned, lower, upper, title, update }
) {
  assertDistributionScaleHandoff(program, {
    owned,
    oldXScale: candidate.previous.x.scale,
    oldYScale: candidate.previous.y.scale,
    newXScale: candidate.xScale.id,
    newYScale: candidate.yScale.id
  });
  let next = program;
  for (const id of owned) next = clearCartesianPositions(next, id);
  for (const scale of [candidate.xScale, candidate.yScale]) {
    if (scale.create) next = next.createScale(scale.definition);
  }
  const vertical = candidate.orientation === "vertical";
  const axes = {
    category: vertical ? candidate.x : candidate.y,
    measure: vertical ? candidate.y : candidate.x,
    categoryChannel: vertical ? "x" : "y",
    measureChannel: vertical ? "y" : "x"
  };
  next = setCartesianPosition(next, owner.id, axes.categoryChannel, {
    field: candidate.category,
    fieldType: candidate.categoryType,
    scale: axes.category.scale
  });
  next = setCartesianRange(
    next, owner.id, axes.measureChannel, lower, upper, axes.measure.scale, title
  );
  next = update(next, axes);
  for (const id of new Set([candidate.xScale.id, candidate.yScale.id])) {
    next = next.rematerializeScale({ id, marks: false, guides: false });
  }
  next = rebindDistributionGuides(next, {
    oldXScale: candidate.previous.x.scale,
    oldYScale: candidate.previous.y.scale,
    newXScale: candidate.xScale.id,
    newYScale: candidate.yScale.id,
    oldXTitle: candidate.previous.x.field,
    oldYTitle: candidate.previous.y.field,
    newXTitle: candidate.x.field,
    newYTitle: candidate.y.field,
    oldMeasureChannel: current.orientation === "vertical" ? "y" : "x",
    newMeasureChannel: axes.measureChannel
  });
  for (const scale of [candidate.xScale, candidate.yScale]) {
    if (scale.edit !== undefined) next = next.editScale(scale.edit);
  }
  return next;
}

function axisMethods(channel) {
  const prefix = channel === "x" ? "X" : "Y";
  return {
    ticks: `edit${prefix}AxisTicks`,
    labels: `edit${prefix}AxisLabels`,
    title: `edit${prefix}AxisTitle`
  };
}

function isDiscretePosition(scale) {
  return ["ordinal", "band", "point"].includes(scale?.type);
}

function normalizeTickConfig(config, scale) {
  if (config === undefined) return undefined;
  if (isDiscretePosition(scale)) {
    if (config.mode === "count" || config.inferredValues === true) {
      const next = {
        ...config,
        mode: "values",
        values: scale.domain,
        inferredValues: true
      };
      delete next.count;
      return next;
    }
    return config;
  }
  if (config.mode === "values" && config.inferredValues === true) {
    const next = {
      ...config,
      mode: "count",
      count: DEFAULT_TICK_COUNT,
      inferredValues: true
    };
    delete next.values;
    return next;
  }
  return config;
}

function outsideConsumer(program, owned, channel, scale) {
  return program.semanticSpec.layers.some(layer =>
    !owned.has(layer.id) && layer.encoding?.[channel]?.scale === scale
  );
}

export function assertDistributionScaleHandoff(program, {
  owned,
  oldXScale,
  oldYScale,
  newXScale,
  newYScale
}) {
  const ids = new Set(owned);
  for (const [channel, previous, next] of [
    ["x", oldXScale, newXScale],
    ["y", oldYScale, newYScale]
  ]) {
    if (
      previous !== next &&
      outsideConsumer(program, ids, channel, previous)
    ) {
      throw new Error(
        `Cannot hand off ${channel} scale "${previous}" while unrelated consumers remain.`
      );
    }
  }
}

export function clearCartesianPositions(program, id) {
  const layer = findLayer(program, id);
  if (layer === undefined) return program;
  let next = program;
  for (const channel of POSITION_CHANNELS) {
    if (layer.encoding?.[channel] === undefined) continue;
    next = next.editSemantic({
      property: `layer[${id}].encoding.${channel}`,
      remove: true
    });
  }
  return next;
}

function rebindAxis(program, channel, options) {
  return cartesianAxisOwners(program).filter(owner => owner.channel === channel)
    .reduce((next, owner) => rebindAxisOwner(next, channel, owner.id, options), program);
}

function rebindAxisOwner(program, channel, axisId, {
  previousScale,
  nextScale,
  previousTitle,
  nextTitle
}) {
  const semantic = program.semanticSpec.guides.axis?.[axisId];
  if (semantic?.scale !== previousScale) return program;
  let next = program.editSemantic({
    property: `guide.axis.${axisId}.scale`,
    value: nextScale
  });
  if (semantic.title === previousTitle) {
    next = next.editSemantic({
      property: `guide.axis.${axisId}.title`,
      value: nextTitle
    });
  }
  const scale = next.resolvedScales[nextScale];
  const previousTicks = next.guideConfigs.axis?.[axisId]?.ticks;
  const ticks = normalizeTickConfig(
    previousTitle !== nextTitle && previousTicks?.mode === "values"
      ? { ...previousTicks, inferredValues: true } : previousTicks,
    scale
  );
  if (ticks !== undefined) {
    next = next._withGuideConfig(axisId, "ticks", {
      ...ticks,
      scale: nextScale
    });
  }
  const labels = next.guideConfigs.axis?.[axisId]?.labels;
  if (labels !== undefined) {
    // An axis may show labels without ticks: the labels then keep their own sample.
    const tickConfig = next.guideConfigs.axis[axisId].ticks ?? normalizeTickConfig(
      previousTitle !== nextTitle && labels.mode === "values" ? { ...labels, inferredValues: true } : labels,
      scale
    );
    next = next._withGuideConfig(axisId, "labels", {
      ...labels,
      scale: nextScale,
      mode: tickConfig.mode,
      inferredValues: tickConfig.inferredValues,
      ...(tickConfig.mode === "values"
        ? { values: tickConfig.values }
        : { count: tickConfig.count })
    });
    if (tickConfig.mode === "values") {
      const config = next.guideConfigs.axis[axisId].labels;
      if (Object.hasOwn(config, "count")) {
        const { count: _count, ...withoutCount } = config;
        next = next._withGuideConfig(axisId, "labels", withoutCount);
      }
    } else {
      const config = next.guideConfigs.axis[axisId].labels;
      if (Object.hasOwn(config, "values")) {
        const { values: _values, ...withoutValues } = config;
        next = next._withGuideConfig(axisId, "labels", withoutValues);
      }
    }
  }
  const title = next.guideConfigs.axis?.[axisId]?.title;
  if (title !== undefined) {
    next = next._withGuideConfig(axisId, "title", {
      ...title,
      scale: nextScale
    });
  }
  const methods = axisMethods(channel);
  if (ticks !== undefined) next = next[methods.ticks](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
  if (labels !== undefined) next = next[methods.labels](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
  if (title !== undefined) next = next[methods.title](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
  return next;
}

function gridDirection(channel) {
  return channel === "x" ? "vertical" : "horizontal";
}

function rebindGrid(program, {
  previousMeasureChannel,
  nextMeasureChannel,
  previousScale,
  nextScale
}) {
  const previousDirection = gridDirection(previousMeasureChannel);
  const nextDirection = gridDirection(nextMeasureChannel);
  const stored = program.guideConfigs.grid?.[previousDirection];
  const semantic = program.semanticSpec.guides.grid?.[previousDirection];
  if (stored === undefined || semantic?.scale !== previousScale) return program;
  if (previousDirection === nextDirection) {
    return program
      .editSemantic({
        property: `guide.grid.${previousDirection}.scale`,
        value: nextScale
      })
      ._withGridConfig(previousDirection, {
        ...stored,
        scale: nextScale
      })[`rematerialize${previousDirection === "horizontal" ? "Horizontal" : "Vertical"}Grid`]();
  }
  if (program.semanticSpec.guides.grid?.[nextDirection] !== undefined) {
    throw new Error(
      `Cannot hand off the ${previousDirection} grid because a ${nextDirection} grid already exists.`
    );
  }
  const options = {
    scale: nextScale,
    coordinate: stored.coordinate,
    color: stored.color,
    lineWidth: stored.lineWidth,
    strokeDash: stored.strokeDash,
    ...(stored.inferredValues === true
      ? {}
      : stored.mode === "values"
        ? { values: stored.values }
        : { count: stored.count })
  };
  return program
    .removeGrid({ [previousDirection]: true })
    [`create${nextDirection === "horizontal" ? "Horizontal" : "Vertical"}Grid`](options);
}

export function rebindDistributionGuides(program, {
  oldXScale,
  oldYScale,
  newXScale,
  newYScale,
  oldXTitle,
  oldYTitle,
  newXTitle,
  newYTitle,
  oldMeasureChannel,
  newMeasureChannel
}) {
  let next = rebindAxis(program, "x", {
    previousScale: oldXScale,
    nextScale: newXScale,
    previousTitle: oldXTitle,
    nextTitle: newXTitle
  });
  next = rebindAxis(next, "y", {
    previousScale: oldYScale,
    nextScale: newYScale,
    previousTitle: oldYTitle,
    nextTitle: newYTitle
  });
  return rebindGrid(next, {
    previousMeasureChannel: oldMeasureChannel,
    nextMeasureChannel: newMeasureChannel,
    previousScale: oldMeasureChannel === "x" ? oldXScale : oldYScale,
    nextScale: newMeasureChannel === "x" ? newXScale : newYScale
  });
}
