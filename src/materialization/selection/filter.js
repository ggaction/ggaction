import { isPlainObject } from "../../core/immutable.js";
import {
  normalizeMarkSelector,
  selectMarkItemKeys
} from "../../grammar/markSelection.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { resolveMarkSelection } from "./state.js";
import { validateWorkLimit } from "../../core/validation.js";
import { validateVisibilityBinding } from "../markVisibility.js";

// One item per row of the mark's data.
function resolveRows(program, layer, selector) {
  const dataset = findDataset(program, layer.data);
  if (dataset === undefined) {
    throw new Error(`Mark "${layer.id}" requires an existing dataset.`);
  }
  const items = dataset.values.map((row, index) => ({
    key: `${layer.id}/row/${index}`,
    fields: isPlainObject(row) ? { ...row } : {},
    channels: {},
    properties: {},
    members: [row]
  }));
  return {
    selector,
    items,
    keys: selectMarkItemKeys(items, selector)
  };
}

/** Whether every final item of a mark has one value of `field`. */
export function itemsCarry(program, target, field) {
  return resolveMarkSelection(program, target, { items: [], empty: "all" }).items
    .every(item => Object.hasOwn(item.fields, field));
}

// A filter on a field states which rows to show. Marks that each carry one
// value of it are selected by that value; marks that stand for rows with
// several values of it keep the rows that match, before they are summarized.
export function resolveMarkFilterSelection(program, target, selector) {
  const normalized = normalizeMarkSelector(selector);
  const layer = findLayer(program, target);
  if (normalized.grain === "item" && normalized.field !== undefined &&
      (layer?.mark?.type === "point" || !itemsCarry(program, target, normalized.field))) {
    return resolveRows(program, layer, normalized);
  }
  return resolveMarkSelection(program, target, normalized);
}

export function resolveMarkVisibilitySelection(program, target, input) {
  const layer = findLayer(program, target), visibility = validateVisibilityBinding(layer, input);
  const { items } = resolveMarkSelection(program, target, { items: [], empty: "all" });
  const hidden = new Set(visibility.hidden), keys = [];
  let work = visibility.hidden.length;
  for (const item of items) {
    validateWorkLimit(work += 1 + item.key.length, "Visibility item work");
    if (!Object.hasOwn(item.fields ?? {}, visibility.field)) throw new Error("Visibility requires an unambiguous final-item category field.");
    if (!hidden.has(item.fields[visibility.field])) keys.push(item.key);
  }
  return { items, keys };
}
