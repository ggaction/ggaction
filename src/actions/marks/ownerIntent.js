import { findLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { applyMaterializationPlan } from "../../materialization/planner.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import { captureGuideAppearance, restoreGuideAppearance } from "../guides/carry.js";
import { captureTargetSelections, restoreTargetSelections } from "../selection/actions.js";
import { captureMarkLabels, restoreMarkLabels } from "./text/carry.js";
import { retainBorrowingDependents, restoreBorrowingDependents } from "./dependentReferences.js";
import { ownedDerivedData } from "./remove.js";
import { releaseMarkFilters, replayMarkFilters } from "../data/markFilterScope.js";
import { RECT_RADIUS_PROPERTIES } from "../../grammar/roundedRect.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { POSITION_CHANNELS } from "../../core/vocabulary.js";
import { annotateError } from "../../core/diagnostics.js";
import { captureLayerEncodings, restoreLayerEncodings } from "../encodings/carry.js";

// An owner editor that replaces its marks (remove, then create with revised
// options) must hand every later-authored decision back to the replacement.
// This module owns that rule so each facade does not keep its own partial list:
// detach before the removal, reattach after the rebuild.
//
// Carried: category order, constant mark appearance, field and conditional
// encodings of every non-position channel with their scales and legends,
// axis/grid/legend appearance and authored titles, attached labels, selections
// and highlights, and the final-item filter. A decision the revised plot can no
// longer honor is reported with the action that resolves it; it is never
// dropped silently.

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
    bindings: captureLayerEncodings(program, layer),
    categoryOrders
  };
}

/**
 * Record what the author decided about one owner after it was created, and
 * release the state that would block its replacement.
 */
export function detachOwnerIntent(program, ownerId) {
  const { program: next, filters } = releaseMarkFilters(program, ownerId);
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

// A category order belongs to the category the mark shows, not to the scale id
// that happens to position it. The rebuilt mark receives it on the channel that
// still reads the same scale (also after an orientation change), else on the
// one discrete position channel that shows the category now. Two candidates
// with nothing to tell them apart are never connected by guess.
function categoryOrderTarget(captured, layer) {
  if (layer.encoding?.[captured.channel]?.scale === captured.scale) return { channel: captured.channel };
  const sameScale = POSITION_CHANNELS.filter(channel => layer.encoding?.[channel]?.scale === captured.scale);
  if (sameScale.length === 1) return { channel: sameScale[0] };
  const discrete = POSITION_CHANNELS.filter(channel =>
    ["nominal", "ordinal"].includes(layer.encoding?.[channel]?.fieldType));
  const sameField = discrete.filter(channel => layer.encoding[channel].field === captured.field);
  if (sameField.length === 1) return { channel: sameField[0] };
  if (discrete.length === 1) return { channel: discrete[0] };
  return { candidates: sameField.length > 1 ? sameField : discrete };
}

function restoreCategoryOrders(program, intent, operation) {
  let next = program;
  for (const captured of intent.layers) {
    for (const entry of captured.categoryOrders) {
      const layer = findLayer(next, captured.id);
      if (layer === undefined) continue;
      const { channel, candidates } = categoryOrderTarget(entry, layer);
      if (channel === undefined) {
        // No discrete position is left to order: the revised plot has no category axis.
        if (candidates.length === 0) continue;
        throw annotateError(new Error(
          `${operation} cannot keep the category order of "${captured.id}": channels ` +
          `${candidates.join(" and ")} both show categories. Name one with orderCategories({ target: ` +
          `"${captured.id}", channel }) after this edit, or release the order with removeCategoryOrder({ target: ` +
          `"${captured.id}", channel: "${entry.channel}" }) before it.`
        ), { code: "ambiguous-resource", reason: "category-order-not-kept", use: "removeCategoryOrder",
          target: captured.id, candidates });
      }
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

/**
 * Hand the recorded decisions to the rebuilt owner. The owner keeps its id;
 * guides are matched by the scale they display. `revised` lists the mark style
 * properties and encoding channels the edit itself sets ("appearance" for all
 * style properties): the request being applied always wins over the state it
 * replaces. `baseline` rebuilds the owner from its unrevised options; it tells
 * an encoding the author appended from one the owner's options produce.
 */
export function reattachOwnerIntent(program, intent, operation, { revised = [], baseline } = {}) {
  if (findLayer(program, intent.owner) === undefined) return program;
  const channels = Array.isArray(revised) ? revised : [];
  // The baseline is built only when a rebuilt layer or legend differs from
  // what was captured; an owner that cannot rebuild its unrevised options
  // answers as if it had none.
  let reference;
  const unrevised = baseline === undefined ? undefined : () => {
    if (reference === undefined) {
      try { reference = { program: baseline() }; } catch { reference = { program: undefined }; }
    }
    return reference.program;
  };
  let next = restoreBorrowingDependents(program, intent.dependents, intent.owner);
  next = restoreMarkStyles(next, intent, revised);
  next = restoreLayerEncodings(next, intent.layers, operation, { part: "encoding", revised: channels, baseline: unrevised });
  next = restoreGuideAppearance(next, intent.guides, { baseline: unrevised });
  next = restoreCategoryOrders(next, intent, operation);
  next = restoreTargetSelections(next, intent.selections, operation);
  next = restoreLayerEncodings(next, intent.layers, operation, { part: "conditionals", revised: channels, baseline: unrevised });
  next = restoreMarkLabels(next, intent.labels, operation);
  const replayed = replayMarkFilters(next, intent.filters, operation);
  // The rebuilt owner stays the current mark; the data in view is its filtered
  // data again when a filter was replayed.
  return replayed._withContext(intent.filters.length === 0
    ? program.context
    : { ...program.context, currentData: replayed.context.currentData });
}
