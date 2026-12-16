import { findLayer } from "../../selectors/layers.js";
import { findDataset } from "../../selectors/datasets.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { ownedChildren } from "../../selectors/markOwners.js";
import { findGraphicParent } from "../../grammar/schemas/graphicTree.js";
import { applyLayerDataRematerialization } from "../../materialization/dependencies.js";

export function retainStatisticalDependents(program, ownerId) {
  const references = new Map();
  const visited = new Set();
  const visit = id => {
    if (visited.has(id)) return;
    visited.add(id);
    const config = program.markConfigs[id]?.statisticalReference;
    if (config !== undefined) references.set(id, {
      config, encoding: findLayer(program, id).encoding
    });
    for (const child of ownedChildren(program, id)) visit(child);
  };
  visit(ownerId);
  let next = program;
  // Keep independently authored references and their labels through the
  // component replacement; removeMark otherwise treats them as source-owned.
  for (const id of references.keys()) {
    const { statisticalReference, ...config } = next.markConfigs[id];
    next = next._withMarkConfig(id, config);
    // Detached statistics must not temporarily look like ordinary data marks:
    // their derived value field would pollute axis-title/domain inference while
    // replacement components fulfill their guides.
    const encoding = findLayer(next, id).encoding;
    for (const channel of ["x", "y", "x2", "y2"]) {
      if (encoding[channel] !== undefined) {
        next = next.editSemantic({ property: `layer[${id}].encoding.${channel}`, remove: true });
      }
    }
  }
  return { program: next, references };
}

// A reference follows the scale it was drawn against: where the rebuilt source
// reads that scale along the other axis, the reference turns with it. This
// needs no knowledge of the plot's kind. `undefined`: the source no longer
// reads the scale, and the caller's own account of the axes decides.
function turnedWithSource(program, source, config, encoding, scales) {
  const drawn = encoding[config.axis]?.scale;
  const layer = findLayer(program, source);
  if (drawn === undefined || layer === undefined) return undefined;
  const scale = scales?.get(drawn)?.id ?? drawn;
  if (layer.encoding[config.axis]?.scale === scale) return false;
  return layer.encoding[config.axis === "x" ? "y" : "x"]?.scale === scale ? true : undefined;
}

export function restoreStatisticalDependents(program, references, { fallbackSource, fromAxis, toAxis, scales, operation }) {
  if (references.size === 0) return program;
  let next = program;
  const sources = new Set();
  for (const [id, { config, encoding }] of references) {
    const source = findLayer(next, config.source) === undefined ? fallbackSource : config.source;
    // A statistic of the plot is drawn along one of its two axes.
    const drawn = findLayer(next, source)?.encoding;
    if (operation !== undefined && drawn?.x?.scale === undefined && drawn?.y?.scale === undefined) {
      throw authoredStateNotKept(operation, {
        what: `"${id}", a statistic of "${source}"`,
        cause: "the plot it summarizes no longer has an x or y axis to draw it along.",
        guidance: `Remove it first: removeMark({ target: "${id}" }).`,
        reason: "reference-not-kept", use: "removeMark", target: id
      });
    }
    const turned = turnedWithSource(next, source, config, encoding, scales) ?? (fromAxis !== toAxis);
    const axis = !turned ? config.axis : config.axis === "x" ? "y" : "x";
    const channels = !turned ? [["x", "x"], ["y", "y"], ["x2", "x2"], ["y2", "y2"]]
      : [["x", "y"], ["y", "x"], ["x2", "y2"], ["y2", "x2"]];
    for (const [from, to] of channels) {
      for (const [key, value] of Object.entries(encoding[from] ?? {})) {
        next = next.editSemantic({ property: `layer[${id}].encoding.${to}.${key}`,
          value: key === "scale" ? scales?.get(value)?.id ?? value : value });
      }
    }
    next = next._withMarkConfig(id, {
      ...next.markConfigs[id],
      statisticalReference: { ...config, source, axis }
    });
    sources.add(source);
  }
  // Recreate these graphics after the new components, retaining overlays'
  // authored styles while placing them above their source as before.
  const graphics = new Map();
  const removeGraphics = id => {
    if (graphics.has(id)) return;
    graphics.set(id, {
      graphic: next.graphicSpec.objects[id],
      parent: findGraphicParent(next.graphicSpec, id)?.id
    });
    for (const child of ownedChildren(next, id)) removeGraphics(child);
    if (next.graphicSpec.objects[id] !== undefined) {
      next = next.editGraphics({ target: id, remove: true });
    }
  };
  for (const id of references.keys()) removeGraphics(id);
  for (const [id, { graphic, parent }] of graphics) {
    if (graphic !== undefined) {
      next = next.createGraphics({
        id, type: graphic.type, ...(parent === undefined ? {} : { parent }),
        ...(graphic.type === "collection" || graphic.items === undefined ? {} : { length: 0 })
      });
    }
  }
  for (const source of sources) next = applyLayerDataRematerialization(next, source);
  for (const id of references.keys()) {
    if (ownedChildren(next, id).length > 0) next = applyLayerDataRematerialization(next, id);
  }
  return next._withContext(program.context);
}


const BORROWED_CHANNELS = Object.freeze(["x", "y", "x2", "y2"]);
const TRANSPOSED = Object.freeze({ x: "y", y: "x", x2: "y2", y2: "x2" });

function rootSource(program, id) {
  let dataset = findDataset(program, id);
  while (dataset?.source !== undefined) dataset = findDataset(program, dataset.source);
  return dataset?.id;
}

// An independent layer may borrow an owner's position scales with constants
// only (a literal reference line), or read the owner's derived table. It is not
// replaced with the owner, so it steps aside while the owner is rebuilt: its
// borrowed channels must not hold the old guides in place, and the table it
// reads must be free to be recreated.
export function retainBorrowingDependents(program, ownerIds, scales, ownedData) {
  const closure = new Set(ownerIds);
  const dependents = [];
  let next = program;
  for (const layer of program.semanticSpec.layers) {
    if (closure.has(layer.id) || program.markConfigs[layer.id]?.statisticalReference !== undefined) continue;
    const used = BORROWED_CHANNELS.filter(channel => scales.has(layer.encoding?.[channel]?.scale));
    const constants = used.length > 0 && used.every(channel => layer.encoding[channel].field === undefined);
    const borrowsData = ownedData.has(layer.data);
    if (!constants && !borrowsData) continue;
    const channels = constants || borrowsData ? used : [];
    dependents.push({
      id: layer.id,
      data: layer.data,
      encoding: Object.fromEntries(channels.map(channel => [channel, layer.encoding[channel]]))
    });
    for (const channel of channels) {
      next = next.editSemantic({ property: `layer[${layer.id}].encoding.${channel}`, remove: true });
    }
    if (borrowsData) {
      next = next.editSemantic({ property: `layer[${layer.id}].data`, value: rootSource(program, layer.data) });
    }
  }
  return { program: next, dependents };
}

export function restoreBorrowingDependents(program, dependents, ownerId, { scales, operation } = {}) {
  if (dependents.length === 0) return program;
  const owner = findLayer(program, ownerId);
  const displayedOn = scale => ["x", "y"].find(channel => owner?.encoding?.[channel]?.scale === scale);
  // A borrower was drawn against a scale: it follows the scale that shows the
  // same role now, under whatever id and along whichever axis.
  const succeeded = scale => scales === undefined ? scale : scales.get(scale)?.id;
  let next = program;
  for (const dependent of dependents) {
    const lost = Object.values(dependent.encoding).map(encoding => encoding.scale)
      .find(scale => scale !== undefined && (succeeded(scale) === undefined ||
        findSemanticScale(next, succeeded(scale)) === undefined ||
        owner !== undefined && scales !== undefined && scales.get(scale)?.id !== scale && displayedOn(succeeded(scale)) === undefined));
    if (lost !== undefined && operation !== undefined) {
      throw authoredStateNotKept(operation, {
        what: `"${dependent.id}", drawn against scale "${lost}"`,
        cause: "the plot it marks no longer has an axis for what that scale measured.",
        guidance: `Remove it first: removeMark({ target: "${dependent.id}" }).`,
        reason: "reference-not-kept", use: "removeMark", target: dependent.id
      });
    }
    // A scale the rebuilt owner displays on the other axis takes its borrowers along.
    const transposed = Object.entries(dependent.encoding).some(([channel, encoding]) => {
      const now = displayedOn(succeeded(encoding.scale) ?? encoding.scale);
      return now !== undefined && now !== channel[0];
    });
    for (const [channel, encoding] of Object.entries(dependent.encoding)) {
      const to = transposed ? TRANSPOSED[channel] : channel;
      for (const [key, value] of Object.entries(encoding)) {
        next = next.editSemantic({ property: `layer[${dependent.id}].encoding.${to}.${key}`,
          value: key === "scale" ? succeeded(value) ?? value : value });
      }
    }
    if (findLayer(next, dependent.id).data !== dependent.data) {
      next = next.editSemantic({
        property: `layer[${dependent.id}].data`,
        value: findDataset(next, dependent.data) === undefined ? owner.data : dependent.data
      });
    }
  }
  for (const dependent of dependents) {
    next = applyLayerDataRematerialization(next, dependent.id);
    for (const child of ownedChildren(next, dependent.id)) next = applyLayerDataRematerialization(next, child);
  }
  return next;
}
