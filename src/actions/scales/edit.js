import { hasAction } from "../../core/programActions.js";
import { nothingStated } from "../../core/diagnostics.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import {
  applyColorLegendTransition,
  planColorLegendTransitions
} from "../guides/legends/transition.js";
import { action } from "../../core/action.js";
import { validateUserId } from "../../core/identifiers.js";
import { validateOptionObject } from "../../core/validation.js";
import { getMarkMaterializationStep, getSourceDependentMarkSteps } from "../../materialization/marks/index.js";
import {
  applyMaterializationPlan,
  planCoordinateRematerialization
} from "../../materialization/dependencies.js";
import { axisScaleBindings, findDataAspectCoordinatesForScale } from
  "../../materialization/coordinateBounds.js";
import {
  findSemanticScale,
  requireSemanticScale
} from "../../selectors/scales.js";
import { findScaleConsumers } from "../../materialization/scales/consumers/index.js";
import {
  prepareScaleEdit,
  resolveScaleConsumerChannel
} from "./editPolicy.js";
import { hasExactLegendSamplingForScale } from "../../materialization/guides/legendConfig.js";

const OPTIONS = Object.freeze([
  "id", "type", "domain", "range", "emptyDomain", "nice", "zero", "clamp", "reverse",
  "base", "exponent", "constant", "paddingInner", "paddingOuter", "padding",
  "align", "interpolate", "whitePoint", "gamma", "midpoint", "unknown", "palette", "radialMapping"
]);
const EDITABLE = Object.freeze(
  OPTIONS.filter(option => !["id", "palette"].includes(option))
);
const REQUESTED_CHANGES = Object.freeze(OPTIONS.filter(option => option !== "id"));

// Encoding assignment reuses the wrapped owner without exposing Full editors in Basic.
export function editScaleForEncoding(program, args) {
  if (hasAction(program, "editScale")) return program.editScale(args);
  const existing = requireSemanticScale(program, args.id);
  if (args.type !== undefined && args.type !== existing.type) {
    throw new Error("Color scale type transitions require the Full ChartProgram; use a new scale id in Basic.");
  }
  return editScale.call(program, args);
}

// A channel name read as a scale id: a plot names its scales its own way
// (an interval's mY, an ECDF's mProbability), so "y" names the one scale the
// chart's marks place y through, as editYScale finds it untargeted. With no
// such scale, or several, the id is refused as before, with the ids.
function channelScale(program, channel) {
  const ids = new Set(program.semanticSpec.layers.map(layer => layer.encoding?.[channel]?.scale).filter(id => typeof id === "string"));
  return ids.size === 1 ? [...ids][0] : undefined;
}

function resolveScaleId(program, requested) {
  if (requested !== undefined) {
    const id = validateUserId(requested, "Scale id");
    if (findSemanticScale(program, id) === undefined) {
      const owned = channelScale(program, id);
      if (owned !== undefined) return owned;
    }
    requireSemanticScale(program, id);
    return id;
  }
  const current = program.context.currentScale;
  if (
    typeof current === "string" && findSemanticScale(program, current) !== undefined
  ) {
    return current;
  }
  if (program.semanticSpec.scales.length === 1) {
    return program.semanticSpec.scales[0].id;
  }
  throw new Error(
    "editScale requires id when no unique current scale can be inferred."
  );
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function planMarkRematerialization(program, consumers) {
  const plan = [];
  const seen = new Set();
  for (const consumer of consumers) {
    const step = getMarkMaterializationStep(program, consumer.layer);
    if (step === undefined || seen.has(consumer.layer.id)) continue;
    const pointHandledByScale =
      consumer.layer.mark?.type === "point" &&
      consumer.layer.conditionals?.[consumer.channel] === undefined &&
      !["size", "shape"].includes(consumer.channel) &&
      program.graphicSpec.objects[consumer.layer.id]?.type !== "collection";
    if (pointHandledByScale) continue;
    seen.add(consumer.layer.id);
    plan.push(step);
  }
  return [
    ...plan,
    ...consumers.flatMap(consumer => getSourceDependentMarkSteps(program, consumer.layer.id))
  ];
}

// The stored definition becomes the given one, property by property. This
// writes semantics only: the caller materializes what reads the scale.
export function writeScaleDefinition(program, id, scale, definition) {
  let next = program;
  for (const property of EDITABLE) {
    if (
      Object.hasOwn(scale, property) &&
      !Object.hasOwn(definition, property)
    ) {
      next = next.editSemantic({
        property: `scale[${id}].${property}`,
        remove: true
      });
    }
  }
  for (const property of EDITABLE) {
    if (
      !Object.hasOwn(definition, property) ||
      sameValue(scale[property], definition[property])
    ) continue;
    next = next.editSemantic({
      property: `scale[${id}].${property}`,
      value: definition[property]
    });
  }
  return next;
}

function applyScaleEdit(program, {
  id,
  scale,
  channel,
  consumers,
  definition,
  legendTransitions
}) {
  let next = program;
  for (const transition of legendTransitions) {
    next = next.removeLegend({
      target: transition.args.target,
      channels: [transition.channel]
    });
  }
  next = writeScaleDefinition(next, id, scale, definition);
  if (consumers.length === 0) return axisScaleBindings(next, id).length === 0 ? next : next.rematerializeScale({ id });

  const aspectCoordinates = findDataAspectCoordinatesForScale(next, id);
  if (aspectCoordinates.length > 0) {
    for (const coordinate of aspectCoordinates) {
      next = applyMaterializationPlan(
        next,
        planCoordinateRematerialization(next, coordinate.id)
      );
    }
  } else {
    next = next.rematerializeScale({ id });
    next = applyMaterializationPlan(
      next,
      planMarkRematerialization(next, consumers)
    );
  }
  if (["xOffset", "yOffset"].includes(channel)) {
    for (const consumer of consumers) {
      next = next._withoutMaterializationConfig([
        "marks", consumer.layer.id, channel
      ]);
    }
  }
  for (const transition of legendTransitions) {
    next = applyColorLegendTransition(next, transition);
  }
  return next;
}

export const editScale = /* @__PURE__ */ action(
  {
    op: "editScale",
    description: "Edit an existing scale and rematerialize its consumers."
  },
  withGuideLayoutValidation(function (args = {}) {
    validateOptionObject(args, OPTIONS, "editScale");
    if (!REQUESTED_CHANGES.some(property => Object.hasOwn(args, property))) {
      throw nothingStated(new Error("editScale requires at least one editable property."));
    }
    const id = resolveScaleId(this, args.id);
    const scale = requireSemanticScale(this, id);
    const consumers = findScaleConsumers(this, id);
    if (Array.isArray(args.domain) && consumers.some(consumer => consumer.encoding.categoryOrder !== undefined)) {
      // A listed domain states its own sequence: it replaces an earlier order rule.
      let released = this;
      for (const consumer of consumers) {
        if (consumer.encoding.categoryOrder === undefined) continue;
        released = released.editSemantic({
          property: `layer[${consumer.layer.id}].encoding.${consumer.channel}.categoryOrder`, remove: true
        });
      }
      return released.editScale(args);
    }
    const channel = resolveScaleConsumerChannel(consumers, id);
    const definition = prepareScaleEdit(this, scale, channel, consumers, args);

    const legendTransitions = planColorLegendTransitions(this, scale, definition.type);
    const proposal = {
      id,
      scale,
      channel,
      consumers,
      definition,
      legendTransitions
    };
    // Preflight every dependent mark and guide on a discarded immutable branch.
    if (
      scale.type !== definition.type ||
      hasExactLegendSamplingForScale(this, id)
    ) {
      applyScaleEdit(this, proposal);
    }
    return applyScaleEdit(this, proposal);
  })
);
