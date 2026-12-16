import { annotateError, duplicateIdError } from "../../core/diagnostics.js";
import { resolveItemSelection } from "./itemSelection.js";
import { validateUserId } from "../../core/identifiers.js";
import { normalizeSelectionSelector } from "../../grammar/selectionExpression.js";
import { requireLayer } from "../../selectors/layers.js";
import { requireSelectionPolicy, resolveMarkItems, resolveMarkSourceItems } from "./policies/index.js";
import { selectionPredicate as resolveSelectionPredicate } from "./predicate.js";

export function resolveMarkSelection(program, target, selector) {
  const normalized = normalizeSelectionSelector(selector);
  return resolveItemSelection(program, resolveMarkItems(program, target, normalized.grain), normalized);
}

export function resolveSelectionCreationId(program, id, target) {
  const resolved = validateUserId(
    id ?? `${target}Selection`,
    "Selection id"
  );
  if (program.materializationConfigs.selections?.[resolved] !== undefined) {
    throw duplicateIdError(`Selection "${resolved}" already exists.`, resolved, "editMarkSelection",
      `editMarkSelection({ selection: "${resolved}", ... })`);
  }
  return resolved;
}


export function selectionPredicate(program, definition) {
  return resolveSelectionPredicate(program, definition, { resolveMarkItems, resolveMarkSourceItems });
}

export function resolveStoredSelection(program, id, { sourceOnly = false, membership = false } = {}) {
  const selections = program.materializationConfigs.selections ?? {};
  const requested = id ?? program.context.currentSelection;
  const resolvedId = requested ?? (
    Object.keys(selections).length === 1 ? Object.keys(selections)[0] : undefined
  );
  const candidates = Object.keys(selections);
  if (resolvedId === undefined) {
    if (candidates.length === 0) {
      throw annotateError(new Error(
        "Selection resolution requires an existing selection. Select marks first with " +
        "selectMarks({ target, where }), or pass `select` to an action that takes one, such as highlightMarks."
      ), { code: "missing-resource", reason: "no-selection", use: "selectMarks", optionPath: "selection" });
    }
    throw annotateError(new Error(`Selection is ambiguous; provide selection. The chart has ${
      candidates.map(id => `"${id}"`).join(", ")}.`), { code: "ambiguous-resource", optionPath: "selection", candidates });
  }
  validateUserId(resolvedId, "Selection id");
  const definition = selections[resolvedId];
  if (definition === undefined) {
    throw annotateError(new Error(`Unknown selection "${resolvedId}".${candidates.length === 0 ? ""
      : ` The chart has ${candidates.map(id => `"${id}"`).join(", ")}.`}`),
    { code: "missing-resource", resourceId: resolvedId, optionPath: "selection", candidates });
  }
  const predicate = selectionPredicate(program, definition);
  if (sourceOnly && predicate.property !== undefined) throw new Error("Facet source links cannot project a concrete-property selection; use fields or original rows.");
  const layer = requireLayer(program, definition.target), policy = requireSelectionPolicy(layer.mark.type);
  const sourceMembership = membership && (typeof policy.sourceMembership === "function"
    ? policy.sourceMembership(program, layer) : policy.sourceMembership) === true;
  const sourceItems = sourceOnly || sourceMembership ? resolveMarkSourceItems(program, definition.target, definition.grain) : undefined;
  const resolved = sourceOnly || sourceMembership && predicate.property === undefined
    ? resolveItemSelection(program, sourceItems, predicate)
    : resolveMarkSelection(program, definition.target, predicate);
  // Concrete-property predicates keep their actual picture evaluation while
  // semantic availability still distinguishes projection clipping from removal.
  if (sourceMembership) return Object.freeze({ id: resolvedId, definition, ...resolved, items: sourceItems });
  return Object.freeze({ id: resolvedId, definition, ...resolved });
}
