import { sameConcreteValue } from "./concrete.js";

const supported = new Set(["bar", "rule", "point", "line", "area"]);
const discrete = new Set(["ordinal", "band", "point"]);

function cellKey(identity, state, pointState) {
  const continuous = pointState.x !== undefined && pointState.y !== undefined;
  if (!identity || (!continuous && !supported.has(state.kind))) return;
  const [scope, owner, kind, [source, grain]] = JSON.parse(identity.key);
  const { logicalDataId, rowKeys } = identity.lineage;
  if (!logicalDataId) return;
  // Derived statistical revisions may receive a new data digest. Require
  // the same typed group, owner, primitive role and complete vertex grid.
  if (state.kind === "line" || state.kind === "area") {
    if (kind === "series" && source.startsWith("derived:") && logicalDataId === source)
      return JSON.stringify([scope, owner, kind, grain, identity.role, state.kind, state.grid]);
    return;
  }
  if (source.startsWith("derived:") && logicalDataId === source &&
      ["rule", "point"].includes(kind) && rowKeys.length === 1 &&
      grain === JSON.stringify(["array", ["row", rowKeys[0]]]) && !rowKeys[0].startsWith('["generated",'))
    return JSON.stringify([scope, owner, kind, grain, identity.role]);
  if (continuous) return;
  const prefix = [scope, owner, kind, source, logicalDataId, identity.role];
  if (state.kind === "bar") {
    // The persistent selection key includes the statistic. Only animation
    // may compare the same measured cell across a change of statistic.
    if (!state.policy.aggregate || kind !== "aggregate") return;
    let encoded;
    try { encoded = JSON.parse(grain); } catch { return; }
    if (!Array.isArray(encoded) || encoded[0] !== "array") return;
    const cell = encoded[1];
    if (!Array.isArray(cell) || cell.length !== 6 || cell[0] !== "cell") return;
    return JSON.stringify([...prefix, ...cell.slice(0, 5)]);
  }
  // With generated (never explicit) row keys a filtered observation
  // can be replaced at the same unique categorical slot.
  if (rowKeys.length !== 1 || !rowKeys[0].startsWith('["generated",') ||
      grain !== JSON.stringify(["array", ["row", rowKeys[0]]])) return;
  const axes = ["x", "y"].filter(axis => discrete.has(state.points[0][axis].scale.type));
  if (axes.length !== 1) return;
  const axis = axes[0], position = state.points[0][axis];
  if (state.points.some(point => point[axis].value !== position.value || point[axis].offset)) return;
  return JSON.stringify([...prefix, axis, position.value]);
}

function uniqueCells(endpoint, states, positions) {
  const cells = new Map();
  endpoint.identities.forEach((identity, i) => {
    const key = cellKey(identity, states[i], positions[i]);
    if (key !== undefined) cells.set(key, cells.has(key) ? null : i);
  });
  return cells;
}

// Exact matches have priority. Count ambiguity over the whole layer, even
// when a duplicate already found an exact partner.
export function matchCartesianCells(matching, from, to, states, positions) {
  const candidate = (i, side) => supported.has(states[side][i].kind) || positions[side][i].x !== undefined;
  if (!matching.exits.some(i => candidate(i, "from")) || !matching.enters.some(i => candidate(i, "to"))) return matching;
  const source = uniqueCells(from, states.from, positions.from), target = uniqueCells(to, states.to, positions.to);
  const exits = new Set(matching.exits), enters = [], matches = [...matching.matches];
  for (const targetIndex of matching.enters) {
    const identity = to.identities[targetIndex], b = states.to[targetIndex];
    const key = cellKey(identity, b, positions.to[targetIndex]), sourceIndex = source.get(key);
    if (!exits.has(sourceIndex) || target.get(key) !== targetIndex ||
        !sameConcreteValue(states.from[sourceIndex].policy, b.policy)) {
      enters.push(targetIndex);
      continue;
    }
    exits.delete(sourceIndex);
    matches.push({ sourceIndex, targetIndex, key: identity.key, role: identity.role });
  }
  return { matches, enters, exits: [...exits] };
}
