import { annotateError } from "../core/diagnostics.js";
import { cloneAndFreeze } from "../core/immutable.js";

export const ITEM_MISSING_MARK_TYPES = Object.freeze([
  "point", "bar", "rect", "tick", "rule", "text"
]);

// One word for leaving out a row whose field is missing: the derived-data
// actions say "drop" and "drop-row" for the same thing, and both read "skip".
const SKIP_WORDS = Object.freeze(["skip", "drop", "drop-row"]);

export function validateItemMissing(value, label = "Mark missing") {
  if (SKIP_WORDS.includes(value)) return "skip";
  if (value !== "error") {
    throw annotateError(new Error(`${label} must be "skip" or "error".`),
      { code: "invalid-value", optionPath: "missing", candidates: ["skip", "error"] });
  }
  return value;
}

/**
 * The policy a mark states, "skip" or "error"; a mark that states none is
 * read as it always was. A plot (create*Plot) states "skip"
 * for its mark when its rows miss a value it maps (see charts/missing.js),
 * so a plot draws the rows it can and inspectProgram counts the rest.
 */
export function resolveItemMissing(layer) {
  return layer.mark?.missing;
}

/** The fields a row needs and how many rows of the dataset miss one. */
export function countItemMissingRows(layer, dataset) {
  if (!ITEM_MISSING_MARK_TYPES.includes(layer.mark?.type) || !Array.isArray(dataset?.values)) return { count: 0, fields: [] };
  const fields = itemMissingFields(layer);
  const missed = new Set();
  let count = 0;
  for (const row of dataset.values) {
    const missing = fields.filter(field => row?.[field] === null || row?.[field] === undefined);
    if (missing.length === 0) continue;
    count += 1;
    for (const field of missing) missed.add(field);
  }
  return { count, fields: [...missed] };
}

function collectFields(value, fields, seen) {
  if (value === null || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (typeof value.field === "string" && value.field.length > 0) {
    fields.add(value.field);
  }
  for (const child of Object.values(value)) collectFields(child, fields, seen);
}

export function itemMissingFields(layer) {
  const fields = new Set();
  const seen = new Set();
  collectFields(layer.encoding ?? {}, fields, seen);
  for (const definition of Object.values(layer.conditionals ?? {})) {
    for (const condition of definition.conditions) collectFields(condition.value, fields, seen);
    collectFields(definition.otherwise, fields, seen);
  }
  return [...fields];
}

export function applyItemMissingPolicy(layer, dataset) {
  const policy = resolveItemMissing(layer);
  if (policy === undefined || !ITEM_MISSING_MARK_TYPES.includes(layer.mark?.type)) return dataset;
  validateItemMissing(policy, `${layer.mark.type} missing`);
  const named = itemMissingFields(layer);
  if (named.length === 0) return dataset;
  // Many consumers of one mark ask for its rows; the answer is the same each time.
  const key = `${policy}\u0000${named.join("\u0000")}`;
  const cached = complete.get(dataset)?.get(key);
  if (cached !== undefined) return cached;
  const result = withoutMissingRows(layer, dataset, named, policy);
  if (dataset !== null && typeof dataset === "object") {
    if (!complete.has(dataset)) complete.set(dataset, new Map());
    complete.get(dataset).set(key, result);
  }
  return result;
}

const complete = new WeakMap();

function withoutMissingRows(layer, dataset, fields, policy) {
  const eligible = [];
  const indices = [];
  for (const [index, row] of dataset.values.entries()) {
    const missing = fields.find(field => row[field] === null || row[field] === undefined);
    if (missing === undefined) {
      eligible.push(row);
      indices.push(index);
    } else if (policy === "error") {
      throw new Error(
        `${layer.mark.type} mark "${layer.id}" field "${missing}" is missing at row ${index}.`
      );
    }
  }
  if (eligible.length === dataset.values.length) return dataset;
  return cloneAndFreeze({ ...dataset, values: eligible,
    ...(dataset.rowKeys === undefined ? {} : { rowKeys: indices.map(index => dataset.rowKeys[index]) }),
    ...(dataset.lineage === undefined ? {} : { lineage: { ...dataset.lineage, rowRefs: indices.map(index => dataset.lineage.rowRefs[index]) } })
  });
}

export function applyRequestedItemMissingPolicy(layer, dataset, field) {
  if (typeof field !== "string" || field.length === 0) {
    return applyItemMissingPolicy(layer, dataset);
  }
  return applyItemMissingPolicy({
    ...layer,
    encoding: { ...layer.encoding, __requested: { field } }
  }, dataset);
}
