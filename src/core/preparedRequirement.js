// Work that only a prepared, staged invocation can do (bounded edge routes)
// fails outside one with a marked error, so a synchronous pass that would
// redo it can tell this requirement from a real failure without importing
// the resource that raised it.
const requirements = new WeakSet();

export function markPreparedRequirement(error) {
  requirements.add(error);
  return error;
}

export function isPreparedRequirement(error) {
  return error !== null && typeof error === "object" && requirements.has(error);
}
