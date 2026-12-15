import { requireStringValue as nonEmptyField, unknownOption } from "../core/validation.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { annotateError, exactlyOneOf } from "../core/diagnostics.js";
import { isNominalValue, readNominalField } from "./scales/fields.js";
import { aggregateScalarValues } from "./aggregate.js";

export const CATEGORY_ORDER_CHANNELS = Object.freeze(["x", "y", "theta"]);
// Kinds that draw their categories in the order of their rows: a waterfall's
// running total and an OHLC series are read along that order, so their
// position encodings take no category order (their validators reject one).
export const DATA_ORDERED_MARK_TYPES = Object.freeze(["waterfall", "ohlc"]);

const DIRECTIONS = ["ascending", "descending"];
const AGGREGATES = ["sum", "mean", "median", "min", "max"];
export const CATEGORY_ORDER_AGGREGATES = Object.freeze([...AGGREGATES]);


const sameValue = Object.is;

export function normalizeCategoryOrder({ values, by, direction } = {}) {
  const hasValues = values !== undefined;
  const hasBy = by !== undefined;
  if (hasValues === hasBy) {
    throw exactlyOneOf("Category order requires exactly one of values or by.", ["values", "by"]);
  }
  if (hasValues) {
    if (direction !== undefined) {
      throw new Error("Explicit category order does not support direction.");
    }
    if (!Array.isArray(values) || values.length === 0) {
      throw new TypeError("Category order values must be a non-empty array.");
    }
    if (!values.every(isNominalValue)) {
      throw new TypeError("Category order values must contain nominal values.");
    }
    if (values.some((value, index) =>
      values.slice(0, index).some(previous => sameValue(previous, value)))) {
      throw new Error("Category order values must be unique.");
    }
    return cloneAndFreeze({ values });
  }
  if (!DIRECTIONS.includes(direction ?? "ascending")) {
    throw new Error(`Unsupported category order direction "${direction}".`);
  }
  let normalizedBy;
  if (["category", "count"].includes(by)) {
    normalizedBy = by;
  } else {
    if (!isPlainObject(by)) {
      throw annotateError(new TypeError("Category order by must be category, count, value, or a summary object."),
        { code: "invalid-value", reason: "bad-value", optionPath: "by", candidates: ["category", "count", "value"] });
    }
    const unknown = Object.keys(by).find(key => !["field", "aggregate"].includes(key));
    if (unknown !== undefined) {
      throw unknownOption(new Error(`Unknown category summary property "${unknown}".`), unknown);
    }
    // A count counts the rows of each category, whichever field it names.
    if (by.aggregate === "count") return cloneAndFreeze({ by: "count", direction: direction ?? "ascending" });
    const field = nonEmptyField(by.field, "Category summary field");
    if (!AGGREGATES.includes(by.aggregate)) {
      throw annotateError(new Error(`Unsupported category summary aggregate "${by.aggregate}". Use one of ${[...AGGREGATES, "count"].join(", ")}.`),
        { code: "invalid-value", reason: "statistic-unsupported", optionPath: "by.aggregate", candidates: [...AGGREGATES, "count"] });
    }
    normalizedBy = { field, aggregate: by.aggregate };
  }
  return cloneAndFreeze({ by: normalizedBy, direction: direction ?? "ascending" });
}

function observedCategories(rows, field) {
  return [...new Set(readNominalField(rows, field))];
}

function categoryComparison(left, right) {
  if (typeof left !== typeof right) {
    throw new TypeError("Category value ordering requires one uniform primitive type.");
  }
  if (typeof left === "number") return left - right;
  if (typeof left === "boolean") return Number(left) - Number(right);
  const leftPoints = Array.from(left, character => character.codePointAt(0));
  const rightPoints = Array.from(right, character => character.codePointAt(0));
  for (let index = 0; index < Math.min(leftPoints.length, rightPoints.length); index += 1) {
    if (leftPoints[index] !== rightPoints[index]) {
      return leftPoints[index] - rightPoints[index];
    }
  }
  return leftPoints.length - rightPoints.length;
}

function summaryValues(rows, categoryField, summary) {
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    const category = row[categoryField];
    const value = row[summary.field];
    if (!Number.isFinite(value)) {
      throw new TypeError(
        `Category summary field "${summary.field}" must contain a finite number at row ${index}.`
      );
    }
    const values = groups.get(category) ?? [];
    values.push(value);
    groups.set(category, values);
  }
  return new Map([...groups].map(([category, values]) => [
    category,
    aggregateScalarValues(values, summary.aggregate)
  ]));
}

// `strict` checks a list as its author gives it. A stored list is applied to
// whatever categories the data holds now: listed values that are absent are
// skipped, and they take their place again if the data brings them back.
export function resolveCategoryOrder(rows, categoryField, order, { strict = true } = {}) {
  const categories = observedCategories(rows, categoryField);
  if (Object.hasOwn(order, "values")) {
    const listed = order.values.filter(value => categories.some(category => sameValue(category, value)));
    if (strict && listed.length !== order.values.length) {
      const unknown = order.values.find(value => !listed.some(known => sameValue(known, value)));
      throw annotateError(new Error(`Unknown category order value "${unknown}".`),
        { code: "invalid-value", optionPath: "values", candidates: categories.map(String) });
    }
    return cloneAndFreeze([
      ...listed,
      ...categories.filter(category =>
        !order.values.some(value => sameValue(value, category)))
    ]);
  }
  const first = new Map(categories.map((value, index) => [value, index]));
  const metrics = order.by === "count"
    ? new Map(categories.map(category => [
        category,
        rows.filter(row => sameValue(row[categoryField], category)).length
      ]))
    : isPlainObject(order.by)
      ? summaryValues(rows, categoryField, order.by)
      : undefined;
  const direction = order.direction === "descending" ? -1 : 1;
  return cloneAndFreeze([...categories].sort((left, right) => {
    const comparison = order.by === "category"
      ? categoryComparison(left, right)
      : metrics.get(left) - metrics.get(right);
    return direction * comparison || first.get(left) - first.get(right);
  }));
}


/**
 * An `order` that lists values (a radar's axes) read from a direction word as
 * well: "ascending" or "descending" is the observed values sorted that way,
 * as orderCategories sorts categories by name. A list stays as written.
 */
export function listedOrder(requested, observed) {
  if (requested !== "ascending" && requested !== "descending") return requested;
  const direction = requested === "descending" ? -1 : 1;
  return [...observed].sort((left, right) => direction * categoryComparison(left, right));
}

export function normalizeLegendOrder(order) {
  if (order === "scale") return order;
  if (!isPlainObject(order)) {
    throw new TypeError('Legend order must be "scale", { values }, or { channel }.');
  }
  const keys = Object.keys(order);
  if (keys.length !== 1 || !["values", "channel"].includes(keys[0])) {
    throw exactlyOneOf("Legend order requires exactly one of values or channel.", ["values", "channel"]);
  }
  if (keys[0] === "values") return normalizeCategoryOrder({ values: order.values });
  if (!CATEGORY_ORDER_CHANNELS.includes(order.channel)) {
    throw new Error("Legend order channel must be x, y, or theta.");
  }
  return cloneAndFreeze({ channel: order.channel });
}

export function resolveLegendOrderDomain(domain, order, linked, observed = domain, original = domain) {
  if (order === undefined || order === "scale") return domain;
  const normalized = normalizeLegendOrder(order);
  if (normalized.values !== undefined) {
    const seen = [...new Set(observed)].filter(value => domain.some(item => Object.is(item, value)));
    const available = [...seen, ...domain.filter(value => !seen.some(item => Object.is(item, value)))];
    resolveCategoryOrder(original.map(value => ({ value })), "value", normalized);
    return resolveCategoryOrder(available.map(value => ({ value })), "value", {
      values: normalized.values.filter(value => domain.some(item => sameValue(item, value)))
    });
  }
  if (!Array.isArray(linked) || linked.length !== domain.length ||
    !domain.every(value => linked.some(other => Object.is(value, other)))) {
    throw new Error("Linked legend order requires the same categorical domain.");
  }
  return cloneAndFreeze(linked);
}
