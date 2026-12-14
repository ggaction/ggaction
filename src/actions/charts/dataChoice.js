import { annotateError } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { findDataset } from "../../selectors/datasets.js";
import { authoredDatasets, currentAuthoredData } from "../../selectors/markOwners.js";

// A plot that names no data reads the data stated last. With several datasets
// of the author's that is a choice, and the fields the request names decide
// it before the order of calls does: the dataset stated last when it has
// them, else the only dataset that has them. When several others have them
// and the one stated last does not, the request is refused with their names.
// Datasets a chart action made for its own marks are never candidates.
const UNREAD = Object.freeze(new Set(["id", "data", "guides", "coordinate", "title", "text", "label"]));

function namedStrings(value, out, depth = 0) {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) { if (depth < 6) for (const entry of value) namedStrings(entry, out, depth + 1); }
  else if (isPlainObject(value) && depth < 6) {
    for (const [key, entry] of Object.entries(value)) if (!UNREAD.has(key)) namedStrings(entry, out, depth + 1);
  }
}

function hasColumn(rows, field) {
  if (!Array.isArray(rows)) return false;
  for (let index = 0; index < rows.length && index < 64; index += 1) {
    const row = rows[index];
    if (row !== null && typeof row === "object" && Object.hasOwn(row, field)) return true;
  }
  return false;
}

/** The dataset the fields of an untargeted request choose, or undefined to keep the data stated last. */
export function chooseUntargetedData(program, args, operation) {
  if (!isPlainObject(args) || args.data !== undefined) return undefined;
  const candidates = authoredDatasets(program);
  if (candidates.length < 2) return undefined;
  const rows = new Map(candidates.map(id => [id, findDataset(program, id)?.values]));
  const strings = new Set();
  namedStrings(args, strings);
  const fields = [...strings].filter(name => candidates.some(id => hasColumn(rows.get(id), name)));
  if (fields.length === 0) return undefined;
  const holders = candidates.filter(id => fields.every(field => hasColumn(rows.get(id), field)));
  const current = currentAuthoredData(program);
  // Data stated last whose rows are not known yet cannot be judged by its
  // fields: the request reads it, and is told what that data still needs.
  if (current !== undefined && candidates.includes(current) && !Array.isArray(rows.get(current))) return undefined;
  if (holders.length === 0 || holders.includes(current)) return undefined;
  if (holders.length === 1) return holders[0];
  throw annotateError(new Error(
    `${operation} requires data when multiple datasets are available: ${holders.map(id => `"${id}"`).join(" and ")} each have ` +
    `${fields.map(field => `"${field}"`).join(", ")}. Name one: ${operation}({ data: "${holders[0]}", ... }).`
  ), { code: "ambiguous-resource", optionPath: "data", candidates: holders, use: operation });
}
