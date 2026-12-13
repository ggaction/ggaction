import {
  applyBarHighlight,
  applyRectHighlight,
  applyPathHighlight,
  applyPointHighlight,
  applyRuleHighlight,
  dimUnselectedMarkItems,
  editMarkSelection,
  extendGroupHighlights,
  highlightMarks,
  placeSelectedMarkItemsLast,
  rematerializeMarkHighlights,
  rematerializeThemeHighlights,
  removeMarkHighlight,
  removeMarkSelection,
  selectMarks
} from "./actions.js";
import { registerRequestInvariant } from "../../core/action.js";
import { registerThemeHighlightReconciler } from "../theme/reconcile.js";
import { registerSelectionExpressionResolver } from "../../materialization/selection/expression.js";
import { resolveStoredSelection } from "../../materialization/selection/state.js";
import { materializeSelectionPreview } from "./preview.js";

export function registerSelectionActions(ProgramClass) {
  registerSelectionExpressionResolver(ProgramClass, resolveStoredSelection, materializeSelectionPreview);
  registerThemeHighlightReconciler(rematerializeThemeHighlights);
  registerRequestInvariant(extendGroupHighlights);
  ProgramClass.prototype.selectMarks = selectMarks;
  ProgramClass.prototype.materializeSelectionPreview = materializeSelectionPreview;
  ProgramClass.prototype.editMarkSelection = editMarkSelection;
  ProgramClass.prototype.removeMarkHighlight = removeMarkHighlight;
  ProgramClass.prototype.removeMarkSelection = removeMarkSelection;
  ProgramClass.prototype.highlightMarks = highlightMarks;
  ProgramClass.prototype.applyBarHighlight = applyBarHighlight;
  ProgramClass.prototype.applyRectHighlight = applyRectHighlight;
  ProgramClass.prototype.applyPathHighlight = applyPathHighlight;
  ProgramClass.prototype.applyPointHighlight = applyPointHighlight;
  ProgramClass.prototype.applyRuleHighlight = applyRuleHighlight;
  ProgramClass.prototype.dimUnselectedMarkItems = dimUnselectedMarkItems;
  ProgramClass.prototype.placeSelectedMarkItemsLast = placeSelectedMarkItemsLast;
  ProgramClass.prototype.rematerializeMarkHighlights = rematerializeMarkHighlights;
}
