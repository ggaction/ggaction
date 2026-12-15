import { findCoordinate } from "../../selectors/coordinates.js";
import { polarGuideNames } from "./polar/resolve.js";
import { polarGridOperations, validatePolarGridOptions } from "./polar/grids.js";
import { isPlainObject } from "../../core/immutable.js";
import { findLayer } from "../../selectors/layers.js";
import { resolveGuideOptions } from "./guides.js";
import { resolveGridOptions } from "./grids/grid.js";
import { gridNames, validateGridCreateArgs } from "./grids/resolve.js";
import { scopeFacadeAxes, planFacadeAxes } from "./facadeAxes.js";
import { assertGuideOptions, guideConflict, resolveStoredGuideCoordinate, statedAbout } from "./reuse.js";
import { planFacadeLegend } from "./facadeLegend.js";
import { createLegendFromPlan } from "./legends/categorical/actions.js";
import { withGuideLayoutTransaction } from "../../materialization/guides/layout.js";
import { sharedLegendPlacement } from "./legends/group.js";
import { hasInferableLegend } from "./applicability.js";
import { strictRoomRefusal } from "../../core/refusals.js";
import { CATEGORICAL_LEGEND_KINDS, legendBlockChannels } from "../../grammar/legendBlocks.js";

function facadeGridNames(direction) {
  return ["theta", "radial"].includes(direction)
    ? { ...polarGridOperations(direction), channel: polarGuideNames(direction).channel }
    : gridNames(direction);
}

function scopeGrid(program, layer, args) {
  const directions = resolveGridOptions(program, args, [layer]);
  const scoped = {};
  const polar = findCoordinate(program, layer.coordinate)?.type === "polar";
  for (const [direction, option] of Object.entries(directions)) {
    if (option === undefined) continue;
    if (polar !== ["theta", "radial"].includes(direction)) {
      guideConflict("grid coordinate family does not belong to this facade");
    }
    const { channel, create } = facadeGridNames(direction);
    const scale = layer.encoding?.[channel]?.scale;
    if (scale === undefined || option.scale !== undefined && option.scale !== scale ||
      option.coordinate !== undefined && option.coordinate !== layer.coordinate) {
      guideConflict(`${direction} grid does not belong to this facade`);
    }
    scoped[direction] = { ...option, scale, coordinate: layer.coordinate };
    if (polar) validatePolarGridOptions(scoped[direction], create, true);
    else validateGridCreateArgs(scoped[direction], create);
  }
  // An explicit vertical-only request must not re-enable horizontal grid defaults.
  if (polar) {
    for (const direction of ["theta", "radial"]) if (scoped[direction] === undefined) scoped[direction] = false;
  } else if (scoped.horizontal === undefined) scoped.horizontal = false;
  return scoped;
}

function planGrid(program, args, explicit) {
  return Object.entries(args).flatMap(([direction, option]) => {
    if (option === false) return [];
    const { channel, create } = facadeGridNames(direction);
    const guide = program.semanticSpec.guides.grid?.[direction];
    const config = program.guideConfigs.grid?.[direction];
    if (guide === undefined && config === undefined) return [{ op: create, args: option }];
    if (guide?.scale !== option.scale || config === undefined || config.scale !== option.scale ||
      config.coordinate !== undefined && config.coordinate !== option.coordinate ||
      resolveStoredGuideCoordinate(program, guide, channel) !== option.coordinate) {
      // The grid the chart has follows another scale: it stands, and a
      // request that states this grid is told so.
      if (explicit?.[direction] === undefined || explicit[direction] === false) return [];
      guideConflict(`${direction} grid uses a different coordinate or scale`, "editGrid");
    }
    const { scale, coordinate, ...appearance } = option;
    assertGuideOptions(statedAbout(appearance, said => said.grid?.[direction]), config, `${direction} grid`, "editGrid");
    return [];
  });
}

export function resolveFacadeGuidePlan(program, guides, target, explicitGuides = guides) {
  if (guides === false) return undefined;
  const layer = findLayer(program, target);
  if (layer === undefined) throw new Error(`Unknown facade guide target "${target}".`);
  const resolved = resolveGuideOptions(program, guides, [layer]);
  const axisDirections = Object.entries(resolved.axes ?? {}).filter(([key]) => key !== "coordinate");
  const scopedAxes = resolved.axes === undefined || axisDirections.length > 0 && axisDirections.every(
    ([, value]) => value === false
  )
    ? undefined
    : scopeFacadeAxes(program, layer, resolved.axes);
  const axes = scopedAxes;
  const scopedGrid = resolved.grid === undefined || Object.values(resolved.grid).every(
    value => value === false
  )
    ? undefined
    : scopeGrid(program, layer, resolved.grid);
  const grid = scopedGrid;
  // Where a legend stands asks for none when the plot has nothing a legend explains.
  const legend = resolved.legend === undefined || placesOnly(resolved.legend) && !hasInferableLegend(program, [layer]) ? undefined
    : { ...resolved.legend, target };
  if (resolved.legend?.target !== undefined && resolved.legend.target !== target) {
    guideConflict("legend target does not belong to this facade");
  }
  if (axes === undefined && grid === undefined && legend === undefined) return undefined;
  const legendPlan = legend === undefined ? undefined
    : planFacadeLegend(program, layer, legend, explicitGuides.legend ?? {});
  const steps = [
    ...(axes === undefined ? [] : planFacadeAxes(program, layer, axes, explicitGuides.axes)),
    ...(grid === undefined ? [] : planGrid(program, grid, isPlainObject(explicitGuides.grid) ? explicitGuides.grid : undefined))
  ];
  const hasExisting = [program.guideConfigs.axis, program.guideConfigs.grid, program.guideConfigs.legend,
    program.semanticSpec.guides.axis, program.semanticSpec.guides.grid, program.semanticSpec.guides.legend]
    .some(config => Object.keys(config ?? {}).length > 0);
  const unambiguousAxes = axes?.coordinate.type !== "parallel" ||
    program.semanticSpec.layers.filter(candidate =>
      candidate.coordinate === layer.coordinate && candidate.encoding?.parallel !== undefined
    ).length === 1;
  return { axes, grid, legendPlan, steps, grouped: !hasExisting && unambiguousAxes };
}

// A step may name the plainer forms of the guide it adds: the first that the
// layout holds is drawn, and the refusal of the full form stands when none is.
function fulfillStep(program, step) {
  try {
    return program[step.op](step.args);
  } catch (error) {
    for (const args of step.otherwise ?? []) {
      try { return program[step.op](args); } catch { /* The next form may fit. */ }
    }
    throw error;
  }
}

export function fulfillFacadeGuides(program, guides, target, explicitGuides = guides) {
  const plan = resolveFacadeGuidePlan(program, guides, target, explicitGuides);
  if (plan === undefined) return program;
  const { axes, grid, legendPlan, steps, grouped } = plan;
  if (grouped) {
    return program.createGuides({ axes: axes ?? false, grid: grid ?? false, legend: legendPlan?.args ?? false });
  }
  let next = program;
  for (const step of steps) next = fulfillStep(next, step);
  // The legend is laid out as createLegend lays it out, wherever the request
  // that brings it runs: inside a create action's layout or after an appended
  // encoding, whose own layout is already settled.
  if (legendPlan !== undefined) {
    next = withGuideLayoutTransaction(next, candidate => createLegendFromPlan(candidate, legendPlan, legendPlan.args ?? {}));
  }
  return next;
}

// The legend a field encoding appended to a plot brings is the legend the plot
// would have been created with. A channel with a legend of its own gets it;
// a categorical channel added beside the plot's categorical legend is said
// again together with the channels that legend explains, so one field shown
// by colour and shape is one legend, and two fields are two, as at creation.
// A gradient plot's `guides.legend` configures its own density legend, not
// the legend of a field: a hue appended to it takes the default legend.
const OWN_LEGEND_ACTIONS = Object.freeze(new Set(["createGradientPlot"]));

const PLACEMENT = Object.freeze(["position", "at", "align", "offset", "alongOffset"]);
const placementOf = options => Object.fromEntries(PLACEMENT
  .filter(key => options[key] !== undefined).map(key => [key, options[key]]));
// How a legend's blocks are laid out says no more than where it stands.
const LAYOUT = Object.freeze([...PLACEMENT, "layout", "direction", "columns", "titlePosition", "itemGap", "rowPadding", "titlePadding"]);
/** Legend options that say only where a legend stands and how it is laid out. */
export const placesOnly = legend => isPlainObject(legend) && Object.keys(legend).length > 0 &&
  Object.keys(legend).every(key => LAYOUT.includes(key));

export function followEncodingLegend(program, target, channel, legend = {}, creator) {
  const said = OWN_LEGEND_ACTIONS.has(creator) || !isPlainObject(legend) ? {} : legend;
  const placed = Object.keys(placementOf(said)).length > 0;
  const placement = placed ? {} : sharedLegendPlacement(program, target);
  // There, else where a legend of its own would stand.
  const attempts = Object.keys(placement).length === 0 ? [said] : [{ ...placement, ...said }, said];
  for (const options of attempts) {
    const followed = followWith(program, target, channel, options);
    if (followed !== program) return followed;
  }
  return program;
}

function followWith(program, target, channel, options) {
  try {
    return fulfillFacadeGuides(program, { axes: false, grid: false, legend: { ...options, channels: [channel] } }, target);
  } catch (error) {
    // A strict Canvas has no room for the legend: the encoding is refused as
    // the plot revision that says the same is (editPlot({ color })).
    if (strictRoomRefusal(program, error)) throw error;
    const layer = findLayer(program, target);
    const shown = Object.entries(program.guideConfigs.legend ?? {})
      .filter(([kind, config]) => CATEGORICAL_LEGEND_KINDS.includes(kind) && config?.target === target)
      .flatMap(([kind, config]) => legendBlockChannels(kind, config));
    if (shown.includes(channel) || shown.length === 0 && options.position === undefined && options.at === undefined) return program;
    const channels = [...new Set([...shown, channel])].filter(name => layer?.encoding?.[name]?.scale !== undefined);
    try {
      return program.createLegend({ ...placementOf(options), target, channels });
    } catch (error) {
      if (strictRoomRefusal(program, error)) throw error;
      // No legend of this mark fits here (another plot's holds the slot): the
      // encoding stands without one.
      return program;
    }
  }
}
