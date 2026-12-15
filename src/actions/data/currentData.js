import { registerRequestInvariant } from "../../core/action.js";
import { registerCandidateNaming } from "../../core/refusals.js";
import { authoredDataset } from "../../selectors/markOwners.js";
import { datasetName } from "../../selectors/datasets.js";

// The data a later request reads when it names none is the author's: a
// dataset a chart action derived for its own marks (a dot plot's summary, a
// filtered view) is never "the current data", so a data-less plot appended
// after one reads what that plot was drawn from. A revised derived dataset is
// named by its owner, the id the author wrote, never by its revision.
function authoredCurrentData(program) {
  const current = program.context.currentData;
  if (typeof current !== "string") return program;
  const authored = datasetName(program, authoredDataset(program, current));
  return authored === current ? program : program._withContext({ currentData: authored });
}

export function registerAuthoredCurrentData() {
  registerRequestInvariant(authoredCurrentData);
  registerCandidateNaming(datasetName);
}
