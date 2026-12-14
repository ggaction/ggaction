import { findLayer } from "../../selectors/layers.js";
import { findGraphicParent } from "../../grammar/schemas/graphicTree.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { applyMaterializationPlan } from "../../materialization/planner.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import { captureGuideAppearance, restoreGuideAppearance } from "../guides/carry.js";
import { captureTargetSelections, restoreTargetSelections } from "../selection/actions.js";
import { captureMarkLabels, restoreMarkLabels } from "./text/carry.js";
import { retainBorrowingDependents, restoreBorrowingDependents } from "./dependentReferences.js";
import { ownedDerivedData } from "./remove.js";
import { releaseMarkFilters, releaseSourceFilter, replayMarkFilters } from "../data/markFilterScope.js";
import { RECT_RADIUS_PROPERTIES } from "../../grammar/roundedRect.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { POSITION_CHANNELS } from "../../core/vocabulary.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { captureLayerEncodings, restoreLayerEncodings } from "../encodings/carry.js";
import { colorProperty } from "../encodings/colorProperty.js";

// An owner editor that replaces its marks (remove, then create with revised
// options) must hand every later-authored decision back to the replacement.
// This module owns that rule so each facade does not keep its own partial list:
// detach before the removal, reattach after the rebuild.
//
// Carried: category order, constant mark appearance, field and conditional
// encodings of every non-position channel with their scales and legends,
// axis/grid/legend appearance and authored titles, attached labels, selections
// and highlights, point jitter and packing, the final-item filter, and a filter
// on a composite plot's observations. A decision the revised plot can no
// longer honor is reported with the action that resolves it; it is never
// dropped silently.

// `fillExplicit`: a rect's or text's fill the author gave (rather than its default); it goes with the fill.
export const MARK_STYLE_KEYS = Object.freeze([
  "fill", "fillExplicit", "opacity", "stroke", "strokeWidth", "strokeDash", ...STROKE_STYLE_PROPERTIES,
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
    return encoding?.categoryOrder === undefined ? [] : [{ channel, scale: encoding.scale, field: encoding.field,
      order: encoding.categoryOrder, follows: program.materializationConfigs.measureOrders?.[id]?.[channel]?.measure === true }];
  });
  return {
    id,
    markType: layer.mark?.type,
    // Whether a field coloured the mark: a constant colour said over none outranks one the rebuild derives.
    fieldColour: typeof layer.encoding?.color?.field === "string",
    style: pick(config, MARK_STYLE_KEYS),
    barAppearance: config.barAppearance,
    bindings: captureLayerEncodings(program, layer),
    categoryOrders,
    placement: capturePointPlacement(program, layer),
    settings: Object.fromEntries(Object.entries(PART_SETTINGS).filter(([key]) => config[key] !== undefined)
      .map(([key, { keys }]) => [key, pick(config[key], keys)]))
  };
}

// Settings a part's own editor states beside its paint (an error bar's caps,
// whether a box's whisker has them) are the author's like its paint is.
const PART_SETTINGS = Object.freeze({
  errorBar: { keys: ["caps", "capSize"], edit: "editErrorBar" }
});

function restorePartSettings(program, intent, unrevised, decides) {
  let next = program;
  for (const captured of intent.layers) {
    for (const [key, settings] of Object.entries(captured.settings ?? {})) {
      const rebuilt = next.markConfigs[captured.id]?.[key];
      if (rebuilt === undefined) continue;
      let authored = Object.fromEntries(Object.entries(settings).filter(([name, value]) => !sameValue(rebuilt[name], value)));
      if (Object.keys(authored).length === 0) continue;
      const reference = unrevised?.();
      if (reference !== undefined) {
        const made = reference.markConfigs[captured.madeId ?? captured.id]?.[key] ?? {};
        authored = Object.fromEntries(Object.entries(authored).filter(([name, value]) =>
          !sameValue(made[name], value) && (!decides || sameValue(rebuilt[name], made[name]))));
      }
      if (Object.keys(authored).length > 0) next = next[PART_SETTINGS[key].edit]({ target: captured.id, ...authored });
    }
  }
  return next;
}

// Where points are moved off their positions (jitterPoints, packPoints) is a
// decision about the points, kept with the scale of the axis they move along.
// The stored policy also holds what materialization resolved; the decision is
// the options its action takes.
const PLACEMENTS = Object.freeze({
  jitter: { config: "jitters", apply: "jitterPoints", release: "removeJitter",
    options: ["channel", "maxOffset", "seed", "key"] },
  packing: { config: "pointPacking", apply: "packPoints", release: "removePointPacking",
    options: ["channel", "maxOffset", "padding", "key", "overflow"] }
});

function placementPolicy(program, kind, id) {
  const stored = program.materializationConfigs[PLACEMENTS[kind].config]?.[id];
  return stored === undefined ? undefined : pick(stored, PLACEMENTS[kind].options);
}

function capturePointPlacement(program, layer) {
  return Object.fromEntries(Object.keys(PLACEMENTS).map(kind => {
    const policy = placementPolicy(program, kind, layer.id);
    return [kind, policy === undefined ? undefined : { policy, scale: layer.encoding?.[policy.channel]?.scale }];
  }));
}

/**
 * Record what the author decided about one owner after it was created, and
 * release the state that would block its replacement.
 */
export function detachOwnerIntent(program, ownerId) {
  const observed = releaseSourceFilter(program, ownerId);
  const released = releaseMarkFilters(observed.program, ownerId);
  const next = released.program;
  const filters = [...observed.filters, ...released.filters];
  const ids = ownedClosure(next, ownerId);
  const layers = ids.map(id => captureLayer(next, id));
  const scales = new Set(ids.flatMap(id => layerScales(findLayer(next, id))));
  const parent = findGraphicParent(next.graphicSpec, ownerId)?.id;
  const intent = {
    owner: ownerId,
    layers,
    filters,
    // Where the owner is drawn among its siblings: a rebuild appends its marks
    // last, which would lift a plot over everything drawn after it.
    drawOrder: [...new Set([parent, "canvas"])].filter(id => next.graphicSpec.objects[id]?.children !== undefined)
      .map(id => ({ parent: id, children: [...next.graphicSpec.objects[id].children] })),
    guides: captureGuideAppearance(next, scales, ids),
    labels: captureMarkLabels(next, ids),
    selections: captureTargetSelections(next, ids)
  };
  const borrowing = retainBorrowingDependents(next, ids, scales, ownedDerivedData(next, ids));
  return { program: borrowing.program, intent: { ...intent, dependents: borrowing.dependents } };
}

/**
 * Record what the author decided about parts of an owner (the band and the
 * line of a regression) that are taken down and made again apart from the
 * owner's own rebuild. The record answers to the last part named, the one
 * that is always made again. The scales the parts are positioned by and their
 * place among the marks are the owner's, and stay with the owner's record.
 */
export function detachPartsIntent(program, parts) {
  let next = program;
  const filters = [];
  for (const part of parts) {
    const released = releaseMarkFilters(next, part);
    next = released.program;
    filters.push(...released.filters);
  }
  const ids = [...new Set(parts.flatMap(part => ownedClosure(next, part)))];
  const borrowing = retainBorrowingDependents(next, ids, new Set(), ownedDerivedData(next, ids));
  return {
    program: borrowing.program,
    intent: {
      owner: parts.at(-1),
      layers: ids.map(id => captureLayer(next, id)),
      filters,
      drawOrder: [],
      guides: captureGuideAppearance(next, new Set(), ids),
      labels: captureMarkLabels(next, ids),
      selections: captureTargetSelections(next, ids),
      dependents: borrowing.dependents
    }
  };
}

function without(source, keys) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

// What the author set, as opposed to what the owner's own request produced:
// with `made` (the same mark of an unrevised rebuild) only a value that
// differs from it is the author's. Without it every captured value counts.
// Where the rebuilt mark differs from `made` too, the request being applied
// changed what the owner's own options produce there, and it decides.
function authoredEntries(captured, made, rebuilt) {
  if (made === undefined) return captured;
  return Object.fromEntries(Object.entries(captured)
    .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(made[key]) &&
      (rebuilt === undefined || JSON.stringify(rebuilt[key]) === JSON.stringify(made[key]))));
}

// `revised` names the appearance the edit itself decides; the edit wins there.
// `decided` compares the rebuilt mark with `made` when both are the same mark.
function restoredStyle(captured, rebuilt, layer, given, made, decided = false) {
  // A colour the edit decides is the mark's colour property, whatever it is called.
  const revised = given.includes("color") ? [...given, colorProperty(undefined, { mark: { type: captured.markType } }).property] : given;
  const style = authoredEntries(captured.style, made === undefined ? undefined : pick(made, MARK_STYLE_KEYS),
    decided ? pick(rebuilt, MARK_STYLE_KEYS) : undefined);
  const barAppearance = captured.barAppearance === undefined ? undefined
    : authoredEntries(captured.barAppearance, made === undefined ? undefined : made.barAppearance ?? {},
      decided ? rebuilt.barAppearance ?? {} : undefined);
  if (captured.markType === layer.mark?.type) {
    const kept = without(style, revised);
    if (!Object.hasOwn(kept, "fill")) delete kept.fillExplicit;
    return {
      ...rebuilt,
      ...kept,
      ...(barAppearance === undefined || made !== undefined && Object.keys(barAppearance).length === 0 ? {}
        : { barAppearance: { ...rebuilt.barAppearance, ...without(barAppearance, revised) } })
    };
  }
  // A changed mark type keeps the paint decisions both types understand.
  // A bar holds its paint in its appearance, and a constant opacity encoded on
  // it beside that (encodeOpacity({ value })): both are its paint.
  const paint = without(captured.markType === "bar"
    ? { ...pick(style, ["opacity"]), ...pick(barAppearance ?? {}, SHARED_PAINT_KEYS) }
    : pick(style, SHARED_PAINT_KEYS), revised);
  // The colour is the mark's colour property in either type (a line's stroke is a bar's fill).
  const [from, to] = [captured.markType, layer.mark?.type].map(type => colorProperty(undefined, { mark: { type } }).property);
  if (from !== to && Object.hasOwn(paint, from)) { paint[to] = paint[from]; delete paint[from]; }
  for (const key of Object.keys(paint)) if (paint[key] === undefined || paint[key] === "") delete paint[key];
  if (Object.keys(paint).length === 0) return rebuilt;
  if (paint.stroke === undefined || paint.stroke === false) delete paint.strokeWidth;
  if (paint.fill !== undefined && ["rect", "text"].includes(layer.mark?.type)) paint.fillExplicit = true;
  return layer.mark?.type === "bar"
    ? { ...rebuilt, barAppearance: { ...rebuilt.barAppearance, ...paint } }
    : { ...rebuilt, ...paint };
}

// An error band is drawn from the fill its own record holds, which its editor
// keeps equal to the mark's: a fill that is restored is restored in both.
export function withBandFill(restored, rebuilt, layer) {
  if (restored.errorBand === undefined || restored.fill === rebuilt.fill || layer.encoding?.color !== undefined) {
    return restored;
  }
  return { ...restored, errorBand: { ...restored.errorBand, fill: restored.fill } };
}

function restoreMarkStyles(program, intent, revised, unrevised, decides, series) {
  if (revised === "appearance") return program;
  let next = program;
  for (const captured of intent.layers) {
    const layer = findLayer(next, captured.id);
    if (layer === undefined) continue;
    const rebuilt = next.markConfigs[captured.id] ?? {};
    let restored = restoredStyle(captured, rebuilt, layer, revised);
    if (JSON.stringify(restored) === JSON.stringify(rebuilt)) continue;
    const reference = unrevised?.();
    if (reference !== undefined) {
      const madeId = captured.madeId ?? captured.id;
      const decided = decides && findLayer(reference, madeId)?.mark?.type === layer.mark?.type;
      restored = restoredStyle(captured, rebuilt, layer, revised, reference.markConfigs[madeId] ?? {}, decided);
      if (JSON.stringify(restored) === JSON.stringify(rebuilt)) continue;
    }
    // A constant colour the author said outranks one the rebuilt kind derives
    // for itself (a pie's sectors by category), not the series it was handed:
    // it is said again, as encodeColor says it. That holds whether the kind
    // changed or the same kind was rebuilt over a colour it had put down.
    const color = (config, own = colorProperty(undefined, layer)) =>
      layer.mark?.type === "bar" ? config.barAppearance?.fill : config[own.property];
    const constant = (captured.markType !== layer.mark?.type || captured.fieldColour === false) &&
      layer.encoding?.color !== undefined &&
      layer.encoding.color.field !== series && ![color(rebuilt), "auto"].includes(color(restored)) ? color(restored) : undefined;
    if (constant !== undefined) restored = layer.mark?.type === "bar"
      ? { ...restored, barAppearance: { ...restored.barAppearance, fill: color(rebuilt) } }
      : { ...restored, [colorProperty(undefined, layer).property]: color(rebuilt) };
    restored = withBandFill(restored, rebuilt, layer);
    next = next._withMarkConfig(captured.id, restored);
    const step = getMarkMaterializationStep(next, layer);
    if (step !== undefined) next = applyMaterializationPlan(next, [step]);
    if (constant !== undefined) next = next.encodeColor({ target: captured.id, value: constant });
  }
  return next;
}

// The rebuilt request places its own points (a strip plot's jitter, a beeswarm's
// packing); a placement the author added, changed or removed afterwards is
// stated again, along the axis that shows the same scale. Where the request
// being applied changed the placement its own options make, it decides.
function restorePointPlacement(program, intent, operation, unrevised, scales) {
  let next = program;
  for (const captured of intent.layers) {
    const layer = findLayer(next, captured.id);
    if (layer === undefined || layer.mark?.type !== "point" || captured.placement === undefined) continue;
    const changes = [];
    for (const kind of Object.keys(PLACEMENTS)) {
      const before = captured.placement[kind];
      const rebuilt = placementPolicy(next, kind, captured.id);
      if (sameValue(before?.policy, rebuilt)) continue;
      const reference = unrevised?.();
      if (reference === undefined) {
        if (before === undefined) continue;
      } else {
        const made = placementPolicy(reference, kind, captured.madeId ?? captured.id);
        if (sameValue(before?.policy, made) || !sameValue(rebuilt, made)) continue;
      }
      changes.push({ kind, before, rebuilt });
    }
    // Jitter and packing exclude each other: what goes, goes first.
    for (const { kind, rebuilt } of changes) {
      if (rebuilt !== undefined) next = next[PLACEMENTS[kind].release]({ target: captured.id });
    }
    for (const { kind, before } of changes) {
      if (before === undefined) continue;
      const other = Object.keys(PLACEMENTS).find(name => name !== kind);
      // The request placed the points its own way: the later statement decides.
      if (placementPolicy(next, other, captured.id) !== undefined) continue;
      const request = before.policy;
      const scale = scales?.get(before.scale)?.id ?? before.scale;
      const now = findLayer(next, captured.id);
      const channel = request.channel === "both" ? "both"
        : ["x", "y"].find(name => now.encoding?.[name]?.scale === scale) ?? request.channel;
      try {
        next = next[PLACEMENTS[kind].apply]({ ...request, channel, target: captured.id });
      } catch (error) {
        throw authoredStateNotKept(operation, {
          what: `the ${kind} of "${captured.id}"`, cause: error, target: captured.id,
          guidance: `Release it with ${PLACEMENTS[kind].release}({ target: "${captured.id}" }) before this edit.`,
          reason: "point-placement-not-kept", use: PLACEMENTS[kind].release
        });
      }
    }
  }
  return next;
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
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

function restoreCategoryOrders(program, intent, operation, scales) {
  let next = program;
  for (const captured of intent.layers) {
    for (const stored of captured.categoryOrders) {
      const layer = findLayer(next, captured.id);
      if (layer === undefined) continue;
      const entry = scales?.get(stored.scale) === undefined ? stored : { ...stored, scale: scales.get(stored.scale).id };
      const { channel, candidates } = categoryOrderTarget(entry, layer);
      if (channel === undefined) {
        // No discrete position is left to order: the revised plot has no category axis.
        if (candidates.length === 0) continue;
        throw authoredStateNotKept(operation, {
          what: `the category order of "${captured.id}"`,
          cause: `channels ${candidates.join(" and ")} both show categories.`,
          guidance: `Name one with orderCategories({ target: "${captured.id}", channel }) after this edit, or ` +
            `release the order with removeCategoryOrder({ target: "${captured.id}", channel: "${entry.channel}" }) before it.`,
          code: "ambiguous-resource", reason: "category-order-not-kept", use: "removeCategoryOrder",
          target: captured.id, candidates
        });
      }
      // A list of values orders the field it was stated for; a new category
      // field has none of them and comes in its default order. A rule (`by`)
      // orders whatever the axis shows.
      if (entry.order.values !== undefined && layer.encoding[channel].field !== entry.field) continue;
      // An order by what the plot draws is asked for again: by the plot's
      // statistic now. Where the revised plot draws no single summary per
      // category, the categories keep the order they had.
      if (entry.follows) {
        try {
          next = next.orderCategories({ target: captured.id, channel,
            ...(entry.order.direction === undefined ? {} : { direction: entry.order.direction }) });
          continue;
        } catch { /* ordered as stored below */ }
      }
      try {
        next = next.orderCategories({ target: captured.id, channel, ...entry.order });
      } catch (error) {
        throw authoredStateNotKept(operation, {
          what: `the category order of "${captured.id}"`, cause: error, target: captured.id,
          guidance: `Revise it with orderCategories or release it with removeCategoryOrder({ target: ` +
            `"${captured.id}", channel: "${entry.channel}" }) before this edit.`,
          reason: "category-order-not-kept", use: "removeCategoryOrder", channel: entry.channel
        });
      }
    }
  }
  return next;
}

// Every graphic returns to its place among its siblings; marks the rebuild
// introduced take the place the owner had. A guide the rebuild drew afresh (a
// grid turned with its plot, an axis the new kind shows) keeps the place the
// rebuild gave it: just before the graphic it was drawn beneath, so a grid
// stays beneath every mark it was placed under.
function restoreDrawOrder(program, intent, owner) {
  let next = program;
  for (const recorded of intent.drawOrder ?? []) {
    const current = next.graphicSpec.objects[recorded.parent]?.children;
    if (current === undefined) continue;
    const place = new Map(recorded.children.map((id, index) => [id, index]));
    const origin = place.get(owner) ?? recorded.children.length;
    const beneath = current.map((id, index) => {
      if (place.has(id) || findLayer(next, id) !== undefined) return undefined;
      const above = current.slice(index + 1).find(sibling => place.has(sibling));
      return above === undefined ? undefined : place.get(above);
    });
    const ranks = new Map(current.map((id, index) => [id, place.get(id) ?? beneath[index] ?? origin]));
    const rank = id => ranks.get(id);
    const ordered = current.map((id, index) => ({ id, index }))
      .sort((left, right) => rank(left.id) - rank(right.id) || left.index - right.index).map(entry => entry.id);
    if (ordered.every((id, index) => id === current[index])) continue;
    next = next.editGraphics({ target: recorded.parent, property: "children", value: ordered });
  }
  return next;
}

// The rebuilt owner may answer to another id (a plot whose marks are named
// from its request id). What was recorded about the old owner is the new
// owner's; marks only the old kind had are left behind with it.
function renamedIntent(intent, to) {
  const from = intent.owner;
  if (to === undefined || to === from) return intent;
  const moved = id => id === from ? to : id;
  return {
    ...intent,
    owner: to,
    layers: intent.layers.map(layer => layer.id === from ? { ...layer, id: to, madeId: from } : layer),
    filters: intent.filters.map(filter => ({ ...filter, target: moved(filter.target) })),
    labels: intent.labels.map(label => ({ ...label, source: moved(label.source) })),
    selections: {
      selections: intent.selections.selections.map(selection => ({ ...selection, target: moved(selection.target) })),
      highlights: intent.selections.highlights.map(([id, config]) => [id, { ...config, target: moved(config.target) }])
    },
    guides: {
      ...intent.guides,
      legends: intent.guides.legends.map(legend => ({ ...legend, config: { ...legend.config, target: moved(legend.config.target) } }))
    }
  };
}

/**
 * Hand the recorded decisions to the rebuilt owner. The owner keeps its id
 * unless `owner` names the id it answers to now; guides are matched by the
 * scale they display, through `scales` when the rebuild replaced scales
 * (old id to `{ id, sameField }`). `revised` lists the mark style properties
 * and encoding channels the edit itself sets ("appearance" for all style
 * properties): the request being applied always wins over the state it
 * replaces. `baseline` rebuilds the owner from its unrevised options; it tells
 * what the author appended from what the owner's own request produces, for
 * encodings, mark appearance and guides alike. With `decides`, the baseline is
 * the same kind of owner as the rebuilt one, and where the two differ the
 * request being applied changed what its own options produce: it decides there.
 */
export function reattachOwnerIntent(program, recorded, operation, {
  revised = [], baseline, owner, scales, sourceReplaced = false, decides = false, series
} = {}) {
  const intent = renamedIntent(recorded, owner);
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
  let next = restoreBorrowingDependents(program, intent.dependents, intent.owner, { scales, operation });
  next = restoreMarkStyles(next, intent, revised, unrevised, decides, series);
  next = restorePartSettings(next, intent, unrevised, decides);
  next = restoreLayerEncodings(next, intent.layers, operation, { part: "encoding", revised: channels, baseline: unrevised });
  next = restorePointPlacement(next, intent, operation, unrevised, scales);
  next = restoreGuideAppearance(next, intent.guides, { baseline: unrevised, scales, decides });
  next = restoreCategoryOrders(next, intent, operation, scales);
  next = restoreTargetSelections(next, intent.selections, operation);
  next = restoreLayerEncodings(next, intent.layers, operation, { part: "conditionals", revised: channels, baseline: unrevised });
  next = restoreMarkLabels(next, intent.labels, operation, intent.owner);
  const replayed = restoreDrawOrder(replayMarkFilters(next, intent.filters, operation, { sourceReplaced }),
    intent, recorded.owner);
  // The rebuilt owner stays the current mark; the data in view is its filtered
  // data again when a filter was replayed.
  return replayed._withContext(intent.filters.length === 0
    ? program.context
    : { ...program.context, currentData: replayed.context.currentData });
}
