import { isPlainObject } from "../../core/immutable.js";
import { APPEARANCE_MARK_TYPES, POSITION_CHANNELS } from "../../core/vocabulary.js";
import { findLayer } from "../../selectors/layers.js";
import { findDataset } from "../../selectors/datasets.js";
import { ownedClosure, ownership, partRecord } from "../../selectors/markOwners.js";
import { applyMaterializationPlan } from "../../materialization/planner.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import { colorProperty } from "../encodings/colorProperty.js";
import { MARK_STYLE_KEYS, withBandFill } from "./ownerIntent.js";
import { legendResourcePolicy } from "../../materialization/guides/resources.js";
import { unshownLegendSettings } from "../guides/legends/transition.js";

// A decision the author made about something an appended edit takes away for
// now is not dropped: it waits, kept by what it belongs to, and applies again
// when that thing is back, whichever request brings it back.
//
// - A listed category order belongs to its field: while no position of the
//   owner's marks shows the field it waits, and the field shown again is
//   ordered as it was (editPlot({ x: "g" }) then editPlot({ x: "c" })).
// - The paint of a part belongs to the part: a part turned off and on again
//   (error-bar caps, a gradient centre, a regression band, a box's median
//   after the plot was drawn as a violin) is painted as it was. Paint a mark
//   of another type has no place for (a line's stroke width while the plot is
//   drawn as an area) waits for that type.
// - An authored legend title belongs to the field the legend explained: the
//   field encoded again brings its title back.
// - A legend setting of one family (a categorical legend's symbol or columns,
//   a gradient's size) belongs to its channel in that family: while the
//   channel's legend is of another family it waits, and the channel's legend
//   back in that family shows it again, whichever request changed the family.
//
// Each decision waits on the owner the author made it on (the mark nothing
// else owns) and is released with the owner. A part's paint is released with
// the part, too, when a removal request takes the part away for good
// (removeRegression, removeErrorBar, removeMark): the part a request removes,
// and a waiting part whose record (the regression, the error bar that made it)
// the request removes, are not turned off but gone, and the chart is the one
// it was before they were made. A decision that was made again
// meanwhile (another order for the field, a part painted afresh by the request
// that brings it back) is the newer one and replaces the waiting one.
// The store is authoring intent kept beside the marks: `dormant.<owner>`.

const STORE = "dormant";

function stored(program) {
  return program.materializationConfigs[STORE] ?? {};
}

function roots(program) {
  const owners = ownership(program);
  return program.semanticSpec.layers.filter(layer => !owners.has(layer.id)).map(layer => layer.id);
}

function closureLayers(program, root) {
  return ownedClosure(program, root).map(id => findLayer(program, id)).filter(Boolean);
}

const discrete = encoding => ["nominal", "ordinal"].includes(encoding?.fieldType) && typeof encoding.field === "string";

function shownOn(layers, field) {
  for (const layer of layers) {
    for (const channel of POSITION_CHANNELS) {
      const encoding = layer.encoding?.[channel];
      if (discrete(encoding) && encoding.field === field) return { layer, channel, encoding };
    }
  }
  return undefined;
}

function pick(source, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(source ?? {}, key)).map(key => [key, source[key]]));
}

function paintOf(program, id) {
  const config = program.markConfigs[id] ?? {};
  // A constant dash lives on the encoding, ahead of the mark's default
  // pattern. Keep its authored spelling, never a resolved field value.
  const style = pick(config, MARK_STYLE_KEYS);
  const dash = findLayer(program, id)?.encoding?.strokeDash;
  if (dash?.datum !== undefined) style.strokeDash = dash.datum;
  return {
    style,
    ...(config.barAppearance === undefined ? {} : { barAppearance: pick(config.barAppearance, MARK_STYLE_KEYS) })
  };
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

// Every option name the request states, at any depth: a part's paint the
// request that brings it back states is the request's.
function statedKeys(args, depth = 0, keys = new Set()) {
  if (!isPlainObject(args) || depth > 3) return keys;
  for (const [key, value] of Object.entries(args)) {
    keys.add(key);
    statedKeys(value, depth + 1, keys);
  }
  return keys;
}

function legendsOf(program, ids) {
  return Object.entries(program.guideConfigs.legend ?? {})
    .filter(([, config]) => config !== undefined && ids.includes(config.target) && typeof config.field === "string")
    .map(([kind, config]) => ({ kind, config, title: program.semanticSpec.guides.legend?.[kind]?.title }));
}

// What the request took away from `root` for now.
function departed(entry, source, result, root) {
  const before = closureLayers(source, root);
  if (before.length === 0) return entry;
  const after = closureLayers(result, root);
  const orders = { ...entry.orders };
  for (const layer of before) {
    for (const channel of POSITION_CHANNELS) {
      const encoding = layer.encoding?.[channel];
      if (!discrete(encoding) || !Array.isArray(encoding.categoryOrder?.values)) continue;
      if (shownOn(after, encoding.field) === undefined) orders[encoding.field] = encoding.categoryOrder;
    }
  }
  const parts = { ...entry.parts };
  const records = { ...entry.records };
  for (const layer of before) {
    const now = after.find(candidate => candidate.id === layer.id);
    const type = layer.mark?.type;
    if (typeof type !== "string" || now?.mark?.type === type) continue;
    const paint = paintOf(source, layer.id);
    if (now === undefined) {
      if (layer.id === root) continue;
      parts[layer.id] = { ...parts[layer.id], [type]: paint };
      const record = partRecord(source, layer.id);
      if (record !== undefined) records[layer.id] = record;
      else delete records[layer.id];
      continue;
    }
    // Drawn as another type: what that type keeps is carried there (its
    // colour above all, one answer whatever the type); the rest waits.
    const kept = paintOf(result, layer.id);
    const colour = colorProperty(undefined, layer).property;
    const keeps = (key, value) => same(kept.style[key], value) || same(kept.barAppearance?.[key], value);
    const wait = source => Object.fromEntries(Object.entries(source ?? {})
      .filter(([key, value]) => key !== colour && !keeps(key, value)));
    const waiting = { style: wait(paint.style), barAppearance: wait(paint.barAppearance) };
    if (Object.keys(waiting.style).length + Object.keys(waiting.barAppearance).length > 0) {
      parts[layer.id] = { ...parts[layer.id], [type]: waiting };
    }
  }
  const titles = { ...entry.titles };
  const ids = after.map(layer => layer.id);
  const shown = legendsOf(result, ids);
  for (const legend of legendsOf(source, before.map(layer => layer.id))) {
    if (legend.config.inferredTitle !== false || legend.title === undefined) continue;
    if (!shown.some(other => other.config.field === legend.config.field)) titles[legend.config.field] = legend.title;
  }
  // A legend explained by another kind of legend now (a colour legend that
  // became a gradient, a scatter's legend that is a line's) keeps waiting what
  // the new one cannot show, by the kind of legend that shows it.
  const legendSettings = { ...entry.legendSettings };
  const legendsNow = legendsFor(result, ids);
  for (const legend of legendsFor(source, before.map(layer => layer.id))) {
    if (legendsNow.some(other => other.kind === legend.kind && other.config.target === legend.config.target)) continue;
    const explaining = legendsNow.filter(other => other.config.target === legend.config.target &&
      (other.channel === legend.channel || (typeof legend.config.field === "string" && other.config.field === legend.config.field)));
    if (explaining.length !== 1) continue;
    const settings = unshownLegendSettings(legend.kind, legend.config, explaining[0].kind, explaining[0].config);
    if (Object.keys(settings).length > 0) legendSettings[`${legend.config.target}:${legend.kind}`] = settings;
  }
  return { ...entry, orders, parts, titles, records, legendSettings };
}

function legendsFor(program, ids) {
  return Object.entries(program.guideConfigs.legend ?? {})
    .filter(([, config]) => config !== undefined && ids.includes(config.target))
    .map(([kind, config]) => ({ kind, config, channel: legendChannel(kind) }));
}

function legendChannel(kind) {
  try { return legendResourcePolicy(kind).semanticKind; } catch { return undefined; }
}

const removal = operation => typeof operation === "string" && /^remove[A-Z]/.test(operation);

// A removal request takes away for good the parts it removes and the waiting
// parts whose record it removes: their paint does not wait.
function removed(entry, source, result, operation) {
  if (!removal(operation) || Object.keys(entry.parts ?? {}).length === 0) return entry;
  const parts = { ...entry.parts }, records = { ...entry.records };
  for (const id of Object.keys(parts)) {
    const record = records[id];
    const gone = record === undefined
      ? findLayer(source, id) !== undefined
      : result.markConfigs[record[0]]?.[record[1]] === undefined;
    if (!gone) continue;
    delete parts[id];
    delete records[id];
  }
  return { ...entry, parts, records };
}

function withPaint(program, layer, paint, skip) {
  const config = program.markConfigs[layer.id] ?? {};
  const style = Object.fromEntries(Object.entries(paint.style ?? {})
    .filter(([key, value]) => !skip.has(key) && !same(config[key], value)));
  const bar = Object.fromEntries(Object.entries(paint.barAppearance ?? {})
    .filter(([key, value]) => !skip.has(key) && !same(config.barAppearance?.[key], value)));
  // The encoder owns constant dashes. A binding on the returning mark wins.
  const dash = APPEARANCE_MARK_TYPES.encodeStrokeDash.includes(layer.mark.type);
  const pattern = dash && layer.encoding?.strokeDash === undefined ? style.strokeDash : undefined;
  if (dash) delete style.strokeDash;
  let next = program;
  if (Object.keys(style).length > 0 || Object.keys(bar).length > 0) {
    next = next._withMarkConfig(layer.id, withBandFill({
      ...config, ...style,
      ...(Object.keys(bar).length === 0 ? {} : { barAppearance: { ...config.barAppearance, ...bar } })
    }, config, layer));
    const step = getMarkMaterializationStep(next, layer);
    if (step !== undefined) next = applyMaterializationPlan(next, [step]);
  }
  return pattern === undefined ? next : next.encodeStrokeDash({ target: layer.id, value: pattern });
}

// What is back now takes the decision that waited for it.
function returned(program, entry, source, root, args) {
  let next = program;
  const orders = { ...entry.orders };
  for (const [field, order] of Object.entries(orders)) {
    const shown = shownOn(closureLayers(next, root), field);
    if (shown === undefined) continue;
    delete orders[field];
    // An order the field has now was stated since: it is the newer decision.
    if (shown.encoding.categoryOrder !== undefined) continue;
    try {
      next = next.orderCategories({ target: shown.layer.id, channel: shown.channel, ...order });
    } catch {
      orders[field] = order;
    }
  }
  const parts = {};
  const stated = statedKeys(args);
  for (const [id, types] of Object.entries(entry.parts ?? {})) {
    const layer = findLayer(next, id);
    const type = layer?.mark?.type;
    const waiting = { ...types };
    if (layer !== undefined && waiting[type] !== undefined && findLayer(source, id)?.mark?.type !== type) {
      next = withPaint(next, layer, waiting[type], stated);
      delete waiting[type];
    }
    if (Object.keys(waiting).length > 0) parts[id] = waiting;
  }
  const records = Object.fromEntries(Object.entries(entry.records ?? {}).filter(([id]) => parts[id] !== undefined));
  const titles = { ...entry.titles };
  const ids = closureLayers(next, root).map(layer => layer.id);
  for (const legend of legendsOf(next, ids)) {
    const title = titles[legend.config.field];
    if (title === undefined) continue;
    delete titles[legend.config.field];
    if (legend.config.inferredTitle === false) continue;
    try {
      next = next.editLegend({ target: legend.config.target, title });
    } catch {
      titles[legend.config.field] = title;
    }
  }
  const legendSettings = {};
  for (const [key, settings] of Object.entries(entry.legendSettings ?? {})) {
    const split = key.lastIndexOf(":");
    const [target, kind] = [key.slice(0, split), key.slice(split + 1)];
    const back = next.guideConfigs.legend?.[kind];
    if (back?.target !== target || !ids.includes(target)) { legendSettings[key] = settings; continue; }
    // A setting the request states is the newer decision.
    const waiting = Object.fromEntries(Object.entries(settings).filter(([name]) => !stated.has(name)));
    if (Object.keys(waiting).length === 0) continue;
    try {
      next = next.editLegend({ target, channel: legendChannel(kind), ...waiting });
    } catch {
      legendSettings[key] = settings;
    }
  }
  const bindings = { ...entry.bindings };
  for (const [id, data] of Object.entries(bindings)) {
    const layer = findLayer(next, id);
    if (layer === undefined) continue;
    if (findDataset(next, data) === undefined) { delete bindings[id]; continue; }
    if (reads(next, layer.data, data)) continue;
    try { next = next.bindMarkData({ target: id, data }); } catch { /* it waits for a plot that can read it */ }
  }
  return { program: next, entry: { orders, parts, titles, legendSettings, bindings, ...(Object.keys(records).length === 0 ? {} : { records }) } };
}

// Whether data `id` is `data` or is derived from it (a filter on the part).
function reads(program, id, data) {
  const seen = new Set();
  for (let current = id; typeof current === "string" && !seen.has(current); current = findDataset(program, current)?.source) {
    if (current === data) return true;
    seen.add(current);
  }
  return false;
}

// Data bound to one part of a plot (a raincloud's points) is the author's
// decision about that part: the plot rebuilt from its request binds it again.
// Data stated for the whole plot is the newer decision about every part.
function bound(entry, source, result, root, operation, args) {
  if (!isPlainObject(args)) return entry;
  if (operation === "bindMarkData" && typeof args.target === "string" && args.target !== root &&
    ownedClosure(result, root).includes(args.target) && findLayer(result, args.target)?.data === args.data) {
    return { ...entry, bindings: { ...entry.bindings, [args.target]: args.data } };
  }
  if (operation !== "bindMarkData" && Object.hasOwn(args, "data") && Object.keys(entry.bindings ?? {}).length > 0 &&
    findLayer(source, root) !== findLayer(result, root)) {
    return { ...entry, bindings: {} };
  }
  return entry;
}

// Paint the request states and gives the owner itself (editErrorBar({ caps:
// false, stroke })) is the newer decision about every part the owner paints,
// the parts away for now included: a waiting paint of that name is replaced
// by it, whichever request brings the part back.
function repainted(entry, source, result, root, args) {
  if (Object.keys(entry.parts ?? {}).length === 0) return entry;
  const stated = statedKeys(args);
  const [before, after] = [paintOf(source, root), paintOf(result, root)];
  const changed = key => stated.has(key) &&
    (!same(before.style[key], after.style[key]) || !same(before.barAppearance?.[key], after.barAppearance?.[key]));
  const keep = values => Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => !changed(key)));
  const parts = {};
  for (const [id, types] of Object.entries(entry.parts)) {
    const waiting = {};
    for (const [type, paint] of Object.entries(types)) {
      const left = { style: keep(paint.style), barAppearance: keep(paint.barAppearance) };
      if (Object.keys(left.style).length + Object.keys(left.barAppearance).length > 0) waiting[type] = left;
    }
    if (Object.keys(waiting).length > 0) parts[id] = waiting;
  }
  return { ...entry, parts };
}

// `records` only says what made a waiting part: alone it waits for nothing.
const empty = entry => Object.entries(entry).every(([group, values]) => group === "records" || Object.keys(values ?? {}).length === 0);

export function keepDormantDecisions(result, { source, operation, args }) {
  const waiting = stored(source);
  if (Object.keys(waiting).length === 0 && source.semanticSpec === result.semanticSpec &&
    source.guideConfigs === result.guideConfigs) return result;
  let next = result;
  const kept = {};
  for (const root of new Set([...roots(source), ...Object.keys(waiting)])) {
    if (findLayer(result, root) === undefined) continue;
    const entry = removed(repainted(bound(departed({ orders: {}, parts: {}, titles: {}, legendSettings: {}, bindings: {}, records: {}, ...waiting[root] },
      source, result, root), source, result, root, operation, args), source, result, root, args), source, result, operation);
    if (empty(entry)) continue;
    const applied = returned(next, entry, source, root, args);
    next = applied.program;
    if (!empty(applied.entry)) kept[root] = applied.entry;
  }
  if (same(kept, stored(next))) return next;
  return Object.keys(kept).length === 0 ? next._withoutMaterializationConfig([STORE])
    : next._withMaterializationConfig([STORE], kept);
}

/** Decisions waiting on `owner` for what an edit took away (read-only). */
export function dormantDecisions(program, owner) {
  return stored(program)[owner];
}

/** Every waiting decision, by the owner it waits on (read-only). */
export function allDormantDecisions(program) {
  return stored(program);
}

/**
 * Legend settings waiting on `owner` (read-only): which legend kind shows
 * them, the channel it explains, and whether the channel's legend now is of
 * the same family (then the plot drawn as before brings them back, not a
 * field of another kind).
 */
export function waitingLegendSettings(program, owner) {
  return Object.entries(stored(program)[owner]?.legendSettings ?? {}).map(([key, settings]) => {
    const split = key.lastIndexOf(":");
    const [target, kind] = [key.slice(0, split), key.slice(split + 1)];
    const channel = legendChannel(kind);
    let family;
    try { family = legendResourcePolicy(kind).family; } catch { family = undefined; }
    const sameFamilyNow = Object.entries(program.guideConfigs.legend ?? {}).some(([other, config]) =>
      config?.target === target && legendChannel(other) !== undefined && other !== kind &&
      (() => { try { return legendResourcePolicy(other).family === family; } catch { return false; } })());
    return { target, kind, channel, family, settings, sameFamilyNow };
  });
}
