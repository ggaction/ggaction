import { annotateError, nothingStated, unresolvedResource } from "../../core/diagnostics.js";
import { framePositionScaleId } from "./position/frameScale.js";
import { isPlainObject } from "../../core/immutable.js";
import { editBeneathMarkFilters } from "../data/markFilterScope.js";
import { assertProgramSingleY } from "../../materialization/frameState.js";
import { previewNativePositionFrame } from "./position/resolve.js";
import { storedSelectionSelector } from "../../selectors/selectionResources.js";
import { action } from "../../core/action.js";
import { validateUserId } from "../../core/identifiers.js";
import {
  findDataset,
  findMarkFilterDataset,
  findLayer,
  hasDataset,
  resolveEligibleLayer
} from "../../selectors/index.js";
import { applyMaterializationPlan } from
  "../../materialization/dependencies.js";
import { planDensityRematerialization } from
  "../../materialization/density.js";
import { planDerivedDataRevision } from
  "../../materialization/dataProvenance.js";
import { validateOptions } from "./shared.js";
import { normalizeDensityPlacement } from "../../grammar/density.js";
import { outputFieldList } from "../../grammar/outputFields.js";
import { scaleEditPatch } from "../scales/patch.js";
import { removeOwnedColorLegends } from "../guides/legends/remove.js";
import { rebindDistributionGuides } from "../distributions/revision.js";
import { findSemanticScale } from "../../selectors/scales.js";
import {
  requireDensityField,
  resolveDensityCategoryScaleOptions,
  resolveDensityPositionDefinition,
  resolveDensityScaleOptions,
  resolveDensityTransitionScaleDefinitions
} from "./density/resolve.js";

const OPTIONS = Object.freeze([
  "field", "target", "source", "groupBy", "bandwidth", "extent", "steps",
  "kernel", "normalization", "weight", "as", "densityChannel", "coordinate",
  "valueScale", "densityScale", "xScale", "yScale", "placement"
]);
const EDIT_OPTIONS = Object.freeze([
  "target", "source", "field", "groupBy", "bandwidth", "extent", "steps",
  "kernel", "normalization", "weight", "densityChannel", "valueScale", "xScale", "yScale", "placement"
]);
const EDITABLE = Object.freeze(EDIT_OPTIONS.filter(option => option !== "target"));
const SCALE_PROPERTIES = Object.freeze([
  "type", "domain", "range", "nice", "zero", "clamp", "reverse",
  "base", "exponent", "constant", "paddingInner", "paddingOuter",
  "padding", "align", "interpolate", "midpoint", "unknown"
]);

function replaceScaleDefinition(program, id, definition) {
  const current = findSemanticScale(program, id);
  let next = program;
  for (const property of SCALE_PROPERTIES) {
    if (Object.hasOwn(current, property) && !Object.hasOwn(definition, property)) {
      next = next.editSemantic({ property: `scale[${id}].${property}`, remove: true });
    }
  }
  for (const property of SCALE_PROPERTIES) {
    if (!Object.hasOwn(definition, property)) continue;
    next = next.editSemantic({
      property: `scale[${id}].${property}`,
      value: definition[property]
    });
  }
  return next;
}

function replaceDensityPositions(program, layerId, definition) {
  let next = program;
  for (const channel of ["x", "y"]) {
    const value = definition[channel];
    for (const [property, propertyValue] of Object.entries({
      field: value.field,
      fieldType: value.fieldType,
      scale: typeof value.scale === "string" ? value.scale : value.scale.id
    })) {
      next = next.editSemantic({
        property: `layer[${layerId}].encoding.${channel}.${property}`,
        value: propertyValue
      });
    }
  }
  return next;
}

function findArea(program, requested) {
  const areas = program.semanticSpec.layers.filter(layer => layer.mark?.type === "area");
  if (requested !== undefined) {
    const id = validateUserId(requested, "Density target id");
    const selected = findLayer(program, id);
    if (selected === undefined || !areas.includes(selected)) {
      throw new Error(`Unknown density area target "${id}".`);
    }
    return selected;
  }
  const current = findLayer(program, program.context.currentMark);
  if (current !== undefined && areas.includes(current)) return current;
  if (areas.length === 1) return areas[0];
  throw unresolvedResource(areas.length === 0 ? "encodeDensity requires an eligible area mark." : "encodeDensity target is ambiguous; provide target.",
    areas.map(layer => layer.id), { optionPath: "target", make: "createAreaMark" });
}

function applyDensityPosition(program, layerId, definition, groupBy) {
  const withCoordinate = value => ({
    target: layerId,
    field: value.field,
    fieldType: value.fieldType,
    scale: value.scale,
    ...(value.coordinate === undefined ? {} : { coordinate: value.coordinate })
  });
  let next = program
    .encodeX(withCoordinate(definition.x))
    .encodeY(withCoordinate(definition.y));
  if (groupBy !== undefined) {
    next = next.encodeGroup({ target: layerId, field: groupBy });
  }
  return next;
}

// A density names its scales for their roles (`valueScale`, `densityScale`)
// and, as every other plot does, for the channel each stands on (`xScale`,
// `yScale`): the channel word is the role's scale on that channel.
export function densityScaleWords(args, densityChannel, operation) {
  const roles = { [densityChannel]: "densityScale", [densityChannel === "x" ? "y" : "x"]: "valueScale" };
  let read = args;
  for (const channel of ["x", "y"]) {
    const word = `${channel}Scale`;
    if (!Object.hasOwn(args, word)) continue;
    const role = roles[channel];
    if (Object.hasOwn(args, role)) {
      throw annotateError(new Error(`${operation} names the ${channel} scale twice, as ${word} and as ${role}: say it once.`),
        { code: "invalid-option", reason: "option-renamed", optionPath: word, candidates: [role], use: operation });
    }
    const { [word]: said, ...rest } = read;
    read = { ...rest, [role]: said };
  }
  return read;
}

export function resolveDensityCreation(program, layer, args) {
  const field = requireDensityField(args.field, "Density field");
  const groupBy = args.groupBy === undefined || args.groupBy === false
    ? undefined
    : requireDensityField(args.groupBy, "Density groupBy");
  const source = validateUserId(
    args.source ?? layer.data,
    "Density source dataset id"
  );
  if (!hasDataset(program, source)) {
    throw new Error(`Unknown density source dataset "${source}".`);
  }
  if (["x", "y", "y2", "group"].some(channel =>
    layer.encoding?.[channel] !== undefined
  )) {
    throw new Error(
      `Density area target "${layer.id}" already has positional or group encodings.`
    );
  }
  const categoryPlacement = args.placement?.type === "category";
  const densityChannel = args.densityChannel ?? (categoryPlacement ? "x" : "y");
  if (!["x", "y"].includes(densityChannel)) {
    throw new Error(`Unsupported densityChannel "${densityChannel}".`);
  }
  args = densityScaleWords(args, densityChannel, "encodeDensity");
  // Output fields as a list [value, density] or by role { value, density },
  // as the density data reads them.
  const defaultOutput = [`${field}_value`, `${field}_density`];
  const output = outputFieldList(args.as, ["value", "density"], defaultOutput) ?? defaultOutput;
  if (!Array.isArray(output) || output.length !== 2) {
    throw new TypeError("Density as must contain value and density field names.");
  }
  const derivedId = `${layer.id}DensityData`;
  if (hasDataset(program, derivedId)) {
    throw new Error(`Dataset "${derivedId}" already exists.`);
  }
  // A scale the frame already has for a position is read as it stands; the
  // defaults are those of a scale this density makes for itself.
  const framed = (channel, said, fieldType = "quantitative") => said?.id !== undefined || (said !== undefined && !isPlainObject(said)) ? said
    : (id => id === undefined ? said : { ...said, id })(
      framePositionScaleId(program, { coordinate: args.coordinate ?? layer.coordinate, channel, fieldType }));
  const valueScale = resolveDensityScaleOptions(
    framed(densityChannel === "x" ? "y" : "x", args.valueScale),
    { nice: false, zero: false },
    "Density valueScale", program
  );
  const placement = args.placement === undefined
    ? undefined
    : normalizeDensityPlacement(args.placement, {
        densityChannel,
        groupBy,
        categoryField: groupBy ?? `${layer.id}DensityCategory`
      });
  if (placement !== undefined && args.densityScale !== undefined) {
    throw new Error(
      "Density category placement cannot be combined with densityScale."
    );
  }
  const densityScale = placement === undefined
    ? resolveDensityScaleOptions(
        framed(densityChannel, args.densityScale),
        { nice: true, zero: true },
        "Density densityScale", program
      )
    : undefined;
  const placementScale = placement === undefined
    ? undefined
    : resolveDensityCategoryScaleOptions(framed(densityChannel, args.placement.scale, "nominal"));

  const dataArgs = {
    id: derivedId,
    source,
    field,
    ...(groupBy === undefined ? {} : { groupBy }),
    ...(args.bandwidth === undefined ? {} : { bandwidth: args.bandwidth }),
    ...(args.extent === undefined ? {} : { extent: args.extent }),
    ...(args.steps === undefined ? {} : { steps: args.steps }),
    ...(args.kernel === undefined ? {} : { kernel: args.kernel }),
    ...(args.normalization === undefined
      ? {}
      : { normalization: args.normalization }),
    ...(args.weight === undefined ? {} : { weight: args.weight }),
    ...(args.as === undefined ? {} : { as: output }),
    ...(placement === undefined ? {} : { placement })
  };
  const definition = resolveDensityPositionDefinition({ layer: { densityChannel }, output, groupBy, placement,
    coordinate: args.coordinate, valueScale, densityScale, placementScale });
  return { derivedId, groupBy, placement, dataArgs, definition };
}

const encodeDensity = /* @__PURE__ */ action(
  {
    op: "encodeDensity",
    description: "Derive and encode a baseline or categorical kernel-density area."
  },
  function (args = {}) {
    validateOptions(args, OPTIONS, "encodeDensity");
    const layer = findArea(this, args.target);
    // Said again on an area that already draws a density, the encoder revises
    // that density: what it leaves out stays, as with every other encoder.
    if (isDensityArea(this, layer)) {
      const fixed = Object.keys(args).filter(key => !EDIT_OPTIONS.includes(key));
      if (fixed.length > 0) {
        throw annotateError(new Error(
          `Density area target "${layer.id}" already draws a density; ${fixed.join(", ")} can only be set when it is created. ` +
          `Restate only ${EDITABLE.join(", ")}, or remove the mark and encode it again.`
        ), { code: "invalid-option", resourceId: layer.id, optionPath: fixed[0], candidates: EDITABLE });
      }
      return this.editDensity({ ...args, target: layer.id });
    }
    const { derivedId, groupBy, placement, dataArgs, definition } = resolveDensityCreation(this, layer, args);
    assertProgramSingleY(previewNativePositionFrame(this, { ...layer, data: derivedId }, args.coordinate, definition), { allowIncomplete: true });
    let next = placement === undefined
      ? this.createDensityData(dataArgs)
      : this.createCategoricalDensityData(dataArgs);
    next = next
      .editSemantic({
        property: `layer[${layer.id}].data`,
        value: derivedId
      });
    next = applyDensityPosition(next, layer.id, definition, groupBy);
    return next.rematerializeAreaMark({ id: layer.id });
  }
);

function isDensityArea(program, layer) {
  const filtered = findMarkFilterDataset(program, layer);
  const dataset = findDataset(program, filtered?.source ?? layer.data);
  return layer.mark?.type === "area" && dataset?.transform?.length === 1 && dataset.transform[0].type === "density";
}

function findDensityArea(program, requested) {
  const target = requested === undefined
    ? undefined
    : validateUserId(requested, "Density target id");
  return resolveEligibleLayer(program, {
    target,
    label: "density area",
    predicate(layer) {
      // A filtered density area is still the density area behind its filter.
      const filtered = findMarkFilterDataset(program, layer);
      const dataset = findDataset(program, filtered?.source ?? layer.data);
      return layer.mark?.type === "area" &&
        dataset?.transform?.length === 1 &&
        dataset.transform[0].type === "density";
    }
  });
}

function densityCategoryField(layer, transform, groupBy) {
  if (transform.placement === undefined) return undefined;
  if (transform.placement.categoryField !== transform.groupBy) {
    return transform.placement.categoryField;
  }
  return groupBy ?? `${layer.id}DensityCategory`;
}

function assertGroupingSelectionCompatibility(program, layer, changesGroup) {
  if (!changesGroup) return;
  const referenced = Object.entries(
    program.materializationConfigs.selections ?? {}
  ).find(([, selection]) =>
    selection.target === layer.id &&
    ["group", "color"].includes(storedSelectionSelector(program, selection).channel)
  );
  if (referenced !== undefined) {
    throw new Error(
      `editDensity cannot change groupBy while selection "${referenced[0]}" ` +
      `references ${storedSelectionSelector(program, referenced[1]).channel}.`
    );
  }
}

const editDensity = /* @__PURE__ */ action(
  {
    op: "editDensity",
    description: "Revise one density transform and rematerialize its consumers."
  },
  function (args = {}) {
    validateOptions(args, EDIT_OPTIONS, "editDensity");
    if (!EDITABLE.some(option => Object.hasOwn(args, option))) {
      throw nothingStated(new Error("editDensity requires at least one density option."));
    }
    const layer = findDensityArea(this, args.target);
    const beneath = editBeneathMarkFilters(this, layer.id, "editDensity",
      program => program.editDensity({ ...args, target: layer.id }));
    if (beneath !== undefined) return beneath;
    const previous = findDataset(this, layer.data);
    const transform = previous.transform[0];
    const source = Object.hasOwn(args, "source")
      ? validateUserId(args.source, "Density source dataset id")
      : previous.source;
    const field = Object.hasOwn(args, "field")
      ? requireDensityField(args.field, "Density field")
      : transform.field;
    const groupBy = Object.hasOwn(args, "groupBy")
      ? args.groupBy === false
        ? undefined
        : requireDensityField(args.groupBy, "Density groupBy")
      : transform.groupBy;
    const changesGroup = groupBy !== transform.groupBy;
    assertGroupingSelectionCompatibility(this, layer, changesGroup);
    const currentDensityChannel = transform.placement?.channel ?? (
      layer.encoding.x.field === transform.as[1] ? "x" : "y"
    );
    const changesPlacementMode = Object.hasOwn(args, "placement") &&
      (transform.placement === undefined) !==
        (args.placement?.type === "baseline");
    const densityChannel = Object.hasOwn(args, "densityChannel")
      ? args.densityChannel
      : changesPlacementMode
        ? currentDensityChannel === "x" ? "y" : "x"
        : currentDensityChannel;
    if (!["x", "y"].includes(densityChannel)) {
      throw new Error(`Unsupported densityChannel "${densityChannel}".`);
    }
    args = densityScaleWords(args, densityChannel, "editDensity");
    if (Object.hasOwn(args, "densityScale")) {
      const word = `${densityChannel}Scale`;
      throw annotateError(new Error(`editDensity revises the value scale; the density scale (${word}) is the ${densityChannel} scale of the chart.`),
        { code: "invalid-option", reason: "unsupported-request", optionPath: word, use: `edit${densityChannel.toUpperCase()}Scale` });
    }
    const changesDensityChannel = densityChannel !== currentDensityChannel;
    const categoryField = densityCategoryField(layer, transform, groupBy);
    const requestedPlacement = Object.hasOwn(args, "placement")
      ? normalizeDensityPlacement(args.placement, {
          densityChannel,
          groupBy,
          categoryField: categoryField ?? groupBy ??
            `${layer.id}DensityCategory`
        })
      : transform.placement === undefined
        ? transform.placement
        : !changesGroup && !changesDensityChannel
          ? transform.placement
          : normalizeDensityPlacement({
            type: "category",
            ...(transform.placement.side === undefined
              ? {}
              : { side: transform.placement.side }),
            width: transform.placement.width,
            ...(transform.placement.series === undefined
              ? {}
              : { series: transform.placement.series }),
            ...(transform.placement.split === undefined
              ? {}
              : { split: transform.placement.split })
          }, {
            densityChannel,
            groupBy,
            categoryField
          });
    const colorField = layer.encoding?.color?.field;
    const colorFollowsGroup = transform.groupBy !== undefined &&
      colorField === transform.groupBy;
    const availableColorFields = [
      groupBy,
      requestedPlacement?.series?.field,
      requestedPlacement?.split?.field
    ].filter(Boolean);
    if (
      colorField !== undefined &&
      !colorFollowsGroup &&
      !availableColorFields.includes(colorField)
    ) {
      throw new Error(
        `editDensity placement would remove color field "${colorField}" from the density series.`
      );
    }
    const revision = planDerivedDataRevision(this, {
      owner: layer.id,
      role: "DensityData",
      previous: previous.id,
      consumers: [layer.id]
    });
    const option = property => Object.hasOwn(args, property)
      ? args[property]
      : transform[property];
    const weight = option("weight");

    const dataArgs = {
      id: revision.id,
      source,
      field,
      ...(groupBy === undefined
        ? {}
        : { groupBy }),
      bandwidth: option("bandwidth"),
      extent: option("extent"),
      steps: option("steps"),
      kernel: option("kernel") ?? "gaussian",
      normalization: option("normalization") ?? "unit",
      as: transform.as,
      ...(weight === undefined || weight === false ? {} : { weight }),
      ...(requestedPlacement === undefined
        ? {}
        : { placement: requestedPlacement })
    };
    const rebuildsPositions = changesPlacementMode || changesDensityChannel;
    const applyEdit = program => {
      let next = requestedPlacement === undefined
        ? program.createDensityData(dataArgs)
        : program.createCategoricalDensityData(dataArgs);
      next = next.rebindLayerData(revision.rebinds[0])
        .releaseDerivedData(revision.release);

      if (changesGroup) {
        if (groupBy === undefined) {
          if (findLayer(next, layer.id).encoding?.group !== undefined) {
            next = next.editSemantic({
              property: `layer[${layer.id}].encoding.group`,
              remove: true
            });
          }
          if (colorFollowsGroup) {
            next = next.editSemantic({
              property: `layer[${layer.id}].encoding.color`,
              remove: true
            });
            next = removeOwnedColorLegends(next, layer.id);
          }
        } else {
          next = next
            .editSemantic({
              property: `layer[${layer.id}].encoding.group.field`,
              value: groupBy
            })
            .editSemantic({
              property: `layer[${layer.id}].encoding.group.fieldType`,
              value: "nominal"
            });
          if (colorFollowsGroup) {
            next = next.editSemantic({
              property: `layer[${layer.id}].encoding.color.field`,
              value: groupBy
            });
          }
        }
        if (
          requestedPlacement !== undefined &&
          transform.placement?.categoryField !== requestedPlacement.categoryField
        ) {
          next = next.editSemantic({
            property: `layer[${layer.id}].encoding.${requestedPlacement.channel}.field`,
            value: requestedPlacement.categoryField
          });
        }
      }

      if (rebuildsPositions) {
        const xScaleId = layer.encoding?.x?.scale;
        const yScaleId = layer.encoding?.y?.scale;
        const scaleDefinitions = resolveDensityTransitionScaleDefinitions(
          program,
          layer,
          transform,
          requestedPlacement,
          args.placement,
          args.valueScale,
          densityChannel
        );
        if (
          args.placement?.scale?.id !== undefined &&
          args.placement.scale.id !== layer.encoding[requestedPlacement.channel].scale
        ) {
          throw new Error("editDensity placement scale cannot change its id.");
        }
        next = replaceScaleDefinition(next, xScaleId, scaleDefinitions.x);
        next = replaceScaleDefinition(next, yScaleId, scaleDefinitions.y);
        const valueChannel = densityChannel === "x" ? "y" : "x";
        const definition = resolveDensityPositionDefinition({
          layer: { densityChannel },
          output: transform.as,
          groupBy,
          placement: requestedPlacement,
          coordinate: layer.coordinate,
          valueScale: {
            ...scaleDefinitions[valueChannel],
            id: valueChannel === "y" ? yScaleId : xScaleId
          },
          densityScale: requestedPlacement === undefined
            ? {
                ...scaleDefinitions[densityChannel],
                id: densityChannel === "x" ? xScaleId : yScaleId
              }
            : undefined,
          placementScale: requestedPlacement === undefined
            ? undefined
            : {
                ...scaleDefinitions[requestedPlacement.channel],
                id: requestedPlacement.channel === "x" ? xScaleId : yScaleId
              }
        });
        next = replaceDensityPositions(next, layer.id, definition);
        next = next.rematerializeScale({ id: xScaleId, marks: false, guides: false })
          .rematerializeScale({ id: yScaleId, marks: false, guides: false });
        const oldValueChannel = currentDensityChannel === "x" ? "y" : "x";
        next = rebindDistributionGuides(next, {
          oldXScale: xScaleId,
          oldYScale: yScaleId,
          newXScale: xScaleId,
          newYScale: yScaleId,
          oldXTitle: oldValueChannel === "x"
            ? transform.field
            : transform.placement?.categoryField ?? transform.as[1],
          oldYTitle: oldValueChannel === "y"
            ? transform.field
            : transform.placement?.categoryField ?? transform.as[1],
          newXTitle: valueChannel === "x"
            ? field
            : requestedPlacement?.categoryField ?? transform.as[1],
          newYTitle: valueChannel === "y"
            ? field
            : requestedPlacement?.categoryField ?? transform.as[1],
          oldMeasureChannel: oldValueChannel,
          newMeasureChannel: valueChannel
        });
      } else if (
        requestedPlacement !== undefined &&
        Object.hasOwn(args.placement ?? {}, "scale")
      ) {
        const channel = requestedPlacement.channel;
        const scaleId = layer.encoding[channel].scale;
        const requestedScale = resolveDensityCategoryScaleOptions(
          args.placement.scale,
          scaleId
        );
        if (requestedScale.id !== scaleId) {
          throw new Error("editDensity placement scale cannot change its id.");
        }
        next = next.editScale(scaleEditPatch(scaleId, requestedScale));
      }
      if (!rebuildsPositions && Object.hasOwn(args, "valueScale")) {
        const valueChannel = densityChannel === "x" ? "y" : "x";
        const scaleId = layer.encoding[valueChannel].scale;
        if (args.valueScale?.id !== undefined && args.valueScale.id !== scaleId) {
          throw new Error("editDensity value scale cannot change its id.");
        }
        next = next.editScale(scaleEditPatch(scaleId, {
          ...args.valueScale,
          id: scaleId
        }));
      }

      next = applyMaterializationPlan(
        next,
        planDensityRematerialization(next, layer.id)
      );
      if (
        changesGroup &&
        colorFollowsGroup &&
        groupBy !== undefined &&
        Object.values(next.guideConfigs.legend ?? {})
          .some(config => config?.target === layer.id)
      ) {
        next = next.rematerializeLegend();
      }
      return next;
    };
    return applyEdit(this);
  }
);

export function registerDensityEncodingAction(ProgramClass) {
  ProgramClass.prototype.encodeDensity = encodeDensity;
  ProgramClass.prototype.editDensity = editDensity;
}
