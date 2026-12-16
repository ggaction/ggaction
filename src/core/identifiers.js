import { annotateError } from "./diagnostics.js";
export const USER_ID_SOURCE = "[A-Za-z0-9_-]+";

const USER_ID_PATTERN = new RegExp(`^${USER_ID_SOURCE}$`);

export function validateUserId(id, label = "ID") {
  if (typeof id !== "string" || !USER_ID_PATTERN.test(id)) {
    throw annotateError(new TypeError(
      `${label} must contain only letters, numbers, _ or - and must not be empty.`
    ), { code: "invalid-value", optionPath: label, expected: "id of letters, numbers, _ or -" });
  }

  return id;
}

// A create action that leaves out `id` asks for the one resource of its role,
// named by its default id. When the chart already has one, the request reads
// like a create of that id: it is refused as a duplicate, naming what holds the
// role and the action that changes it (`existing`, `use`), and the message says
// to give a second one its own id. No numbered id is ever invented.
export function resolveOptionalUserId(id, {
  defaultId,
  label = "ID",
  operation,
  ambiguous = false,
  existing,
  use,
  call = `${use}({ target: "${existing}", ... })`,
  candidates
}) {
  if (id !== undefined) return validateUserId(id, label);
  if (ambiguous) {
    const guidance = existing === undefined ? " Pass id to add another one."
      : use === undefined ? ` "${existing}" already has that role: pass id to add another one.`
        : ` "${existing}" already has that role: use ${call} to change it, or pass id to add another one.`;
    throw annotateError(new Error(
      `${operation} requires an explicit ${label.toLowerCase()} because its default is ambiguous.${guidance}`
    ), {
      code: "duplicate-id", reason: "duplicate-id", operation, optionPath: "id",
      ...(existing === undefined ? {} : { resourceId: existing }),
      ...(use === undefined || existing === undefined ? {} : { use, target: existing }),
      ...(candidates === undefined ? {} : { candidates })
    });
  }
  return validateUserId(defaultId, label);
}
