import { legendResourcePolicy } from "../../../materialization/guides/resources.js";
import { annotateError } from "../../../core/diagnostics.js";
import { findLayer } from "../../../selectors/layers.js";
import { isContinuousColorScaleType } from "../../../grammar/scales/types.js";
import { isDiscretizedColorScaleType } from "../../../grammar/scales/types.js";
import { normalizeContinuousLegend } from "./continuous/common.js";
import { DEFAULT_GRADIENT_SIZE } from "./continuous/gradient.js";
import { normalizeIntervalLegend } from "./continuous/interval.js";
import {
  describeLegendBlock,
  legendBlockDescriptors,
  resolveLegendBlock
} from "./target.js";
import { validateLegendBlockOverride } from "./blocks.js";
import { DEFAULT_VERTICAL_LEGEND_ITEM_GAP } from "../../../theme/defaults.js";
import {LEGEND_SPACING_KEYS,normalizeLegendSpacing,validateLegendSpacing} from "../../../grammar/legendSpacing.js";

const family = (channel, type) => isContinuousColorScaleType(type)
  ? channel === "stroke" ? "strokeGradient" : "gradient"
  : isDiscretizedColorScaleType(type)
    ? channel === "stroke" ? "strokeInterval" : "interval"
    : type === "ordinal"
      ? channel === "stroke" ? "stroke" : "color"
    : undefined;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A legend set up for one kind of scale cannot carry its settings to the
// legend another kind needs. The request stands once that legend is gone.
function legendNotKept(message, channel, target) {
  const call = target === undefined ? "removeLegend()" : `removeLegend({ target: "${target}" })`;
  return annotateError(new Error(`${message} Use ${call} first, then the call again.`),
    { code: "incompatible-resource", reason: "legend-not-kept", use: "removeLegend", ...(target === undefined ? {} : { target }) });
}

function categoricalFamilyCustom(program, kind, stored) {
  const side = ["left", "right"].includes(stored.position);
  const direction = side ? "vertical" : "horizontal";
  const itemGap = side ? DEFAULT_VERTICAL_LEGEND_ITEM_GAP : stored.position === "top" ? 24 : 20;
  const order = program.semanticSpec.guides.legend?.[kind]?.order;
  return stored.inferredSymbol !== true ||
    stored.direction !== direction ||
    (stored.columns !== undefined && !(side && stored.columns === 1)) ||
    stored.itemGap !== itemGap || stored.layout !== "edge" ||
    order !== undefined;
}

// What a legend keeps when it changes family (a colour legend that becomes a
// gradient): where the author put it, its label and title text style, its
// border and alignment, and an offset the author set. With `release` (the
// channel took a new field) spacing the old family inferred is its own.
function familySettings(stored, from, release) {
  const categorical = ["color", "stroke"].includes(from);
  const defaults = from.toLowerCase().endsWith("gradient")
    ? normalizeContinuousLegend({ position: stored.position }, "gradient")
    : normalizeIntervalLegend({ position: stored.position });
  const familyLabelOffset = categorical ? 8 : defaults.labels?.offset;
  const { offset: labelOffset, ...labelStyle } = stored.labels ?? {};
  const labels = stored.labels === undefined ? undefined
    : release && labelOffset === familyLabelOffset ? labelStyle : stored.labels;
  return {
    position: stored.position, labels, titleStyle: stored.titleStyle, border: stored.border,
    align: stored.align, ...(release && stored.inferredOffset === true ? {} : { offset: stored.offset }),
    titlePosition: from === "gradient" && stored.representation === "symbols" ? "top" : stored.titlePosition
  };
}

/**
 * The family a legend kind belongs to (categorical, continuous, interval,
 * size, ...): a family-specific setting means something only there.
 */
export function legendFamily(kind) {
  try { return legendResourcePolicy(kind).family; } catch { return undefined; }
}

/**
 * The settings of a legend that belong to its family alone and were set by the
 * author (not the family's defaults for where the legend stands), as
 * editLegend takes them: what waits when the channel's legend changes family.
 */
export function familyOnlySettings(kind, stored) {
  const side = ["left", "right"].includes(stored.position);
  const settings = {};
  const differs = (key, value) => { if (stored[key] !== undefined && !same(stored[key], value)) settings[key] = stored[key]; };
  const familyOf = legendFamily(kind);
  // A legend family a channel can leave (categories, bins, a gradient) has
  // settings of its own; the others (size, stroke width, a combined legend)
  // are the one family their channel has.
  if (!["categorical", "continuous", "interval"].includes(familyOf)) return settings;
  if (familyOf === "categorical") {
    if (stored.inferredSymbol === false && stored.symbol !== undefined) settings.symbol = stored.symbol;
    differs("direction", side ? "vertical" : "horizontal");
    if (stored.columns !== undefined && !(side && stored.columns === 1)) settings.columns = stored.columns;
    differs("itemGap", side ? DEFAULT_VERTICAL_LEGEND_ITEM_GAP : stored.position === "top" ? 24 : 20);
    differs("layout", "edge");
  } else if (familyOf === "continuous") {
    const defaults = normalizeContinuousLegend({ position: stored.position }, "gradient");
    differs("count", defaults.count);
    if (stored.gradient !== undefined && !same({ ...stored.gradient, opacity: stored.gradient.opacity ?? 1 }, { ...DEFAULT_GRADIENT_SIZE, opacity: 1 })) {
      settings.gradient = stored.gradient;
    }
    differs("itemGap", defaults.itemGap);
    // The strip's own direction, as editLegend takes it.
    if (stored.gradientDirection !== undefined) settings.direction = stored.gradientDirection;
    // A title below the strip is the gradient's alone.
    if (stored.titlePosition === "bottom") settings.titlePosition = stored.titlePosition;
    if (stored.sampling?.mode === "values" && Array.isArray(stored.sampling.values)) settings.values = stored.sampling.values;
  } else {
    const defaults = normalizeIntervalLegend({ position: stored.position });
    differs("symbol", defaults.symbol);
    differs("itemGap", defaults.itemGap);
    differs("direction", defaults.direction);
    if (stored.columns !== undefined && !(side && stored.columns === 1)) settings.columns = stored.columns;
  }
  if (familyOf !== "continuous" && stored.rowPadding !== undefined) settings.rowPadding = stored.rowPadding;
  return settings;
}

// Settings both families have, at values only the old one takes (a title at
// the left of a row of bins, which a gradient cannot place): each is tried on
// its own in the new family, and the ones it refuses wait with the old
// family's own settings.
function valuesRefusedBy(to, settings) {
  const normalize = ["interval", "strokeInterval"].includes(to) ? candidate => normalizeIntervalLegend({ ...candidate, channels: undefined })
    : ["gradient", "strokeGradient"].includes(to) ? candidate => normalizeContinuousLegend(candidate, "gradient") : undefined;
  if (normalize === undefined) return [];
  const taken = candidate => { try { normalize(candidate); return true; } catch { return false; } };
  if (taken(settings)) return [];
  const { target, channels, position, ...rest } = settings;
  const frame = Object.fromEntries(Object.entries({ target, channels, position }).filter(([, value]) => value !== undefined));
  return Object.keys(rest).filter(key => !taken({ ...frame, [key]: rest[key] }));
}

const symbolTypes = config => (config?.symbol?.layers ?? []).map(layer => layer.type).sort().join();

/**
 * What the author set on legend `fromKind` that the legend now explaining the
 * same channel (`toKind`) cannot show: the old family's own settings when the
 * family changed (a colour legend that became a gradient), and an authored
 * symbol of mark types the new legend does not draw when the legend is of
 * another kind in the same family (a scatter plot's point symbol on the line
 * legend the plot has as a line). These wait; the rest crosses.
 */
export function unshownLegendSettings(fromKind, stored, toKind, toConfig) {
  if (fromKind === toKind) return {};
  if (legendFamily(fromKind) !== legendFamily(toKind)) {
    const own = familyOnlySettings(fromKind, stored);
    const shared = Object.fromEntries(Object.entries({ target: stored.target, ...familySettings(stored, fromKind, false), ...normalizeLegendSpacing(stored) })
      .filter(([key, value]) => value !== undefined && !Object.hasOwn(own, key)));
    return { ...own, ...Object.fromEntries(valuesRefusedBy(toKind, shared).map(key => [key, shared[key]])) };
  }
  return stored.inferredSymbol === false && stored.symbol !== undefined && symbolTypes(stored) !== symbolTypes(toConfig)
    ? { symbol: stored.symbol } : {};
}

// The same rule for a legend a plot rebuild drew in another family: the
// stored settings of the replaced legend (`kind`) that cross into the new one.
export function familyCarriedLegendSettings(stored, kind) {
  const settings = familySettings(stored, kind, true);
  return Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== undefined));
}

function planChannelLegendTransition(program, scale, nextType, channel, requestedRelease = false) {
  const from = family(channel, scale.type), to = family(channel, nextType);
  if (from === undefined || to === undefined || from === to) return undefined;
  const stored = program.guideConfigs.legend?.[from];
  if ((stored?.scale ?? stored?.scales?.[0]) !== scale.id) return undefined;
  const oldDescriptor = describeLegendBlock(program, from, stored);
  const overrideKeys = Object.keys(stored.blockOverrides ?? {});
  if (overrideKeys.some(key => key !== oldDescriptor.key)) {
    throw legendNotKept(`${channel} legend transition found stale legend block overrides.`, channel, stored.target);
  }
  const storedOverride = stored.blockOverrides?.[oldDescriptor.key];
  const { symbol: _sampleSymbol, labelMap: _sampleMap, gap: _sampleGap, ...commonOverride } = storedOverride ?? {};
  const blockOverride = stored.representation === "symbols" && storedOverride !== undefined ? commonOverride : storedOverride;
  const side = ["left", "right"].includes(stored.position);
  const categorical = ["color", "stroke"].includes(from);
  const gradientFamily = from.toLowerCase().endsWith("gradient");
  const defaults = gradientFamily ? normalizeContinuousLegend({ position: stored.position }, "gradient")
    : normalizeIntervalLegend({ position: stored.position });
  const comparableSymbol = channel === "stroke" && stored.inferredStrokeWidth === true
    ? { ...stored.symbol, strokeWidth: defaults.symbol?.strokeWidth }
    : stored.symbol;
  const sampledColor = from === "gradient" && stored.representation === "symbols";
  const custom = sampledColor ? false : categorical
    ? categoricalFamilyCustom(program, from, stored)
    : gradientFamily
    ? stored.sampling?.mode === "values" || stored.gradientDirection !== undefined || stored.count !== defaults.count || !same({ ...stored.gradient, opacity: stored.gradient?.opacity ?? 1 }, { ...DEFAULT_GRADIENT_SIZE, opacity: 1 }) || stored.itemGap !== defaults.itemGap
    : !same(comparableSymbol, defaults.symbol) || stored.itemGap !== defaults.itemGap ||
      stored.direction !== defaults.direction || (stored.columns !== undefined && !(side && stored.columns === 1));
  // Settings of the old family (its symbols, direction, columns, spacing, a
  // row padding a gradient has no rows for) have no place in the new one: the
  // new legend is laid out as its family is, where the author put the legend
  // and with the words and text style they gave it, as editPlot draws it.
  // That holds for a new field encoded on the channel (the request is the
  // plot's colour, through the encoder as through editPlot). Editing the
  // scale's type keeps the field: there the settings are not discarded silently.
  const encoded = findLayer(program, stored.target)?.encoding?.[channel]?.field;
  const release = requestedRelease || (typeof stored.field === "string" && typeof encoded === "string" && encoded !== stored.field);
  const rowsLost = ["gradient", "strokeGradient"].includes(to) && stored.rowPadding !== undefined;
  // Settings the new family cannot show (a symbol, columns, a gradient's
  // size) are not refused and not dropped: they wait for the channel to
  // come back to a family that shows them (actions/marks/dormantDecisions.js),
  // and inspectProgram says so.
  const released = custom || rowsLost;
  if (blockOverride?.title !== undefined) {
    throw legendNotKept(`${channel} legend transition cannot distribute a legend block title; edit the destination block explicitly.`, channel, stored.target);
  }
  if (blockOverride?.labelMap !== undefined) {
    throw legendNotKept(`${channel} legend transition cannot distribute a legend block labelMap; edit the destination block explicitly.`, channel, stored.target);
  }
  if (blockOverride?.symbol !== undefined && ["gradient", "strokeGradient"].includes(to)) {
    throw legendNotKept(`${channel} legend transition cannot apply symbol overrides to a gradient block.`, channel, stored.target);
  }
  // When the channel takes a new field, spacing the old family inferred (its
  // offset from the plot, its label offset) is the old family's, not the
  // author's: the new legend takes its own family's, as a legend created for
  // the new scale does. Editing the scale's type keeps the field and the
  // legend: there its spacing carries over as it stands.
  // What only the old family shows waits (familyOnlySettings): it is not
  // carried into the new legend.
  const waits = familyOnlySettings(from, stored);
  const args = Object.fromEntries(Object.entries({
    target: stored.target, channels: [channel],
    ...familySettings(stored, from, release),
    ...(released ? {} : normalizeLegendSpacing(stored)),
    ...(stored.inferredTitle ? {} : { title: stored.title })
  }).filter(([key]) => !Object.hasOwn(waits, key)));
  for (const key of valuesRefusedBy(to, args)) delete args[key];
  try {
    if (["interval", "strokeInterval"].includes(to)) {
      normalizeIntervalLegend({ ...args, channels: undefined });
    }
    else if (["gradient", "strokeGradient"].includes(to)) {
      normalizeContinuousLegend(args, "gradient");
    }
  } catch (error) {
    throw legendNotKept(`${channel} legend transition has incompatible layout or style: ${error.message}`, channel, stored.target);
  }
  return { args, channel, visibility: stored.visibility, titleVisible: stored.titleVisible !== false, inferredOffset: stored.inferredOffset, blockOverride };
}

export function planColorLegendTransitions(program, scale, nextType, { channel: requestedChannel, target, release = false } = {}) {
  return ["color", "stroke"].flatMap(channel => {
    if (requestedChannel !== undefined && channel !== requestedChannel) return [];
    if (target !== undefined && program.guideConfigs.legend?.[family(channel, scale.type)]?.target !== target) return [];
    const plan = planChannelLegendTransition(program, scale, nextType, channel, release);
    return plan === undefined ? [] : [plan];
  });
}

export function applyColorLegendTransition(program, plan) {
  let next = program.createLegend(plan.args);
  for (const [kind, config] of Object.entries(next.guideConfigs.legend ?? {})) {
    if (config.target === plan.args.target && legendResourcePolicy(kind).semanticKind === plan.channel) {
      next = next._withLegendConfig(kind, { ...config, inferredOffset: plan.inferredOffset === true });
    }
  }
  if (!plan.titleVisible) {
    next = next.editLegend({ target: plan.args.target, title: false });
  }
  if (plan.visibility !== undefined) {
    const { all, labels, titleStyle } = plan.visibility;
    next = next.editLegend({ target: plan.args.target, channel: plan.channel,
      ...(all === undefined ? {} : { visible: all }),
      ...(labels === undefined ? {} : { labels: { visible: labels } }),
      ...(titleStyle === undefined ? {} : { titleStyle: { visible: titleStyle } }) });
  }
  if (plan.blockOverride === undefined) return next;
  const descriptor = resolveLegendBlock(next, {
    target: plan.args.target,
    channel: plan.channel
  }, `${plan.channel} legend transition`);
  validateLegendBlockOverride(descriptor, plan.blockOverride, next.resolvedScales[descriptor.scaleIds[0]]?.type);
  next = next._withLegendConfig(descriptor.kind, {
    ...descriptor.config,
    blockOverrides: { [descriptor.key]: plan.blockOverride }
  });
  return next.rematerializeLegend();
}

function intersects(left, right) {
  return left.channels.some(channel => right.channels.includes(channel));
}

function explicitOrder(program, descriptor) {
  if (descriptor.family !== "categorical") return undefined;
  return program.semanticSpec.guides.legend?.[descriptor.kind]?.order;
}

function sameBlockValue(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length &&
      left.every((value, index) => sameBlockValue(value, right[index]));
  }
  if (left !== null && right !== null &&
    typeof left === "object" && typeof right === "object" &&
    !Array.isArray(left) && !Array.isArray(right)) {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length &&
      leftKeys.every((key, index) => key === rightKeys[index] &&
        sameBlockValue(left[key], right[key]));
  }
  return false;
}

function transitionError(target, oldDescriptors, nextDescriptor, field) {
  const oldKeys = oldDescriptors.map(item => item.key).join(", ");
  throw new Error(
    `Legend block transition for target "${target}" from ${oldKeys} to ${nextDescriptor.key} conflicts on ${field}.`
  );
}

function withoutBlockOverrides(config) {
  const { blockOverrides: _removed, ...rest } = config;
  return rest;
}

export function planLegendBlockTransitions(program, target, plans, position, spacingPatch = {}) {
  const oldDescriptors = legendBlockDescriptors(program, target);
  const nextDescriptors = plans.map(plan =>
    describeLegendBlock(program, plan.kind, plan.config));
  return plans.map((plan, index) => {
    const descriptor = nextDescriptors[index];
    const incoming = oldDescriptors.filter(old => intersects(old, descriptor));
    let override;
    if (["size-shape","color-size","color-size-shape"].includes(descriptor.config.combine) && incoming.length > 1) {
      const positions = incoming.map(old=>old.config.blockOverrides?.[old.key]?.position);
      if (position === undefined && !positions.every(value=>value===positions[0])) transitionError(target, incoming, descriptor, "position");
      override = position === undefined && positions[0] !== undefined ? {position: positions[0]} : undefined;
    } else if (incoming.length === 1 && incoming[0].key === descriptor.key) {
      override = incoming[0].config.blockOverrides?.[incoming[0].key];
      if (incoming[0].config.representation === "symbols" && descriptor.kind === "gradient" && descriptor.config.representation !== "symbols" && override !== undefined) {
        const { symbol: _symbol, labelMap: _labelMap, ...common } = override; override = common;
      }
    } else if (incoming.length === 1) {
      const old = incoming[0];
      override = old.config.blockOverrides?.[old.key];
      if (["size-shape","color-size","color-size-shape"].includes(incoming[0].config.combine) && override !== undefined) {
        const {title: _title, ...rest} = override; override = Object.keys(rest).length ? rest : undefined;
      }
      if(old.config.combine==='color-size'&&descriptor.kind==='gradient'&&override!==undefined){
        const {symbol:_symbol,labelMap:_map,gap:_gap,...common}=override;override=Object.keys(common).length?common:undefined;
      }
      if(old.config.combine==='color-size'&&descriptor.kind==='size'){
        const {type:_type,...style}=old.config.symbol;
        override={...override,symbol:{...style,...override?.symbol}};
      }
      if (override?.title !== undefined) {
        transitionError(target, incoming, descriptor, "title");
      }
      if (override?.labelMap !== undefined && !(old.config.combine==='color-size'&&descriptor.kind==='size')) {
        transitionError(target, incoming, descriptor, "labelMap");
      }
    } else if (incoming.length > 1) {
      const overrides = incoming.map(old => {
        const override = old.config.blockOverrides?.[old.key];
        if (position === undefined || override === undefined) return override;
        const {position: _local, ...rest} = override;
        return Object.keys(rest).length ? rest : undefined;
      });
      if (!overrides.every(value => sameBlockValue(value, overrides[0]))) {
        transitionError(target, incoming, descriptor, "block override");
      }
      const orders = incoming.map(old => explicitOrder(program, old));
      if (!orders.every(value => sameBlockValue(value, orders[0]))) {
        transitionError(target, incoming, descriptor, "order");
      }
      override = overrides[0];
    }
    if (override !== undefined) validateLegendBlockOverride(descriptor, override, program.resolvedScales[descriptor.scaleIds[0]]?.type);
    const config = withoutBlockOverrides(plan.config);
    for (const key of LEGEND_SPACING_KEYS) {
      let value=config[key];
      if (spacingPatch[key] !== undefined) value=spacingPatch[key] === "auto" ? undefined
        : normalizeLegendSpacing({[key]:spacingPatch[key]})[key];
      else if (incoming.length > 0) {
        const values=incoming.map(old=>old.config[key]);
        if (!values.every(value=>value===values[0])) transitionError(target,incoming,descriptor,key);
        value=values[0];
      }
      if (value === undefined) delete config[key];else config[key]=value;
    }
    validateLegendSpacing(plan.kind,config);
    return {
      ...plan,
      config: override === undefined
        ? config
        : { ...config, blockOverrides: { [descriptor.key]: override } }
    };
  });
}
