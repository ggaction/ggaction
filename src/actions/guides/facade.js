import { findCoordinate } from "../../selectors/coordinates.js";
import { polarGuideNames } from "./polar/resolve.js";
import { polarGridOperations, validatePolarGridOptions } from "./polar/grids.js";
import { isPlainObject } from "../../core/immutable.js";
import { findLayer } from "../../selectors/layers.js";
import { resolveGuideOptions } from "./guides.js";
import { resolveGridOptions } from "./grids/grid.js";
import { gridNames, validateGridCreateArgs } from "./grids/resolve.js";
import { scopeFacadeAxes, planFacadeAxes } from "./facadeAxes.js";
import { assertGuideOptions, guideConflict, resolveStoredGuideCoordinate } from "./reuse.js";
import { planFacadeLegend } from "./facadeLegend.js";
import { createLegendFromPlan } from "./legends/categorical/actions.js";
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

function planGrid(program, args) {
  return Object.entries(args).flatMap(([direction, option]) => {
    if (option === false) return [];
    const { channel, create } = facadeGridNames(direction);
    const guide = program.semanticSpec.guides.grid?.[direction];
    const config = program.guideConfigs.grid?.[direction];
    if (guide === undefined && config === undefined) return [{ op: create, args: option }];
    if (guide?.scale !== option.scale || config === undefined || config.scale !== option.scale ||
      config.coordinate !== undefined && config.coordinate !== option.coordinate ||
      resolveStoredGuideCoordinate(program, guide, channel) !== option.coordinate) {
      guideConflict(`${direction} grid uses a different coordinate or scale`);
    }
    const { scale, coordinate, ...appearance } = option;
    assertGuideOptions(appearance, config, `${direction} grid`);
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
  const legend = resolved.legend === undefined ? undefined : { ...resolved.legend, target };
  if (resolved.legend?.target !== undefined && resolved.legend.target !== target) {
    guideConflict("legend target does not belong to this facade");
  }
  if (axes === undefined && grid === undefined && legend === undefined) return undefined;
  const legendPlan = legend === undefined ? undefined
    : planFacadeLegend(program, layer, legend, explicitGuides.legend ?? {});
  const steps = [
    ...(axes === undefined ? [] : planFacadeAxes(program, layer, axes, explicitGuides.axes)),
    ...(grid === undefined ? [] : planGrid(program, grid))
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

export function fulfillFacadeGuides(program, guides, target, explicitGuides = guides) {
  const plan = resolveFacadeGuidePlan(program, guides, target, explicitGuides);
  if (plan === undefined) return program;
  const { axes, grid, legendPlan, steps, grouped } = plan;
  if (grouped) {
    return program.createGuides({ axes: axes ?? false, grid: grid ?? false, legend: legendPlan?.args ?? false });
  }
  let next = program;
  for (const step of steps) next = next[step.op](step.args);
  if (legendPlan !== undefined) next = createLegendFromPlan(next, legendPlan, legendPlan.args ?? {});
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

// The new block joins the mark's legends where the author placed them: at a
// group's `at`, or on the edge (and alignment) every block of the mark shares.
function sharedLegendPlacement(program, target) {
  const at = program.guideConfigs.legendGroups?.[target]?.placement?.at;
  if (at !== undefined) return { at };
  const blocks = Object.values(program.guideConfigs.legend ?? {}).filter(config => config?.target === target);
  const position = [...new Set(blocks.map(config => config.position ?? "right"))];
  if (position.length !== 1 || position[0] === "right") return {};
  const align = [...new Set(blocks.map(config => config.align ?? "center"))];
  return { position: position[0], ...(align.length === 1 && align[0] !== "center" ? { align: align[0] } : {}) };
}

export function followEncodingLegend(program, target, channel, legend = {}, creator) {
  const said = OWN_LEGEND_ACTIONS.has(creator) || !isPlainObject(legend) ? {} : legend;
  const placed = ["position", "at", "align", "offset", "alongOffset"].some(key => said[key] !== undefined);
  const placement = placed ? {} : sharedLegendPlacement(program, target);
  // Where the mark's legends stand, and where a legend of its own would
  // stand when that place cannot hold the new block.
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
  } catch {
    const layer = findLayer(program, target);
    const shown = Object.entries(program.guideConfigs.legend ?? {})
      .filter(([kind, config]) => CATEGORICAL_LEGEND_KINDS.includes(kind) && config?.target === target)
      .flatMap(([kind, config]) => legendBlockChannels(kind, config));
    const { position, at, align } = options;
    // Said again where the author placed the mark's legends, the new block
    // may stand on its own there.
    if (shown.includes(channel) || shown.length === 0 && position === undefined && at === undefined) return program;
    const channels = [...new Set([...shown, channel])].filter(name => layer?.encoding?.[name]?.scale !== undefined);
    try {
      return program.createLegend({ ...(at === undefined ? {} : { at }), ...(position === undefined ? {} : { position }),
        ...(align === undefined ? {} : { align }), target, channels });
    } catch {
      // No legend of this mark fits here (another plot's holds the slot): the
      // encoding stands without one.
      return program;
    }
  }
}
