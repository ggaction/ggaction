import { outputFieldList } from "./outputFields.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import {
  validateGeneratedItemLimit,
  validateNonEmptyString as requireField,
  validateWorkLimit, unknownOption } from "../core/validation.js";
import { isNominalValue } from "./scales/index.js";
import { interpolateNumber } from "./numeric.js";
import {
  requireFiniteResult,
  stableFiniteDeviation
} from "./numeric.js";
import {
  normalizeStatisticalWeight,
  readStatisticalWeights,
  summarizeStatisticalWeights,
  validateWeightedNumericFields,
  weightedBandwidth,
  weightedEntriesExtent,
  weightedKernelEstimate
} from "./weightedStatistics.js";

import { DENSITY_KERNEL_FUNCTIONS as KERNEL_FUNCTIONS, DENSITY_KERNELS } from "./densityKernels.js";
export { DENSITY_KERNELS };
export const DENSITY_NORMALIZATIONS = Object.freeze(["unit", "count"]);
export const DENSITY_PLACEMENT_SIDES = Object.freeze([
  "both", "left", "right", "top", "bottom"
]);
export const DENSITY_WIDTH_RESOLUTIONS = Object.freeze([
  "shared", "independent"
]);

export function normalizeDensityTransform(args = {}) {
  const transform = {
    type: "density",
    field: args.field,
    ...(args.groupBy === undefined ? {} : { groupBy: args.groupBy }),
    bandwidth: args.bandwidth ?? "auto",
    extent: args.extent ?? "auto",
    steps: args.steps ?? 100,
    kernel: args.kernel ?? "gaussian",
    normalization: args.normalization ?? "unit",
    as: outputFieldList(args.as, ["value", "density"], [`${args.field}_value`, `${args.field}_density`]) ??
      [`${args.field}_value`, `${args.field}_density`],
    resolve: args.resolve ?? "shared",
    ...(args.weight === undefined ? {} : { weight: args.weight }),
    ...(args.missing === undefined ? {} : { missing: args.missing }),
    ...(args.placement === undefined ? {} : { placement: args.placement })
  };
  validateDensityTransform(transform);
  return cloneAndFreeze(transform);
}

export function validateDensitySteps(value, label = "Density steps") {
  if (!Number.isInteger(value) || value < 2) {
    throw new RangeError(`${label} must be an integer of at least 2.`);
  }
  return validateGeneratedItemLimit(value, label);
}

export function validateDensityKernel(value) {
  if (!DENSITY_KERNELS.includes(value)) {
    throw new Error(`Unsupported density kernel "${value}".`);
  }
  return value;
}

export function validateDensityNormalization(value) {
  if (!DENSITY_NORMALIZATIONS.includes(value)) {
    throw new Error(`Unsupported density normalization "${value}".`);
  }
  return value;
}

function validateDensityBandwidth(value) {
  if (value !== "auto" && (!Number.isFinite(value) || value <= 0)) {
    throw new RangeError(
      "Density bandwidth must be a positive finite number or auto."
    );
  }
  return value;
}

function validateDensityExtent(value) {
  if (
    value !== "auto" &&
    (!Array.isArray(value) ||
      value.length !== 2 ||
      !value.every(Number.isFinite) ||
      value[0] >= value[1])
  ) {
    throw new RangeError(
      "Density extent must be an ascending pair of finite numbers or auto."
    );
  }
  return value;
}

function validateSplitDomain(value) {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every(isNominalValue) ||
    Object.is(value[0], value[1])
  ) {
    throw new TypeError(
      "Density split domain must contain two distinct nominal values."
    );
  }
  return [...value];
}

function validateOutputFields(value, field, groupBy, placement) {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every(field => typeof field === "string" && field.length > 0) ||
    value[0] === value[1]
  ) {
    throw new TypeError("Density as must contain two distinct non-empty fields.");
  }
  const collisions = new Set([
    field,
    groupBy,
    placement?.categoryField,
    placement?.series?.field,
    placement?.split?.field
  ].filter(Boolean));
  if (value.some(field => collisions.has(field))) {
    throw new Error("Density output fields must not collide with source or group fields.");
  }
  return value;
}

function validatePlacementWidth(value = {}) {
  if (!isPlainObject(value)) {
    throw new TypeError("Density placement width must be a plain object.");
  }
  const unknown = Object.keys(value).find(key => !["band", "resolve"].includes(key));
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown density placement width property "${unknown}".`), unknown);
  }
  const band = value.band ?? 0.8;
  if (!Number.isFinite(band) || band <= 0 || band > 1) {
    throw new RangeError("Density placement width band must be in (0, 1].");
  }
  const resolve = value.resolve ?? "shared";
  if (!DENSITY_WIDTH_RESOLUTIONS.includes(resolve)) {
    throw new Error(`Unsupported density width resolve "${resolve}".`);
  }
  return { band, resolve };
}

export function normalizeDensityPlacement(value, {
  densityChannel = "x",
  groupBy,
  categoryField
} = {}) {
  if (!isPlainObject(value)) {
    throw new TypeError("Density placement must be a plain object.");
  }
  const unknown = Object.keys(value).find(
    key => !["type", "side", "width", "series", "split", "scale"].includes(key)
  );
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown density placement property "${unknown}".`), unknown);
  }
  if (value.type === "baseline") return undefined;
  if (value.type !== "category") {
    throw new Error(`Unsupported density placement type "${value.type}".`);
  }
  if (!["x", "y"].includes(densityChannel)) {
    throw new Error(`Unsupported densityChannel "${densityChannel}".`);
  }
  const resolvedCategoryField = requireField(
    categoryField ?? groupBy,
    "Density placement category field"
  );
  const width = validatePlacementWidth(value.width);
  let split;
  if (value.split !== undefined) {
    if (!isPlainObject(value.split)) {
      throw new TypeError("Density placement split must be a plain object.");
    }
    const splitUnknown = Object.keys(value.split).find(
      key => !["field", "domain"].includes(key)
    );
    if (splitUnknown !== undefined) {
      throw unknownOption(new Error(`Unknown density split property "${splitUnknown}".`), splitUnknown);
    }
    const field = requireField(value.split.field, "Density split field");
    if (field === groupBy) {
      throw new Error("Density split field must differ from groupBy.");
    }
    split = {
      field,
      ...(value.split.domain === undefined
        ? {}
        : { domain: validateSplitDomain(value.split.domain) })
    };
  }
  if (split !== undefined && Object.hasOwn(value, "side")) {
    throw new Error("Density split placement cannot also specify side.");
  }
  const series = normalizePlacementSeries(value.series, groupBy ?? resolvedCategoryField, split);
  const side = split === undefined ? value.side ?? "both" : undefined;
  if (side !== undefined && !DENSITY_PLACEMENT_SIDES.includes(side)) {
    throw new Error(`Unsupported density placement side "${side}".`);
  }
  const horizontalWidth = densityChannel === "x";
  if (
    side !== undefined &&
    !(
      horizontalWidth
        ? ["both", "left", "right"].includes(side)
        : ["both", "top", "bottom"].includes(side)
    )
  ) {
    throw new Error(
      `Density ${densityChannel} placement does not support side "${side}".`
    );
  }
  return cloneAndFreeze({
    type: "category",
    channel: densityChannel,
    categoryField: resolvedCategoryField,
    ...(side === undefined ? {} : { side }),
    width,
    ...(series === undefined ? {} : { series }),
    ...(split === undefined ? {} : { split })
  });
}

// A series is one more field the densities of a category are taken by: each
// value has its own density, and the category band is shared among them by an
// offset encoding of that field (as grouped bars share it). A split, by
// contrast, halves one shape between two values.
function normalizePlacementSeries(value, categoryField, split) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    throw new TypeError("Density placement series must be a plain object.");
  }
  const unknown = Object.keys(value).find(key => key !== "field");
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown density series property "${unknown}".`), unknown);
  }
  const field = requireField(value.field, "Density series field");
  if (field === categoryField) {
    throw new Error("Density series field must differ from its category field.");
  }
  if (field === split?.field) {
    throw new Error("Density series field must differ from its split field.");
  }
  return { field };
}

function validateStoredDensityPlacement(value, groupBy) {
  if (!isPlainObject(value)) {
    throw new TypeError("Density placement provenance must be a plain object.");
  }
  const unknown = Object.keys(value).find(
    key => !["type", "channel", "categoryField", "side", "width", "series", "split"].includes(key)
  );
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown density placement provenance property "${unknown}".`), unknown);
  }
  const normalized = normalizeDensityPlacement({
    type: value.type,
    ...(value.side === undefined ? {} : { side: value.side }),
    width: value.width,
    ...(value.series === undefined ? {} : { series: value.series }),
    ...(value.split === undefined ? {} : { split: value.split })
  }, {
    densityChannel: value.channel,
    groupBy,
    categoryField: value.categoryField
  });
  const sameSplit = normalized.split === undefined
    ? value.split === undefined
    : value.split !== undefined &&
      normalized.split.field === value.split.field &&
      (
        normalized.split.domain === undefined
          ? value.split.domain === undefined
          : value.split.domain !== undefined &&
            normalized.split.domain.length === value.split.domain.length &&
            normalized.split.domain.every((item, index) =>
              Object.is(item, value.split.domain[index])
            )
      );
  if (
    ["type", "channel", "categoryField", "side"].some(
      property => normalized[property] !== value[property]
    ) ||
    value.width === undefined ||
    normalized.width.band !== value.width.band ||
    normalized.width.resolve !== value.width.resolve ||
    normalized.series?.field !== value.series?.field ||
    !sameSplit
  ) {
    throw new Error("Density placement provenance must be fully normalized.");
  }
  return value;
}

function validateResolvedBandwidths(value, transform) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError(
      "Density resolved bandwidths must be a non-empty array."
    );
  }
  const normalized = value.map((item, index) => {
    if (!isPlainObject(item)) {
      throw new TypeError(
        `Density resolved bandwidth ${index} must be a plain object.`
      );
    }
    const unknown = Object.keys(item).find(
      key => !["group", "series", "split", "bandwidth"].includes(key)
    );
    if (unknown !== undefined) {
      throw new Error(
        `Unknown density resolved bandwidth property "${unknown}".`
      );
    }
    if (!Number.isFinite(item.bandwidth) || item.bandwidth <= 0) {
      throw new RangeError(
        `Density resolved bandwidth ${index} must be positive and finite.`
      );
    }
    if (transform.groupBy === undefined) {
      if (Object.hasOwn(item, "group")) {
        throw new Error(
          "Density resolved bandwidth cannot store a group without groupBy."
        );
      }
    } else if (!Object.hasOwn(item, "group") || !isNominalValue(item.group)) {
      throw new TypeError(
        `Density resolved bandwidth ${index} requires a nominal group.`
      );
    }
    if (transform.placement?.series === undefined) {
      if (Object.hasOwn(item, "series")) {
        throw new Error(
          "Density resolved bandwidth cannot store a series without series placement."
        );
      }
    } else if (!Object.hasOwn(item, "series") || !isNominalValue(item.series)) {
      throw new TypeError(
        `Density resolved bandwidth ${index} requires a nominal series.`
      );
    }
    if (transform.placement?.split === undefined) {
      if (Object.hasOwn(item, "split")) {
        throw new Error(
          "Density resolved bandwidth cannot store a split without split placement."
        );
      }
    } else if (!Object.hasOwn(item, "split") || !isNominalValue(item.split)) {
      throw new TypeError(
        `Density resolved bandwidth ${index} requires a nominal split.`
      );
    }
    return item;
  });
  for (let index = 0; index < normalized.length; index += 1) {
    const duplicate = normalized.slice(0, index).some(item =>
      Object.is(item.group, normalized[index].group) &&
      Object.is(item.series, normalized[index].series) &&
      Object.is(item.split, normalized[index].split)
    );
    if (duplicate) {
      throw new Error(
        `Density resolved bandwidth ${index} duplicates an earlier profile.`
      );
    }
  }
  return value;
}

function hasValidResolvedBandwidthState(resolved, transform) {
  const hasBandwidth = Object.hasOwn(resolved, "bandwidth");
  const hasBandwidths = Object.hasOwn(resolved, "bandwidths");
  if (hasBandwidth === hasBandwidths) return false;
  if (hasBandwidth) {
    return Number.isFinite(resolved.bandwidth) && resolved.bandwidth > 0;
  }
  try {
    validateResolvedBandwidths(resolved.bandwidths, transform);
    return true;
  } catch {
    return false;
  }
}

export function validateDensityTransform(transform) {
  const supported = [
    "type", "field", "groupBy", "bandwidth", "extent", "steps", "as",
    "resolve", "kernel", "normalization", "placement", "weight", "missing", "resolved"
  ];
  const unknown = Object.keys(transform).find(key => !supported.includes(key));
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown density transform property "${unknown}".`), unknown);
  }
  if (transform.type !== "density") {
    throw new Error(`Unsupported density transform "${transform.type}".`);
  }
  requireField(transform.field, "Density field");
  if (transform.weight !== undefined) {
    normalizeStatisticalWeight(transform.weight, "Density weight");
  }
  if (transform.missing !== undefined && !["error", "drop"].includes(transform.missing)) {
    throw new Error('Density missing must be "error" or "drop".');
  }
  if (transform.groupBy !== undefined) {
    requireField(transform.groupBy, "Density groupBy");
  }
  if (transform.placement !== undefined) {
    validateStoredDensityPlacement(transform.placement, transform.groupBy);
  }
  validateDensityKernel(transform.kernel ?? "gaussian");
  validateDensityNormalization(transform.normalization ?? "unit");
  validateDensityBandwidth(transform.bandwidth);
  validateDensityExtent(transform.extent);
  validateDensitySteps(transform.steps);
  validateOutputFields(
    transform.as,
    transform.field,
    transform.groupBy,
    transform.placement
  );
  if (transform.resolve !== "shared") {
    throw new Error(`Unsupported density resolve "${transform.resolve}".`);
  }
  if (transform.resolved !== undefined) {
    const resolved = transform.resolved;
    if (
      resolved === null ||
      typeof resolved !== "object" ||
      Array.isArray(resolved) ||
      Object.keys(resolved).some(
        key => !["bandwidth", "bandwidths", "extent", "splitDomain"].includes(key)
      ) ||
      !hasValidResolvedBandwidthState(resolved, transform) ||
      !Array.isArray(resolved.extent) ||
      resolved.extent.length !== 2 ||
      !resolved.extent.every(Number.isFinite) ||
      resolved.extent[0] >= resolved.extent[1] ||
      (resolved.splitDomain !== undefined && (() => {
        try {
          validateSplitDomain(resolved.splitDomain);
          return transform.placement?.split === undefined;
        } catch {
          return true;
        }
      })())
    ) {
      throw new TypeError(
        "Density resolved provenance requires one positive bandwidth or profile bandwidth list, an ascending finite extent, and an optional two-value split domain."
      );
    }
  }
  return transform;
}

function quantile(sortedValues, probability) {
  const index = (sortedValues.length - 1) * probability;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedValues[lower];
  const ratio = index - lower;
  const ordinary = sortedValues[lower] * (1 - ratio) +
    sortedValues[upper] * ratio;
  return Number.isFinite(ordinary)
    ? ordinary
    : interpolateNumber(sortedValues[lower], sortedValues[upper], ratio);
}

export function estimateDensityBandwidth(values) {
  if (!Array.isArray(values) || !values.every(Number.isFinite)) {
    throw new TypeError("Density bandwidth values must be finite numbers.");
  }
  if (values.length < 2) {
    throw new Error("Density auto bandwidth requires at least two values.");
  }
  const sorted = [...values].sort((left, right) => left - right);
  const deviation = stableFiniteDeviation(sorted, {
    sample: true,
    label: "Density sample deviation"
  }).deviation;
  const interquartileRange = quantile(sorted, 0.75) - quantile(sorted, 0.25);
  const robustDeviation = interquartileRange / 1.34;
  const spread = robustDeviation > 0
    ? Math.min(deviation, robustDeviation)
    : deviation;
  const bandwidth = spread * (1.06 * sorted.length ** -0.2);
  if (!Number.isFinite(bandwidth) || bandwidth <= 0) {
    throw new Error("Density auto bandwidth requires varying finite values.");
  }
  return bandwidth;
}

function resolveBandwidth(value, sourceValues, weightSummary, field) {
  if (value === undefined || value === "auto") {
    return weightSummary === undefined
      ? estimateDensityBandwidth(sourceValues)
      : weightedBandwidth(weightSummary, field);
  }
  return validateDensityBandwidth(value);
}

function resolveExtent(value, sourceValues, weightSummary, field) {
  if (value === undefined || value === "auto") {
    const extent = weightSummary === undefined
      ? sourceValues.reduce(
          ([lower, upper], sourceValue) => [
            Math.min(lower, sourceValue),
            Math.max(upper, sourceValue)
          ],
          [Infinity, -Infinity]
        )
      : weightedEntriesExtent(weightSummary, field);
    if (extent[0] === extent[1]) {
      throw new Error("Density observed extent requires varying finite values.");
    }
    return extent;
  }
  return [...validateDensityExtent(value)];
}

function estimateAt(sample, values, bandwidth, kernel, normalization) {
  const sum = values.reduce(
    (total, value) => total + KERNEL_FUNCTIONS[kernel](
      (sample - value) / bandwidth
    ),
    0
  );
  const denominator = normalization === "unit"
    ? values.length * bandwidth
    : bandwidth;
  const ordinary = sum / denominator;
  if (Number.isFinite(denominator) && Number.isFinite(ordinary)) {
    return ordinary;
  }
  const stable = normalization === "unit"
    ? (sum / values.length) / bandwidth
    : sum / bandwidth;
  return requireFiniteResult(stable, "Density estimate");
}

function estimateWeightedAt(sample, summary, field, bandwidth, kernel, normalization) {
  return weightedKernelEstimate(
    summary,
    field,
    sample,
    bandwidth,
    KERNEL_FUNCTIONS[kernel],
    normalization
  );
}

export function deriveKernelDensity(values, {
  field,
  groupBy,
  bandwidth = "auto",
  extent = "auto",
  steps = 100,
  kernel = "gaussian",
  normalization = "unit",
  as,
  placement,
  weight,
  missing
} = {}) {
  if (!Array.isArray(values)) {
    throw new TypeError("Density values must be an array.");
  }
  const sourceField = requireField(field, "Density field");
  const groupField = groupBy === undefined
    ? undefined
    : requireField(groupBy, "Density groupBy");
  validateDensitySteps(steps);
  if (placement !== undefined) {
    validateStoredDensityPlacement(placement, groupField);
  }
  const outputFields = [...validateOutputFields(
    as ?? [`${sourceField}_value`, `${sourceField}_density`],
    sourceField,
    groupField,
    placement
  )];
  const resolvedKernel = validateDensityKernel(kernel);
  const resolvedNormalization = validateDensityNormalization(normalization);
  let missingValueRows = 0;
  let missingWeightRows = 0;
  const inputValues = missing === undefined ? values : values.filter((row, index) => {
    const source = row?.[sourceField];
    if (source === null || source === undefined) {
      if (missing === "error") throw new TypeError(`Density field "${sourceField}" is missing at row ${index}.`);
      missingValueRows += 1;
      return false;
    }
    if (!Number.isFinite(source)) {
      throw new TypeError(`Density field "${sourceField}" must contain a finite number at row ${index}.`);
    }
    if (weight !== undefined) {
      const weightValue = row?.[weight.field];
      if (weightValue === null || weightValue === undefined) {
        if (missing === "error") throw new TypeError(`Density weight "${weight.field}" is missing at row ${index}.`);
        missingWeightRows += 1;
        return false;
      }
    }
    return true;
  });
  const statisticalWeights = weight === undefined
    ? undefined
    : readStatisticalWeights(inputValues, weight, "Density");
  if (statisticalWeights !== undefined) {
    validateWeightedNumericFields(
      statisticalWeights.entries,
      [sourceField],
      "Density"
    );
  }
  const validEntries = statisticalWeights === undefined
    ? undefined
    : statisticalWeights.entries.filter(entry =>
        (groupField === undefined || isNominalValue(entry.row[groupField])) &&
        (placement?.series === undefined ||
          isNominalValue(entry.row[placement.series.field])) &&
        (placement?.split === undefined ||
          isNominalValue(entry.row[placement.split.field]))
      );
  const validRows = statisticalWeights === undefined
    ? inputValues.filter(row =>
        row !== null &&
        typeof row === "object" &&
        Number.isFinite(row[sourceField]) &&
        (groupField === undefined || isNominalValue(row[groupField])) &&
        (placement?.series === undefined || isNominalValue(row[placement.series.field])) &&
        (placement?.split === undefined || isNominalValue(row[placement.split.field]))
      )
    : validEntries.map(entry => entry.row);
  if (validRows.length === 0) {
    throw new Error("Density requires at least one valid field/group row.");
  }
  const globalWeightSummary = statisticalWeights === undefined
    ? undefined
    : summarizeStatisticalWeights(
        validEntries,
        statisticalWeights.definition.kind,
        "Density data"
      );
  validateWorkLimit(
    (globalWeightSummary?.positive.length ?? validRows.length) * steps,
    "Density computation"
  );
  const sourceValues = globalWeightSummary === undefined
    ? validRows.map(row => row[sourceField])
    : globalWeightSummary.positive.map(entry => entry.row[sourceField]);
  const resolvedExtent = resolveExtent(
    extent,
    sourceValues,
    globalWeightSummary,
    sourceField
  );
  const groupedValues = new Map();
  const groupedSource = statisticalWeights === undefined ? validRows : validEntries;
  for (const source of groupedSource) {
    const row = statisticalWeights === undefined ? source : source.row;
    const group = groupField === undefined ? undefined : row[groupField];
    const series = placement?.series === undefined
      ? undefined
      : row[placement.series.field];
    const split = placement?.split === undefined
      ? undefined
      : row[placement.split.field];
    const bySeries = groupedValues.get(group) ?? new Map();
    const bySplit = bySeries.get(series) ?? new Map();
    const groupValues = bySplit.get(split) ?? [];
    groupValues.push(statisticalWeights === undefined ? row[sourceField] : source);
    bySplit.set(split, groupValues);
    bySeries.set(series, bySplit);
    groupedValues.set(group, bySeries);
  }
  const groups = [...groupedValues.keys()];
  const observedSplits = placement?.split === undefined
    ? []
    : [...new Set(validRows.map(row => row[placement.split.field]))];
  let splitDomain;
  if (placement?.split !== undefined) {
    splitDomain = placement.split.domain === undefined
      ? observedSplits
      : validateSplitDomain(placement.split.domain);
    if (splitDomain.length !== 2) {
      throw new Error(
        "Density split inference requires exactly two observed values."
      );
    }
    if (observedSplits.some(value => !splitDomain.some(item => Object.is(item, value)))) {
      throw new Error("Density split domain must include every observed split value.");
    }
  }
  const splits = splitDomain ?? [undefined];
  let outputGroups = 0;
  for (const group of groups) {
    for (const bySplit of groupedValues.get(group).values()) {
      for (const split of splits) {
        if (bySplit.has(split)) outputGroups += 1;
      }
    }
  }
  validateGeneratedItemLimit(
    outputGroups * steps,
    "Density generated row count"
  );
  const profileBandwidths = statisticalWeights !== undefined &&
    bandwidth === "auto" && outputGroups > 1;
  const resolvedBandwidth = profileBandwidths
    ? undefined
    : resolveBandwidth(
        bandwidth,
        sourceValues,
        globalWeightSummary,
        sourceField
      );
  const extentSpan = resolvedExtent[1] - resolvedExtent[0];
  const sampleStep = extentSpan / (steps - 1);
  const samples = Array.from(
    { length: steps },
    (_, index) => index === steps - 1
      ? resolvedExtent[1]
      : Number.isFinite(extentSpan)
        ? placement === undefined
          ? resolvedExtent[0] + sampleStep * index
          : resolvedExtent[0] + extentSpan * index / (steps - 1)
        : interpolateNumber(
          resolvedExtent[0],
          resolvedExtent[1],
          index / (steps - 1)
        )
  );
  if (samples.some((sample, index) =>
    !Number.isFinite(sample) ||
    (index > 0 && sample <= samples[index - 1]))) {
    throw new RangeError(
      "Density extent cannot represent the requested finite sample grid."
    );
  }
  const rows = [];
  const resolvedBandwidths = [];
  for (const group of groups) {
    for (const [series, bySplit] of groupedValues.get(group)) for (const split of splits) {
      const groupValues = bySplit.get(split) ?? [];
      if (groupValues.length === 0) continue;
      const groupWeightSummary = statisticalWeights === undefined
        ? undefined
        : summarizeStatisticalWeights(
            groupValues,
            statisticalWeights.definition.kind,
            "Density group"
          );
      const groupBandwidth = resolvedBandwidth ?? weightedBandwidth(
        groupWeightSummary,
        sourceField,
        "Density group auto bandwidth"
      );
      if (profileBandwidths) {
        resolvedBandwidths.push({
          ...(groupField === undefined ? {} : { group }),
          ...(placement?.series === undefined ? {} : { series }),
          ...(placement?.split === undefined ? {} : { split }),
          bandwidth: groupBandwidth
        });
      }
      for (const sample of samples) {
        rows.push({
          ...(groupField === undefined
            ? placement === undefined
              ? {}
              : { [placement.categoryField]: "density" }
            : { [groupField]: group }),
          ...(placement?.series === undefined
            ? {}
            : { [placement.series.field]: series }),
          ...(placement?.split === undefined
            ? {}
            : { [placement.split.field]: split }),
          [outputFields[0]]: sample,
          [outputFields[1]]: groupWeightSummary === undefined
            ? estimateAt(
                sample,
                groupValues,
                groupBandwidth,
                resolvedKernel,
                resolvedNormalization
              )
            : estimateWeightedAt(
                sample,
                groupWeightSummary,
                sourceField,
                groupBandwidth,
                resolvedKernel,
                resolvedNormalization
              )
        });
      }
    }
  }
  return cloneAndFreeze({
    fields: {
      source: sourceField,
      ...(groupField === undefined ? {} : { group: groupField }),
      value: outputFields[0],
      density: outputFields[1]
    },
    groups,
    ...(splitDomain === undefined ? {} : { splitDomain }),
    ...(resolvedBandwidth === undefined
      ? { bandwidths: resolvedBandwidths }
      : { bandwidth: resolvedBandwidth }),
    kernel: resolvedKernel,
    normalization: resolvedNormalization,
    extent: resolvedExtent,
    steps,
    samples,
    values: rows,
    ...(missing === undefined ? {} : {
      report: {
        version: 1,
        owner: { kind: "data", id: "pending" },
        inputs: [],
        units: [{
          role: outputFields[1],
          group: {},
          inputRows: values.length,
          usedRows: validRows.length,
          excludedRows: values.length - validRows.length,
          excludedByReason: {
            ...(missingValueRows === 0 ? {} : { "missing-value": missingValueRows }),
            ...(missingWeightRows === 0 ? {} : { "missing-weight": missingWeightRows })
          },
          ...(statisticalWeights === undefined ? {} : {
            zeroWeightRows: statisticalWeights.entries.filter(entry => entry.weight === 0).length
          })
        }]
      }
    })
  });
}
