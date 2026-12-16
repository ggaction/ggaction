import { validateOptionObject, validateNonNegativeFinite } from "../core/validation.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { annotateError } from "../core/diagnostics.js";
import {
  mapContinuousScaleValues,
  mapOrdinalPositionValues,
  readNominalField,
  readQuantitativeField,
  readScaleField
} from "./scales/index.js";
import {
  interpolateNumber,
  normalizedFiniteSum,
  stableFiniteSum
} from "./numeric.js";

function requireArcLayer(layer) {
  if (layer?.mark?.type !== "arc") {
    throw new Error("Arc derivation requires a semantic arc mark.");
  }
  const theta = layer.encoding?.theta;
  if (
    theta === undefined ||
    !["quantitative", "nominal", "ordinal"].includes(theta.fieldType)
  ) {
    throw new Error(
      `Arc mark "${layer.id}" requires quantitative or categorical theta.`
    );
  }
  return theta;
}

function requireContinuousThetaScale(scale, label) {
  if (
    scale?.type !== "linear" ||
    !Array.isArray(scale.range) ||
    scale.range.length !== 2 ||
    !scale.range.every(Number.isFinite) ||
    scale.range[0] === scale.range[1]
  ) {
    throw new Error(`${label} requires a resolved linear scale.`);
  }
  return scale;
}

function requireBandScale(scale, label) {
  if (
    scale?.type !== "band" ||
    !Array.isArray(scale.domain) ||
    !Array.isArray(scale.range) ||
    scale.range.length !== 2 ||
    !scale.range.every(Number.isFinite) ||
    scale.range[0] === scale.range[1] ||
    !Number.isFinite(scale.bandwidth) ||
    scale.bandwidth <= 0
  ) {
    throw new Error(`${label} requires a resolved band scale.`);
  }
  return scale;
}

function colorValues(rows, encoding) {
  return encoding === undefined
    ? rows.map(() => undefined)
    : readScaleField(rows, encoding.field, encoding.fieldType ?? "nominal", {
        temporalUnit: encoding.temporalUnit
      });
}

export function readArcColorValues(rows, layer) {
  const values = colorValues(rows, layer.encoding?.color);
  const theta = layer.encoding?.theta;
  const grouped = theta?.aggregate !== undefined ||
    layer.encoding?.radius?.aggregate !== undefined;
  if (!grouped || theta?.field === undefined) return values;
  const categories = readNominalField(rows, theta.field);
  const groups = new Map();
  categories.forEach((category, index) => {
    const value = values[index];
    if (groups.has(category) && !Object.is(groups.get(category), value)) {
      throw annotateError(new Error(`Arc category "${category}" must resolve to one color value.`), { code: "invalid-value" });
    }
    groups.set(category, value);
  });
  return [...groups.values()];
}

function readNonNegativeArcThetaValues(rows, field, layerId, role) {
  if (!Array.isArray(rows)) throw new TypeError(`Arc theta ${role}s require rows.`);
  if (typeof field !== "string" || field.length === 0) {
    throw new TypeError(`Arc theta ${role} must be a non-empty string.`);
  }
  const values = rows.map((row, index) => {
    const value = row?.[field];
    if (!Number.isFinite(value) || value < 0) {
      throw new TypeError(
        `Arc theta ${role} field "${field}" must contain non-negative finite numbers at row ${index}.`
      );
    }
    return value;
  });
  if (values.every(value => value === 0)) {
    throw new Error(`Arc mark "${layerId}" theta ${role}s must have a positive total.`);
  }
  return cloneAndFreeze(values);
}

export function readArcThetaWeights(rows, field, layerId = "arc") {
  return readNonNegativeArcThetaValues(rows, field, layerId, "weight");
}

export function readArcThetaValues(rows, field, layerId = "arc") {
  return readNonNegativeArcThetaValues(rows, field, layerId, "value");
}

function resolveProportionalRanges(values, range, labelAt) {
  const total = values.reduce((sum, value) => sum + value, 0);
  const normalizedTotal = Number.isFinite(total)
    ? undefined
    : normalizedFiniteSum(values, "Arc theta values");
  if (total === 0 || normalizedTotal?.total <= 0) {
    throw new Error("Arc theta values must have a positive total.");
  }
  const span = range[1] - range[0];
  let cursor = range[0];
  let cumulative = 0;
  let cumulativeCorrection = 0;
  return values.map((value, index) => {
    const normalizedValue = normalizedTotal === undefined
      ? value
      : value / normalizedTotal.scale;
    const next = cumulative + normalizedValue;
    if (normalizedTotal !== undefined) {
      cumulativeCorrection += Math.abs(cumulative) >= Math.abs(normalizedValue)
        ? cumulative - next + normalizedValue
        : normalizedValue - next + cumulative;
    }
    cumulative = next;
    const directEnd = cursor + value / total * span;
    const endTheta = index === values.length - 1
      ? range[1]
      : normalizedTotal === undefined && Number.isFinite(directEnd)
        ? directEnd
        : interpolateNumber(
            range[0],
            range[1],
            (cumulative + cumulativeCorrection) /
              (normalizedTotal?.total ?? total)
          );
    if (!Number.isFinite(endTheta) || endTheta === cursor) {
      throw new RangeError(
        `Arc theta ${labelAt(index)} cannot resolve a distinct finite sector.`
      );
    }
    const result = { startTheta: cursor, endTheta };
    cursor = endTheta;
    return result;
  });
}

function resolveProportionalRadii(layer, frame, innerRadius) {
  if (!Number.isFinite(frame?.availableRadius) || frame.availableRadius < 0) {
    throw new RangeError(`Arc mark "${layer.id}" requires a finite available radius.`);
  }
  return {
    innerRadius: resolveArcInnerRadius(innerRadius, frame.availableRadius),
    outerRadius: frame.availableRadius
  };
}

export function deriveProportionalArcThetaValues(rows, layer, { domain: requestedDomain, includeZero = false } = {}) {
  const theta = layer.encoding.theta;
  const direct = theta.fieldType === "quantitative";
  if (!direct && !["count", "sum"].includes(theta.aggregate)) {
    throw new Error(`Arc mark "${layer.id}" requires count, sum, or radial layout.`);
  }
  const weights = direct ? readArcThetaValues(rows, theta.field, layer.id)
    : theta.aggregate === "count" ? rows.map(() => 1)
      : readArcThetaWeights(rows, theta.weight, layer.id);
  const values = direct ? rows.map((_, index) => index) : readNominalField(rows, theta.field);
  const colors = colorValues(rows, layer.encoding?.color);
  const groups = new Map(groupArcRows(values, weights).map(group => [group.key, group]));
  const domain = direct ? values : requestedDomain ?? [...groups.keys()];
  const domainValues = new Set(domain);
  for (const value of groups.keys()) {
    if (!domainValues.has(value)) throw new Error(`Arc theta value "${value}" is outside the scale domain.`);
  }
  const positiveValues = domain.filter(value => groups.has(value) && (includeZero || groups.get(value).values.some(weight => weight > 0)));
  const labelAt = index => direct ? `row ${positiveValues[index]}` : `group "${String(positiveValues[index])}"`;
  const aggregateValues = positiveValues.map((value, index) => direct ? weights[value]
    : stableFiniteSum(groups.get(value).values, `Arc theta ${labelAt(index)} aggregate`));
  return positiveValues.map((value, index) => {
    const group = groups.get(value);
    const distinctColors = [...new Set(group.sourceIndices.map(sourceIndex => colors[sourceIndex]))];
    if (distinctColors.length > 1) {
      throw annotateError(new Error(`Aggregated arc theta group "${value}" must resolve to one color value.`), { code: "invalid-value" });
    }
    return {
      key: direct ? `${String(weights[value])}:${value}` : value,
      theta: direct ? weights[value] : value,
      count: group.sourceIndices.length,
      aggregateValue: aggregateValues[index],
      color: distinctColors[0],
      sourceIndices: group.sourceIndices
    };
  });
}

function groupRadiusRows(rows, radius, categories) {
  const measures = radius.aggregate === "count" ? rows.map(() => 1)
    : readQuantitativeField(rows, radius.field);
  return groupArcRows(categories, measures);
}

function groupArcRows(categories, measures) {
  const groups = new Map();
  for (const [index, category] of categories.entries()) {
    const group = groups.get(category) ?? { key: category, sourceIndices: [], values: [] };
    group.sourceIndices.push(index);
    group.values.push(measures[index]);
    groups.set(category, group);
  }
  return [...groups.values()];
}

export function deriveMeasuredArcValues(rows, layer) {
  const theta = requireArcLayer(layer);
  const radius = layer.encoding?.radius;
  if (!["nominal", "ordinal"].includes(theta.fieldType) || theta.aggregate !== undefined ||
    !["count", "sum"].includes(radius?.aggregate) || radius.fieldType !== "quantitative") {
    throw new Error("Measured Arc requires equal-angle categorical theta and count or sum radius.");
  }
  if (radius.aggregate === "count" && Object.hasOwn(radius, "field")) {
    throw new Error("Measured count radius does not accept a field.");
  }
  const categories = readNominalField(rows, theta.field);
  const colors = colorValues(rows, layer.encoding?.color);
  const groups = groupRadiusRows(rows, radius, categories);
  if (groups.some(group => group.values.some(value => value < 0))) {
    throw new RangeError("Measured Arc radius inputs must be non-negative.");
  }
  const result = groups.map(group => {
    const distinctColors = [...new Set(group.sourceIndices.map(index => colors[index]))];
    if (distinctColors.length > 1) {
      throw annotateError(new Error(`Measured Arc category "${group.key}" must resolve to one color value.`), { code: "invalid-value" });
    }
    return { key: group.key, theta: group.key, count: group.sourceIndices.length,
      radius: stableFiniteSum(group.values, "Measured Arc radius aggregate"),
      color: distinctColors[0], sourceIndices: group.sourceIndices };
  });
  if (!result.some(group => group.radius > 0)) {
    throw new Error("Measured Arc radius requires at least one positive category aggregate.");
  }
  return cloneAndFreeze(result);
}

export function deriveRadialArcValues(rows, layer) {
  const theta = requireArcLayer(layer), radius = layer.encoding?.radius;
  if (radius?.fieldType !== "quantitative") throw new Error(`Arc mark "${layer.id}" requires quantitative radius.`);
  const thetaValues = readNominalField(rows, theta.field), radiusValues = readQuantitativeField(rows, radius.field);
  const colors = colorValues(rows, layer.encoding?.color);
  return thetaValues.map((theta, index) => ({ key: `${String(theta)}:${index}`, theta, radius: radiusValues[index],
    color: colors[index], sourceIndices: [index] }));
}

// Positional values are finalized before any coupled angular layout. Both
// ordinary and conditional consumers use this same projection and ordering.
export function deriveArcSectorsFromValues(values, layer, { thetaScale, radiusScale, frame, innerRadius = 0,
  proportional = false, measured = false, positionScales } = {}) {
  normalizeArcInnerRadius(innerRadius);
  const theta = requireArcLayer(layer);
  const resolvedTheta = (theta.fieldType === "quantitative" && !measured ? requireContinuousThetaScale : requireBandScale)(thetaScale, `Arc mark "${layer.id}" theta`);
  const entries = values.map((value, index) => ({ value, scales: positionScales?.[index] ?? { theta: resolvedTheta, radius: radiusScale } }));
  if (proportional) {
    const positive = entries.filter(({ value }) => value.aggregateValue > 0);
    const ranges = resolveProportionalRanges(positive.map(({ value }) => value.aggregateValue), resolvedTheta.range, index => `item ${index}`);
    const radii = resolveProportionalRadii(layer, frame, innerRadius);
    return cloneAndFreeze({ sectors: positive.map(({ value, scales }, index) => {
      let mapped;
      if (scales.radius !== undefined) {
        const outerRadius = mapContinuousScaleValues([value.radius], scales.radius)[0];
        if (!Number.isFinite(outerRadius) || outerRadius <= radii.innerRadius) throw new RangeError("Arc outer radius must exceed inner radius.");
        mapped = { outerRadius };
      }
      return { ...value, ...ranges[index], ...radii, ...mapped };
    }) });
  }
  const sectors = entries.flatMap(({ value, scales }) => {
    const angular = requireBandScale(scales.theta, `Arc mark "${layer.id}" theta`);
    const center = mapOrdinalPositionValues([value.theta], angular)[0];
    const outerRadius = mapContinuousScaleValues([value.radius], scales.radius)[0];
    const innerRadius = measured ? scales.radius.range[0] : Math.min(...scales.radius.range);
    if (measured ? value.radius === 0 : outerRadius <= innerRadius) return [];
    const halfBand = (Math.sign(angular.step) || 1) * angular.bandwidth / 2;
    return [{ value: { ...value, startTheta: center - halfBand, endTheta: center + halfBand, innerRadius, outerRadius },
      order: angular.domain.indexOf(value.theta) }];
  });
  sectors.sort((left, right) => left.order - right.order || (measured ? 0 : right.value.outerRadius - left.value.outerRadius) || left.value.sourceIndices[0] - right.value.sourceIndices[0]);
  return cloneAndFreeze({ sectors: sectors.map(item => item.value) });
}

export function usesProportionalArcTheta(theta, radiusScale) {
  return radiusScale?.radialMapping === undefined && (theta.fieldType === "quantitative" || ["count", "sum"].includes(theta.aggregate));
}

export function deriveArcSectors(rows, layer, options = {}) {
  if (!Array.isArray(rows)) throw new TypeError("Arc derivation requires rows.");
  const theta = requireArcLayer(layer), measured = options.radiusScale?.radialMapping !== undefined;
  const proportional = usesProportionalArcTheta(theta, options.radiusScale);
  let values = measured ? deriveMeasuredArcValues(rows, layer) : proportional
    ? deriveProportionalArcThetaValues(rows, layer, { domain: options.thetaScale?.domain }) : deriveRadialArcValues(rows, layer);
  if (options.radiusScale !== undefined && proportional) {
    const inputs = deriveProportionalArcRadiusValues(rows, layer);
    const bySource = new Map(inputs.map(item => [item.sourceIndices[0], item.radius]));
    values = values.map(value => ({ ...value, radius: bySource.get(value.sourceIndices[0]) }));
  }
  return deriveArcSectorsFromValues(values, layer, { ...options, proportional, measured });
}

export function normalizeArcInnerRadius(value) {
  if (isPlainObject(value)) {
    validateOptionObject(value, ["unit", "value"], "Arc innerRadius");
    if (value.unit !== "px") throw new RangeError("Arc innerRadius unit must be px.");
    return cloneAndFreeze({ unit: "px",
      value: validateNonNegativeFinite(value.value, "Arc innerRadius") });
  }
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Arc innerRadius must be from 0 (inclusive) to 1 (exclusive).");
  }
  return value;
}

export function resolveArcInnerRadius(value, outer) {
  const normalized = normalizeArcInnerRadius(value);
  if (typeof normalized === "number") return normalized * outer;
  if (normalized.value >= outer) {
    throw new RangeError("Arc pixel innerRadius must be smaller than its outer radius.");
  }
  return normalized.value;
}

export function deriveProportionalArcRadiusValues(rows, layer, { includeZero = false } = {}) {
  const theta = layer.encoding?.theta;
  const radius = layer.encoding?.radius;
  if (theta === undefined) return [];
  const direct = theta.fieldType === "quantitative";
  if (direct ? radius.aggregate !== undefined : !["count", "sum"].includes(theta.aggregate)) {
    throw new Error("Grouped arc radius requires aggregated categorical theta.");
  }
  const weights = direct ? readArcThetaValues(rows, theta.field, layer.id)
    : theta.aggregate === "count" ? rows.map(() => 1) : readArcThetaWeights(rows, theta.weight, layer.id);
  const categories = direct ? rows.map((_, index) => index) : readNominalField(rows, theta.field);
  return groupRadiusRows(rows, radius, categories)
    .filter(group => includeZero || group.sourceIndices.some(index => weights[index] > 0))
    .map(({ sourceIndices, values: measures }) => {
    if (radius.aggregate === undefined && new Set(measures).size !== 1) {
      throw new Error("Arc radius requires one value per theta group or explicit aggregation.");
    }
    return { sourceIndices, radius: radius.aggregate === undefined ? measures[0]
      : stableFiniteSum(measures, "Arc radius aggregate") };
  });
}
