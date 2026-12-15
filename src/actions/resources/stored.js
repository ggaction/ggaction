import { closedAction } from "../../core/action.js";
import { advisedError, annotateError } from "../../core/diagnostics.js";
import { addressOf } from "../../core/refusals.js";
import { validateUserId } from "../../core/identifiers.js";
import { STORED_RESOURCE_KINDS } from "../../core/resourceReference.js";
import { requireStoredResource } from "../../selectors/resources.js";
import { orderResourceDependencies, planStoredResourceRemoval } from "../../materialization/resourceState.js";

// The action that removes a resource of the chart's grammar, named at the
// address that action declares (refusals.js addressOf).
const OWN_REMOVAL = Object.freeze({
  data: "removeData", dataset: "removeData", scale: "removeScale", coordinate: "removeCoordinate",
  mark: "removeMark", layer: "removeMark"
});

export const removeResource = /* @__PURE__ */ closedAction(
  { op: "removeResource", description: "Remove an unreferenced stored resource.", scope: "any" }, ["kind", "id", "cascade"], function (args = {}) {
    if (!STORED_RESOURCE_KINDS.includes(args.kind)) {
      // A resource of the chart's grammar is removed by its own action.
      const own = Object.hasOwn(OWN_REMOVAL, args.kind) ? OWN_REMOVAL[args.kind] : undefined;
      throw annotateError(advisedError(`Unsupported stored resource kind${typeof args.kind === "string" ? ` "${args.kind}"` : ""}. ` +
        `It removes ${STORED_RESOURCE_KINDS.join(", ")}.`,
        own === undefined ? "" : ` A ${args.kind} is removed with ${own}({ ${addressOf(own)}: ${JSON.stringify(args.id)} }).`, undefined, TypeError),
      { code: "invalid-value", reason: "bad-value", optionPath: "kind", candidates: [...STORED_RESOURCE_KINDS],
        ...(own === undefined ? {} : { use: own, ...(typeof args.id === "string" ? { target: args.id } : {}) }) });
    }
    if (args.kind !== "font") this._assertUnitProgram("removeResource");
    validateUserId(args.id, "Resource id");
    if (Object.hasOwn(args, "cascade") && typeof args.cascade !== "boolean") throw new TypeError("Resource cascade must be boolean.");
    const resource = requireStoredResource(this, args);
    const apply = program => {
      let next = program;
      if (resource.kind === "font" && args.cascade === true &&
          program.materializationConfigs.textMetrics?.schemaVersion === 2 &&
          program.materializationConfigs.textMetrics.fonts.some(binding => binding.resource.id === resource.id)) {
        next = next.removeTextMetrics();
      }
      if (resource.kind === "image" && args.cascade === true) {
        for (const layer of program.semanticSpec.layers) if (layer.image?.id === resource.id && layer.image.kind === "image") {
          next = next.removeMark({ target: layer.id });
        }
      }
      const plan = planStoredResourceRemoval(next, resource, { cascade: args.cascade });
      for (const entry of orderResourceDependencies(plan).reverse()) next = next.editSemantic({ property: `resource[${entry.kind}:${entry.id}]`, remove: true });
      return next;
    };
    apply(this);
    return apply(this);
  });
