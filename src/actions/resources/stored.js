import { closedAction } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";
import { STORED_RESOURCE_KINDS } from "../../core/resourceReference.js";
import { requireStoredResource } from "../../selectors/resources.js";
import { orderResourceDependencies, planStoredResourceRemoval } from "../../materialization/resourceState.js";

const OWN_REMOVAL = Object.freeze({
  data: { action: "removeData", option: "id" }, dataset: { action: "removeData", option: "id" },
  scale: { action: "removeScale", option: "id" }, coordinate: { action: "removeCoordinate", option: "id" },
  mark: { action: "removeMark", option: "target" }, layer: { action: "removeMark", option: "target" }
});

export const removeResource = /* @__PURE__ */ closedAction(
  { op: "removeResource", description: "Remove an unreferenced stored resource.", scope: "any" }, ["kind", "id", "cascade"], function (args = {}) {
    if (!STORED_RESOURCE_KINDS.includes(args.kind)) {
      // A resource of the chart's grammar is removed by its own action.
      const own = OWN_REMOVAL[args.kind];
      throw annotateError(new TypeError(`Unsupported stored resource kind${typeof args.kind === "string" ? ` "${args.kind}"` : ""}. ` +
        `It removes ${STORED_RESOURCE_KINDS.join(", ")}.` +
        (own === undefined ? "" : ` A ${args.kind} is removed with ${own.action}({ ${own.option}: ${JSON.stringify(args.id)} }).`)),
      { code: "invalid-value", reason: "bad-value", optionPath: "kind", candidates: [...STORED_RESOURCE_KINDS],
        ...(own === undefined ? {} : { use: own.action, ...(typeof args.id === "string" ? { target: args.id } : {}) }) });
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
