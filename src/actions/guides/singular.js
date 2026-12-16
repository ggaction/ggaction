import { hasAction } from "../../core/programActions.js";
import { registerActionRecovery } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";

// A chart has at most one chart title, one legend per mark, and one line,
// tick set, label set, title and grid per axis. A request about one of them
// reads the same whatever an earlier step did: its edit creates it when it is
// missing, its removal changes nothing when it is missing, and its create
// revises it when it is there, so the later request decides. A create whose
// options only make sense for a guide that does not exist yet is still
// rejected, with the edit to use.

/** An existing guide as its create action would describe it: what it is bound to and what it is configured as. */
export function guideBinding(program, collection, key, component) {
  const semantic = program.semanticSpec.guides?.[collection]?.[key] ?? {};
  const stored = program.guideConfigs?.[collection]?.[key] ?? {};
  return {
    scale: semantic.scale ?? stored.scale,
    coordinate: stored.coordinate ?? semantic.coordinate,
    target: stored.target ?? semantic.target,
    config: component === undefined ? stored : stored[component] ?? {}
  };
}

// The guide each rejection is about. Kept beside the error, not in its details.
const existingGuides = new WeakMap();

export function duplicateGuide(message, edit, existing = {}) {
  const error = annotateError(new Error(`${message} Use ${edit} to change it.`),
    { reason: "duplicate-resource", use: edit });
  existingGuides.set(error, existing);
  return error;
}

// What a create action says its guide belongs to. An edit of the guide does
// not take these: the guide is bound already.
const BINDING_OPTIONS = Object.freeze(["scale", "coordinate", "target"]);

function states(stored, asked) {
  if (asked !== null && typeof asked === "object" && !Array.isArray(asked)) {
    return stored !== null && typeof stored === "object" &&
      Object.entries(asked).every(([key, value]) => states(stored[key], value));
  }
  return JSON.stringify(stored) === JSON.stringify(asked);
}

// The guide a create action asks for is already there. Bound the way the
// request names, it is the same guide, so the request revises it: what it
// says that the guide does not already say goes through the edit the
// rejection names, and a request that says nothing new leaves the guide as it
// is. A request for another binding, or one the edit does not take, keeps the
// original rejection.
function reviseExistingGuide(program, args, error) {
  const details = getErrorDetails(error);
  if (details?.reason !== "duplicate-resource" || !hasAction(program, details.use)) return undefined;
  const existing = existingGuides.get(error) ?? {};
  const binding = {};
  const request = {};
  for (const [key, value] of Object.entries(args ?? {})) {
    if (value === undefined) continue;
    if (BINDING_OPTIONS.includes(key)) {
      if (existing[key] !== undefined && existing[key] !== value) return undefined;
      binding[key] = value;
    } else if (key === "channels") {
      // Which legends to make. The one this rejection is about is made; an
      // edit would read the list as everything the mark's legend may show.
      continue;
    } else if (!states(existing.config?.[key], value)) request[key] = value;
  }
  if (Object.keys(request).length === 0) return program;
  let refusal;
  for (const attempt of [{ ...binding, ...request }, request]) {
    try {
      return program[details.use](attempt);
    } catch (failure) {
      // Try the request without its binding; failing that, the rejection stands,
      // unless the edit refused a value the request wrote: that is its cause.
      const path = getErrorDetails(failure)?.optionPath?.split(" ").pop();
      if (typeof path === "string" && Object.hasOwn(request, path.split(".")[0])) refusal ??= failure;
    }
  }
  if (refusal !== undefined) throw refusal;
  return undefined;
}

registerActionRecovery(reviseExistingGuide);

export function missingGuide(message, details = {}) {
  return annotateError(new Error(message), { code: "missing-resource", reason: "missing-resource", ...details });
}
