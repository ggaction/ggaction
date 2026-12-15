import { statingReasons } from "./core/refusals.js";
import { datasetName } from "./selectors/datasets.js";
import { hasAction } from "./core/programActions.js";
import { countItemMissingRows, ITEM_MISSING_MARK_TYPES, resolveItemMissing } from "./grammar/itemMissing.js";
import { neighbouringOptionNames, optionRoute, readsInNeighbouringWords } from "./core/optionAliases.js";
import { ADOPTED_LABEL_POLICY } from "./grammar/responsiveLabels.js";
import { layoutAdaptations } from "./materialization/guides/layoutAdaptations.js";
import { resolveTablePlot } from "./materialization/table/plot.js";
import { resolveWaterfallPlot } from "./materialization/waterfall/plot.js";
import { resolveOHLCPlot } from "./materialization/ohlc/plot.js";
import { resolvePyramidPlot } from "./materialization/pyramid/plot.js";
import { resolveProjectionResource } from "./selectors/projections.js";
import { projectionParameters } from "./grammar/geo/projectionDefinition.js";
import { resolveGraphicBounds } from "./layout/canvas.js";
import { findCanvasGraphic } from "./materialization/graphicHierarchy.js";
import { resolveCalendarPlot } from "./materialization/calendar/plot.js";
import { getMarkMaterializationStep } from "./materialization/marks/index.js";
import { appearanceContext, markAppearance, guideAppearance } from "./actions/theme/provenance.js";
import { geoMarkSource } from "./materialization/geo/source.js";
import { collectResourceReferences, coordinateResourceBindings, layerResourceBindings } from "./core/resourceReferences.js";
import { STORED_RESOURCE_KINDS } from "./core/resourceReference.js";
import { findStoredResource } from "./selectors/resources.js";
import { resolveHierarchyPlot } from "./materialization/hierarchy/plot.js";
import { resolveGraphPlot } from "./materialization/graph/plot.js";
import { resolveFlowPlot } from "./materialization/flow/plot.js";
import { resolveContourPlot } from "./materialization/contour/plot.js";
import { hierarchyFacetSource, resolveHierarchyLayerResources } from "./selectors/hierarchy.js";
import { findSelectionPolicy } from "./materialization/selection/policies/index.js";
import { namespaceItemKey } from "./grammar/schemas/graphicIdentity.js";
import { conditionalValues } from "./grammar/conditionalState.js";
import { resolveMarkItems } from "./materialization/selection/policies/index.js";
import { highlightTargets } from "./selectors/selectionTargets.js";
import { resolvePathCommandBounds, unionConcreteGraphicBounds } from "./grammar/schemas/graphicBounds.js";
import { facetUnitTemplate } from "./actions/facets/actions.js";
import { plotComposition } from "./selectors/plotComposition.js";
import { chartOwnedDatasets, datasetEditor, markEditAction, ownedParts, plotOwner, authoredDataset, authoredDatasets, currentAuthoredData } from "./selectors/markOwners.js";
import { overlaySourceReason } from "./grammar/overlay.js";
import { findUpstreamTransform } from "./materialization/dataProvenance.js";
import { planLayerPlot } from "./actions/composition/layerPlan.js";
import { readPlot, restatedPlotOptions } from "./actions/charts/plots.js";
import { isRebuildingEditor, plotRecord } from "./actions/charts/plotRecord.js";
import { plotKindOfAction } from "./actions/charts/plotKinds.js";
import { inferAxisTitleText } from "./actions/guides/axes/titles.js";
import { resolveAdjacentSource } from "./materialization/adjacentSource.js";
import { normalizeActionTargets } from "./grammar/actionTargets.js";
import { resolveGraphicClipBounds, resolveGraphicParentOffset } from "./grammar/schemas/graphicBounds.js";
import { resolveFacetDefinition, resolveFacetGridDefinition } from "./grammar/facets/index.js";
import { APPEARANCE_MARK_TYPES, FIXED_APPEARANCE_MARK_TYPES } from "./core/vocabulary.js";
import { ChartProgram } from "./ChartProgram.js";
import { BasicChartProgram } from "./BasicChartProgram.js";
import { getWrappedActionMetadata, supportsScopedActionTargets } from "./core/action.js";
import { annotateError, getErrorDetails } from "./core/diagnostics.js";
import { cloneAndFreeze, isOwned, isPlainObject } from "./core/immutable.js";
import { equalMeaning, meaningOf, withoutAllocatedIdentity } from "./core/programMeaning.js";
import { encodeValue } from "./persistence/codec.js";
import {
  findDataset,
  hasDatasetOwner,
  resolveDatasetReference
} from "./selectors/datasets.js";
import { findLayer, isChartNoteLayer, resolveEligibleLayer } from "./selectors/layers.js";
import { ownership } from "./selectors/markOwners.js";
import { normalizeCompositionShares } from "./core/compositionScales.js";
import { findSemanticScale } from "./selectors/scales.js";
import { findCoordinate } from "./selectors/coordinates.js";
import { inferDatasetSchema } from "./grammar/datasetSchema.js";
import { BUILTIN_ACTION_DESCRIPTOR_RECORDS } from "./inspectionDescriptors.js";
import { EXPRESSION_FUNCTIONS } from "./grammar/expressionFunctions.js";
import { ownRecord, ownArray } from "./core/ownData.js";
import { walkGraphicSources } from "./grammar/schemas/graphicSources.js";
import { allDormantDecisions, waitingLegendSettings } from "./actions/marks/dormantDecisions.js";

/** Read the immutable, closed expression registry without exposing execution. */
function getExpressionFunctionsRefusing(options = {}) {
  ownRecord(options, "Expression registry options");
  if (Object.keys(options).some(key => key !== "registry") ||
      (Object.hasOwn(options, "registry") && options.registry !== "standard@1")) {
    throw new TypeError("Expression registry must be standard@1.");
  }
  return EXPRESSION_FUNCTIONS;
}

const KINDS = new Set(["data", "mark", "scale", "coordinate", "guide", ...STORED_RESOURCE_KINDS]);
const RESTATING_ACTIONS = new Set(["editPlot", "switchMark"]);
const ACTION_DESCRIPTORS = new Map(BUILTIN_ACTION_DESCRIPTOR_RECORDS.map(
  ([name, options, idOptions, prerequisites, entryPoints, editableVia, layer, wraps, lifecycle]) => [name, {
    options: options.map(([path, required, kind, choices, unit, advanced]) => ({
      path, required, kind,
      ...(choices === null ? {} : { choices }),
      ...(unit === null ? {} : { unit }),
      ...(advanced ? { advanced: true } : {})
    })),
    idOptions,
    prerequisites,
    entryPoints,
    editableVia,
    layer,
    wraps,
    lifecycle
  }]
));

function requireProgram(program, label = "Program") {
  if (!(program instanceof ChartProgram || program instanceof BasicChartProgram)) {
    throw new TypeError(`${label} must be a ggaction program.`);
  }
  if (program.actionStack.length !== 0) throw new Error(`${label} must have a closed action stack.`);
  return program;
}

function atChildPath(program, childPath = []) {
  if (!Array.isArray(childPath)) throw new TypeError("childPath must be an array.");
  let current = program;
  for (const id of childPath) {
    if (typeof id !== "string" || !Object.hasOwn(current.children, id)) {
      throw new Error(`Unknown program child "${String(id)}".`);
    }
    current = current.children[id];
  }
  return current;
}

function validateTarget(target) {
  if (!isPlainObject(target) || !KINDS.has(target.kind) || typeof target.id !== "string" || target.id.length === 0) {
    throw new TypeError("Inspection target requires a supported kind and non-empty id.");
  }
  return target;
}

function findResource(program, target) {
  const current = atChildPath(program, target.childPath);
  if (target.kind === "data") {
    return hasDatasetOwner(current, target.id)
      ? resolveDatasetReference(current, target.id, "Inspection target")
      : findDataset(current, target.id);
  }
  if (target.kind === "mark") return findLayer(current, target.id);
  if (target.kind === "scale") return findSemanticScale(current, target.id);
  if (target.kind === "coordinate") return findCoordinate(current, target.id);
  return target.kind === "guide" ? current.semanticSpec.guides[target.id] : findStoredResource(current, target.kind, target.id);
}

function resourceRef(kind, id, childPath) {
  return { kind, id, ...(childPath?.length ? { childPath: [...childPath] } : {}) };
}

function getPlotCompositionRefusing(program, { target, childPath } = {}) {
  requireProgram(program);
  if (isPlainObject(target)) { childPath = target.childPath; target = target.id; }
  const current = atChildPath(program, childPath);
  const composition = plotComposition(current, target);
  const plot = plotView(current, composition.owner);
  return cloneAndFreeze({ ...composition, ...(plot === undefined ? {} : { plot }) });
}

// The role words every plot answers to, one map for every kind: the field it
// stands on (`category` when discrete, else the position it runs along), the
// measured `value` and its `aggregate`, the series `color`, and `orientation`.
function roleFields(roles) {
  if (roles === undefined) return {};
  const along = roles.along === undefined ? {}
    : { [["nominal", "ordinal"].includes(roles.along.fieldType) ? "category"
      : roles.orientation === "horizontal" ? "y" : "x"]: roles.along.field };
  return {
    ...along,
    ...(roles.value?.field === undefined ? {} : { value: roles.value.field }),
    ...(roles.value?.aggregate === undefined ? {} : { aggregate: roles.value.aggregate }),
    ...(roles.series?.field === undefined ? {} : { color: roles.series.field }),
    ...(roles.orientation === undefined ? {} : { orientation: roles.orientation })
  };
}

// Every mark the plot owns, under the role it plays, parts of parts included.
function plotParts(program, owner) {
  const parts = [], seen = new Set([owner]);
  const visit = id => {
    for (const part of ownedParts(program, id)) {
      if (seen.has(part.id)) continue;
      seen.add(part.id);
      parts.push({ role: part.role, id: part.id, ...(id === owner ? {} : { of: id }) });
      visit(part.id);
    }
  };
  visit(owner);
  return parts;
}

// One plot as the program records it: what it is, where each choice came
// from, and the calls that revise it.
function plotView(program, owner) {
  const layer = findLayer(program, owner);
  if (layer === undefined) return undefined;
  const record = plotRecord(program, owner);
  const read = readPlot(program, owner);
  const kind = record === undefined ? read?.kind : plotKindOfAction(record.action) ?? read?.kind;
  const owned = chartOwnedDatasets(program);
  const parts = plotParts(program, owner);
  const marks = [owner, ...parts.map(part => part.id)];
  const legends = Object.entries(program.guideConfigs.legend ?? {})
    .filter(([, config]) => marks.includes(config?.target)).map(([legend]) => legend);
  const editor = markEditAction(program, owner);
  return {
    id: owner,
    ...(kind === undefined ? {} : { kind }),
    mark: layer.mark?.type,
    recorded: record !== undefined,
    ...(record === undefined ? {} : {
      action: record.action, request: record.options,
      ...(record.reencoded === true ? { reencoded: true } : {})
    }),
    roles: roleFields(read?.roles ?? record?.roles),
    parts,
    data: datasetName(program, authoredDataset(program, layer.data) ?? layer.data),
    ownedData: [...owned.entries()].filter(([, id]) => id === owner).map(([id]) => id),
    scales: record?.scales ?? [...new Set(Object.values(layer.encoding ?? {}).map(encoding => encoding?.scale).filter(Boolean))],
    ...(legends.length === 0 ? {} : { legends }),
    ...(record?.graphics === undefined ? {} : { graphics: record.graphics }),
    edit: {
      ...(editor === undefined ? {} : { plot: editor }),
      ...(kind === undefined || !hasAction(program, "switchMark") ? {} : { switch: "switchMark" }),
      ...(hasAction(program, "removeMark") ? { remove: "removeMark" } : {})
    }
  };
}

/**
 * The plots of a program, in layer order: every mark no other mark owns that
 * is not a note about the chart, with its kind, roles, parts, datasets,
 * scales and legends, and the request it was created with when one was
 * recorded.
 */
function listPlotsRefusing(program, { childPath } = {}) {
  requireProgram(program);
  return cloneAndFreeze(plotsOf(atChildPath(program, childPath), childPath ?? []));
}

function plotIds(program) {
  const owners = ownership(program);
  return program.semanticSpec.layers
    .filter(layer => !owners.has(layer.id) && !layer.derivedBindings?.overlay && !isChartNoteLayer(program, layer))
    .map(layer => layer.id);
}

// A view's own plots, then those of the views it composes (hconcat, vconcat),
// each with the `childPath` that names it: `target: { childPath, id }`. A
// facet draws its source unit in every cell, so its plots are the source's.
function plotsOf(program, path) {
  const own = plotIds(program).map(id => withPath(plotView(program, id), path));
  if (program.compositionSpec === undefined || program.compositionSpec.type === "facet") return own;
  return [...own, ...Object.entries(program.children).flatMap(([id, child]) => plotsOf(child, [...path, id]))];
}

function withPath(entry, path) {
  return path.length === 0 ? entry : { ...entry, childPath: [...path] };
}

const capitalized = word => `${word[0].toUpperCase()}${word.slice(1)}`;

// Every resource of one view, with the call that edits it, the call that
// removes it, and the options that name it in those calls (`address`).
function viewResources(program, path) {
  const has = name => hasAction(program, name) ? name : undefined;
  const calls = (edit, remove, address) => ({
    ...(edit === undefined ? {} : { edit }), ...(remove === undefined ? {} : { remove }), address });
  const entries = [];
  for (const plot of plotIds(program)) {
    const view = plotView(program, plot);
    entries.push({ kind: "plot", id: plot, ...(view.kind === undefined ? {} : { plotKind: view.kind }), mark: view.mark,
      ...calls(view.edit.plot, view.edit.remove, { target: plot }), ...(view.edit.switch === undefined ? {} : { switch: view.edit.switch }) });
  }
  // What still reads a resource: removing it is refused until nothing does.
  const readers = (kind, id) => {
    let references;
    try { references = collectResourceReferences(program, { kind, id }); } catch { return {}; }
    const owners = [...new Set(references.filter(value => value.strength === "live" && value.ownerId !== id).map(value => value.ownerId))];
    return owners.length === 0 ? {} : { usedBy: owners };
  };
  const owners = ownership(program);
  const plots = new Set(plotIds(program));
  for (const layer of program.semanticSpec.layers) {
    if (plots.has(layer.id)) continue;
    const owner = plotOwner(program, layer.id);
    // A part is the plot's: it is revised and removed with its plot.
    const part = owners.has(layer.id) && owner !== layer.id;
    const edit = markEditAction(program, layer.id);
    entries.push({ kind: "mark", id: layer.id, mark: layer.mark?.type,
      ...(part ? { plot: owner } : {}),
      ...(layer.derivedBindings?.overlay ? { overlayOf: layer.derivedBindings.overlay.source } : {}),
      ...calls(part ? markEditAction(program, owner) : edit,
        part ? has("removeMark") : layer.annotationAnchor !== undefined ? has("removeAnnotation") : has("removeMark"),
        { target: part ? owner : layer.id }) });
  }
  const owned = chartOwnedDatasets(program);
  for (const dataset of program.semanticSpec.datasets) {
    const owner = owned.get(dataset.id);
    if (owner !== undefined) {
      entries.push({ kind: "data", id: dataset.id, owner, ...calls(markEditAction(program, owner), has("removeMark"), { target: owner }) });
      continue;
    }
    const editor = datasetEditor(program, dataset.id);
    entries.push({ kind: "data", id: dataset.id, ...(dataset.source === undefined ? {} : { source: dataset.source }),
      ...calls(editor.use, has("removeData"), editor.address ?? { target: dataset.id }),
      ...(editor.address?.target === dataset.id || editor.address === undefined ? {} : { removeOptions: { target: dataset.id } }),
      ...readers("data", dataset.id) });
  }
  for (const scale of program.semanticSpec.scales) {
    entries.push({ kind: "scale", id: scale.id, type: scale.type, ...calls(has("editScale"), has("removeScale"), { target: scale.id }),
      ...readers("scale", scale.id) });
  }
  for (const coordinate of program.semanticSpec.coordinates) {
    entries.push({ kind: "coordinate", id: coordinate.id, type: coordinate.type,
      ...calls(has("editCoordinate"), has("removeCoordinate"), { target: coordinate.id }), ...readers("coordinate", coordinate.id) });
  }
  const guides = program.semanticSpec.guides;
  for (const [axis, value] of Object.entries(guides.axis ?? {})) {
    const named = has(`edit${capitalized(axis)}Axis`);
    entries.push({ kind: "guide", id: `axis.${axis}`, guide: "axis", ...(value?.scale === undefined ? {} : { scale: value.scale }),
      ...calls(named ?? (value?.field === undefined ? undefined : has("editParallelAxis")),
        has(`remove${capitalized(axis)}Axis`) ?? (value?.field === undefined ? undefined : has("removeParallelAxis")),
        named === undefined && value?.field !== undefined ? { field: value.field } : {}) });
  }
  for (const [grid, value] of Object.entries(guides.grid ?? {})) {
    entries.push({ kind: "guide", id: `grid.${grid}`, guide: "grid", ...(value?.scale === undefined ? {} : { scale: value.scale }),
      ...calls(has(`edit${capitalized(grid)}Grid`), has("removeGrid"), {}),
      ...(has("removeGrid") === undefined ? {} : { removeOptions: { [grid]: true } }) });
  }
  for (const [legend, value] of Object.entries(guides.legend ?? {})) {
    const config = program.guideConfigs.legend?.[legend];
    const channel = config?.channels?.[0] ?? legend;
    entries.push({ kind: "guide", id: `legend.${legend}`, guide: "legend", channel,
      ...(config?.target === undefined ? {} : { plot: plotOwner(program, config.target) }),
      ...(value?.title === undefined ? {} : { title: value.title }),
      ...calls(has("editLegend"), has("removeLegend"), { channel }),
      ...(has("removeLegend") === undefined ? {} : { removeOptions: { channels: [channel] } }) });
  }
  if (Object.keys(program.semanticSpec.title ?? {}).length > 0) {
    entries.push({ kind: "guide", id: "title", guide: "title", ...calls(has("editTitle"), has("removeTitle"), {}) });
  }
  for (const resource of program.semanticSpec.resources ?? []) {
    const edit = has(`edit${capitalized(resource.kind)}`) ?? has(`replace${capitalized(resource.kind)}Resource`);
    entries.push({ kind: resource.kind, id: resource.id,
      ...calls(edit, has(`remove${capitalized(resource.kind)}`) ?? has("removeResource"),
        has(`remove${capitalized(resource.kind)}`) === undefined && edit === undefined ? { kind: resource.kind, id: resource.id } : { id: resource.id }) });
  }
  return entries.map(entry => withPath(entry, path));
}

/**
 * Everything a program draws from, by the id the author wrote, with the call
 * that edits it and the call that removes it: plots (as `listPlots` lists
 * them), the marks that are no plot of their own (parts, overlays, notes),
 * datasets, scales, coordinates, guides and stored resources. A composition
 * lists its views' resources with the `childPath` that names each.
 */
function listResourcesRefusing(program, { childPath } = {}) {
  requireProgram(program);
  const visit = (current, path) => [...viewResources(current, path),
    ...(current.compositionSpec === undefined || current.compositionSpec.type === "facet" ? []
      : Object.entries(current.children).flatMap(([id, child]) => visit(child, [...path, id])))];
  return cloneAndFreeze(visit(atChildPath(program, childPath), childPath ?? []));
}

/** Snapshot the native projection view without creating or retaining camera state. */
function getProjectionViewRefusing(program, options = {}) {
  requireProgram(program);
  ownRecord(options, "Projection view options");
  if (Object.keys(options).some(key => !["target", "childPath"].includes(key)) ||
      Object.values(options).some(value => value === undefined)) throw new TypeError("Projection view options require defined target or childPath values.");
  if (options.childPath !== undefined) ownArray(options.childPath, "Projection view childPath");
  const current = atChildPath(program, options.childPath);
  const resource = resolveProjectionResource(current, options.target);
  return cloneAndFreeze({ projection: { kind: "projection", id: resource.id, revision: resource.revision },
    parameters: projectionParameters(resource),
    viewport: findCanvasGraphic(current) === undefined ? null : resolveGraphicBounds(current) });
}

function getDatasetSchemaRefusing(program, { data, childPath } = {}) {
  requireProgram(program);
  const current = atChildPath(program, childPath);
  if (typeof data !== "string" || data.length === 0) {
    throw annotateError(new TypeError("getDatasetSchema requires data: the id of a dataset."), {
      code: "invalid-option", optionPath: "data", candidates: current.semanticSpec.datasets.map(dataset => dataset.id) });
  }
  const dataset = resolveDatasetReference(current, data, "Dataset schema data");
  const schema = dataset.schema ?? inferDatasetSchema(dataset.values ?? []);
  // A dataset a plot made is the plot's: it names the plot and its editor
  // (a field's `lineage.owner` stays the derivation that wrote the field).
  const owner = chartOwnedDatasets(current).get(dataset.id);
  const edit = owner === undefined ? undefined : markEditAction(current, owner);
  return cloneAndFreeze({ data: dataset.id, ...(owner === undefined ? {} : { owner, ...(edit === undefined ? {} : { edit }) }), schema });
}

/**
 * Every built-in action, as the action cards state it: its layer (a step the
 * library's own actions take is "internal"), the entries that offer it, the
 * actions it wraps, its lifecycle, the actions that edit or remove what it
 * makes, and its advanced options.
 */
const ACTION_LIST = Object.freeze([...ACTION_DESCRIPTORS].map(([name, descriptor]) => Object.freeze({
  name,
  layer: descriptor.entryPoints.includes("internal") ? "internal" : descriptor.layer,
  entryPoints: Object.freeze([...descriptor.entryPoints]),
  wraps: Object.freeze([...descriptor.wraps]),
  ...(descriptor.lifecycle === null ? {} : { lifecycle: descriptor.lifecycle }),
  editableVia: Object.freeze([...descriptor.editableVia]),
  advancedOptions: Object.freeze(descriptor.options.filter(option => option.advanced).map(option => option.path))
})));
export function listActions() {
  return ACTION_LIST;
}

function describeActionRefusing(program, { action, target, options = {}, execute } = {}) {
  if (execute !== undefined && typeof execute !== "boolean") throw new TypeError("describeAction execute must be a boolean.");
  // A program is immutable, so the call itself is the check: it is run unless
  // the caller asks for the static checks alone, which cannot say "supported".
  if (execute !== false) return describeExecutedAction(program, { action, target, options });
  return unverifiedUnlessRun(describeStatically(program, { action, target, options }));
}

function unverifiedUnlessRun(description) {
  if (description.applicability !== "supported") return description;
  return cloneAndFreeze({ ...description, applicability: "unverified" });
}

function describeStatically(program, { action, target, options = {} } = {}) {
  requireProgram(program);
  if (!isPlainObject(options)) throw new TypeError("describeAction options must be a plain object.");
  if (isPlainObject(options.target) || Array.isArray(options.target)) {
    requireProgram(program);
    if (target !== undefined) throw new Error("Use one inspection target or explicit action target selectors, not both.");
    if (!supportsScopedActionTargets(program.constructor, action)) return cloneAndFreeze({ version: 1, action, applicability: "unsupported",
      parameterDefinitions: [], requirements: [], checks: [], findings: [{ severity: "info", code: "unsupported-combination", reason: "entry-point", message: "Scoped action targets require a Full domain action." }] });
    const { target: selected, ...rest } = options;
    const selections = normalizeActionTargets(selected);
    const results = selections.map(selection => {
      let view = program;
      for (const id of selection.childPath) {
        if (view.compositionSpec?.type === "facet") throw new Error("Facet cells follow their source; use editFacetSource for persistent edits.");
        view = atChildPath(view, [id]);
      }
      if (selection.facetSource) {
        if (view.compositionSpec?.type !== "facet") throw new Error("facetSource requires a facet view.");
        view = facetUnitTemplate(view, true);
      }
      if (view.compositionSpec?.type === "facet" && selection.id !== undefined) throw new Error("Target a facet source through editFacetSource.");
      const reference = selection.id === undefined || action.includes("CompositionChild") ? undefined
        : { kind: "mark", id: selection.id };
      return describeStatically(view, { action, target: reference,
        options: { ...rest, ...(selection.id === undefined ? {} : { target: selection.id }) } });
    });
    const priority = ["incompatible", "unsupported", "needs-input", "unverified", "supported"];
    const applicability = priority.find(value => results.some(result => result.applicability === value));
    return cloneAndFreeze({ ...results[0], applicability,
      requirements: results.flatMap(result => result.requirements),
      findings: results.flatMap(result => result.findings),
      checks: results.flatMap(result => result.checks) });
  }

  requireProgram(program);
  if (typeof action !== "string" || action.length === 0) throw new TypeError("describeAction requires action.");
  if (!isPlainObject(options)) throw new TypeError("describeAction options must be a plain object.");
  let targetResource;
  if (target !== undefined) {
    validateTarget(target);
    targetResource = findResource(program, target);
    if (targetResource === undefined) {
      return cloneAndFreeze({
        version: 1, action, applicability: "incompatible", parameterDefinitions: [], requirements: [],
        checks: [{ name: "target", status: "failed", evidencePaths: [], findings: [] }],
        findings: [{ severity: "error", code: "missing-resource", reason: "target-unavailable", message: `Unknown ${target.kind} "${target.id}".`, resource: resourceRef(target.kind, target.id, target.childPath) }]
      });
    }
    if (options.target !== undefined && options.target !== target.id) {
      return cloneAndFreeze({
        version: 1, action, applicability: "incompatible", parameterDefinitions: [], requirements: [],
        checks: [{ name: "target", status: "failed", evidencePaths: ["target"], findings: [] }],
        findings: [{ severity: "error", code: "incompatible-resource", reason: "target-mismatch", message: `Inspection target "${target.id}" conflicts with options.target "${options.target}".`, resource: resourceRef(target.kind, target.id, target.childPath), optionPath: "target" }]
      });
    }
    const markTypes = options.field !== undefined ? APPEARANCE_MARK_TYPES[action]
      : FIXED_APPEARANCE_MARK_TYPES[action] ?? APPEARANCE_MARK_TYPES[action];
    if (markTypes && (target.kind !== "mark" || !markTypes.includes(targetResource.mark?.type))) {
      return cloneAndFreeze({
        version: 1, action, applicability: "unsupported", parameterDefinitions: [], requirements: [],
        checks: [{ name: "target", status: "not_applicable", evidencePaths: ["target"], findings: [] }],
        findings: [{ severity: "info", code: "unsupported-combination", reason: "mark-type", message: `${action} supports ${markTypes.join(", ")} marks.`, resource: resourceRef(target.kind, target.id, target.childPath) }]
      });
    }
  }
  // A step other actions take is no call of a chart author: it is described as
  // unsupported, whatever the options, and never run.
  if (ACTION_DESCRIPTORS.get(action)?.entryPoints.includes("internal")) {
    return cloneAndFreeze({
      version: 1, action, applicability: "unsupported", layer: "internal", parameterDefinitions: [], requirements: [], checks: [],
      findings: [{ severity: "info", code: "unsupported-combination", reason: "internal-action",
        message: `${action} is a step the library's own actions take, not a call to write; listResources(program) names the call that edits each part of the chart.` }]
    });
  }
  const fn = hasAction(program, action) ? program[action] : undefined;
  const metadata = typeof fn === "function" ? getWrappedActionMetadata(fn) : undefined;
  if (metadata === undefined) {
    return cloneAndFreeze({
      version: 1, action, applicability: typeof fn === "function" ? "unverified" : "unsupported",
      parameterDefinitions: [], requirements: [], checks: [], findings: [{ severity: "info", code: "unsupported-format", reason: typeof fn === "function" ? "extension-unverified" : "action-unavailable", message: `Action "${action}" has no built-in inspection descriptor.` }]
    });
  }
  let descriptor = ACTION_DESCRIPTORS.get(action);
  if (targetResource?.mark && FIXED_APPEARANCE_MARK_TYPES[action]?.includes(targetResource.mark.type)
      && !APPEARANCE_MARK_TYPES[action].includes(targetResource.mark.type)) {
    descriptor = { ...descriptor, options: descriptor.options.filter(definition =>
      !["field", "fieldType", "scale"].includes(definition.path)) };
  }
  // An action that restates another action's request takes that action's
  // options too: which one is a fact of the chart and of the request.
  // A plot's editors take the options of the action that made the plot: which
  // one is a fact of the chart and of the request, read as the call reads it.
  const editsPlot = RESTATING_ACTIONS.has(action) || isRebuildingEditor(action);
  const plotTarget = options.target ?? (target?.kind === "mark" ? target.id : undefined);
  const restated = editsPlot
    ? restatedPlotOptions(atChildPath(program, target?.childPath), RESTATING_ACTIONS.has(action) ? action : "editPlot",
        { target: typeof plotTarget === "string" ? plotTarget : undefined, to: options.to })
    : undefined;
  const createOptions = restated === undefined ? undefined
    : new Set([...(ACTION_DESCRIPTORS.get(restated.create)?.options ?? []).map(definition => definition.path),
      ...restated.words, "target", "to"]);
  const record = restated?.owner === undefined || action === "switchMark" ? undefined
    : plotRecord(atChildPath(program, target?.childPath), restated.owner);
  if (restated !== undefined && descriptor !== undefined && RESTATING_ACTIONS.has(action)) {
    const own = new Set(descriptor.options.map(definition => definition.path));
    descriptor = { ...descriptor, options: [...descriptor.options,
      ...(ACTION_DESCRIPTORS.get(restated.create)?.options ?? [])
        .filter(definition => !own.has(definition.path) && definition.path !== "id")
        .map(definition => ({ ...definition, required: false })),
      ...restated.words.filter(word => !own.has(word) &&
        !ACTION_DESCRIPTORS.get(restated.create)?.options.some(definition => definition.path === word))
        .map(path => ({ path, required: false, kind: "object" }))] };
  }
  const optionNames = metadata.options ?? descriptor?.options.map(option => option.path);
  if (optionNames === undefined) {
    return cloneAndFreeze({
      version: 1, action, applicability: "unverified", parameterDefinitions: [], requirements: [],
      checks: [{ name: "execution", status: "not_run", evidencePaths: [], findings: [] }],
      findings: [{ severity: "info", code: "unsupported-format", reason: "descriptor-unavailable", message: `Action "${action}" is registered but its static option descriptor is unavailable.` }]
    });
  }
  // A neighbouring word the action reads as its own (optionAliases.js) is not unknown.
  const saidInNeighbouringWords = key => !Object.hasOwn(options, key) ? false
    : optionRoute(key) !== undefined ? hasAction(program, optionRoute(key).action)
    : readsInNeighbouringWords(key, options, optionNames, { create: /^create[A-Z]/.test(action) });
  const unknown = Object.keys(options).find(key => !optionNames.includes(key) && !saidInNeighbouringWords(key));
  const required = descriptor?.options.filter(option => option.required).map(option => option.path) ?? [];
  // An inspection target on a mark or dataset is the action's own target.
  const inspected = ["mark", "data"].includes(target?.kind) ? target.id : undefined;
  const missing = required.filter(key => options[key] === undefined && !(key === "target" && inspected !== undefined));
  let fieldFinding = [];
  if (action === "createLayerPlot") {
    try { const local=atChildPath(program, target?.childPath); planLayerPlot(local.compositionSpec?.type === "facet" ? facetUnitTemplate(local,true) : local, { ...options, source: options.source ?? target?.id }); }
    catch (error) { fieldFinding.push({ severity: "error", code: "unsupported-combination", reason: "layer-compatibility", message: error.message }); }
  }
  if (action === "createAdjacentPlot") {
    const scoped = atChildPath(program, target?.childPath);
    try { resolveAdjacentSource(scoped, options.source ?? target?.id); }
    catch (error) {
      if (options.source || target?.id || (scoped.compositionSpec && scoped.compositionSpec.type !== "facet"))
        fieldFinding.push({ severity: "error", code: "missing-resource", reason: "adjacent-source", message: error.message });
      else missing.push("source");
    }
  }

  if (action === "editCompositionScales") {
    if (!program.compositionSpec || program.compositionSpec.type === "facet") fieldFinding.push({ severity: "error", code: "unsupported-combination", reason: "composition-scope", message: "editCompositionScales requires a concat parent." });
    if (options.share !== undefined) try {
      if (!Object.keys(normalizeCompositionShares(options.share)).length) throw new Error("At least one shared-channel policy is required.");
    } catch (error) { fieldFinding.push({ severity: "error", code: "invalid-option", reason: "share-policy", message: error.message, optionPath: "share" }); }
  }
  if (["createOverlay", "editOverlay"].includes(action)) {
    const scoped = atChildPath(program, target?.childPath);
    const id = action === "createOverlay" ? options.source ?? target?.id ?? scoped.context.currentMark
      : options.target ?? target?.id ?? scoped.context.currentMark;
    const layer = findLayer(scoped, id);
    if (layer === undefined) missing.push(action === "createOverlay" ? "source" : "target");
    else if (action === "editOverlay" ? !layer.derivedBindings?.overlay :
      overlaySourceReason(layer, findCoordinate(scoped, layer.coordinate)?.type,
        findUpstreamTransform(scoped, findDataset(scoped, layer.data), 'density'))) {
      fieldFinding.push({ severity: "error", code: "unsupported-combination", reason: "overlay-source",
        message: action === "createOverlay" ? overlaySourceReason(layer, findCoordinate(scoped, layer.coordinate)?.type,
          findUpstreamTransform(scoped, findDataset(scoped, layer.data), 'density'))
          : "editOverlay requires a linked overlay target." });
    } else if (action === "createOverlay" && layer.mark.type === "point" && options.type !== "point" && !options.orderBy) missing.push("orderBy");
  }
  if (targetResource !== undefined && target.kind === "mark" && targetResource.data !== undefined) {
    const scoped = atChildPath(program, target.childPath);
    // Plot editors address source roles, whereas encoding actions address the
    // mark's materialized rows. Inspect the same data owner as the public call.
    const owner = action.startsWith("edit") && action.endsWith("Plot")
      ? Object.entries(scoped.markConfigs[target.id] ?? {}).find(([key]) =>
          key.toLowerCase() === action.slice(4).toLowerCase())?.[1]
      : undefined;
    const sourceData = owner?.source === undefined ? targetResource.data
      : options.data ?? owner.source;
    const schema = getDatasetSchema(program, {
      data: sourceData,
      childPath: target.childPath
    }).schema;
    if (schema.completeness === "known") {
      const fields = new Set(schema.fields.map(field => field.name));
      fieldFinding.push(...(descriptor?.options ?? [])
        .filter(definition => definition.kind === "field" &&
          typeof options[definition.path] === "string" &&
          !fields.has(options[definition.path]))
        .map(definition => ({
          severity: "error",
          code: "missing-resource",
          reason: "field-unavailable",
          message: `Dataset does not contain field "${options[definition.path]}".`,
          resource: resourceRef("data", sourceData, target.childPath),
          optionPath: definition.path
        })));
    }
  }
  if (unknown === undefined && missing.length === 0 &&
      ((action === "facet" && options.field) || (action === "facetGrid" && options.rows && options.columns))) {
    try {
      (action === "facet" ? resolveFacetDefinition : resolveFacetGridDefinition)(hierarchyFacetSource(program), options);
    } catch (error) {
      fieldFinding.push({ severity: "error", code: "unsupported-combination", reason: "facet-partition",
        message: error.message, optionPath: "data" });
    }
  }
  const finding = unknown !== undefined
    ? [{ severity: "error", code: "invalid-option", reason: "unknown-option", message: `Unknown ${action} option "${unknown}".`, optionPath: unknown }]
    : [...missing.map(key => ({ severity: "info", code: "missing-input", reason: "required-option", message: `${action} requires option "${key}".`, optionPath: key })), ...fieldFinding];
  const applicability = unknown !== undefined || fieldFinding.length ? "incompatible" : missing.length ? "needs-input" : "supported";
  // An advanced option (a prepared hand-over, a dependents policy) is listed
  // by name; its definition is given only when the call states it.
  const advancedOptions = (descriptor?.options ?? []).filter(definition => definition.advanced).map(definition => definition.path);
  return cloneAndFreeze({
    version: 1,
    action,
    applicability,
    ...(descriptor?.layer === undefined ? {} : { layer: descriptor.layer }),
    ...(advancedOptions.length === 0 ? {} : { advancedOptions }),
    parameterDefinitions: descriptor?.options.filter(definition => !definition.advanced || Object.hasOwn(options, definition.path)).map(definition => ({
      ...definition,
      // An option the plot's create action does not take changes nothing on it.
      active: createOptions === undefined || createOptions.has(definition.path),
      ...(record === undefined || record.options?.[definition.path] === undefined ? {} : { current: record.options[definition.path] })
    })) ?? extensionDefinitions(metadata.optionDefinitions ?? optionNames),
    requirements: missing.map(optionPath => ({ reason: "required-option", optionPath })),
    // The actions that change or remove what this action makes, from its card.
    ...(descriptor?.editableVia?.length ? { editableVia: descriptor.editableVia } : {}),
    checks: [
      { name: "option-shape", status: unknown === undefined ? "passed" : "failed", evidencePaths: Object.keys(options), findings: unknown === undefined ? [] : finding },
      { name: "execution", status: "not_run", evidencePaths: [], findings: [] }
    ],
    findings: finding
  });
}

// An extension states its options by name, or as `{ path, kind, required,
// choices }` (ActionMetadata.options); a name alone says nothing of its kind.
const DEFINITION_KINDS = new Set(["field", "enum", "number", "string", "boolean", "range", "array", "object", "resource"]);
function extensionDefinitions(options) {
  return options.map(option => typeof option === "string"
    ? { path: option, kind: "object", required: false, active: true }
    : { path: option.path, kind: DEFINITION_KINDS.has(option.kind) ? option.kind : "object", required: option.required === true,
      ...(Array.isArray(option.choices) ? { choices: [...option.choices] } : {}), active: true });
}

// Static checks cannot see what fitting, layout and data decide. A program is
// immutable, so the call itself is the dry run: it changes nothing either way.
function describeExecutedAction(program, { action, target, options }) {
  const description = describeStatically(program, { action, target, options });
  if (description.applicability !== "supported") return description;
  const scoped = target?.childPath === undefined || target.childPath.length === 0;
  // The option the call names an inspected mark with: its target, or the
  // source of an action that makes something from that mark.
  const accepted = getWrappedActionMetadata(program[action])?.options;
  const targetOption = accepted === undefined || accepted.includes("target") ? "target"
    : accepted.includes("source") ? "source" : undefined;
  const takesTarget = targetOption !== undefined &&
    description.parameterDefinitions.some(definition => definition.path === targetOption);
  // A mark of a composed view is named the way the call names it: by its path.
  const viewTarget = !scoped && target.kind === "mark" && targetOption === "target" && takesTarget &&
    options.target === undefined && supportsScopedActionTargets(program.constructor, action);
  const call = viewTarget ? { ...options, target: { childPath: target.childPath, id: target.id } }
    : ["mark", "data"].includes(target?.kind) && options[targetOption] === undefined && takesTarget
      ? { ...options, [targetOption]: target.id } : options;
  let finding, resolved = [];
  if (scoped || viewTarget) {
    try {
      const next = program[action](call);
      // A target said in a neighbouring word (`id`) is said: nothing was resolved for it.
      const namesTarget = Object.keys(call).some(key => call[key] !== undefined && neighbouringOptionNames(key).includes("target"));
      if (takesTarget && targetOption === "target" && call.target === undefined && !namesTarget) resolved = resolvedMarks(program, next, action);
      if (call.data === undefined && description.parameterDefinitions.some(definition => definition.path === "data")) {
        resolved = [...resolved, ...resolvedData(program, next, action)];
      }
    }
    catch (error) {
      const details = getErrorDetails(error) ?? {};
      finding = { severity: "error", code: details.code === undefined || details.code === "action-failed" ? "execution-failed" : details.code,
        reason: details.reason ?? "execution", message: error instanceof Error ? error.message : String(error),
        ...(details.operation === undefined ? {} : { operation: details.operation }),
        ...(details.use === undefined ? {} : { use: details.use }),
        ...(details.candidates === undefined ? {} : { candidates: [...details.candidates] }) };
    }
  } else return unverifiedUnlessRun(description);
  // A call that states nothing but its target and is asked for what to do
  // applies to that target: it needs input, it is not incompatible.
  const asksForInput = finding?.code === "invalid-option" && Object.keys(options).every(key => key === targetOption);
  return cloneAndFreeze({
    ...description,
    applicability: finding === undefined ? "supported" : asksForInput ? "needs-input" : "incompatible",
    checks: [...description.checks.map(check => check.name !== "execution" ? check
      : { ...check, status: finding === undefined ? "passed" : "failed", evidencePaths: Object.keys(options),
        findings: finding === undefined ? [] : [finding] }),
    ...(resolved.length === 0 ? [] : [{ name: "target", status: "passed", evidencePaths: [], findings: resolved }])],
    findings: finding === undefined ? [...description.findings, ...resolved] : [...description.findings, finding]
  });
}

// The marks a call without target changed, each named by its plot: what the
// call resolved its target to. The mark made last is the current one; a call
// that edited another took the one mark its action applies to.
function resolvedMarks(before, after, action) {
  const was = new Map(before.semanticSpec.layers.map(layer => [layer.id, layer]));
  const is = new Map(after.semanticSpec.layers.map(layer => [layer.id, layer]));
  const changed = new Set();
  for (const [id, layer] of was) {
    const now = is.get(id);
    if (now === undefined || !equalValue(now, layer) || !equalValue(after.markConfigs[id], before.markConfigs[id])) {
      changed.add(plotOwner(before, id));
    }
  }
  const current = before.context.currentMark === undefined ? undefined : plotOwner(before, before.context.currentMark);
  // The plots the call could have named: when there are several, the finding
  // lists them, so the choice the call made without a target is never silent.
  const plots = [...new Set(before.semanticSpec.layers.map(layer => plotOwner(before, layer.id)))];
  return [...changed].map(id => ({
    severity: "info", code: "resolved-target", reason: id === current ? "current-mark" : "only-candidate",
    message: `${action} without target acts on ${id === current ? "the current mark" : "the one mark it applies to"}, "${id}".` +
      (plots.length > 1 ? ` The chart has ${plots.length} plots (${plots.map(plot => `"${plot}"`).join(", ")}): target names another.` : ""),
    resource: resourceRef("mark", id),
    ...(plots.length > 1 ? { candidates: plots } : {})
  }));
}

// What the calls already made without a target or data acted on, when the
// chart then had more than one they could have meant. The trace records the
// plot a targetless request resolved; a plot's record keeps what its request
// wrote, so a plot that named no data is known by its record.
function untargetedFindings(program) {
  const records = Object.entries(program.materializationConfigs.plots ?? {});
  if (records.length === 0) return [];
  const findings = [], plots = [], datasets = [], taken = new Set();
  const authored = new Set(authoredDatasets(program));
  const list = ids => ids.map(id => `"${id}"`).join(", ");
  for (const node of program.trace?.children ?? []) {
    if (typeof node.args?.id === "string" && authored.has(node.args.id) && !datasets.includes(node.args.id) &&
        !records.some(([id, record]) => id === node.args.id && record.action === node.op)) datasets.push(node.args.id);
    const made = records.find(([id, record]) => !taken.has(id) && record.action === node.op &&
      (node.args?.id === undefined || node.args.id === id));
    if (made !== undefined) {
      const [id] = made;
      taken.add(id);
      const read = findLayer(program, id)?.data;
      const data = read === undefined ? undefined : authoredDataset(program, read);
      if (node.args?.data === undefined && datasets.length > 1 && datasets.includes(data)) {
        findings.push({ severity: "info", code: "resolved-target", reason: data === datasets.at(-1) ? "current-data" : "only-candidate",
          message: `${node.op} without data read ${data === datasets.at(-1) ? "the data stated last" : "the one dataset that has its fields"}, ` +
            `"${data}", of the ${datasets.length} the chart had (${list(datasets)}). data names another.`,
          resource: resourceRef("data", data), candidates: [...datasets] });
      }
      plots.push(id);
      continue;
    }
    const target = node.resolved?.target;
    if (typeof target !== "string" || plots.length < 2) continue;
    const plot = findLayer(program, target) === undefined ? undefined : plotOwner(program, target);
    if (plot === undefined || !plots.includes(plot)) continue;
    findings.push({ severity: "info", code: "resolved-target", reason: plot === plots.at(-1) ? "current-mark" : "only-candidate",
      message: `${node.op} without target acted on ${plot === plots.at(-1) ? "the mark made last" : "the one mark it applies to"}, ` +
        `"${target}", of the ${plots.length} plots the chart had (${list(plots)}). target names another.`,
      resource: resourceRef("mark", target), candidates: [...plots] });
  }
  return findings;
}

// The dataset a call without data read, when the author has stated several:
// the one stated last, or the only one that has the fields the call names.
function resolvedData(before, after, action) {
  const candidates = authoredDatasets(before);
  if (candidates.length < 2) return [];
  const was = new Set(before.semanticSpec.layers.map(layer => layer.id));
  const read = new Set(after.semanticSpec.layers.filter(layer => !was.has(layer.id) && layer.data !== undefined)
    .map(layer => authoredDataset(after, layer.data)).filter(id => candidates.includes(id)));
  const current = currentAuthoredData(before);
  return [...read].map(id => ({
    severity: "info", code: "resolved-target", reason: id === current ? "current-data" : "only-candidate",
    message: `${action} without data reads ${id === current ? "the data stated last" : "the one dataset that has its fields"}, "${id}". ` +
      `The chart has ${candidates.length} datasets (${candidates.map(candidate => `"${candidate}"`).join(", ")}): data names another.`,
    resource: resourceRef("data", id),
    candidates
  }));
}

function canonicalInput(value) {
  if (Array.isArray(value)) return value.map(canonicalInput);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(
    key => [key, canonicalInput(value[key])]
  ));
}

function canonical(value) {
  return JSON.stringify(encodeValue(canonicalInput(value)));
}

const equalOwned = new WeakMap();
function equalValue(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (!Array.isArray(a) && (!isPlainObject(a) || !isPlainObject(b))) return canonical(a) === canonical(b);
  const cacheable = isOwned(a) && isOwned(b);
  const cached = cacheable ? equalOwned.get(a)?.get(b) : undefined;
  if (cached !== undefined) return cached;
  const keys = Object.keys(a);
  const equal = (!Array.isArray(a) || a.length === b.length) && keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && equalValue(a[key], b[key]));
  if (cacheable) {
    if (!equalOwned.has(a)) equalOwned.set(a, new WeakMap());
    equalOwned.get(a).set(b, equal);
  }
  return equal;
}

function resources(program, childPath = [], output = []) {
  for (const value of program.semanticSpec.resources) output.push({ ref: resourceRef(value.kind, value.id, childPath), value });
  for (const value of program.semanticSpec.datasets) output.push({ ref: resourceRef("data", value.id, childPath), value });
  for (const [orderIndex, value] of program.semanticSpec.layers.entries()) output.push({
    ref: resourceRef("mark", value.id, childPath),
    value: { semantic: value, graphic: program.graphicSpec.objects[value.id], config: program.markConfigs[value.id], orderIndex }
  });
  for (const value of program.semanticSpec.scales) output.push({ ref: resourceRef("scale", value.id, childPath), value: { semantic: value, resolved: program.resolvedScales[value.id] } });
  for (const value of program.semanticSpec.coordinates) output.push({ ref: resourceRef("coordinate", value.id, childPath), value });
  for (const [id, value] of Object.entries(program.semanticSpec.guides)) output.push({ ref: resourceRef("guide", id, childPath), value: { semantic: value, graphic: program.graphicSpec.objects[id], config: program.guideConfigs[id] } });
  if (Object.keys(program.semanticSpec.title).length) output.push({ ref: resourceRef("guide", "title", childPath), value: { semantic: program.semanticSpec.title, config: program.titleConfig } });
  if (program.graphicSpec.objects.canvas !== undefined) output.push({
    ref: resourceRef("canvas", "canvas", childPath),
    value: program.graphicSpec.objects.canvas
  });
  if (Object.keys(program.compositionSpec ?? {}).length > 0) output.push({
    ref: resourceRef("composition", "layout", childPath),
    value: program.compositionSpec
  });
  for (const [id, child] of Object.entries(program.children)) resources(child, [...childPath, id], output);
  return output;
}

function refKey(ref) { return `${ref.childPath?.join("/") ?? ""}|${ref.kind}|${ref.id}`; }
function effect(kind) { return kind === "data" ? "data" : kind === "scale" ? "scale" : kind === "guide" ? "guide" : ["coordinate", "canvas", "composition", ...STORED_RESOURCE_KINDS].includes(kind) ? "structure" : "style"; }
function changeEffect(a, b, kind) {
  if (kind !== "mark" || a === undefined || b === undefined) return effect(kind);
  if (a.value.orderIndex !== b.value.orderIndex) return "structure";
  if (!equalValue(a.value.semantic?.encoding, b.value.semantic?.encoding) ||
      a.value.semantic?.data !== b.value.semantic?.data) return "binding";
  if (!equalValue(a.value.semantic, b.value.semantic)) return "structure";
  return "style";
}

// What changed inside one resource: each path whose value differs, with the
// value before and after. A mark's drawn items follow from its meaning and
// settings, so they are compared only when nothing else changed.
const MAX_DIFFERENCES = 24;
function shown(value) {
  if (Array.isArray(value) && value.length > 16) return { length: value.length };
  return value;
}
function valueDifferences(before, after) {
  const out = [];
  let truncated = false;
  const visit = (a, b, path) => {
    if (equalValue(a, b)) return;
    if (out.length >= MAX_DIFFERENCES) { truncated = true; return; }
    const arrays = Array.isArray(a) && Array.isArray(b) && a.length === b.length;
    // A setting added or removed whole is said leaf by leaf, as a changed one is.
    const objects = (isPlainObject(a) || a === undefined) && (isPlainObject(b) || b === undefined);
    if (!arrays && !objects) {
      out.push({ path, ...(a === undefined ? {} : { before: shown(a) }), ...(b === undefined ? {} : { after: shown(b) }) });
      return;
    }
    const keys = arrays ? a.map((_, index) => index) : [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])];
    if (!arrays) { a ??= {}; b ??= {}; }
    for (const key of keys) visit(a[key], b[key], arrays ? `${path}[${key}]` : path === "" ? key : `${path}.${key}`);
  };
  const markValue = isPlainObject(before) && Object.hasOwn(before, "graphic") && Object.hasOwn(before, "semantic");
  if (markValue) {
    const { graphic: _left, ...left } = before;
    const { graphic: _right, ...right } = after;
    visit(left, right, "");
    if (out.length === 0) visit(before.graphic, after.graphic, "graphic");
  } else visit(before, after, "");
  return { differences: out, ...(truncated ? { truncated: true } : {}) };
}

function compareProgramsRefusing(before, after, { target } = {}) {
  requireProgram(before, "Before program");
  requireProgram(after, "After program");
  if (target !== undefined) validateTarget(target);
  // Two programs are compared by what they say, as sameChart compares them:
  // the identity each allocated (dataset lineages, generated row keys and
  // the graphic ids made from them) is bookkeeping, never a change.
  const compared = program => {
    const items = resources(program), values = withoutAllocatedIdentity(items.map(item => item.value));
    return new Map(items.map((item, index) => [refKey(item.ref), { ...item, value: values[index], state: item.value }]));
  };
  const left = compared(before), right = compared(after);
  const keys = [...new Set([...left.keys(), ...right.keys()])].sort();
  let changes = keys.flatMap(key => {
    const a = left.get(key); const b = right.get(key); const item = a ?? b;
    if (a !== undefined && b !== undefined && equalValue(a.value, b.value)) return [];
    const semanticRoles = item.ref.kind === "mark" && a !== undefined && b !== undefined
      ? [...new Set([...Object.keys(a.value.semantic?.encoding ?? {}), ...Object.keys(b.value.semantic?.encoding ?? {})])]
        .filter(role => !equalValue(a.value.semantic?.encoding?.[role], b.value.semantic?.encoding?.[role]))
      : [];
    return [{ resource: item.ref, operation: a === undefined ? "add" : b === undefined ? "remove" : "modify", effect: changeEffect(a, b, item.ref.kind), roles: semanticRoles,
      ...(a === undefined || b === undefined ? {} : valueDifferences(a.value, b.value)) }];
  });
  if (target !== undefined) {
    const targetKeys = [before, after].flatMap(candidate => {
      const resolved = findResource(candidate, target);
      return resolved === undefined ? [] : [refKey(resourceRef(
        target.kind,
        target.kind === "data" ? resolved.id : target.id,
        target.childPath
      ))];
    });
    if (targetKeys.length === 0) throw new Error(`Unknown ${target.kind} "${target.id}" in both programs.`);
    const connected = new Set(targetKeys);
    for (const map of [left, right]) {
      let advanced = true;
      while (advanced) {
        advanced = false;
        for (const [candidateKey, candidate] of map) {
          if (connected.has(candidateKey)) continue;
          const path = canonical(candidate.ref.childPath ?? []);
          const consumes = [...connected].some(connectedKey => {
            const source = map.get(connectedKey);
            if (source === undefined || canonical(source.ref.childPath ?? []) !== path) return false;
            if (STORED_RESOURCE_KINDS.includes(candidate.ref.kind) && candidate.value.inputs.some(ref => ref.kind === source.ref.kind && ref.id === source.ref.id)) return true;
            if (STORED_RESOURCE_KINDS.includes(source.ref.kind)) {
              if (candidate.ref.kind === "coordinate") return coordinateResourceBindings(candidate.value).some(({ ref }) => ref.kind === source.ref.kind && ref.id === source.ref.id);
              return candidate.ref.kind === "mark" && layerResourceBindings(candidate.value.semantic)
                .some(({ ref }) => ref.kind === source.ref.kind && ref.id === source.ref.id);
            }
            if (source.ref.kind === "data") {
              return candidate.ref.kind === "data"
                ? candidate.value.source === source.ref.id
                : candidate.ref.kind === "mark" && candidate.value.semantic?.data === source.ref.id;
            }
            if (source.ref.kind === "mark") {
              return (candidate.ref.kind === "mark" && candidate.value.semantic?.source === source.ref.id) ||
                (candidate.ref.kind === "guide" && (candidate.value.semantic?.target === source.ref.id || candidate.value.config?.target === source.ref.id));
            }
            if (source.ref.kind === "scale") {
              return (candidate.ref.kind === "mark" && [...Object.values(candidate.value.semantic?.encoding ?? {}),
                ...Object.values(candidate.value.semantic?.conditionals ?? {}).flatMap(conditionalValues)].some(
                encoding => encoding?.scale === source.ref.id || encoding?.dimensions?.some(dimension => dimension.scale === source.ref.id)
              )) || (candidate.ref.kind === "guide" && (candidate.value.semantic?.scale === source.ref.id || candidate.value.config?.scale === source.ref.id));
            }
            return source.ref.kind === "coordinate" && candidate.ref.kind === "mark" &&
              candidate.value.semantic?.coordinate === source.ref.id;
          });
          if (consumes) { connected.add(candidateKey); advanced = true; }
        }
      }
    }
    changes = changes.filter(change => connected.has(refKey(change.resource)));
  }
  const extensionUnknown = ![ChartProgram, BasicChartProgram].includes(before.constructor) ||
    ![ChartProgram, BasicChartProgram].includes(after.constructor);
  const findings = extensionUnknown ? [{
    severity: "info", code: "unsupported-format", reason: "extension-unverified",
    message: "Extension-owned semantic equivalence could not be fully verified."
  }] : [];
  return cloneAndFreeze({
    version: 1,
    equivalence: changes.length ? "different" : extensionUnknown ? "unknown" : "equal",
    completeProgramComparison: target === undefined,
    changes,
    affected: changes.map(change => change.resource),
    findings
  });
}

function itemBounds(properties, type) {
  if (!isPlainObject(properties)) return null;
  if (type === "circle") {
    if (!Number.isFinite(properties.x) || !Number.isFinite(properties.y) ||
        !Number.isFinite(properties.radius) || properties.radius < 0) return null;
    return { x: properties.x - properties.radius, y: properties.y - properties.radius,
      width: properties.radius * 2, height: properties.radius * 2 };
  }
  if (type === "rect" || type === "image") {
    if (![properties.x, properties.y, properties.width, properties.height].every(Number.isFinite)) return null;
    return { x: Math.min(properties.x, properties.x + properties.width),
      y: Math.min(properties.y, properties.y + properties.height),
      width: Math.abs(properties.width), height: Math.abs(properties.height) };
  }
  if (type === "path" && Array.isArray(properties.commands)) {
    const bounds = resolvePathCommandBounds(properties.commands);
    return bounds === undefined ? null : { x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top };
  }
  if ([properties.x1, properties.y1, properties.x2, properties.y2].every(Number.isFinite)) {
    return { x: Math.min(properties.x1, properties.x2), y: Math.min(properties.y1, properties.y2),
      width: Math.abs(properties.x2 - properties.x1), height: Math.abs(properties.y2 - properties.y1) };
  }
  return null;
}

function inspectMark(program, layer, childPath, appearance, scopedKey) {
  const graphic = program.graphicSpec.objects[layer.id];
  const hierarchy = layer.hierarchyBinding === undefined ? undefined : resolveHierarchyPlot(program, layer, program.markConfigs[layer.id].hierarchyPlot);
  const network = layer.graphBinding === undefined ? undefined : resolveGraphPlot(program, layer, program.markConfigs[layer.id].graphPlot);
  const flow = layer.flowBinding === undefined ? undefined : resolveFlowPlot(program, layer, program.markConfigs[layer.id].flowPlot);
  const contour = layer.contourBinding === undefined ? undefined : resolveContourPlot(program, layer, program.markConfigs[layer.id].contour);
  const waterfall = layer.waterfall === undefined ? undefined : resolveWaterfallPlot(program, layer, program.markConfigs[layer.id].waterfallPlot);
  const ohlc = layer.ohlc === undefined ? undefined : resolveOHLCPlot(program, layer, program.markConfigs[layer.id].ohlcPlot);
  const table = layer.table === undefined ? undefined : resolveTablePlot(program, layer, program.markConfigs[layer.id].tablePlot);
  const pyramid = layer.pyramid === undefined ? undefined : resolvePyramidPlot(program, layer, program.markConfigs[layer.id].pyramidPlot);
  const calendar = layer.calendarBinding === undefined ? undefined : resolveCalendarPlot(program, layer, program.markConfigs[layer.id].calendarPlot);
  const geo = layer.geoBinding === undefined ? undefined : geoMarkSource(program, layer, program.markConfigs[layer.id].geo);
  const dataset = calendar?.dataset ?? hierarchy?.dataset ?? flow?.dataset ?? contour?.dataset ?? findDataset(program, layer.data);
  const boundedTypes = new Set(["circle", "rect", "line", "path", "image"]);
  const items = table === undefined ? graphic?.items ?? (graphic?.properties ? [{ properties: graphic.properties }] : [])
    : [...(graphic?.items ?? []), ...(graphic?.children ?? []).flatMap(id => program.graphicSpec.objects[id]?.items ?? [])];
  const itemByGraphic = new Map();
  if (graphic && findSelectionPolicy(layer.mark.type) && getMarkMaterializationStep(program, layer)) {
    for (const item of resolveMarkItems(program, layer.id)) for (const id of item.graphicIds) itemByGraphic.set(id, item);
  }
  const concreteTypes = items.map(item => item.type ?? graphic?.type);
  const logicalSupported = graphic !== undefined && concreteTypes.every(type =>
    boundedTypes.has(type) || type === "text"
  );
  const geometrySupported = logicalSupported && concreteTypes.every(type => boundedTypes.has(type));
  const opacityZero = items.filter(item => item.properties.opacity === 0).length;
  const zeroSize = items.filter(item => { const b = itemBounds(item.properties, item.type ?? graphic?.type); return b !== null && b.width === 0 && b.height === 0; }).length;
  const bounds = items.map(item => itemBounds(item.properties, item.type ?? graphic?.type)).filter(Boolean);
  const clip = graphic === undefined ? undefined : resolveGraphicClipBounds(program.graphicSpec, layer.id, {rootViewport: true});
  const offset = graphic === undefined ? [0,0] : resolveGraphicParentOffset(program.graphicSpec, layer.id);
  const outsideIndices = clip === undefined ? null : items.flatMap((item,index) => {
    const b = itemBounds(item.properties, item.type ?? graphic.type);
    return b !== null && (clip.right <= clip.left || clip.bottom <= clip.top ||
      b.x + offset[0] + b.width < clip.left || b.y + offset[1] + b.height < clip.top ||
      b.x + offset[0] > clip.right || b.y + offset[1] > clip.bottom) ? [index] : [];
  });
  const outside = outsideIndices?.length ?? null;
  const union = bounds.length === 0 ? null : {
    x: Math.min(...bounds.map(item => item.x)), y: Math.min(...bounds.map(item => item.y)),
    width: Math.max(...bounds.map(item => item.x + item.width)) - Math.min(...bounds.map(item => item.x)),
    height: Math.max(...bounds.map(item => item.y + item.height)) - Math.min(...bounds.map(item => item.y))
  };
  const grain = ["line", "area"].includes(layer.mark?.type) ? "series" : "item";
  // A part of a plot names its plot, and is revised through the plot's editor.
  const plot = plotOwner(program, layer.id);
  const part = plot !== layer.id && ownership(program).has(layer.id);
  const edit = markEditAction(program, part ? plot : layer.id);
  return {
    owner: resourceRef("mark", layer.id, childPath), grain,
    ...(part ? { plot } : {}),
    ...(edit === undefined ? {} : { edit }),
    appearance: items.flatMap((item, index) => { const logical = itemByGraphic.get(item.id); return markAppearance(appearance, layer, logical, item, resourceRef("mark", layer.id, childPath), logical ? scopedKey(logical.key) : undefined, String(index)); }),
    rawRows: network === undefined ? dataset?.values?.length ?? null : [...new Set([network.nodesData, network.edgesData])].reduce((sum, data) => sum + data.values.length, 0),
    logicalDataItems: logicalSupported ? table?.items.length ?? geo?.features.length ?? waterfall?.items.length ?? ohlc?.items.length ?? pyramid?.items.length ?? calendar?.items.length ?? network?.items.length ?? hierarchy?.items.length ?? flow?.items.length ?? contour?.items.length ?? items.length : null,
    drawablePrimitives: logicalSupported ? items.length : null,
    visibleCandidates: geometrySupported ? Math.max(0, items.length - new Set([
      ...items.map((item, index) => item.properties.opacity === 0 ? index : -1),
      ...items.map((item, index) => { const b = itemBounds(item.properties, item.type ?? graphic?.type); return b !== null && b.width === 0 && b.height === 0 ? index : -1; }),
      ...(outsideIndices ?? [])
    ].filter(index => index >= 0)).size) : null,
    flags: [
      ...(network === undefined ? [] : [{ reason: "orphan-style", count: network.diagnostics.length }]),
      ...(hierarchy === undefined ? [] : [
        { reason: "synthetic-node", count: hierarchy.hierarchy.result.nodes.filter(node => node.synthetic).length },
        { reason: "zero-value", count: hierarchy.items.filter(item => item.node.totalValue === 0).length },
        { reason: "orphan-style", count: hierarchy.diagnostics.length }
      ]),
      ...(flow === undefined ? [] : [
        { reason: "zero-value", count: flow.items.filter(item => item.fields.value === 0).length },
        { reason: "orphan-style", count: flow.diagnostics.length }
      ]),
      { reason: "opacity-zero", count: opacityZero },
      { reason: "zero-size", count: zeroSize },
      { reason: "outside-clip", count: outside },
      { reason: "missing-skipped", count: ITEM_MISSING_MARK_TYPES.includes(layer.mark?.type) &&
        resolveItemMissing(layer) === "skip" && dataset?.values ? countItemMissingRows(layer, dataset).count : null }
    ],
    ...(hierarchy?.view === undefined ? {} : { partition: { focusKey: hierarchy.view.focusKey, breadcrumbKeys: hierarchy.view.breadcrumbKeys, levels: hierarchy.view.levels, diagnostics: hierarchy.view.diagnostics, ...(hierarchy.view.recovery ? { recovery: hierarchy.view.recovery } : {}) } }),
    bounds: union,
    sourceRefs: [
      ...layerResourceBindings(layer).map(({ ref }) => resourceRef(ref.kind, ref.id, childPath)),
      ...(geo === undefined ? [] : [resourceRef("projection", geo.projection.id, childPath)]),
      ...(hierarchy === undefined ? [] : [resourceRef("hierarchy", hierarchy.hierarchy.id, childPath)]),
      ...(network === undefined ? [] : [resourceRef("graph", network.graph.id, childPath), ...[...new Set([network.nodesData.id, network.edgesData.id])].map(id => resourceRef("data", id, childPath))]),
      ...(flow === undefined ? [] : [resourceRef("graph", flow.graph.id, childPath)]),
      ...(dataset === undefined ? [] : [resourceRef("data", dataset.id, childPath)]),
      ...(layer.derivedBindings?.overlay ? [resourceRef("mark", layer.derivedBindings.overlay.source, childPath)] : [])
    ],
    checks: [
      { name: "concrete-structure", status: graphic === undefined && !program.compositionSpec?.facet ? "failed" : logicalSupported ? "passed" : "not_applicable", evidencePaths: [layer.id], findings: [] },
      { name: "pixel-visibility", status: "not_run", evidencePaths: [], findings: [] }
    ]
  };
}

function inspectGuide(program, id, childPath, appearance) {
  const markIds = new Set(program.semanticSpec.layers.map(layer => layer.id));
  const pattern = id === "axis" ? /axis/iu
    : id === "grid" ? /grid/iu
      : id === "legend" ? /legend/iu
        : id === "title" ? /title|subtitle/iu
          : new RegExp(id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu");
  const graphicIds = Object.keys(program.graphicSpec.objects).filter(candidate =>
    candidate !== "canvas" && !candidate.startsWith("plot-") &&
    !markIds.has(candidate) && pattern.test(candidate)
  );
  const items = graphicIds.flatMap(candidate => {
    const graphic = program.graphicSpec.objects[candidate];
    if (Array.isArray(graphic?.items)) return graphic.items;
    return graphic?.properties === undefined ? [] : [{ properties: graphic.properties }];
  });
  const semantic = id === "title"
    ? program.semanticSpec.title
    : program.semanticSpec.guides[id];
  const sourceRefs = [];
  function collectRefs(value) {
    if (!isPlainObject(value)) return;
    if (typeof value.scale === "string") sourceRefs.push(resourceRef("scale", value.scale, childPath));
    if (typeof value.coordinate === "string") sourceRefs.push(resourceRef("coordinate", value.coordinate, childPath));
    for (const child of Object.values(value)) collectRefs(child);
  }
  collectRefs(semantic);
  return {
    owner: resourceRef("guide", id, childPath),
    appearance: guideAppearance(appearance, graphicIds, resourceRef("guide", id, childPath)),
    grain: "unknown",
    rawRows: null,
    logicalDataItems: items.length,
    drawablePrimitives: items.length,
    visibleCandidates: null,
    flags: [
      { reason: "opacity-zero", count: null },
      { reason: "zero-size", count: null },
      { reason: "outside-clip", count: null },
      { reason: "missing-skipped", count: null }
    ],
    bounds: null,
    sourceRefs: [...new Map(sourceRefs.map(ref => [refKey(ref), ref])).values()],
    checks: [
      { name: "concrete-structure", status: graphicIds.length > 0 ? "passed" : "not_applicable", evidencePaths: graphicIds, findings: [] },
      { name: "pixel-visibility", status: "not_run", evidencePaths: [], findings: [] }
    ]
  };
}

// A title the author wrote stayed through an edit that changed the variable its
// axis shows (a plot edit, an encoding, a mark switch: the title action records
// what it was written for). While it still stands over that other variable, say so.
const AXIS_TITLE_EDITORS = Object.freeze({ x: "editXAxisTitle", y: "editYAxisTitle", theta: "editThetaAxisTitle", radius: "editRadialAxisTitle" });
function keptAxisTitleFindings(program, path) {
  return Object.entries(program.materializationConfigs.keptAxisTitles ?? {}).flatMap(([axisId, kept]) => {
    const config = program.guideConfigs.axis?.[axisId]?.title;
    const shown = program.semanticSpec.guides.axis?.[axisId];
    if (config?.inferredText !== false || shown?.title !== kept.text) return [];
    let now;
    try { now = inferAxisTitleText(program, kept.channel, config.scale); } catch { return []; }
    if (now === kept.writtenFor) return [];
    const editor = AXIS_TITLE_EDITORS[kept.channel] ?? "editYAxisTitle";
    return [{ severity: "info", code: "authored-state-kept", reason: "axis-title-kept",
      resource: { kind: "guide", id: axisId, ...(path.length === 0 ? {} : { childPath: path }) },
      use: editor,
      message: `The ${kept.channel}-axis title "${kept.text}" was written for "${kept.writtenFor}" and stays now that ` +
        `the axis shows "${now}". Use ${editor}({ text }) to write a title for it.` }];
  });
}

// The chart a program says and draws, without the identity it allocated
// (dataset lineage, generated row keys and the graphic IDs derived from them).
function programMeaningRefusing(program) {
  requireProgram(program);
  return cloneAndFreeze(meaningOf(program));
}

function sameChartRefusing(first, second) {
  requireProgram(first, "First program");
  requireProgram(second, "Second program");
  return equalMeaning(meaningOf(first), meaningOf(second));
}

// A dataset derived from another (filterData, summaries, …) that nothing
// reads changes no picture: say so, with the two calls that settle it.
function unreadDataFindings(program, path) {
  const { datasets, layers, resources } = program.semanticSpec;
  // The data configs record each derived dataset's own lineage, not a reader of it.
  const { data: _lineage, ...configs } = program.materializationConfigs;
  const elsewhere = JSON.stringify([layers, resources, configs]);
  return datasets.flatMap(dataset => {
    if (dataset.source === undefined) return [];
    const quoted = JSON.stringify(dataset.id);
    if (datasets.some(other => other.source === dataset.id) || elsewhere.includes(quoted)) return [];
    return [{ severity: "info", code: "unused-resource", reason: "unread-data", resource: resourceRef("dataset", dataset.id, path),
      message: `Dataset ${quoted} is derived from ${JSON.stringify(dataset.source)} but no mark reads it, so it changes nothing drawn. ` +
        `Draw it with a mark's data: ${quoted}, or remove it with removeData({ id: ${quoted} }).` }];
  });
}

// A mark with rows to draw and no position to place them at draws nothing:
// say so, with the encoder that places it (the sibling of unread data).
// Only marks whose positions come from encodings: a table, a treemap, a graph
// or a calendar places its rows by its own layout.
const PLACING_CHANNELS = Object.freeze(["x", "y", "theta", "radius", "longitude", "latitude", "x2", "y2"]);
const ENCODED_POSITION_MARKS = Object.freeze(["point", "bar", "line", "area", "rect", "arc", "tick", "trail"]);
function unplacedMarkFindings(program, path) {
  return program.semanticSpec.layers.flatMap(layer => {
    if (!ENCODED_POSITION_MARKS.includes(layer.mark?.type)) return [];
    if (PLACING_CHANNELS.some(channel => layer.encoding?.[channel] !== undefined)) return [];
    let rows;
    try { rows = findDataset(program, layer.data)?.values; } catch { return []; }
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const id = JSON.stringify(layer.id);
    return [{ severity: "info", code: "unused-resource", reason: "unplaced-mark", use: "encodeX",
      resource: { kind: "mark", id: layer.id, ...(path.length === 0 ? {} : { childPath: path }) },
      message: `Mark ${id} reads ${rows.length} row${rows.length === 1 ? "" : "s"} of ${JSON.stringify(layer.data)} but has no ` +
        `position to draw them at. Place it with encodeX({ target: ${id}, field }) and encodeY({ target: ${id}, field }).` }];
  });
}

// A mark that skips rows with a missing field draws the rest: say how many
// it left out, and the call that refuses them instead.
function missingRowFindings(program, path) {
  return program.semanticSpec.layers.flatMap(layer => {
    if (!ITEM_MISSING_MARK_TYPES.includes(layer.mark?.type) || resolveItemMissing(layer) !== "skip") return [];
    let dataset;
    try { dataset = findDataset(program, layer.data); } catch { return []; }
    const { count, fields } = countItemMissingRows(layer, dataset);
    if (count === 0) return [];
    return [{ severity: "info", code: "missing-input", reason: "missing-skipped",
      resource: { kind: "mark", id: layer.id, ...(path.length === 0 ? {} : { childPath: path }) },
      message: `Mark "${layer.id}" leaves out ${count} row${count === 1 ? "" : "s"} with a missing ` +
        `${fields.map(field => `"${field}"`).join(", ")}. Fill or filter those rows, or say missing: "error" to refuse them.` }];
  });
}

// A decision the author made about something an edit took away for now waits
// (actions/marks/dormantDecisions.js) and applies again when that thing is
// back. Say what waits, on which plot, and the call that brings it back.
function dormantFindings(program, path) {
  const resource = id => ({ kind: "mark", id, ...(path.length === 0 ? {} : { childPath: path }) });
  const has = name => hasAction(program, name);
  const plotEditor = has("editPlot") ? "editPlot" : undefined;
  const findings = [];
  for (const [owner, entry] of Object.entries(allDormantDecisions(program))) {
    for (const [field, order] of Object.entries(entry.orders ?? {})) {
      findings.push({ severity: "info", code: "authored-state-kept", reason: "order-waiting", resource: resource(owner),
        ...(plotEditor === undefined ? {} : { use: plotEditor }),
        message: `The category order written for "${field}" (${(order.values ?? []).map(value => JSON.stringify(value)).join(", ")}) waits: ` +
          `no position of plot "${owner}" shows "${field}" now. Showing "${field}" on a position again orders it as written` +
          (plotEditor === undefined ? "." : `: ${plotEditor}({ target: "${owner}", x: "${field}" }).`) });
    }
    for (const [field, title] of Object.entries(entry.titles ?? {})) {
      findings.push({ severity: "info", code: "authored-state-kept", reason: "legend-title-waiting", resource: resource(owner),
        ...(plotEditor === undefined ? {} : { use: plotEditor }),
        message: `The legend title "${title}" written for "${field}" waits: plot "${owner}" has no legend for "${field}" now. ` +
          `Encoding "${field}" again brings it back` +
          (plotEditor === undefined ? "." : `: ${plotEditor}({ target: "${owner}", color: "${field}" }).`) });
    }
    for (const waiting of waitingLegendSettings(program, owner)) {
      const { channel, family, settings, sameFamilyNow } = waiting;
      const legendWord = { categorical: "categorical", interval: "binned", continuous: "gradient" }[family] ?? family;
      const encoder = channel === undefined ? undefined : `encode${channel[0].toUpperCase()}${channel.slice(1)}`;
      // Another legend of the same family explains the channel: the plot is
      // drawn as another mark, and drawing it as before brings them back.
      const use = sameFamilyNow ? (has("switchMark") ? "switchMark" : plotEditor) : has(encoder ?? "") ? encoder : plotEditor;
      const how = use === undefined ? "." : use === "switchMark" ? `: switchMark({ target: "${owner}", to: ... }) back to the mark it was drawn as.`
        : use === encoder ? `: ${encoder}({ target: "${waiting.target}", field }) with a ${({ categorical: "categorical", interval: "binned", continuous: "continuous" })[family] ?? family} field.`
        : `: ${use}({ target: "${owner}", ... }).`;
      findings.push({ severity: "info", code: "authored-state-kept", reason: "legend-setting-waiting", resource: resource(owner),
        ...(use === undefined ? {} : { use }),
        message: `The ${channel ?? waiting.kind} legend settings written for its ${legendWord} legend (${Object.keys(settings).join(", ")}) wait: ` +
          `the legend plot "${owner}" has for ${channel ?? waiting.kind} now cannot show them. The ${legendWord} legend back brings them back` + how });
    }
    for (const [part, types] of Object.entries(entry.parts ?? {})) {
      // The record that made the part names its editor: `["pts", "regression"]` is editRegression.
      const record = entry.records?.[part];
      const named = record === undefined ? undefined : `edit${record[1][0].toUpperCase()}${record[1].slice(1)}`;
      const use = named !== undefined && has(named) ? named : plotEditor;
      for (const type of Object.keys(types)) {
        findings.push({ severity: "info", code: "authored-state-kept", reason: "part-paint-waiting", resource: resource(owner),
          ...(use === undefined ? {} : { use }),
          message: `Paint written for "${part}" of plot "${owner}" waits for it to be drawn as a ${type} mark again` +
            (use === undefined ? "." : `: ${use}({ target: "${record?.[0] ?? owner}", ... }) that brings it back paints it as written.`) });
      }
    }
    for (const [part, data] of Object.entries(entry.bindings ?? {})) {
      findings.push({ severity: "info", code: "authored-state-kept", reason: "binding-waiting", resource: resource(part),
        ...(has("bindMarkData") ? { use: "bindMarkData" } : {}),
        message: `Data "${data}" bound to "${part}" of plot "${owner}" waits for a plot that can read it there; ` +
          `bindMarkData({ target: "${part}", data: "${data}" }) states it again.` });
    }
  }
  return findings;
}

// What will not draw as asked, said before any rendering: a mark that draws
// nothing, items that fall outside the plot and are clipped, and graphics a
// renderer can draw only after their bytes are prepared.
function drawFindings(program, views, path) {
  const where = path.length === 0 ? "" : ` in child "${path.join("/")}"`;
  const findings = [];
  for (const view of views) {
    if (view.owner.kind !== "mark" || canonical(view.owner.childPath ?? []) !== canonical(path)) continue;
    if (view.drawablePrimitives === 0) {
      findings.push({ severity: "info", code: "empty-mark", reason: "no-items", resource: view.owner,
        message: `Mark "${view.owner.id}"${where} draws nothing: ` +
          (view.rawRows === 0 ? "its data has no rows." : "none of its rows makes an item.") });
    }
    const clipped = view.flags.find(flag => flag.reason === "outside-clip")?.count;
    if (clipped > 0) {
      findings.push({ severity: "info", code: "clipped-items", reason: "outside-clip", resource: view.owner,
        message: `${clipped} item${clipped === 1 ? " falls" : "s fall"} outside the plot of mark "${view.owner.id}"${where} and ${clipped === 1 ? "is" : "are"} not drawn. ` +
          "Widen the scale domain with editScale({ target, domain }) to show them.", use: "editScale" });
    }
  }
  const needs = { image: 0, font: 0, shadow: 0 };
  const fonts = new Set();
  walkGraphicSources(program.graphicSpec, (_id, object, type) => {
    if (type === "image") needs.image += 1;
    if (type === "text" && object.properties?.font !== undefined) fonts.add(object.properties.font.contentHash ?? object.properties.font);
    if (Object.hasOwn(object.properties ?? {}, "shadow")) needs.shadow += 1;
  });
  needs.font = fonts.size;
  const PREPARATION = {
    image: ["prepareImageRendering", "image graphic", "render (Canvas)"],
    font: ["prepareFontRendering", "font-bound text font", "render (Canvas)"],
    shadow: ["prepareShadowRendering", "shadowed graphic", "render (Canvas) and the SVG renderer"]
  };
  for (const [kind, count] of Object.entries(needs)) {
    if (count === 0) continue;
    const [use, noun, renderers] = PREPARATION[kind];
    findings.push({ severity: "info", code: "preparation-required", reason: `${kind}-preparation`, use,
      ...(path.length === 0 ? {} : { resource: resourceRef("composition", "layout", path) }),
      message: `The chart${where} has ${count} ${noun}${count === 1 ? "" : "s"}: ${renderers} draws ${count === 1 ? "it" : "them"} only ` +
        `after await ${use}(program); the PNG and PDF renderers prepare ${count === 1 ? "it" : "them"} themselves.` });
  }
  return findings;
}

function inspectProgramRefusing(program, { target } = {}) {
  requireProgram(program);
  if (target !== undefined) validateTarget(target);
  const views = [], layouts = [], grown = [];
  function visit(current, path = [], namespaces = []) {
    const visited = new Set();
    const active = new Set();
    function validateGraphic(id) {
      if (active.has(id)) throw new Error(`Graphic hierarchy contains a cycle at "${id}".`);
      if (visited.has(id)) throw new Error(`Graphic "${id}" is referenced more than once.`);
      const object = current.graphicSpec.objects[id];
      if (object === undefined) throw new Error(`Graphic hierarchy references missing object "${id}".`);
      visited.add(id); active.add(id);
      for (const child of object.children ?? []) validateGraphic(child);
      active.delete(id);
    }
    for (const id of current.graphicSpec.order) validateGraphic(id);
    if (current.materializationConfigs.canvas?.responsive !== undefined &&
        (target === undefined || canonical(path) === canonical(target.childPath ?? []))) {
      layouts.push({ childPath: path, policy: current.materializationConfigs.canvas.responsive,
        result: current.materializationConfigs.canvas.responsiveResult,
        labels: Object.entries(current.guideConfigs.axis ?? {}).flatMap(([id, axis]) =>
          axis.labels?.responsiveResult === undefined ? [] : [{ id, policy: axis.labels.responsive ?? ADOPTED_LABEL_POLICY, result: axis.labels.responsiveResult }]) });
    }
    const requested = current.materializationConfigs.canvas?.requestedSize;
    const drawn = current.graphicSpec.objects.canvas?.properties;
    // A composition keeps the whole size asked of it; it grew only when it is
    // drawn at another (a composed Canvas is whole pixels).
    const grew = requested !== undefined && ["width", "height"].some(side =>
      requested[side] !== undefined && Math.abs(drawn[side] - requested[side]) >= 1);
    if (grew && (target === undefined || canonical(path) === canonical(target.childPath ?? []))) {
      const { width, height } = drawn;
      const asked = `${requested.width ?? width}×${requested.height ?? height}`;
      // The author asked for one size and the chart is drawn at another: say so.
      grown.push({ severity: "info", code: "canvas-grown", reason: "guide-space",
        message: current.compositionSpec === undefined
          ? `The Canvas${path.length === 0 ? "" : ` of child "${path.join("/")}"`} grew from the requested ` +
            `${asked} to ${width}×${height} to hold its guides and marks. ` +
            "Use editCanvas({ layout: \"strict\" }) to keep the requested size and refuse instead."
          : `The composed Canvas${path.length === 0 ? "" : ` of child "${path.join("/")}"`} grew from the requested ` +
            `${asked} to ${width}×${height}: its views cannot be drawn at a smaller share. ` +
            "Use editCanvas({ width, height }) to ask for a larger figure, or fewer columns or rows." });
    }
    if (target === undefined || canonical(path) === canonical(target.childPath ?? [])) {
      grown.push(...keptAxisTitleFindings(current, path));
      grown.push(...missingRowFindings(current, path));
      grown.push(...unreadDataFindings(current, path));
      grown.push(...unplacedMarkFindings(current, path));
      // Text the layout drew differently from what was written: say so, so an
      // editor reading the chart back sees what changed and why.
      for (const { code, reason, guide, message } of layoutAdaptations(current)) {
        grown.push({ severity: "info", code, reason,
          message: path.length === 0 ? message : `In child "${path.join("/")}": ${message}`,
          resource: resourceRef("guide", guide, path.length === 0 ? undefined : path) });
      }
    }
    const appearance = appearanceContext(current, ACTION_DESCRIPTORS);
    const scopedKey = key => namespaces.reduceRight((result, namespace) => namespaceItemKey(result, namespace), key);
    const first = views.length;
    for (const layer of current.semanticSpec.layers) views.push(inspectMark(current, layer, path, appearance, scopedKey));
    if (target === undefined || canonical(path) === canonical(target.childPath ?? [])) {
      grown.push(...dormantFindings(current, path));
      grown.push(...drawFindings(current, views.slice(first), path));
    }
    for (const id of Object.keys(current.semanticSpec.guides)) {
      views.push(inspectGuide(current, id, path, appearance));
    }
    if (Object.keys(current.semanticSpec.title).length > 0) {
      views.push(inspectGuide(current, "title", path, appearance));
    }
    for (const [id, child] of Object.entries(current.children)) visit(child, [...path, id], [...namespaces, `${current.compositionSpec.id}-${id}`]);
  }
  visit(program);
  if (target === undefined) grown.push(...untargetedFindings(program));
  let filtered = views;
  if (target !== undefined) {
    const current = atChildPath(program, target.childPath);
    const targetResource = findResource(program, target);
    if (targetResource === undefined) {
      throw new Error(`Unknown ${target.kind} "${target.id}".`);
    }
    filtered = views.filter(view => {
      if (canonical(view.owner.childPath ?? []) !== canonical(target.childPath ?? [])) return false;
      if (target.kind === "mark") return view.owner.id === target.id;
      const layer = findLayer(current, view.owner.id);
      if (target.kind === "data" || STORED_RESOURCE_KINDS.includes(target.kind)) return view.sourceRefs.some(ref => ref.kind === target.kind && ref.id === (target.kind === "data" ? targetResource.id : target.id));
      if (target.kind === "coordinate") return layer?.coordinate === target.id;
      if (target.kind === "scale") return Object.values(layer?.encoding ?? {}).some(
        encoding => encoding?.scale === target.id || encoding?.dimensions?.some(dimension => dimension.scale === target.id)
      );
      if (target.kind === "guide") return view.owner.kind === "guide" && view.owner.id === target.id;
      return false;
    });
  }
  const calculations = [];
  function collectCalculations(current, path = []) {
    for (const family of Object.values(current.materializationConfigs.calculations ?? {})) {
      if (!isPlainObject(family)) continue;
      for (const report of Object.values(family)) {
        calculations.push(path.length === 0 ? report : { ...report, childPath: path });
      }
    }
    for (const [id, child] of Object.entries(current.children)) {
      collectCalculations(child, [...path, id]);
    }
  }
  collectCalculations(program);
  const unsupported = filtered.filter(view => view.logicalDataItems === null).map(view => view.owner);
  return cloneAndFreeze({
    version: 1, views: filtered,
    ...(layouts.length === 0 ? {} : { layouts }),
    calculations,
    checks: [{ name: "pixel-visibility", status: "not_run", evidencePaths: [], findings: [] }],
    findings: [...grown, ...filtered.flatMap(view => view.flags.filter(flag => flag.reason === "orphan-style" && flag.count > 0).map(flag => ({ severity: "info", code: "orphan-style", reason: "missing-node", message: `${flag.count} resource-backed style targets are dormant until their exact items return.`, resource: view.owner })))], coverage: { partial: filtered.some(view => view.checks.some(check => check.status !== "passed")), unsupported }
  });
}

// Shared native final-item inspection for recommendations and direct selection.
const markItemInspections = new WeakMap();
function getMarkItemsRefusing(program, { target, grain = 'item' } = {}) {
  requireProgram(program);
  const view = typeof target === 'object' ? atChildPath(program, target.childPath) : program;
  const requested = typeof target === 'object' ? target.id : target;
  const layer = requested ?? resolveEligibleLayer(view, { label: 'mark items', predicate: l => findSelectionPolicy(l.mark?.type) !== undefined }).id;
  let stored = markItemInspections.get(program);
  if (!stored) markItemInspections.set(program, stored = new Map());
  const path = typeof target === "object" ? target.childPath ?? [] : [];
  const key = JSON.stringify([path, layer, grain]);
  let parent = program;
  const namespaces = path.map(id => { const namespace = `${parent.compositionSpec.id}-${id}`; parent = parent.children[id]; return namespace; });
  const scopedKey = key => namespaces.reduceRight((result, namespace) => namespaceItemKey(result, namespace), key);
  if (stored.has(key)) return stored.get(key);
  const appearance = appearanceContext(view, ACTION_DESCRIPTORS);
  const graphics = new Map();
  for (const [id, object] of Object.entries(view.graphicSpec.objects)) {
    graphics.set(id, object);
    for (const child of object.items ?? []) graphics.set(child.id, { type: child.type ?? object.type, properties: child.properties, identity: child.identity });
  }
  const result = cloneAndFreeze(highlightTargets(view, layer).flatMap(id => resolveMarkItems(view, id, grain).map(item => {
    const geometry = item.graphicIds.map(id => graphics.get(id)).filter(Boolean).map(g => ({ type:g.type, properties:g.properties }));
    const bounds = geometry.map(g => {
      const p = g.properties;
      if (p.commands) return resolvePathCommandBounds(p.commands);
      if (g.type === 'circle') return {left:p.x-p.radius,top:p.y-p.radius,right:p.x+p.radius,bottom:p.y+p.radius};
      if (g.type === 'line') return {left:Math.min(p.x1,p.x2),top:Math.min(p.y1,p.y2),right:Math.max(p.x1,p.x2),bottom:Math.max(p.y1,p.y2)};
      if (g.type === 'rect') return {left:p.x,top:p.y,right:p.x+p.width,bottom:p.y+p.height};
      return unionConcreteGraphicBounds({objects:{item:g},order:['item']}, ['item'], view.materializationConfigs.textMetrics, { includeEffects: false });
    }).filter(Boolean);
    const visible = ["image", "table"].includes(item.markType) ? unionConcreteGraphicBounds(view.graphicSpec, item.graphicIds) : undefined;
    return { key:scopedKey(item.key), target:item.layer, markType:item.markType, grain, fields:item.fields,
      ...(item.representationKeys === undefined ? {} : { representationKeys: item.representationKeys.map(scopedKey) }),
      ...(item.visible === undefined ? {} : { visible: item.visible, navigation: item.navigation }),
      channels:item.channels, properties:item.properties, rows:item.rows, geometry,
      appearance:item.graphicIds.flatMap((graphicId, index) => { const graphic = graphics.get(graphicId); return graphic ? markAppearance(appearance, findLayer(view, item.layer), item, graphic, resourceRef("mark", item.layer, path), scopedKey(item.key), String(index)) : []; }),
      bounds:visible ?? (bounds.length ? {left:Math.min(...bounds.map(b=>b.left)),top:Math.min(...bounds.map(b=>b.top)),right:Math.max(...bounds.map(b=>b.right)),bottom:Math.max(...bounds.map(b=>b.bottom))}:null) };
  })));
  stored.set(key,result); return result;
}

// Their refusals state a reason, as an action's do (core/refusals.js).
export const getExpressionFunctions = /* @__PURE__ */ statingReasons(getExpressionFunctionsRefusing);
export const getPlotComposition = /* @__PURE__ */ statingReasons(getPlotCompositionRefusing);
export const listPlots = /* @__PURE__ */ statingReasons(listPlotsRefusing);
export const listResources = /* @__PURE__ */ statingReasons(listResourcesRefusing);
export const getProjectionView = /* @__PURE__ */ statingReasons(getProjectionViewRefusing);
export const getDatasetSchema = /* @__PURE__ */ statingReasons(getDatasetSchemaRefusing);
export const describeAction = /* @__PURE__ */ statingReasons(describeActionRefusing);
export const comparePrograms = /* @__PURE__ */ statingReasons(compareProgramsRefusing);
export const programMeaning = /* @__PURE__ */ statingReasons(programMeaningRefusing);
export const sameChart = /* @__PURE__ */ statingReasons(sameChartRefusing);
export const inspectProgram = /* @__PURE__ */ statingReasons(inspectProgramRefusing);
export const getMarkItems = /* @__PURE__ */ statingReasons(getMarkItemsRefusing);
