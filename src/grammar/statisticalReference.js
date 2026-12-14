import { rejectUnknownProperties as rejectUnknownKeys } from "../core/validation.js";
import { aggregateRows, quantileProbability } from "./aggregate.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { scalarKey } from "./transformKeys.js";

const STATISTIC_KEYS = Object.freeze(["op", "p", "probability"]);
const SIMPLE_STATISTICS = new Set(["mean", "median", "min", "max"]);
const POPULATIONS = new Set(["boundData", "visibleItems"]);
const TRANSFORM_KEYS = Object.freeze(["type", "target"]);

export function normalizeReferenceGroupBy(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError("Statistical reference groupBy must be a non-empty field name.");
  }
  return value;
}

export function partitionReferenceRows(rows, groupBy) {
  if (groupBy === undefined) return [{ rows }];
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    if (!isPlainObject(row) || !Object.hasOwn(row, groupBy)) {
      throw new Error(`Statistical reference groupBy field "${groupBy}" is missing at item ${index}.`);
    }
    const group = row[groupBy], key = scalarKey(group, "Statistical reference groupBy");
    if (!groups.has(key)) groups.set(key, { key, group, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()];
}

export function normalizeReferenceStatistic(given, label = "Reference statistic") {
  // An operation named alone is that statistic, as an aggregate is named.
  const value = typeof given === "string" ? { op: given } : given;
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
  rejectUnknownKeys(value, STATISTIC_KEYS, label.toLowerCase());
  if (SIMPLE_STATISTICS.has(value.op)) {
    const stated = ["p", "probability"].find(key => Object.hasOwn(value, key));
    if (stated !== undefined) {
      throw new Error(`${label} ${value.op} does not accept ${stated}.`);
    }
    return cloneAndFreeze({ op: value.op });
  }
  if (value.op !== "quantile") {
    throw new Error(`Unsupported ${label.toLowerCase()} "${value.op ?? "unknown"}".`);
  }
  // `probability` is the name every quantile takes; `p` is read as the same.
  const p = quantileProbability(value, label);
  if (!Number.isFinite(p) || p < 0 || p > 1) {
    throw new RangeError(`${label} quantile probability must be between 0 and 1.`);
  }
  return cloneAndFreeze({ op: "quantile", p });
}

export function normalizeReferenceStatistics(value, count, label) {
  if (!Array.isArray(value) || value.length !== count) {
    throw new TypeError(`${label} requires exactly ${count} statistic${count === 1 ? "" : "s"}.`);
  }
  return Object.freeze(value.map((statistic, index) =>
    normalizeReferenceStatistic(statistic, `${label} statistic ${index + 1}`)
  ));
}

export function normalizeReferencePopulation(value, label = "Reference population") {
  const population = value ?? "boundData";
  if (!POPULATIONS.has(population)) {
    throw new Error(`${label} must be boundData or visibleItems.`);
  }
  return population;
}

export function normalizeReferenceField(value, label = "Reference field") {
  if (value === undefined) return cloneAndFreeze({ kind: "axis" });
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
  return cloneAndFreeze({ kind: "explicit", field: value });
}

export function normalizeStatisticalReferenceTransform({ target } = {}) {
  const transform = { type: "statisticalReference", target };
  validateStatisticalReferenceTransform(transform);
  return cloneAndFreeze(transform);
}

export function validateStatisticalReferenceTransform(transform) {
  if (!isPlainObject(transform)) {
    throw new TypeError("Statistical reference transform must be a plain object.");
  }
  rejectUnknownKeys(
    transform,
    TRANSFORM_KEYS,
    "statistical reference transform"
  );
  if (transform.type !== "statisticalReference") {
    throw new Error(`Unsupported statistical reference transform "${transform.type}".`);
  }
  if (typeof transform.target !== "string" || transform.target.length === 0) {
    throw new TypeError("Statistical reference transform target must be a non-empty string.");
  }
  return transform;
}

export function deriveStatisticalReferenceValues(values, statistics, label) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error(`${label} population must contain at least one value.`);
  }
  values.forEach((value, index) => {
    if (!Number.isFinite(value)) {
      throw new TypeError(
        `${label} population value ${index} must be a finite number.`
      );
    }
  });
  return statistics.map(statistic => aggregateRows(
    values.map(value => ({ value })),
    "value",
    statistic.op === "quantile"
      ? { op: "quantile", probability: statistic.p }
      : statistic.op
  ));
}

// Position identity follows the source; statistical values retain their own
// output fields and population owner.
export function statisticalReferencePositions(source, config) {
  const fields = config.statistics.length === 1 ? [[config.axis, "value"]]
    : [[config.axis, "lower"], [`${config.axis}2`, "upper"]];
  return Object.fromEntries(fields.map(([channel, field]) => [channel,
    { field, fieldType: "quantitative", scale: source.encoding[config.axis].scale }]));
}
