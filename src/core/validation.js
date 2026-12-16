import { annotateError } from "./diagnostics.js";
import { isPlainObject } from "./immutable.js";
import { getMarkGraphicTypes } from "./vocabulary.js";

export const MAX_GENERATED_ITEMS = 10_000;
export const MAX_WORK_ITEMS = 10_000_000;
export const DEFAULT_POINT_ITEMS = 50_000;
export const MAX_POINT_ITEMS = 100_000;

export function validatePointItemCapacity(value = DEFAULT_POINT_ITEMS) {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_POINT_ITEMS) {
    throw annotateError(new RangeError(`Point maxItems must be an integer from 1 to ${MAX_POINT_ITEMS}.`), {
      code: "invalid-value", optionPath: "maxItems"
    });
  }
  return value;
}

export const MAX_GRAPH_PLOT_ITEMS = 100_000;
// Explicit graph plot graphic capacity; omission keeps the generated-item default.
export function validateGraphPlotItemCapacity(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_GRAPH_PLOT_ITEMS) {
    throw annotateError(new RangeError(`Graph plot maxItems must be an integer from 1 to ${MAX_GRAPH_PLOT_ITEMS}.`), {
      code: "invalid-value", optionPath: "maxItems"
    });
  }
  return value;
}

export function validateDataRows(values, label = "Dataset") {
  if (!Array.isArray(values)) {
    throw annotateError(new TypeError(`${label} requires values to be an array.`), { code: "invalid-value", optionPath: "values" });
  }
  for (let index = 0; index < values.length; index += 1) {
    if (!Object.hasOwn(values, index) || !isPlainObject(values[index])) {
      throw annotateError(new TypeError(`${label} requires every row to be a plain object; invalid row at index ${index}.`), { code: "invalid-value", optionPath: `values[${index}]` });
    }
  }
}

export function validateGeneratedItemLimit(
  value,
  label,
  maximum = MAX_GENERATED_ITEMS
) {
  if (value > maximum) {
    throw annotateError(new RangeError(`${label} must not exceed ${maximum}.`), { code: "resource-limit", optionPath: label, limit: maximum, actual: value });
  }
  return value;
}

export function validateWorkLimit(value, label) {
  return validateGeneratedItemLimit(value, label, MAX_WORK_ITEMS);
}

export function validateGraphicItemLimit(value, capacity) {
  const point = capacity.pointOwned && getMarkGraphicTypes("point").includes(capacity.graphicType);
  const label = point ? "Point mark item count" : capacity.label;
  const maximum = point ? validatePointItemCapacity(Object.hasOwn(capacity, "maxItems") ? capacity.maxItems : undefined)
    : Object.hasOwn(capacity, "graphMaxItems") ? validateGraphPlotItemCapacity(capacity.graphMaxItems) : MAX_GENERATED_ITEMS;
  if (point) validateGeneratedItemLimit(capacity.rawCount, label, maximum);
  return validateGeneratedItemLimit(value, label, maximum);
}

export function validateKeys(value, supported, label) {
  for (const key of Object.keys(value)) {
    if (!supported.includes(key)) {
      throw annotateError(new Error(`Unknown ${label} option "${key}".`),
        { code: "invalid-option", reason: "unknown-option", optionPath: key, candidates: [...supported] });
    }
  }
}

export function validateOptionObject(value, supported, label, {
  allowEmpty = true,
  plainObjectMessage = `${label} options must be a plain object.`,
  emptyMessage = `${label} requires at least one option.`,
  emptyError = TypeError
} = {}) {
  if (!isPlainObject(value)) {
    throw annotateError(new TypeError(plainObjectMessage), { code: "invalid-option" });
  }
  if (supported !== undefined) validateKeys(value, supported, label);
  if (!allowEmpty && Object.keys(value).length === 0) {
    throw annotateError(new emptyError(emptyMessage), { code: "invalid-option" });
  }
  return value;
}

export function noOptions(args, operation) {
  if (!isPlainObject(args) || Object.keys(args).length > 0) {
    throw annotateError(new Error(`${operation} does not accept options.`), { code: "invalid-option", reason: "unknown-option", operation, candidates: [] });
  }
}

export function sameOrderedValues(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function validateNonEmptyString(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw annotateError(new TypeError(`${label} must be a non-empty string.`), { code: "invalid-value", optionPath: label, expected: "non-empty string" });
  }
  return value;
}

export function validateUnitInterval(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw annotateError(new RangeError(
      `${label} must be between 0 and 1 (values from 0 to 1).`
    ), { code: "invalid-value", optionPath: label, expected: "number from 0 to 1" });
  }
  return value;
}

export function validatePositiveFinite(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw annotateError(new RangeError(`${label} must be a positive finite number.`), { code: "invalid-value", optionPath: label, expected: "positive finite number" });
  }
  return value;
}

export function validateNonNegativeFinite(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw annotateError(new RangeError(`${label} must be a non-negative finite number.`), { code: "invalid-value", optionPath: label, expected: "non-negative finite number" });
  }
  return value;
}

export function requireStringValue(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw annotateError(new TypeError(`${label} must be a non-empty string.`), { code: "invalid-value", optionPath: label, expected: "non-empty string" });
  }
  return value;
}

export function rejectUnknownProperties(value, supported, label) {
  const unknown = Object.keys(value).find(key => !supported.includes(key));
  if (unknown !== undefined) throw unknownOption(new Error(`Unknown ${label} property "${unknown}".`), unknown, supported);
}

// Every refusal of a word an option object does not take is the same typed
// refusal, whatever its message calls the object: the vocabulary contract
// reads it, and a neighbouring word is retried from it.
export function unknownOption(error, key, supported) {
  return annotateError(error, {
    code: "invalid-option", reason: "unknown-option", optionPath: key,
    ...(supported === undefined ? {} : { candidates: [...supported] })
  });
}

export function validateFontWeight(value, label, numberType = "number") {
  if (typeof value !== "string" && !Number.isFinite(value)) {
    throw annotateError(new TypeError(`${label} must be a string or ${numberType}.`), { code: "invalid-value", optionPath: label, expected: `string or ${numberType}` });
  }
  return value;
}

export function validateTextAlignment(style, label) {
  if (Object.hasOwn(style, "align") && !["left", "center", "right"].includes(style.align)) {
    throw annotateError(new TypeError(`${label} align requires left, center or right.`), { code: "invalid-value", optionPath: `${label} align`, candidates: ["left", "center", "right"] });
  }
}

export function validateTextStyle(config, label) {
  validateTextAlignment(config, label);
  validateNonEmptyString(config.color, `${label} color`);
  validatePositiveFinite(config.fontSize, `${label} fontSize`);
  validateNonEmptyString(config.fontFamily, `${label} fontFamily`);
  validateFontWeight(config.fontWeight, `${label} fontWeight`);
}
export function validateBoolean(value, label) {
  if (typeof value !== "boolean") {
    throw annotateError(new TypeError(`${label} must be a boolean.`), { code: "invalid-value", optionPath: label, expected: "boolean" });
  }
  return value;
}
