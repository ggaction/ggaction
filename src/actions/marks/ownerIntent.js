import { findLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { applyMaterializationPlan } from "../../materialization/planner.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import { captureGuideAppearance, restoreGuideAppearance } from "../guides/carry.js";
import { captureTargetSelections, restoreTargetSelections } from "../selection/actions.js";
import { captureMarkLabels, restoreMarkLabels } from "./text/carry.js";
import { retainBorrowingDependents, restoreBorrowingDependents } from "./dependentReferences.js";
import { ownedDerivedData } from "./remove.js";
import { RECT_RADIUS_PROPERTIES } from "../../grammar/roundedRect.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { POSITION_CHANNELS } from "../../core/vocabulary.js";

// An owner editor that replaces its marks (remove, then create with revised
// options) must hand every later-authored decision back to the replacement.
// This module owns that rule so each facade does not keep its own partial list:
// detach before the removal, reattach after the rebuild.
//
// Carried: category order, constant mark appearance, axis/grid/legend
// appearance and authored titles, attached labels, selections and highlights,
// and the final-item filter. A decision the revised plot can no longer honor is reported with the
// action that resolves it; it is never dropped silently.

const MARK_STYLE_KEYS = Object.freeze([
  "fill", "opacity", "stroke", "strokeWidth", "strokeDash", ...STROKE_STYLE_PROPERTIES,
  "shape", "radius", "clip", "outline", "shadow", "maxItems", "curve", "barWidth",
  ...RECT_RADIUS_PROPERTIES
]);
const SHARED_PAINT_KEYS = Object.freeze(["fill", "opacity", "stroke", "strokeWidth"]);
function pick(source, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(source, key)).map(key => [key, source[key]]));
}

function layerScales(layer) {
  return POSITION_CHANNELS.map(channel => layer.encoding?.[channel]?.scale).filter(Boolean);
}

function captureLayer(program, id) {
  const layer = findLayer(program, id);
  const config = program.markConfigs[id] ?? {};
  const categoryOrders = POSITION_CHANNELS.flatMap(channel => {
    const encoding = layer.encoding?.[channel];
    return encoding?.categoryOrder === undefined
      ? [] : [{ channel, scale: encoding.scale, field: encoding.field, order: encoding.categoryOrder }];
  });
  return {
    id,
    markType: layer.mark?.type,
    style: pick(config, MARK_STYLE_KEYS),
    barAppearance: config.barAppearance,
    categoryOrders
  };
}

/**
 * Record what the author decided about one owner after it was created, and
 * release the state that would block its replacement.
 */
export function detachOwnerIntent(program, ownerId) {
  let next = program;
  const filters = [];
  for (const id of ownedClosure(program, ownerId)) {
    const filter = next.markConfigs[id]?.markFilter;
    if (filter?.selectors === undefined) continue;
    filters.push({ target: id, selectors: filter.selectors });
    next = next.removeMarkFilter({ target: id });
  }
  const ids = ownedClosure(next, ownerId);
  const layers = ids.map(id => captureLayer(next, id));
  const scales = new Set(ids.flatMap(id => layerScales(findLayer(next, id))));
  const intent = {
    owner: ownerId,
    layers,
    filters,
    guides: captureGuideAppearance(next, scales, ids),
    labels: captureMarkLabels(next, ids),
    selections: captureTargetSelections(next, ids)
  };
  const borrowing = retainBorrowingDependents(next, ids, scales, ownedDerivedData(next, ids));
  return { program: borrowing.program, intent: { ...intent, dependents: borrowing.dependents } };
}

function without(source, keys) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

// `revised` names the appearance the edit itself decides; the edit wins there.
function restoredStyle(captured, rebuilt, layer, revised) {
  if (captured.markType === layer.mark?.type) {
    return {
      ...rebuilt,
      ...without(captured.style, revised),
      ...(captured.barAppearance === undefined ? {}
        : { barAppearance: { ...rebuilt.barAppearance, ...without(captured.barAppearance, revised) } })
    };
  }
  // A changed mark type keeps the paint decisions both types understand.
  const paint = without(captured.markType === "bar"
    ? pick(captured.barAppearance ?? {}, SHARED_PAINT_KEYS)
    : pick(captured.style, SHARED_PAINT_KEYS), revised);
  if (Object.keys(paint).length === 0) return rebuilt;
  if (layer.encoding?.color !== undefined) delete paint.fill;
  if (paint.stroke === undefined || paint.stroke === false) delete paint.strokeWidth;
  return layer.mark?.type === "bar"
    ? { ...rebuilt, barAppearance: { ...rebuilt.barAppearance, ...paint } }
    : { ...rebuilt, ...paint };
}

function restoreMarkStyles(program, intent, revised) {
  if (revised === "appearance") return program;
  let next = program;
  for (const captured of intent.layers) {
    const layer = findLayer(next, captured.id);
    if (layer === undefined) continue;
    const rebuilt = next.markConfigs[captured.id] ?? {};
    const restored = restoredStyle(captured, rebuilt, layer, revised);
    if (JSON.stringify(restored) === JSON.stringify(rebuilt)) continue;
    next = next._withMarkConfig(captured.id, restored);
    const step = getMarkMaterializationStep(next, layer);
    if (step !== undefined) next = applyMaterializationPlan(next, [step]);
  }
  return next;
}

function categoryOrderTarget(program, captured, layer) {
  const sameChannel = layer.encoding?.[captured.channel];
  if (sameChannel?.scale === captured.scale) return captured.channel;
  return POSITION_CHANNELS.find(channel => layer.encoding?.[channel]?.scale === captured.scale);
}

function restoreCategoryOrders(program, intent, operation) {
  let next = program;
  for (const captured of intent.layers) {
    for (const entry of captured.categoryOrders) {
      const layer = findLayer(next, captured.id);
      if (layer === undefined) continue;
      const channel = categoryOrderTarget(next, entry, layer);
      if (channel === undefined) continue;
      try {
        next = next.orderCategories({ target: captured.id, channel, ...entry.order });
      } catch (error) {
        throw new Error(
          `${operation} cannot keep the category order of "${captured.id}": ${error.message} ` +
          `Revise it with orderCategories or release it with removeCategoryOrder({ target: "${captured.id}", ` +
          `channel: "${entry.channel}" }) before this edit.`,
          { cause: error }
        );
      }
    }
  }
  return next;
}

function restoreFilters(program, intent, operation) {
  let next = program;
  for (const { target, selectors } of intent.filters) {
    if (findLayer(next, target) === undefined) continue;
    selectors.forEach((selector, index) => {
      try {
        next = next.filterMarks({ target, ...selector, ...(index === 0 ? {} : { mode: "compose" }) });
      } catch (error) {
        throw new Error(
          `${operation} cannot keep the mark filter of "${target}": ${error.message} ` +
          `Release it with removeMarkFilter({ target: "${target}" }) before this edit.`,
          { cause: error }
        );
      }
    });
  }
  return next;
}

/**
 * Hand the recorded decisions to the rebuilt owner. The owner keeps its id;
 * guides are matched by the scale they display. `revised` lists the mark style
 * properties the edit itself sets ("appearance" for all of them): the request
 * being applied always wins over the state it replaces.
 */
export function reattachOwnerIntent(program, intent, operation, { revised = [] } = {}) {
  if (findLayer(program, intent.owner) === undefined) return program;
  let next = restoreBorrowingDependents(program, intent.dependents, intent.owner);
  next = restoreMarkStyles(next, intent, revised);
  next = restoreGuideAppearance(next, intent.guides);
  next = restoreCategoryOrders(next, intent, operation);
  next = restoreTargetSelections(next, intent.selections, operation);
  next = restoreMarkLabels(next, intent.labels, operation);
  next = restoreFilters(next, intent, operation);
  return next._withContext(program.context);
}
