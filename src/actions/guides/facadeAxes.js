import { axisTargetArgs } from "../../selectors/axes.js";
import { axisWords } from "./axes/words.js";
import { validatePolarAxisArgs } from "./polar/axes/facade.js";
import { prefix as polarPrefix, resolveAngle } from "./polar/axes/shared.js";
import { validateAxesArgs } from "./axes/axes.js";
import { validateAxisArgs } from "./axes/axis.js";
import { axisComponentDisabled, hasAxisComponent } from "./axes/components.js";
import { validateAxisTickGroupArgs } from "./axes/tickGroups.js";
import { findCoordinate } from "../../selectors/coordinates.js";
import { readAxisOffsets } from "./offsetReset.js";
import { assertGuideOptions, guideConflict, resolveStoredGuideCoordinate, sameGuideValue, statedAbout } from "./reuse.js";

export function scopeFacadeAxes(program, layer, args) {
  const descriptor = validateAxesArgs(args);
  const coordinate = findCoordinate(program, layer.coordinate);
  if (coordinate === undefined) guideConflict(`layer "${layer.id}" has no coordinate`);
  if (descriptor.id !== undefined && descriptor.id !== coordinate.id) {
    guideConflict("axes.coordinate.id does not belong to this facade");
  }
  if (descriptor.type !== undefined && descriptor.type !== "auto" && descriptor.type !== coordinate.type) {
    guideConflict("axes.coordinate.type does not match this facade");
  }
  if (coordinate.type === "polar") {
    if (args.x !== undefined || args.y !== undefined) guideConflict("Polar facades do not own Cartesian axes");
    const scoped = { coordinate: { id: coordinate.id, type: "polar" } };
    for (const channel of ["theta", "radius"]) {
      const option = args[channel];
      const scale = layer.encoding?.[channel]?.scale;
      if (option === false || option === undefined && scale === undefined) { scoped[channel] = false; continue; }
      if (scale === undefined || option?.scale !== undefined && option.scale !== scale ||
        option?.coordinate !== undefined && option.coordinate !== coordinate.id) {
        guideConflict(`axes.${channel} does not belong to this facade`);
      }
      scoped[channel] = { ...axisWords(option), scale, coordinate: coordinate.id };
      validatePolarAxisArgs(channel, scoped[channel], `create${polarPrefix(channel)}Axis`);
      resolveAngle(program, channel, scoped[channel]);
    }
    return scoped;
  }
  if (args.theta !== undefined || args.radius !== undefined) {
    guideConflict("Cartesian and Parallel facades do not own Polar axes");
  }
  if (coordinate.type === "parallel") {
    if (args.x !== undefined || args.y !== undefined) {
      throw new Error("createAxes channel options are not supported for Parallel axes.");
    }
    return { coordinate: { id: coordinate.id, type: "parallel" } };
  }
  const scoped = { coordinate: { id: coordinate.id, type: "cartesian" } };
  for (const channel of ["x", "y"]) {
    const scope = option => {
      if (option === false || (option === undefined && layer.encoding?.[channel] === undefined)) {
        return false;
      }
      const scale = layer.encoding?.[channel]?.scale;
      if (scale === undefined) guideConflict(`this facade has no ${channel} scale`);
      if (option?.scale !== undefined && option.scale !== scale) {
        guideConflict(`axes.${channel}.scale does not belong to this facade`);
      }
      if (option?.coordinate !== undefined && option.coordinate !== coordinate.id) {
        guideConflict(`axes.${channel}.coordinate does not belong to this facade`);
      }
      const operation = `create${channel.toUpperCase()}Axis`;
      const scopedOption = readAxisOffsets(program, { ...axisWords(option), scale, coordinate: coordinate.id }, operation);
      validateAxisArgs(scopedOption, operation);
      if (scopedOption.ticksAndLabels !== false) {
        validateAxisTickGroupArgs(scopedOption.ticksAndLabels ?? {}, "createAxisTicksAndLabels", true);
      }
      return scopedOption;
    };
    scoped[channel] = Array.isArray(args[channel]) ? args[channel].map(scope) : scope(args[channel]);
  }
  return scoped;
}

function tickMode(config) {
  return config?.mode === "values" ? { values: config.values }
    : config?.mode === "count" ? { count: config.count } : {};
}

function planAxis(program, channel, args, explicit, stated = explicit) {
  const prefix = channel.toUpperCase();
  const axisId = args.id ?? channel;
  const guide = program.semanticSpec.guides.axis?.[axisId];
  const configs = program.guideConfigs.axis?.[axisId] ?? {};
  if (guide === undefined && Object.keys(configs).length === 0) {
    return [{ op: `create${prefix}Axis`, args }];
  }
  const editor = `edit${prefix}Axis`;
  if (guide?.scale !== args.scale || resolveStoredGuideCoordinate(program, guide, channel) !== args.coordinate) {
    // The axis shows another scale than this plot reads. A frame has one y
    // scale, so that difference is the frame's to refuse. Along x the plot's
    // own scale takes an axis of its own on the opposite side: the one that
    // already shows it, else a new one named for the scale.
    const sameFrame = guide?.scale !== undefined && guide.scale !== args.scale &&
      resolveStoredGuideCoordinate(program, guide, channel) === args.coordinate;
    if (!sameFrame || channel !== "x" || args.id !== undefined) {
      if (sameFrame && channel === "y" && args.id === undefined) return [];
      guideConflict(`${channel} axis uses a different coordinate or scale`, editor);
    }
    const shown = Object.entries(program.semanticSpec.guides.axis ?? {}).filter(([id, other]) =>
      (other.channel ?? id) === channel && other.scale === args.scale);
    if (shown.length > 0) return planAxis(program, channel, { ...args, id: shown[0][0] }, explicit, stated);
    const free = id => program.semanticSpec.guides.axis?.[id] === undefined && program.guideConfigs.axis?.[id] === undefined;
    const id = [args.scale, `${args.scale}Axis`].find(free);
    if (id === undefined) return [];
    const taken = Object.values(configs).map(config => config.position).filter(Boolean)[0] ?? "bottom";
    // The side opposite the chart's own axis has the margin a plain chart
    // needs: where it cannot hold the added axis's title, the axis is drawn
    // without one unless the request states the title.
    const added = { ...args, id, position: explicit.position ?? (taken === "top" ? "bottom" : "top") };
    return [{ op: `create${prefix}Axis`, args: added,
      ...(explicit.title === undefined && added.title !== false ? { otherwise: [{ ...added, title: false }] } : {}) }];
  }
  // The axis stands: from here the request is compared with it.
  explicit = stated;
  if (explicit.offset !== undefined && explicit.offset !== (configs.frame?.offset ?? 0)) {
    guideConflict(`${channel} axis uses a different frame offset`, editor);
  }
  if (explicit.underlay !== undefined && explicit.underlay !== (configs.frame?.underlay === true)) {
    guideConflict(`${channel} axis uses a different underlay policy`, editor);
  }
  const positions = [...new Set(Object.values(configs).map(config => config.position).filter(Boolean))];
  if (positions.length > 1 && explicit.position !== undefined) guideConflict(`${channel} axis components have incompatible positions`, editor);
  const position = explicit.position ?? positions[0];
  const shared = { ...axisTargetArgs(axisId, channel), scale: args.scale, ...(position === undefined ? {} : { position }) };
  const explicitShared = explicit.position === undefined ? {} : { position: explicit.position };
  const steps = guide.coordinate === undefined ? [{
    op: "editSemantic", args: { property: `guide.axis.${axisId}.coordinate`, value: args.coordinate }
  }] : [];
  const group = args.ticksAndLabels ?? {};
  const explicitGroup = explicit.ticksAndLabels ?? {};
  const explicitMode = Object.fromEntries(["count", "values"].filter(key =>
    Object.hasOwn(explicitGroup, key)
  ).map(key => [key, explicitGroup[key]]));
  const requested = {
    line: { ...explicitShared, ...(explicit.line ?? {}) },
    ticks: { ...explicitShared, ...explicitMode, ...(explicitGroup.ticks ?? {}) },
    labels: { ...explicitShared, ...explicitMode, ...(explicitGroup.labels ?? {}) },
    title: { ...explicitShared, ...(explicit.title ?? {}) }
  };
  for (const component of ["line", "ticks", "labels", "title"]) {
    const config = configs[component];
    if (axisComponentDisabled(args, component)) {
      // A part this plot leaves out by default stays where an earlier plot
      // drew it; only a request that states it away is told so.
      if (axisComponentDisabled(explicit, component) && hasAxisComponent(program, channel, component, axisId)) {
        guideConflict(`${channel} axis already has ${component}`, editor);
      }
      continue;
    }
    if (config === undefined) continue;
    if (config.scale !== undefined && config.scale !== args.scale) {
      guideConflict(`${channel} ${component} uses a different scale`, editor);
    }
    assertGuideOptions(requested[component], component === "title"
      ? { ...config, text: guide.title } : config, `${channel} axis ${component}`, editor);
  }
  if (args.line !== false && configs.line === undefined) {
    steps.push({ op: `create${prefix}AxisLine`, args: { ...shared, ...args.line } });
  }
  if (args.ticksAndLabels !== false) {
    if (configs.ticks === undefined && configs.labels === undefined) {
      steps.push({ op: `create${prefix}AxisTicksAndLabels`, args: { ...shared, ...group } });
    } else {
      if (configs.ticks === undefined) {
        steps.push({ op: `create${prefix}AxisTicks`, args: { ...shared, ...tickMode(configs.labels), ...explicitMode, ...group.ticks } });
      }
      if (configs.labels === undefined) {
        steps.push({ op: `create${prefix}AxisLabels`, args: { ...shared, ...group.labels } });
      }
    }
  }
  if (args.title !== false && configs.title === undefined) {
    steps.push({ op: `create${prefix}AxisTitle`, args: { ...shared, ...args.title } });
  }
  return steps;
}

export function planFacadeAxes(program, layer, scoped, explicit = {}) {
  if (scoped.coordinate.type === "parallel") {
    const existing = program.semanticSpec.guides.axis?.parallel;
    if (existing === undefined) return [{
      op: "createParallelAxes", args: { target: layer.id, coordinate: layer.coordinate }
    }];
    const scales = layer.encoding.parallel.dimensions.map(dimension => dimension.scale);
    if (existing.coordinate !== layer.coordinate || !sameGuideValue(existing.scales, scales)) {
      guideConflict("Parallel axes use a different coordinate or dimension scales");
    }
    return [];
  }
  if (scoped.coordinate.type === "polar") {
    return ["theta", "radius"].flatMap(channel => scoped[channel] === false ? []
      : planPolarAxis(program, channel, scoped[channel], explicit[channel] ?? {},
        statedAbout(explicit[channel] ?? {}, said => said.axes?.[channel])));
  }
  const stated = (channel, index) => statedAbout(
    (index === undefined ? explicit[channel] : explicit[channel]?.[index]) ?? {},
    said => index === undefined ? said.axes?.[channel] : said.axes?.[channel]?.[index]);
  return ["x", "y"].flatMap(channel => scoped[channel] === false ? []
    : Array.isArray(scoped[channel])
      ? scoped[channel].flatMap((entry, index) => planAxis(program, channel, entry, explicit[channel]?.[index] ?? {}, stated(channel, index)))
      : planAxis(program, channel, scoped[channel], explicit[channel] ?? {}, stated(channel)));
}

function planPolarAxis(program, channel, args, explicit, stated = explicit) {
  const prefix = polarPrefix(channel);
  const guide = program.semanticSpec.guides.axis?.[channel];
  const configs = program.guideConfigs.axis?.[channel] ?? {};
  if (guide === undefined && Object.keys(configs).length === 0) return [{ op: `create${prefix}Axis`, args }];
  explicit = stated;
  if (guide?.scale !== args.scale || resolveStoredGuideCoordinate(program, guide, channel) !== args.coordinate) {
    guideConflict(`${channel} axis uses a different coordinate or scale`);
  }
  const shared = { scale: args.scale, coordinate: args.coordinate,
    ...(channel === "radius" ? { angle: resolveAngle(program, channel, args) } : {}) };
  const group = args.ticksAndLabels ?? {};
  const explicitGroup = explicit.ticksAndLabels ?? {};
  const mode = Object.fromEntries(["count", "values"].filter(key => Object.hasOwn(explicitGroup, key))
    .map(key => [key, explicitGroup[key]]));
  const requested = {
    line: explicit.line ?? {},
    ticks: { ...mode, ...explicitGroup.ticks },
    labels: { ...mode, ...explicitGroup.labels },
    title: explicit.title || {}
  };
  const steps = [];
  for (const component of ["line", "ticks", "labels", "title"]) {
    const config = configs[component];
    if (axisComponentDisabled(args, component)) {
      if (hasAxisComponent(program, channel, component)) guideConflict(`${channel} axis already has ${component}`);
      continue;
    }
    if (config !== undefined) {
      if (config.scale !== args.scale || config.coordinate !== args.coordinate) guideConflict(`${channel} ${component} uses different resources`);
      assertGuideOptions(requested[component], component === "title" ? { ...config, text: guide.title } : config,
        `${channel} axis ${component}`);
      continue;
    }
    const options = component === "line" ? args.line ?? {} : component === "title" ? args.title ?? {}
      : { ...tickMode(configs[component === "ticks" ? "labels" : "ticks"]),
          ...Object.fromEntries(["count", "values"].filter(key => Object.hasOwn(group, key)).map(key => [key, group[key]])),
          ...group[component] };
    steps.push({ op: `create${prefix}Axis${component[0].toUpperCase() + component.slice(1)}`, args: { ...shared, ...options } });
  }
  return steps;
}
