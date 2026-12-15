import { isPlainObject } from "../../core/immutable.js";
import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";
import { geoLabelDataset } from "../../materialization/geo/labels.js";
import { geoFeatureDataset } from "../../materialization/geo/featureDataset.js";
import { editScaleForEncoding } from "../scales/edit.js";
import { collectResourceReferences } from "../../core/resourceReferences.js";
import { removeScale } from "../resources/remove.js";
import { cartesianAxisOwners } from "../../selectors/axes.js";
import { isSourceOwnedText } from "../../grammar/text.js";
import { validateUserId } from "../../core/identifiers.js";
import { findDataset } from "../../selectors/datasets.js";
import { resolveEligibleLayer } from "../../selectors/layers.js";
import { hasMaterializedLegend } from "../../materialization/legends.js";
import { applyDetachedScaleRematerialization, applyMaterializationPlan } from "../../materialization/dependencies.js";
import { planEncodingRematerialization } from "../../materialization/encodings.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { validateOptionObject } from "../../core/validation.js";
import { getMarkGraphicTypes, getPositionChannelDefinition } from "../../core/vocabulary.js";
import { DEFAULT_TICK_COUNT } from "../guides/tickValues.js";
import { advisedError, annotateError, withGuidance } from "../../core/diagnostics.js";
import { assertEncodingSelectionCompatibility } from "../../materialization/selection/compatibility.js";
import { storedSelectionSelector } from "../../selectors/selectionResources.js";

export function validateOptions(args, supported, operation) {
  validateOptionObject(args, supported, operation);
}

export function setEncodingProperties(
  program,
  target,
  channel,
  properties
) {
  let next = program;
  for (const [property, value] of Object.entries(properties)) {
    next = next.editSemantic({
      property: `layer[${target}].encoding.${channel}.${property}`,
      value
    });
  }
  return next;
}

export { applyDetachedScaleRematerialization };

export function rematerializeEncoding(program, target, channel, scale, previousLayer) {
  const next = applyMaterializationPlan(
    program,
    planEncodingRematerialization(program, { target, channel, scale })
  );
  return previousLayer === undefined
    ? next
    : applyDetachedScaleRematerialization(next, [previousLayer]);
}

export function clearMarkGraphic(program, target) {
  const graphic = program.graphicSpec.objects[target];
  if (graphic === undefined) return program;
  const collection = graphic.type === "collection";
  return program.editGraphics({
    target,
    property: collection ? "items" : "length",
    value: collection ? [] : 0
  });
}


export function resolveReassignmentScaleOptions(encoding, options) {
  if (encoding?.scale === undefined || options?.id !== undefined) return options;
  return { ...options, id: encoding.scale };
}

// A fixed-to-field transition may reuse a detached named channel scale with
// changed options. Recreate it through the existing resource owner, preserving
// the resolved definition's omitted defaults and never touching live consumers.
export function releaseDetachedEncodingScale(program, id) {
  if (findSemanticScale(program, id) === undefined ||
      collectResourceReferences(program, { kind: "scale", id }).some(ref => ref.strength === "live")) return program;
  return removeScale.call(program, { id });
}

// An encoding a stored selection reads stays while the selection does: the
// refusal names the selection and the call that removes it.
export function assertEncodingReleasable(program, target, channels) {
  try {
    assertEncodingSelectionCompatibility(program, target, channels);
  } catch (error) {
    const reader = Object.entries(program.materializationConfigs.selections ?? {}).find(([, selection]) =>
      selection.target === target && channels.includes(storedSelectionSelector(program, selection).channel));
    if (reader === undefined) throw error;
    throw withGuidance(error, `Call removeMarkSelection({ selection: "${reader[0]}" }) first, then repeat this call.`,
      { code: "incompatible-resource", reason: "selection-reference", resourceId: reader[0], use: "removeMarkSelection" });
  }
}

/**
 * Whether an encoding reads the scale. A scale no encoding reads any more (its
 * encoding was removed) is free to take the type a new field needs: the
 * encoding comes back as it would on a chart that never had the old one.
 */
export function scaleRead(program, id) {
  const reads = value => value !== null && typeof value === "object" &&
    (value.scale === id || Object.values(value).some(reads));
  return program.semanticSpec.layers.some(layer => reads(layer.encoding ?? {}) || reads(layer.conditionals ?? {}));
}

// The marks whose encodings read the scale `id`.
function scaleReaders(program, id) {
  const reads = value => value !== null && typeof value === "object" &&
    (value.scale === id || Object.values(value).some(reads));
  return program.semanticSpec.layers.filter(layer => reads(layer.encoding ?? {}) || reads(layer.conditionals ?? {}))
    .map(layer => layer.id);
}

export function applyEncodingScale(
  program,
  definition,
  options = {},
  { reassignment = false, allowTypeChange = false, use } = {}
) {
  const existing = findSemanticScale(program, definition.id);
  if (existing === undefined) {
    return program.createScale(definition);
  }
  if (existing.type !== definition.type) {
    if (reassignment && allowTypeChange) return editScaleForEncoding(program, { ...definition });
    // A point scale read as bands keeps every reader where it stood.
    if (existing.type === "point" && definition.type === "band") return editScaleForEncoding(program, { ...definition });
    // Other marks read this scale as the type it has: the new field takes a scale of its own.
    throw annotateError(advisedError(
      `Scale "${definition.id}" cannot change type from "${existing.type}" to "${definition.type}". ` +
      `Other encodings read scale "${definition.id}" as ${existing.type}.`,
      ` To give this one a scale of its own, pass scale: { id: "<new id>" }.`
    ), { code: "incompatible-resource", reason: "shared-scale", resourceId: definition.id,
      dependencies: scaleReaders(program, definition.id), ...(use === undefined ? {} : { use }) });
  }

  const patch = { id: definition.id };
  for (const property of [
    "domain", "range", "emptyDomain", "nice", "zero", "clamp", "reverse",
    "base", "exponent", "constant", "paddingInner", "paddingOuter",
    "padding", "align", "unknown", "interpolate", "whitePoint", "gamma", "radialMapping"
  ]) {
    if (Object.hasOwn(options, property)) patch[property] = definition[property];
  }
  if (Object.hasOwn(options, "palette")) patch.range = definition.range;

  return Object.keys(patch).length === 1 || !reassignment
    ? program.createScale(definition)
    : editScaleForEncoding(program, patch);
}

export function resolvePositionGuideRebinding(
  program,
  channel,
  previousScale,
  nextScale,
  target
) {
  const definition = getPositionChannelDefinition(channel);
  if (definition?.guideChannel === undefined) return undefined;
  if (previousScale === undefined || previousScale === nextScale) return undefined;

  const owners = ["x", "y"].includes(definition.guideChannel)
    ? cartesianAxisOwners(program).filter(owner => owner.channel === definition.guideChannel)
    : [{ id: definition.guideChannel, semantic: program.semanticSpec.guides.axis?.[definition.guideChannel] }];
  const direction = definition.gridDirection;
  const grid = program.semanticSpec.guides.grid?.[direction];
  const ownsGrid = grid?.scale === previousScale;
  const affected = owners.filter(owner => [previousScale, nextScale].includes(owner.semantic?.scale));
  if (!affected.length && !ownsGrid) return undefined;
  const remaining = program.semanticSpec.layers.some(layer => layer.id !== target &&
    !isSourceOwnedText(layer) && layer.encoding?.[channel]?.scale === previousScale);
  if ((affected.some(owner => owner.semantic?.scale === previousScale) || ownsGrid) && remaining) {
    throw new Error(`Cannot rebind ${channel} guides from shared scale "${previousScale}" while it has other consumers.`);
  }
  return { affected, ownsGrid, direction };
}

// An axis shows a discrete scale one tick per category and a continuous scale
// by count. Ticks the scale inferred follow it to another kind; a list the
// caller wrote stays theirs.
function fitAxisToScale(program, axisId, resolved) {
  let next = program;
  const previousAxisConfig = next.guideConfigs.axis?.[axisId];
  const previousTicks = previousAxisConfig?.ticks;
  const previousLabels = previousAxisConfig?.labels;
  const labelsFollowTicks = previousTicks !== undefined &&
    previousLabels !== undefined &&
    previousTicks.mode === previousLabels.mode &&
    (previousTicks.mode === "count"
      ? previousTicks.count === previousLabels.count
      : previousTicks.values?.length === previousLabels.values?.length &&
        previousTicks.values.every(
          (value, index) => Object.is(value, previousLabels.values[index])
        ));
  const discrete = ["ordinal", "band", "point"].includes(resolved?.type);
  const fit = config => {
    if (config === undefined) return config;
    if (discrete && config.mode !== "values") {
      const fitted = { ...config, mode: "values", values: resolved.domain, inferredValues: true };
      delete fitted.count;
      return fitted;
    }
    if (!discrete && config.mode === "values" && config.inferredValues === true) {
      const fitted = { ...config, mode: "count", count: DEFAULT_TICK_COUNT, inferredValues: true };
      delete fitted.values;
      return fitted;
    }
    return discrete && config.inferredValues === true ? { ...config, values: resolved.domain } : config;
  };
  const ticks = fit(previousTicks);
  if (ticks !== previousTicks) next = next._withGuideConfig(axisId, "ticks", ticks);
  if (previousLabels !== undefined && labelsFollowTicks) {
    const labels = {
      ...next.guideConfigs.axis[axisId].labels,
      mode: ticks.mode,
      inferredValues: ticks.inferredValues === true,
      ...(ticks.mode === "values"
        ? { values: ticks.values }
        : { count: ticks.count })
    };
    if (ticks.mode === "values") delete labels.count;
    else delete labels.values;
    next = next._withGuideConfig(axisId, "labels", labels);
  } else if (previousLabels !== undefined) {
    const labels = fit(previousLabels);
    if (labels !== previousLabels) next = next._withGuideConfig(axisId, "labels", labels);
  }
  return next;
}

export function rebindPositionGuides(program, channel, previousScale, nextScale, target) {
  const plan = resolvePositionGuideRebinding(program, channel, previousScale, nextScale, target);
  if (plan === undefined) return program;
  const { affected, ownsGrid, direction } = plan;
  let next = program;
  for (const owner of affected) {
    const axisId = owner.id;
    const ownsAxis = owner.semantic?.scale === previousScale;
    const refreshesReboundAxis = owner.semantic?.scale === nextScale;
    if (!ownsAxis && !refreshesReboundAxis) continue;
    if (ownsAxis) {
      next = next.editSemantic({
        property: `guide.axis.${axisId}.scale`,
        value: nextScale
      });
      for (const component of ["line", "ticks", "labels", "title"]) {
        const config = next.guideConfigs.axis?.[axisId]?.[component];
        if (config?.scale === previousScale) {
          next = next._withGuideConfig(axisId, component, {
            ...config,
            scale: nextScale
          });
        }
      }
    }
    next = fitAxisToScale(next, axisId, next.resolvedScales[nextScale] ?? findSemanticScale(next, nextScale));
  }
  if (ownsGrid) {
    next = next
      .editSemantic({
        property: `guide.grid.${direction}.scale`,
        value: nextScale
      })
      ._withGridConfig(direction, {
        ...next.guideConfigs.grid[direction],
        scale: nextScale
      });
  }
  return next;
}

// The same scale now reads another kind of field. Its axes are fitted before
// the scale changes, so nothing is drawn through a stale tick policy, and
// again once the scale has resolved its own domain.
export function refitPositionGuides(program, channel, scaleId, scale) {
  const definition = getPositionChannelDefinition(channel);
  if (definition?.guideChannel === undefined) return program;
  const owners = ["x", "y"].includes(definition.guideChannel)
    ? cartesianAxisOwners(program).filter(owner => owner.channel === definition.guideChannel)
    : [{ id: definition.guideChannel, semantic: program.semanticSpec.guides.axis?.[definition.guideChannel] }];
  let next = program;
  for (const owner of owners) {
    if (owner.semantic?.scale !== scaleId || next.guideConfigs.axis?.[owner.id] === undefined) continue;
    next = fitAxisToScale(next, owner.id, scale ?? next.resolvedScales[scaleId] ?? findSemanticScale(next, scaleId));
  }
  return next;
}

export function rematerializeExistingLegend(program) {
  if (program.materializationConfigs.canvas?.responsive !== undefined) {
    // Appearance can change occupied stroke/effect bounds even without a
    // legend. The explicit dependency executor owns the resulting layout pass.
    return applyMaterializationPlan(program, []);
  }
  return hasMaterializedLegend(program)
    ? program.rematerializeLegend()
    : program;
}

export function resolveTarget(
  program,
  target,
  supportedTypes = ["point", "line"],
  label = "position mark"
) {
  const requested = target === undefined
    ? undefined
    : validateUserId(target, "Mark id");
  const layer = resolveEligibleLayer(program, {
    target: requested,
    predicate: candidate => supportedTypes.includes(candidate.mark?.type),
    label,
    makes: supportedTypes.map(type => `create${type[0].toUpperCase()}${type.slice(1)}Mark`)
  });
  const id = layer.id;

  const dataset = layer.mark.type === "geo" ? geoFeatureDataset(program, layer) : geoLabelDataset(program, layer) ?? findDataset(program, layer.data);

  if (dataset === undefined) {
    throw new Error(`Mark "${id}" requires an existing dataset.`);
  }

  const expectedGraphic = getMarkGraphicTypes(layer.mark.type);

  const graphicType = program.graphicSpec.objects[id]?.type;
  const matches = expectedGraphic?.includes(graphicType) === true;
  if (!matches) {
    const label = expectedGraphic?.join(" or ") ?? "supported";
    throw new Error(`Mark "${id}" requires ${label} graphics.`);
  }

  return { id, dataset, layer };
}

export function inferSeriesGroup(program, layer, field, origin) {
  const group = layer.encoding?.group;
  if (group !== undefined && group.inferredFrom !== origin) {
    if (origin === "offset" && (group.fields !== undefined || group.field !== field)) {
      throw new Error("Offset field conflicts with the stored series group.");
    }
    return program;
  }
  return setEncodingProperties(program, layer.id, "group", { field, fieldType: "nominal", inferredFrom: origin });
}

// An encoder said again without a field (or a constant) keeps the field its
// channel already encodes, with that field's type, as the position encoders
// do: only what the request says changes, so `encodeColor({ palette })`
// recolours the same field and `encodeGroup()` restates the same series.
// Where the mark encodes no field there is nothing to keep, and the encoder
// asks for one as before; so does a call that states nothing but its target.
const KEPT_FIELD_PROPERTIES = Object.freeze(["fieldType", "temporalUnit", "aggregate"]);

export function restateEncodedField(program, args, channel, { types, options, alternatives = ["value"], fields = ["field"] } = {}) {
  if ([...fields, ...alternatives].some(key => Object.hasOwn(args, key)) ||
    Object.keys(args).every(key => key === "target")) return args;
  let layer;
  try {
    layer = resolveEligibleLayer(program, {
      target: args.target === undefined ? undefined : validateUserId(args.target, "Mark id"),
      predicate: candidate => types === undefined || types.includes(candidate.mark?.type),
      label: `${channel} mark`
    });
  } catch {
    return args;
  }
  const previous = layer.encoding?.[channel];
  const field = fields.find(key => previous?.[key] !== undefined);
  if (field === undefined) return args;
  return {
    ...args,
    [field]: previous[field],
    ...Object.fromEntries(KEPT_FIELD_PROPERTIES
      .filter(key => !Object.hasOwn(args, key) && previous[key] !== undefined && (options === undefined || options.includes(key)))
      .map(key => [key, previous[key]]))
  };
}

/** The refusal of an encoder told neither a field nor a constant, typed. */
export function encoderSourceError(message, candidates) {
  return annotateError(new Error(message), { code: "invalid-option", optionPath: "field", ...(candidates ? { candidates } : {}) });
}

// Marks whose items gather rows into series: a colour field on them names
// those series (a bar group, a line, an area band, a sector), so its numbers
// are the series' names there.
const SERIES_COLOR_MARKS = Object.freeze(["bar", "line", "area", "arc", "trail"]);

/**
 * The type an appearance field takes when the request states none, read from
 * its values as a position field's is: numbers measure, anything else names
 * categories. A colour (fill or stroke) on a mark that draws series names the
 * series and stays categorical. `allowed` lists the types the channel takes;
 * the first is its default when the values do not decide.
 */
// A scale stated with a discrete type reads its field as categories, numbers included.
const DISCRETE_SCALE_TYPES = Object.freeze(["ordinal", "point", "band"]);

export function inferAppearanceFieldType(layer, rows, field, channel, allowed, scale) {
  if (isPlainObject(scale) && DISCRETE_SCALE_TYPES.includes(scale.type) && allowed.includes("nominal")) return "nominal";
  const values = inferFieldTypeOfValues(rows, field);
  const series = ["color", "stroke"].includes(channel) && SERIES_COLOR_MARKS.includes(layer?.mark?.type);
  const inferred = values === "quantitative" && series ? "nominal" : values;
  return allowed.includes(inferred) ? inferred : allowed[0];
}
