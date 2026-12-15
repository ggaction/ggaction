import { assertIndependentOverlayGeometry } from "../../grammar/overlay.js";
import { closedAction } from "../../core/action.js";
import { nothingThere, unresolvedResource } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";
import { validateNonEmptyString } from "../../core/validation.js";
import { readQuantitativeField } from "../../grammar/scales/index.js";
import { validatePathOrderDirection } from "../../grammar/pathOrder.js";
import {
  assertPathOrderCompatible,
  pathOrderCompatibility
} from "../../materialization/marks/pathOrder.js";
import {
  canMaterializeArea,
  canMaterializeLine
} from "../../materialization/marks/index.js";
import { findLayer } from "../../selectors/layers.js";
import { setEncodingProperties } from "./shared.js";

const ENCODE_OPTIONS = Object.freeze([
  "target", "field", "fieldType", "order"
]);
const REMOVE_OPTIONS = Object.freeze(["target"]);

function resolvePathOrderLayer(program, target, { active = false } = {}) {
  const requested = target === undefined
    ? undefined
    : validateUserId(target, "Path order target");
  if (requested !== undefined) {
    const layer = findLayer(program, requested);
    if (layer === undefined) {
      throw new Error(`Unknown path order target "${requested}".`);
    }
    if (active && layer.encoding?.pathOrder === undefined) {
      throw nothingThere(`Mark "${requested}" has no path order encoding.`);
    }
    assertPathOrderCompatible(
      program,
      layer,
      active ? "removePathOrder" : "encodePathOrder"
    );
    return layer;
  }
  const pathLayers = program.semanticSpec.layers.filter(layer =>
    ["line", "area"].includes(layer.mark?.type)
  );
  const candidates = pathLayers.filter(layer =>
    pathOrderCompatibility(program, layer).compatible &&
    (!active || layer.encoding?.pathOrder !== undefined)
  );
  const current = candidates.find(
    layer => layer.id === program.context.currentMark
  );
  if (current !== undefined) return current;
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1) {
    throw unresolvedResource("path order target is ambiguous; provide target.", candidates.map(layer => layer.id), { optionPath: "target" });
  }
  if (!active && pathLayers.length === 1) {
    assertPathOrderCompatible(program, pathLayers[0], "encodePathOrder");
  }
  if (active) {
    throw nothingThere(pathLayers.length === 1
      ? `Mark "${pathLayers[0].id}" has no path order encoding.`
      : "path order requires an eligible layer.");
  }
  throw new Error("path order requires an eligible layer.");
}

function rematerializePath(program, layer) {
  if (layer.mark.type === "line") {
    return canMaterializeLine(program, layer)
      ? program.rematerializeLineMark({ id: layer.id })
      : program;
  }
  return canMaterializeArea(program, layer)
    ? program.rematerializeAreaMark({ id: layer.id })
    : program;
}

const encodePathOrder = /* @__PURE__ */ closedAction(
  {
    op: "encodePathOrder",
    description: "Order vertices within each Cartesian path series."
  }, ENCODE_OPTIONS,
  function (args = {}) {
    const field = validateNonEmptyString(args.field, "Path order field");
    const fieldType = args.fieldType ?? "quantitative";
    if (fieldType !== "quantitative") {
      throw new Error("encodePathOrder requires a quantitative field.");
    }
    const order = validatePathOrderDirection(args.order ?? "ascending");
    const layer = resolvePathOrderLayer(this, args.target);
    assertIndependentOverlayGeometry(layer, "encodePathOrder");
    const dataset = assertPathOrderCompatible(this, layer, "encodePathOrder");
    readQuantitativeField(dataset.values, field);

    const next = setEncodingProperties(this, layer.id, "pathOrder", {
      field,
      fieldType,
      order
    });
    return rematerializePath(next, findLayer(next, layer.id));
  }
);

const removePathOrder = /* @__PURE__ */ closedAction(
  {
    op: "removePathOrder",
    description: "Remove explicit path order and restore automatic ordering."
  }, REMOVE_OPTIONS,
  function (args = {}) {
    const layer = resolvePathOrderLayer(this, args.target, { active: true });
    const next = this.editSemantic({
      property: `layer[${layer.id}].encoding.pathOrder`,
      remove: true
    });
    return rematerializePath(next, findLayer(next, layer.id));
  }
);

export function registerPathOrderEncodingActions(ProgramClass) {
  ProgramClass.prototype.encodePathOrder = encodePathOrder;
  ProgramClass.prototype.removePathOrder = removePathOrder;
}
