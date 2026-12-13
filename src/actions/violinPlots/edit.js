import { nothingStated } from "../../core/diagnostics.js";
import { editBeneathMarkFilters } from "../data/markFilterScope.js";
import { storedSelectionSelector } from "../../selectors/selectionResources.js";
import { action } from "../../core/action.js";
import { validateUserId } from "../../core/identifiers.js";
import { validateKeys } from "../../core/validation.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer, resolveConfiguredOwner } from "../../selectors/layers.js";
import { rebindDistributionGuides } from "../distributions/revision.js";
import { distributionSeriesField, placeSeriesPart, releaseSeriesPart, releaseSeriesScale } from "../distributions/series.js";
import {
  resolveViolinDensity,
  resolveViolinRoles,
  resolveViolinSplit
} from "./create.js";

const OPERATION = "editViolinPlot";
const OPTIONS = Object.freeze([
  "target", "data", "x", "y", "split", "density"
]);



function currentPosition(owner, current, channel) {
  const categorical = current.orientation === "vertical"
    ? channel === "x"
    : channel === "y";
  return {
    field: categorical ? current.category : current.value,
    fieldType: categorical ? current.categoryType : "quantitative",
    scale: { id: owner.encoding[channel].scale }
  };
}

function requestedScale(args, channel, expectedId) {
  if (!Object.hasOwn(args, channel) || typeof args[channel] !== "object") {
    return undefined;
  }
  const scale = args[channel].scale;
  if (scale === undefined) return undefined;
  if (scale.id !== undefined && scale.id !== expectedId) {
    throw new Error(`${OPERATION} ${channel} scale cannot change its id.`);
  }
  const { id: _id, ...definition } = scale;
  void _id;
  return definition;
}

function assertSplitSelectionCompatibility(program, owner, changesSplit) {
  if (!changesSplit) return;
  const referenced = Object.entries(
    program.materializationConfigs.selections ?? {}
  ).find(([, selection]) =>
    selection.target === owner.id && storedSelectionSelector(program, selection).channel === "color"
  );
  if (referenced !== undefined) {
    throw new Error(
      `${OPERATION} cannot change split while selection "${referenced[0]}" ` +
      "references color."
    );
  }
}

export const editViolinPlot = /* @__PURE__ */ action(
  {
    op: OPERATION,
    description: "Revise one violin plot's data and statistical roles."
  },
  function (args = {}) {
    validateKeys(args, OPTIONS, OPERATION);
    if (!OPTIONS.slice(1).some(key => Object.hasOwn(args, key))) {
      throw nothingStated(new Error(`${OPERATION} requires at least one violin-plot option.`));
    }
    const owner = resolveConfiguredOwner(this, args.target, { config: "violinPlot", operation: OPERATION, kind: "violin", materialized: true }, validateUserId);
    const beneath = editBeneathMarkFilters(this, owner.id, OPERATION,
      program => program.editViolinPlot({ ...args, target: owner.id }));
    if (beneath !== undefined) return beneath;
    const current = this.markConfigs[owner.id].violinPlot;
    const source = Object.hasOwn(args, "data")
      ? validateUserId(args.data, "Violin-plot data id")
      : current.source;
    const dataset = findDataset(this, source);
    if (dataset === undefined) {
      throw new Error(`Unknown violin-plot data "${source}".`);
    }
    const roles = resolveViolinRoles(
      dataset,
      Object.hasOwn(args, "x") ? args.x : currentPosition(owner, current, "x"),
      Object.hasOwn(args, "y") ? args.y : currentPosition(owner, current, "y"),
      OPERATION
    );
    const split = Object.hasOwn(args, "split")
      ? resolveViolinSplit(args.split, roles.category, OPERATION, {
          removable: true
        })
      : current.split;
    if (split?.field === roles.category.field) {
      throw new Error(
        `${OPERATION} split field must differ from its category field.`
      );
    }
    const density = resolveViolinDensity(args.density, current.density, OPERATION);
    const changesSplit = split?.field !== current.split?.field;
    assertSplitSelectionCompatibility(this, owner, changesSplit);
    if (current.colorRole === "split" && split === undefined) {
      throw new Error(
        `${OPERATION} cannot remove split while color encodes the split field.`
      );
    }

    const categoryChannel = roles.orientation === "vertical" ? "x" : "y";
    const valueChannel = roles.orientation === "vertical" ? "y" : "x";
    const categoryScale = requestedScale(
      args, categoryChannel, owner.encoding[categoryChannel].scale
    );
    const valueScale = requestedScale(
      args, valueChannel, owner.encoding[valueChannel].scale
    );
    const { width, side, ...densityOptions } = density;
    // The colour names the series unless it names the category or the split;
    // a revised category or split can make a series of it or take it away.
    // A colour on the split follows the split to its new field.
    const color = current.colorRole === "split" && owner.encoding?.color !== undefined
      ? { ...owner.encoding.color, field: split?.field } : owner.encoding?.color;
    const series = distributionSeriesField(color, [roles.category.field, split?.field].filter(Boolean));
    const movesSeries = current.series !== series ||
      (series !== undefined && roles.orientation !== current.orientation);
    let next = movesSeries && current.series !== undefined ? releaseSeriesPart(this, owner.id) : this;
    if (current.colorRole === "split" && changesSplit) {
      next = next.editSemantic({
        property: `layer[${owner.id}].encoding.color.field`,
        value: split.field
      });
    }
    next = next.editDensity({
      target: owner.id,
      source,
      field: roles.value.field,
      groupBy: roles.category.field,
      densityChannel: roles.densityChannel,
      ...densityOptions,
      ...(valueScale === undefined ? {} : { valueScale }),
      placement: {
        type: "category",
        ...(side === undefined ? {} : { side }),
        width,
        ...(series === undefined ? {} : { series: { field: series } }),
        ...(split === undefined ? {} : { split }),
        ...(categoryScale === undefined ? {} : { scale: categoryScale })
      }
    });
    if (movesSeries) {
      next = series === undefined ? releaseSeriesScale(next, owner.id)
        : placeSeriesPart(next, owner.id, { ownerId: owner.id, series, color, orientation: roles.orientation });
    }
    next = rebindDistributionGuides(next, {
      oldXScale: owner.encoding.x.scale,
      oldYScale: owner.encoding.y.scale,
      newXScale: owner.encoding.x.scale,
      newYScale: owner.encoding.y.scale,
      oldXTitle: current.orientation === "vertical" ? current.category : current.value,
      oldYTitle: current.orientation === "vertical" ? current.value : current.category,
      newXTitle: roles.x.field,
      newYTitle: roles.y.field,
      oldMeasureChannel: current.orientation === "vertical" ? "y" : "x",
      newMeasureChannel: valueChannel
    });
    const revisedLayer = findLayer(next, owner.id);
    const transform = findDataset(next, revisedLayer.data).transform[0];
    const { series: _series, ...unsplit } = current;
    void _series;
    next = next._withMarkConfig(owner.id, {
      ...next.markConfigs[owner.id],
      violinPlot: {
        ...unsplit,
        ...(series === undefined ? {} : { series }),
        colorRole: color?.field === undefined ? undefined : color.field === roles.category.field ? "category"
          : color.field === split?.field ? "split" : "series",
        materialized: true,
        source,
        orientation: roles.orientation,
        category: roles.category.field,
        categoryType: roles.category.fieldType,
        value: roles.value.field,
        split: transform.placement.split,
        density: {
          bandwidth: transform.bandwidth,
          extent: transform.extent,
          steps: transform.steps,
          kernel: transform.kernel,
          normalization: transform.normalization,
          ...(transform.weight === undefined ? {} : { weight: transform.weight }),
          width: transform.placement.width,
          side: transform.placement.side
        }
      }
    });
    return next._withContext({ currentMark: owner.id, currentData: source });
  }
);
