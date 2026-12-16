import { statisticalReferencePositions } from "../../../grammar/statisticalReference.js";
import { unavailableField, annotateError, offerAlternatives } from "../../../core/diagnostics.js";
import { findLayer } from "../../../selectors/layers.js";
import { statedFieldType } from "./statedType.js";
import { validatePositionSource } from "../../../grammar/positionPolicies/source.js";
import { assertProgramSingleY } from "../../../materialization/frameState.js";
import { positionBindings } from "../../../core/encodingBindings.js";
import { conditionalPositionTemplate } from "../../../core/encodingBindings.js";
import { isSourceOwnedText } from "../../../grammar/text.js";
import { binnedPositionChannel, crossPositionChannel } from "../../../grammar/binnedPosition.js";
import { findSemanticScale } from "../../../selectors/scales.js";
import { findDataset } from "../../../selectors/datasets.js";
import { readAreaEndpoint, normalizeAreaBound } from "../../../grammar/areaEndpoints.js";
import { readLinePosition } from "../../../grammar/lineMissing.js";
import { validateUserId } from "../../../core/identifiers.js";
import { getPositionCoordinateDefaults } from "../../../grammar/coordinates.js";
import {
  inferFieldTypeOfValues,
  isNominalValue,
  readNominalField,
  readQuantitativeField,
  readScaleField,
  readTemporalField,
  resolveTemporalUnit,
  validateFieldType,
  validatePositionChannel
} from "../../../grammar/scales/index.js";
import { applyRequestedItemMissingPolicy } from
  "../../../grammar/itemMissing.js";
import { resolvePositionScaleDefinition, resolvePositionScaleId } from "../../scales/definitions.js";
import { findCoordinate } from "../../../selectors/coordinates.js";
import { framePositionScale } from "./frameScale.js";
import {
  resolveReassignmentScaleOptions,
  resolveTarget,
  validateOptions
} from "../shared.js";
import {
  isAggregate,
  validateAggregateFieldType,
  validateAggregateFieldValues,
} from "../../../grammar/aggregate.js";
import { normalizePositionDatum } from "../../../grammar/positionDatum.js";
import {
  readArcThetaValues,
  readArcThetaWeights
} from "../../../grammar/arcs.js";
import { resolveMarkPositionPolicy } from "../../../materialization/positionPolicy.js";
import {
  getPositionChannelDefinition,
  positionChannelsForFamily
} from "../../../core/vocabulary.js";

const POSITION_ENCODING_OPTIONS = Object.freeze([
  "field", "datum", "target", "fieldType", "scale", "coordinate",
  "aggregate", "bin", "stack", "weight", "temporalUnit", "mapping"
]);

// Admission reads the final semantic assignment, including the guide move and
// removal of detached plot intent, before any wrapped child can expose it.
export function isPositionEncodingEntry(program) {
  return program.actionStack.length === 1 && ["encodeX", "encodeY"].includes(program.trace.children.at(-1)?.op);
}

export function assertPositionEncodingFrame(program, channel, plans) {
  if (!["x", "y"].includes(channel)) return;
  // Aggregate authors may deliberately assign a temporary scale before storing
  // normalized plot intent. Their final candidate has its own admission guard.
  if (!isPositionEncodingEntry(program)) return;
  assertProgramSingleY(previewPositionEncodingFrame(program, channel, plans), { allowIncomplete: true });
}

// Pure proposal shared by direct encoders and the facade which owns a complete
// pair. A facade validates the pair once, before creating its first mark.
export function previewPositionEncodingFrame(program, channel, plans, { previousLayer } = {}) {
  const { layer, coordinate } = plans[0];
  if (plans.some(plan => plan.coordinate.id !== coordinate.id || plan.coordinate.type !== coordinate.type)) {
    throw new Error("Conditional positions must share one coordinate.");
  }
  const encoding = { ...layer.encoding };
  const conditionals = { ...layer.conditionals };
  const derivedBindings = { ...layer.derivedBindings };
  for (const kind of ["plotSnapshot", "plotAnchor"]) {
    if (derivedBindings[kind]?.[channel] === undefined) continue;
    const { [channel]: removed, ...rest } = derivedBindings[kind];
    void removed;
    if (Object.keys(rest).length) derivedBindings[kind] = rest;
    else delete derivedBindings[kind];
  }
  const values = plans.map(plan => ({ ...(plan.hasField ? { field: plan.field } : { datum: plan.datum }),
    fieldType: plan.fieldType, scale: plan.scale.id,
    ...Object.fromEntries(["aggregate", "bin", "stack", "weight", "temporalUnit"].filter(key =>
      plan[key] !== undefined).map(key => [key, plan[key]])) }));
  if (plans.length === 1) {
    encoding[channel] = values[0];
    delete conditionals[channel];
  } else {
    delete encoding[channel];
    // The frame policy examines every binding, independently of predicate values.
    conditionals[channel] = { conditions: values.slice(0, -1).map(value => ({ value })), otherwise: values.at(-1) };
  }
  const updated = { ...layer, encoding, conditionals, derivedBindings, coordinate: coordinate.id };
  const oldScales = new Set(positionBindings(previousLayer ?? layer, channel).map(value => value.scale));
  const nextScales = new Set(values.map(value => value.scale));
  const axis = Object.fromEntries(Object.entries(program.semanticSpec.guides.axis ?? {}).map(([id, guide]) =>
    [id, (guide.channel ?? id) === channel && oldScales.has(guide.scale) && nextScales.size === 1
      ? { ...guide, scale: values[0].scale } : guide]));
  const scales = new Map(program.semanticSpec.scales.map(scale => [scale.id, scale]));
  for (const plan of plans) scales.set(plan.scale.id, plan.scale);
  return { ...program, markConfigs: program.markConfigs, guideConfigs: program.guideConfigs, semanticSpec: { ...program.semanticSpec,
    layers: program.semanticSpec.layers.map(value => {
      if (value.id === layer.id) return updated;
      const reference = program.markConfigs[value.id]?.statisticalReference;
      if (reference?.source !== layer.id) return value;
      const positions = statisticalReferencePositions(updated, reference);
      const nextEncoding = { ...value.encoding };
      for (const axis of ["x", "y", "x2", "y2"]) {
        if (!Object.hasOwn(positions, axis)) delete nextEncoding[axis];
        else {
          const { datum: ignored, ...retained } = nextEncoding[axis] ?? {};
          void ignored;
          nextEncoding[axis] = { ...retained, ...positions[axis] };
        }
      }
      return { ...value, coordinate: updated.coordinate, encoding: nextEncoding };
    }),
    coordinates: findCoordinate(program, coordinate.id) === undefined
      ? [...program.semanticSpec.coordinates, coordinate] : program.semanticSpec.coordinates,
    scales: [...scales.values()], guides: { ...program.semanticSpec.guides, axis }
  } };
}

// Resolve an aggregate's complete ordered position proposal before its first
// child. The source dataset is real; ranged endpoints retain their shared scale.
export function previewPositionSequence(program, layer, dataset, positions, { coordinate, plotAnchor } = {}) {
  let candidate = { ...program, markConfigs: program.markConfigs, guideConfigs: program.guideConfigs,
    semanticSpec: { ...program.semanticSpec, layers: findLayer(program, layer.id) !== undefined
      ? program.semanticSpec.layers.map(value => value.id === layer.id ? layer : value)
      : [...program.semanticSpec.layers, layer] } };
  for (const [channel, options] of positions) {
    const current = findLayer(candidate, layer.id);
    const ranged = Object.hasOwn(options, "lower");
    const { lower, upper, ...rest } = options;
    const primary = ranged ? { ...rest, ...normalizeAreaBound(lower) } : options;
    const plan = resolveLayerPositionEncoding(candidate, channel,
      { ...primary, target: layer.id, ...(coordinate === undefined ? {} : { coordinate }) },
      `encode${channel.toUpperCase()}`, current, dataset);
    candidate = previewPositionEncodingFrame(candidate, channel, [plan]);
    if (ranged) {
      const secondary = { ...normalizeAreaBound(upper), fieldType: plan.fieldType, scale: plan.scale.id };
      candidate = { ...candidate, semanticSpec: { ...candidate.semanticSpec,
        layers: candidate.semanticSpec.layers.map(value => value.id === layer.id
          ? { ...value, encoding: { ...value.encoding, [`${channel}2`]: secondary } } : value) } };
    }
  }
  if (plotAnchor !== undefined) candidate = { ...candidate, semanticSpec: { ...candidate.semanticSpec,
    layers: candidate.semanticSpec.layers.map(value => value.id === layer.id
      ? { ...value, derivedBindings: { ...value.derivedBindings, plotAnchor } } : value) } };
  return candidate;
}

// Native statistical owners provide final field/type/scale bindings before
// their derived data exists. This frame view does not evaluate data or graphics.
// Bulk assignment needs the final resource identities before its existing
// deferred materialization draft runs. The request owner is also used by the
// ordinary resolver; values/domains remain validated by that ordinary path.
export function previewPositionIdentityFrame(program, layer, channel, payloads, options) {
  const dataset = findDataset(program, layer.data);
  const plans = payloads.map(payload => {
    const args = statePositionRequest(layer, channel, payload, dataset,
      { authored: statedFieldType(program, layer, channel) });
    const requested = resolvePositionScaleRequest(layer, channel, args, program,
      args.fieldType ?? layer.encoding?.[channel]?.fieldType ?? "quantitative");
    const id = resolvePositionScaleId(channel, requested);
    return { layer, coordinate: resolvePositionCoordinate(program, channel, layer, args.coordinate),
      scale: { ...findSemanticScale(program, id), id }, hasField: Object.hasOwn(args, "field"),
      field: args.field, datum: args.datum, fieldType: args.fieldType ?? layer.encoding?.[channel]?.fieldType ?? "quantitative" };
  });
  return previewPositionEncodingFrame(program, channel, plans, options);
}

// A position that names no scale keeps the one it has, else reads the one its
// frame already uses; only an empty frame gives it a scale of its own.
function resolvePositionScaleRequest(layer, channel, args, program, fieldType) {
  const requested = resolveReassignmentScaleOptions(layer.encoding?.[channel], Object.hasOwn(args, "scale") ? args.scale : {});
  if (program === undefined || requested === null || typeof requested !== "object" || requested.id !== undefined) return requested;
  const coordinate = layer.coordinate ?? args.coordinate ??
    (program.semanticSpec.coordinates.filter(value => value.type === "cartesian").length === 1
      ? program.semanticSpec.coordinates.filter(value => value.type === "cartesian")[0].id : undefined);
  const id = framePositionScale(program, coordinate, channel, layer.id, fieldType);
  return id === undefined ? requested : { ...requested, id };
}

export function previewNativePositionFrame(program, layer, requestedCoordinate, bindings) {
  const coordinate = resolvePositionCoordinate(program, "y", layer, requestedCoordinate);
  const encoding = { ...layer.encoding };
  for (const [channel, value] of Object.entries(bindings)) {
    const { scale, coordinate: ignored, ...binding } = value;
    void ignored;
    const position = channel.endsWith("2") ? channel[0] : channel;
    // A binding that names no scale reads the frame's, as an encoding does.
    const shared = scale?.id === undefined
      ? framePositionScale(program, coordinate.id, position, layer.id, binding.fieldType) : undefined;
    encoding[channel] = { ...binding, scale: shared ?? resolvePositionScaleId(position, scale) };
  }
  const updated = { ...layer, coordinate: coordinate.id, encoding };
  const exists = findLayer(program, layer.id) !== undefined;
  return { ...program, markConfigs: program.markConfigs, guideConfigs: program.guideConfigs,
    semanticSpec: { ...program.semanticSpec,
      layers: exists ? program.semanticSpec.layers.map(value => value.id === layer.id ? updated : value)
        : [...program.semanticSpec.layers, updated],
      coordinates: findCoordinate(program, coordinate.id) === undefined
        ? [...program.semanticSpec.coordinates, coordinate] : program.semanticSpec.coordinates
    } };
}

// Marks that stand on a band: a date names the band it stands on.
const BAND_POSITION_MARKS = Object.freeze(["bar", "rect"]);

function inferDatumFieldType(datum, operation) {
  if (Number.isFinite(datum)) return "quantitative";
  if (isNominalValue(datum)) return "nominal";
  throw new Error(`${operation} datum requires an explicit fieldType.`);
}

function validateCoordinateFamily(layer, channel, operation) {
  const family = getPositionChannelDefinition(channel).family;
  const incompatible = positionChannelsForFamily(
    family === "polar" ? "cartesian" : "polar"
  );
  const existing = incompatible.filter(name => layer.encoding?.[name] !== undefined || layer.conditionals?.[name] !== undefined);
  if (existing.length > 0) {
    // A plot drawn on the other axes is redrawn as a kind that has these.
    throw offerAlternatives(annotateError(new Error(
      `${operation} cannot mix ${channel} with ${existing.join("/")} position encodings on layer "${layer.id}".`
    ), { code: "incompatible-resource", reason: "unsupported-request", target: layer.id }), ["switchMark"]);
  }
}

export function resolvePositionCoordinate(program, channel, layer, requestedId) {
  const defaults = getPositionCoordinateDefaults(channel);
  const existingId = layer.coordinate;
  if (requestedId !== undefined) validateUserId(requestedId, "Coordinate id");
  if (existingId !== undefined && requestedId !== undefined && existingId !== requestedId) {
    throw new Error(`Layer "${layer.id}" already uses coordinate "${existingId}".`);
  }
  const compatible = program.semanticSpec.coordinates.filter(
    coordinate => coordinate.type === defaults.type
  );
  if (
    existingId === undefined &&
    requestedId === undefined &&
    compatible.length > 1
  ) {
    throw new Error(
      `${channel} encoding requires coordinate when multiple ${defaults.type} coordinates are available.`
    );
  }
  const id = existingId ?? requestedId ?? compatible[0]?.id ?? defaults.id;
  const coordinate = findCoordinate(program, id);
  if (coordinate !== undefined && coordinate.type !== defaults.type) {
    throw new Error(
      `${channel} encoding requires a ${defaults.type} coordinate, but "${id}" is ${coordinate.type}.`
    );
  }
  return { id, type: defaults.type };
}

// A position request is read against what the mark already says and against
// its data, never against how the chart happened to be built. Options said
// alone keep the encoded field or datum with its type, and an unstated type
// that would read numbers is the type of a field that holds none.
// The binned encoding a bar position measures, when `channel` is the cross
// position of a bar binned along the other one.
function binnedBarMeasure(layer, channel) {
  const binned = layer.mark.type === "bar" ? binnedPositionChannel(layer) : undefined;
  return binned !== undefined && channel === crossPositionChannel(binned) ? layer.encoding[binned] : undefined;
}

// A bar stands on one position and measures the other. A number field named
// without a type on the position opposite a summary names what the bars
// stand on, so it is read as categories, as the `category` role word reads it: `createBarPlot({ x: "year",
// y: { field, aggregate } })` draws one bar a year, in either order of calls.
function summarizedBarMeasure(encoding) {
  return encoding?.fieldType === "quantitative" && encoding.aggregate !== undefined && encoding.bin === undefined;
}
function barStandingType(layer, channel, inferred) {
  if (inferred !== "quantitative" || layer.mark.type !== "bar") return inferred;
  const cross = crossPositionChannel(channel);
  return cross !== undefined && summarizedBarMeasure(layer.encoding?.[cross]) ? "nominal" : inferred;
}
// The position a summary stated on `channel` makes the bars stand on: one
// that holds a number field nobody typed and nothing summarizes.
function barStandingPosition(program, layer, channel, args) {
  if (layer.mark.type !== "bar" || args.aggregate === undefined || args.aggregate === false ||
      (args.bin !== undefined && args.bin !== false)) return undefined;
  const cross = crossPositionChannel(channel);
  const opposite = cross === undefined ? undefined : layer.encoding?.[cross];
  if (typeof opposite?.field !== "string" || opposite.fieldType !== "quantitative" ||
      opposite.aggregate !== undefined || opposite.bin !== undefined ||
      layer.encoding?.[`${cross}2`] !== undefined || layer.encoding?.[`${channel}2`] !== undefined ||
      program.markConfigs?.[layer.id]?.boxPlot !== undefined || statedFieldType(program, layer, cross)) return undefined;
  return { channel: cross, field: opposite.field, fieldType: "nominal" };
}

export function statePositionRequest(layer, channel, args, dataset, { authored = true } = {}) {
  const previous = layer.encoding?.[channel];
  let stated = args;
  // A count keeps the encoded field wherever the mark needs one to count by:
  // `encodeY({ aggregate: "count" })` after a sum counts the same field, as
  // `editPlot({ aggregate: "count" })` does. It keeps none where the count
  // has a position of its own to follow: a bar binned along the other
  // position counts that position's bins, and an arc's radius counts rows.
  const counts = args.aggregate === "count" && layer.mark.type === "arc" && channel !== "theta" ||
    binnedBarMeasure(layer, channel) !== undefined;
  if (!Object.hasOwn(args, "field") && !Object.hasOwn(args, "datum") && previous !== undefined && !counts) {
    if (previous.field !== undefined) stated = { ...args, field: previous.field };
    else if (Object.hasOwn(previous, "datum")) stated = { ...args, datum: previous.datum };
  }
  if (stated.fieldType !== undefined || typeof stated.field !== "string") return stated;
  if (previous?.field === stated.field && previous.fieldType !== undefined) {
    return { ...stated, fieldType: previous.fieldType };
  }
  // A summary's type describes its output, which the request already implies.
  if (["aggregate", "bin"].some(key => (Object.hasOwn(stated, key) ? stated[key] : previous?.[key]) !== undefined)) return stated;
  // An arc's angle is a measure unless it counts or sums.
  const values = layer.mark.type === "arc" ? undefined : barStandingType(layer, channel,
    inferFieldTypeOfValues(dataset?.values, stated.field, { temporal: !BAND_POSITION_MARKS.includes(layer.mark.type) }));
  if (values === undefined) return stated;
  // A rule has no default type: its field states one or the request must.
  if (layer.mark.type === "rule") return { ...stated, fieldType: values };
  // A type the author stated is kept while it can read the field: numbers
  // read as any type and categories take any text, but text is no measure
  // and only dates lie on a time axis. A type the library inferred for the
  // field before is inferred again for this one (statedType.js).
  if (previous?.fieldType !== undefined && !authored) return { ...stated, fieldType: values };
  const kept = previous?.fieldType ?? "quantitative";
  return values === "quantitative" || kept === values || ["nominal", "ordinal"].includes(kept)
    ? stated : { ...stated, fieldType: values };
}

export function resolvePositionEncoding(program, channel, args, operation) {
  validateOptions(args, POSITION_ENCODING_OPTIONS, operation);
  validatePositionChannel(channel);
  const { dataset: sourceDataset, layer } = resolveTarget(
    program,
    args.target,
    getPositionChannelDefinition(channel).markTypes
  );
  return resolveLayerPositionEncoding(program, channel, args, operation, layer, sourceDataset);
}

// A new facade layer has no graphics yet; it uses exactly the same semantic
// policy and scale resolution as a stored mark, with its real source dataset.
export function resolveLayerPositionEncoding(program, channel, args, operation, layer, sourceDataset) {
  validateOptions(args, POSITION_ENCODING_OPTIONS, operation);
  validatePositionChannel(channel);
  const target = layer.id;
  const previous = layer.encoding?.[channel];
  args = statePositionRequest(layer, channel, args, sourceDataset,
    { authored: statedFieldType(program, layer, channel) });
  if (isSourceOwnedText(layer)) {
    throw new Error(`${operation} cannot replace source-owned Text positions; edit the source, use dx/dy, or create independent Text with data.`);
  }
  if (
    Object.hasOwn(args, "weight") &&
    !(layer.mark.type === "arc" && channel === "theta") &&
    !(layer.mark.type === "bar" && crossPositionChannel(channel) !== undefined &&
      (args.bin !== undefined || previous?.bin !== undefined))
  ) {
      throw new Error(
        `${operation} weight is supported only for arc theta encoding or a binned histogram position.`
      );
  }
  if (Object.hasOwn(args, "mapping") && (layer.mark.type !== "arc" || channel !== "radius")) {
    throw new Error(`${operation} mapping requires Arc radius.`);
  }
  validateCoordinateFamily(layer, channel, operation);
  const clearRadialMapping =
    layer.mark.type === "arc" && channel === "radius" && args.mapping === false;
  const hasField = Object.hasOwn(args, "field");
  const hasDatum = Object.hasOwn(args, "datum");
  validatePositionSource(layer, args, operation);
  const mapping = channel === "radius" && layer.mark.type === "arc"
    ? clearRadialMapping
      ? undefined
      : args.mapping ?? findSemanticScale(program, previous?.scale)?.radialMapping
    : undefined;
  const countRadius = channel === "radius" && layer.mark.type === "arc" &&
    !clearRadialMapping && (args.aggregate ?? previous?.aggregate) === "count";
  const requestedFieldType = args.fieldType ?? previous?.fieldType ?? (
    ["rule", "rect", "text", "point", "tick"].includes(layer.mark.type) && hasDatum
      ? inferDatumFieldType(args.datum, operation)
      : layer.mark.type === "arc" && channel === "theta" &&
          ["count", "sum"].includes(args.aggregate)
        ? "nominal"
        // A field named without a type has the type of its values. A field
        // being summarized or binned is a measure whatever it holds, and an
        // arc's angle is one unless it counts or sums (the rule above).
        : (hasField && typeof args.field === "string" && args.aggregate === undefined && args.bin === undefined &&
            layer.mark.type !== "arc"
            ? barStandingType(layer, channel, inferFieldTypeOfValues(sourceDataset?.values, args.field,
                { temporal: !BAND_POSITION_MARKS.includes(layer.mark.type) }))
            : undefined) ?? "quantitative"
  );
  const fieldType = requestedFieldType === "nominal"
    ? "nominal"
    : validateFieldType(requestedFieldType);
  const binnedMeasure = binnedBarMeasure(layer, channel);
  const field = binnedMeasure !== undefined && args.field === undefined
    ? binnedMeasure.field
    : args.field;
  const dataset = hasField
    ? applyRequestedItemMissingPolicy(layer, sourceDataset, field)
    : applyRequestedItemMissingPolicy(layer, sourceDataset);
  const datum = args.datum;
  const temporalUnit = resolveTemporalUnit({ ...args, ...(hasDatum ? {} : { field }) }, fieldType, previous);
  const usesField = !countRadius && (!["rule", "area", "rect", "text", "point", "tick"].includes(layer.mark.type) || hasField);
  if (usesField && (typeof field !== "string" || field.length === 0)) {
    throw new TypeError(`${operation} field must be a non-empty string.`);
  }
  // A missing field is invalid even before the Bar's measure/category role is known.
  if (layer.mark.type === "bar" && program.markConfigs[target]?.boxPlot === undefined) {
    if (fieldType === "quantitative" && dataset.values.length > 0 &&
      !dataset.values.some(row => Object.hasOwn(row, field))) {
      throw unavailableField(`${operation} field "${field}" does not exist in the dataset.`, dataset.values, field);
    }
    if (fieldType === "quantitative") {
      validateAggregateFieldValues(dataset.values, field, fieldType);
    } else readScaleField(dataset.values, field, fieldType, { temporalUnit });
  }
  const effectiveArgs = { ...args };
  if (clearRadialMapping && args.aggregate === undefined) delete effectiveArgs.mapping;
  else if (mapping !== undefined) effectiveArgs.mapping = mapping;
  const directQuantitativeArcTheta =
    layer.mark.type === "arc" &&
    channel === "theta" &&
    fieldType === "quantitative";
  for (const property of ["aggregate", "bin", "stack"]) {
    if (!Object.hasOwn(effectiveArgs, property) && previous !== undefined &&
      Object.hasOwn(previous, property) &&
      !(directQuantitativeArcTheta && property === "aggregate") &&
      !(clearRadialMapping && property === "aggregate")) {
      effectiveArgs[property] = previous[property];
    }
  }
  // A weight belongs to the sum or the bins it weighs: it stays while they do.
  if (
    !Object.hasOwn(effectiveArgs, "weight") &&
    (effectiveArgs.aggregate === "sum" ||
      (layer.mark.type === "bar" && channel === "x" && effectiveArgs.bin !== undefined && effectiveArgs.bin !== false)) &&
    previous !== undefined &&
    Object.hasOwn(previous, "weight")
  ) {
    effectiveArgs.weight = previous.weight;
  }
  const standing = barStandingPosition(program, layer, channel, effectiveArgs);
  const policyLayer = standing === undefined ? layer : { ...layer, encoding: { ...layer.encoding,
    [standing.channel]: { ...layer.encoding[standing.channel], fieldType: standing.fieldType } } };
  const policy = resolveMarkPositionPolicy({
    program,
    layer: ["line", "area", "bar", "arc"].includes(layer.mark.type) ? conditionalPositionTemplate(policyLayer, ["x", "y", "x2", "y2", "theta", "radius"]) : policyLayer,
    dataset,
    channel,
    args: effectiveArgs,
    fieldType,
    field
  });
  const aggregateOutput = isAggregate(policy.aggregate) && !(
    layer.mark.type === "arc" && channel === "theta"
  );
  const requestedScale = resolvePositionScaleRequest(layer, channel, args, program,
    aggregateOutput ? "quantitative" : fieldType);
  const resolvedScale = resolvePositionScaleDefinition(
    program,
    channel,
    aggregateOutput ? "quantitative" : fieldType,
    requestedScale,
    mapping !== undefined ? { radialMapping: mapping, zero: true, nice: false }
      : layer.mark.type === "bar"
      ? program.markConfigs[target]?.boxPlot !== undefined && fieldType === "quantitative"
        ? { nice: true, zero: false }
        : fieldType === "quantitative"
        ? policy.bin === undefined && policy.stack === undefined
          ? { nice: true }
          : policy.bin !== undefined || policy.stack === null
          ? { nice: true, zero: false }
          : { nice: true, zero: true }
        : fieldType === "temporal"
          ? { nice: true }
          : { discreteType: "band" }
      : layer.mark.type === "line" && channel === "x" && policy.bin !== undefined
        ? { nice: true, zero: false }
      : ["ordinal", "nominal"].includes(fieldType)
        ? {
            discreteType: ["arc", "rect"].includes(layer.mark.type)
              ? "band"
              : "point"
          }
        : {}
  );
  const scale = clearRadialMapping
    ? Object.fromEntries(
        Object.entries(resolvedScale).filter(([property]) => property !== "radialMapping")
      )
    : resolvedScale;
  if (
    layer.mark.type === "bar" &&
    program.markConfigs[target]?.boxPlot === undefined &&
    scale.type === "log" &&
    policy.bin === undefined
  ) {
    throw new Error('Bar scale type "log" does not support zero baselines.');
  }
  if (
    layer.mark.type === "arc" &&
    channel === "theta" &&
    ["ordinal", "nominal"].includes(fieldType) &&
    scale.type !== "band"
  ) {
    throw new Error("Categorical arc theta position requires a band scale.");
  }
  if (Object.hasOwn(scale, "unknown") && layer.mark.type !== "point") {
    throw new Error(
      "Position scale unknown currently requires a row-owned point mark."
    );
  }
  if (layer.mark.type === "line" && layer.mark.missing === "break") {
    readLinePosition(dataset.values, { field, fieldType, temporalUnit });
  } else if (layer.mark.type === "area" && fieldType === "quantitative") {
    readAreaEndpoint(dataset.values, { ...(hasDatum ? { datum } : { field }), fieldType }, layer.mark.missing);
  } else if (["rule", "rect", "text", "point", "tick"].includes(layer.mark.type) && hasDatum) {
    const mark = layer.mark.type[0].toUpperCase() + layer.mark.type.slice(1);
    normalizePositionDatum(datum, fieldType, channel, temporalUnit, mark);
  } else if (countRadius) {
    // Count has no source measure field. Category-grain validation runs once theta exists.
  } else if (aggregateOutput) {
    validateAggregateFieldType(policy.aggregate, fieldType);
    validateAggregateFieldValues(dataset.values, field, fieldType);
  } else if (
    layer.mark.type === "arc" &&
    channel === "theta" &&
    policy.aggregate === "sum"
  ) {
    readArcThetaWeights(dataset.values, policy.weight, layer.id);
  } else if (directQuantitativeArcTheta) {
    readArcThetaValues(dataset.values, field, layer.id);
  } else if (program.markConfigs[target]?.boxPlot !== undefined) {
    for (const [index, row] of dataset.values.entries()) {
      const value = row[field];
      if (value === undefined || value === null || value === "") continue;
      if (fieldType === "quantitative" && !Number.isFinite(value)) {
        throw new TypeError(`Field "${field}" must contain a finite number at row ${index}.`);
      }
    }
  } else if (layer.mark.type === "rect") {
    readScaleField(dataset.values, field, fieldType, { allowUnknown: true, temporalUnit });
  } else if (Object.hasOwn(scale, "unknown")) {
    readScaleField(dataset.values, field, fieldType, { allowUnknown: true, temporalUnit });
  } else if (fieldType === "temporal") readTemporalField(dataset.values, field, temporalUnit);
  else if (["ordinal", "nominal"].includes(fieldType)) {
    readNominalField(dataset.values, field);
  } else readQuantitativeField(dataset.values, field);

  if (mapping !== undefined) {
    const values = countRadius ? dataset.values.map(() => 1) : readQuantitativeField(dataset.values, field);
    if (values.length === 0 || values.some(value => value < 0) || !values.some(value => value > 0)) {
      throw new Error("Measured radius requires non-negative values and a positive aggregate.");
    }
  }
  if (
    ["bar", "rect"].includes(layer.mark.type) &&
    ["ordinal", "nominal"].includes(fieldType) &&
    scale.type === "point"
  ) {
    throw new Error(`Categorical ${layer.mark.type} positions require a band scale.`);
  }
  return {
    target,
    layer,
    previous,
    requestedScale: mapping === undefined ? requestedScale : { ...requestedScale, radialMapping: mapping },
    field,
    datum,
    hasField: usesField,
    fieldType,
    temporalUnit,
    scale,
    coordinate: resolvePositionCoordinate(program, channel, layer, args.coordinate),
    clearRadialMapping,
    ...(standing === undefined ? {} : { standing }),
    ...policy
  };
}
