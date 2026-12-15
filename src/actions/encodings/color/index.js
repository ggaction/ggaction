import { groupGivesWayToColor } from "../../charts/roleWords.js";
import { plotRecord } from "../../charts/plotRecord.js";
import { requireColumn } from "../../../grammar/scales/fields.js";
import { parsePaintColor } from "../../../grammar/color.js";
import { registerColorReader } from "../../../core/optionAliases.js";
import { releaseEncoding } from "../encodedProperty.js";
import { removeEncoding } from "../remove.js";
import { colorProperty } from "../colorProperty.js";
import { valueOrField, annotateError } from "../../../core/diagnostics.js";
import { withGuideLayoutValidation } from "../../../materialization/guides/layout.js";
import { findLayer } from "../../../selectors/layers.js";
import { findRaincloudParent } from "../../../selectors/raincloud.js";
import { APPEARANCE_MARK_TYPES } from "../../../core/vocabulary.js";
import { validateNonEmptyString } from "../../../core/validation.js";
import { inferAppearanceFieldType, inferSeriesGroup, scaleRead } from "../shared.js";
import { findDataset } from "../../../selectors/datasets.js";
import { transformGroupFields } from "../../../grammar/transformGroups.js";
import { action, invokeWrappedActionImplementation } from "../../../core/action.js";
import {
  readNominalField,
  readScaleField,
  resolveTemporalUnit,
  validateCategoricalFieldType
} from "../../../grammar/scales/index.js";
import {
  resolveBarGrain
} from "../../../grammar/bars/policy.js";
import { resolveColorScaleDefinition } from "../../scales/definitions.js";
import {
  applyEncodingScale,
  releaseDetachedEncodingScale,
  resolveTarget,
  restateEncodedField,
  validateOptions
} from "../shared.js";
import {
  applyDetachedScaleRematerialization,
  applyMaterializationPlan
} from "../../../materialization/dependencies.js";
import {
  planEncodingRematerialization
} from "../../../materialization/encodings.js";
import { findUpstreamTransform } from
  "../../../materialization/dataProvenance.js";
import { validatePathSeriesAppearance } from "../../../grammar/pathSeries.js";
import { readCategoricalLineColor, validateCategoricalColorConsumer } from "../../../grammar/scales/colorConsumers.js";
import { encodeContinuousColor } from "./continuous.js";
import {
  applyColorLayoutCompanion
} from "./layout.js";
import {
  assertNoConstantColor,
  withoutConstantColor,
  COLOR_ENCODING_OPTIONS,
  resolveColorLayout,
  resolveColorScaleOptions,
  resolveColorReassignmentScaleOptions,
  withColorLegendReassignment
} from "./policy.js";

import { applyTemporalUnit } from "../temporal.js";
import { applyRequestedItemMissingPolicy } from
  "../../../grammar/itemMissing.js";

// What reads as a colour where a field or a colour is taken (optionAliases.js).
registerColorReader(value => { try { parsePaintColor(value); return true; } catch { return false; } });

const encodeColor = /* @__PURE__ */ action(
  {
    op: "encodeColor",
    description: "Assign constant or field-driven graphical color."
  },
  withGuideLayoutValidation(function (args = {}) {
    validateOptions(args, COLOR_ENCODING_OPTIONS, "encodeColor");
    args = restateEncodedField(this, args, "color", { types: APPEARANCE_MARK_TYPES.encodeColor, options: COLOR_ENCODING_OPTIONS });
    const hasValue = Object.hasOwn(args, "value");
    if (hasValue === Object.hasOwn(args, "field")) {
      throw valueOrField("encodeColor");
    }
    const raincloud = findRaincloudParent(this, args.target);
    if (raincloud !== undefined) {
      const { target, ...color } = args;
      return this.editRaincloudPlot({ target, color });
    }
    const overlayTarget = findLayer(this, args.target ?? this.context.currentMark);
    if (overlayTarget?.derivedBindings?.overlay?.inheritColor) {
      const next = this.editSemantic({ property: `layer[${overlayTarget.id}].derivedBindings.overlay`,
        value: { ...overlayTarget.derivedBindings.overlay, inheritColor: false } });
      return invokeWrappedActionImplementation(encodeColor, next, args);
    }
    if (hasValue) {
      if (COLOR_ENCODING_OPTIONS.some(key => !["target", "value"].includes(key) && args[key] !== undefined)) {
        throw new Error("Constant color accepts only value and target.");
      }
      const value = validateNonEmptyString(args.value, "Color value");
      const { id: target, layer } = resolveTarget(this, args.target,
        APPEARANCE_MARK_TYPES.encodeColor, "color mark");
      const next = layer.encoding?.color === undefined ? this : releaseEncoding(this, target, "color");
      const { method, property } = colorProperty(next, layer);
      return next[method]({ target, [property]: value });
    }
    // An aggregate names a measure, so a color that states one is quantitative.
    // Otherwise the field's values decide, as they do for a position.
    const requestedFieldType = args.fieldType ?? (args.aggregate !== undefined ? "quantitative"
      : overlayTarget === undefined ? "nominal"
      : inferAppearanceFieldType(overlayTarget, findDataset(this, overlayTarget.data)?.values, args.field, "color", ["nominal", "quantitative"], args.scale));
    if (!["nominal", "ordinal"].includes(requestedFieldType)) {
      // A measure color replaces a series color. The series stay split as laid out; each part is painted by its measure.
      const series = overlayTarget?.mark?.type === "bar" &&
        ["nominal", "ordinal"].includes(overlayTarget.encoding?.color?.fieldType);
      return encodeContinuousColor(series ? removeEncoding.call(this, { target: overlayTarget.id, channel: "color" }) : this, {
        ...args,
        fieldType: requestedFieldType
      });
    }
    if (args.aggregate !== undefined) {
      throw new Error("Categorical color does not support aggregate.");
    }
    const fieldType = validateCategoricalFieldType(requestedFieldType);
    resolveTemporalUnit(args, fieldType);
    const { id: target, dataset: sourceDataset, layer } = resolveTarget(
      this,
      args.target,
      APPEARANCE_MARK_TYPES.encodeColor,
      "color mark"
    );
    const dataset = applyRequestedItemMissingPolicy(layer, sourceDataset, args.field);
    // A plot's paths grouped within their colours (a line plot's `groupBy`):
    // a colour the groups would split is the series, and the groups give way
    // to it, as createLinePlot({ groupBy, color }) and editPlot({ color }) draw
    // it (charts/plots.js restateSeries). Groups bound with encodeGroup on a
    // mark are the author's channel and stay.
    const group = layer.encoding?.group?.field;
    if (["line", "area"].includes(layer.mark.type) && plotRecord(this, layer.id)?.options?.groupBy === group &&
      groupGivesWayToColor(dataset.values, group, args.field)) {
      return invokeWrappedActionImplementation(encodeColor, removeEncoding.call(this, { target, channel: "group" }), args);
    }
    const baseline = withoutConstantColor(this, layer);
    assertNoConstantColor(baseline, layer);
    const densityTransform = dataset.transform?.length === 1 &&
      dataset.transform[0].type === "density"
      ? dataset.transform[0]
      : undefined;
    const densitySeriesFields = densityTransform?.placement?.type === "category"
      ? transformGroupFields(densityTransform)
      : [];
    const horizonTransform = findUpstreamTransform(this, dataset, "horizon");
    const horizonColor = horizonTransform !== undefined &&
      horizonTransform.as?.color === args.field &&
      layer.encoding?.group?.field === horizonTransform.as?.group;
    const barGrain = resolveBarGrain(layer);
    if (layer.mark.type === "bar" && barGrain === undefined) {
      throw new Error(
        "Bar color encoding requires a complete histogram encoding or a complete ordinal aggregate encoding."
      );
    }
    const layout = resolveColorLayout(layer, args.layout, barGrain, args.field);
    const createsCenterGroup = layer.mark.type === "area" &&
      layout === "center" && layer.encoding?.group === undefined;
    const ordinaryGroup = layer.mark.type === "area" && !createsCenterGroup &&
      densityTransform === undefined && horizonTransform === undefined;
    if (
      layer.mark.type === "area" &&
      !createsCenterGroup &&
      !ordinaryGroup &&
      (layer.encoding?.group?.field === undefined ||
        layer.encoding.group.field !== args.field) &&
      !densitySeriesFields.includes(args.field) &&
      !horizonColor
    ) {
      // A field the data lacks is that mistake, whatever the mark.
      requireColumn(dataset.values, args.field);
      throw annotateError(new Error(
        "Area color encoding must match an existing group encoding."
      ), { code: "incompatible-resource", reason: "unsupported-request", field: args.field });
    }
    const requestedScale = resolveColorReassignmentScaleOptions(
      this, layer, "color", fieldType,
      resolveColorScaleOptions(args)
    );
    const scale = resolveColorScaleDefinition(this, requestedScale);
    const color = { field: args.field, fieldType, scale: scale.id };
    const lineFallback = validateCategoricalColorConsumer(layer, color, scale);
    // An area coloured by a category without series of its own is split into
    // those series, as an area plot created with the colour is.
    const infersAreaGroup = ordinaryGroup && layer.encoding?.group === undefined &&
      ["ordinal", "band", "point"].includes(scale.type);
    if (layer.mark.type === "line" || ordinaryGroup) {
      validatePathSeriesAppearance(dataset.values, {
        ...layer, encoding: { ...layer.encoding, color,
          ...(infersAreaGroup ? { group: { field: args.field, fieldType: "nominal" } } : {}) }
      }, [...this.semanticSpec.scales.filter(item => item.id !== scale.id), scale]);
    }
    if (lineFallback) {
      readCategoricalLineColor(dataset.values, args.field);
    } else if (layer.mark.type === "rect") {
      readScaleField(dataset.values, args.field, fieldType, {
        allowUnknown: true
      });
    } else if (Object.hasOwn(scale, "unknown")) {
      readScaleField(dataset.values, args.field, fieldType, {
        allowUnknown: true
      });
    } else {
      readNominalField(dataset.values, args.field);
    }

    return withColorLegendReassignment(baseline, layer, scale, candidate => {
      const prepared = baseline === this ? candidate : releaseDetachedEncodingScale(candidate, scale.id);
      let next = layer.mark.type === "bar" || createsCenterGroup || infersAreaGroup
        ? inferSeriesGroup(prepared, layer, args.field, "color")
        : prepared;
      next = applyTemporalUnit(next, target, "color", undefined, layer.encoding?.color).editSemantic({
        property: `layer[${target}].encoding.color.field`,
        value: args.field
      })
        .editSemantic({
          property: `layer[${target}].encoding.color.fieldType`,
          value: fieldType
        })
        .editSemantic({
          property: `layer[${target}].encoding.color.scale`,
          value: scale.id
        });
      if (layout !== undefined && (layer.mark.type === "arc" || horizonTransform !== undefined)) {
        next = next.editSemantic({
          property: `layer[${target}].encoding.color.layout`,
          value: layout
        });
      }
      if (layer.encoding?.color?.aggregate !== undefined) {
        next = next.editSemantic({ property: `layer[${target}].encoding.color.aggregate`, remove: true });
      }
      next = applyEncodingScale(next, scale, requestedScale, {
        reassignment: layer.encoding?.color?.scale === scale.id || !scaleRead(this, scale.id),
        allowTypeChange: true
      });
      next = applyColorLayoutCompanion(next, {
        target,
        layer,
        layout,
        scale,
        field: args.field,
        horizon: horizonTransform !== undefined
      });

      return applyDetachedScaleRematerialization(applyMaterializationPlan(
        next,
        planEncodingRematerialization(next, {
          target,
          channel: "color",
          scale: scale.id
        })
      ), [layer]);
    });
  })
);

export function registerColorEncodingAction(ProgramClass) {
  ProgramClass.prototype.encodeColor = encodeColor;
}
