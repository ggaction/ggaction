import { stagedClosedAction } from "../../core/action.js";
import { duplicateIdError } from "../../core/diagnostics.js";
import { resolveOptionalUserId } from "../../core/identifiers.js";
import { validateDataRows } from "../../core/validation.js";
import { hasDataset, hasDatasetOwner } from "../../selectors/index.js";
import { sourceIdentityForStages, writeSourceValuesStages } from "../primitives/datasetIdentity.js";
import { preparedSourceUpdate, writeSourceReceipt } from "./sourceContext.js";
import {
  inferDatasetSchema,
  normalizeSourceSchema,
  validateRowsAgainstSchema
} from "../../grammar/datasetSchema.js";

const OPTIONS = Object.freeze(["id", "values", "schema", "keyField", "keyFields", "keys"]);

export const createData = /* @__PURE__ */ stagedClosedAction(
  { op: "createData", description: "Create an immutable named dataset." }, OPTIONS,
  function* (args = {}) {
    const id = resolveOptionalUserId(args.id, {
      defaultId: "data",
      label: "Dataset id",
      operation: "createData",
      ambiguous: this.semanticSpec.datasets.length > 0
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
      throw duplicateIdError(`Dataset "${id}" already exists.`, id, "reviseData", `reviseData({ id: "${id}", ... })`);
    }
    const identity = yield* sourceIdentityForStages(args, args.values, args);
    let prepared = args.schema === undefined && update === undefined ? this
      : this.editSemantic({ property: `dataset[${id}].schema`, value: schema });
    if (update !== undefined) prepared = writeSourceReceipt(prepared, id, update.receipt);
    return yield* writeSourceValuesStages(prepared, id, args.values, identity);
  }
);
