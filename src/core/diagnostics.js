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

// A create action named an id that something already has. The rejection keeps
// its sentence and adds the two ways on: the action that changes what is
// there, and another id for a second one.
export function duplicateIdError(message, id, use, call = use) {
  const guidance = use === undefined ? " Give the new one another id."
    : ` Use ${call} to change it, or give the new one another id.`;
  return annotateError(new Error(`${message}${guidance}`),
    { code: "duplicate-id", reason: "duplicate-id", resourceId: id, ...(use === undefined ? {} : { use }) });
}
