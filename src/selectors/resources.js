import { requireLayer } from "./layers.js";
import { annotateError } from "../core/diagnostics.js";
import { requireDataset } from "./datasets.js";

const rowKeys = new WeakMap();
function hasRowKey(dataset, key) {
  let keys = rowKeys.get(dataset);
  if (keys === undefined) { keys = new Set(dataset.rowKeys); rowKeys.set(dataset, keys); }
  return keys.has(key);
}

export function findStoredResource(program, kind, id) {
  return program.semanticSpec.resources?.find(resource => resource.kind === kind && resource.id === id);
}

export function requireStoredResource(program, ref) {
  const resource = findStoredResource(program, ref.kind, ref.id);
  if (resource === undefined) {
    const candidates = (program.semanticSpec.resources ?? []).filter(resource => resource.kind === ref.kind).map(resource => resource.id);
    throw annotateError(new Error(`Referenced ${ref.kind === undefined ? "resource" : `${ref.kind} resource`} "${ref.id}" does not exist.` +
      (candidates.length === 0 ? "" : ` This chart has ${candidates.map(id => `"${id}"`).join(", ")}.`)), {
      code: "missing-resource", resourceId: ref.id, candidates
    });
  }
  if (ref.revision !== undefined && resource.revision !== ref.revision) throw annotateError(new Error("Resource reference is stale."), {
    code: "stale-result", resourceId: ref.id, expected: resource.revision, actual: ref.revision
  });
  return resource;
}

export function resolveInputReference(program, ref) {
  if (ref.kind !== "data") return requireStoredResource(program, ref);
  const dataset = requireDataset(program, ref.id);
  if (dataset.logicalId !== ref.logicalId || dataset.revision !== ref.revision) throw annotateError(new Error("Data input reference is stale."), {
    code: "stale-result", resourceId: ref.id, expected: dataset.revision, actual: ref.revision
  });
  return dataset;
}

export function dataInputReference(dataset) {
  return { kind: "data", id: dataset.id, logicalId: dataset.logicalId, revision: dataset.revision };
}

export function resolveRowReference(program, ref) {
  const dataset = resolveInputReference(program, { kind: "data", id: ref.data, logicalId: ref.logicalDataId, revision: ref.revision });
  if (!hasRowKey(dataset, ref.rowKey)) throw annotateError(new Error("Lineage input row no longer exists."), { code: "stale-result", resourceId: ref.data });
  return dataset;
}

export function resolveGraphicScope(program, identity) {
  let scope = program;
  for (const namespace of JSON.parse(identity.key)[0]) {
    const children = (scope.compositionSpec?.children ?? []).filter(id => `${scope.compositionSpec.id}-${id}` === namespace);
    if (children.length !== 1 || scope.children[children[0]] === undefined) {
      throw annotateError(new Error("Graphic identity has an unknown child scope."), { code: "missing-resource" });
    }
    scope = scope.children[children[0]];
  }
  return scope;
}

export function resolveGraphicLineage(program, identity) {
  const scope = resolveGraphicScope(program, identity);
  if (identity.lineage.kind === "screen") {
    const [, owner, grain, value] = JSON.parse(identity.key), layer = requireLayer(scope, owner);
    if (layer.mark.type !== "text" || layer.annotationAnchor?.space !== "screen" || grain !== "item" ||
        value[0] !== "annotation" || value[1] !== "screen") throw new TypeError("Screen lineage requires its exact screen annotation owner.");
    return layer;
  }
  if (identity.lineage.kind === "resource") return requireStoredResource(scope, identity.lineage.resource);
  const { data, logicalDataId, revision, rowKeys: keys } = identity.lineage;
  const dataset = resolveInputReference(scope, { kind: "data", id: data, logicalId: logicalDataId, revision });
  if (keys.some(key => !hasRowKey(dataset, key))) throw annotateError(new Error("Graphic lineage input row no longer exists."), {
    code: "stale-result", resourceId: data
  });
  return dataset;
}
