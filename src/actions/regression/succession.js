import { findDataset } from "../../selectors/datasets.js";
import { applyRevisionPlan, buildSourceRevisionPlan } from "../data/edit.js";

// A fit stays in the chart after its regression is gone for as long as another
// dataset is derived from it (its statistics, say). The regression fitted to
// the same points next succeeds it: what read the earlier fit reads the new
// one, and the earlier fit is released.

/** Whether `id` is a regression fit no mark draws any more. */
export function isHeldRegressionFit(program, id) {
  return findDataset(program, id)?.transform?.[0]?.type === "regression" &&
    !program.semanticSpec.layers.some(layer => layer.data === id);
}

export function succeedRegressionFit(program, earlier, id) {
  const readers = buildSourceRevisionPlan(program, earlier, id);
  const next = applyRevisionPlan(program, undefined, readers, { retain: new Set([earlier]) });
  return findDataset(next, earlier)?.source === undefined ? next : next.releaseDerivedData({ id: earlier });
}
