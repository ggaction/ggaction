import { annotateError } from "../core/diagnostics.js";

// One unit rule for every rotation option: a bare number is radians, as the
// graphic spec stores it, and { value, unit } states the unit. A bare number
// past one full turn has no reading in radians that a smaller number does not
// write, so it is refused with the degrees form it almost always meant.
const UNIT_WORDS = Object.freeze({ radians: "radians", rad: "radians", degrees: "degrees", deg: "degrees" });
const UNITS = new Set(["radians", "degrees"]);
const FULL_TURN = 2 * Math.PI;

function toRadians(value, unit) {
  return unit === "degrees" ? value * Math.PI / 180 : value;
}

function refusal(error, value) {
  return annotateError(error, {
    code: "invalid-value", reason: "rotation-unit", optionPath: "rotation",
    ...(Number.isFinite(value) ? { expected: `{ value: ${value}, unit: "degrees" }` } : {})
  });
}

export function resolveRotation(value, label = "Rotation", {
  legacyUnit = "radians"
} = {}) {
  if (!UNITS.has(legacyUnit)) {
    throw new TypeError(`${label} legacy unit must be radians or degrees.`);
  }
  if (Number.isFinite(value)) {
    if (legacyUnit === "radians" && Math.abs(value) > FULL_TURN + 1e-9) {
      throw refusal(new RangeError(`${label} ${value} is a bare number, which is read as radians, and is more than one full turn. ` +
        `Write { value: ${value}, unit: "degrees" } for degrees, or { value: ${value}, unit: "radians" } to turn that far.`), value);
    }
    return toRadians(value, legacyUnit);
  }
  if (
    value !== null &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === 2 &&
    Object.hasOwn(value, "value") &&
    Object.hasOwn(value, "unit") &&
    Number.isFinite(value.value) &&
    Object.hasOwn(UNIT_WORDS, value.unit)
  ) {
    return toRadians(value.value, UNIT_WORDS[value.unit]);
  }
  throw refusal(new TypeError(
    `${label} must be a finite legacy number or { value, unit: "radians" | "degrees" }.`
  ));
}
