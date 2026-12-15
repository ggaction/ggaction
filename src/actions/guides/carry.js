import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { CATEGORICAL_LEGEND_KINDS, legendBlockChannels } from "../../grammar/legendBlocks.js";
import { positionChannelReadingScale } from "../../selectors/scales.js";
import { legendResourcePolicy } from "../../materialization/guides/resources.js";
import { familyCarriedLegendSettings, unshownLegendSettings } from "./legends/transition.js";
import { LABEL_OPTIONS, LINE_OPTIONS, TICK_OPTIONS, TITLE_OPTIONS } from "./axes/edit.js";
import { inferAxisTitleText } from "./axes/titles.js";
import { recordWrittenAxisTitle } from "./axes/writtenTitle.js";
import { GRID_EDIT_OPTIONS } from "./grids/resolve.js";
import { LINE_EDIT_OPTIONS as POLAR_LINE_OPTIONS, TICK_EDIT_OPTIONS as POLAR_TICK_OPTIONS,
  TITLE_EDIT_OPTIONS as POLAR_TITLE_OPTIONS, labelEditOptions, prefix } from "./polar/axes/shared.js";

// Guide appearance is authored against the scale a guide displays. When the
// marks behind that scale are replaced, the replacement's guides take the
// recorded appearance back through the public guide editors, so validation,
// layout, and trace stay with the actions that own them.

const SAMPLE_KEYS = Object.freeze(["count", "values", "rounding"]);
const AXIS_COMPONENTS = Object.freeze(["line", "ticks", "labels", "title"]);
// Decisions about one side of the plot do not follow a scale to the other side.
const SIDE_KEYS = Object.freeze([
  "offset", "rotation", "at", "align", "baseline", "alongOffset", "maxWidth", "wrap", "lineHeight",
  "flush", "flushThreshold", "overlap"
]);
const LEGEND_CONTENT_KEYS = Object.freeze(["target", "kind", "field", "channels", "scales", "domain"]);

function same(left, right) {
  return left === right || JSON.stringify(left) === JSON.stringify(right);
}

// A value is authored when the rebuilt guide lacks it and the owner's own
// request did not produce it (`made`, the same guide of an unrevised rebuild).
// Without `made` every difference from the rebuilt guide counts as authored.
// With `decides`, `made` is the same kind of plot as the rebuilt one: where the
// rebuilt guide differs from it, the request being applied set the value.
function authoredDelta(before, rebuilt, keys, made, decides = false) {
  return Object.fromEntries(keys
    .filter(key => Object.hasOwn(before, key) && !same(before[key], rebuilt?.[key]) &&
      (made === undefined || !same(before[key], made[key])) &&
      (!decides || made === undefined || same(rebuilt?.[key], made[key])))
    .map(key => [key, before[key]]));
}

// Listed values follow the data unless stated: the request states its own when
// the rebuilt guide lists values the unrevised one did not.
function statesValues(rebuilt, made) {
  const listed = config => config?.mode === "values" && config.inferredValues === false;
  return listed(rebuilt) && !(listed(made) && same(rebuilt.values, made.values));
}

function withoutKeys(source, keys) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

// Which ticks to show is the author's decision until they make another: a
// count belongs to a continuous axis, and chosen values stay stored when the
// axis comes to show another variable. While they name nothing on it the axis
// shows its own samples, and they return with the variable (AXES "Stored values").
function sampleDelta(before, rebuilt, made, decides) {
  if (decides && made !== undefined && statesValues(rebuilt, made)) return {};
  if (before.mode === "count") {
    if (rebuilt?.mode === "values" && rebuilt.inferredValues !== false) return {};
    return authoredDelta(before, rebuilt, ["count", "rounding"], made, decides);
  }
  if (before.mode === "values" && before.inferredValues === false) {
    return authoredDelta(before, rebuilt, ["values"], made);
  }
  return {};
}

export function captureGuideAppearance(program, scales, targets) {
  const axes = cartesianAxisOwners(program)
    .filter(owner => scales.has(owner.scale) && owner.config !== undefined)
    .map(owner => ({
      id: owner.id,
      channel: owner.channel,
      scale: owner.scale,
      config: owner.config,
      title: owner.config.title?.inferredText === false ? owner.semantic?.title : undefined,
      // The words the axis would show for what it shows now: a title equal to
      // them follows the variable like an inferred one.
      inferred: owner.config.title === undefined ? undefined : inferredTitle(program, owner),
      // What the authored words were first written for, when that was another variable.
      written: program.materializationConfigs.keptAxisTitles?.[owner.id]
    }));
  const grids = Object.entries(program.guideConfigs.grid ?? {})
    .filter(([, config]) => scales.has(config?.scale))
    .map(([direction, config]) => ({ direction, scale: config.scale, config }));
  const legends = Object.entries(program.guideConfigs.legend ?? {})
    .filter(([, config]) => targets.includes(config?.target))
    .map(([kind, config]) => ({
      kind,
      config,
      title: config.inferredTitle === false ? program.semanticSpec.guides.legend?.[legendChannel(kind) ?? kind]?.title : undefined
    }));
  // A polar axis (a radar's dimensions, its radial values) is one per kind.
  const polar = ["theta", "radius"]
    .filter(kind => scales.has(program.semanticSpec.guides.axis?.[kind]?.scale) && program.guideConfigs.axis?.[kind] !== undefined)
    .map(kind => ({ kind, scale: program.semanticSpec.guides.axis[kind].scale, config: program.guideConfigs.axis[kind] }));
  return { axes, grids, legends, polar };
}

// The look the author gave a polar axis's line, ticks, labels and title comes
// back on the rebuilt plot's axis of the same kind; which values it lists
// follows the rebuilt plot's dimensions.
const POLAR_COMPONENTS = Object.freeze({
  line: () => POLAR_LINE_OPTIONS,
  ticks: () => POLAR_TICK_OPTIONS.filter(key => !SAMPLE_KEYS.includes(key)),
  labels: kind => labelEditOptions(kind).filter(key => !SAMPLE_KEYS.includes(key)),
  title: kind => POLAR_TITLE_OPTIONS.filter(key => key !== "text" && (kind !== "theta" || key !== "position"))
});

function restorePolarAxis(program, captured, { baseline, decides } = {}) {
  const rebuilt = program.guideConfigs.axis?.[captured.kind];
  if (rebuilt === undefined) return program;
  const delta = made => Object.fromEntries(Object.entries(POLAR_COMPONENTS).flatMap(([component, keys]) => {
    if (captured.config[component] === undefined || rebuilt[component] === undefined) return [];
    const edit = authoredDelta(captured.config[component], rebuilt[component], keys(captured.kind), made?.[component], decides);
    return Object.keys(edit).length === 0 ? [] : [[component, edit]];
  }));
  let args = delta(undefined);
  if (Object.keys(args).length === 0) return program;
  const reference = baseline?.();
  if (reference !== undefined) args = delta(reference.guideConfigs.axis?.[captured.kind]);
  if (Object.keys(args).length === 0) return program;
  return program[`edit${prefix(captured.kind)}Axis`](args);
}

function inferredTitle(program, owner) {
  try { return inferAxisTitleText(program, owner.channel, owner.scale); } catch { return undefined; }
}

// Whether the title words the author wrote stay: words equal to the inferred
// ones (or to the ones the plot's own request writes) follow the variable; a
// title the request being applied states is its own.
function keptTitle(captured, axis, made, decides) {
  if (captured.title === undefined || captured.title === captured.inferred) return undefined;
  if (made !== undefined && captured.title === made.semantic?.title) return undefined;
  if (decides && made !== undefined && axis.config.title?.inferredText === false &&
    axis.semantic?.title !== made.semantic?.title &&
    (made.config.title?.inferredText !== false || axis.semantic?.title !== axis.inferred)) return undefined;
  return captured.title;
}

// `madeAxis` is the same axis of an unrevised rebuild (its config and words).
function axisEdit(captured, axis, madeAxis, decides) {
  const made = madeAxis?.config;
  const moved = axis.channel !== captured.channel;
  const keep = keys => moved ? keys.filter(key => !SIDE_KEYS.includes(key)) : keys;
  const before = captured.config;
  const rebuilt = axis.config;
  const args = {};
  for (const component of AXIS_COMPONENTS) {
    // A component the author removed stays removed.
    if (before[component] === undefined && rebuilt[component] !== undefined && !moved &&
      (made === undefined || made[component] !== undefined)) args[component] = false;
  }
  if (before.line !== undefined && rebuilt.line !== undefined) {
    const line = authoredDelta(before.line, rebuilt.line, LINE_OPTIONS, made?.line, decides);
    if (Object.keys(line).length > 0) args.line = line;
    if (!moved && before.line.position !== rebuilt.line.position &&
      (made?.line === undefined || before.line.position !== made.line.position &&
        (!decides || rebuilt.line.position === made.line.position))) args.position = before.line.position;
  }
  const styleKeys = options => keep(options.filter(key => !SAMPLE_KEYS.includes(key)));
  const ticks = before.ticks !== undefined && rebuilt.ticks !== undefined
    ? authoredDelta(before.ticks, rebuilt.ticks, styleKeys(TICK_OPTIONS), made?.ticks, decides) : undefined;
  const labels = before.labels !== undefined && rebuilt.labels !== undefined
    ? authoredDelta(before.labels, rebuilt.labels, styleKeys(LABEL_OPTIONS), made?.labels, decides) : undefined;
  if (ticks !== undefined && labels !== undefined) {
    // Ticks and labels share one sample decision.
    const group = {
      ...sampleDelta(before.ticks, rebuilt.ticks, made?.ticks, decides),
      ...(Object.keys(ticks).length > 0 ? { ticks } : {}),
      ...(Object.keys(labels).length > 0 ? { labels } : {})
    };
    if (Object.keys(group).length > 0) args.ticksAndLabels = group;
  } else {
    for (const [component, style] of [["ticks", ticks], ["labels", labels]]) {
      if (style === undefined) continue;
      const edit = { ...sampleDelta(before[component], rebuilt[component], made?.[component], decides), ...style };
      if (Object.keys(edit).length > 0) args[component] = edit;
    }
  }
  if (before.title !== undefined && rebuilt.title !== undefined) {
    const inferred = [
      ...(before.title.inferredOffset === false ? [] : ["offset"]),
      ...(before.title.inferredRotation === false ? [] : ["rotation"]),
      "text"
    ];
    const title = authoredDelta(before.title, rebuilt.title,
      keep(TITLE_OPTIONS.filter(key => !inferred.includes(key))), made?.title, decides);
    // Words the author wrote are the axis's title until they write others,
    // whichever editor changes what the axis shows; only a title the library
    // inferred follows the variable.
    const text = keptTitle(captured, axis, madeAxis, decides);
    if (text !== undefined && text !== axis.semantic?.title) title.text = text;
    if (Object.keys(title).length > 0) args.title = title;
  }
  return args;
}

// `scales` maps a scale the replaced marks used to the scale that shows the
// same role now ({ id, sameField }); a scale it leaves out showed a role the
// rebuilt plot has no place for, and its guide appearance is released.
function displayedScale(scales, id) {
  return scales === undefined ? { id, sameField: true } : scales.get(id);
}

function restoreAxis(program, captured, { baseline, scales, decides } = {}) {
  const shown = displayedScale(scales, captured.scale);
  if (shown === undefined) return program;
  const owners = cartesianAxisOwners(program).filter(owner => owner.config !== undefined);
  const displaying = owners.filter(owner => owner.scale === shown.id);
  let axis = displaying.find(owner => owner.id === captured.id && owner.channel === captured.channel) ??
    (displaying.length === 1 ? displaying[0] : undefined);
  if (axis === undefined) {
    // An axis the author added to a plot that asks for none (createAxes after
    // a plot made without guides) is drawn again where its scale now is. An
    // axis the plot's own request draws is the rebuilt plot's to decide.
    if (displaying.length !== 0 || baseline === undefined) return program;
    const reference = baseline();
    if (reference === undefined || cartesianAxisOwners(reference)
      .some(owner => owner.config !== undefined && owner.scale === captured.scale)) return program;
    const channel = positionChannelReadingScale(program, shown.id);
    if (channel === undefined || owners.some(owner => owner.id === channel)) return program;
    program = program[channel === "x" ? "createXAxis" : "createYAxis"]({ scale: shown.id });
    axis = cartesianAxisOwners(program).find(owner => owner.id === channel && owner.config !== undefined);
    if (axis === undefined) return program;
    const args = axisEdit(captured, { ...axis, inferred: inferredTitle(program, axis) }, undefined, false);
    return Object.keys(args).length === 0 ? program
      : program[channel === "x" ? "editXAxis" : "editYAxis"]({ ...args });
  }
  axis = { ...axis, inferred: inferredTitle(program, axis) };
  let args = axisEdit(captured, axis, undefined, false);
  if (Object.keys(args).length === 0) return program;
  const reference = baseline?.();
  if (reference !== undefined) {
    const made = cartesianAxisOwners(reference).filter(owner => owner.config !== undefined && owner.scale === captured.scale);
    const same = made.find(owner => owner.id === captured.id && owner.channel === captured.channel) ??
      (made.length === 1 ? made[0] : undefined);
    args = axisEdit(captured, axis, same, decides);
    if (Object.keys(args).length === 0) return program;
  }
  if (args.title?.text !== undefined) program = keepTitleNotice(program, axis, captured);
  return program[axis.channel === "x" ? "editXAxis" : "editYAxis"]({
    ...axisTargetArgs(axis.id, axis.channel),
    ...args
  });
}

// An authored title kept while the axis came to show another variable is a
// decision the author may want to revisit: the inspection says so while the
// title still stands over a variable it was not written for.
function keepTitleNotice(program, axis, captured) {
  const writtenFor = captured.written?.text === captured.title ? captured.written.writtenFor : captured.inferred;
  if (writtenFor === undefined || writtenFor === axis.inferred) return program;
  return recordWrittenAxisTitle(program, axis.id, axis.channel, captured.title, writtenFor);
}

function restoreGrid(program, captured, { baseline, scales, decides } = {}) {
  const shown = displayedScale(scales, captured.scale);
  if (shown === undefined) return program;
  const displaying = Object.entries(program.guideConfigs.grid ?? {})
    .filter(([, config]) => config?.scale === shown.id);
  const inferred = captured.config.inferredValues === false ? ["visible"] : ["visible", "count", "values"];
  const keys = GRID_EDIT_OPTIONS.filter(key => !inferred.includes(key));
  const made = () => {
    const reference = baseline?.();
    return reference === undefined ? undefined
      : Object.values(reference.guideConfigs.grid ?? {}).find(config => config?.scale === captured.scale);
  };
  if (displaying.length === 0) {
    if (made() === undefined) {
      // A grid the author added on a scale the rebuilt marks draw no grid for
      // (the category axis of a lollipop) is drawn again where that scale now
      // is: along the axis that shows it, or, on a plot drawn without axes,
      // across the position its marks read it on.
      const axis = cartesianAxisOwners(program).find(owner => owner.scale === shown.id);
      const channel = axis?.channel ?? positionChannelReadingScale(program, shown.id);
      const direction = channel === undefined ? undefined : channel === "x" ? "vertical" : "horizontal";
      if (direction === undefined || program.guideConfigs.grid?.[direction] !== undefined) return program;
      const authored = Object.fromEntries(keys
        .filter(key => Object.hasOwn(captured.config, key))
        .map(key => [key, captured.config[key]]));
      return Object.keys(authored).length === 0 ? program : program.editGrid({ [direction]: authored });
    }
    // The replaced plot's own grid, on a scale that has no lines now (a
    // measure that lies along the other axis): where the lines fall is the
    // rebuilt plot's to decide, and the look the author gave the chart's
    // lines stays with the lines drawn in their direction.
    const along = program.guideConfigs.grid?.[captured.direction];
    if (along === undefined) return program;
    const look = authoredDelta(captured.config, along,
      GRID_EDIT_OPTIONS.filter(key => !["visible", "bandPosition", ...SAMPLE_KEYS].includes(key)), made());
    return Object.keys(look).length === 0 ? program : program.editGrid({ [captured.direction]: look });
  }
  if (displaying.length !== 1) return program;
  const [direction, rebuilt] = displaying[0];
  let edit = authoredDelta(captured.config, rebuilt, keys);
  if (Object.keys(edit).length === 0) return program;
  const reference = made();
  const listed = decides && reference !== undefined && statesValues(rebuilt, reference);
  edit = authoredDelta(captured.config, rebuilt, keys.filter(key => key !== "values"), reference, decides);
  if (!listed && keys.includes("values")) Object.assign(edit, authoredDelta(captured.config, rebuilt, ["values"], reference));
  return Object.keys(edit).length === 0 ? program : program.editGrid({ [direction]: edit });
}

// The legend that explains now what the captured one explained: the same kind
// of legend, or the one legend of the same marks that reads the same field
// (a bar's colour legend is a line's series legend).
// When neither exists, the one legend of the same marks that explains the
// same channel in another family (a colour legend that became a gradient as
// the colour took a continuous field) is it, as the encoder's transition
// treats it; only the settings every family shares cross with it.
function legendNow(program, captured) {
  const same = program.guideConfigs.legend?.[captured.kind];
  if (same !== undefined) return [captured.kind, same];
  const legends = Object.entries(program.guideConfigs.legend ?? {});
  const reading = legends.filter(([, config]) =>
    config?.target === captured.config.target && config.field !== undefined && config.field === captured.config.field);
  if (reading.length === 1) return reading[0];
  const channel = legendChannel(captured.kind);
  const explaining = channel === undefined ? [] : legends.filter(([kind, config]) =>
    config?.target === captured.config.target && legendChannel(kind) === channel);
  return explaining.length === 1 ? [...explaining[0], true] : [captured.kind, undefined];
}

function legendChannel(kind) {
  try { return legendResourcePolicy(kind).semanticKind; } catch { return undefined; }
}

function restoreLegend(program, captured, baseline, decides) {
  const [kind, rebuilt, crossed] = legendNow(program, captured);
  if (rebuilt === undefined || rebuilt.target !== captured.config.target) return program;
  if (crossed) return restoreCrossedLegend(program, kind, rebuilt, captured);
  // With the unrevised rebuild at hand, only what differs from its legend was
  // the author's; the rest is how the replaced plot drew its own legend.
  const made = baseline?.()?.guideConfigs.legend?.[captured.kind];
  // The entries follow the rebuilt scale, even for another field; layout,
  // appearance, and an authored title stay as their author left them.
  const inferred = [
    ...LEGEND_CONTENT_KEYS,
    ...(captured.title === undefined ? ["title", "inferredTitle"] : []),
    // A symbol of marks the legend now explained does not draw waits
    // (actions/marks/dormantDecisions.js): it is not drawn here.
    ...(captured.config.inferredSymbol === false &&
      unshownLegendSettings(captured.kind, captured.config, kind, rebuilt).symbol === undefined ? [] : ["symbol", "inferredSymbol"]),
    ...(captured.config.inferredOffset === false ? [] : ["offset", "inferredOffset"])
  ];
  const kept = withoutKeys(captured.config, inferred);
  // Where the rebuilt legend differs from the unrevised one, the request set it.
  const stated = key => decides && made !== undefined && !same(rebuilt[key], made[key]);
  const restored = { ...rebuilt, ...(made === undefined ? kept
    : Object.fromEntries(Object.entries(kept).filter(([key, value]) => !same(value, made[key]) && !stated(key)))) };
  const title = captured.title !== undefined && !(stated("title") && rebuilt.inferredTitle === false)
    ? captured.title : undefined;
  if (title === undefined) for (const key of ["title", "inferredTitle"]) restored[key] = rebuilt[key];
  else Object.assign(restored, { title, inferredTitle: false });
  if (same(restored, rebuilt)) return program;
  let next = program._withLegendConfig(kind, restored);
  if (title !== undefined) {
    next = next.editSemantic({ property: `guide.legend.${legendChannel(kind) ?? kind}.title`, value: title });
  }
  return next.rematerializeLegend();
}

// A legend that changed family keeps where the author put it and the words
// and text style they gave it (familyCarriedLegendSettings, the encoder's own
// transition rule); the old family's layout has no place in the new one.
function restoreCrossedLegend(program, kind, rebuilt, captured) {
  const carried = familyCarriedLegendSettings(captured.config, captured.kind);
  const restored = { ...rebuilt, ...carried };
  for (const key of ["labels", "titleStyle"]) {
    if (carried[key] !== undefined) restored[key] = { ...rebuilt[key], ...carried[key] };
  }
  const title = captured.title;
  if (title !== undefined) Object.assign(restored, { title, inferredTitle: false });
  if (same(restored, rebuilt)) return program;
  let next = program._withLegendConfig(kind, restored);
  if (title !== undefined) next = next.editSemantic({ property: `guide.legend.${legendChannel(kind) ?? kind}.title`, value: title });
  return next.rematerializeLegend();
}

// A legend the author added for an encoding the owner's options do not produce
// is not part of the rebuild. It returns once its encoding does, unless the
// unrevised owner (`baseline`) had it and the edit is what removed it.
function recreateLegend(program, captured, baseline) {
  if (legendNow(program, captured)[1] !== undefined) return program;
  if (baseline?.()?.guideConfigs.legend?.[captured.kind] !== undefined) return program;
  // The legend explains the channels it explained: another legend of the
  // same marks (a gradient beside it) does not stand in for it.
  let channels;
  try { channels = legendBlockChannels(captured.kind, captured.config); } catch { channels = undefined; }
  for (const request of [...(channels === undefined ? [] : [{ target: captured.config.target, channels: [...channels] }]),
    { target: captured.config.target }]) {
    try {
      return program.createLegend(request);
    } catch {
      // Nothing the legend described is encoded any more.
    }
  }
  return program;
}

export function restoreGuideAppearance(program, captured, { baseline, scales, decides = false } = {}) {
  let next = program;
  for (const axis of captured.axes) next = restoreAxis(next, axis, { baseline, scales, decides });
  for (const axis of captured.polar ?? []) next = restorePolarAxis(next, axis, { baseline, decides });
  for (const grid of captured.grids) next = restoreGrid(next, grid, { baseline, scales, decides });
  for (const legend of captured.legends) {
    next = restoreLegend(joinLegendChannels(recreateLegend(next, legend, baseline), legend), legend, baseline, decides);
  }
  return next;
}

// A categorical legend that explained a channel (a shape) explains it still
// when the rebuilt legend of the same field explains another (the colour the
// request named): one legend says both, as encoding the colour after the
// shape draws it.
function joinLegendChannels(program, captured) {
  const [kind, now] = legendNow(program, captured);
  if (now === undefined || !CATEGORICAL_LEGEND_KINDS.includes(kind) || !CATEGORICAL_LEGEND_KINDS.includes(captured.kind)) return program;
  let before, after;
  try { before = legendBlockChannels(captured.kind, captured.config); after = legendBlockChannels(kind, now); } catch { return program; }
  const missing = before.filter(channel => !after.includes(channel));
  if (missing.length === 0) return program;
  try {
    // The channels it explained first, then the one the rebuild added.
    return program.editLegend({ target: now.target, channels: [...before, ...after.filter(channel => !before.includes(channel))] });
  } catch {
    return program;
  }
}
