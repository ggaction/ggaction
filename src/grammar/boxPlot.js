import { unknownOption } from "../core/validation.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { quantileSorted, stableDecimal } from "./numeric.js";

export const BOX_FIELDS = Object.freeze({
  q1: "__boxPlot_q1", median: "__boxPlot_median", q3: "__boxPlot_q3",
  lowerWhisker: "__boxPlot_lowerWhisker", upperWhisker: "__boxPlot_upperWhisker",
  lowerFence: "__boxPlot_lowerFence", upperFence: "__boxPlot_upperFence",
  count: "__boxPlot_count"
});

const TRANSFORM_KEYS = [
  "type", "category", "groupBy", "field", "method", "whisker", "factor", "as", "summary"
];
const OUTPUT_KEYS = Object.keys(BOX_FIELDS);

function field(value, label) {
  if (typeof value !== "string" || value.length === 0) throw new TypeError(`${label} must be a non-empty string.`);
  return value;
}

const SUMMARY_KEYS = Object.freeze(["min", "q1", "median", "q3", "max"]);

// A box stands for the rows of one category, or of one category and one value
// of each `groupBy` field (a series drawn beside the others in the band).
function groupFields(transform) {
  return [transform.category, ...(transform.groupBy ?? [])];
}

function missingKey(value) {
  return value === undefined || value === null || value === "";
}

function validateGroupBy(value, category) {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError("Box groupBy must be a non-empty array of field names.");
  }
  value.forEach((name, index) => field(name, `Box groupBy[${index}]`));
  if (new Set(value).size !== value.length || value.includes(category)) {
    throw new Error("Box groupBy fields must be distinct and differ from the category.");
  }
}

export function normalizeBoxSummary(value) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value) || Object.keys(value).length !== SUMMARY_KEYS.length ||
      !SUMMARY_KEYS.every(key => Object.hasOwn(value, key))) {
    throw new TypeError("Box summary requires min, q1, median, q3 and max field names.");
  }
  return cloneAndFreeze(Object.fromEntries(SUMMARY_KEYS.map(key => [key, field(value[key], `Box summary.${key}`)])));
}

function derivePrecomputedBoxData(rows, transform) {
  const { summary, as } = transform;
  const fields = groupFields(transform);
  const summaries = [];
  for (const row of rows) {
    if (fields.some(name => missingKey(row[name]))) continue;
    const values = SUMMARY_KEYS.map(role => row[summary[role]]);
    if (!values.every(Number.isFinite)) throw new TypeError("Precomputed box summaries require finite values for all five fields.");
    if (values.some((value, index) => index > 0 && value < values[index - 1])) {
      throw new RangeError("Box summary must satisfy min <= q1 <= median <= q3 <= max.");
    }
    const [min, q1, median, q3, max] = values;
    summaries.push({ ...Object.fromEntries(fields.map(name => [name, row[name]])), [as.q1]: q1, [as.median]: median,
      [as.q3]: q3, [as.lowerWhisker]: min, [as.upperWhisker]: max });
  }
  if (summaries.length === 0) throw new Error("Box transform requires at least one valid row.");
  return cloneAndFreeze({ summaries, outliers: [] });
}

function validateOutputs(as, occupied) {
  if (!isPlainObject(as)) throw new TypeError("Box as must be a plain object.");
  const keys = Object.keys(as);
  if (keys.length !== OUTPUT_KEYS.length || !OUTPUT_KEYS.every(key => Object.hasOwn(as, key))) {
    throw new Error(`Box as requires exactly ${OUTPUT_KEYS.join(", ")}.`);
  }
  const values = OUTPUT_KEYS.map(key => field(as[key], `Box as.${key}`));
  if (new Set(values).size !== values.length) throw new Error("Box output fields must be distinct.");
  if (values.some(value => occupied.has(value))) {
    throw new Error("Box output fields must not collide with input fields.");
  }
}

export function validateBoxTransform(value) {
  if (!isPlainObject(value)) throw new TypeError("Box transform must be a plain object.");
  const unknown = Object.keys(value).find(key => !TRANSFORM_KEYS.includes(key));
  if (unknown) throw unknownOption(new Error(`Unknown box transform property "${unknown}".`), unknown);
  if (!["boxSummary", "boxOutlier"].includes(value.type)) {
    throw new Error(`Unsupported box transform "${value.type}".`);
  }
  field(value.category, "Box category field");
  field(value.field, "Box measure field");
  validateGroupBy(value.groupBy, value.category);
  if (value.method === "precomputed") {
    const summary = normalizeBoxSummary(value.summary);
    if (summary === undefined || value.type !== "boxSummary" || value.field !== summary.median) {
      throw new Error("Precomputed box summaries require a summary mapping and its median measure field.");
    }
    if (value.whisker !== undefined || value.factor !== undefined) {
      throw new Error("Precomputed box summaries do not compute whiskers or factors.");
    }
    validateOutputs(value.as, new Set([...groupFields(value), ...Object.values(summary)]));
    return value;
  }
  if (value.summary !== undefined) throw new Error("Box summary fields require the precomputed method.");
  if (value.method !== "linear") throw new Error(`Unsupported box quantile method "${value.method}".`);
  const whisker = value.whisker ?? "tukey";
  if (!["tukey", "minmax"].includes(whisker)) {
    throw new Error(`Unsupported box whisker policy "${whisker}".`);
  }
  if (whisker === "tukey" && (!Number.isFinite(value.factor) || value.factor <= 0)) {
    throw new RangeError("Box factor must be positive and finite.");
  }
  if (whisker === "minmax" && value.factor !== undefined) {
    throw new Error("Box minmax whiskers do not accept factor.");
  }
  validateOutputs(value.as, new Set([...groupFields(value), value.field]));
  return value;
}

export function normalizeBoxTransform(options = {}) {
  if (options.summary !== undefined) {
    const summary = normalizeBoxSummary(options.summary);
    const normalized = { type: options.type ?? "boxSummary", category: options.category,
      ...(options.groupBy === undefined ? {} : { groupBy: options.groupBy }),
      field: options.field ?? summary.median, method: "precomputed", summary, as: options.as ?? BOX_FIELDS };
    if (options.factor !== undefined || (options.whisker !== undefined && options.whisker !== "minmax")) {
      throw new Error("Precomputed box summaries require minmax whiskers without a factor.");
    }
    validateBoxTransform(normalized);
    return cloneAndFreeze(normalized);
  }
  const {
    type = "boxSummary",
    category,
    groupBy,
    field: measure,
    whisker = "tukey",
    factor = 1.5,
    as = BOX_FIELDS
  } = options;
  if (whisker === "minmax" && Object.hasOwn(options, "factor")) {
    throw new Error("Box minmax whiskers do not accept factor.");
  }
  const normalized = {
    type,
    category,
    ...(groupBy === undefined ? {} : { groupBy }),
    field: measure,
    method: "linear",
    ...(whisker === "tukey" ? { factor } : { whisker }),
    as
  };
  validateBoxTransform(normalized);
  return cloneAndFreeze(normalized);
}


export function deriveBoxData(rows, transform) {
  if (!Array.isArray(rows)) throw new TypeError("Box rows must be an array.");
  validateBoxTransform(transform);
  if (transform.method === "precomputed") return derivePrecomputedBoxData(rows, transform);
  const { field: measure, factor, as } = transform;
  const fields = groupFields(transform);
  const whisker = transform.whisker ?? "tukey";
  const groups = [];
  const byKey = new Map();
  for (const row of rows) {
    const value = row[measure];
    if (fields.some(name => missingKey(row[name])) || value === undefined || value === null) continue;
    if (!Number.isFinite(value)) throw new TypeError(`Box field "${measure}" must contain finite numbers.`);
    const values = fields.map(name => row[name]);
    const key = JSON.stringify(values.map(item => [typeof item, item instanceof Date ? item.getTime() : item]));
    if (!byKey.has(key)) {
      const group = { values, rows: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    byKey.get(key).rows.push(row);
  }
  if (groups.length === 0) throw new Error("Box transform requires at least one valid row.");
  const summaries = [];
  const outlierSet = new Set();
  for (const group of groups) {
    const sorted = group.rows.map(row => row[measure]).sort((a, b) => a - b);
    const [q1, median, q3] = [0.25, 0.5, 0.75].map(probability =>
      stableDecimal(quantileSorted(sorted, probability))
    );
    const spread = q3 - q1;
    const lowerFence = whisker === "minmax"
      ? sorted[0]
      : stableDecimal(q1 - factor * spread);
    const upperFence = whisker === "minmax"
      ? sorted.at(-1)
      : stableDecimal(q3 + factor * spread);
    if (![lowerFence, upperFence].every(Number.isFinite)) {
      throw new RangeError("Box Tukey fences are outside the finite numeric range.");
    }
    const inliers = sorted.filter(value => value >= lowerFence && value <= upperFence);
    const lowerWhisker = inliers[0];
    const upperWhisker = inliers.at(-1);
    summaries.push({
      ...Object.fromEntries(fields.map((name, index) => [name, group.values[index]])),
      [as.q1]: q1, [as.median]: median, [as.q3]: q3,
      [as.lowerWhisker]: lowerWhisker, [as.upperWhisker]: upperWhisker,
      [as.lowerFence]: lowerFence, [as.upperFence]: upperFence, [as.count]: sorted.length
    });
    if (whisker === "tukey") {
      for (const row of group.rows) {
        if (row[measure] < lowerWhisker || row[measure] > upperWhisker) outlierSet.add(row);
      }
    }
  }
  return cloneAndFreeze({ summaries, outliers: rows.filter(row => outlierSet.has(row)).map(row => ({ ...row })) });
}
