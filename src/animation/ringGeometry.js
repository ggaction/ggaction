import { interpolateNumber as mix } from "../grammar/animation/values.js";

// Rings on adjacent bands share the same vertices in opposite directions.
// Give both copies the same seam and traversal before matching by perimeter.
function normalize(points) {
  if (points.length < 3) return;
  let area = 0, start = 0;
  for (let i = 0; i < points.length; ++i) {
    const p = points[i], q = points[(i+1) % points.length], first = points[start];
    area += p.x * q.y - q.x * p.y;
    if (p.x < first.x || (p.x === first.x && p.y < first.y)) start = i;
  }
  if (!area || !Number.isFinite(area)) return;
  const vertices = points.slice(start).concat(points.slice(0, start), points[start]);
  if (area < 0) vertices.reverse();
  const lengths = [0];
  for (let i = 1; i < vertices.length; ++i) {
    const a = vertices[i-1], b = vertices[i];
    lengths.push(lengths[i-1] + Math.hypot(a.x - b.x, a.y - b.y));
  }
  const u = lengths.map(v => v / lengths.at(-1));
  if (u.some((v,i) => !Number.isFinite(v) || (i && v <= u[i-1]))) return;
  return { vertices, u, winding: Math.sign(area) };
}

// One exterior, optionally one oppositely wound hole. Multiple islands or
// several holes need an explicit correspondence beyond the item's identity.
function rings(commands) {
  const result = [];
  let points;
  for (const c of commands) {
    if (c.op === "M" && !points) points = [c];
    else if (c.op === "L" && points) points.push(c);
    else if (c.op === "Z" && points) {
      const ring = normalize(points);
      if (!ring || result.length >= 2 || result[0]?.winding === ring.winding) return;
      result.push(ring);
      points = undefined;
    } else return;
  }
  if (!points && result.length) return result;
}

function at({ vertices, u }, i, position, axis) {
  const t = (position - u[i]) / (u[i+1] - u[i]);
  return mix(vertices[i][axis], vertices[i+1][axis], t);
}

export function interpolateRings(left, right, t, capacity) {
  const a = rings(left), b = rings(right);
  if (!a || a.length !== b?.length) return;
  const commands = [];
  for (const [k, x] of a.entries()) {
    const y = b[k];
    if (x.winding !== y.winding) return;
    let i = 0, j = 0, u = 0;
    const points = [];
    // Merge the two sorted sets of knots. Every corner survives, including
    // those added by resampling. No edge ever spans a subpath boundary.
    while (u < 1) {
      if (commands.length + points.length + 2 > capacity) return;
      const value = axis => mix(at(x,i,u,axis), at(y,j,u,axis), t);
      points.push({ x: value("x"), y: value("y") });
      u = Math.min(x.u[i+1], y.u[j+1]);
      if (x.u[i+1] === u) i++;
      if (y.u[j+1] === u) j++;
    }
    commands.push({ op: "M", ...points.shift() });
    if (x.winding < 0) points.reverse();
    for (const p of points) commands.push({ op: "L", ...p });
    commands.push({ op: "Z" });
  }
  return commands;
}
