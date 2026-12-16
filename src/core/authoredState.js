import { advisedError, annotateError } from "./diagnostics.js";

// A plot editor that rebuilds its marks carries every decision authored on the
// plot. When the revised plot cannot express one of them, the edit is refused
// here: one message shape and one detail shape for every kind of decision, so
// a caller can recover from any of them the same way.
//
//   <operation> cannot keep <what>: <why>. <guidance>
//   details: { code, reason, use, target, ...extra }
//
// `use` names the action that releases or restates the decision.
export function authoredStateNotKept(operation, {
  what, cause, guidance, use, target,
  reason = "authored-state-not-kept", code = "incompatible-resource", ...extra
}) {
  const why = cause instanceof Error ? cause.message : String(cause);
  return annotateError(
    advisedError(`${operation} cannot keep ${what}: ${why}`, ` ${guidance}`,
      cause instanceof Error ? { cause } : undefined),
    { code, reason, use, target, ...extra }
  );
}
