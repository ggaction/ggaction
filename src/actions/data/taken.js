import { duplicateIdError } from "../../core/diagnostics.js";
import { datasetEditor } from "../../selectors/markOwners.js";

/** The refusal of a dataset id the chart already has, naming the call that changes that dataset. */
export function datasetTaken(program, id) {
  const { use, call } = datasetEditor(program, id);
  return duplicateIdError(`Dataset "${id}" already exists.`, id, use, call);
}
