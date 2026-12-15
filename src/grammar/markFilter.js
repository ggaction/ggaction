import { unknownOption } from "../core/validation.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { normalizeMarkSelector, selectMarkItemKeys } from "./markSelection.js";
import { annotateError, exactlyOneOf } from "../core/diagnostics.js";
import { retainLineGapBoundaries } from "./lineMissing.js";
import { normalizeMarkVisibility } from "./markVisibility.js";

const TRANSFORM_KEYS = Object.freeze([
  "type", "target", "selector", "selectors", "visibility"
]);

export function markFilterSelectors(transform) {
  const hasSelector = Object.hasOwn(transform, "selector");
  const hasSelectors = Object.hasOwn(transform, "selectors");
  if (hasSelector === hasSelectors) {
    throw exactlyOneOf("Mark filter transform requires exactly one of selector or selectors.", ["selector", "selectors"]);
  }
  const selectors = hasSelector ? [transform.selector] : transform.selectors;
  if (!Array.isArray(selectors) || selectors.length === 0) {
    throw new TypeError("Mark filter selectors must be a non-empty array.");
  }
  return cloneAndFreeze(selectors.map(normalizeMarkSelector));
}

// What a filter is about: the field, channel or property it reads at its grain.
function filterSubject(selector) {
  const key = ["field", "channel", "property"].find(name => selector[name] !== undefined);
  return key === undefined ? undefined : `${selector.grain ?? "item"}:${key}:${selector[key]}`;
}

// A filter said again. With no mode, a filter replaces the earlier filters
// about the same subject, in their place, and joins the filters about other
// subjects; `mode` states either reading outright.
export function restateMarkFilter(previous, selector, mode) {
  if (previous === undefined || mode === "replace") return [selector];
  const subject = filterSubject(selector);
  if (mode === "compose" || subject === undefined ||
      !previous.some(candidate => filterSubject(candidate) === subject)) return [...previous, selector];
  const first = previous.findIndex(candidate => filterSubject(candidate) === subject);
  return previous.flatMap((candidate, index) =>
    filterSubject(candidate) !== subject ? [candidate] : index === first ? [selector] : []);
}

export function validateMarkFilterTransform(transform) {
  if (!isPlainObject(transform)) {
    throw new TypeError("Mark filter transform must be a plain object.");
  }
  const unknown = Object.keys(transform).find(
    key => !TRANSFORM_KEYS.includes(key)
  );
  if (unknown !== undefined) {
    throw unknownOption(new Error(`Unknown mark filter transform property "${unknown}".`), unknown);
  }
  if (transform.type !== "markFilter") {
    throw new Error(`Unsupported mark filter transform "${transform.type}".`);
  }
  if (typeof transform.target !== "string" || transform.target.length === 0) {
    throw new TypeError("Mark filter target must be a non-empty string.");
  }
  if (Object.hasOwn(transform, "visibility")) {
    if (Object.hasOwn(transform, "selector") || Object.hasOwn(transform, "selectors")) {
      throw new TypeError("Visibility views cannot also own native filter selectors.");
    }
    normalizeMarkVisibility(transform.visibility);
  } else markFilterSelectors(transform);
}

export function normalizeMarkFilterTransform(target, selectors) {
  const transform = {
    type: "markFilter",
    target,
    selectors: (Array.isArray(selectors) ? selectors : [selectors])
      .map(normalizeMarkSelector)
  };
  validateMarkFilterTransform(transform);
  return cloneAndFreeze(transform);
}

export function deriveMarkFilteredRows(sourceRows, items, selectedKeys, layer) {
  if (!Array.isArray(sourceRows)) {
    throw new TypeError("Mark filter source values must be an array.");
  }
  const selected = new Set(selectedKeys);
  const members = new Set(
    items
      .filter(item => selected.has(item.key))
      .flatMap(item => item.members)
  );
  const retained = retainLineGapBoundaries(sourceRows, members, layer);
  return cloneAndFreeze(sourceRows.filter(row => retained.has(row)));
}

// The rows a summary is computed from, kept by field selectors that each
// state which rows to show.
export function deriveObservationRows(values, selectors, use) {
  let rows = values;
  for (const selector of selectors) {
    if (selector.field === undefined || selector.grain !== "item") {
      throw annotateError(new Error("A filter on the rows a summary is computed from requires an item-grain observation field selector; " +
        `filter a drawn channel or property ${use ? "once removeMarkFilter has released the rows filter" : "on a part of the plot"}.`),
      { code: "invalid-value", reason: "selection-grain", ...(use && { use }) });
    }
    const items = rows.map((row, index) => ({ key: String(index), fields: row, channels: {}, properties: {}, members: [row] }));
    rows = deriveMarkFilteredRows(rows, items, selectMarkItemKeys(items, selector));
  }
  return rows;
}
