// The same question as src/core/programActions.js, for the selector layer.

/** Whether `program` runs the action `name`. */
export function hasAction(program, name) {
  return typeof program?.[name] === "function";
}
