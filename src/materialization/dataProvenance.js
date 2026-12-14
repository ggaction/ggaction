import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { validateUserId } from "../core/identifiers.js";
import { findTransformTopology } from "../grammar/transformTopology.js";
import { findDataset, hasDataset, nextRevisionDatasetId } from "../selectors/datasets.js";
import { requireLayer } from "../selectors/layers.js";

function validateRevisionRole(value) {
  if (typeof value !== "string" || !/^[A-Za-z][A-Za-z0-9]*$/.test(value)) {
    throw new TypeError(
      "Derived dataset revision role must be an alphanumeric identifier."
    );
  }
  return value;
}

export function planDerivedDataRevision(program, options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError("Derived dataset revision options must be a plain object.");
  }
  const owner = validateUserId(options.owner, "Derived dataset revision owner");
  const role = validateRevisionRole(options.role);
  const previous = options.previous === undefined
    ? undefined
    : validateUserId(options.previous, "Previous derived dataset id");
  if (previous !== undefined && !hasDataset(program, previous)) {
    throw new Error(`Unknown previous derived dataset "${previous}".`);
  }
  if (!Array.isArray(options.consumers)) {
    throw new TypeError("Derived dataset revision consumers must be an array.");
  }
  const consumers = options.consumers.map(id => {
    const validated = validateUserId(id, "Derived dataset consumer id");
    requireLayer(program, validated);
    return validated;
  });
  if (new Set(consumers).size !== consumers.length) {
    throw new Error("Derived dataset revision consumers must be unique.");
  }
  // Named after the owner and numbered after the revision it replaces.
  const id = nextRevisionDatasetId(program, previous ?? owner, role, { base: owner });
  return cloneAndFreeze({
    id,
    ...(previous === undefined ? {} : { previous }),
    rebinds: consumers.map(consumer => ({ id: consumer, data: id })),
    ...(previous === undefined ? {} : { release: { id: previous } })
  });
}

export function findUpstreamTransform(program, dataset, type) {
  const visited = new Set();
  let current = dataset;
  while (current !== undefined && !visited.has(current.id)) {
    visited.add(current.id);
    if (current.transform?.length !== 1) return undefined;
    const transform = current.transform[0];
    if (Array.isArray(type) ? type.includes(transform.type) : transform.type === type) return transform;
    if (findTransformTopology(transform.type)?.provenanceTransparent !== true) {
      return undefined;
    }
    current = findDataset(program, current.source);
  }
  return undefined;
}
