import { validateUserId } from "../../core/identifiers.js";
import { resolveConfiguredOwner } from "../../selectors/layers.js";
import { plotKindEditor } from "../charts/plots.js";

// editBoxPlot is editPlot under the box plot's name: the plot is made again
// from its request with the stated options, and everything authored on it
// since comes through the same way whichever editor names the change.
// `summary: false` withdraws precomputed summary columns.
export const editBoxPlot = /* @__PURE__ */ plotKindEditor({
  op: "editBoxPlot",
  description: "Revise one box plot and its owned components.",
  owner: (program, target) => resolveConfiguredOwner(program, target, {
    config: "boxPlot", kind: "box", materialized: true, operation: "editBoxPlot",
    missing: "No box-plot owner is available.",
    ambiguous: "Box-plot owner is ambiguous; provide target."
  }, validateUserId),
  restate: (program, changes) => changes.summary === false ? { ...changes, summary: undefined } : changes
});
