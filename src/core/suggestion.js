// The call a refusal names in `use` is one the program takes. A refusal that
// knows several ways on tries them, in order of preference, on the program the
// refused request extends, and names the first that succeeds; with none, it
// names none. Programs are immutable, so a try changes nothing.

/** The first of `calls` (`{ action, options }`) the program takes, or undefined. */
export function workingCall(program, calls) {
  for (const call of calls) {
    if (call === undefined || typeof program?.[call.action] !== "function") continue;
    try {
      program[call.action](call.options);
      return call;
    } catch {
      // Not this one.
    }
  }
  return undefined;
}

function written(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(written).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length === 0 ? "{}" : `{ ${entries.map(([key, item]) => `${key}: ${written(item)}`).join(", ")} }`;
  }
  return String(value);
}

/** A call as an author writes it: `switchMark({ to: "bar", color: "s" })`. */
export function callText({ action, options = {} }) {
  return `${action}(${Object.keys(options).length === 0 ? "" : written(options)})`;
}

/** The details a refusal states for the call it names. */
export function useDetails(call) {
  if (call === undefined) return {};
  const target = call.options?.target ?? call.options?.source;
  return { use: call.action, ...(typeof target === "string" ? { target } : {}) };
}
