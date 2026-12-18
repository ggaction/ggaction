import { prepareCartesianPosition, sampleCartesianPosition } from "../grammar/animation/cartesianPosition.js";
import { cloneAndFreeze } from "../core/immutable.js";
import { clipInterpolationCompatible, sameConcreteValue } from "./concrete.js";
import { prepareAnimationAppearance } from "./appearance.js";

// Only complete lattices of native two-dimensional bins are interchangeable.
// A rectangular mark by itself says nothing about adjacency or data identity.
export function binGrids(endpoint, states, indices, dimension = 2) {
  const groups = new Map();
  for (const index of indices) {
    const state = states[index], node = endpoint.scene.nodes[index];
    if (state.kind !== "rect-range" || node.type !== "rect" || Object.keys(state.radius ?? {}).length) continue;
    const identity = endpoint.identities[index], keys = identity?.lineage.rowKeys;
    if (keys?.length !== 1 || !keys[0].startsWith(dimension === 2 ? '["bin2d",' : '["bin",')) continue;
    const [scope, owner, kind, [source, grain]] = JSON.parse(identity.key);
    if (kind !== "rect" || !source.startsWith("derived:") || source !== identity.lineage.logicalDataId ||
        grain !== JSON.stringify(["array", ["row", keys[0]]])) continue;
    let row;
    try { row = JSON.parse(keys[0]); } catch { continue; }
    if (dimension === 1) {
      if (row.length !== 4 || !(row[2] < row[3]) || !row.slice(2).every(Number.isFinite)) continue;
      const key = JSON.stringify([scope, owner, source, identity.role, row[1]]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ index, node, state, low: row[2], high: row[3], sampled: endpoint.format === "sampled" });
      continue;
    }
    if (row.length !== 7 || !row.slice(3).every(Number.isFinite)) continue;
    const key = JSON.stringify([scope, owner, source, identity.role, row[1], row[2]]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ index, node, state, x: row.slice(3, 5), y: row.slice(5) });
  }
  return groups;
}

function edges(cells, axis) {
  const points = new Map();
  for (const cell of cells) {
    if (cell[axis][0] >= cell[axis][1]) return;
    for (const [i, key] of cell[axis].entries()) {
      const point = cell.state.points[i][axis];
      if (point.offset || !Number.isFinite(point.value) ||
          (points.has(key) && !sameConcreteValue(points.get(key), point))) return;
      points.set(key, point);
    }
  }
  const keys = [...points.keys()].sort((a, b) => a - b);
  const slots = new Map(keys.map((key, i) => [key, i]));
  for (const cell of cells) if (slots.get(cell[axis][1]) !== slots.get(cell[axis][0]) + 1) return;
  return { keys, slots, points: keys.map(key => points.get(key)), count: keys.length - 1 };
}

function lattice(cells) {
  const x = edges(cells, "x"), y = edges(cells, "y");
  if (!x || !y || x.count * y.count !== cells.length) return;
  const rows = [];
  for (const cell of cells) {
    const slot = y.slots.get(cell.y[0]) * x.count + x.slots.get(cell.x[0]);
    if (rows[slot]) return;
    rows[slot] = cell;
  }
  return { x, y, rows };
}

// Snap shared edges to the coarser boundaries. Extra intervals start at
// zero width or height. No gap or overdraw even for non-integer ratios.
function align(a, b) {
  if (a.count > b.count || a.keys[0] !== b.keys[0] || a.keys.at(-1) !== b.keys.at(-1)) return;
  const samples = [], parents = [];
  for (const [j, end] of b.points.entries()) {
    const start = a.points[Math.round(j * a.count / b.count)];
    const motion = prepareCartesianPosition(start, end);
    if (motion.kind !== "position") return;
    let last, value;
    samples.push(progress => {
      if (last !== progress) {
        const s = sampleCartesianPosition(motion, progress);
        value = s.kind === "position" ? { pixel: s.position, point: cloneAndFreeze({ value: s.value, scale: s.scale }) } : undefined;
        last = progress;
      }
      return value;
    });
    if (j < b.count) parents.push(Math.floor((j + .5) * a.count / b.count));
  }
  return { samples, parents };
}

function paint({ x, y, width, height, ...appearance }) { return appearance; }

export function splitGrid(coarse, fine) {
  if (coarse.length >= fine.length) return;
  const a = lattice(coarse), b = lattice(fine);
  if (!a || !b) return;
  const x = align(a.x, b.x), y = align(a.y, b.y);
  if (!x || !y) return;
  const motions = [];
  for (const [slot, child] of b.rows.entries()) {
    const i = slot % b.x.count, j = Math.floor(slot / b.x.count);
    const parent = a.rows[y.parents[j] * a.x.count + x.parents[i]];
    if (!clipInterpolationCompatible(parent.node, child.node)) return;
    const appearance = prepareAnimationAppearance(paint(parent.node.properties), paint(child.node.properties), true);
    if (appearance.kind === "crossfade") return;
    motions.push({ child, parent, appearance, edges: [x.samples[i], x.samples[i+1], y.samples[j], y.samples[j+1]] });
  }
  return motions;
}

export function sampleGridCell(item, progress) {
  const [a, b, c, d] = item.edges.map(sample => sample(progress));
  if (!a || !b || !c || !d) return;
  const points = [{ x: a.point, y: c.point }, { x: b.point, y: d.point }];
  const properties = { x: Math.min(a.pixel,b.pixel), y: Math.min(c.pixel,d.pixel),
    width: Math.abs(b.pixel-a.pixel), height: Math.abs(d.pixel-c.pixel) };
  if (!Number.isFinite(properties.width) || !Number.isFinite(properties.height)) return;
  return { kind: "cartesian", state: cloneAndFreeze({ ...item.child.state, points }), properties };
}
