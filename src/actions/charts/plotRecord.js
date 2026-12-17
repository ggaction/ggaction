import { registerActionResultPolicy, registerRequestInvariant, registerRequestTargetReader } from "../../core/action.js";
import { canonicalJSON } from "../../core/contentDigest.js";
import { isPlainObject } from "../../core/immutable.js";
import { ENCODING_CHANNELS, POSITION_ENCODING_CHANNELS } from "../../core/vocabulary.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { findGraphicParent } from "../../grammar/schemas/graphicTree.js";
import { ownership } from "../../selectors/markOwners.js";
import { PLOT_KINDS, isDiscrete, plotKindOfAction, splitOptions, takesPositionOptions } from "./plotKinds.js";
import { reinferLabels } from "../marks/text/carry.js";
import { keepDormantDecisions } from "../marks/dormantDecisions.js";

// Every complete-plot action leaves the request it was created with on the
// owner it created. That one record is what lets any plot be revised or
// switched to another kind later without a per-plot editor: the plot is built
// again from the record with the changed options.
//
// The rule is by name, not by list: an action called create…Plot (and the three
// complete charts named otherwise) that creates a mark owner is a plot creator.

const NAMED_CREATORS = Object.freeze(["createHistogram", "createHeatmap", "createParallelCoordinates"]);
// These place a plot beside or over another; the plot they place records itself.
const COMPOSERS = Object.freeze(["createLayerPlot", "createAdjacentPlot"]);
const CREATOR = /^create[A-Z][A-Za-z0-9]*Plot$/;
const POSITION_ENCODERS = Object.freeze([
  "encodeX", "encodeY", "encodeX2", "encodeY2", "encodeTheta", "encodeR", "encodeXRange", "encodeYRange"
]);

// The record is authoring intent of its own, kept beside the mark's config
// rather than inside it: a kind's config stays exactly what that kind declares.
const recordPath = owner => ["plots", owner];

export function plotRecord(program, owner) {
  return program.materializationConfigs.plots?.[owner];
}

export function withPlotRecord(program, owner, record) {
  return program._withMaterializationConfig(recordPath(owner), record);
}

export function withoutPlotRecord(program, owner) {
  return program._withoutMaterializationConfig(recordPath(owner));
}

// One level of merging: an object option keeps the keys the change does not
// name, a field named as a bare string takes the rest of the object, and
// `undefined` withdraws an option.
// A type stated for one field is not a type of another: an object naming a
// new field takes the rest of the option but leaves the type to be stated or
// inferred for the field it names (FLOW-06: as an encoder does).
const FIELD_BOUND = Object.freeze(["fieldType", "temporalUnit"]);
export function mergeOption(previous, next) {
  if (!isPlainObject(next)) return next;
  if (isPlainObject(previous)) {
    const moved = typeof next.field === "string" && typeof previous.field === "string" && next.field !== previous.field;
    return { ...(moved ? Object.fromEntries(Object.entries(previous).filter(([key]) => !FIELD_BOUND.includes(key))) : previous), ...next };
  }
  if (typeof previous === "string" && !Object.hasOwn(next, "field")) return { field: previous, ...next };
  return next;
}

// Options that say one thing in different words: stating one withdraws the
// others (a histogram's bins are a count, a step, or boundaries).
const EXCLUSIVE_OPTIONS = Object.freeze([Object.freeze(["maxBins", "binStep", "binBoundaries"])]);

export function mergeOptions(options, changes) {
  const merged = { ...options };
  for (const group of EXCLUSIVE_OPTIONS) {
    if (group.some(key => Object.hasOwn(changes, key))) for (const key of group) delete merged[key];
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete merged[key];
    else merged[key] = mergeOption(options[key], value);
  }
  return merged;
}

export function isPlotCreator(name) {
  return !COMPOSERS.includes(name) && (CREATOR.test(name) || NAMED_CREATORS.includes(name));
}

export function rootOf(owners, id) {
  const seen = new Set();
  let root = id;
  while (owners.has(root) && !seen.has(root)) { seen.add(root); root = owners.get(root); }
  return root;
}

// The owner a creator made: the id it was asked for, else the one root the new
// layers share, else the root of the mark it left current.
function createdOwner(result, source, args) {
  const before = new Set(source.semanticSpec.layers.map(layer => layer.id));
  const created = result.semanticSpec.layers.filter(layer => !before.has(layer.id)).map(layer => layer.id);
  if (created.length === 0) return undefined;
  if (typeof args.id === "string" && created.includes(args.id)) return args.id;
  const owners = ownership(result);
  const roots = [...new Set(created.map(id => rootOf(owners, id)))].filter(id => created.includes(id));
  if (roots.length === 1) return roots[0];
  const current = rootOf(owners, result.context.currentMark);
  return created.includes(current) ? current : undefined;
}

function recordCreation(result, { source, operation, args }) {
  const owner = createdOwner(result, source, args);
  if (owner === undefined) return result;
  const datasets = new Set(source.semanticSpec.datasets.map(dataset => dataset.id));
  const scales = new Set(source.semanticSpec.scales.map(scale => scale.id));
  // How many datasets the creator derived between its source and the owner's
  // marks. A count, not ids: a data revision renames them and keeps the chain.
  let depth = 0;
  const seen = new Set();
  for (let id = findLayer(result, owner)?.data; typeof id === "string" && !datasets.has(id) && !seen.has(id);
    id = findDataset(result, id)?.source) {
    seen.add(id);
    depth += 1;
  }
  // The id the creator named its marks from: the one it was given, else what
  // the marks it created share (a raincloud's owner is "<id>Cloud").
  const before = new Set(source.semanticSpec.layers.map(layer => layer.id));
  const created = result.semanticSpec.layers.filter(layer => !before.has(layer.id)).map(layer => layer.id);
  let shared = owner;
  for (const id of created) while (!id.startsWith(shared)) shared = shared.slice(0, -1);
  // A plot is one request. The complete-plot actions it is assembled from
  // (a raincloud's box summary) are its parts, not plots to revise on their own.
  for (const id of created) if (id !== owner) result = withoutPlotRecord(result, id);
  // Graphics the creator drew straight on the Canvas for itself (a gradient
  // plot's density legend). Guides and marks have their own owners; these
  // have only the plot, so its removal takes them.
  const drawn = new Set(Object.keys(source.graphicSpec.objects));
  const legends = Object.keys(result.guideConfigs.legend ?? {}).map(kind => `${kind}Legend`);
  const graphics = Object.entries(result.graphicSpec.objects)
    .filter(([id, object]) => !drawn.has(id) && object.children === undefined &&
      findGraphicParent(result.graphicSpec, id)?.id === "canvas" && !created.includes(id) &&
      !legends.some(prefix => id.startsWith(prefix)))
    .map(([id]) => id);
  return withPlotRecord(result, owner, {
    action: operation,
    options: { ...args, id: typeof args.id === "string" ? args.id : shared.length > 0 ? shared : owner },
    depth,
    ...(graphics.length === 0 ? {} : { graphics }),
    scales: result.semanticSpec.scales.map(scale => scale.id).filter(id => !scales.has(id))
  });
}

// A position bound directly on a recorded plot revises its request. Where the
// create action names that position by its channel (x, y), the record takes
// the new binding as that option; where it names it otherwise (a category, a
// measured field), the record cannot say what the encoder meant and is marked,
// so the plot is read from its mark from then on. Datasets and scales the
// binding derived for the plot (a plot created without positions is completed
// here) are the plot's own.
function recordReencoding(result, { source, operation, args }) {
  if (source.actionStack.length !== 0) return result;
  const target = typeof args.target === "string" ? args.target : result.context.currentMark;
  const owner = rootOf(ownership(result), target);
  const record = plotRecord(result, owner);
  if (record === undefined || record.reencoded === true) return result;
  const channel = { encodeX: "x", encodeY: "y" }[operation];
  const { target: _target, ...binding } = args;
  void _target;
  const named = channel !== undefined && target === owner &&
    (Object.hasOwn(record.options, channel) || takesPositionOptions(record.action));
  const datasets = new Set(source.semanticSpec.datasets.map(dataset => dataset.id));
  const scales = new Set(source.semanticSpec.scales.map(scale => scale.id));
  let derived = 0;
  const seen = new Set();
  for (let id = findLayer(result, owner)?.data; typeof id === "string" && !seen.has(id); id = findDataset(result, id)?.source) {
    seen.add(id);
    if (!datasets.has(id)) derived += 1;
  }
  const previous = record.options[channel];
  return withPlotRecord(result, owner, {
    ...record,
    ...(named ? { options: { ...record.options, [channel]: typeof previous === "string" && binding.field === undefined
      ? { field: previous, ...binding } : previous !== null && typeof previous === "object" ? { ...previous, ...binding } : binding } }
      : { reencoded: true }),
    depth: record.depth + derived,
    scales: [...record.scales, ...result.semanticSpec.scales.map(scale => scale.id)
      .filter(id => !scales.has(id) && !record.scales.includes(id))]
  });
}

// The plot editors revise what the create action of the same name made
// (editBoxPlot, createBoxPlot; editDensity, createDensityPlot); the endpoint
// editor revises its three kinds.
// Their options are options of that create action, so the request they make
// is merged into the record and a later rebuild starts from it.
// An encoder that takes a create action's own options revises that request
// too, so the record and the marks say the same (encodeHistogram restates a
// histogram's field, bins, weight and stack; encodeDensity and encodeHorizon
// the transform they draw).
const FAMILY_EDITORS = Object.freeze({
  editEndpointPlot: ["createDotPlot", "createLollipopPlot", "createDumbbellPlot"],
  encodeHistogram: ["createHistogram"],
  encodeDensity: ["createDensityPlot"],
  encodeHorizon: ["createHorizonPlot"]
});

// Editors that revise a plot by rebuilding it from its record (a kind's own
// plot editor is editPlot under its name): the rebuild writes the record.
const REBUILDING_EDITORS = new Set();
export function registerRebuildingEditor(operation) {
  REBUILDING_EDITORS.add(operation);
}

/** Whether `operation` revises a plot by rebuilding it from its recorded request. */
export function isRebuildingEditor(operation) {
  return REBUILDING_EDITORS.has(operation);
}

function recordRevision(creators, { encoder = false } = {}) {
  return (result, { source, args }) => {
    if (source.actionStack.length !== 0) return result;
    const records = Object.entries(result.materializationConfigs.plots ?? {})
      .filter(([, record]) => creators.includes(record.action));
    if (records.length === 0) return result;
    const owners = ownership(result);
    // An encoder revises the plot of the mark it encoded, which it left current.
    const entry = typeof args.target === "string"
      ? records.filter(([id, record]) => id === args.target || record.options.id === args.target ||
        id === rootOf(owners, args.target))[0]
      : encoder ? records.filter(([id]) => id === rootOf(owners, result.context.currentMark))[0]
        : records.length === 1 ? records[0]
          : records.filter(([id]) => id === rootOf(owners, source.context.currentMark))[0];
    if (entry === undefined) return result;
    // The dataset a plot draws from is read from its marks, not from the record.
    const { target: _target, source: _source, ...changes } = args;
    void _target; void _source;
    return withPlotRecord(result, entry[0], { ...entry[1], options: mergeOptions(entry[1].options, changes) });
  };
}

// A plot's request can describe a part that has actions and a source of its
// own: the regression of a regression plot is fitted to fields and data that
// need not be the points'. A request to such an action is about the part, not
// about the plot's positions. The part's domain reads it: `read(result,
// { source, operation, args })` returns the plot it belongs to (`owner`) and
// that plot's request as it now stands (`options`), or undefined. Whatever
// else the part was told stays the part's own state.
const partRevisions = new Map();
export function registerPlotPartRevision(operation, read) {
  if (typeof operation !== "string" || typeof read !== "function") {
    throw new TypeError("A plot part revision requires an operation name and a function.");
  }
  if (partRevisions.has(operation)) return;
  partRevisions.set(operation, (result, request) => {
    if (request.source.actionStack.length !== 0) return result;
    const revision = read(result, request);
    const record = revision === undefined ? undefined : plotRecord(result, revision.owner);
    if (record === undefined || canonicalJSON(record.options) === canonicalJSON(revision.options)) return result;
    return withPlotRecord(result, revision.owner, { ...record, options: revision.options });
  });
}

// What colours a plot is one answer, the mark's: whichever request changed it
// (encodeColor, removeEncoding, a rebuild), the record states the same series,
// so a later revision or switch starts from the colour the chart shows. A
// colour that is no series (a constant, the category) is authored on the mark.
// Marks of the plot's own summary are split by the fields they carry.
const fieldOf = value => typeof value === "string" ? value : value?.field;
export function keepColorDecision(result) {
  let next = result;
  for (const [owner, record] of Object.entries(result.materializationConfigs.plots ?? {})) {
    const kind = plotKindOfAction(record.action);
    const layer = findLayer(result, owner);
    const split = kind === undefined ? undefined : splitOptions(kind, "");
    if (split === undefined || record.reencoded === true || layer === undefined) continue;
    const live = fieldOf(layer.encoding?.color);
    const stated = fieldOf(record.options.color);
    // Marks drawn from the plot's own summary still split by its series whatever else colours them.
    const source = plotSource(result, owner, record);
    let carried = false;
    for (let id = layer.data; id !== source && typeof id === "string" && !carried; id = findDataset(result, id)?.source) {
      carried = findDataset(result, id)?.values?.some(row => Object.hasOwn(row ?? {}, stated)) === true;
    }
    if (live === stated || live !== undefined && stated !== undefined && carried) continue;
    const along = record.roles?.along?.field ?? PLOT_KINDS[kind].read(record.options,
      { hasField: () => true, fieldType: () => "nominal", orientationOf: () => undefined })?.along?.field;
    // A series is a field that tells the marks apart, by colour or else by group.
    const series = ["color", "group"].map(channel => layer.encoding?.[channel])
      .find(encoding => typeof encoding?.field === "string" && encoding.field !== along && isDiscrete(encoding))?.field;
    if (series === stated) continue;
    const options = mergeOptions(record.options, Object.fromEntries(Object.keys(split).map(key => [key, undefined])));
    const roles = record.roles === undefined ? undefined : { ...record.roles, series: series && { field: series } };
    if (series === undefined) delete roles?.series;
    next = withPlotRecord(next, owner, { ...record, options: series === undefined ? options : { ...options, ...splitOptions(kind, series) },
      ...(roles === undefined ? {} : { roles }) });
  }
  return next;
}

// The mark an untargeted request acted on, for a request addressed to a mark:
// a plot's revision (its editor, a switch, a position encoder), a channel's
// encoder, or the edit action of the mark's own type. It is the one mark the
// request changed, else the one plot whose marks it changed. Layers are
// immutable, so a changed one is a different object.
const plotRevisions = new Set(["editPlot", "changeAggregate", "changeOrientation", "switchMark"]);
const channelEncoders = new Set(ENCODING_CHANNELS.map(channel => `encode${channel[0].toUpperCase()}${channel.slice(1)}`));
export function requestTarget(source, result, operation) {
  const after = new Map(result.semanticSpec.layers.map(layer => [layer.id, layer]));
  const changed = source.semanticSpec.layers.filter(layer => after.get(layer.id) !== layer ||
    source.markConfigs[layer.id] !== result.markConfigs[layer.id] ||
    source.graphicSpec.objects[layer.id] !== result.graphicSpec.objects[layer.id]);
  if (changed.length === 0) return undefined;
  const owners = ownership(source);
  const roots = new Set(changed.map(layer => rootOf(owners, layer.id)));
  if (plotRevisions.has(operation) || channelEncoders.has(operation)) {
    if (changed.length === 1 && channelEncoders.has(operation)) return changed[0].id;
    return roots.size === 1 ? [...roots][0] : undefined;
  }
  const type = changed.length === 1 ? changed[0].mark?.type : undefined;
  return typeof type === "string" && operation === `edit${type[0].toUpperCase()}${type.slice(1)}Mark` ? changed[0].id : undefined;
}

export function registerPlotRecords(ProgramClass) {
  registerRequestInvariant(keepColorDecision);
  registerRequestInvariant(keepDormantDecisions);
  registerRequestInvariant(reinferLabels);
  registerRequestTargetReader(requestTarget);
  const names = Object.getOwnPropertyNames(ProgramClass.prototype);
  for (const name of names) {
    if (!isPlotCreator(name)) continue;
    registerActionResultPolicy(name, recordCreation);
    // editBoxPlot revises createBoxPlot; editDensity revises createDensityPlot.
    for (const editor of new Set([name.replace(/^create/, "edit"), name.replace(/^create/, "edit").replace(/Plot$/, "")])) {
      if (names.includes(editor) && !partRevisions.has(editor)) {
        // An editor that is editPlot under the kind's name records through
        // editPlot's own revision; its request still names one plot.
        if (!REBUILDING_EDITORS.has(editor)) registerActionResultPolicy(editor, recordRevision([name]));
        plotRevisions.add(editor);
      }
    }
  }
  for (const [operation, policy] of partRevisions) {
    if (names.includes(operation)) registerActionResultPolicy(operation, policy);
  }
  for (const [editor, creators] of Object.entries(FAMILY_EDITORS)) {
    if (!names.includes(editor)) continue;
    if (!REBUILDING_EDITORS.has(editor)) {
      registerActionResultPolicy(editor, recordRevision(creators, { encoder: editor.startsWith("encode") }));
    }
    plotRevisions.add(editor);
  }
  for (const name of POSITION_ENCODERS) registerActionResultPolicy(name, recordReencoding);
}

/** The record of the plot a layer is drawn for (its own, or its owner's), with that plot's id. */
export function owningPlotRecord(program, layerId) {
  const owner = rootOf(ownership(program), layerId);
  const record = plotRecord(program, owner) ?? plotRecord(program, layerId);
  return record === undefined ? undefined : { owner: plotRecord(program, owner) === undefined ? layerId : owner, record };
}

/** Owners that carry a creation record, in layer order. */
export function recordedPlots(program) {
  return program.semanticSpec.layers.filter(layer => plotRecord(program, layer.id) !== undefined);
}

// The dataset a recorded plot draws from now: its layer's data, above the
// final-item filter and every dataset the plot derived for itself. A filter on
// the source, or a revision of it, is therefore what a rebuild starts from.
export function plotSource(program, owner, record = plotRecord(program, owner)) {
  const seen = new Set();
  let remaining = record?.depth ?? 0;
  let id = findLayer(program, owner)?.data;
  while (typeof id === "string" && !seen.has(id)) {
    const dataset = findDataset(program, id);
    if (dataset === undefined) return undefined;
    const filter = dataset.transform?.[0]?.type === "markFilter";
    if (!filter && remaining === 0) return id;
    if (!filter) remaining -= 1;
    seen.add(id);
    id = dataset.source;
  }
  return undefined;
}

export function positionScales(layer) {
  return POSITION_ENCODING_CHANNELS.map(channel => layer?.encoding?.[channel]?.scale).filter(Boolean);
}
