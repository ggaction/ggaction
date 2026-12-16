// What a program says and draws, without the identity it allocated.
//
// Two programs authored independently (a replay, a loaded copy, a second
// session) allocate distinct dataset lineages, generated row keys and the
// graphic IDs derived from them. These are bookkeeping: they never change
// what the chart means or draws. `withoutAllocatedIdentity` removes or
// renumbers them, and only where the reference is proven to point at a dataset
// of the same value; orphaned or mismatched references keep their identity
// and stay unequal. Pure and browser-safe.
import { contentDigest } from "./contentDigest.js";

// A graphic property stated at the value every renderer draws when it is
// absent draws the same picture: opacity 1 is no opacity, blend "normal" no
// blend. Meaning reads such a property as absent.
const DRAWN_DEFAULTS = Object.freeze({ opacity: 1, blend: "normal" });
const drawnDefault = (key, value) => Object.hasOwn(DRAWN_DEFAULTS, key) && DRAWN_DEFAULTS[key] === value;
const withoutDrawnDefaults = properties => properties === null || typeof properties !== "object" || Array.isArray(properties) ? properties
  : Object.fromEntries(Object.entries(properties).filter(([key, value]) => !drawnDefault(key, value)));

const DATASET_IDENTITY = new Set(["logicalId", "revision", "allocationId", "rowKeys", "nextGeneratedKey", "lineage"]);
const DATA_REFERENCE_KEYS = new Set(["kind", "id", "logicalId", "revision"]);

const isDataset = value => typeof value?.id === "string" &&
  (Object.hasOwn(value, "values") || Object.hasOwn(value, "transform"));
const datasetReferenceKey = value => JSON.stringify([value.id, value.revision, value.logicalId]);

function collectDatasetReferences(value, references = new Map()) {
  if (value === null || typeof value !== "object" || value instanceof Date) return references;
  if (isDataset(value)) {
    if (typeof value.logicalId === "string" && Number.isSafeInteger(value.revision)) {
      references.set(datasetReferenceKey(value), value);
    }
    return references;
  }
  for (const child of Object.values(value)) collectDatasetReferences(child, references);
  return references;
}

// Observed graph edges are keyed by the allocated row key of their source row.
function normalizeObservedOccurrences(value, references) {
  if (value.kind !== "graph" || value.provenance?.origin !== "observed" ||
      !value.options?.definition || Object.hasOwn(value.options.definition, "edgeKey")) return value;
  const input = value.inputs?.[value.options.roles?.edges];
  const dataset = input?.kind === "data" && references.get(datasetReferenceKey(input));
  const model = value.result?.model;
  if (!dataset || !Array.isArray(model?.edges) || !Array.isArray(model.adjacency)) return value;
  const keys = new Map();
  for (const edge of model.edges) {
    const row = edge.sourceRows?.length === 1 ? edge.sourceRows[0] : undefined;
    if (!Number.isInteger(row) || row < 0 || typeof dataset.rowKeys?.[row] !== "string") continue;
    const occurrence = JSON.stringify([dataset.logicalId, dataset.rowKeys[row]]);
    const allocated = JSON.stringify(["observed-occurrence", occurrence]);
    if (edge.key !== allocated) continue;
    const stableRow = dataset.keySpec?.mode === "generated" ? `row:${row}` : dataset.rowKeys[row];
    keys.set(allocated, JSON.stringify(["observed-occurrence", JSON.stringify([dataset.id, stableRow])]));
  }
  if (keys.size === 0) return value;
  const normalizeKey = key => keys.get(key) ?? key;
  return { ...value, result: { ...value.result, model: { ...model,
    edges: model.edges.map(edge => ({ ...edge, key: normalizeKey(edge.key) })),
    adjacency: model.adjacency.map(node => ({ ...node,
      incoming: Array.isArray(node.incoming) ? node.incoming.map(normalizeKey) : node.incoming,
      outgoing: Array.isArray(node.outgoing) ? node.outgoing.map(normalizeKey) : node.outgoing
    }))
  } } };
}

// Resource results with rows of their own (geometry, joins, levels of detail,
// routes, closures) carry the allocation namespace of their generated row keys.
function normalizeResultIdentity(value) {
  const identity = value.result?.identity;
  if (identity === null || typeof identity !== "object" ||
      (typeof identity.logicalId !== "string" && typeof identity.allocationId !== "string")) return value;
  const { logicalId, allocationId, ...kept } = identity;
  return { ...value, result: { ...value.result, identity: renumberGeneratedKeys(kept) } };
}

function renumberGeneratedKeys(identity) {
  if (identity.keySpec?.mode === "generated" && Array.isArray(identity.rowKeys)) {
    const namespaces = new Map();
    identity.rowKeys = identity.rowKeys.map(key => {
      let decoded;
      try { decoded = JSON.parse(key); } catch { return key; }
      if (!Array.isArray(decoded) || decoded.length !== 3 || decoded[0] !== "generated" ||
          typeof decoded[1] !== "string" || !decoded[1] || !Number.isSafeInteger(decoded[2]) ||
          decoded[2] < 0 || decoded[2] >= identity.nextGeneratedKey || JSON.stringify(decoded) !== key) return key;
      if (!namespaces.has(decoded[1])) namespaces.set(decoded[1], namespaces.size);
      return JSON.stringify(["generated", `allocation:${namespaces.get(decoded[1])}`, decoded[2]]);
    });
  }
  return identity;
}

// Table cell collections are named by a digest of their allocated item key.
function normalizeTableCellCollections(value) {
  if (!value.objects || !Array.isArray(value.order)) return value;
  const ids = new Map(), targets = new Set();
  for (const [owner, parent] of Object.entries(value.objects)) for (const id of parent.children ?? []) {
    const cell = value.objects[id], identity = cell?.items?.[0]?.identity;
    if (cell?.type !== "collection" || !identity || !cell.items.every(item => item.identity?.key === identity.key)) continue;
    let key, token;
    try { key = JSON.parse(identity.key); token = JSON.parse(key[3][1]); } catch { continue; }
    const localKey = Array.isArray(key[0]) ? JSON.stringify([[], ...key.slice(1)]) : identity.key;
    if (![identity.key, localKey].some(candidate => id === `${owner}-cell-${contentDigest(candidate)}`)) continue;
    if (key[2] !== "item" || token[0] !== "array" || token[1]?.[0] !== "table-cell" ||
        token[1].length !== 4 || !["header", "body", "footer"].includes(token[1][1])) continue;
    const meaning = [...token[1]];
    if (typeof meaning[2] === "string") {
      try {
        const row = JSON.parse(meaning[2]);
        if (row[0] === "generated" && row.length === 3 && typeof row[1] === "string" && row[1] && Number.isSafeInteger(row[2]) && row[2] >= 0) {
          meaning[2] = JSON.stringify(["generated", "allocation", row[2]]);
        }
      } catch { continue; }
    }
    const stable = `${owner}-cell-${contentDigest(JSON.stringify([identity.lineage?.data, meaning]))}`;
    if (Object.hasOwn(value.objects, stable) && stable !== id) continue;
    if (targets.has(stable)) return value;
    targets.add(stable);
    ids.set(id, stable);
  }
  if (!ids.size) return value;
  return { ...value, order: value.order.map(id => ids.get(id) ?? id), objects: Object.fromEntries(Object.entries(value.objects).map(([id, object]) => [ids.get(id) ?? id, {
    ...object, ...(object.children ? { children: object.children.map(child => ids.get(child) ?? child) } : {}),
    ...(ids.has(id) ? { items: object.items.map(item => ({ ...item, id: item.id.replace(id, ids.get(id)) })) } : {})
  }])) };
}

function normalize(value, index, references) {
  if (Array.isArray(value)) return value.map((child, childIndex) => normalize(child, childIndex, references));
  if (value === null || typeof value !== "object" || value instanceof Date) return value;
  value = normalizeTableCellCollections(normalizeResultIdentity(normalizeObservedOccurrences(value, references)));
  const dataset = isDataset(value);
  const dataReference = value.kind === "data" &&
    Object.keys(value).length === DATA_REFERENCE_KEYS.size &&
    Object.keys(value).every(key => DATA_REFERENCE_KEYS.has(key)) &&
    references.has(datasetReferenceKey(value));
  const rowDataset = references.get(datasetReferenceKey({ id: value.data, logicalId: value.logicalDataId, revision: value.revision }));
  const rowIndex = rowDataset?.rowKeys?.indexOf(value.rowKey) ?? -1;
  const rowReference = typeof value.rowKey === "string" && typeof value.role === "string" && rowIndex >= 0;
  const item = typeof value.id === "string" && value.properties !== undefined;
  return Object.fromEntries(Object.entries(value).flatMap(([key, child]) => {
    if (dataset && (DATASET_IDENTITY.has(key) || key === "keySpec" && child.mode === "generated") || item && key === "identity") return [];
    if (dataReference && key === "logicalId") return [];
    if (rowReference && key === "logicalDataId") return [];
    if (rowReference && key === "rowKey" && rowDataset.keySpec?.mode === "generated") return [[key, `row:${rowIndex}`]];
    if (item && key === "id" && Number.isInteger(index)) return [[key, child.replace(/:[a-f0-9]{64}$/, `:${index}`)]];
    if (key === "properties" && (item || typeof value.type === "string")) return [[key, normalize(withoutDrawnDefaults(child), undefined, references)]];
    return [[key, normalize(child, undefined, references)]];
  }));
}

/** Any program state value, with allocated identity removed or renumbered. */
export function withoutAllocatedIdentity(value, index) {
  return normalize(value, index, collectDatasetReferences(value));
}

const MEANING_KEYS = Object.freeze(["semanticSpec", "graphicSpec", "compositionSpec"]);

/** The meaning of a program: what it says (semantic and composition intent) and what it draws. */
export function meaningOf(program) {
  return withoutAllocatedIdentity(meaningState(program));
}

function meaningState(program) {
  const state = {};
  for (const key of MEANING_KEYS) if (program[key] !== undefined) state[key] = program[key];
  const children = Object.entries(program.children ?? {});
  if (children.length) state.children = Object.fromEntries(children.map(([id, child]) => [id, meaningState(child)]));
  return state;
}

/** Exact structural equality of two meaning values (key order ignored; Dates by time; numbers by Object.is except ±0). */
export function equalMeaning(a, b) {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b);
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((value, index) => equalMeaning(value, b[index]));
  const keys = Object.keys(a).filter(key => a[key] !== undefined);
  const other = Object.keys(b).filter(key => b[key] !== undefined);
  return keys.length === other.length && keys.every(key => Object.hasOwn(b, key) && equalMeaning(a[key], b[key]));
}
