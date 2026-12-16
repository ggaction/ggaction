import { closedAction } from "../../core/action.js";
import { validateUserId } from "../../core/identifiers.js";
import { chartNoteKinds, resolveEligibleLayer } from "../../selectors/layers.js";

// A note made by a create action is taken away by the remover named after it,
// as every other created thing is. Each is removeMark limited to its own kind
// of note: the call reads the same whatever else the chart has, a note that
// is not there changes nothing, and a target of another kind is not touched.
function noteRemover(operation, kind, noun) {
  return /* @__PURE__ */ closedAction(
    { op: operation, description: `Remove ${noun} and what it owns; returns the program unchanged when there is none.` },
    ["target"],
    function (args = {}) {
      const layer = resolveEligibleLayer(this, {
        target: args.target === undefined ? undefined : validateUserId(args.target, `${operation} target`),
        predicate: candidate => chartNoteKinds(this, candidate).includes(kind),
        label: operation
      });
      return this.removeMark({ target: layer.id });
    }
  );
}

const removeReferenceLine = noteRemover("removeReferenceLine", "referenceLine", "a reference line");
const removeReferenceBand = noteRemover("removeReferenceBand", "referenceBand", "a reference band");
const removeStatisticalReference = noteRemover("removeStatisticalReference", "statisticalReference", "a statistical reference");
const removeAnnotation = noteRemover("removeAnnotation", "annotation", "an annotation");

export function registerNoteRemovalActions(ProgramClass) {
  ProgramClass.prototype.removeReferenceLine = removeReferenceLine;
  ProgramClass.prototype.removeReferenceBand = removeReferenceBand;
  ProgramClass.prototype.removeStatisticalReference = removeStatisticalReference;
  ProgramClass.prototype.removeAnnotation = removeAnnotation;
}
