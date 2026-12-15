import { isPlainObject } from "../core/immutable.js";

// Output field names are written one way everywhere: `as: { <role>: field }`.
// A transform that stores them as a list (density's [value, density], a
// flatten's one name per field) reads that object into its list in role
// order, a role left out keeping its default; the list it stores is unchanged.
export function outputFieldList(as, roles, defaults) {
  if (!isPlainObject(as)) return as;
  const unknown = Object.keys(as).filter(key => !roles.includes(key));
  if (unknown.length > 0) {
    throw new TypeError(`Output fields "as" names roles ${roles.map(role => `"${role}"`).join(", ")}; "${unknown[0]}" is not one.`);
  }
  return roles.map((role, index) => as[role] ?? defaults[index]);
}

// A list written where a transform stores roles ({ key, value }) is read in
// role order the same way.
export function outputFieldRoles(as, roles) {
  if (!Array.isArray(as)) return as;
  if (as.length !== roles.length) {
    throw new TypeError(`Output fields "as" as a list names ${roles.length} fields (${roles.join(", ")}).`);
  }
  return Object.fromEntries(roles.map((role, index) => [role, as[index]]));
}
