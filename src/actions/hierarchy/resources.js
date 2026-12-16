import { readNativeGraphRouteUpdatePlan } from "../../resources/graphRoutes.js";
import { finishRouteStages } from "../../grammar/graph/routes/valueHash.js";
import { recoverPartitionFocus } from "../../grammar/hierarchy/partitionView.js";
import { hierarchyLayoutModel } from "../../grammar/hierarchy/model.js";
import { prunePartitionSelections } from "./partition.js";
import { ownRecord } from "../../core/ownData.js";
import { isPlainObject } from "../../core/immutable.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { closedAction } from "../../core/action.js";
import { annotateError, nothingStated } from "../../core/diagnostics.js";
import { validateUserId } from "../../core/identifiers.js";
import { HIERARCHY_SOURCE_FIELDS, normalizeHierarchySource } from "../../grammar/hierarchy/options.js";
import { findStoredResource, resolveInputReference } from "../../selectors/resources.js";
import { resolveHierarchyDataset, resolveHierarchyResource } from "../../selectors/hierarchy.js";
import { createHierarchyResource, createHierarchyLayoutResource } from "../../materialization/hierarchy/resources.js";
import { withPreparedResourceResults } from "../primitives/preparedResourceContext.js";
import { mapLayerResourceBindings } from "../../core/resourceReferences.js";
import { resolveHierarchyPlot } from "../../materialization/hierarchy/plot.js";
import { prepareEdgeRouteRevisionStages, materializeEdgeRouteConsumers } from "../graphs/routeClosure.js";

export function preflightHierarchyLayouts(program, resources, layouts) {
  const replacements = new Map(layouts.map(layout => [layout.id, layout]));
  const views = new Map();
  const originals = new Map(program.semanticSpec.resources.filter(resource => resource.kind === "layout").map(resource => [resource.id, resource]));
  for (const layer of program.semanticSpec.layers) {
    if (layer.mark.type !== "partition" || layer.partitionView.focusKey === null) continue;
    const replacement = replacements.get(layer.hierarchyBinding.layout.id);
    if (!replacement) continue;
    const previous = originals.get(replacement.id);
    const recovery = recoverPartitionFocus(hierarchyLayoutModel(previous.result), hierarchyLayoutModel(replacement.result), layer.partitionView.focusKey);
    if (recovery.reason === "retained") continue;
    const focusKey = recovery.reason === "ancestor" ? recovery.focusKey : null;
    views.set(layer.id, { ...layer.partitionView, focusKey, recovery: { previousFocusKey: recovery.previousFocusKey, reason: recovery.reason } });
  }
  const proposedLayers = program.semanticSpec.layers.map(layer => views.has(layer.id) ? { ...layer, partitionView: views.get(layer.id) } : layer);
  const layers = mapLayerResourceBindings(proposedLayers, ref => {
    const replacement = ref.kind === "layout" ? replacements.get(ref.id) : undefined;
    return replacement === undefined ? ref : { ...ref, revision: replacement.revision };
  });
  const preview = { ...program, semanticSpec: { ...program.semanticSpec, resources, layers } };
  for (const layer of layers) if (replacements.has(layer.hierarchyBinding?.layout.id)) {
    resolveHierarchyPlot(preview, layer, program.materializationConfigs.marks[layer.id].hierarchyPlot);
  }
  return views;
}

export function applyPartitionViews(program, views) {
  let next = program;
  for (const [id, view] of views) next = next.editSemantic({ property: `layer[${id}].partitionView`, value: view });
  return next;
}

function requireMissing(program, kind, id) {
  validateUserId(id, `${kind} id`);
  if (findStoredResource(program, kind, id)) throw annotateError(new Error(`${kind} already exists.`), { code: "duplicate-id", resourceId: id });
}
function patchOptions(args, omitted) {
  const patch = Object.fromEntries(Object.entries(args).filter(([key]) => !omitted.includes(key)));
  if (!Object.keys(patch).length) throw nothingStated(new TypeError("Hierarchy edit requires a nonempty patch."));
  if (Object.values(patch).some(value => value === undefined)) throw new TypeError("Hierarchy edits cannot contain undefined; omission preserves intent.");
  return patch;
}

export function writeHierarchyResource(program, resource) {
  return finishRouteStages(writeHierarchyResourceStages(program, resource));
}

export function* writeHierarchyResourceStages(program, resource, scope) {
  return applyHierarchyResourcePlan(program, yield* planHierarchyResourceStages(program, resource, scope), scope);
}

export function* planHierarchyResourceStages(program, resource, scope) {
  const layouts = program.semanticSpec.resources.filter(candidate => candidate.kind === "layout" &&
    candidate.inputs.length === 1 && candidate.inputs[0].kind === "hierarchy" && candidate.inputs[0].id === resource.id);
  const preview = { ...program, semanticSpec: { ...program.semanticSpec, resources: program.semanticSpec.resources.map(candidate =>
    candidate.kind === "hierarchy" && candidate.id === resource.id ? resource : candidate) } };
  const replacements = layouts.map(layout => ({ previous: { kind: "layout", id: layout.id, revision: layout.revision },
    resource: createHierarchyLayoutResource({ id: layout.id, revision: layout.revision + 1, hierarchy: resource, options: layout.options, program: preview }) }));
  const nextLayouts = new Map(replacements.map(({ resource }) => [resource.id, resource]));
  const routes = yield* prepareEdgeRouteRevisionStages(program, preview.semanticSpec.resources.map(candidate => candidate.kind === "layout"
    ? nextLayouts.get(candidate.id) ?? candidate : candidate), scope);
  const views = preflightHierarchyLayouts(program, routes.resources, [...nextLayouts.values()]);
  return { resource, replacements, routes, views, layoutIds: new Set(layouts.map(layout => layout.id)) };
}

export function applyHierarchyResourcePlan(program, { resource, replacements, routes, views, layoutIds }, scope) {
  scope?.ledger.check();
  const entered = applyPartitionViews(program, views);
  const next = withPreparedResourceResults(entered, { property: `resource[hierarchy:${resource.id}]`, value: resource }, [...replacements, ...routes.entries],
    args => entered.editSemantic(args), [], scope);
  return materializeEdgeRouteConsumers(materializeLayouts(next, layoutIds, program), routes.ids);
}

export const createHierarchyData = /* @__PURE__ */ closedAction(
  { op: "createHierarchyData", description: "Create validated hierarchy data." }, ["id", "data", ...HIERARCHY_SOURCE_FIELDS], function (args = {}) {
    requireMissing(this, "hierarchy", args.id);
    const { id, data, ...options } = args, dataset = resolveHierarchyDataset(this, data);
    const resource = createHierarchyResource({ id, dataset, options });
    return this.editSemantic({ property: `resource[hierarchy:${id}]`, value: resource });
  });

export function editedHierarchyResource(program, args, previous) {
  const { data, ...patch } = patchOptions(args, ["target"]);
  const dataset = data === undefined ? resolveInputReference(program, previous.inputs[0]) : resolveHierarchyDataset(program, data);
  const options = normalizeHierarchySource(patch, previous.options);
  return createHierarchyResource({ id: previous.id, revision: previous.revision + 1, dataset, options });
}

export const editHierarchyData = /* @__PURE__ */ closedAction(
  { op: "editHierarchyData", description: "Revise hierarchy data and its dependent layouts." }, ["target", "data", ...HIERARCHY_SOURCE_FIELDS], function (args = {}) {
    const previous = resolveHierarchyResource(this, "hierarchy", args.target);
    const prepared = readNativeGraphRouteUpdatePlan(this, args, editHierarchyData);
    if (prepared !== undefined) {
      if (prepared.plan.previous !== previous) throw new TypeError("Prepared hierarchy input is stale.");
      return applyHierarchyResourcePlan(this, prepared.plan.plan, prepared.scope);
    }
    const resource = editedHierarchyResource(this, args, previous);
    return writeHierarchyResource(this, resource);
  });

// A treemap fills the Canvas plot area unless its options say otherwise: the
// size defaults to that area in pixels, with no padding and squarified cells.
// The stored layout states every value, so it replays the same.
function treemapOptionsOnCanvas(program, options = {}) {
  if (!isPlainObject(options) || Object.hasOwn(options, "size") && Object.hasOwn(options, "padding") && Object.hasOwn(options, "method")) return options;
  const frame = program.graphicSpec.objects.canvas === undefined ? undefined : resolveGraphicBounds(program);
  return { ...(frame === undefined ? {} : { size: [frame.width, frame.height] }), padding: 0, method: "squarify", ...options };
}

// A tree fills the Canvas plot area the same way unless its options say
// otherwise: its leaves share the breadth and its levels the depth, with
// vertical orientation. The stored layout states every value.
const TREE_NODE = 8;
function treeOptionsOnCanvas(program, hierarchy, options = {}) {
  if (!isPlainObject(options) || ["nodeSize", "siblingGap", "depthGap", "orientation"].every(key => Object.hasOwn(options, key))) return options;
  const frame = program.graphicSpec.objects.canvas === undefined ? undefined : resolveGraphicBounds(program);
  const nodes = hierarchy?.result?.nodes ?? [];
  const leaves = Math.max(1, nodes.filter(node => (node.childrenKeys ?? []).length === 0).length);
  const parents = new Map(nodes.map(node => [node.key, node.parentKey]));
  const depthOf = key => { let depth = 0; for (let at = parents.get(key); at !== null && at !== undefined; at = parents.get(at)) depth += 1; return depth; };
  const levels = Math.max(1, ...nodes.map(node => depthOf(node.key)));
  const orientation = options.orientation ?? "vertical";
  const [breadth, depth] = frame === undefined ? [leaves * 4 * TREE_NODE, levels * 8 * TREE_NODE]
    : orientation === "horizontal" ? [frame.height, frame.width] : [frame.width, frame.height];
  return { nodeSize: [TREE_NODE, TREE_NODE], siblingGap: Math.max(0, breadth / leaves - TREE_NODE),
    depthGap: Math.max(0, (depth - TREE_NODE) / levels - TREE_NODE), orientation, ...options };
}

export const layoutHierarchy = /* @__PURE__ */ closedAction(
  { op: "layoutHierarchy", description: "Compute and store an explicit hierarchy layout." }, ["id", "hierarchy", "method", "order", "options"], function (args = {}) {
    requireMissing(this, "layout", args.id);
    const hierarchy = resolveHierarchyResource(this, "hierarchy", args.hierarchy);
    const options = args.method === "treemap" ? treemapOptionsOnCanvas(this, args.options)
      : args.method === "tree" && (args.options?.orientation ?? "vertical") !== "radial" ? treeOptionsOnCanvas(this, hierarchy, args.options) : args.options;
    const resource = createHierarchyLayoutResource({ id: args.id, hierarchy, program: this,
      options: { method: args.method, ...(args.order === undefined ? {} : { order: args.order }), ...(options === undefined ? {} : { options }) } });
    return this.editSemantic({ property: `resource[layout:${args.id}]`, value: resource });
  });

export function editHierarchyLayout(program, args, previous) {
  return finishRouteStages(editHierarchyLayoutStages(program, args, previous));
}

export function* editHierarchyLayoutStages(program, args, previous, scope) {
  const plan = yield* planHierarchyLayoutStages(program, args, previous, scope);
  return applyHierarchyLayoutPlan(program, plan, scope);
}

export function* planHierarchyLayoutStages(program, args, previous, scope) {
  const patch = patchOptions(args, ["target"]);
  if (patch.options !== undefined) ownRecord(patch.options, "Hierarchy layout options");
  const priorOptions = { ...previous.options.options };
  if (patch.options?.orientation !== undefined && patch.options.orientation !== "radial") {
    for (const key of ["radius", "startAngle", "sweep"]) delete priorOptions[key];
  }
  const options = { ...previous.options, ...patch, options: { ...priorOptions, ...patch.options } };
  const resource = createHierarchyLayoutResource({ id: previous.id, revision: previous.revision + 1,
    hierarchy: resolveInputReference(program, previous.inputs[0]), options, program });
  const routes = yield* prepareEdgeRouteRevisionStages(program, program.semanticSpec.resources.map(candidate => candidate === previous ? resource : candidate), scope);
  const views = preflightHierarchyLayouts(program, routes.resources, [resource]);
  return { resource, routes, views };
}

export function applyHierarchyLayoutPlan(program, { resource, routes, views }, scope) {
  scope?.ledger.check();
  const entered = applyPartitionViews(program, views);
  const next = withPreparedResourceResults(entered, { property: `resource[layout:${resource.id}]`, value: resource }, routes.entries, args => entered.editSemantic(args), [], scope);
  return materializeEdgeRouteConsumers(materializeLayouts(next, new Set([resource.id]), program), routes.ids);
}

export function registerHierarchyResourceActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, { createHierarchyData, editHierarchyData, layoutHierarchy });
}

export function reviseHierarchyInputs(program, replacements) {
  let next = program;
  for (const resource of program.semanticSpec.resources) {
    if (resource.kind !== "hierarchy") continue;
    const data = replacements.get(resource.inputs[0].id);
    if (data !== undefined) next = next.editHierarchyData({ target: resource.id, data });
  }
  return next;
}

function materializeLayouts(program, ids, previousProgram) {
  let next = program;
  for (const layer of program.semanticSpec.layers) if (ids.has(layer.hierarchyBinding?.layout.id)) {
    next = next[layer.mark.type === "tree" ? "materializeTreePlot" : layer.mark.type === "partition" ? "materializePartitionPlot" : "materializeTreemapPlot"]({ id: layer.id });
    if (layer.mark.type === "partition") next = prunePartitionSelections(next, layer.id, resolveHierarchyPlot(next, layer, next.markConfigs[layer.id].hierarchyPlot), previousProgram);
  }
  return next;
}
