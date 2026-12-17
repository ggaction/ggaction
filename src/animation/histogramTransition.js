import { prepareCartesianInterpolation, sampleCartesianInterpolation } from "../grammar/animation/cartesianState.js";
import { sameConcreteValue, clipInterpolationCompatible, interpolateNodeFrame } from "./concrete.js";
import { cloneAndFreeze } from "../core/immutable.js";
import { binGrids, splitGrid, sampleGridCell } from "./binGrid.js";
import { sampleAnimationAppearance } from "./appearance.js";

const cache = new WeakMap();

// A change of bin width replaces cell keys. A split is unambiguous only
// when each observation ends in exactly one child of the same series.
function cells(plan, states, side, indices) {
  const groups = new Map();
  for (const index of indices) {
    const state = states[side][index];
    if (state?.kind !== "histogram" || (state.policy.layout === "group" && state.policy.count > 1)) continue;
    const node = plan[side].scene.nodes[index], identity = plan[side].identities[index];
    if (node.type !== "rect" || !identity?.lineage.rowKeys?.length) continue;
    const [scope, owner, kind, [source, grain]] = JSON.parse(identity.key);
    if (kind !== "histogram") continue;
    let token;
    try { token = JSON.parse(grain); } catch { continue; }
    if (!Array.isArray(token) || token[0] !== "array" || token[1]?.[0] !== "bin") continue;
    const key = JSON.stringify([scope, owner, source, identity.role, token[1][3], state.policy]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ index, node, state, keys: identity.lineage.rowKeys });
  }
  return groups;
}

function appearance({ x, y, width, height, ...paint }) {
  return paint;
}

function subdivision(parents, children) {
  const rows = new Map(), byParent = new Map();
  for (const parent of parents) for (const key of parent.keys) {
    if (rows.has(key)) return;
    rows.set(key, parent);
  }
  for (const child of children) {
    const parent = rows.get(child.keys[0]);
    if (!parent || !clipInterpolationCompatible(parent.node, child.node) ||
        !sameConcreteValue(appearance(parent.node.properties), appearance(child.node.properties))) return;
    for (const key of child.keys) {
      if (rows.get(key) !== parent) return;
      rows.delete(key);
    }
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(child);
  }
  if (rows.size) return;
  const motions = [];
  for (const [parent, parts] of byParent) {
    const axis = parent.state.policy.orientation === "vertical" ? "x" : "y";
    const bound = (part, i) => part.state.points[i][axis].value;
    parts.sort((a, b) => bound(a, 0) - bound(b, 0));
    for (const [i, child] of parts.entries()) {
      if (bound(child, 0) < bound(parent, 0) || bound(child, 1) > bound(parent, 1) ||
          (i && bound(parts[i - 1], 1) > bound(child, 0))) return;
      // Split the parent's original footprint at the inner boundaries.
      // Empty outer bins leave their space to the adjacent occupied child.
      const limits = [i ? bound(child, 0) : bound(parent, 0),
        i + 1 < parts.length ? bound(parts[i + 1], 0) : bound(parent, 1)];
      const points = parent.state.points.map((p, j) => ({ ...p, [axis]: { ...p[axis], value: limits[j] } }));
      const motion = prepareCartesianInterpolation({ ...parent.state, points }, child.state);
      if (motion.kind !== "cartesian") return;
      motions.push({ child, parent, motion });
    }
  }
  return motions;
}

export function histogramTransition(plan, states) {
  if (cache.has(plan)) return cache.get(plan);
  const from = cells(plan, states, "from", plan.exits), to = cells(plan, states, "to", plan.enters);
  const result = { skipFrom: new Set(), skipTo: new Set(), from: new Map(), to: new Map() };
  addMotions(result, from, to, subdivision);
  addMotions(result, binGrids(plan.from, states.from, plan.exits), binGrids(plan.to, states.to, plan.enters), splitGrid);
  cache.set(plan, result);
  return result;
}

function addMotions(result, from, to, divide) {
  for (const [key, a] of from) {
    const b = to.get(key);
    if (!b) continue;
    const split = divide(a, b), motions = split ?? divide(b, a);
    if (!motions) continue;
    for (const item of motions) {
      if (!split) item.slot = b[0].index;
      (split ? result.skipFrom : result.skipTo).add(item.parent.index);
      (split ? result.to : result.from).set(item.child.index, item);
    }
  }
}

export function sampleBin(item, progress, key) {
  const { parent, child, motion } = item;
  const sampled = item.edges ? sampleGridCell(item, progress) : sampleCartesianInterpolation(motion, progress);
  if (sampled?.kind !== "cartesian") return;
  const node = cloneAndFreeze({ ...child.node, key,
    properties: { ...child.node.properties, ...(item.appearance && sampleAnimationAppearance(item.appearance, progress)), ...sampled.properties },
    ...interpolateNodeFrame(parent.node, child.node, progress) });
  return { node, state: sampled.state };
}
