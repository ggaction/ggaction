// The actions a program can run. A capability question ("does this program
// edit plots?") asks here, never `typeof`; a layer that may not import core
// (selectors) asks the same question in src/selectors/programActions.js.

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

/** Whether `program` runs the action `name`. */
export function hasAction(program, name) {
  return typeof program?.[name] === "function";
}
