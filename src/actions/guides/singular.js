import { annotateError } from "../../core/diagnostics.js";

// A chart has at most one chart title, one legend per mark, and one line,
// tick set, label set, title and grid per axis. A request about one of them
// reads the same whatever an earlier step did: its edit creates it when it is
// missing, and its removal changes nothing when it is missing. Its strict
// create still rejects a duplicate and names the edit to use.

export function duplicateGuide(message, edit) {
  return annotateError(new Error(`${message} Use ${edit} to change it.`),
    { reason: "duplicate-resource", use: edit });
}

export function missingGuide(message, details = {}) {
  return annotateError(new Error(message), { reason: "missing-resource", ...details });
}
