import { hasAction } from "../../core/programActions.js";
import { ACTION_OPTIONS } from "../../core/actionContract.js";
import { bindFilterTransform } from "./filterBinding.js";
import { chartOwned, noChange } from "../../core/diagnostics.js";
import { chartOwnedDatasets, plotOwner } from "../../selectors/markOwners.js";
import { datasetTaken } from "./taken.js";
import { bindComputedTransform } from "./computedBinding.js";
import { validateDatasetTransformInput } from "../../grammar/transformInput.js";
import { assertIndependentOverlayGeometry } from "../../grammar/overlay.js";
import {resolveDatasetTransformInputs} from "./shared.js";
import { closedAction } from "../../core/action.js";
import { preparedDatasetIdentity, withPreparedDatasetIdentity } from "../primitives/datasetIdentity.js";
import { validateGraphicItemLimit } from "../../core/validation.js";
import { resolveGraphicItemCapacity } from "../../selectors/graphicCapacity.js";
import { validateUserId } from "../../core/identifiers.js";

import {
  findDataset,
  hasDataset,
  hasDatasetOwner,
  missingDataset,
  resolveDatasetReference
} from "../../selectors/datasets.js";
import { requireLayer } from "../../selectors/layers.js";
import { applyLayerDataRematerialization } from
  "../../materialization/dependencies.js";
import { collectResourceReferences } from "../../core/resourceReferences.js";
import {
  assertFieldsAvailable,
  transformInputFields
} from "../../grammar/datasetSchema.js";

const OPTIONS = Object.freeze(["id", "source", "transform"]);
const RELEASE_OPTIONS = Object.freeze(["id"]);
const REBIND_OPTIONS = Object.freeze(["id", "data"]);
const BIND_OPTIONS = Object.freeze(["target", "data"]);
const OWNED_MARK_ROLES = Object.freeze([
  "boxPlot",
  "errorBand",
  "errorBandBoundary",
  "errorBar",
  "gradientPlot",
  "ecdfPlot",
  "regression",
  "statisticalReference"
]);

export const createDerivedData = /* @__PURE__ */ closedAction(
  { op: "createDerivedData", description: "Create an immutable derived dataset definition." }, OPTIONS,
  function (args = {}) {
    const id = validateUserId(args.id, "Derived dataset id");
    const requestedSource = validateUserId(args.source, "Source dataset id");
    const source = resolveDatasetReference(
      this,
      requestedSource,
      "Source dataset"
    ).id;
    if (hasDataset(this, id) || hasDatasetOwner(this, id)) {
      throw datasetTaken(this, id);
    }
    if (!hasDataset(this, source)) {
      throw missingDataset(this, source, `Unknown source dataset "${source}".`);
    }
    validateDatasetTransformInput(args.transform);
    const requestedTransform = args.transform[0];
    const transforms = requestedTransform.type === "lookup"
      ? [resolveDatasetTransformInputs(this, requestedTransform)]
      : requestedTransform.type === "computed"
        ? [bindComputedTransform(this, resolveDatasetReference(this, source, "Source dataset"), requestedTransform)]
        : requestedTransform.type === "filter"
          ? [bindFilterTransform(this, resolveDatasetReference(this, source, "Source dataset"), requestedTransform)]
          : args.transform;
    const withSource = this.editSemantic({ property: `dataset[${id}].source`, value: source });
    const created = withPreparedDatasetIdentity(
      { property: `dataset[${id}].transform`, value: transforms }, preparedDatasetIdentity(args),
      options => withSource.editSemantic(options));
    const input = resolveDatasetReference(created, source, "Source dataset");
    const transform = transforms[0];
    assertFieldsAvailable(input.schema, transformInputFields(transform), {
      data: input.id,
      operation: "createDerivedData"
    });
    return created;
  }
);

export const releaseDerivedData = /* @__PURE__ */ closedAction(
  {
    op: "releaseDerivedData",
    description: "Release one unreferenced derived dataset."
  }, RELEASE_OPTIONS,
  function (args = {}) {
    const validatedId = validateUserId(args.id, "Derived dataset id");
    const dataset = findDataset(this, validatedId);
    if (dataset === undefined || dataset.source === undefined) {
      throw new Error(`Unknown derived dataset "${validatedId}".`);
    }
    const references = collectResourceReferences(this, {
      kind: "data",
      id: validatedId
    });
    const selfOwners = references.filter(reference =>
      reference.ownerKind === "dataOwner" &&
      reference.path.at(-1) === "current"
    );
    if (references.some(reference =>
      reference.strength === "live" && !selfOwners.includes(reference)
    )) return this;
    let next = this.editSemantic({
      property: `dataset[${validatedId}]`,
      remove: true
    });
    next = next._withoutMaterializationConfig([
      "calculations", "datasets", validatedId
    ]);
    next = next._withoutMaterializationConfig(["regressionFits", validatedId]);
    next = next._withoutMaterializationConfig(["rowProvenance", validatedId]);
    for (const owner of selfOwners) {
      const [, family, ownerId] = owner.path;
      next = next._withoutMaterializationConfig(["data", family, ownerId]);
    }
    return next;
  }
);

export const rebindLayerData = /* @__PURE__ */ closedAction(
  {
    op: "rebindLayerData",
    description: "Rebind one semantic layer to an existing dataset."
  }, REBIND_OPTIONS,
  function (args = {}) {
    const id = validateUserId(args.id, "Layer id");
    const requestedData = validateUserId(args.data, "Layer dataset id");
    const data = resolveDatasetReference(
      this,
      requestedData,
      "Layer dataset"
    ).id;
    const layer = requireLayer(this, id);
    if (!hasDataset(this, data)) {
      throw missingDataset(this, data, `Layer dataset "${data}" does not exist.`);
    }
    const dataset = findDataset(this, data);
    if (layer.mark?.type === "point" && Array.isArray(dataset.values)) {
      validateGraphicItemLimit(dataset.values.length, {
        ...resolveGraphicItemCapacity(this, { id, label: "Point mark item count" }),
        rawCount: dataset.values.length
      });
    }
    return this.editSemantic({
      property: `layer[${id}].data`,
      value: data
    });
  }
);

// A mark a plot draws from data it derived for itself reads what the plot
// reads: the data is the plot's to change (editPlot({ data })).
function assertIndependentMark(program, layer) {
  assertIndependentOverlayGeometry(layer, "bindMarkData");
  const config = program.markConfigs[layer.id] ?? {};
  const role = OWNED_MARK_ROLES.find(key => config[key] !== undefined);
  if (role !== undefined) {
    // The lifecycle that owns the mark reads its data: it is rebound through
    // that lifecycle's own editor where it takes data, else through the plot.
    const editor = `edit${role[0].toUpperCase()}${role.slice(1)}`;
    const own = hasAction(program, editor) && (ACTION_OPTIONS[editor] ?? []).some(([name]) => name === "data");
    const owner = own ? layer.id : plotOwner(program, layer.id) ?? layer.id;
    const use = own ? editor : hasAction(program, "editPlot") ? "editPlot" : undefined;
    throw chartOwned(`Mark "${layer.id}" is owned by its ${role} lifecycle, which reads its data.`, layer.id, owner, use);
  }
  const source = findDataset(program, layer.data);
  // A plot that derived the rows its mark reads (a dot plot's summary) reads
  // its own data: the mark is rebound through the plot.
  const owner = chartOwnedDatasets(program).get(layer.data);
  if (owner !== undefined) {
    throw chartOwned(`Mark "${layer.id}" draws rows its plot derived from its data; the plot reads the data.`, layer.id, owner,
      hasAction(program, "editPlot") ? "editPlot" : undefined);
  }
  const transform = source?.transform?.[0]?.type;
  if (["density", "ecdf", "horizon", "markFilter"].includes(transform)) {
    const owner = plotOwner(program, layer.id) ?? layer.id;
    throw chartOwned(`Mark "${layer.id}" consumes owned ${transform} data; its plot reads the source.`, layer.id, owner,
      hasAction(program, "editPlot") ? "editPlot" : undefined);
  }
}

function applyMarkDataBinding(program, target, data) {
  const rebound = program.rebindLayerData({ id: target, data });
  return applyLayerDataRematerialization(rebound, target);
}

export const bindMarkData = /* @__PURE__ */ closedAction(
  {
    op: "bindMarkData",
    description: "Atomically bind one independent mark to materialized data."
  }, BIND_OPTIONS,
  function (args = {}) {
    const target = validateUserId(args.target, "Mark target id");
    const requestedData = validateUserId(args.data, "Mark dataset id");
    const data = resolveDatasetReference(
      this,
      requestedData,
      "Mark dataset"
    ).id;
    const layer = requireLayer(this, target);
    const dataset = findDataset(this, data);
    if (dataset === undefined) {
      throw missingDataset(this, data, `Mark dataset "${data}" does not exist.`);
    }
    if (!Array.isArray(dataset.values)) {
      throw new Error(`Mark dataset "${data}" requires materialized values.`);
    }
    if (layer.data === data) {
      throw noChange(`Mark "${target}" already uses dataset "${data}".`);
    }
    assertIndependentMark(this, layer);

    // Finish the entire dependency plan on an immutable speculative branch.
    // A field, type, coordinate, scale, guide, label, selection, or highlight
    // incompatibility therefore rejects before this action returns any state.
    applyMarkDataBinding(this, target, data);
    return applyMarkDataBinding(this, target, data);
  }
);
