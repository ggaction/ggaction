import { stepRequired } from "../../../core/diagnostics.js";
import { rebindAlignedAreaPosition } from './areaAlignment.js';
import { compositionChannel, sharedPositionReaders } from '../../../selectors/plotComposition.js';
import { followSharedPosition } from '../../charts/sharedPosition.js';
import { stackLayoutMode } from "../seriesLayout.js";
import { resolveBarChannels, resolveBarGrain } from "../../../grammar/bars/policy.js";
import { action } from "../../../core/action.js";
import {
  getPositionEncodingMaterializationSteps
} from "../../../materialization/marks/index.js";
import { resolvePositionEncoding, assertPositionEncodingFrame } from "./resolve.js";
import { findLayer } from "../../../selectors/layers.js";
import { findSemanticScale, isScaleReadByOtherLayers } from "../../../selectors/scales.js";
import { applyPositionSemantics } from "./apply.js";
import { defersEncodingMaterialization, encodeChannels } from "../channels.js";
import { writeScaleDefinition } from "../../scales/edit.js";
import {
  resolveTarget,
  applyEncodingScale,
  applyDetachedScaleRematerialization,
  rebindPositionGuides,
  refitPositionGuides
} from "../shared.js";

const isDiscreteScale = scale => ["ordinal", "band", "point"].includes(scale.type);

// A shared scale has one positional meaning: the plots that read the meaning
// a re-encoded mark leaves follow it to the new one (sharedPosition.js).
function encodePosition(program, channel, args, operation) {
  const follow = { readers: [] };
  const next = encodeOwnPosition(program, channel, args, operation, follow);
  return followSharedPosition(next, follow.readers, channel, follow.encoding, follow.meaning);
}

function encodeOwnPosition(program, channel, args, operation, follow) {
  program = rebindAlignedAreaPosition(program, channel, args);
  if (channel === 'theta' && typeof program.encodeChannels === 'function') {
    const { layer } = resolveTarget(program, args.target, ['arc', 'line', 'point']);
    const old = layer.encoding?.theta, color = layer.encoding?.color;
    const scale = findSemanticScale(program, layer.encoding?.radius?.scale);
    if (layer.mark.type === 'arc' && scale?.radialMapping && old?.field &&
        args.field !== old.field && color?.field === old.field &&
        ['nominal', 'ordinal'].includes(args.fieldType ?? old.fieldType)) {
      const { target: _target, coordinate, ...theta } = args;
      if (coordinate !== undefined && coordinate !== layer.coordinate) {
        throw new Error('encodeTheta cannot move a measured polar mark to a different coordinate.');
      }
      return program.editSemantic({ property: `layer[${layer.id}].encoding.color.field`, value: args.field })
        .encodeChannels({ target: layer.id, channels: {
        theta, color: { field: args.field, fieldType: args.fieldType ?? old.fieldType }
      } });
    }
  }
  let resolved = resolvePositionEncoding(program, channel, args, operation);
  // A summary stated on a bar makes the other position the one the bars stand
  // on: it is typed first, so the measure is drawn against categories.
  if (resolved.standing !== undefined) {
    const { channel: standing, field, fieldType } = resolved.standing;
    program = program[standing === "x" ? "encodeX" : "encodeY"]({ target: resolved.target, field, fieldType });
    resolved = resolvePositionEncoding(program, channel, args, operation);
  }
  assertPositionEncodingFrame(program, channel, [resolved]);
  const {
    target,
    layer,
    previous,
    requestedScale,
    field,
    datum,
    hasField,
    fieldType,
    temporalUnit,
    scale,
    coordinate,
    bin,
    aggregate,
    stack,
    weight,
    companion,
    clearRadialMapping
  } = resolved;
  if (layer.derivedBindings?.overlay) {
    const source = layer.derivedBindings.overlay.source;
    throw stepRequired(`Overlay position follows its source; edit the source, or detach the overlay first: editOverlay({ target: "${layer.id}", follow: false }).`,
      { use: "editOverlay", target: layer.id, resourceId: source });
  }

  // A scale this mark alone reads follows the mark to another kind of field.
  // The scale, the encoding and the axes then change as one assignment, so
  // nothing is drawn through a scale that cannot read its field.
  const stored = previous?.scale === scale.id ? findSemanticScale(program, scale.id) : undefined;
  const restated = layer.mark.type === "area" || previous?.field === field && previous?.fieldType === fieldType;
  const follows = stored !== undefined && stored.type !== scale.type &&
    (!restated || isDiscreteScale(stored) !== isDiscreteScale(scale)) &&
    !isScaleReadByOtherLayers(program, scale.id, target);
  if (follows && !defersEncodingMaterialization(program)) {
    const { target: _target, ...payload } = args;
    return encodeChannels.call(program, { target, channels: { [channel === "radius" ? "r" : channel]: payload } });
  }

  if (args.scale?.id === undefined) {
    follow.readers = sharedPositionReaders(program, layer, channel, {
      ...(hasField ? { field } : { datum }), fieldType, temporalUnit,
      scale: scale.id, aggregate, bin, stack
    });
    follow.encoding = { field, fieldType };
    follow.meaning = hasField ? compositionChannel(program, { field, fieldType, scale: scale.id, aggregate, bin, stack }, layer.data) : undefined;
  }
  let next = program;
  if (previous?.field !== undefined && previous.field !== field && ['theta', 'radius'].includes(channel)) {
    for (const [id, config] of Object.entries(next.guideConfigs.axis ?? {})) {
      for (const part of ['ticks', 'labels']) {
        if (config[part]?.scale !== previous.scale || config[part].mode !== 'values') continue;
        next = next._withGuideConfig(id, part, { ...config[part], inferredValues: true });
      }
    }
  }
  next = next.createCoordinate({
      id: coordinate.id,
      type: coordinate.type,
      layers: [target]
    });
  next = applyPositionSemantics(next, {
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
  });

  next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.scale`,
      value: scale.id
    });
  if (
    clearRadialMapping &&
    findSemanticScale(next, scale.id)?.radialMapping !== undefined
  ) {
    next = next.editScale({ id: scale.id, radialMapping: undefined });
  }
  // The definition changes kind in the same step as the encoding it reads,
  // and the axes with it: no program in between holds a field its scale
  // cannot read or an axis its scale cannot tick.
  if (follows) {
    next = writeScaleDefinition(next, scale.id, stored, scale).rematerializeScale({ id: scale.id });
    next = refitPositionGuides(next, channel, scale.id);
  }
  next = applyEncodingScale(next, scale, requestedScale, {
    reassignment: previous?.scale === scale.id,
    allowTypeChange: restated,
    use: operation
  });
  if (["bar", "area"].includes(layer.mark.type) && Object.hasOwn(args, "stack") && args.stack !== undefined) {
    next = next.editSemantic({ property: `layer[${target}].layout.mode`, value: stackLayoutMode(args.stack) });
  }
  next = rebindPositionGuides(
    next,
    channel,
    previous?.scale,
    scale.id,
    target
  );

  if (companion !== undefined) {
    const encoding = companion.encoding;
    const storedScale = findSemanticScale(next, encoding.scale);
    next = next[companion.channel === "x" ? "encodeX" : "encodeY"]({
      target,
      field: encoding.field,
      fieldType: encoding.fieldType,
      aggregate: encoding.aggregate,
      ...(layer.layout?.mode === undefined ? {} : { stack: encoding.stack }),
      scale: {
        id: encoding.scale,
        ...(storedScale?.zero === undefined ? { zero: encoding.stack !== null } : {})
      }
    });
  }

  if (layer.mark.type === "bar") {
    const updated = findLayer(next, target);
    const pendingBox = next.markConfigs[target]?.boxPlot;
    if (pendingBox !== undefined && !pendingBox.materialized) {
      const materialized = updated.encoding?.x !== undefined && updated.encoding?.y !== undefined
        ? next.materializeBoxPlot({ id: target })
        : next;
      return applyDetachedScaleRematerialization(materialized, [layer]);
    }
  }

  if (layer.mark.type === "rect") {
    const updated = findLayer(next, target);
    const pendingGradient = next.markConfigs[target]?.gradientPlot;
    if (pendingGradient !== undefined && !pendingGradient.materialized) {
      const materialized = updated.encoding?.x !== undefined && updated.encoding?.y !== undefined
        ? next.materializeGradientPlot({ id: target })
        : next;
      return applyDetachedScaleRematerialization(materialized, [layer]);
    }
  }

  const updated = findLayer(next, target);
  if (["bar", "area"].includes(layer.mark.type) && next.markConfigs[target]?.boxPlot === undefined &&
      updated.encoding?.x?.scale !== undefined && updated.encoding?.y?.scale !== undefined) {
    const requested = Object.hasOwn(args, "stack") ? args.stack : undefined;
    const mode = requested !== undefined ? stackLayoutMode(requested) : updated.layout?.mode ??
      (layer.mark.type === "bar" && resolveBarGrain(updated) === "histogram"
        ? stackLayoutMode(updated.encoding[resolveBarChannels(updated).measure].stack) : undefined);
    if (mode !== undefined && (layer.mark.type === "area" || resolveBarGrain(updated) !== undefined)) {
      return applyDetachedScaleRematerialization(next.layoutSeries({ target, mode }), [layer]);
    }
  }
  for (const step of getPositionEncodingMaterializationSteps(
    next,
    updated,
    scale.id
  )) {
    next = next[step.op](step.args);
  }
  return applyDetachedScaleRematerialization(next, [layer]);
}

const encodeX = /* @__PURE__ */ action(
  {
    op: "encodeX",
    description: "Encode a field as horizontal position."
  },
  function (args = {}) {
    return encodePosition(this, "x", args, "encodeX");
  }
);

const encodeY = /* @__PURE__ */ action(
  {
    op: "encodeY",
    description: "Encode a field as vertical position."
  },
  function (args = {}) {
    return encodePosition(this, "y", args, "encodeY");
  }
);

const encodeTheta = /* @__PURE__ */ action(
  {
    op: "encodeTheta",
    description: "Encode a field as Polar angle in clockwise degrees."
  },
  function (args = {}) {
    return encodePosition(this, "theta", args, "encodeTheta");
  }
);

const encodeR = /* @__PURE__ */ action(
  {
    op: "encodeR",
    description: "Encode a quantitative field as Polar radius."
  },
  function (args = {}) {
    return encodePosition(this, "radius", args, "encodeR");
  }
);

export function registerCartesianPositionEncodingActions(ProgramClass) {
  ProgramClass.prototype.encodeX = encodeX;
  ProgramClass.prototype.encodeY = encodeY;
}

export function registerPositionEncodingActions(ProgramClass) {
  registerCartesianPositionEncodingActions(ProgramClass);
  ProgramClass.prototype.encodeTheta = encodeTheta;
  ProgramClass.prototype.encodeR = encodeR;
}
