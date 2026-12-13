import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { LABEL_OPTIONS, LINE_OPTIONS, TICK_OPTIONS, TITLE_OPTIONS } from "./axes/edit.js";
import { GRID_EDIT_OPTIONS } from "./grids/resolve.js";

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

function authoredDelta(before, rebuilt, keys) {
  return Object.fromEntries(keys
    .filter(key => Object.hasOwn(before, key) && !same(before[key], rebuilt?.[key]))
    .map(key => [key, before[key]]));
}

function withoutKeys(source, keys) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

function sampleDelta(before, rebuilt) {
  if (before.mode === "count") return authoredDelta(before, rebuilt, ["count", "rounding"]);
  if (before.mode === "values" && before.inferredValues === false) {
    return authoredDelta(before, rebuilt, ["values"]);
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
      title: owner.config.title?.inferredText === false ? owner.semantic?.title : undefined
    }));
  const grids = Object.entries(program.guideConfigs.grid ?? {})
    .filter(([, config]) => scales.has(config?.scale))
    .map(([direction, config]) => ({ direction, scale: config.scale, config }));
  const legends = Object.entries(program.guideConfigs.legend ?? {})
    .filter(([, config]) => targets.includes(config?.target))
    .map(([kind, config]) => ({
      kind,
      config,
      title: config.inferredTitle === false ? program.semanticSpec.guides.legend?.[kind]?.title : undefined
    }));
  return { axes, grids, legends };
}

function axisEdit(captured, axis) {
  const moved = axis.channel !== captured.channel;
  const keep = keys => moved ? keys.filter(key => !SIDE_KEYS.includes(key)) : keys;
  const before = captured.config;
  const rebuilt = axis.config;
  const args = {};
  for (const component of AXIS_COMPONENTS) {
    // A component the author removed stays removed.
    if (before[component] === undefined && rebuilt[component] !== undefined && !moved) args[component] = false;
  }
  if (before.line !== undefined && rebuilt.line !== undefined) {
    const line = authoredDelta(before.line, rebuilt.line, LINE_OPTIONS);
    if (Object.keys(line).length > 0) args.line = line;
    if (!moved && before.line.position !== rebuilt.line.position) args.position = before.line.position;
  }
  const styleKeys = options => keep(options.filter(key => !SAMPLE_KEYS.includes(key)));
  const ticks = before.ticks !== undefined && rebuilt.ticks !== undefined
    ? authoredDelta(before.ticks, rebuilt.ticks, styleKeys(TICK_OPTIONS)) : undefined;
  const labels = before.labels !== undefined && rebuilt.labels !== undefined
    ? authoredDelta(before.labels, rebuilt.labels, styleKeys(LABEL_OPTIONS)) : undefined;
  if (ticks !== undefined && labels !== undefined) {
    // Ticks and labels share one sample decision.
    const group = {
      ...sampleDelta(before.ticks, rebuilt.ticks),
      ...(Object.keys(ticks).length > 0 ? { ticks } : {}),
      ...(Object.keys(labels).length > 0 ? { labels } : {})
    };
    if (Object.keys(group).length > 0) args.ticksAndLabels = group;
  } else {
    for (const [component, style] of [["ticks", ticks], ["labels", labels]]) {
      if (style === undefined) continue;
      const edit = { ...sampleDelta(before[component], rebuilt[component]), ...style };
      if (Object.keys(edit).length > 0) args[component] = edit;
    }
  }
  if (before.title !== undefined && rebuilt.title !== undefined) {
    const inferred = [
      ...(before.title.inferredOffset === false ? [] : ["offset"]),
      ...(before.title.inferredRotation === false ? [] : ["rotation"]),
      "text"
    ];
    const title = authoredDelta(before.title, rebuilt.title, keep(TITLE_OPTIONS.filter(key => !inferred.includes(key))));
    if (captured.title !== undefined) title.text = captured.title;
    if (Object.keys(title).length > 0) args.title = title;
  }
  return args;
}

function restoreAxis(program, captured) {
  const owners = cartesianAxisOwners(program).filter(owner => owner.config !== undefined);
  const displaying = owners.filter(owner => owner.scale === captured.scale);
  const axis = displaying.find(owner => owner.id === captured.id && owner.channel === captured.channel) ??
    (displaying.length === 1 ? displaying[0] : undefined);
  if (axis === undefined) return program;
  const args = axisEdit(captured, axis);
  if (Object.keys(args).length === 0) return program;
  return program[axis.channel === "x" ? "editXAxis" : "editYAxis"]({
    ...axisTargetArgs(axis.id, axis.channel),
    ...args
  });
}

function restoreGrid(program, captured) {
  const displaying = Object.entries(program.guideConfigs.grid ?? {})
    .filter(([, config]) => config?.scale === captured.scale);
  const inferred = captured.config.inferredValues === false ? ["visible"] : ["visible", "count", "values"];
  const keys = GRID_EDIT_OPTIONS.filter(key => !inferred.includes(key));
  if (displaying.length === 0) {
    // A grid the author added on a scale the rebuilt marks draw no grid for
    // (the category axis of a lollipop) is drawn again where that scale now is.
    const axis = cartesianAxisOwners(program).find(owner => owner.scale === captured.scale);
    const direction = axis === undefined ? undefined : axis.channel === "x" ? "vertical" : "horizontal";
    if (direction === undefined || program.guideConfigs.grid?.[direction] !== undefined) return program;
    const authored = Object.fromEntries(keys
      .filter(key => Object.hasOwn(captured.config, key))
      .map(key => [key, captured.config[key]]));
    return Object.keys(authored).length === 0 ? program : program.editGrid({ [direction]: authored });
  }
  if (displaying.length !== 1) return program;
  const [direction, rebuilt] = displaying[0];
  const edit = authoredDelta(captured.config, rebuilt, keys);
  return Object.keys(edit).length === 0 ? program : program.editGrid({ [direction]: edit });
}

function restoreLegend(program, captured) {
  const rebuilt = program.guideConfigs.legend?.[captured.kind];
  if (rebuilt === undefined || rebuilt.target !== captured.config.target) return program;
  // The entries follow the rebuilt scale, even for another field; layout,
  // appearance, and an authored title stay as their author left them.
  const inferred = [
    ...LEGEND_CONTENT_KEYS,
    ...(captured.title === undefined ? ["title", "inferredTitle"] : []),
    ...(captured.config.inferredSymbol === false ? [] : ["symbol", "inferredSymbol"]),
    ...(captured.config.inferredOffset === false ? [] : ["offset", "inferredOffset"])
  ];
  const restored = { ...rebuilt, ...withoutKeys(captured.config, inferred) };
  if (same(restored, rebuilt)) return program;
  let next = program._withLegendConfig(captured.kind, restored);
  if (captured.title !== undefined) {
    next = next.editSemantic({ property: `guide.legend.${captured.kind}.title`, value: captured.title });
  }
  return next.rematerializeLegend();
}

// A legend the author added for an encoding the owner's options do not produce
// is not part of the rebuild. It returns once its encoding does, unless the
// unrevised owner (`baseline`) had it and the edit is what removed it.
function recreateLegend(program, captured, baseline) {
  if (program.guideConfigs.legend?.[captured.kind] !== undefined) return program;
  if (baseline?.()?.guideConfigs.legend?.[captured.kind] !== undefined) return program;
  try {
    return program.createLegend({ target: captured.config.target });
  } catch {
    // Nothing the legend described is encoded any more.
    return program;
  }
}

export function restoreGuideAppearance(program, captured, { baseline } = {}) {
  let next = program;
  for (const axis of captured.axes) next = restoreAxis(next, axis);
  for (const grid of captured.grids) next = restoreGrid(next, grid);
  for (const legend of captured.legends) next = restoreLegend(recreateLegend(next, legend, baseline), legend);
  return next;
}
