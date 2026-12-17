import { sameConcreteValue } from "./concrete.js";

// The item and role have already matched. Topology also fingerprints the
// observation rows, which can all change when filtering the same series.
export function alignSeries(from, to, { polar = false, sampled = false } = {}) {
  if (from.kind !== to.kind || !sameConcreteValue(from.policy, to.policy)) return;
  const area = from.kind === "area";
  if (from.kind !== "line" && !(area && !polar)) return;
  if (sameConcreteValue(from.grid, to.grid)) return;
  const axes = polar ? ["theta"] : area ? [from.policy.orientation === "vertical" ? "x" : "y"] : ["x", "y"];
  for (const axis of axes) {
    const pair = alignAxis(from, to, axis, area, sampled);
    if (pair) return pair;
  }
}

function alignAxis(from, to, axis, area, sampled) {
  const polar = axis === "theta";
  const slot = p => polar ? (p.theta % 360 + 360) % 360 : p[axis].value;
  const slots = state => {
    const n = state.points.length / (area ? 2 : 1);
    const keys = state.points.slice(0, n).map(slot);
    if (area && keys.some((key, i) => key !== slot(state.points[n + i]) ||
        !sameConcreteValue(state.grid[i], state.grid[n + i]))) return;
    return keys;
  };
  const a = slots(from), b = slots(to);
  if (!a || !b || Math.min(a.length, b.length) < 2) return;
  const step = ["step-before", "step-after"].includes(from.policy.curve);
  // A step can start with a vertical edge at the first observation.
  const start = step && a[0] === a[1] && b[0] === b[1] ? 1 : 0;
  if (new Set(a.slice(start)).size !== a.length - start ||
      new Set(b.slice(start)).size !== b.length - start) return;
  const pairs = orderedPairs(a, b, start, sampled, !polar && (step || from.policy.curve === "linear"));
  if (!pairs) return;
  // A retained observation outranks a coincident axis value. It must
  // participate at its own paired vertex, even if other rows were replaced.
  const shared = new Set(), paired = new Set();
  for (const keys of from.grid) for (const key of keys) shared.add(key);
  for (const [i, j] of pairs) {
    if (i === undefined || j === undefined) continue;
    const keys = new Set(from.grid[i]);
    for (const key of to.grid[j]) if (keys.has(key)) paired.add(key);
  }
  for (const keys of to.grid) for (const key of keys)
    if (shared.has(key) && !paired.has(key)) return;
  const expand = (state, side) => {
    const n = side ? b.length : a.length;
    if (pairs.length === n) return state;
    let last = 0;
    const order = pairs.map(pair => last = pair[side] ?? last);
    const take = values => {
      const first = order.map(i => values[i]);
      return area ? first.concat(order.map(i => values[i + n])) : first;
    };
    return { ...state, points: take(state.points), grid: take(state.grid) };
  };
  const source = expand(from, 0), target = expand(to, 1);
  // A sampled mark carries target identity. Only its interpolation uses
  // these labels. Stored endpoint grids and provenance stay untouched.
  return [{ ...source, grid: target.grid }, target];
}

function orderedPairs(a, b, start, sampled, canExpand) {
  const equalLength = a.length === b.length;
  if (equalLength && a.every((v, i) => v === b[i])) return a.map((_, i) => [i, i]);
  if (!canExpand) return;
  const increasing = keys => keys.every((v, i) => Number.isFinite(v) && (i <= start || v > keys[i - 1]));
  if (!increasing(a) || !increasing(b)) return;
  // Reversing an interrupted grow/collapse leaves fractional coordinates
  // between persistent anchors. Continue these vertices without adding more.
  if (sampled && equalLength && a.filter((v, i) => v === b[i]).length >= 2 &&
      a.every((v, i) => v === b[i] || (i === 0 || v > b[i - 1]) && (i === b.length - 1 || v < b[i + 1])))
    return a.map((_, i) => [i, i]);
  const pairs = start ? [[0, 0]] : [];
  let common = 0, i = start, j = start;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) { pairs.push([i++, j++]); common++; }
    else if (j === b.length || a[i] < b[j]) pairs.push([i++, undefined]);
    else pairs.push([undefined, j++]);
  }
  // Missing vertices collapse to their preceding neighbour. Only linear
  // and step paths preserve the exact curve when a vertex is repeated.
  // Both sides can have missing observations. Expand onto the ordered
  // union so neither series has to be a subset of the other.
  if (common >= 2) return pairs;
}
