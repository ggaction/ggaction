// The same question as src/core/programActions.js, for the selector layer:
// a full-entry stand-in on a Basic program is marked with this registered symbol.
const ENTRY_ACTION = Symbol.for("ggaction.entryAction");

/** Whether `program` runs the action `name` (a refusing full-entry stand-in does not). */
export function hasAction(program, name) {
  const value = program?.[name];
  return typeof value === "function" && value[ENTRY_ACTION] === undefined;
}
