import { closedAction } from "../../core/action.js";
import { duplicateIdError, noChange } from "../../core/diagnostics.js";
import { normalizeParameterOptions } from "../../grammar/parameter.js";
import { findStoredResource } from "../../selectors/resources.js";

export const createParameter = /* @__PURE__ */ closedAction(
  { op: "createParameter", description: "Create an authored scalar parameter." },
  ["id", "value", "type", "nullable"], function (args = {}) {
    const { id, value, type, nullable } = normalizeParameterOptions(args);
    const existing = findStoredResource(this, "parameter", id);
    if (existing !== undefined) {
      if (existing.options.type === type && existing.options.nullable === nullable && Object.is(existing.result.value, value)) {
        throw noChange(`Parameter "${id}" already exists with this value.`);
      }
      throw duplicateIdError(`Parameter "${id}" already exists.`, id, "editParameter", `editParameter({ target: "${id}", value })`);
    }
    return this.editSemantic({ property: `resource[parameter:${id}]`, value: {
      kind: "parameter", id, revision: 0, algorithmVersion: "1",
      ownership: { mode: "authored" }, inputs: [], options: { type, nullable },
      result: { value }, provenance: { origin: "authored" }
    } });
  }
);
