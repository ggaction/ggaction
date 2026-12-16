import { hasAction } from "../../core/programActions.js";
import { assertAxisFrame } from "./axes/frame.js";
import { previewAxesFrame } from "./axes/axes.js";
import { action, closedAction } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateOptionObject } from "../../core/validation.js";
import {
  hasInferableLegend,
  resolveAutomaticGridOptions,
  resolveGuideApplicability
} from "./applicability.js";
import { cartesianAxisOwners } from "../../selectors/axes.js";
import { LEGEND_CHANNELS } from "../../core/vocabulary.js";
import { findDataset } from "../../selectors/datasets.js";
import { findUpstreamTransform } from
  "../../materialization/dataProvenance.js";
import { sampleNumericRange } from "../../grammar/numeric.js";
import { automaticLegendOptions } from "./legends/automatic.js";
import { guideKindsRemovedBy } from "./removedKinds.js";
import { legendTargets } from "../../materialization/legendTargets.js";
import { owningPlotRecord } from "../charts/plotRecord.js";
import { drawsGridUnasked } from "../charts/gridDefaults.js";

const OPTIONS = Object.freeze(["axes", "grid", "legend"]);

function validateGuideOption(value, label) {
  if (value !== undefined && value !== false && !isPlainObject(value)) {
    throw new TypeError(`${label} must be false or a plain object.`);
  }
}

function validateOptions(args) {
  validateOptionObject(args, OPTIONS, "createGuides");
  validateGuideOption(args.axes, "createGuides axes");
  validateGuideOption(args.grid, "createGuides grid");
  validateGuideOption(args.legend, "createGuides legend");
}

function inferAxesOptions(program, applicability, layers) {
  const horizontalInterval = layers.some(layer =>
    program.markConfigs[layer.id]?.boxPlot?.orientation === "horizontal" ||
    layer.mark?.type === "rule" &&
    layer.encoding?.x?.fieldType === "quantitative" &&
    layer.encoding?.x2?.fieldType === "quantitative" &&
    ["nominal", "ordinal", "temporal"].includes(layer.encoding?.y?.fieldType)
  );
  const inferred = horizontalInterval
    ? { x: { ticksAndLabels: { count: 7 } } }
    : {};
  const directions = applicability.axes.directions;
  for (const channel of ["x", "y"]) {
    if (!directions[channel] && layers.some(layer => layer.encoding?.[channel] !== undefined)) {
      inferred[channel] = false;
    }
  }
  const hasStoredY = layers.some(
    layer => layer.encoding?.y !== undefined
  );
  if (!directions.y && hasStoredY) inferred.y = false;
  const horizonLayers = layers.filter(layer =>
    findUpstreamTransform(
      program,
      findDataset(program, layer.data),
      "horizon"
    ) !== undefined
  );
  if (horizonLayers.length === 1 && directions.x && !directions.y) {
    const scaleId = horizonLayers[0].encoding?.x?.scale;
    const domain = program.resolvedScales?.[scaleId]?.domain;
    if (
      Array.isArray(domain) &&
      domain.length === 2 &&
      domain.every(Number.isFinite) &&
      domain[0] !== domain[1]
    ) {
      const low = Math.min(...domain);
      const high = Math.max(...domain);
      inferred.x = {
        ...(inferred.x ?? {}),
        ticksAndLabels: {
          values: sampleNumericRange(low, high, 6, "Horizon axis domain")
        }
      };
    }
  }
  return inferred;
}

function selectOption(explicit, applicable) {
  if (explicit === false) return undefined;
  if (explicit !== undefined) return explicit;
  return applicable ? {} : undefined;
}

function mergeInferredOptions(inferred, explicit) {
  if (!isPlainObject(inferred) || !isPlainObject(explicit)) return explicit;
  const merged = { ...inferred };
  for (const [key, value] of Object.entries(explicit)) {
    merged[key] = isPlainObject(value) && isPlainObject(inferred[key])
      ? mergeInferredOptions(inferred[key], value)
      : value;
  }
  if (Object.hasOwn(explicit, "count")) delete merged.values;
  if (Object.hasOwn(explicit, "values")) delete merged.count;
  return merged;
}

function hasStoredGuideCollection(program, collection) {
  return [
    program.semanticSpec.guides?.[collection],
    program.guideConfigs?.[collection]
  ].some(value => value !== undefined && Object.keys(value).length > 0);
}

function hasStoredGuide(program, collection, key) {
  return program.semanticSpec.guides?.[collection]?.[key] !== undefined ||
    program.guideConfigs?.[collection]?.[key] !== undefined;
}

// What a branch createGuides infers (omitted) asks for is each applicable
// guide the chart does not show: an axis per channel, a grid per direction, a
// legend per mark. A guide the chart shows is kept as it is, and one that is
// not there is drawn, whether it was never made or removed since; a legend
// removed with `suppress: true` stays removed. Every kind of guide follows
// the same rule. `undefined` when nothing is missing.
function missingAxes(program, axes, applicability) {
  if (axes === undefined || !hasStoredGuideCollection(program, "axis")) return axes;
  const reduced = { ...axes };
  let missing = false;
  const select = (channel, shown) => {
    if (axes[channel] === false || !applicability.axes.directions[channel]) return;
    if (shown) reduced[channel] = false;
    else { reduced[channel] = axes[channel] ?? {}; missing = true; }
  };
  if (applicability.axes.cartesian) {
    const owners = cartesianAxisOwners(program);
    for (const channel of ["x", "y"]) {
      select(channel, owners.some(owner => owner.channel === channel &&
        (owner.semantic !== undefined || owner.config !== undefined)));
    }
  } else if (applicability.axes.polar) {
    for (const channel of ["theta", "radius"]) select(channel, hasStoredGuide(program, "axis", channel));
  } else if (applicability.axes.parallel && !hasStoredGuide(program, "axis", "parallel")) {
    missing = true;
  }
  return missing ? reduced : undefined;
}

function missingGrid(program, grid) {
  if (grid === undefined || !hasStoredGuideCollection(program, "grid")) return grid;
  const reduced = { ...grid };
  let missing = false;
  for (const [direction, option] of Object.entries(grid)) {
    if (option === undefined || option === false) continue;
    if (hasStoredGuide(program, "grid", direction)) reduced[direction] = false;
    else missing = true;
  }
  return missing ? reduced : undefined;
}

// A mark lacks its legend when no legend is drawn for it and one of its
// legend channels reads a scale no legend shows: two marks coloured by one
// scale share the legend the first of them drew.
function missingLegendTargets(program, layers) {
  const configs = [
    ...Object.values(program.guideConfigs.legend ?? {}),
    ...Object.values(program.semanticSpec.guides?.legend ?? {})
  ].filter(Boolean);
  const targets = new Set(configs.map(config => config.target).filter(Boolean));
  const scales = new Set(configs.flatMap(config => config.scales ?? (config.scale === undefined ? [] : [config.scale])));
  return layers.filter(layer => !targets.has(layer.id) && hasInferableLegend(program, [layer]) &&
    LEGEND_CHANNELS.some(channel => layer.encoding?.[channel]?.scale !== undefined &&
      !scales.has(layer.encoding[channel].scale)));
}

// An inferred grid restores what each plot's own request draws: a plot whose
// create action draws no grid unless asked (a strip, a rug) adds none, unless
// its request asked for one.
function griddedLayers(program, layers) {
  return layers.filter(layer => {
    const plot = owningPlotRecord(program, layer.id);
    if (plot === undefined || drawsGridUnasked(plot.record.action)) return true;
    const asked = plot.record.options?.guides;
    // A direction recorded as taken away (`false`) asks for nothing.
    if (Object.keys(plot.record.askedGrid ?? {}).length > 0) return true;
    return isPlainObject(asked) && (isPlainObject(asked.grid)
      ? Object.values(asked.grid).some(value => value !== undefined && value !== false)
      : asked.grid !== undefined && asked.grid !== false);
  });
}

export function resolveGuideOptions(program, args = {}, layers = program.semanticSpec.layers) {
  validateOptions(args);
  const applicability = resolveGuideApplicability(program, layers);
  const gridded = args.grid === undefined ? griddedLayers(program, layers) : layers;
  const hasAxes = applicability.axes.cartesian || applicability.axes.polar ||
    applicability.axes.parallel;
  const inferredAxes = applicability.axes.cartesian
    ? inferAxesOptions(program, applicability, layers)
    : {};
  const axes = args.axes === undefined && applicability.axes.cartesian
    ? inferredAxes
    : args.axes !== undefined && args.axes !== false && hasAxes
      ? mergeInferredOptions(inferredAxes, args.axes)
      : selectOption(args.axes, hasAxes);
  const grid = args.grid === undefined &&
      (applicability.grid.cartesian || applicability.grid.polar)
    ? gridded.length === 0 ? undefined : resolveAutomaticGridOptions(program, gridded)
    : selectOption(
        args.grid,
        applicability.grid.cartesian || applicability.grid.polar
      );
  const legend = automaticLegendOptions(program, selectOption(
    args.legend,
    applicability.legend
  ), layers);
  return { axes, grid, legend };
}

const createGuides = /* @__PURE__ */ action(
  {
    op: "createGuides",
    description: "Create applicable axes, grid, and legend.",
    scope: "any"
  },
  function (args = {}) {
    if (this.compositionSpec?.facet) {
      validateOptions(args);
      if (Object.keys(args).length === 0) {
        const { axes, grid, legend } = resolveGuideOptions(this, args);
        const applicability = resolveGuideApplicability(this, this.semanticSpec.layers);
        const selected = [axes, grid, legend].some(options => options !== undefined);
        if (selected && missingAxes(this, axes, applicability) === undefined && missingGrid(this, grid) === undefined &&
          (legend === undefined || hasStoredGuideCollection(this, "legend") &&
            missingLegendTargets(this, this.semanticSpec.layers).length === 0)) return this;
      }
      return this.editFacetSource({ action: { method: "createGuides", options: args } });
    }
    this._assertUnitProgram("createGuides");
    const { axes, grid, legend } = resolveGuideOptions(this, args);
    if (axes === undefined && grid === undefined && legend === undefined) {
      if (this.semanticSpec.layers.length > 0 &&
          OPTIONS.some(key => args[key] === undefined)) return this;
      throw new Error("createGuides requires at least one selected guide.");
    }

    const applicability = resolveGuideApplicability(this, this.semanticSpec.layers);
    const axesRequest = args.axes === undefined ? missingAxes(this, axes, applicability) : axes;
    const gridRequest = args.grid === undefined ? missingGrid(this, grid) : grid;
    if (axesRequest !== undefined) assertAxisFrame(previewAxesFrame(this, axesRequest));
    let next = this;
    if (axesRequest !== undefined) next = next.createAxes(axesRequest);
    if (gridRequest !== undefined) next = next.createGrid(gridRequest);
    if (legend === undefined) return next;
    if (args.legend !== undefined || !hasStoredGuideCollection(this, "legend")) return next.createLegend(legend);
    for (const layer of next.semanticSpec.layers) {
      if (missingLegendTargets(next, [layer]).length === 0) continue;
      const options = automaticLegendOptions(next, { target: layer.id }, [layer]);
      if (options === undefined) continue;
      try {
        next = next.createLegend(options);
      } catch {
        // No legend of this mark fits beside the ones shown (another mark's
        // holds its slot): the chart keeps the legends it has.
      }
    }
    return next;
  }
);

export function registerGuideCollectionActions(ProgramClass) {
  ProgramClass.prototype.createGuides = createGuides;
}

// The removal each guide kind already has, run for every kind the chart
// shows: what is not there is passed over, so the call reads the same
// whatever guides an earlier step made or took away. Each kind's own removal
// records its decision, so a guide taken away this way stays away through
// later rebuilds exactly as one taken away by its own removal does.
const AXIS_REMOVALS = Object.freeze(["removeXAxis", "removeYAxis", "removeThetaAxis", "removeRadialAxis", "removeParallelAxes"]);
const GUIDE_REMOVALS = Object.freeze({ axes: AXIS_REMOVALS, grid: Object.freeze(["removeGrid"]), legend: Object.freeze(["removeLegend"]) });

function isAbsence(error) {
  const details = getErrorDetails(error);
  return details?.code === "missing-resource" && details.resourceId === undefined ||
    details?.reason === "missing-resource";
}

function removeEach(program, operations) {
  let next = program;
  for (const operation of operations) {
    if (!hasAction(next, operation)) continue;
    // Each mark's legend is its own: every one of them goes.
    const calls = operation === "removeLegend" ? legendTargets(next).map(target => ({ target })) : [{}];
    for (const args of calls) {
      try { next = next[operation](args); } catch (error) { if (!isAbsence(error)) throw error; }
    }
  }
  return next;
}

const removeAxes = /* @__PURE__ */ closedAction(
  { op: "removeAxes", description: "Remove every axis the chart shows; returns the program unchanged when it shows none." },
  [],
  function () {
    return removeEach(this, AXIS_REMOVALS);
  }
);

const removeGuides = /* @__PURE__ */ closedAction(
  { op: "removeGuides", description: "Remove the chart's axes, grid and legends; returns the program unchanged when none is there." },
  Object.keys(GUIDE_REMOVALS),
  function (args = {}) {
    for (const key of Object.keys(args)) {
      if (typeof args[key] !== "boolean") {
        throw annotateError(new TypeError(`removeGuides ${key} must be true or false.`), { code: "invalid-value", optionPath: key });
      }
    }
    return removeEach(this, [...guideKindsRemovedBy("removeGuides", args)].flatMap(key => GUIDE_REMOVALS[key]));
  }
);

export function registerGuideRemovalActions(ProgramClass) {
  ProgramClass.prototype.removeAxes = removeAxes;
  ProgramClass.prototype.removeGuides = removeGuides;
}
