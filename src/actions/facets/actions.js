import { hasAction } from "../../core/programActions.js";
import { hasPositionBinding, commonPositionBinding, uniquePositionBinding } from "../../core/encodingBindings.js";
import { hierarchyFacetSource } from "../../selectors/hierarchy.js";
import { adoptSelectionResources } from "../primitives/resourceState.js";
import { hasOuterFacetAxes, normalizeFacetAxes, validateFacetAxisPolicy } from "../../core/facetAxisPolicy.js";
import { DEFAULT_ACTION_METHODS } from "../../core/vocabulary.js";
import { axisGraphicIds } from "../../materialization/guides/resources.js";
import { isGuideSpaceError, shareSteps } from "../../materialization/guides/adoptedLayout.js";
import { withoutGuideLayoutPass } from "../../materialization/guides/layout.js";
import { facetLegendIntent } from "../../materialization/facetGuides/owner.js";
import { legendBlockChannels } from "../../grammar/legendBlocks.js";
import { cartesianAxisOwners, axisTargetArgs } from "../../selectors/axes.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { action, appendActionNodeAtPath, closedAction, getWrappedActionMetadata, registerRequestRecovery } from "../../core/action.js";
import { registerFacetDataRevision, reviseUnitData } from "../data/revise.js";
import { registerFacetParameterRevision, reviseUnitParameter } from "../parameters/edit.js";
import { applyMaterializationPlan } from "../../materialization/dependencies.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import { buildMaterializationPlan } from "../../materialization/planner.js";
import { freezeOwned, isPlainObject } from "../../core/immutable.js";
import { annotateError, getErrorDetails, noChange, nothingStated, nothingThere, unresolvedResource } from "../../core/diagnostics.js";
import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { validateUserId } from "../../core/identifiers.js";
import {
  validateNonEmptyString,
  validateNonNegativeFinite,
  validateOptionObject,
  validatePositiveFinite
} from "../../core/validation.js";
import {
  observedPartitionValues,
  resolveFacetDefinition,
  resolveFacetGridDefinition
} from "../../grammar/facets/index.js";
import { collectFacetScaleBindings, resolveFacetFamily, planFacetDependencies } from
  "../../grammar/facets/dependencies.js";
import {
  FACET_SCALE_CHANNELS,
  normalizeFacetScalePolicies
} from "../../grammar/facets/scales.js";
import { resolveFacetLayout } from "../../layout/facets.js";
import { compositionChildDescriptor } from
  "../../materialization/composition.js";
import { deriveFacetChildren } from "./derive.js";
import { resolveFacetChildrenScales } from "./derive.js";
import { replayDerivedData } from "./replay.js";
import { composeFacetGuides } from "./guides.js";
import { applyCompositionState } from "../composition/actions.js";
import { asComposedShare, composedSizeRequest, composedSizeShare, settleComposedSize,
  keepsItsPlot, plainCellShare, trackSteps, unitFigureSize, withComposedSizeRequest, withoutAdoptedLayout } from "../composition/canvas.js";
import { replayCompositionThemeState } from "../theme/composition.js";
import { findDataset, requireDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { ownedClosure, ownership } from "../../selectors/markOwners.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { normalizeDisplayLabelMap } from "../../grammar/displayLabels.js";
import { resolveRotation } from "../../grammar/rotation.js";
import { normalizeFacetHeaderTitle } from "../../grammar/facetHeaders.js";
import {
  createDefaultFacetHeaders,
  normalizeFacetHeadersConfig,
  resolveFacetHeaderConfig,
  headerSpaceLacksWidth
} from "../../materialization/facetHeaders.js";

const FACET_OPTIONS = Object.freeze([
  "id", "field", "data", "values", "columns", "gap", "spacing", "topLane", "align", "padding", "scales",
  "guides", "headers"
]);
const FACET_GRID_OPTIONS = Object.freeze([
  "id", "data", "rows", "columns", "combinations", "gap", "spacing", "topLane", "align",
  "padding", "scales", "guides", "headers"
]);
const REPEAT_OPTIONS = Object.freeze([
  "id", "target", "channel", "fields", "columns", "gap", "spacing", "topLane", "align",
  "padding", "scales", "guides", "headers"
]);
const SOURCE_ACTION_NAMES = new Set(DEFAULT_ACTION_METHODS);

const SOURCE_EDIT_OPTIONS = Object.freeze(["program", "action"]);
const GUIDE_OPTIONS = Object.freeze(["axes", "legend"]);
const HEADER_OPTIONS = Object.freeze([
  "fontSize", "fontFamily", "fontWeight", "color", "offset", "role",
  "labelMap", "side", "align", "rotation", "title", "anchor"
]);
const HEADER_STYLE_OPTIONS = Object.freeze([
  "fontSize", "fontFamily", "fontWeight", "color", "offset", "align", "rotation", "anchor"
]);

function normalizeGuides(guides, allowStored = false) {
  if (guides === undefined) return { axes: "each", legend: false };
  validateOptionObject(guides, GUIDE_OPTIONS, "facet.guides");
  const axes = normalizeFacetAxes(guides.axes);
  const legend = guides.legend ?? false;
  if (legend !== false && legend !== "shared" && !isPlainObject(legend)) {
    throw new Error('facet guides.legend must be false, "shared", or legend options.');
  }
  if (!allowStored && isPlainObject(legend) && Object.hasOwn(legend, "type")) {
    throw new Error("Facet legend options do not accept internal type tags.");
  }
  return { axes, legend };
}

function requireFacetProgram(program, operation) {
  program._assertCompositionProgram(operation);
  if (program.compositionSpec.type !== "facet") {
    throw new Error(`${operation} requires a facet composition.`);
  }
}

function usedFacetScalePolicies(program, policies) {
  const used = new Set(
    collectFacetScaleBindings(program.semanticSpec).map(binding => binding.policyKey)
  );
  return Object.fromEntries(
    FACET_SCALE_CHANNELS.flatMap(channel =>
      used.has(channel) && policies[channel] !== undefined ? [[channel, policies[channel]]] : []
    )
  );
}

export function facetUnitTemplate(program, sourceAction = false) {
  const seedId = program.compositionSpec.children.find(id =>
    program.children[id]?.semanticSpec.layers.length > 0
  ) ?? program.compositionSpec.children[0];
  const seed = program.children[seedId];
  if (seed === undefined) {
    throw new Error(`Facet "${program.compositionSpec.id}" requires a retained child.`);
  }
  const { facets: _facets, guides: _guides, ...unitConfigs } = program.materializationConfigs;
  const { legend: _parentLegend, ...sourceSemanticGuides } = program.semanticSpec.guides;
  const sourceGuides = { ...seed.materializationConfigs.guides,
    axis: _guides?.axis ?? seed.guideConfigs.axis,
    grid: _guides?.grid ?? seed.guideConfigs.grid };
  if (sourceAction) delete unitConfigs.title;
  return new program.constructor({
    semanticSpec: sourceAction ? { ...program.semanticSpec, title: {},
      guides: { ...sourceSemanticGuides, ...(seed.semanticSpec.guides.legend === undefined ? {} : { legend: seed.semanticSpec.guides.legend }) } } : program.semanticSpec,
    graphicSpec: seed.graphicSpec,
    resolvedScales: program.resolvedScales,
    materializationConfigs: freezeOwned({
      ...unitConfigs,
      ...(seed.materializationConfigs.theme === undefined
        ? {}
        : { theme: seed.materializationConfigs.theme }),

      ...(sourceGuides === undefined ? {} : { guides: sourceGuides }),
      canvas: seed.materializationConfigs.canvas
    }),
    children: {},
    context: sourceAction ? unitContext(program.context) : program.context,
    trace: program.trace,
    actionStack: program.actionStack,
    actionSequence: program._actionSequence
  });
}

// A unit action applied to the template lays out the unit, whose guides the
// facet's own pending layout check does not cover.
function unitContext({ deferGuideLayoutValidation: _deferred, ...context }) {
  return context;
}

// A partition the author left to the data (every value the data had, in the
// order it had them) follows a revision of that data: a new value adds a cell
// and a value the data no longer has loses its own. Values the author chose
// stay as chosen. A facet whose cells were all in one row keeps one row.
function followsData(previous, values, field) {
  if (previous === undefined || !Array.isArray(values)) return false;
  const observed = observedPartitionValues(previous.semanticSpec, previous.compositionSpec.facet.data, field);
  return observed.length === values.length && observed.every((value, index) => value === values[index]);
}

function followedPartition(previous) {
  const current = previous.compositionSpec;
  const grid = current.facet.grid;
  const role = name => followsData(previous, grid[name].values, grid[name].field)
    ? { field: grid[name].field } : { field: grid[name].field, values: grid[name].values };
  return {
    ...(grid === undefined
      ? (followsData(previous, current.facet.values, current.facet.field) ? {} : { values: current.facet.values })
      : { rows: role("rows"), columns: role("columns") }),
    ...(grid === undefined && current.columns < current.children.length ? { columns: current.columns } : {})
  };
}

function partitionState(current, definition, partition) {
  const children = definition.cells.map(cell => cell.id);
  const facet = definition.grid === undefined
    ? { ...current.facet, values: definition.values }
    : { ...current.facet, values: definition.cells.map(cell => cell.value), grid: {
        ...definition.grid, cells: definition.cells.map(cell => ({
          id: cell.id, row: cell.row, column: cell.column,
          rowValue: cell.rowValue, columnValue: cell.columnValue, empty: cell.empty
        }))
      } };
  const columns = definition.grid?.columns.values.length ?? Math.min(partition.columns ?? children.length, children.length);
  return { ...current, children, columns, facet };
}

function rederiveFacet(program, { scales, guides }, previous) {
  const current = program.compositionSpec;
  const partition = previous === undefined || current.facet.repeat !== undefined ? undefined : followedPartition(previous);
  if (current.facet.repeat !== undefined) {
    const template = facetUnitTemplate(program);
    const definition = resolveRepeatDefinition(template, {
      id: current.id,
      ...current.facet.repeat
    });
    const derived = deriveRepeatChildren(
      template,
      definition,
      usedFacetScalePolicies(template, scales),
      true
    );
    return applyCompositionState(program, {
      children: derived.children,
      compositionSpec: {
        ...current,
        facet: { ...current.facet, scales, guides }
      }
    }, current.children);
  }
  const definition = current.facet.grid === undefined
    ? resolveFacetDefinition(hierarchyFacetSource(program), {
        id: current.id,
        data: current.facet.data,
        field: current.facet.field,
        ...(partition === undefined ? { values: current.facet.values } : partition.values === undefined ? {} : { values: partition.values })
      })
    : resolveFacetGridDefinition(hierarchyFacetSource(program), {
        id: current.id,
        data: current.facet.data,
        rows: partition?.rows ?? current.facet.grid.rows,
        columns: partition?.columns ?? current.facet.grid.columns,
        combinations: current.facet.grid.combinations
      });
  const request = usedFacetScalePolicies(program, scales);
  const normalized = normalizeFacetScalePolicies(program.semanticSpec, request);
  const template = facetUnitTemplate(program);
  const derived = deriveFacetChildren(template, definition, {
    closeInheritedAction: true,
    stripTitle: true,
    scales: request
  });
  const partitioned = partition === undefined ? current : partitionState(current, definition, partition);
  const compositionSpec = {
    ...partitioned,
    facet: {
      ...partitioned.facet,
      scales: normalized.channels,
      guides
    }
  };
  let parent = program._withoutMaterializationConfig(["guides", "legend"]);
  for (const [kind, config] of Object.entries(template.guideConfigs.legend ?? {})) {
    parent = parent._withLegendConfig(kind, config);
  }
  return applyCompositionState(parent, {
    children: derived.children,
    compositionSpec
  }, compositionSpec.children);
}

function resolveEditedFacetHeaders(currentHeaders, args, grid, operation = "editFacetHeaders") {
  validateOptionObject(args, HEADER_OPTIONS, operation, {
    allowEmpty: false,
    emptyMessage: `${operation} requires at least one change.`
  });
  const role = args.role ?? "all";
  if (!["all", "row", "column"].includes(role)) {
    throw new Error(`Unknown facet header role "${role}".`);
  }
  if (role === "all" && Object.hasOwn(args, "side")) {
    throw new Error(`${operation} side requires an explicit row or column role.`);
  }
  if (role === "all" && Object.hasOwn(args, "title")) {
    throw new Error(`${operation} title requires an explicit row or column role.`);
  }
  if (role === "row" && grid === undefined) {
    throw new Error(`${operation} row role requires a row-column facet grid.`);
  }
  if (Object.hasOwn(args, "side")) {
    const sides = role === "row" ? ["left", "right"]
      : grid === undefined
        ? ["top", "bottom", "left", "right"] : ["top", "bottom"];
    if (!sides.includes(args.side)) {
      throw new Error(`${operation} ${role} side must be ${sides.join(" or ")}.`);
    }
  }
  if (Object.hasOwn(args, "align") &&
      !["start", "center", "end"].includes(args.align)) {
    throw new Error(`${operation} align must be start, center, or end.`);
  }
  if (role === "all" && Object.keys(args).every(key => key === "role")) {
    throw nothingStated(new Error(`${operation} requires at least one change.`));
  }
  const current = normalizeFacetHeadersConfig(currentHeaders);
  const owner = role === "all" ? "common" : role;
  const patch = { ...current[owner] };
  if (Object.hasOwn(args, "title")) {
    const title = normalizeFacetHeaderTitle(patch.title, args.title);
    if (title === undefined) delete patch.title;
    else patch.title = title;
  }
  for (const key of HEADER_STYLE_OPTIONS) {
    if (Object.hasOwn(args, key)) patch[key] = args[key];
  }
  // "auto" gives the offset back: the header stands where one never moved does.
  if (args.offset === "auto") {
    if (owner === "common") patch.offset = normalizeFacetHeadersConfig({}).common.offset;
    else delete patch.offset;
  }
  if (Object.hasOwn(args, "rotation")) {
    patch.rotation = resolveRotation(args.rotation, `${operation} ${role} rotation`);
  }
  if (Object.hasOwn(args, "side")) patch.side = args.side;
  if (Object.hasOwn(args, "labelMap")) {
    if (args.labelMap === "auto") delete patch.labelMap;
    else {
      patch.labelMap = normalizeDisplayLabelMap(
        args.labelMap,
        `${operation} ${role} labelMap`
      );
    }
  }
  const headers = {
    ...current,
    ...(role === "all" ? {} : { mode: "roles" }),
    [owner]: patch
  };
  for (const headerRole of ["all", "row", "column"]) {
    const resolved = resolveFacetHeaderConfig(headers, headerRole);
    validatePositiveFinite(resolved.fontSize, `Facet ${headerRole} header fontSize`);
    validateNonEmptyString(resolved.fontFamily, `Facet ${headerRole} header fontFamily`);
    validateNonEmptyString(resolved.color, `Facet ${headerRole} header color`);
    validateNonNegativeFinite(resolved.offset, `Facet ${headerRole} header offset`);
    if (resolved.rotation !== undefined && !Number.isFinite(resolved.rotation)) {
      throw new TypeError(`Facet ${headerRole} header rotation must resolve to finite radians.`);
    }
    if (!(
      (typeof resolved.fontWeight === "string" && resolved.fontWeight.length > 0) ||
      Number.isFinite(resolved.fontWeight)
    )) {
      throw new TypeError(
        `Facet ${headerRole} header fontWeight must be a non-empty string or number.`
      );
    }
    if (!["start", "center", "end"].includes(resolved.align)) {
      throw new Error(`Facet ${headerRole} header align must be start, center, or end.`);
    }
    if (resolved.labelMap !== undefined) {
      normalizeDisplayLabelMap(
        resolved.labelMap,
        `Facet ${headerRole} header labelMap`
      );
    }
  }
  return headers;
}

function initialFacetHeaders(value, grid) {
  let headers = createDefaultFacetHeaders();
  if (value === undefined) return headers;
  validateOptionObject(value, [...HEADER_STYLE_OPTIONS, "labelMap", "row", "column"], "facet.headers");
  const { row, column, ...common } = value;
  if (Object.keys(common).length > 0) headers = resolveEditedFacetHeaders(headers, common, grid, "facet.headers");
  for (const [role, patch] of [["row", row], ["column", column]]) {
    if (patch === undefined) continue;
    validateOptionObject(patch, HEADER_OPTIONS.filter(key => key !== "role"), `facet.headers.${role}`);
    headers = resolveEditedFacetHeaders(headers, { ...patch, role }, grid, `facet.headers.${role}`);
  }
  return headers;
}

function composeDerivedFacet(unit, args, { definition, derived, guides, scalePolicies, facet }) {
  // The unit's own grown size is not a size asked of the composition.
  const program = withComposedSizeRequest(unit, undefined);
  const retainedHeaders = program.materializationConfigs.facets?.[definition.id]?.headers;
  const headers = args.headers === undefined && retainedHeaders !== undefined
    ? normalizeFacetHeadersConfig(retainedHeaders)
    : initialFacetHeaders(args.headers, definition.grid);
  const preflight = resolveFacetLayout({
    spacing: args.spacing,
    topLane: args.topLane,
    plots: Object.entries(derived.children).map(([id, child]) => ({ id, ...resolveGraphicBounds(child) })),
    children: definition.cells.map(cell => ({
      ...compositionChildDescriptor(cell.id, derived.children[cell.id]), value: cell.value,
      ...(definition.grid === undefined ? {} : { row: cell.row, column: cell.column })
    })),
    columns: definition.grid?.columns.values.length ?? args.columns,
    gap: args.gap, align: args.align, padding: args.padding,
    sharedLegend: guides.legend === "shared"
  });
  const compositionSpec = {
    id: definition.id, type: "facet", children: definition.cells.map(cell => cell.id),
    columns: preflight.columns, gap: preflight.gap, align: preflight.align, padding: preflight.padding,
    // A stated spacing is kept as stated, the default included, as
    // editCompositionLayout keeps it, so a replay keeps what was said.
    ...(preflight.spacing !== undefined ? { spacing: preflight.spacing }
      : args.spacing === "canvas" ? { spacing: "canvas" } : {}),
    ...(preflight.topLane === undefined ? {} : { topLane: preflight.topLane }),
    facet: { data: definition.data, ...facet, scales: scalePolicies.channels, guides }
  };
  return applyCompositionState(
    program._withMaterializationConfig(["facets", definition.id], { headers }),
    { children: derived.children, compositionSpec }, compositionSpec.children
  );
}

const HEADER_WIDTH_STEPS = Object.freeze([1.25, 1.5, 2, 3, 4]);
const HEADER_PLOT_HEIGHT = 136;
const HEADER_HEIGHT_STEPS = Object.freeze([0, 48, 96, 192, 384]);

// Headers sit above each child plot, in the top margin of the unit. A unit
// whose margin was fitted to its own guides has no room left there: on the
// default layout the unit gains that room instead of rejecting the facet.
// The Canvas edits that give the unit more room, in the order they are tried;
// none on an exact layout.
function headerRoomAttempts(unit, headers) {
  const canvas = unit.materializationConfigs.canvas;
  const margin = canvas?.margin;
  const size = findCanvasGraphic(unit)?.properties;
  if (canvas?.layout === "strict" || !isPlainObject(margin) || !Number.isFinite(size?.height)) return [];
  const common = isPlainObject(headers) ? headers : {};
  const room = Math.ceil((Number.isFinite(common.offset) ? common.offset : 10) +
    1.5 * (Number.isFinite(common.fontSize) ? common.fontSize : 12));
  // The unit keeps a top margin only while its margins, its guides and a
  // readable plot fit its height, so the header room is asked for with more
  // height until they do.
  const explicit = canvas.size?.height === "explicit";
  const taller = (top, extra = 0) => ({ margin: { ...margin, top },
    ...(explicit ? { height: Math.max(size.height + top - margin.top, top + margin.bottom + HEADER_PLOT_HEIGHT) + extra } : {}) });
  const tops = [room, 2 * room, 4 * room].filter(candidate => candidate > margin.top);
  const heights = explicit ? HEADER_HEIGHT_STEPS : [0];
  // A header wider than its panel needs the panel wider, not taller.
  const widths = canvas.size?.width === "explicit" && canvas.plot === undefined && Number.isFinite(size.width)
    ? HEADER_WIDTH_STEPS.map(step => Math.ceil(size.width * step)) : [];
  return [...tops.flatMap(top => heights.map(extra => taller(top, extra))),
    ...widths.flatMap(width => [{ width }, ...tops.slice(0, 1).flatMap(top => heights.slice(0, 3).map(extra => ({ width, ...taller(top, extra) })))])];
}

// The same attempts in the same order, except that an attempt which only adds
// height is put off while the headers lack room sideways at its width (more
// height moves no header sideways, and each attempt composes the whole
// facet): it is tried after the others, so nothing is left untried.
function headerRoomTrials(unit, headers, error) {
  const lacking = new Map([[undefined, headerSpaceLacksWidth(error)]]);
  const putOff = [];
  return {
    failed(attempt, retried) {
      if (attempt.margin === undefined) lacking.set(attempt.width, headerSpaceLacksWidth(retried));
    },
    *[Symbol.iterator]() {
      for (const attempt of headerRoomAttempts(unit, headers)) {
        if (attempt.margin !== undefined && lacking.get(attempt.width) === true) putOff.push(attempt);
        else yield attempt;
      }
      yield* putOff;
    }
  };
}

function withHeaderRoom(unit, headers, compose) {
  try {
    return compose(unit);
  } catch (error) {
    if (getErrorDetails(error)?.reason !== "facet-header-space") throw error;
    const trials = headerRoomTrials(unit, headers, error);
    for (const attempt of trials) {
      try {
        return compose(unit.editCanvas(attempt));
      } catch (retried) {
        if (getErrorDetails(retried)?.reason !== "facet-header-space") throw error;
        trials.failed(attempt, retried);
      }
    }
    throw error;
  }
}

// A request appended to a facet (larger headers, a header lane, a title) that
// the cells' share of the figure cannot hold is not refused for lack of room:
// the cells gain the room, as a unit gains its header room when it is
// faceted, and the figure takes the closest size it can be drawn at. An exact
// layout keeps its refusal.
function recoverFacetRoom(entered, error, replay) {
  if (entered.compositionSpec?.type !== "facet" || getErrorDetails(error)?.reason !== "facet-header-space") return undefined;
  const headers = entered.materializationConfigs.facets?.[entered.compositionSpec.id]?.headers;
  const trials = headerRoomTrials(facetUnitTemplate(entered, true), headers?.common, error);
  for (const attempt of trials) {
    let roomier;
    try {
      roomier = asComposedShare(() => entered.editFacetSource({ action: { method: "editCanvas", options: attempt } }));
    } catch {
      continue;
    }
    try {
      return replay(roomier);
    } catch (retried) {
      if (getErrorDetails(retried)?.reason !== "facet-header-space") return undefined;
      trials.failed(attempt, retried);
    }
  }
  return undefined;
}
registerRequestRecovery(recoverFacetRoom);

// A request appended to a facet that draws something inside the plots (a
// shared legend moved into a corner) can need larger plots than the cells
// have. The refusal says by how much the plots fall short; the cells gain it,
// spread over the columns and rows that share it, as a unit gains it when it
// is faceted with that legend already there. An exact layout keeps its refusal.
function recoverFacetPlotRoom(entered, error, replay) {
  if (entered.compositionSpec?.type !== "facet" || !isGuideSpaceError(error)) return undefined;
  const count = Object.keys(entered.children).length;
  const columns = Math.max(1, Math.min(count, entered.compositionSpec.columns ?? count));
  const rows = Math.max(1, Math.ceil(count / columns));
  let current = entered, refusal = error;
  for (let pass = 0; pass < PLOT_ROOM_PASSES; pass += 1) {
    const shortfall = isGuideSpaceError(refusal) ? getErrorDetails(refusal).plotShortfall : undefined;
    const unit = facetUnitTemplate(current, true);
    const size = findCanvasGraphic(unit)?.properties, canvas = unit.materializationConfigs.canvas;
    // A strict layout and a plot of a stated size are exact: both keep the refusal.
    if (!(shortfall?.width > 0 || shortfall?.height > 0) || canvas?.layout === "strict" || canvas?.plot !== undefined ||
        !Number.isFinite(size?.width)) return undefined;
    const wider = Math.ceil(shortfall.width / columns), taller = Math.ceil(shortfall.height / rows);
    try {
      current = asComposedShare(() => current.editFacetSource({ action: { method: "editCanvas",
        options: { width: size.width + wider, height: size.height + taller } } }));
    } catch {
      return undefined;
    }
    try {
      return replay(current);
    } catch (retried) {
      refusal = retried;
    }
  }
  return undefined;
}
registerRequestRecovery(recoverFacetPlotRoom);

// A source replay (`editFacetSource`) faceting its revised unit again. The
// replay keeps the whole size the composition had; a new facet takes it from
// the chart it draws.
let replaying = 0;

function replayFacet(run) {
  replaying += 1;
  try {
    return run();
  } finally {
    replaying -= 1;
  }
}

// The chart's Canvas is the whole figure: the cells share it. An exact plot
// size states each cell instead, and the figure grows around the cells.
function keepFigure(unit, composed) {
  if (replaying > 0) return composed;
  return settleComposedSize(composed, unitFigureSize(unit), composed.editCanvas);
}

function cellTracks(count, columns, grid) {
  if (grid !== undefined) return { columns: grid.columns.values.length, rows: grid.rows.values.length };
  const across = Number.isInteger(columns) && columns > 0 ? Math.min(columns, count) : count;
  return { columns: across, rows: Math.ceil(count / across) };
}

// Before the cells are derived the unit takes its share of the whole figure,
// the gaps and padding set aside, so a facet is derived once at the size it
// is drawn. The room a facet adds beyond that (plot spacing, headers that
// need a lane, shared legends, titles) is settled afterwards by sharing the
// whole size again. A replay keeps the cells it has.
function sizedForCells(unit, args, tracks) {
  if (replaying > 0) return unit;
  const whole = unitFigureSize(unit);
  if (whole === undefined) return unit;
  let share;
  try {
    share = plainCellShare(whole, { width: tracks.columns, height: tracks.rows }, args.gap, args.padding);
  } catch {
    return unit;
  }
  const current = findCanvasGraphic(unit).properties;
  if (share === undefined) return unit;
  const steps = trackSteps({ width: tracks.columns, height: tracks.rows });
  if (Math.abs(share.width - current.width) < 0.5 && Math.abs(share.height - current.height) < 0.5) {
    // A unit already at its share is a share all the same: what it draws
    // later grows it as a view of the figure, not as a chart of its own.
    const config = unit.materializationConfigs.canvas;
    return config === undefined || config.plot !== undefined ? unit
      : unit._withCanvasConfig({ ...config, shared: shareSteps(steps) });
  }
  const modes = unit.materializationConfigs.canvas?.size;
  let sized;
  try {
    sized = asComposedShare(() => unit.editCanvas(share), steps);
  } catch {
    // A unit that cannot be drawn at its share is faceted at its own size;
    // the share-out after it finds the closest figure.
    return unit;
  }
  // So is one whose plot the share would leave smaller than it can be drawn in.
  if (!keepsItsPlot(sized)) return unit;
  // The share is not a size the author gave the unit: it keeps how its own
  // size was given.
  return modes === undefined ? sized : sized._withCanvasConfig({ ...sized.materializationConfigs.canvas, size: modes });
}

// A facet is composed from the unit at its share of the figure, or, when the
// share cannot hold what the facet adds (headers wider than a narrow cell, a
// legend taller than a short one), from the unit at its own size: the
// share-out that follows finds the closest figure the cells can be drawn at.
function composeAtShare(unit, sized, compose) {
  const forRoom = refusal => getErrorDetails(refusal)?.reason === "facet-header-space" || isGuideSpaceError(refusal);
  try {
    return compose(sized);
  } catch (error) {
    if (!forRoom(error)) throw error;
    let retried = error;
    if (sized !== unit) {
      try {
        return compose(unit);
      } catch (own) {
        // The unit's own size is one more try for room: what it was refused
        // for at its share is the answer unless it is refused for room again.
        if (!forRoom(own)) throw error;
        retried = own;
      }
    }
    return composeWithPlotRoom(unit, compose, retried);
  }
}

const PLOT_ROOM_PASSES = 4;

// What the facet draws inside each plot (a legend the author placed there)
// can need a larger plot than the unit has. The refusal says by how much, and
// the unit gains that much, the way a chart's own Canvas grows by the plot
// shortfall of what is drawn in it. An exact layout keeps the refusal.
function composeWithPlotRoom(unit, compose, refusal) {
  let current = unit, error = refusal;
  for (let pass = 0; pass < PLOT_ROOM_PASSES; pass += 1) {
    const shortfall = isGuideSpaceError(error) ? getErrorDetails(error).plotShortfall : undefined;
    const size = findCanvasGraphic(current)?.properties, canvas = current.materializationConfigs.canvas;
    if (!(shortfall?.width > 0 || shortfall?.height > 0) || canvas?.layout === "strict" || !Number.isFinite(size?.width)) break;
    let roomier;
    try {
      roomier = current.editCanvas({ ...(canvas.plot === undefined
        ? { width: size.width + Math.ceil(shortfall.width), height: size.height + Math.ceil(shortfall.height) }
        : { plot: { width: canvas.plot.width + Math.ceil(shortfall.width), height: canvas.plot.height + Math.ceil(shortfall.height) } }) });
    } catch {
      break;
    }
    // The room is not a size the author gave the unit: it keeps how its own size was given.
    current = canvas.size === undefined ? roomier : roomier._withCanvasConfig({ ...roomier.materializationConfigs.canvas, size: canvas.size });
    try {
      return compose(current);
    } catch (retried) {
      if (!isGuideSpaceError(retried)) break;
      error = retried;
    }
  }
  throw error;
}

function partitionFacetAction(op, description, definitionResolver) {
  return closedAction({ op, description }, op === "facet" ? FACET_OPTIONS : FACET_GRID_OPTIONS,
    function (args = {}) {
      const definition = definitionResolver(hierarchyFacetSource(this), args);
      const sized = sizedForCells(this, args, cellTracks(definition.cells.length, args.columns, definition.grid));
      return keepFigure(this, composeAtShare(this, sized, unit =>
        withHeaderRoom(unit, args.headers, room => partitionFacet.call(room, args, definitionResolver))));
    });
}

function partitionFacet(args, definitionResolver) {
      const guides = normalizeGuides(args.guides);
      const definition = definitionResolver(hierarchyFacetSource(this), args);
      validateFacetAxisPolicy(guides.axes, definition.family);
      const scalePolicies = normalizeFacetScalePolicies(this.semanticSpec, args.scales ?? {});
      const derived = deriveFacetChildren(this, definition, {
        closeInheritedAction: true, stripTitle: true, scales: args.scales ?? {}
      });
      const facet = definition.grid === undefined
        ? { field: definition.field, values: definition.values }
        : { values: definition.cells.map(cell => cell.value), grid: {
            ...definition.grid, cells: definition.cells.map(cell => ({
              id: cell.id, row: cell.row, column: cell.column,
              rowValue: cell.rowValue, columnValue: cell.columnValue, empty: cell.empty
            }))
          } };
      return composeDerivedFacet(this, args, { definition, derived, guides, scalePolicies, facet });
}

export const facet = /* @__PURE__ */ partitionFacetAction("facet",
  "Repeat one direct-source chart by field value.", resolveFacetDefinition);

function resolveRepeatDefinition(program, args) {
  if (!isPlainObject(args)) {
    throw new TypeError("repeatCharts options must be a plain object.");
  }
  const id = validateUserId(args.id ?? "repeat", "Repeat id");
  const parallelChannel = isPlainObject(args.channel);
  if (parallelChannel) {
    const keys = Object.keys(args.channel);
    if (keys.length !== 1 || keys[0] !== "parallelDimension" ||
        typeof args.channel.parallelDimension !== "string" ||
        args.channel.parallelDimension.length === 0) {
      throw new Error(
        "repeatCharts Parallel channel must contain exactly one non-empty parallelDimension."
      );
    }
  } else if (!["x", "y", "theta", "r"].includes(args.channel)) {
    throw new Error(
      'repeatCharts channel must be "x", "y", "theta", "r", or one parallelDimension.'
    );
  }
  if (!Array.isArray(args.fields) || args.fields.length === 0 ||
      args.fields.some(field => typeof field !== "string" || field.length === 0)) {
    throw new TypeError("repeatCharts fields must be a non-empty array of field names.");
  }
  if (new Set(args.fields).size !== args.fields.length) {
    throw new Error("repeatCharts fields must be unique.");
  }
  const family = resolveFacetFamily(program.semanticSpec).family;
  const semanticChannel = args.channel === "r" ? "radius" : args.channel;
  // A plot is repeated whole: a part it owns is not a mark of its own to repeat.
  const owners = ownership(program);
  const eligible = program.semanticSpec.layers.filter(layer => {
    if (owners.has(layer.id)) return false;
    if (parallelChannel) {
      const matches = (layer.encoding?.parallel?.dimensions ?? []).filter(
        dimension => dimension.field === args.channel.parallelDimension
      );
      return family === "parallel" && layer.mark?.type === "line" && matches.length === 1;
    }
    if (["x", "y"].includes(args.channel)) {
      return family === "cartesian" &&
        hasPositionBinding(layer, "x") &&
        hasPositionBinding(layer, "y") &&
        commonPositionBinding(layer, args.channel)?.field !== undefined &&
        ["point", "line", "area", "bar", "rule", "tick", "rect"].includes(layer.mark?.type);
    }
    const role = program.markConfigs[layer.id]?.compositionRole;
    if (family !== "polar" || ["pie", "radar"].includes(role)) return false;
    return ["point", "line", "arc"].includes(layer.mark?.type) &&
      commonPositionBinding(layer, semanticChannel)?.field !== undefined;
  });
  let target;
  if (args.target !== undefined) {
    target = validateUserId(args.target, "Repeat target");
    if (!eligible.some(layer => layer.id === target)) {
      throw new Error(
        `repeatCharts target "${target}" is not eligible for the requested field role.`
      );
    }
  } else if (eligible.length === 1) {
    target = eligible[0].id;
  } else {
    throw unresolvedResource(eligible.length === 0
      ? "repeatCharts requires one eligible complete mark for the requested field role."
      : "repeatCharts target is ambiguous; provide target.", eligible.map(layer => layer.id), { optionPath: "target" });
  }
  // A plot's own parts (a box's whiskers, a lollipop's stems) are repeated
  // with it: its editor rebuilds them in every cell.
  const parts = new Set(ownedClosure(program, target));
  // A label or a statistical reference attached to the mark follows it into
  // every cell; it is no part the plot is built of.
  const follows = layer => (layer.mark?.type === "text" && layer.source === target) ||
    program.markConfigs[layer.id]?.statisticalReference?.source === target;
  const unrelatedLayers = program.semanticSpec.layers.filter(layer =>
    layer.id !== target && !parts.has(layer.id) && layer.mark?.type !== "image" && !follows(layer));
  const built = program.semanticSpec.layers.filter(layer => layer.id !== target && parts.has(layer.id) && !follows(layer));
  if (unrelatedLayers.length > 0) {
    const others = unrelatedLayers.map(layer => layer.id);
    throw annotateError(new Error(`repeatCharts currently supports one direct mark only; "${target}" is repeated and ` +
      `${others.map(id => `"${id}"`).join(", ")} would be left out. removeMark({ target: "${others[0]}" }) leaves one mark to repeat.`),
    { code: "incompatible-resource", reason: "unsupported-request", resourceId: others[0], candidates: others, use: "removeMark", target: others[0] });
  }
  const config = program.markConfigs[target] ?? {};
  const composite = [
    "boxPlot", "gradientPlot", "violinPlot", "regressionPlot", "endpointPlot",
    "ecdfPlot", "raincloudPlot", "intervalPlot"
  ].find(key => config[key] !== undefined);
  // A plot built of several parts is repeated by its plot editor, which
  // re-derives its data and parts for each field.
  const viaPlot = composite !== undefined || built.length > 0;
  if (viaPlot && (parallelChannel || !["x", "y"].includes(args.channel) || !hasAction(program, "editPlot"))) {
    throw new Error(`repeatCharts does not replace the ${composite ?? "plot"} composite role.`);
  }
  const layer = findLayer(program, target);
  const dataset = findDataset(program, layer.data);
  // Lookup and computed transforms preserve the primary row grain and have
  // already materialized their fields.
  // Repeating an output field changes only the encoding, never either input table.
  if (!viaPlot && dataset?.transform?.length > 0 && !["lookup", "computed"].includes(dataset.transform[0].type)) {
    throw new Error("repeatCharts does not rewrite a derived dataset dependency.");
  }
  const encoding = parallelChannel
    ? layer.encoding.parallel
    : uniquePositionBinding(layer, semanticChannel);
  const dimensionIndex = parallelChannel
    ? encoding.dimensions.findIndex(
        dimension => dimension.field === args.channel.parallelDimension
      )
    : undefined;
  return {
    id,
    target,
    ...(viaPlot ? { viaPlot: true } : {}),
    channel: parallelChannel ? { ...args.channel } : args.channel,
    policyKey: parallelChannel ? "parallelDimensions" : args.channel,
    fields: [...args.fields],
    data: layer.data,
    encoding,
    ...(dimensionIndex === undefined ? {} : { dimensionIndex }),
    cells: args.fields.map((field, index) => ({
      id: `${id}-field-${index + 1}`,
      field,
      value: field
    }))
  };
}

function repeatEncodingArgs(definition, field) {
  const encoding = definition.encoding;
  return {
    target: definition.target,
    field,
    fieldType: encoding.fieldType,
    ...(encoding.temporalUnit === undefined ? {} : { temporalUnit: encoding.temporalUnit }),
    ...(encoding.aggregate === undefined ? {} : { aggregate: encoding.aggregate }),
    ...(encoding.bin === undefined ? {} : { bin: encoding.bin }),
    ...(encoding.stack === undefined ? {} : { stack: encoding.stack }),
    ...(encoding.weight === undefined ? {} : { weight: encoding.weight }),
    scale: { id: encoding.scale }
  };
}

function parallelRepeatDimensions(program, definition, field) {
  return definition.encoding.dimensions.map((dimension, index) => {
    const semanticScale = findSemanticScale(program, dimension.scale);
    if (semanticScale === undefined) {
      throw new Error(`repeatCharts Parallel dimension scale "${dimension.scale}" is missing.`);
    }
    const { id: _id, ...scale } = semanticScale;
    void _id;
    const replacement = index === definition.dimensionIndex;
    return {
      field: replacement ? field : dimension.field,
      fieldType: dimension.fieldType,
      title: replacement && dimension.title === dimension.field
        ? field
        : dimension.title,
      scale
    };
  });
}

function deriveRepeatedProgram(template, definition, field) {
  if (isPlainObject(definition.channel)) {
    return template.encodeParallelCoordinates({
      target: definition.target,
      coordinate: findLayer(template, definition.target).coordinate,
      dimensions: parallelRepeatDimensions(template, definition, field),
      ...(definition.encoding.key === undefined ? {} : { key: definition.encoding.key }),
      missing: definition.encoding.missing
    });
  }
  if (definition.viaPlot) return template.editPlot({ target: definition.target, [definition.channel]: field });
  const operation = {
    x: "encodeX",
    y: "encodeY",
    theta: "encodeTheta",
    r: "encodeR"
  }[definition.channel];
  const conditional = findLayer(template, definition.target).conditionals?.[definition.channel === "r" ? "radius" : definition.channel];
  if (conditional === undefined) return template[operation](repeatEncodingArgs(definition, field));
  const { target, ...value } = repeatEncodingArgs(definition, field);
  return template[operation]({ target, conditions: conditional.conditions.map(condition => ({ when: condition.when, value })), otherwise: value });
}

function deriveRepeatChildren(base, definition, scales, closeInheritedAction) {
  const template = base.semanticSpec.title.text === undefined
    ? base
    : base.removeTitle();
  const independentlyResolved = Object.fromEntries(definition.cells.map(cell => [
    cell.id,
    deriveRepeatedProgram(template, definition, cell.field)
  ]));
  return resolveFacetChildrenScales(
    template,
    definition.cells.map(cell => cell.id),
    independentlyResolved,
    scales,
    closeInheritedAction
  );
}

export const repeatCharts = /* @__PURE__ */ closedAction(
  {
    op: "repeatCharts",
    description: "Repeat one direct chart across an ordered field-role list."
  }, REPEAT_OPTIONS,
  function (args = {}) {
    const guides = normalizeGuides(args.guides);
    const definition = resolveRepeatDefinition(this, args);
    validateFacetAxisPolicy(guides.axes, resolveFacetFamily(this.semanticSpec).family, true);
    const sized = sizedForCells(this, args, cellTracks(definition.fields.length, args.columns));
    const requestedScales = {
      ...(args.scales ?? {}),
      [definition.policyKey]: args.scales?.[definition.policyKey] ?? "independent"
    };
    const scalePolicies = normalizeFacetScalePolicies(
      this.semanticSpec,
      requestedScales
    );
    return keepFigure(this, composeAtShare(this, sized, unit => composeDerivedFacet(unit, args, {
      definition, derived: deriveRepeatChildren(unit, definition, requestedScales, true), guides, scalePolicies,
      facet: { values: definition.fields,
        repeat: { target: definition.target, channel: definition.channel, fields: definition.fields } }
    })));
  }
);

export const facetGrid = /* @__PURE__ */ partitionFacetAction("facetGrid",
  "Repeat one direct-source Cartesian chart across a row and column field grid.", resolveFacetGridDefinition);

export const editFacetHeaders = /* @__PURE__ */ action(
  {
    op: "editFacetHeaders",
    description: "Edit parent-owned facet header appearance.",
    scope: "composition"
  },
  function (args = {}) {
    requireFacetProgram(this, "editFacetHeaders");
    const id = this.compositionSpec.id;
    const config = this.materializationConfigs.facets?.[id];
    if (!isPlainObject(config?.headers)) {
      throw new Error(`Facet "${id}" requires header configuration.`);
    }
    const headers = resolveEditedFacetHeaders(config.headers, args, this.compositionSpec.facet.grid);
    return this
      ._withMaterializationConfig(["facets", id], { ...config, headers })
      .materializeComposition();
  }
);

export const editFacetScales = /* @__PURE__ */ action(
  {
    op: "editFacetScales",
    description: "Edit facet scale-resolution policies and rederive every cell.",
    scope: "composition"
  },
  function (args = {}) {
    requireFacetProgram(this, "editFacetScales");
    validateOptionObject(args, FACET_SCALE_CHANNELS, "editFacetScales", {
      allowEmpty: false,
      emptyMessage: "editFacetScales requires at least one channel policy change."
    });
    for (const channel of Object.keys(args)) {
      if (!collectFacetScaleBindings(this.semanticSpec).some(
        binding => binding.policyKey === channel
      )) {
        throw new Error(
          `Facet scale channel "${channel}" is not used by an affected layer.`
        );
      }
    }
    const current = this.compositionSpec.facet;
    const scales = { ...current.scales, ...args };
    if (FACET_SCALE_CHANNELS.every(
      channel => scales[channel] === current.scales[channel]
    )) {
      throw noChange("editFacetScales requires at least one channel policy change.");
    }
    return rederiveFacet(this, {
      scales,
      guides: current.guides
    });
  }
);

export const editFacetGuides = /* @__PURE__ */ action(
  {
    op: "editFacetGuides",
    description: "Edit facet guide ownership and rederive every cell.",
    scope: "composition"
  },
  function (args = {}) {
    requireFacetProgram(this, "editFacetGuides");
    validateOptionObject(args, GUIDE_OPTIONS, "editFacetGuides", {
      allowEmpty: false,
      emptyMessage: "editFacetGuides requires at least one guide policy."
    });
    const current = this.compositionSpec.facet;
    if (Object.hasOwn(args, "legend")) normalizeGuides({ legend: args.legend });
    const guides = normalizeGuides({ ...current.guides, ...args,
      ...(Object.hasOwn(args, "axes") ? { axes: normalizeFacetAxes(args.axes, current.guides.axes) } : {}) }, true);
    const family = resolveFacetFamily(this.semanticSpec).family;
    validateFacetAxisPolicy(guides.axes, family, current.repeat !== undefined);
    return rederiveFacet(this, {
      scales: current.scales,
      guides
    });
  }
);

function adoptUnitState(program, actionOwner, preferSource = false) {
  if (!(program instanceof actionOwner.constructor)) {
    throw new TypeError("editFacetSource program must be a ChartProgram.");
  }
  if (program.compositionSpec !== undefined) {
    throw new Error("editFacetSource program must be a complete unit ChartProgram.");
  }
  if (program.actionStack.length !== 0) {
    throw new Error("editFacetSource program has an unfinished action stack.");
  }
  const seedId = actionOwner.compositionSpec.children.find(id =>
    actionOwner.children[id]?.semanticSpec.layers.length > 0
  ) ?? actionOwner.compositionSpec.children[0];
  const retained = actionOwner.children[seedId]?.materializationConfigs ?? {};
  const {
    canvas: _retainedCanvas,
    theme: _retainedTheme,
    facets: _retainedFacets,
    ...retainedRecipe
  } = retained;
  void _retainedCanvas;
  void _retainedTheme;
  void _retainedFacets;
  if (!preferSource || program.materializationConfigs.selections === undefined) {
    program = adoptSelectionResources(program, actionOwner.children[seedId], retainedRecipe.selections);
  }
  return new actionOwner.constructor({
    semanticSpec: program.semanticSpec,
    graphicSpec: program.graphicSpec,
    resolvedScales: program.resolvedScales,
    materializationConfigs: freezeOwned({
      ...(preferSource ? { ...retainedRecipe, ...program.materializationConfigs }
        : { ...program.materializationConfigs, ...retainedRecipe }),
      ...(program.materializationConfigs.canvas === undefined
        ? {}
        : { canvas: program.materializationConfigs.canvas }),
      ...(program.materializationConfigs.theme === undefined
        ? {}
        : { theme: program.materializationConfigs.theme })
    }),
    children: {},
    context: program.context,
    trace: actionOwner.trace,
    actionStack: actionOwner.actionStack,
    actionSequence: actionOwner._actionSequence
  });
}

const FACET_KINDS = new Set(["facet", "facetGrid", "repeatCharts"]);

// A unit action said to a facet is the author's request about the chart the
// facet draws, so it runs on that chart as a request of its own: the rules a
// request gets (a legend that follows a new encoding, routes, retries that
// make room, invariants) are the ones it would get without the facet. Its
// trace stays under this editFacetSource.
function authoredSourceRequest(owner, unit, method, options) {
  const standalone = new unit.constructor({ ...unit, actionStack: [], actionSequence: unit._actionSequence });
  const revised = standalone[method](options);
  const parent = owner.actionStack.at(-1);
  if (parent === undefined || revised.trace.children.length === standalone.trace.children.length) {
    return new unit.constructor({ ...revised, actionStack: unit.actionStack, actionSequence: revised._actionSequence });
  }
  const node = revised.trace.children.at(-1);
  return new unit.constructor({ ...revised, trace: appendActionNodeAtPath(unit.trace, parent.path, node).root,
    actionStack: unit.actionStack, actionSequence: revised._actionSequence });
}

// A Canvas size said to the chart a facet draws (a `facetSource` target, or
// `editFacetSource({ action })`), not to the facet: the author states the
// size of each cell, and the figure is what the cells and its room make.
function statesCellSize(method, options) {
  return ["editCanvas", "createCanvas"].includes(method) && isPlainObject(options) &&
    composedSizeShare() === undefined && ["width", "height", "plot"].some(key => Object.hasOwn(options, key));
}

// A retained child is partitioned and may hide outer guide parts. Restore
// full-data mark items and the axis parts its configs describe, so the unit
// is the complete chart the facet draws. A unit the request then lays out
// again from its authored size (`relaid`) is not laid out first, unless its
// guides do not fit where they stand: the room they need is made, and the
// refusal reported, as any restore does.
function restoreFullSourceUnit(template, relaid = false) {
  if (relaid) {
    try {
      return withoutGuideLayoutPass(template, scoped => restoreFullSourceUnit(scoped));
    } catch (error) {
      if (!isGuideSpaceError(error)) throw error;
    }
  }
  let unit = applyMaterializationPlan(template, buildMaterializationPlan({
    marks: template.semanticSpec.layers.map(layer => getMarkMaterializationStep(template, layer))
  }));
  for (const axis of cartesianAxisOwners(unit)) {
    const config = unit.guideConfigs.axis?.[axis.id] ?? {};
    const ids = axisGraphicIds(axis.channel, axis.id);
    for (const [index, component] of ["line", "ticks", "labels", "title"].entries()) {
      if (!config[component] || unit.graphicSpec.objects[ids[index]]) continue;
      const { mode, inferredValues, inferredText, inferredRotation, inferredOffset, ...options } = config[component];
      if (mode === "values") delete options.count;
      if (mode === "count") delete options.values;
      const suffix = component[0].toUpperCase() + component.slice(1);
      unit = unit[`create${axis.channel.toUpperCase()}Axis${suffix}`]({
        ...options, ...axisTargetArgs(axis.id, axis.channel)
      });
    }
  }
  return unit;
}

// The one chart a facet, grid or repeat draws, as it would be without the
// composition: the complete source unit at the whole figure's size, with the
// title the composition owns.
function facetSourceChart(program) {
  const request = composedSizeRequest(program);
  let unit = restoreFullSourceUnit(facetUnitTemplate(program, true), request !== undefined);
  if (request !== undefined) {
    const modes = unit.materializationConfigs.canvas?.size;
    unit = withoutAdoptedLayout(unit).editCanvas(request);
    // The cells' share kept how the unit's size was given; so does the chart.
    if (modes !== undefined) unit = unit._withCanvasConfig({ ...unit.materializationConfigs.canvas, size: modes });
  }
  if (program.semanticSpec.title.text !== undefined) {
    unit = unit.createTitle({ ...program.titleConfig, ...program.semanticSpec.title });
  }
  return unit;
}

// What a facet keeps when it is faceted again: its layout, guide, scale and
// header decisions, except what the new request states and what belongs to
// the partition it replaces (field, values, rows, columns, data, repeated
// fields). A carried decision the new partition cannot take is dropped, not
// refused: it was not stated by this request.
function carriedFacetOptions(program, unit, method, options) {
  const current = program.compositionSpec;
  const carried = { id: current.id, gap: current.gap, align: current.align, padding: current.padding };
  const spacing = current.spacing;
  if (spacing !== undefined && !(spacing === "content" && method === "facetGrid")) {
    carried.spacing = spacing;
    if (current.topLane !== undefined) carried.topLane = current.topLane;
  }
  // A one-field facet or repeat in one row was not asked to wrap; one that
  // wraps keeps its column count where it fits.
  if (method !== "facetGrid" && current.facet.grid === undefined && current.columns < current.children.length) {
    carried.columns = current.columns;
  }
  const family = resolveFacetFamily(unit.semanticSpec).family;
  const axes = current.facet.guides.axes;
  const legend = current.facet.guides.legend;
  let axesFit = true;
  try {
    validateFacetAxisPolicy(axes, family, method === "repeatCharts");
  } catch {
    axesFit = false;
  }
  const guides = { ...(axesFit && axes !== "each" ? { axes } : {}), ...(legend === false ? {} : { legend }) };
  if (Object.keys(guides).length > 0) carried.guides = guides;
  // The repeated channel's own policy belongs to the repeat recipe.
  const repeatedKey = repeat => repeat === undefined ? undefined
    : isPlainObject(repeat.channel) ? "parallelDimensions" : repeat.channel;
  const dropped = new Set([repeatedKey(current.facet.repeat),
    method === "repeatCharts" ? repeatedKey(options) : undefined]);
  const scales = Object.fromEntries(Object.entries(usedFacetScalePolicies(unit, current.facet.scales))
    .filter(([channel]) => !dropped.has(channel)));
  if (Object.keys(scales).length > 0) carried.scales = scales;
  const merged = { ...carried, ...options,
    ...(options.guides === undefined || carried.guides === undefined ? {} : { guides: { ...carried.guides, ...options.guides } }),
    ...(options.scales === undefined || carried.scales === undefined ? {} : { scales: { ...carried.scales, ...options.scales } }) };
  return merged;
}

function carriedFacetHeaders(program, method) {
  const headers = program.materializationConfigs.facets?.[program.compositionSpec.id]?.headers;
  if (!isPlainObject(headers)) return undefined;
  const normalized = normalizeFacetHeadersConfig(headers);
  const defaults = createDefaultFacetHeaders();
  if (method === "facetGrid") {
    const column = normalized.column;
    if (["top", "bottom"].includes(column.side)) return normalized;
    return { ...normalized, column: { ...column, side: defaults.column.side } };
  }
  // Row headers belong to a row-column grid.
  return { ...normalized, row: defaults.row };
}

function reviseFacet(program, method, options) {
  if (!isPlainObject(options)) throw new TypeError(`${method} options must be a plain object.`);
  let unit = facetSourceChart(program);
  const merged = carriedFacetOptions(program, unit, method, options);
  const id = merged.id;
  const headers = options.headers === undefined ? carriedFacetHeaders(program, method) : undefined;
  if (headers !== undefined) unit = unit._withMaterializationConfig(["facets", id], { headers });
  // An authored parent legend is restored as it was, like a source replay does.
  const authored = isPlainObject(merged.guides?.legend) && merged.guides.legend === program.compositionSpec.facet.guides.legend;
  const request = authored ? { ...merged, guides: { ...merged.guides, legend: false } } : merged;
  let revised = unit[method](request);
  if (authored) {
    const spec = revised.compositionSpec;
    revised = revised._withCompositionState({ children: revised.children,
      compositionSpec: { ...spec, facet: { ...spec.facet, guides: { ...spec.facet.guides, legend: merged.guides.legend } } } })
      .materializeComposition();
  }
  return revised;
}

export const removeFacet = /* @__PURE__ */ action(
  {
    op: "removeFacet",
    description: "Return a facet, grid or repeat to the one chart it draws.",
    scope: "any"
  },
  function (args = {}) {
    validateOptionObject(args, [], "removeFacet");
    // A chart with no facet has nothing to remove: the request leaves it as it is.
    const paths = facetViewPaths(this);
    if (paths.length === 0) throw nothingThere("removeFacet found no facet, grid or repeat to remove.");
    if (this.compositionSpec.type !== "facet") {
      // A concatenation is several charts: each facet among its views returns
      // to its chart, and the others stay as they are.
      return removeFacet.call(this, { target: paths.map(childPath => ({ childPath })) });
    }
    return facetSourceChart(this);
  }
);

function facetViewPaths(program, path = []) {
  if (program.compositionSpec === undefined) return [];
  if (program.compositionSpec.type === "facet") return [path];
  return program.compositionSpec.children.flatMap(id => facetViewPaths(program.children[id], [...path, id]));
}

// Retained source revisions preserve the authored partition identity even when
// its physical snapshot id changes. Only active common ancestors are eligible.
function revisedPartitionAnchor(previous, source) {
  const facet = previous.compositionSpec.facet, original = requireDataset(previous, facet.data);
  const view = hierarchyFacetSource(source), field = facet.field ?? facet.grid.rows.field;
  resolveFacetFamily(view);
  try { planFacetDependencies(view, { field, data: facet.data }); return facet.data; }
  catch { /* A source revision may have replaced the physical anchor id. */ }
  const candidates = source.semanticSpec.datasets.filter(dataset => dataset.logicalId === original.logicalId);
  const eligible = [];
  for (const candidate of candidates) {
    try { planFacetDependencies(view, { field, data: candidate.id }); eligible.push(candidate.id); }
    catch { /* A retained historical snapshot is not an active common ancestor. */ }
  }
  if (eligible.length !== 1) throw new Error("Facet source replacement requires one common partition dataset with the same logical identity.");
  return eligible[0];
}

export const editFacetSource = /* @__PURE__ */ closedAction(
  {
    op: "editFacetSource",
    description: "Reapply one facet, grid, or repeat recipe to a revised complete unit program.",
    scope: "composition"
  }, SOURCE_EDIT_OPTIONS,
  function (args = {}) {
    requireFacetProgram(this, "editFacetSource");
    const current = this.compositionSpec;
    const facetConfig = this.materializationConfigs.facets?.[current.id];
    if (Object.hasOwn(args, "program") === Object.hasOwn(args, "action")) {
      throw nothingStated(new Error("editFacetSource requires exactly one of program or action."));
    }
    let source = args.program, owner = this, parentGuides = current.facet.guides, cellSize = false;
    if (args.action !== undefined) {
      validateOptionObject(args.action, ["method", "options"], "editFacetSource action");
      const method = validateNonEmptyString(args.action.method, "editFacetSource action method");
      let unit = facetUnitTemplate(this, true);
      const metadata = hasAction(unit, method) ? getWrappedActionMetadata(unit[method]) : undefined;
      if (!metadata || !SOURCE_ACTION_NAMES.has(method) || metadata.scope === "composition" ||
          /^(?:_|materialize|rematerialize|replay|editSemantic$|editGraphics$|createGraphics$)/.test(method)) {
        throw new Error("editFacetSource action requires a unit chart-authoring action.");
      }
      const options = args.action.options ?? {};
      // Faceting the chart a facet draws is another facet of that chart: the
      // later request decides the partition and the rest is kept.
      if (FACET_KINDS.has(method)) return reviseFacet(this, method, options);
      cellSize = statesCellSize(method, options);
      // A cell's size, shared out or stated, is drawn from the authored unit.
      const relaid = cellSize || method === "editCanvas" && composedSizeShare() !== undefined;
      unit = restoreFullSourceUnit(unit, relaid);
      if (relaid) unit = withoutAdoptedLayout(unit);
      let revised = authoredSourceRequest(this, unit, method, options);
      // The cells' share of a composed size is not a size the author gave the
      // unit: it keeps how its own size was given.
      if (method === "editCanvas" && composedSizeShare()?.keepModes &&
          unit.materializationConfigs.canvas?.size !== undefined) {
        revised = revised._withCanvasConfig({ ...revised.materializationConfigs.canvas,
          size: unit.materializationConfigs.canvas.size });
      }
      if (method === "createLegend" && parentGuides.legend?.type === "authored-legend") {
        const restored = Object.entries(unit.guideConfigs.suppressedLegends ?? {}).flatMap(([target, { channels }]) =>
          channels.filter(channel => !revised.guideConfigs.suppressedLegends?.[target]?.channels.includes(channel))
            .map(channel => [target, channel]));
        if (restored.length) {
          const created = facetLegendIntent(revised);
          const blocks = Object.fromEntries(Object.entries(created.blocks).filter(([kind, { config }]) =>
            restored.some(([target, channel]) => config.target === target && legendBlockChannels(kind, config).includes(channel))));
          parentGuides = { ...parentGuides, legend: { ...parentGuides.legend,
            blocks: { ...parentGuides.legend.blocks, ...blocks } } };
        }
      }
      // Retain the wrapped source action inside this one parent transaction.
      owner = new this.constructor({ ...this, trace: revised.trace, actionStack: revised.actionStack,
        actionSequence: revised._actionSequence });
      source = new this.constructor({ ...revised, actionStack: [], actionSequence: revised._actionSequence });
    }
    // The whole size the figure keeps: a revised unit program is the chart
    // faceted again, so its Canvas is the whole figure, as with facet(); a
    // source action keeps what was asked, unless it states each cell's size.
    const request = args.program !== undefined ? unitFigureSize(source)
      : cellSize || source.materializationConfigs.canvas?.plot !== undefined ? undefined
        : composedSizeRequest(this);
    let base = adoptUnitState(source, owner, args.action !== undefined);
    if (facetConfig !== undefined) {
      base = base._withMaterializationConfig(["facets", current.id], facetConfig);
    }
    const authored = isPlainObject(parentGuides.legend);
    const guides = authored ? { ...parentGuides, legend: false } : parentGuides;
    let revised;
    // Policies for channels absent from the previous source are defaults, not
    // authored requests. A newly introduced alias must inherit the policy of
    // the existing physical scale rather than conflict with a stale default.
    const scales = usedFacetScalePolicies(base,
      usedFacetScalePolicies(this, current.facet.scales));
    const anchor = current.facet.repeat === undefined ? revisedPartitionAnchor(this, base) : current.facet.data;
    const partition = current.facet.repeat === undefined ? followedPartition(this) : undefined;
    revised = replayFacet(() => {
    if (current.facet.grid !== undefined) {
      return base.facetGrid({
        id: current.id,
        data: anchor,
        rows: partition.rows,
        columns: partition.columns,
        combinations: current.facet.grid.combinations,
        gap: current.gap,
        ...(current.spacing === undefined ? {} : { spacing: current.spacing }),
        ...(current.topLane === undefined ? {} : { topLane: current.topLane }),
        align: current.align,
        padding: current.padding,
        scales,
        guides
      });
    } else if (current.facet.repeat !== undefined) {
      return base.repeatCharts({
        id: current.id,
        ...current.facet.repeat,
        columns: current.columns,
        gap: current.gap,
        ...(current.spacing === undefined ? {} : { spacing: current.spacing }),
        ...(current.topLane === undefined ? {} : { topLane: current.topLane }),
        align: current.align,
        padding: current.padding,
        scales,
        guides
      });
    }
    return base.facet({
        id: current.id,
        data: anchor,
        field: current.facet.field,
        ...(partition.values === undefined ? {} : { values: partition.values }),
        ...(partition.columns === undefined ? {} : { columns: partition.columns }),
        gap: current.gap,
        ...(current.spacing === undefined ? {} : { spacing: current.spacing }),
        ...(current.topLane === undefined ? {} : { topLane: current.topLane }),
        align: current.align,
        padding: current.padding,
        scales,
        guides
      });
    });
    if (authored) {
      const spec = revised.compositionSpec;
      revised = revised._withCompositionState({ children: revised.children,
        compositionSpec: { ...spec, facet: { ...spec.facet, guides: parentGuides } } });
    }
    if (facetConfig !== undefined) {
      revised = revised
        ._withMaterializationConfig(["facets", current.id], facetConfig)
        .materializeComposition();
    }
    if (revised.semanticSpec.title.text !== undefined) {
      revised = revised.removeTitle();
    }
    if (this.semanticSpec.title.text !== undefined) {
      revised = revised.createTitle({
        ...this.titleConfig,
        ...this.semanticSpec.title
      });
    }
    revised = replayCompositionThemeState(
      revised,
      this.materializationConfigs.theme
    );
    return settleComposedSize(revised, request, revised.editCanvas);
  }
);

export function registerFacetActions(ProgramClass) {
  registerFacetParameterRevision((program, args) => {
    const template = facetUnitTemplate(program);
    const revisionSource = template.semanticSpec.title.text === undefined
      ? template : template.removeTitle();
    const { program: unit, plan } = reviseUnitParameter(revisionSource, args);
    const current = program.compositionSpec;
    const revised = new program.constructor({
      ...unit,
      semanticSpec: { ...unit.semanticSpec, title: program.semanticSpec.title },
      graphicSpec: program.graphicSpec,
      children: program.children,
      // The composed Canvas (and the whole size asked of it) stays the parent's.
      materializationConfigs: { ...unit.materializationConfigs,
        facets: program.materializationConfigs.facets,
        ...(program.materializationConfigs.canvas === undefined ? {} : { canvas: program.materializationConfigs.canvas }),
        ...(program.titleConfig === undefined ? {} : { title: program.titleConfig }) },
      actionSequence: unit._actionSequence,
      compositionSpec: { ...current, facet: { ...current.facet,
        data: plan.replacements.get(current.facet.data) ?? current.facet.data } }
    });
    return rederiveFacet(revised, current.facet);
  });
  registerFacetDataRevision((program, args) => {
    const template = facetUnitTemplate(program);
    // A parent title belongs to the composition, not the retained child unit.
    const revisionSource = template.semanticSpec.title.text === undefined
      ? template : template.removeTitle();
    const { program: unit, plan } = reviseUnitData(revisionSource, args);
    const current = program.compositionSpec;
    // Adopt an already-materialized unit revision into the retained parent.
    const revised = new program.constructor({
      ...unit,
      semanticSpec: { ...unit.semanticSpec, title: program.semanticSpec.title },
      graphicSpec: program.graphicSpec,
      children: program.children,
      // The composed Canvas (and the whole size asked of it) stays the parent's.
      materializationConfigs: { ...unit.materializationConfigs,
        facets: program.materializationConfigs.facets,
        ...(program.materializationConfigs.canvas === undefined ? {} : { canvas: program.materializationConfigs.canvas }),
        ...(program.titleConfig === undefined ? {} : { title: program.titleConfig }) },
      actionSequence: unit._actionSequence,
      compositionSpec: { ...current, facet: { ...current.facet,
        data: plan.replacements.get(current.facet.data) ?? current.facet.data } }
    });
    return rederiveFacet(revised, current.facet, program);
  });
  ProgramClass.prototype.replayDerivedData = replayDerivedData;
  ProgramClass.prototype.composeFacetGuides = composeFacetGuides;
  ProgramClass.prototype.facet = facet;
  ProgramClass.prototype.facetGrid = facetGrid;
  ProgramClass.prototype.repeatCharts = repeatCharts;
  ProgramClass.prototype.editFacetHeaders = editFacetHeaders;
  ProgramClass.prototype.editFacetScales = editFacetScales;
  ProgramClass.prototype.editFacetGuides = editFacetGuides;
  ProgramClass.prototype.editFacetSource = editFacetSource;
  ProgramClass.prototype.removeFacet = removeFacet;
}
