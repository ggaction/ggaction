import { interpolateNumber as mix } from "../grammar/animation/values.js";
import { interpolateRings } from "./ringGeometry.js";
import { pathCommandCapacity } from "../grammar/pathTopology.js";

const point = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

// Elevate a segment to cubic form without sampling its contour. Splitting
// at parameter t preserves both its shape and its authored end points.
function cubic(a, b) {
  return b.op === "C" ? [a, { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }, b]
    : [a, point(a, b, 1 / 3), point(a, b, 2 / 3), b];
}
function split([a, b, c, d], t) {
  const ab = point(a, b, t), bc = point(b, c, t), cd = point(c, d, t);
  const u = point(ab, bc, t), v = point(bc, cd, t), end = point(u, v, t);
  return [[a, ab, u, end], [end, v, cd, d]];
}
function* segments(commands, count, length) {
  for (let i = 1; i <= count; i++) {
    let curve = cubic(commands[i - 1], commands[i]);
    const pieces = Math.floor(i * length / count) - Math.floor((i - 1) * length / count);
    for (let n = pieces; n > 1; n--) {
      const [head, tail] = split(curve, 1 / n);
      yield head;
      curve = tail;
    }
    yield curve;
  }
}
function path(sources) {
  const first = sources[0];
  if (first?.type !== "path") return;
  const { commands } = first.properties;
  const closed = commands.at(-1).op === "Z", count = commands.length - (closed ? 2 : 1);
  if (!count || commands[0].op !== "M") return;
  const single = commands.slice(1, count+1).every(c => c.op === "C" || c.op === "L");
  for (const s of sources) {
    if (s.type !== "path" || s.offset.some((v, i) => v !== first.offset[i])) return;
    if (s.properties.commands !== commands && JSON.stringify(s.properties.commands) !== JSON.stringify(commands)) return;
  }
  return { commands, count, single, closed, offset: first.offset };
}

// Correspondence of the item was established by the planner. Never connect
// independent rings or close an open stroke to force a match.
export function sharePath(a, b, t) {
  const left = path(a), right = path(b);
  if (!left || !right || left.closed !== right.closed) return;
  const length = Math.max(left.count, right.count), sources = [...a, ...b];
  // Retain stationary outlines exactly, including their line commands.
  if (left.offset.every((v, i) => v === right.offset[i]) && left.count === right.count &&
      left.commands.every((c, i) => {
        const d = right.commands[i];
        return c.op === d.op && c.x === d.x && c.y === d.y &&
          c.x1 === d.x1 && c.x2 === d.x2 && c.y1 === d.y1 && c.y2 === d.y2;
      })) return sources;
  if (left.closed && sources.every(s => s.properties.fillRule === "nonzero" && !s.properties.strokeDash?.length)) {
    const capacity = Math.min(...sources.map(s => pathCommandCapacity(s.properties)));
    const commands = interpolateRings(left.commands, right.commands, t, capacity);
    if (commands) {
      const offset = left.offset.map((v, i) => mix(v, right.offset[i], t));
      return sources.map(s => ({ ...s, offset, properties: { ...s.properties, commands } }));
    }
  }
  if (!left.single || !right.single) return;
  if (sources.some(s => length + (left.closed ? 2 : 1) > pathCommandCapacity(s.properties))) return;
  const other = segments(right.commands, right.count, length);
  const commands = [{ op: "M", ...point(left.commands[0], right.commands[0], t) }];
  for (const start of segments(left.commands, left.count, length)) {
    const end = other.next().value;
    const u = point(start[1], end[1], t), v = point(start[2], end[2], t);
    commands.push({ op: "C", x1: u.x, y1: u.y, x2: v.x, y2: v.y, ...point(start[3], end[3], t) });
  }
  if (left.closed) commands.push({ op: "Z" });
  const offset = left.offset.map((v, i) => mix(v, right.offset[i], t));
  return sources.map(s => ({ ...s, offset, properties: { ...s.properties, commands } }));
}
