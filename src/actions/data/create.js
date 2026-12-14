import { stagedClosedAction } from "../../core/action.js";
import { datasetTaken } from "./taken.js";
import { resolveOptionalUserId } from "../../core/identifiers.js";
import { validateDataRows } from "../../core/validation.js";
import { firstSourceRevision, hasDataset, hasDatasetOwner } from "../../selectors/index.js";
import { datasetEditor } from "../../selectors/markOwners.js";
import { sourceIdentityForStages, writeSourceValuesStages } from "../primitives/datasetIdentity.js";
import { preparedSourceUpdate, writeSourceReceipt } from "./sourceContext.js";
import {
  inferDatasetSchema,
  normalizeSourceSchema,
  validateRowsAgainstSchema
} from "../../grammar/datasetSchema.js";

const OPTIONS = Object.freeze(["id", "values", "schema", "keyField", "keyFields", "keys"]);

// The dataset an unnamed createData would be a second of, and the action that revises it.
function defaultDatasetHolder(program) {
  // A revised source is one dataset: it is named by its first revision's id.
  const sources = [...new Map(program.semanticSpec.datasets.filter(dataset => dataset.source === undefined)
    .map(dataset => [dataset.logicalId ?? dataset.id, dataset])).values()].map(dataset => firstSourceRevision(program, dataset));
  const existing = hasDataset(program, "data") ? "data" : sources.length === 1 ? sources[0].id : undefined;
  if (existing === undefined) return { candidates: sources.map(dataset => dataset.id) };
  const { use, call } = datasetEditor(program, existing);
  return { existing, use, call };
}

export const createData = /* @__PURE__ */ stagedClosedAction(
  { op: "createData", description: "Create an immutable named dataset." }, OPTIONS,
  function* (args = {}) {
    const id = resolveOptionalUserId(args.id, {
      defaultId: "data",
      label: "Dataset id",
      operation: "createData",
      ambiguous: this.semanticSpec.datasets.length > 0,
      ...defaultDatasetHolder(this)
    });
    validateDataRows(args.values, "createData");
    const update = preparedSourceUpdate(args);
    const schema = update?.schema ?? (args.schema === undefined
      ? inferDatasetSchema(args.values)
      : normalizeSourceSchema(args.schema));
    yield;
    validateRowsAgainstSchema(args.values, schema, "createData");
    yield;
    if (hasDataset(this, id) || hasDatasetOwner(this, id)) {
      throw datasetTaken(this, id);
    }
    const identity = yield* sourceIdentityForStages(args, args.values, args);
    let prepared = args.schema === undefined && update === undefined ? this
      : this.editSemantic({ property: `dataset[${id}].schema`, value: schema });
    if (update !== undefined) prepared = writeSourceReceipt(prepared, id, update.receipt);
    return yield* writeSourceValuesStages(prepared, id, args.values, identity);
  }
);
