import { annotateError } from "../../core/diagnostics.js";
import { callText, useDetails } from "../../core/suggestion.js";
import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";

// A role given a field of another type than the one it reads (words where it
// measures) is refused as that mistake, before the plot is taken apart and
// whichever editor names it: `reason: "field-type"`, the role in
// `optionPath`, and in `candidates` the columns of the type the role reads,
// any of which the same call takes.

export function fieldTypeOf(rows, field) {
  return inferFieldTypeOfValues(rows, field);
}

export function columnsOfType(rows, type, skip = []) {
  return [...new Set((rows ?? []).flatMap(row => row !== null && typeof row === "object" ? Object.keys(row) : []))]
    .filter(column => !column.startsWith("__") && !skip.includes(column) && fieldTypeOf(rows, column) === type);
}

const typeWords = type => ({ quantitative: "numbers", nominal: "words", temporal: "dates" })[type] ?? `${type ?? "no"} values`;

export function fieldTypeRefused({ operation, target, key, field, holds, reads, rows, cause, fallback, candidates: taken, only = false,
  written = column => column }) {
  // Columns the call was seen to take (`only`: those alone) come first.
  const candidates = [...new Set([...(taken ?? []), ...(only ? [] : columnsOfType(rows, reads, [field]))])];
  const column = candidates[0] ?? fallback;
  const call = { action: operation, options: { ...(target === undefined ? {} : { target }), [key]: column === undefined ? undefined : written(column) } };
  const example = call.options[key] === undefined ? "" : `, such as ${callText(call)}`;
  return annotateError(new Error(`${operation} ${key} field "${field}" holds ${typeWords(holds)}, and the ${key} of ` +
    `${target === undefined ? "the plot" : `"${target}"`} reads ${typeWords(reads)}; name a ${reads} field${example}.`,
  cause === undefined ? undefined : { cause }), {
    code: "invalid-value", reason: "field-type", optionPath: key, field, candidates,
    ...(call.options[key] === undefined ? {} : useDetails(call))
  });
}
