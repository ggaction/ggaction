const detailsByError = new WeakMap();

export function getErrorDetails(error) {
  return error !== null && (typeof error === "object" || typeof error === "function")
    ? detailsByError.get(error) : undefined;
}

// Attach metadata without modifying the thrown value or its existing class.
export function annotateError(error, details) {
  if (!(error instanceof Error)) return error;
  const previous = getErrorDetails(error);
  const merged = { ...details, ...previous };
  if (merged.candidates !== undefined) merged.candidates = Object.freeze([...merged.candidates]);
  if (merged.dependencies !== undefined) merged.dependencies = Object.freeze([...merged.dependencies]);
  detailsByError.set(error, Object.freeze(merged));
  return error;
}

// What an action says when a request would leave the chart as it is. The
// action wrapper answers such a request with the program unchanged, so the
// call reads the same whatever an earlier step did.

/** The same refusal, with the call that clears it appended for the caller. */
export function withGuidance(error, guidance, details = {}) {
  if (!(error instanceof Error)) return error;
  const guided = new error.constructor(`${error.message} ${guidance}`, { cause: error });
  return annotateError(guided, { ...details, ...getErrorDetails(error) });
}

/** Nothing of the kind a request is about is there: a removal has nothing to remove. */
export function nothingThere(message, details = {}) {
  return annotateError(new Error(message), { code: "missing-resource", ...details });
}

/** The request restates what the chart already says. */
export function noChange(message, details = {}) {
  return annotateError(new Error(message), { reason: "no-change", ...details });
}

/**
 * An edit was asked to change nothing: the request names what to edit and no
 * change. Typed like the option validators' own "requires at least one option".
 */
export function nothingStated(error) {
  return annotateError(error, { code: "invalid-option" });
}

// A create action named an id that something already has. The rejection keeps
// its sentence and adds the two ways on: the action that changes what is
// there, and another id for a second one.
export function duplicateIdError(message, id, use, call = use) {
  const guidance = use === undefined ? " Give the new one another id."
    : ` Use ${call} to change it, or give the new one another id.`;
  return annotateError(new Error(`${message}${guidance}`),
    { code: "duplicate-id", reason: "duplicate-id", resourceId: id, ...(use === undefined ? {} : { use }) });
}
