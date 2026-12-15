import { currentDataId } from "../../../selectors/datasets.js";
import { assertConstantsUnencoded } from "../../encodings/encodedProperty.js";
import { nothingStated, unresolvedResource } from "../../../core/diagnostics.js";
import { requestedMarkShadow } from "../../../grammar/markShadow.js";
import { applyMarkBlend } from "../blend.js";
import { validateRequestedMarkBlend } from "../../../grammar/markBlend.js";
import { resolveMarkItems, resolveMarkSourceItems } from "../../../materialization/selection/policies/index.js";
import { hasPositionBinding } from "../../../core/encodingBindings.js";
import { resolveConditionalValues } from "../../../materialization/conditionalValues.js";
import { requestedMarkClip, validateMarkClipCoordinate } from "../../../selectors/markClip.js";
import { action } from "../../../core/action.js";
import { validateUserId } from "../../../core/identifiers.js";
import {
  validateNonEmptyString,
  validateNonNegativeFinite,
  validatePositiveFinite,
  validateUnitInterval
} from "../../../core/validation.js";
import {
  centeredDirectionalSegment,
  resolveDirectionValues
} from "../../../grammar/direction.js";
import { resolveMarkGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { resolveRowEncodingValues } from
  "../../../materialization/rowEncoding.js";
import { findDataset } from "../../../selectors/datasets.js";
import { validateTickColorChannels } from "../../../grammar/scales/colorConsumers.js";
import { findLayer } from "../../../selectors/layers.js";
import { DEFAULT_COLORS } from "../../../theme/defaults.js";
import {
  requestedStrokeDetails,
  STROKE_STYLE_PROPERTIES
} from "../../../grammar/strokeStyle.js";
import { applyItemMissingPolicy, validateItemMissing } from
  "../../../grammar/itemMissing.js";
import { rematerializeHighlightBaseline } from "../lifecycle.js";
import { rematerializeExistingLegend } from "../../encodings/shared.js";
import {
  applyLayeredMarkInheritance,
  assertMarkAvailable,
  editMarkGraphic,
  materializeInheritedMark,
  resolveLayeredMarkInheritance,
  resolveMarkData,
  resolveMarkId,
  validateMarkOptions
} from "../shared.js";

const APPEARANCE_OPTIONS = Object.freeze([
  "blend", "shadow",
  "clip", "length", "stroke", "strokeWidth", "opacity", ...STROKE_STYLE_PROPERTIES
]);
const CREATE_OPTIONS = Object.freeze(["id", "data", "missing", ...APPEARANCE_OPTIONS]);
const EDIT_OPTIONS = Object.freeze(["target", "missing", ...APPEARANCE_OPTIONS]);
const REMATERIALIZE_OPTIONS = Object.freeze(["id"]);

export const DEFAULT_TICK_CONFIG = Object.freeze({
  length: 14,
  stroke: DEFAULT_COLORS.mark,
  strokeWidth: 2,
  opacity: 1
});

function resolveTick(program, requested, operation) {
  const candidates = program.semanticSpec.layers.filter(
    layer => layer.mark?.type === "tick"
  );
  if (requested !== undefined) {
    const id = validateUserId(requested, "Tick mark id");
    const layer = findLayer(program, id);
    if (layer?.mark?.type !== "tick") {
      throw new Error(`Unknown tick mark "${id}".`);
    }
    return layer;
  }
  const current = findLayer(program, program.context.currentMark);
  if (current?.mark?.type === "tick") return current;
  if (candidates.length === 1) return candidates[0];
  throw unresolvedResource(candidates.length === 0 ? `${operation} requires an existing tick mark.` : `${operation} target is ambiguous; provide target.`,
    candidates.map(layer => layer.id), { optionPath: "target", make: "createTickMark" });
}

function validateTickConfig(args, current = DEFAULT_TICK_CONFIG) {
  return {
    ...current,
    ...requestedMarkClip(args),
    ...requestedMarkShadow(args),
    length: Object.hasOwn(args, "length")
      ? validatePositiveFinite(args.length, "Tick length")
      : current.length,
    stroke: Object.hasOwn(args, "stroke")
      ? validateNonEmptyString(args.stroke, "Tick stroke")
      : current.stroke,
    strokeWidth: Object.hasOwn(args, "strokeWidth")
      ? validateNonNegativeFinite(args.strokeWidth, "Tick strokeWidth")
      : current.strokeWidth,
    opacity: Object.hasOwn(args, "opacity")
      ? validateUnitInterval(args.opacity, "Tick opacity")
      : current.opacity,
    ...requestedStrokeDetails(args, "Tick")
  };
}

export const createTickMark = /* @__PURE__ */ action(
  {
    op: "createTickMark",
    description: "Create a centered fixed-length Tick mark."
  },
  function (args = {}) {
    validateMarkOptions(args, CREATE_OPTIONS, "createTickMark");
    validateRequestedMarkBlend(args, "tick");
    requestedMarkClip(args);
    requestedMarkShadow(args);
    requestedStrokeDetails(args, "createTickMark");
    const id = resolveMarkId(this, args.id, {
      defaultId: "tick",
      label: "Tick mark id",
      markType: "tick",
      operation: "createTickMark"
    });
    const inherited = resolveLayeredMarkInheritance(this, args, "tick");
    const { data } = resolveMarkData(this, {
      ...args,
      ...(args.data === undefined && currentDataId(this) === undefined &&
        inherited?.data !== undefined ? { data: inherited.data } : {})
    });
    const config = validateTickConfig(args);
    assertMarkAvailable(this, id);

    let created = this
      .editSemantic({ property: `layer[${id}].mark.type`, value: "tick" })
      .editSemantic({ property: `layer[${id}].data`, value: data });
    if (Object.hasOwn(args, "missing")) {
      created = created.editSemantic({
        property: `layer[${id}].mark.missing`,
        value: validateItemMissing(args.missing, "Tick missing")
      });
    }
    created = applyMarkBlend(created, id, args);
    created = applyLayeredMarkInheritance(created, id, inherited)
      .createGraphics({
        id,
        type: "line",
        length: 0,
        ...resolveMarkGraphicPlacement(created, { data, markType: "tick" })
      })
      ._withMarkConfig(id, DEFAULT_TICK_CONFIG);
    const materialized = materializeInheritedMark(created, id);
    const appearance = Object.fromEntries(
      APPEARANCE_OPTIONS.filter(property => property !== "blend" && Object.hasOwn(args, property))
        .map(property => [property, config[property]])
    );
    return Object.keys(appearance).length === 0
      ? materialized
      : materialized.editTickMark({ target: id, ...appearance });
  }
);

export const editTickMark = /* @__PURE__ */ action(
  {
    op: "editTickMark",
    description: "Edit Tick length and constant line appearance."
  },
  function (args = {}) {
    validateMarkOptions(args, EDIT_OPTIONS, "editTickMark");
    validateRequestedMarkBlend(args, "tick");
    requestedMarkClip(args);
    requestedMarkShadow(args);
    requestedStrokeDetails(args, "editTickMark");
    if (!["missing", ...APPEARANCE_OPTIONS].some(property => Object.hasOwn(args, property))) {
      throw nothingStated(new Error("editTickMark requires length, stroke, strokeWidth, opacity, or missing."));
    }
    const layer = resolveTick(this, args.target, "editTickMark");
    assertConstantsUnencoded("editTickMark", layer, args, { stroke: ["color", "stroke"] });
    validateMarkClipCoordinate(this, layer, args.clip ?? this.markConfigs[layer.id]?.clip);
    let semantic = Object.hasOwn(args, "missing")
      ? this.editSemantic({
          property: `layer[${layer.id}].mark.missing`,
          value: validateItemMissing(args.missing, "Tick missing")
        })
      : this;
    semantic = applyMarkBlend(semantic, layer.id, args);
    const config = validateTickConfig(args, {
      ...DEFAULT_TICK_CONFIG,
      ...semantic.markConfigs[layer.id]
    });
    const materialized = semantic
      ._withMarkConfig(layer.id, config)
      .rematerializeTickMark({ id: layer.id });
    return rematerializeExistingLegend(materialized);
  }
);

export const rematerializeTickMark = /* @__PURE__ */ action(
  {
    op: "rematerializeTickMark",
    description: "Recompute concrete centered Tick endpoints and appearance."
  },
  function (args = {}) {
    validateMarkOptions(
      args,
      REMATERIALIZE_OPTIONS,
      "rematerializeTickMark"
    );
    const id = validateUserId(args.id, "Tick mark id");
    const highlighted = rematerializeHighlightBaseline(this, {
      target: id,
      operation: "rematerializeTickMark",
      resetProperty: "length",
      resetValue: 0
    });
    if (highlighted !== undefined) return highlighted;
    const layer = findLayer(this, id);
    if (layer?.mark?.type !== "tick") {
      throw new Error(`Unknown tick mark "${id}".`);
    }
    validateTickColorChannels(layer);
    const graphic = this.graphicSpec.objects[id];
    if (graphic?.type !== "line" || !Array.isArray(graphic.items)) {
      throw new Error(`Tick mark "${id}" requires line collection graphics.`);
    }
    const sourceDataset = findDataset(this, layer.data);
    if (sourceDataset === undefined) {
      throw new Error(`Tick mark "${id}" requires an existing dataset.`);
    }
    const dataset = applyItemMissingPolicy(layer, sourceDataset);
    if (
      !hasPositionBinding(layer, "x") ||
      !hasPositionBinding(layer, "y")
    ) {
      return graphic.items.length === 0
        ? this
        : this.editGraphics({ target: id, property: "length", value: 0 });
    }

    const x = resolveRowEncodingValues(this, layer, dataset, "x", { resolveMarkItems, resolveMarkSourceItems });
    const y = resolveRowEncodingValues(this, layer, dataset, "y", { resolveMarkItems, resolveMarkSourceItems });
    const stroke = resolveRowEncodingValues(this, layer, dataset,
      layer.encoding?.color === undefined ? "stroke" : "color");
    const angles = resolveConditionalValues(this, layer, "angle") ?? resolveDirectionValues(dataset.values, layer.encoding?.angle);
    const config = validateTickConfig({}, {
      ...DEFAULT_TICK_CONFIG,
      ...this.markConfigs[id]
    });
    const segments = dataset.values.map((_, index) =>
      centeredDirectionalSegment({
        x: x[index],
        y: y[index],
        degrees: angles?.[index] ?? 0,
        length: config.length
      })
    );

    return editMarkGraphic(this, id, {
      length: segments.length,
      x1: segments.map(item => item.x1),
      y1: segments.map(item => item.y1),
      x2: segments.map(item => item.x2),
      y2: segments.map(item => item.y2),
      stroke: stroke ?? config.stroke,
      strokeWidth: config.strokeWidth,
      opacity: config.opacity,
      ...requestedStrokeDetails(config, "Tick mark")
    });
  }
);

export function registerTickMarkActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, {
    createTickMark,
    editTickMark,
    rematerializeTickMark
  });
}
