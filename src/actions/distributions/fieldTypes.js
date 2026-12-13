import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";

// A position that names a field and no type takes the type its values have:
// numbers measure, anything else names categories. Every distribution plot
// (box, violin, gradient) reads its two positions this way.

export function inferPositionFieldType(dataset, encoding, label) {
  if (encoding.fieldType !== undefined) return encoding.fieldType;
  if (typeof encoding.field !== "string" || encoding.field.length === 0) {
    throw new TypeError(`${label} field must be a non-empty string.`);
  }
  if (!dataset.values.some(row => row?.[encoding.field] !== undefined && row[encoding.field] !== null &&
    row[encoding.field] !== "")) {
    throw new Error(`${label} field "${encoding.field}" has no values.`);
  }
  return inferFieldTypeOfValues(dataset.values, encoding.field) ?? "nominal";
}

/** The position with its type stated, or as given when nothing can be read. */
export function typedPosition(dataset, encoding, label) {
  if (encoding === undefined || encoding.fieldType !== undefined || typeof encoding.field !== "string" ||
    !Array.isArray(dataset?.values) || !dataset.values.some(row => row?.[encoding.field] !== undefined &&
      row[encoding.field] !== null && row[encoding.field] !== "")) return encoding;
  return { ...encoding, fieldType: inferPositionFieldType(dataset, encoding, label) };
}
