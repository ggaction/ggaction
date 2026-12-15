import { annotateError } from "./diagnostics.js";

// The actions a program can run. A program of the Basic entry answers a call
// of the full entry with a typed refusal instead of a bare `TypeError`, so
// such a name is a function on it that only refuses; a capability question
// ("does this program edit plots?") asks here, never `typeof`.
// The stand-in is marked with a registered symbol, so a layer that may not
// import core (selectors) asks the same question in src/selectors/programActions.js.
export const ENTRY_ACTION = Symbol.for("ggaction.entryAction");

// A program class whose actions are the library's own (an entry), as against
// an author's subclass of one.
const LIBRARY_PROGRAM = Symbol.for("ggaction.libraryProgram");

/** Mark `ProgramClass` as one of the library's own program classes. */
export function markLibraryProgram(ProgramClass) {
  Object.defineProperty(ProgramClass, LIBRARY_PROGRAM, { value: true });
}

/** Whether `ProgramClass` itself (not a subclass of it) is a library program class. */
export function isLibraryProgram(ProgramClass) {
  return typeof ProgramClass === "function" && Object.hasOwn(ProgramClass, LIBRARY_PROGRAM);
}

/** Whether `program` runs the action `name` (a refusing full-entry stand-in does not). */
export function hasAction(program, name) {
  const value = program?.[name];
  return typeof value === "function" && value[ENTRY_ACTION] === undefined;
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
    Object.defineProperty(refuse, ENTRY_ACTION, { value: entry });
    Object.defineProperty(ProgramClass.prototype, name, { configurable: true, writable: true, enumerable: false, value: refuse });
  }
}
