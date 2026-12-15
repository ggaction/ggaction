import { annotateError } from "./diagnostics.js";

// The actions a program can run. A program of the Basic entry answers a call
// of the full entry with a typed refusal instead of a bare `TypeError`, so
// such a name is a function on it that only refuses; a capability question
// ("does this program edit plots?") asks here, never `typeof`.
const UNAVAILABLE = new WeakSet();

/** Whether `program` runs the action `name` (a refusing full-entry stand-in does not). */
export function hasAction(program, name) {
  const value = program?.[name];
  return typeof value === "function" && !UNAVAILABLE.has(value);
}

/**
 * Give `ProgramClass` a refusing stand-in for every action of `names` it does
 * not have: calling it says which entry has the action and how to continue
 * the same program there.
 */
export function refuseActionsOfEntry(ProgramClass, names, { entry, continueWith }) {
  for (const name of names) {
    if (name in ProgramClass.prototype) continue;
    const refuse = function () {
      throw annotateError(new Error(
        `${name} is an action of the full "${entry}" entry, not of this program's entry. ` +
        `Continue the same program there with ${continueWith}, then call ${name}.`),
      { code: "incompatible-resource", reason: "entry-action", action: name, operation: name, expected: entry });
    };
    UNAVAILABLE.add(refuse);
    Object.defineProperty(ProgramClass.prototype, name, { configurable: true, writable: true, enumerable: false, value: refuse });
  }
}
