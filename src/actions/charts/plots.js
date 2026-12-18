import { followSharedPosition, revisedPositionFollowers } from "./sharedPosition.js";
import { ACTION_OPTIONS } from "../../core/actionContract.js";
import { hasAction } from "../../core/programActions.js";
import { action, closedAction, getWrappedActionMetadata, registerActionResultPolicy, registerActionRoute, restatesRecordedRequest } from "../../core/action.js";
import { withRevisedGuides } from "../guides/reuse.js";
import { withPositionScaleBindings } from "../encodings/position/scope.js";
import { annotateError, getErrorDetails, restateErrorDetails, nothingStated, unavailableField } from "../../core/diagnostics.js";
import { callText, useDetails, workingCall } from "../../core/suggestion.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { canonicalJSON } from "../../core/contentDigest.js";
import { validateUserId } from "../../core/identifiers.js";
import { isPlainObject } from "../../core/immutable.js";
import { POSITION_ENCODING_CHANNELS } from "../../core/vocabulary.js";
import { collectResourceReferences } from "../../core/resourceReferences.js";
import { findDataset, findMarkVisibilityDataset } from "../../selectors/datasets.js";
import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";
import { formatAggregateTitle } from "../../grammar/aggregate.js";
import { binnedPositionChannel } from "../../grammar/binnedPosition.js";
import { findLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { findRaincloudParent } from "../../selectors/raincloud.js";
import { ownedClosure, ownership, plotOwner, registerPlotReader } from "../../selectors/markOwners.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { findScaleConsumers } from "../../materialization/scales/consumers/common.js";
import { requestedDatasetTransform } from "../../grammar/transforms.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { withCarriedGuideSamples } from "../../materialization/guides/tickValues.js";
import { detachOwnerIntent, reattachOwnerIntent } from "../marks/ownerIntent.js";
import { retainStatisticalDependents, restoreStatisticalDependents } from "../marks/dependentReferences.js";
import { retainOverlays, restoreOverlays } from "../overlays/carry.js";
import { retainRegression, restoreRegression } from "../regression/carry.js";
import { OWN_SUMMARY, liftMeasure, retainFacadeAxisPresence } from "./shared.js";
import { previewMarkRemovalFrame } from "../marks/remove.js";
import { colorProperty } from "../encodings/colorProperty.js";
import { columnsOfType, fieldTypeOf, fieldTypeRefused } from "./fieldFit.js";
import { mergeOptions, plotRecord, plotSource, registerRebuildingEditor, withPlotRecord } from "./plotRecord.js";
import {
  PLOT_KINDS, isDiscrete, plotKindNames, plotKindOfAction, plotKindOfLayer, plotKindOfMark, readLayerRoles, resolvePlotKind, statedOptionsOfLayer,
  roleChannels, roleOption, splitOptions, SERIES_OPTIONS, drawsSeries, seriesField, shownGuides, spellRoles,
  sharedRoles, isStatistic, kindStatistics, drawsStatistic,
  SHARED_WORDS
} from "./plotKinds.js";
import { ROLE_WORDS, WHOLE_OPTIONS, groupGivesWayToColor, restateRoleWords, roleEntry, roleWordsOf, seriesFalseWords, splitsCategories, withoutNullSeries } from "./roleWords.js";
import { CHANNEL_METHODS } from "../encodings/channels.js";
import { hasInferableLegend } from "../guides/applicability.js";
import { followEncodingLegend } from "../guides/facade.js";
import { legendBlockChannels } from "../../grammar/legendBlocks.js";

// editPlot and switchMark are one mechanism: a plot is the request that made
// it. Revising the plot changes that request; switching its kind writes the
// same roles as another kind's request. Either way the plot is removed and
// built again, and everything authored on it since is handed to the new one.

const DISCRETE_SCALES = new Set(["band", "point", "ordinal"]);
const ROLE_NOUN = Object.freeze({
  category: "a category to lay its marks along",
  continuous: "a continuous field to lay its marks along",
  any: "a field to lay its marks along",
  value: "a measured field",
  series: "a second category"
});


// Why a kind takes no statistic: a kind that reads its rows as a spread (a
// box, a violin, the points of a fit) draws them all; any other draws one
// mark per row.
function unsummarized(definition) {
  return definition.aggregates === "ignored"
    ? `${definition.action} draws the spread of the rows it reads, not one statistic of them.`
    : `${definition.action} draws one mark per row and takes no summary.`;
}

function rootOf(owners, id) {
  const seen = new Set();
  let root = id;
  while (owners.has(root) && !seen.has(root)) { seen.add(root); root = owners.get(root); }
  return root;
}

function isPlot(program, layer, owners) {
  if (plotRecord(program, layer.id) !== undefined) return true;
  // A mark that follows another (an overlay, a reference line, a layer drawn
  // from a mark) explains that mark's plot; it is not a plot of its own.
  return !owners.has(layer.id) && program.markConfigs[layer.id]?.statisticalReference === undefined &&
    layer.source === undefined && layer.derivedBindings?.overlay === undefined &&
    plotKindOfMark(layer.mark?.type) !== undefined &&
    POSITION_ENCODING_CHANNELS.some(channel => layer.encoding?.[channel]?.field !== undefined);
}

function resolvePlot(program, target, operation) {
  const owners = ownership(program);
  const plots = program.semanticSpec.layers.filter(layer => isPlot(program, layer, owners));
  if (target !== undefined) {
    const id = validateUserId(target, `${operation} target`);
    if (findLayer(program, id) === undefined) {
      // A raincloud's public id survives changes to the enabled components.
      const parent = findRaincloudParent(program, id);
      const owner = parent && plots.find(layer => layer.id === parent.ownerId);
      if (owner !== undefined) return owner;
      throw annotateError(new Error(`${operation} target "${id}" is not a mark of this chart.`),
        { code: "missing-resource", optionPath: "target", candidates: plots.map(layer => layer.id) });
    }
    const root = rootOf(owners, id);
    const owner = plots.find(layer => layer.id === root) ?? plots.find(layer => layer.id === id);
    if (owner !== undefined) return owner;
    throw annotateError(new Error(`${operation} target "${id}" is not a plot. It revises a plot made by a ` +
      "complete-plot action or a mark with a field on x or y."),
    { code: "incompatible-resource", optionPath: "target", candidates: plots.map(layer => layer.id) });
  }
  const selected = selectImplicitLayer(program, plots, rootOf(owners, program.context.currentMark));
  if (selected !== undefined) return selected;
  if (plots.length === 0) {
    throw annotateError(new Error(`${operation} requires a plot. Create one first, for example with createBarPlot.`),
      { code: "missing-resource", use: "createBarPlot" });
  }
  throw annotateError(new Error(`${operation} target is ambiguous; provide target.`),
    { code: "ambiguous-resource", optionPath: "target", candidates: plots.map(layer => layer.id) });
}

function fieldContext(program, layer, source) {
  const rows = findDataset(program, source)?.values ?? [];
  const sample = field => rows.find(row => row !== null && typeof row === "object" && row[field] != null)?.[field];
  return {
    hasField: field => rows.length === 0 || rows.some(row => row !== null && typeof row === "object" && Object.hasOwn(row, field)),
    fieldType(field) {
      for (const encoding of Object.values(layer?.encoding ?? {})) {
        if (encoding?.field === field && typeof encoding.fieldType === "string") return encoding.fieldType;
      }
      // A field the plot does not draw yet has the type of its values, read
      // the way a position that names it alone reads them. Values that do
      // not agree (a number beside text) are no measure and no time axis.
      const value = sample(field);
      return inferFieldTypeOfValues(rows, field, { temporal: true }) ??
        (value instanceof Date ? "temporal" : "nominal");
    },
    orientationOf(field) {
      if (field === undefined) return undefined;
      if (layer?.encoding?.y?.field === field) return "horizontal";
      if (layer?.encoding?.x?.field === field) return "vertical";
      return undefined;
    }
  };
}

function mergeRoles(remembered = {}, read = {}) {
  const roles = { ...remembered };
  if (read.aggregate !== undefined && roles.value !== undefined) roles.value = { ...roles.value, aggregate: read.aggregate };
  for (const key of ["along", "series", "orientation"]) if (read[key] !== undefined) roles[key] = read[key];
  if (read.value !== undefined) {
    // The same field keeps the aggregate a kind without one could not spell.
    roles.value = remembered.value?.field === read.value.field && read.value.aggregate === undefined &&
      remembered.value.aggregate !== undefined ? { ...read.value, aggregate: remembered.value.aggregate } : read.value;
  }
  // The field that is the plot's category is not also its series.
  if (roles.series !== undefined && roles.series.field === roles.along?.field) delete roles.series;
  return roles;
}

// What the plot is now: its creation request, or for a mark assembled from
// encoders the request its mark type would be created with.
function currentPlot(program, owner, operation) {
  const record = plotRecord(program, owner.id);
  if (record !== undefined && record.reencoded !== true) {
    const kind = plotKindOfAction(record.action);
    const source = plotSource(program, owner.id, record) ?? record.options.data ?? owner.data;
    const context = fieldContext(program, owner, source);
    // A summary written inside the measure (`value: { field, aggregate }`) is
    // the kind's own summary option: a revision states it there, once.
    const options = kind === undefined || PLOT_KINDS[kind].summarized === undefined ? record.options
      : withoutUndefined(liftMeasure(record.options, operation, PLOT_KINDS[kind].summarized));
    const roles = kind === undefined ? undefined
      : withLiveSeries(mergeRoles(record.roles, PLOT_KINDS[kind].read(options, context)), owner);
    return { record, kind, source, context, roles, action: record.action, options,
      requestId: record.options.id ?? owner.id };
  }
  const kind = plotKindOfLayer(owner);
  const context = fieldContext(program, owner, owner.data);
  const roles = kind === undefined ? undefined : readLayerRoles(owner, context);
  if (roles === undefined) {
    throw annotateError(new Error(`${operation} cannot read "${owner.id}" as a plot: its positions were bound ` +
      "directly. Revise them with the encoders that bound them (encodeX, encodeY)."),
    { code: "incompatible-resource", reason: "not-a-plot-request", use: "encodeX", target: owner.id });
  }
  // A bar binned along one position stands on its bins as on categories.
  assertRoles(kind, binnedPositionChannel(owner) === undefined || roles.along === undefined || isDiscrete(roles.along)
    ? roles : { ...roles, along: { ...roles.along, fieldType: "ordinal" } }, owner, operation, kind);
  return { record, kind, source: owner.data, context, roles, action: PLOT_KINDS[kind].action,
    options: { id: owner.id, data: owner.data, ...PLOT_KINDS[kind].write(roles),
      ...statedOptionsOfLayer(kind, owner, PLOT_KINDS[kind].write(roles)) },
    requestId: owner.id };
}

function withoutUndefined(options) {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}

// A series bound after creation (encodeColor, encodeGroup with a field) is a
// role of the plot as much as one named in its request.
function withLiveSeries(roles, owner) {
  if (roles.series !== undefined) return roles;
  for (const channel of ["color", "group"]) {
    const encoding = owner.encoding?.[channel];
    if (typeof encoding?.field === "string" && isDiscrete(encoding) && encoding.field !== roles.along?.field) {
      return { ...roles, series: { field: encoding.field } };
    }
  }
  return roles;
}

function dataFields(program, source) {
  const first = findDataset(program, source)?.values?.[0];
  return first === null || typeof first !== "object" ? [] : Object.keys(first);
}

// A statistic as a sentence names it, a parameter object by its operation.
function statisticTitle(aggregate, field) {
  try { return formatAggregateTitle(aggregate, field); } catch { return `${aggregate?.op ?? aggregate}(${field})`; }
}

function assertRoles(kind, roles, owner, operation, to, program, source, context) {
  const needs = PLOT_KINDS[kind].needs;
  const missing = needs.along !== undefined && (roles.along === undefined ||
    needs.along === "category" && !isDiscrete(roles.along) ||
    needs.along === "continuous" && isDiscrete(roles.along)) ? "along"
    : needs.value === true && roles.value?.field === undefined ? "value"
      : needs.series === true && roles.series === undefined ? "series" : undefined;
  if (missing === undefined) {
    // Sectors add up to a whole: a mean or a median per category does not.
    if (PLOT_KINDS[kind].totals === true && roles.value?.field !== undefined &&
      !["sum", "count", undefined].includes(roles.value.aggregate)) {
      throw annotateError(new Error(
        `${operation} cannot draw "${owner.id}" as ${/^[aeiou]/.test(to) ? "an" : "a"} ${to}: its sectors add up to a ` +
        `whole, and ${statisticTitle(roles.value.aggregate, roles.value.field)} does not add up. Say which total to show in the ` +
        `same call: ${operation}({ ${operation === "switchMark" ? `to: "${to}", ` : ""}aggregate: "sum" }).`
      ), { code: "invalid-option", reason: "not-a-total", optionPath: "aggregate", target: owner.id, candidates: ["sum", "count"] });
    }
    return;
  }
  // The option is named on the axis the role takes in the plot's orientation,
  // so that following the advice keeps the plot lying as it lies.
  const option = PLOT_KINDS[kind].spelling === "positions" && roles.orientation !== undefined
    ? roleChannels(kind, roles)[missing] ?? roleOption(kind, missing) : roleOption(kind, missing);
  // A measure is a number; a category is anything else, a date included.
  const wanted = field => (missing === "value" || needs.along === "continuous" && missing === "along") ===
    (context.fieldType(field) === "quantitative");
  const candidates = program === undefined ? [] : dataFields(program, source).filter(field => wanted(field) &&
    field !== roles.value?.field && (field !== roles.along?.field || missing === "along"));
  throw annotateError(new Error(
    `${operation} cannot draw "${owner.id}" as ${/^[aeiou]/.test(to) ? "an" : "a"} ${to}: it needs ` +
    `${ROLE_NOUN[missing === "along" ? needs.along : missing]}` +
    ` and this plot has none. Name it in the same call: ${operation}({ ${operation === "switchMark" ? `to: "${to}", ` : ""}` +
    `${option}: "${candidates[0] ?? "<field>"}" }).`
  ), { code: "invalid-option", reason: "role-missing", role: missing, optionPath: option, target: owner.id, candidates });
}

function once(build) {
  let state;
  return () => {
    if (state === undefined) {
      try { state = { value: build() }; } catch (error) { state = { error }; }
    }
    if (state.error !== undefined) throw state.error;
    return state.value;
  };
}

function withoutId({ id, ...definition }) {
  void id;
  return definition;
}

// A setting the author gave a position scale follows the role it was given
// to. What the old plot's own request produced is not a setting: only a value
// that differs from an unrevised rebuild is carried.
function carryScaleSettings(program, pairs, baseline, decides = false) {
  let next = program;
  for (const { from, to, sameField, position = true } of pairs) {
    const target = findSemanticScale(next, to);
    if (target === undefined || canonicalJSON(withoutId(from)) === canonicalJSON(withoutId(target))) continue;
    let made;
    try { made = findSemanticScale(baseline(), from.id); } catch { continue; }
    if (made === undefined) continue;
    const sameClass = DISCRETE_SCALES.has(from.type) === DISCRETE_SCALES.has(target.type);
    for (const [key, value] of Object.entries(from)) {
      // A position range is laid out; a colour, size or shape range is a palette.
      if (key === "id" || key === "range" && position || canonicalJSON(value) === canonicalJSON(made[key])) continue;
      if (canonicalJSON(value) === canonicalJSON(findSemanticScale(next, to)?.[key])) continue;
      // The request set this itself (a domain stated with the field): it decides.
      if (decides && canonicalJSON(target[key]) !== canonicalJSON(made[key])) continue;
      if (key === "domain" && !sameField) continue;
      if (!sameClass && key !== "reverse") continue;
      if (key === "type" && !sameClass) continue;
      // A setting the new scale type has no place for is released with it.
      try { next = next.editScale({ id: to, [key]: value }); } catch { /* released */ }
    }
  }
  return next;
}

// The scales the plot brought with it: the ones its creator made, or for a
// mark assembled from encoders the ones its own encodings read.
function ownScales(program, layer, record) {
  const ids = record?.scales ?? Object.values(layer.encoding ?? {}).map(encoding => encoding?.scale);
  return [...new Set(ids.filter(id => typeof id === "string"))]
    .map(id => findSemanticScale(program, id)).filter(Boolean);
}

function fieldReading(layer, scale) {
  return Object.values(layer?.encoding ?? {}).find(encoding => encoding?.scale === scale)?.field;
}



function scaleOf(layer, channel) {
  return typeof channel === "string" ? layer?.encoding?.[channel]?.scale : undefined;
}

// An axis the author removed after creation stays removed: the rebuild asks
// only for the axes the plot has now (two Cartesian kinds share them). The
// removal follows the role the axis showed, so a turned plot misses the same
// axis (`turn` maps an old channel to the one its role takes now).
function carriedGuides(program, owner, guides, from, to, turn = channel => channel) {
  if (guides === false) return { guides: false };
  const polar = PLOT_KINDS[from]?.polar === true || PLOT_KINDS[to]?.polar === true;
  // Axes stay with polar or Cartesian kinds; the legend decision crosses, and
  // so does a grid taken away in every direction.
  if (polar && from !== to) {
    const gridless = guides?.grid === false || (isPlainObject(guides?.grid) &&
      ["horizontal", "vertical"].every(direction => guides.grid[direction] === false));
    const crossing = { ...(guides?.legend === undefined ? {} : { legend: guides.legend }), ...(gridless ? { grid: false } : {}) };
    return Object.keys(crossing).length === 0 ? {} : { guides: crossing };
  }
  const cartesian = owner.encoding?.x?.scale !== undefined || owner.encoding?.y?.scale !== undefined;
  if (!cartesian || polar) return guides === undefined ? {} : { guides };
  // A grid decision (one removed, one asked for) follows its axis's role too.
  if (isPlainObject(guides?.grid)) {
    const lines = { y: "horizontal", x: "vertical" };
    const across = direction => direction === "horizontal" ? "y" : direction === "vertical" ? "x" : undefined;
    guides = { ...guides, grid: Object.fromEntries(Object.entries(guides.grid).map(([direction, value]) =>
      [across(direction) === undefined ? direction : lines[turn(across(direction))], value])) };
  }
  // Only the absence is stated: an axis that is there may belong to another
  // plot of the chart, and asking for it by name would claim it.
  const present = retainFacadeAxisPresence(program, owner, guides).axes;
  // An axis word the record holds names the role that axis showed: it turns too.
  const axes = isPlainObject(guides?.axes) ? Object.fromEntries(Object.entries(guides.axes).map(([channel, value]) =>
    [["x", "y"].includes(channel) ? turn(channel) ?? channel : channel, value])) : { ...guides?.axes };
  for (const channel of ["x", "y"]) if (present[channel] === false) axes[turn(channel)] = false;
  // A kind that draws guides only when asked draws none unasked: stating
  // the absent axes would ask it for the others.
  if (Object.keys(axes).length === 0 || shownGuides(to, guides) === false) return guides === undefined ? {} : { guides };
  return { guides: { ...guides, axes } };
}

// Where each axis of the old plot stands in the new one: where its role (or
// the one axis no role takes, a count) went. A plot without roles is turned
// when a field it was asked for moves to the other axis.
function turnedChannel(from, to, made, asked) {
  const field = value => typeof value === "string" ? value : value?.field;
  const free = roles => ["x", "y"].filter(channel => !Object.values(roles).includes(channel));
  const [x, y] = Object.keys(from).length + Object.keys(to).length === 0
    ? (["x", "y"].some(was => field(made[was]) !== undefined && field(made[was]) !== field(asked[was]) &&
      field(made[was]) === field(asked[was === "x" ? "y" : "x"])) ? ["y", "x"] : ["x", "y"])
    : ["x", "y"].map(channel => {
      const role = Object.keys(from).find(key => from[key] === channel);
      return role !== undefined ? to[role] : free(from).length === 1 && free(to).length === 1 ? free(to)[0] : undefined;
    });
  return channel => x === undefined || y === undefined || x === y ? channel : channel === "x" ? x : y;
}

// A kind that measures one field names its scales by axis (`xScale`,
// `yScale`). Turned, each scale stays with what it scaled: the one the plot
// was made with for the measured field goes to the other axis with the field,
// and the count's takes its place. A scale the request states is the scale of
// the plot as it will be.
function turnedAxisScales(kind, current, literal, options) {
  if (PLOT_KINDS[kind]?.axes !== "field" || PLOT_KINDS[kind].turn === undefined) return options;
  const orientationOf = stated => PLOT_KINDS[kind].read(stated, current.context)?.orientation ?? "vertical";
  if (orientationOf(options) === (current.roles?.orientation ?? orientationOf(current.options))) return options;
  const { xScale: _x, yScale: _y, ...rest } = options;
  const moved = { xScale: Object.hasOwn(literal, "xScale") ? options.xScale : current.options.yScale,
    yScale: Object.hasOwn(literal, "yScale") ? options.yScale : current.options.xScale };
  return { ...rest, ...Object.fromEntries(Object.entries(moved).filter(([, scale]) => scale !== undefined)) };
}

const ORIENTATIONS = Object.freeze(["vertical", "horizontal"]);

// "horizontal" and "vertical" mean the same for every kind that lays a value
// against another variable: which axis the value runs along. How a kind is
// turned is the role table's (`orient`), the one create and editPlot read: a
// kind whose action takes the word itself receives it (a histogram among
// them: its bars lie along y when horizontal), one turned by an option of its
// own receives that (a density's densityChannel), and for the rest the two
// position options trade places. A kind the table gives one orientation has one.
function orientedOptions(kind, roles, options, orientation, owner, operation) {
  if (!ORIENTATIONS.includes(orientation)) {
    throw annotateError(new Error(`${operation} orientation must be "vertical" or "horizontal".`),
      { code: "invalid-option", optionPath: "orientation", candidates: [...ORIENTATIONS] });
  }
  const definition = PLOT_KINDS[kind];
  const orient = roleEntry(definition.action)?.orient;
  if (orient === undefined || orient === "single" || orient === "edge") {
    throw annotateError(new Error(
      `${operation} cannot turn "${owner.id}": ${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind} has one orientation.`
    ), { code: "incompatible-resource", reason: "single-orientation", optionPath: "orientation", target: owner.id });
  }
  const word = isPlainObject(orient) ? orient : undefined;
  const spelled = rest => word === undefined ? rest
    : { ...rest, ...(orientation === "horizontal" ? { [word.word]: word.horizontal } : {}) };
  if (definition.spelling !== "positions") {
    if (word === undefined) return { ...options, orientation };
    const { [word.word]: _turn, ...rest } = options;
    void _turn;
    return spelled(rest);
  }
  if ((roles.orientation ?? "vertical") === orientation) return options;
  const { x, y, ...rest } = options;
  if (word !== undefined) delete rest[word.word];
  return spelled({ ...rest, ...(y === undefined ? {} : { x: y }), ...(x === undefined ? {} : { y: x }) });
}

// A grid or legend the author removed stays removed too. It is one the plot
// did not have before the rebuild although its own request draws it (the
// unrevised rebuild has it): the rebuild brought it back, so it goes again.
// A guide the chart showed for the plot is shown for the plot that replaces
// it, wherever that plot still has what the guide read. A kind's own default
// speaks for a plot made afresh; here the chart already said what it shows,
// and the request keeps the last word.
function showCarriedGuides(program, before, { layer, ownerId, scales, stated }) {
  if (stated === false) return program;
  const attempt = (from, apply) => { try { return apply(from); } catch { return from; } };
  const direction = channel => channel === "y" ? "horizontal" : "vertical";
  const other = channel => channel === "x" ? "y" : "x";
  const after = findLayer(program, ownerId);
  // A plot that drew a grid of its own already said where its lines go.
  const gridded = Object.values(program.semanticSpec.guides.grid ?? {}).some(grid => grid !== undefined);
  let next = program;
  for (const channel of ["x", "y"]) {
    const from = scaleOf(layer, channel);
    const to = from === undefined ? undefined : scales.get(from)?.id;
    const now = to === undefined ? undefined : ["x", "y"].find(candidate => scaleOf(after, candidate) === to);
    if (now === undefined) continue;
    const reads = (guides, key, name) => Object.entries(guides ?? {}).some(([id, guide]) =>
      (guide?.[key] ?? id) === name && guide?.scale === from);
    const shows = (guides, key, name) => Object.entries(guides ?? {}).some(([id, guide]) =>
      guide !== undefined && (guide[key] ?? id) === name);
    if (reads(before.semanticSpec.guides.axis, "channel", channel) &&
      !shows(next.semanticSpec.guides.axis, "channel", now) && stated?.axes !== false && stated?.axes?.[now] !== false) {
      next = attempt(next, shown => shown.createAxes({ [now]: {}, [other(now)]: false }));
    }
    if (!gridded && reads(before.semanticSpec.guides.grid, "direction", direction(channel)) &&
      !shows(next.semanticSpec.guides.grid, "direction", direction(now)) &&
      stated?.grid !== false && stated?.grid?.[direction(now)] !== false) {
      next = attempt(next, shown => shown.createGrid({ [direction(now)]: true, [direction(other(now))]: false }));
    }
  }
  if (stated?.legend === false) return next;
  for (const config of Object.values(before.guideConfigs.legend ?? {})) {
    if (config?.target !== layer.id) continue;
    const channels = (config.channels ?? []).filter(channel => after.encoding?.[channel]?.scale !== undefined);
    const shown = Object.values(next.guideConfigs.legend ?? {}).some(legend =>
      legend?.target === ownerId && (legend.channels ?? []).some(channel => channels.includes(channel)));
    if (channels.length > 0 && !shown) next = attempt(next, drawn => drawn.createLegend({ target: ownerId, channels }));
  }
  return next;
}

function removeRevivedGuides(program, before, baseline, targets, scales, revised = []) {
  let next = program;
  const made = once(() => { try { return baseline(); } catch { return undefined; } });
  // A grid belongs to the scale whose ticks it extends: turned, the same grid
  // runs the other way, and it is still the one the author took away.
  const gridded = (from, direction, scale) => from?.guideConfigs.grid?.[direction] !== undefined ||
    Object.values(from?.guideConfigs.grid ?? {}).some(grid => grid !== undefined &&
      (scales?.get(grid.scale)?.id ?? grid.scale) === scale);
  for (const [direction, config] of Object.entries(next.guideConfigs.grid ?? {})) {
    if (config === undefined || gridded(before, direction, config.scale)) continue;
    if (gridded(made(), direction, config.scale)) next = next.removeGrid({ [direction]: true });
  }
  // A legend the author took away stays away under whatever name the new plot
  // would draw it (a bar's colour legend is a line's series legend): it is
  // the legend of the same marks for the same field.
  const explained = (program, config) => Object.values(program?.guideConfigs.legend ?? {}).some(legend =>
    legend !== undefined && targets.includes(legend.target) &&
    (legend.field === undefined || config.field === undefined ? legend.kind === config.kind : legend.field === config.field));
  // Only a legend of what the plot still encodes was taken away.
  const encodes = (kind, config) => legendBlockChannels(kind, config).some(channel =>
    targets.some(target => findLayer(before, target)?.encoding?.[channel]?.scale !== undefined));
  for (const [kind, config] of Object.entries(next.guideConfigs.legend ?? {})) {
    // A legend of a channel the request names is the request's.
    if (config === undefined || !targets.includes(config.target) ||
      legendBlockChannels(kind, config).some(channel => revised.includes(channel))) continue;
    if (explained(before, config) || !encodes(kind, config) || !explained(made(), config)) continue;
    try { next = next.removeLegend({ target: config.target, channels: legendBlockChannels(kind, config) }); } catch { /* another kind of legend shares the block */ }
  }
  return next;
}

function summarySource(program, owner, kind, roles, source) {
  if (PLOT_KINDS[kind]?.aggregates !== false || roles.value?.aggregate === undefined) return { program, data: source };
  const id = `${owner.id}SummaryData`;
  const groupBy = [roles.along?.field, roles.series?.field].filter((field, index, all) =>
    typeof field === "string" && all.indexOf(field) === index);
  return {
    program: program.createSummaryData({ id, source, groupBy,
      aggregates: [{ op: roles.value.aggregate, field: roles.value.field, as: roles.value.field }], ...OWN_SUMMARY }),
    data: id, summaryId: id
  };
}

// The datasets a plot derived for itself, nearest its marks first, each with
// the definition it was asked for.
function ownTransforms(program, owner) {
  const list = [];
  const seen = new Set();
  let remaining = plotRecord(program, owner)?.depth ?? 0;
  for (let dataset = findDataset(program, findLayer(program, owner)?.data);
    dataset !== undefined && remaining > 0 && !seen.has(dataset.id); dataset = findDataset(program, dataset.source)) {
    seen.add(dataset.id);
    const transform = dataset.transform?.[0];
    if (transform?.type === "markFilter") continue;
    remaining -= 1;
    let requested;
    try { requested = requestedDatasetTransform(transform); } catch { requested = undefined; }
    list.push({ id: dataset.id, type: transform?.type, requested });
  }
  return list;
}

// A statistic revised on the plot's own data (a density's bandwidth, a bin
// width) is authored like a colour is: what differs from the unrevised
// rebuild is put back, unless this revision decided that setting itself.
function carryOwnTransforms(program, captured, owner, baseline, operation) {
  let next = program;
  let made;
  for (const [index, before] of captured.entries()) {
    const now = ownTransforms(next, owner)[index];
    if (before.requested === undefined || now?.requested === undefined || now.type !== before.type ||
      canonicalJSON(before.requested) === canonicalJSON(now.requested)) continue;
    if (made === undefined) {
      try { const base = baseline(); made = ownTransforms(base, createdOwnerOf(base, owner)); } catch { return next; }
    }
    const origin = made[index];
    if (origin?.type !== before.type || origin.requested === undefined) continue;
    const authored = Object.entries(before.requested).filter(([key, value]) =>
      canonicalJSON(value) !== canonicalJSON(origin.requested[key]) &&
      canonicalJSON(now.requested[key]) === canonicalJSON(origin.requested[key]));
    if (authored.length === 0) continue;
    try {
      next = next.editDerivedData({ target: now.id, definition: { ...now.requested, ...Object.fromEntries(authored) } });
    } catch (error) {
      throw authoredStateNotKept(operation, {
        what: `the ${before.type} settings of "${owner}" (${authored.map(([key]) => key).join(", ")})`,
        cause: error, target: owner, guidance: "State them again with editPlot after this call.",
        reason: "statistic-not-kept", use: "editPlot"
      });
    }
  }
  return next;
}

function createdOwnerOf(program, owner) {
  return plotRecord(program, owner) !== undefined ? owner
    : Object.keys(program.materializationConfigs.plots ?? {}).find(id => id.startsWith(owner) || owner.startsWith(id)) ?? owner;
}

function createdOwner(program, requestId, method) {
  return Object.entries(program.materializationConfigs.plots ?? {})
    .filter(([, record]) => record?.action === method && record.options.id === requestId)
    .map(([id]) => id)[0] ?? requestId;
}

// `made` is the request the current plot is compared against to tell what
// its author added: its own options for a revision, its roles alone for a
// switch (appearance it was created with then follows it to the new kind).
const sameWritten = (left, right) => canonicalJSON(left ?? null) === canonicalJSON(right ?? null);

/**
 * The chart as a plot's replacement will meet it: without what steps aside for
 * the rebuild and returns after it. A kind's editor admits its request here.
 */
export function withoutCarriedState(program, ownerId) {
  const followed = retainOverlays(program, ownedClosure(program, ownerId));
  return detachOwnerIntent(retainStatisticalDependents(followed.program, ownerId).program, ownerId).program;
}

// Guide value lists the author gave earlier come through the rebuild as their
// decision, not as a new request: what they show is settled by the axis.
// A rebuild restates the plot's recorded request: the request that asked for
// it is history, the rebuild's own steps are not.
function rebuild(program, ...request) {
  restatesRecordedRequest();
  return withCarriedGuideSamples(program, carried => rebuildPlot(carried, ...request));
}

function rebuildPlot(program, owner, current, operation,
  { action: method, options, kind, roles, made = current.options, authored = program, revised = [] }) {
  const fromChannels = current.kind === undefined ? {} : roleChannels(current.kind, current.roles);
  const toChannels = kind === undefined ? {} : roleChannels(kind, roles);
  const followed = retainOverlays(program, ownedClosure(program, owner.id));
  const retained = retainStatisticalDependents(followed.program, owner.id);
  const fitted = retainRegression(retained.program, owner.id, current.action, method);
  const detached = detachOwnerIntent(fitted.program, owner.id);
  const before = findLayer(detached.program, owner.id);
  const source = plotSource(detached.program, owner.id, current.record) ?? current.source;
  const scales = ownScales(detached.program, before, current.record);
  const transforms = ownTransforms(detached.program, owner.id);
  const guides = carriedGuides(program, owner, options.guides, current.kind, kind, turnedChannel(fromChannels, toChannels, made, options));
  let removed = detached.program.removeMark({ target: owner.id });
  const dropped = new Set();
  for (const scale of scales) {
    // A scale something still reads (a label that follows a retained
    // reference) stays; the rebuilt plot meets it again.
    if (findSemanticScale(removed, scale.id) !== undefined && findScaleConsumers(removed, scale.id).length === 0 &&
      !collectResourceReferences(removed, { kind: "scale", id: scale.id }).some(reference => reference.strength === "live")) {
      removed = removed.removeScale({ id: scale.id });
      dropped.add(scale.id);
    }
  }
  const { guides: _guides, ...request } = options;
  void _guides;
  // The data a plot reads is an option like any other: restated, it is what
  // the new plot reads, and the plot it replaces keeps reading its own.
  const restated = request.data !== undefined && request.data !== made.data ? request.data : source;
  const build = (from, name, plotKind, plotRoles, spelled, data = source) => {
    const prepared = plotRoles === undefined ? { program: from, data }
      : summarySource(from, owner, plotKind, plotRoles, data);
    const declared = getWrappedActionMetadata(prepared.program[name])?.options;
    const asked = { ...spelled, id: current.requestId,
      ...(declared !== undefined && !declared.includes("data") || prepared.data === undefined ? {} : { data: prepared.data }) };
    // A position scale the plot shares with other marks (a layered plot reads
    // its source's) is still there once the plot is gone: the same kind of
    // plot made again reads it again.
    const shared = name !== current.action ? [] : ["x", "y"].filter(channel =>
      scaleOf(before, channel) !== undefined && findSemanticScale(prepared.program, scaleOf(before, channel)) !== undefined);
    const built = shared.length === 0 ? prepared.program[name](asked)
      : withPositionScaleBindings(asked, { ...Object.fromEntries(shared.map(channel => [channel, scaleOf(before, channel)])),
        retained: shared }, bound => prepared.program[name](bound));
    if (prepared.summaryId === undefined) return built;
    const id = createdOwner(built, current.requestId, name);
    return withPlotRecord(built, id, { ...plotRecord(built, id), summaryId: prepared.summaryId, depth: 1 });
  };
  const baseline = once(() => {
    const { guides: madeGuides, ...spelled } = made;
    const kept = carriedGuides(program, owner, madeGuides, current.kind, current.kind);
    return build(removed, current.action, current.kind, current.roles, { ...spelled, ...kept });
  });
  let next = build(removed, method, kind, roles, { ...request, ...guides }, restated);
  const ownerId = createdOwner(next, current.requestId, method);
  const after = findLayer(next, ownerId);
  const pairs = [];
  const byRole = current.kind !== undefined && kind !== undefined;
  for (const key of byRole ? ["along", "value"] : POSITION_ENCODING_CHANNELS) {
    const fromChannel = byRole ? fromChannels[key] : key;
    const from = scales.find(scale => scale.id === scaleOf(before, fromChannel));
    // Without roles to go by, the field a scale showed answers for it
    // wherever it now sits (the plot may have been turned, and a scale named
    // by its axis then shows the other field), else a scale the new plot
    // still reads. Only a scale whose field is gone is succeeded by the one
    // in its place.
    const field = before.encoding?.[fromChannel]?.field;
    const sameField = field === undefined ? [] : POSITION_ENCODING_CHANNELS.filter(channel =>
      after.encoding?.[channel]?.field === field && after.encoding[channel].scale !== undefined);
    const toChannel = byRole ? toChannels[key] : (sameField.length === 1 ? sameField[0] : undefined) ??
      POSITION_ENCODING_CHANNELS.find(channel => from !== undefined && scaleOf(after, channel) === from.id) ?? key;
    const to = scaleOf(after, toChannel);
    if (from === undefined || to === undefined) continue;
    pairs.push({ from, to, sameField: byRole ? current.roles[key]?.field === roles[key]?.field
      : before.encoding[fromChannel]?.field === after.encoding[toChannel]?.field });
  }
  // A position scale no role speaks for (the count or probability axis of a
  // plot measured along one field) is succeeded by the scale in its place: the
  // axis no role takes in the new plot, the other one when the plot turned.
  const free = channels => ["x", "y"].filter(channel => !Object.values(channels).includes(channel));
  const [fromFree, toFree] = [free(fromChannels), free(toChannels)];
  for (const channel of byRole ? POSITION_ENCODING_CHANNELS : []) {
    const from = scales.find(scale => scale.id === scaleOf(before, channel));
    const place = fromFree.length === 1 && toFree.length === 1 && channel === fromFree[0] ? toFree[0] : channel;
    const to = scaleOf(after, place);
    if (from === undefined || to === undefined || pairs.some(pair => pair.from.id === from.id || pair.to === to)) continue;
    pairs.push({ from, to, sameField: before.encoding[channel]?.field === after.encoding[place]?.field });
  }
  // A palette or legend scale answers to its id, whatever the kind.
  const positioned = new Set(POSITION_ENCODING_CHANNELS.map(channel => scaleOf(before, channel)).filter(Boolean));
  for (const from of scales) {
    if (positioned.has(from.id) || findSemanticScale(next, from.id) === undefined) continue;
    pairs.push({ from, to: from.id, position: false,
      sameField: fieldReading(before, from.id) === fieldReading(after, from.id) });
  }
  // A rebuild of the same kind compares like with like: where it differs from
  // the unrevised rebuild, the request being applied decided.
  const decides = method === current.action;
  next = carryScaleSettings(next, pairs.filter(pair => dropped.has(pair.from.id)), baseline, decides);
  // Guides follow the role their scale showed. A replaced scale without a
  // counterpart showed a role the new plot has no place for.
  const shown = new Map(scales.filter(scale => !dropped.has(scale.id)).map(scale => [scale.id, { id: scale.id, sameField: true }]));
  for (const pair of pairs) if (pair.position !== false) shown.set(pair.from.id, { id: pair.to, sameField: pair.sameField });
  const replaced = new Set(scales.filter(scale => positioned.has(scale.id)).map(scale => scale.id));
  const scaleMap = { get: id => replaced.has(id) ? shown.get(id) : { id, sameField: true } };
  next = showCarriedGuides(next, program, { layer: owner, ownerId, scales: scaleMap, stated: options.guides });
  next = reattachOwnerIntent(next, detached.intent, operation, { baseline, owner: ownerId, scales: scaleMap, revised,
    sourceReplaced: request.data !== undefined && request.data !== made.data, decides,
    series: kind === undefined ? undefined : seriesField(kind, roles) });
  next = restoreRegression(next, fitted.regressions,
    { owner: ownerId, operation, fromAxis: fromChannels.value, toAxis: toChannels.value });
  next = restoreStatisticalDependents(next, retained.references, {
    fromAxis: fromChannels.value ?? "y", toAxis: toChannels.value ?? fromChannels.value ?? "y", fallbackSource: ownerId,
    scales: scaleMap, operation
  });
  // A legend whose series was put down with the request (`color: false`) was
  // not taken away by the author: the chart as shown says what was removed.
  next = removeRevivedGuides(next, authored, baseline, ownedClosure(program, owner.id), scaleMap, revised);
  next = carryOwnTransforms(next, transforms, ownerId, baseline, operation);
  next = restoreOverlays(next, followed.overlays, { owner: ownerId, operation });
  const record = plotRecord(next, ownerId);
  return record === undefined || roles === undefined ? next : withPlotRecord(next, ownerId, { ...record, roles });
}

// A revision names roles in the words the author has: a bar's `value`, a
// dot's `aggregate`, a measure as `{ field, aggregate }`. Words the plot's
// create action does not take are read as roles, and what they change is
// written in that action's own spelling (`worded`, in the plot's orientation
// as it stands) beside the options stated literally; a summary stated inside
// the value is moved to the option the action has for it.
function inOwnWords(kind, current, changes, owner, operation) {
  const definition = PLOT_KINDS[kind];
  const lifted = definition.summarized === undefined ? changes
    : liftMeasure(measureRevision(changes), operation, definition.summarized);
  // The kind's own summary option is a role word too: the request stays one
  // the kind can draw (counted rows read no measure).
  const summary = definition.statistics === undefined ? undefined : lifted[definition.summarized];
  const shared = sharedRoles(kind, lifted, current.context) ?? (!isStatistic(summary) ? undefined : {
    words: [definition.summarized], roles: { aggregate: summary },
    rest: Object.fromEntries(Object.entries(lifted).filter(([word]) => word !== definition.summarized))
  });
  if (shared === undefined) return { literal: lifted, worded: {} };
  const roles = mergeRoles(current.roles, shared.roles);
  // A value restated by field alone keeps the summary it is drawn with.
  if (shared.roles.value !== undefined && shared.roles.value.aggregate === undefined &&
      shared.roles.aggregate === undefined && current.roles.value?.aggregate !== undefined) {
    roles.value = { ...shared.roles.value, aggregate: current.roles.value.aggregate };
  }
  let before, after;
  try { before = definition.write(current.roles); after = definition.write(roles); }
  catch { return { literal: lifted, worded: {} }; }
  const own = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!sameWritten(before[key], after[key])) own[key] = after[key];
  }
  const restated = Object.entries(shared.roles).some(([role, read]) => role === "aggregate"
    ? current.roles.value?.aggregate !== read : !sameWritten(current.roles[role], roles[role]));
  if (Object.keys(own).length === 0 && restated) {
    throw annotateError(new Error(
      `${operation} cannot state ${shared.words.map(word => `"${word}"`).join(", ")} on "${owner.id}": ` +
      `${unsummarized(definition)} switchMark({ target: "${owner.id}", to, aggregate }) draws it as a kind that summarizes.`
    ), { code: "incompatible-resource", reason: "no-such-role", target: owner.id, optionPath: shared.words[0], use: "switchMark" });
  }
  return { literal: shared.rest, worded: own };
}

// `color: false` (or a series option withdrawn) puts the plot's series down,
// whichever way it came: named in the request or bound after creation with
// encodeColor or encodeGroup. A series bound after creation is not part of the
// request a rebuild starts from, so it is taken off before the rebuild and is
// not carried as an authored encoding.
// A measure restated without its field (`value: { aggregate }`) revises the
// statistic of the value the plot has; with "count" it counts rows instead.
function measureRevision(changes) {
  const value = changes.value;
  if (!isPlainObject(value) || Object.hasOwn(value, "field") || Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, "aggregate") || value.aggregate === "count" || Object.hasOwn(changes, "aggregate")) return changes;
  const { value: _value, ...rest } = changes;
  void _value;
  return { ...rest, aggregate: value.aggregate };
}

// Where a revision states the value's statistic, in the words it used. Two
// places that state different statistics leave nothing to draw: refused.
function statisticPath(kind, changes, owner, operation) {
  const definition = PLOT_KINDS[kind];
  // A kind's own option of that name that is no statistic (a raincloud's
  // summary component) is not one.
  const own = definition.statistics === undefined ? definition.summarized : undefined;
  // `summary` is also the name of other options (a box plot's precomputed
  // columns): there only a statistic is one. `aggregate` always is.
  const paths = [...new Set(["aggregate", "summary", definition.summarized])]
    .filter(key => key !== undefined && key !== own && Object.hasOwn(changes, key) &&
      (key === "aggregate" || isStatistic(changes[key]) || changes[key] === null));
  for (const key of new Set(["value", roleOption(kind, "value")])) {
    // In a kind's own option, `aggregate` may name something else (a box
    // plot's summary columns); there only a statistic is one.
    const stated = isPlainObject(changes[key]) && Object.hasOwn(changes[key], "aggregate") ? changes[key].aggregate : undefined;
    if (key !== undefined && stated !== undefined && (key === "value" || isStatistic(stated) || stated === null)) {
      paths.push(`${key}.aggregate`);
    }
  }
  const values = paths.map(path => statedStatistic(changes, path).value);
  const other = values.findIndex(value => !sameWritten(value, values[0]));
  if (other !== -1) {
    throw annotateError(new Error(
      `${operation} states the statistic of "${owner.id}" twice: ${paths[0]} ${canonicalJSON(values[0])} and ` +
      `${paths[other]} ${canonicalJSON(values[other])}. State it once: ${operation}({ ${operation === "switchMark" ? `to: "${kind}", ` : ""}aggregate: ${canonicalJSON(values[other])} }).`
    ), { code: "invalid-option", reason: "statistic-stated-twice", target: owner.id, optionPath: paths[other], use: operation });
  }
  return paths[0];
}

function statedStatistic(changes, path) {
  if (path === undefined) return { stated: false };
  const [key, inner] = path.split(".");
  return { stated: true, value: inner === undefined ? changes[key] : changes[key][inner] };
}

function describeStatistic(value) {
  if (value === false) return "no statistic (false)";
  if (value === null) return "null";
  if (isPlainObject(value)) return `the statistic ${canonicalJSON(value)}`;
  return `the statistic "${value}"`;
}

/**
 * A statistic a revision states takes effect or is refused: one the kind
 * cannot draw names what it draws. `previous` is the plot's statistic now.
 */
function assertStatistic(kind, value, previous, owner, operation, optionPath, { to } = {}) {
  const definition = PLOT_KINDS[kind];
  const statistics = definition.statistics;
  const call = operation === "changeAggregate" ? "changeAggregate({ to: "
    : `${operation}({ ${to === undefined ? "" : `to: "${to}", `}aggregate: `;
  if (statistics === undefined) {
    // A kind that summarizes rows into its own dataset first draws the
    // statistic a plot is handed over with, and keeps drawing one it has.
    if (definition.aggregates === false && (previous !== undefined || to !== undefined) &&
      isStatistic(value) && value !== false) return;
    throw annotateError(new Error(
      `${operation} cannot state ${describeStatistic(value)} on "${owner.id}": ` +
      `${unsummarized(definition)} switchMark({ target: "${owner.id}", to, aggregate }) draws it as a kind that summarizes.`
    ), { code: "incompatible-resource", reason: "no-such-role", target: owner.id, optionPath, use: "switchMark" });
  }
  const { operations, candidates } = kindStatistics(kind);
  // A part-of-whole kind says why a mean is not a part of its whole.
  if (drawsStatistic(kind, value) || definition.totals === true && typeof value === "string") return;
  throw annotateError(new Error(
    `${operation} cannot draw "${owner.id}" with ${describeStatistic(value)}: a ${kind} plot draws ` +
    `${statistics.operations === undefined ? "an aggregate operation or parameter object" : operations.map(name => `"${name}"`).join(", ")}` +
    `${statistics.none ? ", or false for none" : ""}. Name one in the same call: ${call}"${operations[0]}" }).`
  ), { code: "invalid-value", reason: "statistic-unsupported", target: owner.id, optionPath, candidates, use: operation });
}

// The field a request names as the series, under any series word.
function statedSeries(changes) {
  for (const key of SERIES_OPTIONS) {
    const value = changes[key];
    const field = typeof value === "string" ? value : isPlainObject(value) ? value.field : undefined;
    if (typeof field === "string") return field;
  }
  return undefined;
}

// A kind that draws one mark per category has no series: a request to
// separate its marks by another field is refused, the same whichever call
// asked (editPlot, its own editor, an encoder). A part-of-whole kind says its
// sectors cannot keep a series; the others that they have none. The refusal
// names the call that draws the series: the plot as the kind that has one,
// and for a kind that slices by its category, that category in its place.
function seriesRefusal(program, owner, kind, field, operation) {
  const definition = PLOT_KINDS[kind];
  const to = definition.seriesKind;
  const call = workingCall(program, [
    to === undefined ? undefined : { action: "switchMark", options: { target: owner.id, to, color: field } },
    definition.totals === true ? { action: "editPlot", options: { target: owner.id, category: field } } : undefined
  ]);
  return annotateError(new Error(
    `${operation} cannot separate the marks of "${owner.id}" by "${field}": a ${kind} plot draws one mark per ` +
    `category and has no series.${call === undefined ? "" : ` Use ${callText(call)}.`}`
  ), { code: "incompatible-resource", reason: definition.totals === true ? "series-not-kept" : "no-series",
    field, channel: "color", ...useDetails(call), target: owner.id });
}

// `false` in a series word, or a series option withdrawn, puts the series
// down; `words` are the series words whose `false` says so for the kind.
function putsSeriesDown(changes, words = SERIES_OPTIONS) {
  return SERIES_OPTIONS.some(key => words.includes(key) && changes[key] === false ||
    Object.hasOwn(changes, key) && changes[key] === undefined);
}

// Only a field of the data the plot reads is a series: a colour or group the
// kind derives for itself (a horizon's bands) is its own drawing and stays.
// `color: false` leaves no field colour, the category's included.
function withoutLiveSeries(program, ownerId, along, source) {
  let next = program;
  for (const channel of ["color", "group"]) {
    const encoding = findLayer(next, ownerId)?.encoding?.[channel];
    if (typeof encoding?.field === "string" && (channel === "color" || encoding.field !== along?.field) &&
      columnOf(next, source, encoding.field) !== false) {
      try { next = next.removeEncoding({ target: ownerId, channel }); } catch { /* the plot's own request holds it */ }
    }
  }
  return next;
}

function replaceOptions(options, changes) {
  const next = { ...options };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete next[key]; else next[key] = value;
  }
  return next;
}

// Options that name a field of the plot's data. A field the data does not
// have is refused before the plot is taken apart, in the words of the request
// (the create action the plot is rebuilt through would name itself).
const FIELD_OPTIONS = Object.freeze([
  "category", "value", "x", "y", "theta", "radius", "groupBy", "split", "field", "start", "end", "weight"
]);

function assertStatedFields(program, changes, source, operation, fields) {
  if (typeof changes.data === "string" && findDataset(program, changes.data) === undefined) {
    throw annotateError(new Error(`${operation} data "${changes.data}" is not a dataset of this chart; create it with createData first.`),
      { code: "missing-resource", resourceId: changes.data, optionPath: "data", use: "createData" });
  }
  const data = typeof changes.data === "string" ? changes.data : source;
  const rows = findDataset(program, data)?.values;
  if (!fields || !Array.isArray(rows) || rows.length === 0) return;
  for (const key of FIELD_OPTIONS.filter(option => Object.hasOwn(changes, option))) {
    const value = changes[key];
    const fields = (Array.isArray(value) ? value : [value])
      .map(entry => typeof entry === "string" ? entry : isPlainObject(entry) ? entry.field : undefined);
    for (const field of fields) {
      if (typeof field !== "string" || field.length === 0 || field.startsWith("__") || columnOf(program, data, field) !== false) continue;
      throw annotateError(unavailableField(`${operation} ${key} field "${field}" is not a column of its data.`, rows, field),
        { optionPath: key });
    }
  }
}

function mergePlotRevision(program, owner, current, revision, operation, whole) {
  const { kind } = current;
  // The shared role words, read the way the plot's create action reads them.
  const restated = restateRoleWords(program, current.action, revision,
    { ...current.options, data: current.options.data ?? current.source }, owner.id, operation);
  const { literal: { orientation, ...literal }, worded } = kind === undefined
    ? { literal: restated, worded: {} } : inOwnWords(kind, current, restated, owner, operation);
  // A bar of two numeric positions takes the word in its own sense. A bar
  // binned along one position stands on its bins as on categories, and turns.
  const turns = orientation !== undefined && kind !== undefined &&
    !(kind === "bar" && !isDiscrete(current.roles.along) && binnedPositionChannel(owner) === undefined);
  // An editor that settled each option's whole new value states it as such;
  // otherwise a stated object is merged into the option it revises.
  const merge = whole ? replaceOptions : mergeOptions;
  // `false` in a series word (`color: false`, `groupBy: false`) puts the
  // series down, by whichever options the kind spells it, on every kind. A
  // word whose `false` the kind reads itself (a regression's one fit) keeps it.
  const down = seriesFalseWords(current.action);
  if (!whole && down.some(key => literal[key] === false)) {
    for (const key of new Set([...down.filter(option => literal[option] === false),
      ...(kind === undefined ? roleEntry(current.action)?.series ?? [] : Object.keys(splitOptions(kind, "") ?? {}))])) {
      literal[key] = undefined;
    }
  }
  // Roles restated in shared words are the plot's roles before it turns: the
  // turn then carries them to the other axis. A position stated literally is
  // the position of the plot as it will be.
  const merged = turns
    ? merge(orientedOptions(kind, current.roles, merge(current.options, worded), orientation, owner, operation), literal)
    : merge(current.options, { ...literal, ...worded, ...(orientation === undefined ? {} : { orientation }) });
  if (!whole) restateSeries(current.action, { ...literal, ...worded }, merged,
    findDataset(program, merged.data ?? current.source)?.values);
  // Positions a turn moved replace the options they land on.
  const options = turnedAxisScales(kind, current, literal,
    (restated[WHOLE_OPTIONS] ?? []).reduce((next, key) => replaceOptions(next, { [key]: restated[key] }), merged));
  return { options, down, turns, orientation };
}

function revisedPlotOptions(program, owner, current, changes, operation, whole) {
  const { kind } = current;
  const revision = measureRevision(changes);
  const statisticWord = kind === undefined ? undefined : statisticPath(kind, revision, owner, operation);
  const asked = statedStatistic(revision, statisticWord);
  if (asked.stated && !sameWritten(asked.value, current.roles.value?.aggregate) &&
    (asked.value === null || PLOT_KINDS[kind].statistics === undefined)) {
    assertStatistic(kind, asked.value, current.roles.value?.aggregate, owner, operation, statisticWord);
  }
  const { options, down, turns, orientation } = mergePlotRevision(program, owner, current, revision, operation, whole);
  const readRoles = kind === undefined ? undefined : PLOT_KINDS[kind].read(options, current.context);
  const roles = kind === undefined ? undefined
    : { ...mergeRoles(current.roles, readRoles),
      ...(turns ? { orientation } : {}) };
  if (asked.stated && asked.value !== undefined && !sameWritten(asked.value, current.roles.value?.aggregate)) {
    assertStatistic(kind, asked.value, current.roles.value?.aggregate, owner, operation, statisticWord);
  }
  const series = statedSeries(changes);
  if (kind !== undefined && series !== undefined && !drawsSeries(kind) && series !== roles.along?.field &&
    splitsCategories(findDataset(program, options.data ?? plotSource(program, owner.id) ?? owner.data)?.values,
      roles.along?.field, series)) {
    throw seriesRefusal(program, owner, kind, series, operation);
  }
  const plain = putsSeriesDown(changes, down);
  // A series explicitly replaced or cleared must not reappear after a switch.
  if (roles && (plain || SERIES_OPTIONS.some(key => Object.hasOwn(changes, key))) && readRoles?.series === undefined) {
    delete roles.series;
  }
  return { options, roles, plain };
}

function revisedPlotChannels(owner, current, changes, options, plain) {
  // A colour or group the request names (or puts down) is the request's: it decides over one authored since,
  // a constant colour included.
  // A constant the request paints with on the property the colour drives (a
  // box's `box.fill`) is said after the colour, and replaces it as a constant
  // said after an encoding does on any mark.
  const repaints = !Object.hasOwn(changes, "color") && paintsColour(changes, colorProperty(undefined, owner).property);
  if (repaints && options.color !== undefined) options.color = undefined;
  // A group the plot kept from its own colour series (a line coloured by a
  // constant keeps its separate paths) is the library's, not the author's: a
  // colour the request names replaces it, as it replaces the series it kept.
  const keptSeries = typeof current.record?.options?.color === "string" &&
    owner.encoding?.group?.field === current.record.options.color && owner.encoding?.color?.field === undefined;
  if (plain) return ["color", "group"];
  const revised = [];
  if (Object.hasOwn(changes, "color")) revised.push("color");
  if (Object.hasOwn(changes, "groupBy")) revised.push("group");
  if (repaints) revised.push("color");
  if (keptSeries && Object.hasOwn(changes, "color")) revised.push("group");
  return revised;
}

/**
 * The one plot revision: the plot is made again with the stated options merged
 * into the ones it was made with, and everything authored on it since comes
 * through. `editPlot` is this revision; a kind's own editor validates its
 * request in its own words and then makes the same revision under its name.
 */
export function revisePlot(program, owner, said, operation, { whole = false } = {}) {
  const current = currentPlot(program, owner, operation);
  const changes = inKindWords(current.action, withoutNullSeries(said));
  // A kind with shared roles reads these options as fields of its rows (a
  // wide radar's category names a column it makes, and is its own reading).
  assertStatedFields(program, changes, current.source, operation, current.kind !== undefined);
  const { kind } = current;
  const { options, roles, plain } = revisedPlotOptions(program, owner, current, changes, operation, whole);
  const from = plain ? withoutLiveSeries(program, owner.id, current.roles?.along, current.source) : program;
  const revised = revisedPlotChannels(owner, current, changes, options, plain);
  try {
    withRevisedGuides(changes.guides, () =>
      admitRevision(program, owner, current.action, { data: current.source, ...options }, operation));
    return withRevisedGuides(changes.guides, () => rebuild(from, findLayer(from, owner.id), current, operation,
      { action: current.action, options, kind, roles, authored: program, revised }));
  } catch (error) {
    const mistyped = fieldTypeRefusal(program, error, changes, current, owner, operation);
    if (mistyped !== undefined) throw mistyped;
    // An option the plot's create action does not take is refused in the
    // words of the request that named it.
    const details = getErrorDetails(error);
    if (details?.code !== "invalid-option" || details.reason !== undefined && details.reason !== "unknown-option" ||
        details.operation !== current.action || typeof details.optionPath !== "string" ||
        details.optionPath.includes(".") || !Object.hasOwn(changes, details.optionPath)) throw error;
    // A role word the kind has no role for is said as every kind says it: no
    // such role, with the options the plot's create action takes.
    const takes = (Object.hasOwn(ACTION_OPTIONS, current.action) ? ACTION_OPTIONS[current.action] : [])
      .map(([name]) => name).filter(name => !["id", "target", "data"].includes(name));
    const role = ROLE_WORDS.includes(details.optionPath);
    throw annotateError(new Error(`${operation} option "${details.optionPath}" is not available for ${kind ?? "this"} plots; ` +
      `the options are those of ${current.action}.`, { cause: error }),
    { code: role ? "incompatible-resource" : "invalid-option", reason: role ? "no-such-role" : "unknown-option",
      optionPath: details.optionPath, target: owner.id, candidates: takes });
  }
}

// On a kind whose series is one field drawn in its own colour (each curve of
// a density or an ECDF is one group, and its colour names that group), the
// series words name one role: a series the request states in one of them is
// the series every recorded word named, so a coloured series stays coloured
// and a grouped one takes the new field as a whole. On a kind that groups
// within its colours (a line's paths), a colour the request names that the
// recorded groups would split is the series: the groups give way to it.
function restateSeries(action, stated, merged, rows) {
  const entry = roleEntry(action);
  const words = entry?.series ?? [];
  const named = words.filter(word => Object.hasOwn(stated, word) && stated[word] !== undefined && stated[word] !== false);
  if (named.length !== 1) return;
  const field = stated[named[0]];
  if (entry.oneSeries === true) {
    // A colour channel states its field with how it is drawn; the other words
    // name the field alone, and keep how they were drawn.
    const name = isPlainObject(field) ? field.field : field;
    for (const word of words) {
      if (word === named[0] || merged[word] === undefined || merged[word] === false) continue;
      merged[word] = isPlainObject(merged[word]) ? { ...merged[word], field: name } : name;
    }
    return;
  }
  if (named[0] === "color" && words.includes("groupBy") && groupGivesWayToColor(rows, merged.groupBy, field)) merged.groupBy = undefined;
}

// A role given a field of another type than the one it reads (words where it
// measures) is that mistake, in the words of the request, whichever part of
// the rebuild found it (charts/fieldFit.js). The type the role reads is the
// type of the field it had; a role that had none reads the type a column of
// another type is taken with. Nothing was taken apart.
let probingFieldType = false;
function fieldTypeRefusal(program, error, changes, current, owner, operation) {
  const details = getErrorDetails(error);
  // A refusal that already says what is wrong (a regression that needs two
  // quantitative positions, and the call that takes it off) is the answer,
  // not a type mistake: only an untyped or generic refusal is said here.
  if (probingFieldType || details?.use !== undefined ||
    (details?.reason !== undefined && details.reason !== "bad-value") ||
    (details?.code === "invalid-option" && details.reason !== "bad-value")) return undefined;
  const rows = findDataset(program, typeof changes.data === "string" ? changes.data : current.source)?.values;
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  const nameOf = value => typeof value === "string" ? value : isPlainObject(value) ? value.field : undefined;
  const target = plotOwner(program, owner.id);
  for (const key of FIELD_OPTIONS.filter(option => Object.hasOwn(changes, option))) {
    // A type the author states is the author's: the refusal of that type stands as the action gives it.
    if (isPlainObject(changes[key]) && changes[key].fieldType !== undefined) continue;
    const field = nameOf(changes[key]);
    const was = nameOf(current.options[key]);
    if (typeof field !== "string" || field === was) continue;
    const holds = fieldTypeOf(rows, field);
    const recorded = typeof was === "string" ? fieldTypeOf(rows, was) : undefined;
    if (recorded !== undefined && recorded === holds) continue;
    // The type the role reads is the one a column of it is taken with, in
    // the same request: the recorded field's type, or, for a role the plot
    // had no field in, the first other type that is.
    probingFieldType = true;
    try {
      for (const type of recorded === undefined ? ["quantitative", "nominal", "temporal"].filter(type => type !== holds) : [recorded]) {
        const taken = columnsOfType(rows, type, [field]).slice(0, 4).filter(column => {
          try { program[operation]({ ...changes, target, [key]: column }); return true; } catch { return false; }
        });
        if (taken.length > 0) {
          return fieldTypeRefused({ operation, target, key, field, holds, reads: type, rows, cause: error,
            candidates: taken, only: true });
        }
      }
    } finally {
      probingFieldType = false;
    }
  }
  return undefined;
}

// A role said in the shared word a kind renames (a heatmap's category is its
// x) restates the kind's own word: the edit replaces it, as the word itself would.
function inKindWords(action, changes) {
  const rename = roleEntry(action)?.rename ?? {};
  const said = Object.entries(rename).filter(([word, own]) => Object.hasOwn(changes, word) && !Object.hasOwn(changes, own));
  if (said.length === 0) return changes;
  const next = { ...changes };
  for (const [word, own] of said) {
    if (said.filter(([, other]) => other === own).length > 1) continue;
    next[own] = next[word];
    delete next[word];
  }
  return next;
}

function paintsColour(changes, property, depth = 0) {
  return depth < 2 && Object.entries(changes).some(([key, value]) =>
    isPlainObject(value) ? paintsColour(value, property, depth + 1) : depth > 0 && key === property && typeof value === "string");
}

// A create action admits its request against the chart's frame (one Y scale,
// a coordinate) before it makes its first mark. A revision is admitted the
// same way, against the frame the rebuilt plot will meet once the plot is
// taken away, before anything is taken apart: whichever editor names it.
const ADMISSIONS = new Map();
export function registerPlotAdmission(createAction, admit) {
  ADMISSIONS.set(createAction, admit);
}

function admitRevision(program, owner, createAction, options, operation) {
  const admit = ADMISSIONS.get(createAction);
  if (admit === undefined) return;
  admit(previewMarkRemovalFrame(withoutCarriedState(program, owner.id), owner.id), { ...options, id: owner.id }, operation, owner);
}

/**
 * editPlot and switchMark take the options of a create action — the plot's
 * own, or the new kind's — beside the words every plot answers to. Their
 * vocabulary is therefore a fact of the chart; inspection reads it here.
 * `undefined`: the request names no plot or kind to read it from.
 */
export function restatedPlotOptions(program, operation, { target, to } = {}) {
  try {
    const owner = operation === "switchMark" && to !== undefined ? undefined : resolvePlot(program, target, operation);
    const create = operation === "switchMark"
      ? PLOT_KINDS[resolvePlotKind(to)]?.action
      : currentPlot(program, owner, operation).action;
    return create === undefined ? undefined
      : { create, words: [...new Set([...SHARED_WORDS, ...SERIES_OPTIONS, ...roleWordsOf(create)])],
        ...(owner === undefined ? {} : { owner: owner.id }) };
  } catch {
    return undefined;
  }
}

/**
 * What plot `ownerId` is now, as editPlot and switchMark read it: its kind
 * and its roles (`along`, `value`, `series`, `orientation`). `undefined` when
 * the mark cannot be read as a plot.
 */
export function readPlot(program, ownerId) {
  const owner = findLayer(program, ownerId);
  if (owner === undefined) return undefined;
  try {
    const { kind, roles, action: create } = currentPlot(program, owner, "editPlot");
    return { kind, roles, action: create };
  } catch {
    return undefined;
  }
}

registerPlotReader((program, id) => readPlot(program, id));

/**
 * A kind's own plot editor (editBoxPlot, editViolinPlot, editGradientPlot,
 * editRadarPlot, editEndpointPlot, editECDFPlot, editRaincloudPlot) is editPlot
 * under the kind's name: it finds a plot of its kind (`owner`, which refuses
 * a mark of another kind with the call that edits it) and makes the one plot
 * revision. Its options are its create action's; `restate` reads a kind's own
 * spelling of a change (`weight: false`) into them. Nothing else is the
 * editor's own, so it draws what editPlot draws for the same request.
 */
export function plotKindEditor({ op, description, owner, restate, whole = false }) {
  registerRebuildingEditor(op);
  return action({ op, description }, withGuideLayoutValidation(function (args = {}) {
    const { target, ...given } = args;
    const layer = owner(this, target, op);
    // A part of another plot made by the kind's create action (a raincloud's
    // box) is that plot's to revise.
    if (plotRecord(this, layer.id) === undefined) {
      const root = rootOf(ownership(this), layer.id);
      const record = plotRecord(this, root);
      const use = record === undefined ? "editPlot" : `edit${record.action.replace(/^create/, "")}`;
      throw annotateError(new Error(`${op} cannot revise "${layer.id}" on its own: it is a part of the plot "${root}". ` +
        `Revise that plot: ${hasAction(this, use) ? use : "editPlot"}({ target: "${record?.options.id ?? root}", ... }).`),
      { code: "incompatible-resource", reason: "chart-owned", target: root, resourceId: layer.id,
        use: hasAction(this, use) ? use : "editPlot" });
    }
    if (Object.keys(given).length === 0) {
      throw nothingStated(new Error(`${op} requires at least one option of the plot's create action.`));
    }
    if (Object.hasOwn(given, "id")) {
      throw annotateError(new Error(`${op} keeps the plot's id; a plot is renamed by creating it under the new id.`),
        { code: "invalid-option", optionPath: "id", target: layer.id });
    }
    const changes = restate === undefined ? given : restate(this, given, layer);
    return revisePlot(this, layer, changes, op, { whole });
  }));
}

// A single-role edit and a compound edit share ownership, validation and
// propagation to readers of the same axis. Each is one authored request.
function applyPlotRevision(program, target, changes, operation) {
  const owner = resolvePlot(program, target, operation);
  if (Object.keys(changes).length === 0) {
    throw annotateError(new Error("editPlot requires at least one option of the plot's create action."),
      { code: "invalid-option", target: owner.id });
  }
  if (Object.hasOwn(changes, "id")) {
    throw annotateError(new Error("editPlot keeps the plot's id; a plot is renamed by creating it under the new id."),
      { code: "invalid-option", optionPath: "id", target: owner.id });
  }
  try {
    const revised = revisePlot(program, owner, changes, operation);
    let next = revised;
    for (const { channel, readers, encoding, meaning } of revisedPositionFollowers(program, revised, owner.id)) {
      next = followSharedPosition(next, readers, channel, encoding, meaning);
    }
    return next;
  } catch (error) {
    throw partStyleRefusal(program, target, owner, error) ?? error;
  }
}

export const editPlot = /* @__PURE__ */ action(
  { op: "editPlot", description: "Revise a plot by restating any option it can be created with." },
  withGuideLayoutValidation(function ({ target, ...said } = {}) {
    return applyPlotRevision(this, target, withoutNullSeries(said), "editPlot");
  })
);

function plotRoleChange(op, role, description) {
  return closedAction({ op, description }, ["target", "to"], withGuideLayoutValidation(function ({ target, to }) {
    if (to === undefined) {
      throw annotateError(new Error(`${op} requires a destination in "to".`),
        { code: "invalid-option", reason: "required-option", optionPath: "to", candidates: ["to"] });
    }
    if (role === "orientation" && !ORIENTATIONS.includes(to)) {
      throw annotateError(new Error('changeOrientation requires "horizontal" or "vertical" in "to".'),
        { code: "invalid-option", optionPath: "to", candidates: ORIENTATIONS });
    }
    if (role === "aggregate" && !isStatistic(to)) {
      throw annotateError(new Error('changeAggregate requires an aggregate operation, parameter object or false in "to".'),
        { code: "invalid-value", optionPath: "to" });
    }
    try {
      return applyPlotRevision(this, target, { [role]: to }, op);
    } catch (error) {
      const details = getErrorDetails(error);
      if (details?.optionPath === role || details?.optionPath?.endsWith("." + role) ||
        (role === "aggregate" && details?.reason === "statistic-undefined")) {
        throw restateErrorDetails(error, { ...details, optionPath: "to", operation: op });
      }
      throw error;
    }
  }));
}

export const changeAggregate = /* @__PURE__ */ plotRoleChange(
  "changeAggregate", "aggregate", "Change how the current plot summarizes its measured values."
);
export const changeOrientation = /* @__PURE__ */ plotRoleChange(
  "changeOrientation", "orientation", "Draw the current plot horizontally or vertically."
);

function partStyleRefusal(program, target, owner, error) {
  const details = getErrorDetails(error);
  if (typeof target !== "string" || target === owner.id || details?.reason !== "unknown-option") return undefined;
  const type = findLayer(program, target)?.mark?.type;
  const editor = type === undefined ? undefined : `edit${type[0].toUpperCase()}${type.slice(1)}Mark`;
  if (!hasAction(program, editor)) return undefined;
  return annotateError(new Error(`${error.message} "${target}" is a ${type} mark of "${owner.id}": ` +
    `${editor}({ target: "${target}", ${details.optionPath} }) styles it.`, { cause: error }),
  { ...details, use: editor, target });
}

// The handover reads the destination's words against the source plot's roles.
function transferPlotRoles(current, kind, stated, operation) {
  const definition = PLOT_KINDS[kind];
  // The series is a role like the others: `color: false` hands the plot over
  // without it, whichever option the new kind would have spelled it with.
  const down = seriesFalseWords(definition.action, { handover: true });
  const plain = down.some(key => stated[key] === false);
  const said = Object.fromEntries(Object.entries(stated).filter(([key, value]) =>
    !(down.includes(key) && value === false)));
  // The words every kind understands (category, value, aggregate) are read
  // before the new kind's own options, which name roles before the rest is written.
  const lifted = definition.summarized === undefined ? said : liftMeasure(said, operation, definition.summarized);
  const shared = sharedRoles(kind, lifted, current.context);
  const given = shared === undefined ? lifted : shared.rest;
  const roles = mergeRoles(mergeRoles(current.roles, shared?.roles), definition.read(given, current.context,
    { partial: true, along: definition.needs.along, orientation: current.roles.orientation }));
  if (plain) delete roles.series;
  return { said, given, roles, plain };
}

function resolveSwitchedRoles(program, owner, current, kind, transfer, orientation) {
  const operation = "switchMark";
  const { said, roles } = transfer;
  const definition = PLOT_KINDS[kind];
  // A statistic stated with the switch is drawn by the new kind or refused.
  const revision = measureRevision(said);
  const statisticWord = statisticPath(kind, revision, owner, operation);
  const asked = statedStatistic(revision, statisticWord);
  if (asked.stated && (asked.value !== undefined || definition.statistics === undefined)) {
    assertStatistic(kind, asked.value, current.roles.value?.aggregate, owner, operation, statisticWord, { to: kind });
  }
  // A kind that stands its marks on categories reads a date axis as its
  // dates: each one is a category, as it is when the kind is made afresh.
  if (definition.needs.along === "category" && roles.along?.fieldType === "temporal") {
    roles.along = { field: roles.along.field, fieldType: "nominal" };
  }
  if (orientation !== undefined) {
    orientedOptions(kind, roles, {}, orientation, owner, operation);
    roles.orientation = orientation;
  }
  assertRoles(kind, roles, owner, operation, kind, program, current.source, current.context);
  if (roles.series !== undefined && !drawsSeries(kind)) {
    throw annotateError(new Error(
      `switchMark cannot keep the series "${roles.series.field}" of "${owner.id}": ` +
      `a ${kind} plot draws one mark per category and has no series.` +
      ` Hand the plot over without it: switchMark({ to: "${kind}", color: false }).`
    ), { code: "incompatible-resource", reason: "series-not-kept", use: "switchMark", target: owner.id,
      field: roles.series.field });
  }
  return roles;
}

export const switchMark = /* @__PURE__ */ action(
  { op: "switchMark", description: "Redraw a plot as another kind of plot, keeping its fields and what was authored on it." },
  withGuideLayoutValidation(function (args = {}) {
    const operation = "switchMark";
    const { target, to, orientation, ...written } = args;
    const stated = withoutNullSeries(written);
    const kind = typeof to === "string" ? resolvePlotKind(to) : undefined;
    if (kind === undefined) {
      // A kind of plot switchMark does not redraw is made by its own action.
      const create = typeof to === "string" && to.length > 0 ? `create${to[0].toUpperCase()}${to.slice(1)}Plot` : undefined;
      const made = create !== undefined && hasAction(this, create);
      throw annotateError(new Error(`switchMark to must be one of ${plotKindNames().join(", ")}.` +
        (made ? ` A ${to} plot has roles no other kind hands over; make one with ${create}.` : "")),
      { code: "invalid-option", reason: "bad-value", optionPath: "to", candidates: plotKindNames(), ...(made ? { use: create } : {}) });
    }
    const owner = resolvePlot(this, target, operation);
    const current = currentPlot(this, owner, operation);
    if (current.kind === undefined) {
      throw annotateError(new Error(
        `switchMark cannot redraw "${owner.id}": a ${current.action} plot has no category, value and series ` +
        `to hand to another kind. It switches between ${plotKindNames().join(", ")}.`
      ), { code: "incompatible-resource", reason: "no-shared-roles", target: owner.id, candidates: plotKindNames() });
    }
    const definition = PLOT_KINDS[kind];
    const transfer = transferPlotRoles(current, kind, stated, operation);
    const roles = resolveSwitchedRoles(this, owner, current, kind, transfer, orientation);
    const { given, plain } = transfer;
    const apart = plain ? undefined : seriesField(kind, roles);
    const options = { ...spellRoles(kind, roles, { series: apart !== undefined && drawsSeries(kind) }), ...given,
      ...(current.options.coordinate === undefined || definition.polar === true || PLOT_KINDS[current.kind].polar === true
        ? {} : { coordinate: current.options.coordinate }),
      ...(current.options.guides === undefined ? {} : { guides: current.options.guides }) };
    // A series bound after the plot was made is put down with the request.
    const from = plain ? withoutLiveSeries(this, owner.id, roles.along, current.source) : this;
    return withRevisedGuides(given.guides, () => rebuild(from, findLayer(from, owner.id), current, operation, { action: definition.action, options, kind, authored: this,
      revised: plain ? ["color", "group"] : [],
      // The series is the one the plot was handed over with: a category that
      // separates the marks of a plot without a category axis is still its category.
      roles: { ...mergeRoles(roles, { ...definition.read(options, current.context), series: undefined }),
        ...(orientation === undefined ? {} : { orientation }) },
      made: { ...spellRoles(current.kind, current.roles, { series: seriesField(current.kind, current.roles) !== undefined &&
          drawsSeries(current.kind) }),
        ...(current.options.coordinate === undefined ? {} : { coordinate: current.options.coordinate }),
        ...(current.options.guides === undefined ? {} : { guides: current.options.guides }) } }));
  })
);

// A field encoding appended to a plot whose marks summarize the rows.
//
// A dot, box, density or ECDF plot draws one mark per group of rows, so its
// marks carry the group's columns and not the rest of the source's. Colouring
// such a plot by another source field is a request to draw one mark per value
// of that field too: the plot is rebuilt with the field as its series, by the
// option its create action has for that, and the encoding is then bound on
// marks that can read it. One rule for every channel and every kind; a kind
// that has no series says so.
const SPLITTING_CHANNELS = Object.freeze(["color", "stroke", "size", "shape", "opacity", "strokeWidth", "strokeDash", "group"]);

function columnOf(program, data, field) {
  const rows = findDataset(program, data)?.values;
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  return rows.some(row => row !== null && typeof row === "object" && Object.hasOwn(row, field));
}

function splitRoute(channel) {
  return (program, args, operation) => {
    if (typeof args.field !== "string" || !hasAction(program, "editPlot")) return undefined;
    if (args.target !== undefined && typeof args.target !== "string") return undefined;
    const owners = ownership(program);
    const layer = args.target !== undefined ? findLayer(program, args.target)
      : selectImplicitLayer(program, program.semanticSpec.layers.filter(candidate => isPlot(program, candidate, owners)),
        rootOf(owners, program.context.currentMark));
    const record = layer === undefined ? undefined : plotRecord(program, layer.id);
    const kind = record === undefined ? undefined : plotKindOfAction(record.action);
    // A plot rebuild does not carry a mark visibility recipe: the encoder keeps
    // its own refusal for a mark whose visibility a colour controls.
    if (kind === undefined || findMarkVisibilityDataset(program, layer) !== undefined) return undefined;
    // A kind without a series colours its marks by its category only.
    // A quantitative colour is a sector's own value, not a series; a plot
    // drawn at row level (several marks per category) separates its rows.
    const along = currentPlot(program, layer, operation).roles?.along?.field;
    const rows = findDataset(program, plotSource(program, layer.id, record) ?? layer.data)?.values;
    if (["color", "group"].includes(channel) && !drawsSeries(kind) &&
      !["quantitative", "temporal"].includes(args.fieldType) &&
      columnOf(program, plotSource(program, layer.id, record) ?? layer.data, args.field) === true &&
      args.field !== along && splitsCategories(rows, along, args.field) &&
      (program.graphicSpec.objects[layer.id]?.items?.length ?? 0) <= new Set((rows ?? []).map(row => row?.[along])).size) {
      throw seriesRefusal(program, layer, kind, args.field, operation);
    }
    const source = plotSource(program, layer.id, record);
    // A field the plot's marks do not carry splits it into series. A field
    // that takes the colour from another field (a series to the category, a
    // category to a series, one series to another) changes what the colour
    // means to the plot as well: the plot editor draws both, so both doors do.
    // A group kept from a colour series (the plot's own, or one an encoder
    // bound and a constant colour replaced) stands for that colour.
    const keptFrom = layer.encoding?.group;
    const current = layer.encoding?.[channel]?.field ?? (channel === "color" && typeof keptFrom?.field === "string" &&
      (keptFrom.inferredFrom === "color" || keptFrom.field === record.options?.color)
      ? keptFrom.field : undefined);
    // The colour asked for names a series only when it is discrete: stated so,
    // or a field whose values read as categories, never a summarized measure.
    const discrete = args.aggregate === undefined && (args.fieldType === undefined
      ? source !== undefined && ["nominal", "ordinal"].includes(
        inferFieldTypeOfValues(findDataset(program, source)?.values ?? [], args.field) ?? "nominal")
      : ["nominal", "ordinal"].includes(args.fieldType));
    // Only a colour that names a series or the category re-roles: a measure
    // colour, or a group the author bound beside the colour, stays the
    // encoder's to replace.
    const group = layer.encoding?.group;
    const explicitGroup = typeof group?.field === "string" && group.inferredFrom !== "color" && group.field !== current &&
      group.field !== record.roles?.along?.field;
    const currentDiscrete = layer.encoding?.color === undefined || isDiscrete(layer.encoding.color);
    // Marks that each draw one row take any colour field through the encoder.
    const summarizes = summarizesRows(program, layer, record);
    const keptGroup = layer.encoding?.color?.field === undefined && current !== undefined;
    const rerole = channel === "color" && (summarizes || keptGroup) && discrete && currentDiscrete && !explicitGroup && typeof current === "string" &&
      current !== args.field && source !== undefined && columnOf(program, source, args.field) === true;
    if (!rerole && columnOf(program, layer.data, args.field) !== false) return undefined;
    if (!rerole && (source === undefined || source === layer.data || columnOf(program, source, args.field) !== true)) return undefined;
    const split = args.field === record.roles?.along?.field ? { color: args.field } : splitOptions(kind, args.field);
    // A kind without a series (a heatmap's colour, a rose's sectors) takes
    // the new colour through the encoder as it takes any other.
    if (rerole && split === undefined) return undefined;
    if (split === undefined) {
      throw annotateError(new Error(
        `${operation} cannot read "${args.field}" on "${layer.id}": each mark of this ${kind} plot stands for several rows of ` +
        `"${source}", and a ${kind} plot has no series to separate them by.`
      ), { code: "incompatible-resource", reason: "no-series", target: layer.id, field: args.field });
    }
    let next;
    try {
      next = program.editPlot({ target: layer.id, ...split });
    } catch (error) {
      throw annotateError(new Error(
        `${operation} needs "${args.field}" on the marks of "${layer.id}", each of which stands for several rows of ` +
        `"${source}": ${error.message}`, { cause: error }
      ), { code: "incompatible-resource", reason: "split-unavailable", target: layer.id, field: args.field });
    }
    const { target: _target, ...request } = args;
    void _target;
    // The series option may have bound this channel already; anything else the request says is applied to it.
    if (findLayer(next, layer.id)?.encoding?.[channel]?.field === args.field && Object.keys(request).length === 1) return next;
    return next[operation]({ ...request, target: layer.id });
  };
}

// Whether a plot's marks summarize its rows (they read a summary of the
// plot's data, or aggregate a position) rather than draw one row each.
function summarizesRows(program, layer, record) {
  return plotSource(program, layer.id, record) !== layer.data ||
    Object.values(layer.encoding ?? {}).some(encoding => encoding?.aggregate !== undefined);
}

// Removing the encoding that names the series of a plot is the inverse
// request: the plot is drawn again without its series, as
// `editPlot({ color: undefined })` draws it, and so returns to one mark per
// category rather than keeping marks that nothing tells apart any more (a
// bar's stacked segments become one bar). It holds for every kind whose
// series is spelled by that channel alone and whose marks summarize the
// rows (a summary of the plot's data, or an aggregated position), the marks
// the split above re-roles a colour on. Marks that read the rows themselves
// (a scatter) still tell every row apart without the series: their encoding
// is removed as any other, and the plot is not rebuilt. A kind that also
// groups by the field (density, ECDF) keeps its groups, as it keeps them on
// any other removal.
function unsplitRoute(program, args, operation) {
  if (typeof args.channel !== "string" || !hasAction(program, "editPlot")) return undefined;
  if (args.target !== undefined && typeof args.target !== "string") return undefined;
  const owners = ownership(program);
  const layer = args.target !== undefined ? findLayer(program, args.target)
    : selectImplicitLayer(program, program.semanticSpec.layers.filter(candidate => isPlot(program, candidate, owners)),
      rootOf(owners, program.context.currentMark));
  const record = layer === undefined ? undefined : plotRecord(program, layer.id);
  const kind = record === undefined ? undefined : plotKindOfAction(record.action);
  const field = layer?.encoding?.[args.channel]?.field;
  if (kind === undefined || typeof field !== "string" || findMarkVisibilityDataset(program, layer) !== undefined) return undefined;
  const split = splitOptions(kind, field);
  if (split === undefined || Object.keys(split).length !== 1 || !Object.hasOwn(split, args.channel)) return undefined;
  if (!summarizesRows(program, layer, record)) return undefined;
  if (record.reencoded === true || seriesField(kind, currentPlot(program, layer, operation).roles) !== field) return undefined;
  try {
    return program.editPlot({ target: layer.id, [args.channel]: undefined });
  } catch {
    return undefined;
  }
}

// A plot created with a series has the legend that explains it, and so does a
// plot the series is appended to: the legend of a field encoding follows it,
// by the plot's own guide options, when the plot shows legends. That is, when
// this is the first encoding a legend could explain, or the plot's legends are
// on screen. A plot created with `guides: false` or `legend: false` keeps none,
// and a plot whose legends the author removed stays without them.
const LEGEND_ENCODINGS = Object.freeze(["color", "stroke", "size", "shape", "opacity", "strokeDash"]);

function legendFollows(channel) {
  return (result, { source, args }) => {
    if (source.actionStack.length !== 0 || typeof args.field !== "string") return result;
    const id = typeof args.target === "string" ? args.target : result.context.currentMark;
    const record = typeof id === "string" ? plotRecord(result, id) : undefined;
    const kind = record === undefined ? undefined : plotKindOfAction(record.action);
    const guides = record === undefined ? undefined : shownGuides(kind, record.options.guides);
    if (record === undefined || guides === false || guides?.legend === false) return result;
    const asked = guides?.legend?.channels;
    if (Array.isArray(asked) && !asked.includes(channel)) return result;
    const before = findLayer(source, id);
    const after = findLayer(result, id);
    if (after === undefined || !hasInferableLegend(result, [after])) return result;
    const shown = Object.values(source.guideConfigs.legend ?? {}).some(config => config.target === id);
    const first = before === undefined || LEGEND_ENCODINGS.every(name => before.encoding?.[name]?.scale === undefined);
    if (!first && !shown) return result;
    return followEncodingLegend(result, id, channel, guides?.legend, record.action);
  };
}

// The data a plot reads is an option of its request: binding data to the plot
// is revising that option (editPlot({ data })), so every mark the plot drew
// from its data reads the new data, its summaries recomputed, and a later
// revision starts from it. A part the plot drew is bound on its own
// (dormantDecisions keeps that binding through rebuilds).
function plotDataRoute(program, args) {
  if (typeof args.target !== "string" || typeof args.data !== "string" || !hasAction(program, "editPlot")) return undefined;
  const record = plotRecord(program, args.target);
  if (record === undefined || record.reencoded === true) return undefined;
  // Binding the data the plot already reads states nothing new.
  if (args.data === plotSource(program, args.target)) return program;
  return program.editPlot({ target: args.target, data: args.data });
}

// A position an encoder names with a field of the plot's rows that its marks'
// summary table does not carry (an area summarized per position) is the
// plot's role: the plot is drawn again around it, as editPlot({ x }) draws it.
function positionRoute(channel) {
  return (program, args) => {
    if (typeof args.field !== "string" || !hasAction(program, "editPlot")) return undefined;
    if (args.target !== undefined && typeof args.target !== "string") return undefined;
    const owners = ownership(program);
    const layer = args.target !== undefined ? findLayer(program, args.target)
      : selectImplicitLayer(program, program.semanticSpec.layers.filter(candidate => isPlot(program, candidate, owners)),
        rootOf(owners, program.context.currentMark));
    const record = layer === undefined ? undefined : plotRecord(program, layer.id);
    if (record === undefined || record.reencoded === true || plotKindOfAction(record.action) === undefined) return undefined;
    const source = plotSource(program, layer.id, record);
    if (source === undefined || source === layer.data || columnOf(program, layer.data, args.field) !== false ||
      columnOf(program, source, args.field) !== true) return undefined;
    const { target: _target, ...position } = args;
    void _target;
    return program.editPlot({ target: layer.id, [channel]: Object.keys(position).length === 1 ? args.field : position });
  };
}

export function registerPlotEncodingRules() {
  for (const channel of ["x", "y"]) registerActionRoute(CHANNEL_METHODS[channel], positionRoute(channel));
  for (const channel of SPLITTING_CHANNELS) registerActionRoute(CHANNEL_METHODS[channel], splitRoute(channel));
  registerActionRoute("removeEncoding", unsplitRoute);
  registerActionRoute("bindMarkData", plotDataRoute);
  for (const channel of LEGEND_ENCODINGS) registerActionResultPolicy(CHANNEL_METHODS[channel], legendFollows(channel));
}
