import { currentDataId } from "../../../selectors/datasets.js";
import { nothingStated } from "../../../core/diagnostics.js";
import { requestedMarkShadow } from "../../../grammar/markShadow.js";
import { applyMarkBlend } from "../blend.js";
import { validateRequestedMarkBlend } from "../../../grammar/markBlend.js";
import { resolveMarkItems, resolveMarkSourceItems } from "../../../materialization/selection/policies/index.js";
import { resolveConditionalValues } from "../../../materialization/conditionalValues.js";
import { getLayerScaleIds } from "../../../materialization/marks/index.js";
import { positionBindings, hasPositionBinding } from "../../../core/encodingBindings.js";
import { requestedMarkClip, validateMarkClipCoordinate } from "../../../selectors/markClip.js";
import { action } from "../../../core/action.js";
import { validateUserId } from "../../../core/identifiers.js";
import { validatePositiveFinite } from "../../../core/validation.js";
import {
  mapContinuousScaleValues,
  mapOrdinalOffsetValues,
  mapOrdinalPositionValues,
  normalizeStrokeDashPattern
} from "../../../grammar/scales/index.js";
import { deriveRuleValues, resolveRuleMode } from "../../../grammar/rules.js";
import { centeredRuleSpan, boxRuleSpan, fixedRuleSpanSize } from "../../../grammar/ruleGeometry.js";
import { resolveCoordinateBounds } from "../../../materialization/coordinateBounds.js";
import { readRectItemGeometry } from "../../../grammar/roundedRect.js";
import { findDataset } from "../../../selectors/datasets.js";
import { findLayer, resolveEligibleLayer } from "../../../selectors/layers.js";
import { applyRuleAppearance, planRuleAppearance } from "./appearance.js";
import { DEFAULT_COLORS } from "../../../theme/defaults.js";
import { rematerializeExistingLegend } from "../../encodings/shared.js";
import {
  assertMarkAvailable,
  applyLayeredMarkInheritance,
  editMarkGraphic,
  materializeInheritedMark,
  resolveLayeredMarkInheritance,
  resolveMarkData,
  resolveMarkId,
  validateMarkOptions
} from "../shared.js";
import { resolveMarkGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { rematerializeHighlightBaseline } from "../lifecycle.js";
import { applyOffsetPositionValues, resolveRowPositionValues } from
  "../../../materialization/rowEncoding.js";
import { resolveCategorySlotOffset } from
  "../../../materialization/categorySlotOffset.js";
import { mapScaleConsumerValues } from
  "../../../materialization/scales/map.js";
import {
  requestedStrokeDetails,
  STROKE_STYLE_PROPERTIES
} from "../../../grammar/strokeStyle.js";
import { applyItemMissingPolicy, validateItemMissing } from
  "../../../grammar/itemMissing.js";

const APPEARANCE_OPTIONS = Object.freeze([
  "blend", "shadow",
  "clip", "stroke", "strokeWidth", "strokeDash", "opacity",
  ...STROKE_STYLE_PROPERTIES
]);
const CREATE_OPTIONS = Object.freeze(["id", "data", "missing", ...APPEARANCE_OPTIONS]);
const EDIT_OPTIONS = Object.freeze(["target", "missing", ...APPEARANCE_OPTIONS]);
const REMATERIALIZE_OPTIONS = Object.freeze(["id", "scales"]);
const SPAN_OPTIONS = Object.freeze(["id", "orientation", "size"]);
const DEFAULT_RULE_CONFIG = Object.freeze({
  stroke: DEFAULT_COLORS.mark,
  strokeWidth: 2,
  strokeDash: Object.freeze([]),
  opacity: 1
});

function mapPosition(values, scale) {
  return ["ordinal", "band", "point"].includes(scale.type)
    ? mapOrdinalPositionValues(values, scale)
    : mapContinuousScaleValues(values, scale);
}

function requireRule(program, id) {
  const layer = findLayer(program, id);
  if (layer?.mark?.type !== "rule") {
    throw new Error(`Unknown rule mark "${id}".`);
  }
  const sourceDataset = findDataset(program, layer.data);
  if (sourceDataset === undefined) {
    throw new Error(`Rule mark "${id}" requires an existing dataset.`);
  }
  const dataset = applyItemMissingPolicy(layer, sourceDataset);
  const graphic = program.graphicSpec.objects[id];
  if (graphic?.type !== "line" || graphic.items === undefined) {
    throw new Error(`Rule mark "${id}" requires line collection graphics.`);
  }
  return { dataset, graphic, layer };
}

function validateEndpointBindings(layer) {
  for (const channel of ["x", "y"]) {
    const secondary = positionBindings(layer, `${channel}2`);
    if (secondary.length === 0) continue;
    const primary = positionBindings(layer, channel);
    const scales = new Set([...primary, ...secondary].map(binding => binding.scale));
    if (primary.length === 0 || scales.size !== 1) throw new Error(`Rule mark "${layer.id}" requires ${channel} and ${channel}2 to share one scale.`);
  }
}

const createRuleMark = /* @__PURE__ */ action(
  {
    op: "createRuleMark",
    description: "Create a semantic rule mark and empty line collection."
  },
  function (args = {}) {
    validateMarkOptions(args, CREATE_OPTIONS, "createRuleMark");
    validateRequestedMarkBlend(args, "rule");
    requestedMarkClip(args);
    requestedMarkShadow(args);
    const strokeDetails = requestedStrokeDetails(args, "createRuleMark");
    const id = resolveMarkId(this, args.id, {
      defaultId: "rule",
      label: "Rule mark id",
      markType: "rule",
      operation: "createRuleMark"
    });
    const inherited = resolveLayeredMarkInheritance(this, args, "rule");
    const { data } = resolveMarkData(this, {
      ...args,
      ...(args.data === undefined && currentDataId(this) === undefined &&
        inherited?.data !== undefined ? { data: inherited.data } : {})
    });
    assertMarkAvailable(this, id);
    const appearance = planRuleAppearance(args, inherited);

    let created = this
      .editSemantic({ property: `layer[${id}].mark.type`, value: "rule" })
      .editSemantic({ property: `layer[${id}].data`, value: data });
    if (Object.hasOwn(args, "missing")) {
      created = created.editSemantic({
        property: `layer[${id}].mark.missing`,
        value: validateItemMissing(args.missing, "Rule missing")
      });
    }
    created = applyMarkBlend(created, id, args);
    created = applyLayeredMarkInheritance(created, id, inherited);
    created = created
      .createGraphics({
        id,
        type: "line",
        length: 0,
        ...resolveMarkGraphicPlacement(created, { data, markType: "rule" })
      })
      ._withMarkConfig(id, {
        ...DEFAULT_RULE_CONFIG,
        ...requestedMarkClip(args),
        ...requestedMarkShadow(args),
        ...strokeDetails,
        ...(inherited === undefined
          ? {}
          : {
              inheritedPosition: {
                source: inherited.source,
                channels: Object.keys(inherited.encoding)
              }
            })
      });
    return applyRuleAppearance(materializeInheritedMark(created, id), id, appearance);
  }
);

const editRuleMark = /* @__PURE__ */ action(
  { op: "editRuleMark", description: "Edit constant rule appearance through its encoding owners." },
  function (args = {}) {
    validateMarkOptions(args, EDIT_OPTIONS, "editRuleMark");
    validateRequestedMarkBlend(args, "rule");
    requestedMarkClip(args);
    requestedMarkShadow(args);
    const strokeDetails = requestedStrokeDetails(args, "editRuleMark");
    if (args.target !== undefined) validateUserId(args.target, "Rule mark id");
    const layer = resolveEligibleLayer(this, {
      target: args.target,
      predicate: candidate => candidate.mark?.type === "rule",
      label: "rule mark"
    });
    validateMarkClipCoordinate(this, layer, args.clip ?? this.markConfigs[layer.id]?.clip);
    const appearance = planRuleAppearance(args, layer, { replaces: true });
    if (appearance.length === 0 && Object.keys(strokeDetails).length === 0 &&
        !Object.hasOwn(args, "missing") && !Object.hasOwn(args, "clip") && !Object.hasOwn(args, "blend") && !Object.hasOwn(args, "shadow")) {
      throw nothingStated(new Error("editRuleMark requires missing or an appearance change."));
    }
    let semantic = Object.hasOwn(args, "missing")
      ? this.editSemantic({
          property: `layer[${layer.id}].mark.missing`,
          value: validateItemMissing(args.missing, "Rule missing")
        })
      : this;
    semantic = applyMarkBlend(semantic, layer.id, args);
    const configured = semantic._withMarkConfig(layer.id, {
      ...semantic.markConfigs[layer.id],
      ...requestedMarkClip(args),
        ...requestedMarkShadow(args),
      ...strokeDetails
    });
    const materialized = appearance.length === 0
      ? configured.rematerializeRuleMark({ id: layer.id })
      : applyRuleAppearance(configured, layer.id, appearance);
    return rematerializeExistingLegend(materialized);
  }
);

const rematerializeRuleMark = /* @__PURE__ */ action(
  {
    op: "rematerializeRuleMark",
    description: "Recompute concrete rule endpoints and appearance."
  },
  function (args = {}) {
    validateMarkOptions(args, REMATERIALIZE_OPTIONS, "rematerializeRuleMark");
    if (args.scales !== undefined && typeof args.scales !== "boolean") {
      throw new TypeError("rematerializeRuleMark scales must be a boolean.");
    }
    const id = validateUserId(args.id, "Rule mark id");
    const highlighted = rematerializeHighlightBaseline(this, {
      target: id,
      operation: "rematerializeRuleMark",
      scales: args.scales,
      resetProperty: "length",
      resetValue: 0
    });
    if (highlighted !== undefined) return highlighted;
    const { dataset, graphic, layer } = requireRule(this, id);
    validateEndpointBindings(layer);
    const config = this.markConfigs[id] ?? DEFAULT_RULE_CONFIG;
    const fixedSpan = config.fixedSpan;
    const boxSpan = config.boxSpanOwner;
    const mode = boxSpan !== undefined
      ? "box-span"
      : fixedSpan !== undefined &&
      hasPositionBinding(layer, "x") &&
      hasPositionBinding(layer, "y")
      ? "fixed-span"
      : resolveRuleMode(layer);
    if (mode === undefined) {
      return graphic.items.length === 0
        ? this
        : this.editGraphics({ target: id, property: "length", value: 0 });
    }

    const scaleIds = [...new Set(getLayerScaleIds(layer))];
    let resolved = this;
    if (args.scales !== false) {
      for (const scaleId of scaleIds) {
        resolved = resolved.rematerializeScale({ id: scaleId });
      }
    }

    const derived = deriveRuleValues(dataset.values, layer);
    if (derived.values.strokeWidth?.some(value => value < 0)) {
      throw new RangeError(
        `Rule strokeWidth field "${layer.encoding.strokeWidth.field}" cannot contain negative values.`
      );
    }
    const mapped = {};
    for (const channel of ["x", "y", "x2", "y2"]) {
      if (layer.conditionals?.[channel] !== undefined) {
        mapped[channel] = resolveConditionalValues(resolved, layer, channel);
        continue;
      }
      const encoding = layer.encoding?.[channel];
      if (encoding === undefined) continue;
      mapped[channel] = mapPosition(
        derived.values[channel],
        resolved.resolvedScales[encoding.scale]
      );
    }
    for (const [channel, offsetChannel] of [
      ["x", "xOffset"],
      ["y", "yOffset"]
    ]) {
      if (mapped[channel] === undefined) continue;
      if (layer.conditionals?.[offsetChannel] !== undefined || (layer.conditionals?.[channel] !== undefined && hasPositionBinding(layer, offsetChannel))) {
        mapped[channel] = resolveRowPositionValues(resolved, layer, dataset, channel, { resolveMarkItems, resolveMarkSourceItems });
        continue;
      }
      const encoding = layer.encoding?.[offsetChannel];
      if (encoding === undefined) continue;
      const offsetScale = resolved.resolvedScales[encoding.scale];
      const offset = mapOrdinalOffsetValues(
        derived.values[offsetChannel],
        offsetScale
      );
      mapped[channel] = applyOffsetPositionValues({
        base: mapped[channel],
        offset,
        parentScale: resolved.resolvedScales[layer.encoding[channel].scale],
        offsetScale,
        channel
      });
    }
    const bounds = resolveCoordinateBounds(resolved, layer.coordinate);
    const x1 = [];
    const y1 = [];
    const x2 = [];
    const y2 = [];
    // A box span follows the box drawn for the same row. The boxes are paired
    // by the row they read, not by draw order: a highlight on the owner draws
    // its selection last.
    let boxes;
    const boxOf = index => {
      if (boxes === undefined) {
        boxes = new Map();
        const graphics = new Map((resolved.graphicSpec.objects[boxSpan]?.items ?? []).map(item => [item.id, item]));
        for (const item of resolveMarkItems(resolved, boxSpan, "item")) {
          for (const row of item.rows) {
            if (row.data === layer.data) boxes.set(row.index, graphics.get(item.graphicIds[0]));
          }
        }
      }
      return boxes.get(index);
    };
    for (let index = 0; index < derived.length; index += 1) {
      let startX;
      let startY;
      let endX;
      let endY;
      if (mode === "vertical-span") {
        startX = endX = mapped.x[index];
        startY = bounds.y;
        endY = bounds.y + bounds.height;
      } else if (mode === "horizontal-span") {
        startX = bounds.x;
        endX = bounds.x + bounds.width;
        startY = endY = mapped.y[index];
      } else if (mode === "vertical-interval") {
        startX = endX = mapped.x[index];
        startY = mapped.y[index];
        endY = mapped.y2[index];
      } else if (mode === "horizontal-interval") {
        startX = mapped.x[index];
        endX = mapped.x2[index];
        startY = endY = mapped.y[index];
      } else if (mode === "box-span") {
        const owner = resolved.graphicSpec.objects[boxSpan];
        const item = boxOf(index) ?? owner?.items?.[index];
        const box = readRectItemGeometry({
          type: item?.type ?? owner?.type,
          properties: item?.properties
        });
        if (box === undefined) throw new Error(`Rule mark "${id}" requires box span owner "${boxSpan}".`);
        const pixels = resolved.markConfigs[boxSpan]?.boxPlot?.median?.width?.pixels;
        const span=boxRuleSpan(mapped.x[index],mapped.y[index],layer.encoding?.x?.fieldType==="quantitative"?"vertical":"horizontal",box,pixels);
        ({x1:startX,y1:startY,x2:endX,y2:endY}=span);
      } else if (mode === "fixed-span") {
        const span=centeredRuleSpan(mapped.x[index],mapped.y[index],fixedSpan.orientation,fixedRuleSpanSize(fixedSpan,resolved.resolvedScales));
        ({x1:startX,y1:startY,x2:endX,y2:endY}=span);
      } else {
        startX = mapped.x[index];
        startY = mapped.y[index];
        endX = mapped.x2[index];
        endY = mapped.y2[index];
      }
      x1.push(startX);
      y1.push(startY);
      x2.push(endX);
      y2.push(endY);
    }
    const categoryOffset = resolveCategorySlotOffset(resolved, layer);
    if (categoryOffset?.pixels) {
      const targets = categoryOffset.channel === "x" ? [x1, x2] : [y1, y2];
      for (const values of targets) {
        for (let index = 0; index < values.length; index += 1) {
          if (Number.isFinite(values[index])) values[index] += categoryOffset.pixels;
        }
      }
    }

    const resolvedConfig = {
      ...DEFAULT_RULE_CONFIG,
      ...resolved.markConfigs[id]
    };
    const dashEncoding = layer.encoding?.strokeDash;
    const strokeEncoding = layer.encoding?.stroke;
    const opacityEncoding = layer.encoding?.opacity;
    const strokeWidthEncoding = layer.encoding?.strokeWidth;
    const strokeDash = dashEncoding?.scale === undefined
      ? Array.from(
          { length: derived.length },
          () => normalizeStrokeDashPattern(
            dashEncoding?.datum ?? resolvedConfig.strokeDash
          )
        )
      : mapScaleConsumerValues(
          derived.values.strokeDash,
          resolved.resolvedScales[dashEncoding.scale],
          "strokeDash"
        );
    const opacity = opacityEncoding?.scale === undefined
      ? resolvedConfig.opacity
      : mapContinuousScaleValues(
          derived.values.opacity,
          resolved.resolvedScales[opacityEncoding.scale]
        );
    const strokeWidth = strokeWidthEncoding?.scale === undefined
      ? resolvedConfig.strokeWidth
      : mapContinuousScaleValues(
          derived.values.strokeWidth,
          resolved.resolvedScales[strokeWidthEncoding.scale]
        );
    const stroke = strokeEncoding?.scale === undefined
      ? resolvedConfig.stroke
      : mapScaleConsumerValues(
          derived.values.stroke,
          resolved.resolvedScales[strokeEncoding.scale],
          "stroke"
        );

    return editMarkGraphic(resolved, id, {
      length: derived.length,
      x1,
      y1,
      x2,
      y2,
      stroke,
      strokeWidth,
      strokeDash,
      opacity,
      ...requestedStrokeDetails(resolvedConfig, "Rule mark")
    });
  }
);

export const materializeRuleSpan = /* @__PURE__ */ action(
  {
    op: "materializeRuleSpan",
    description: "Materialize a fixed-pixel span around a rule anchor."
  },
  function (args = {}) {
    validateMarkOptions(args, SPAN_OPTIONS, "materializeRuleSpan");
    const id = validateUserId(args.id, "Rule mark id");
    requireRule(this, id);
    if (!["horizontal", "vertical"].includes(args.orientation)) {
      throw new Error(
        `Unsupported rule span orientation "${args.orientation}".`
      );
    }
    validatePositiveFinite(args.size, "Rule span size");
    return this
      ._withMarkConfig(id, {
        ...this.markConfigs[id],
        fixedSpan: { orientation: args.orientation, size: args.size }
      })
      .rematerializeRuleMark({ id });
  }
);

export function registerRuleMarkActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, {
    createRuleMark,
    editRuleMark,
    rematerializeRuleMark,
    materializeRuleSpan
  });
}
