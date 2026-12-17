import { sharePath } from "./pathGeometry.js";
import { interpolateNumber } from "../grammar/animation/values.js";

const fields = {
  circle: ["x", "y", "radius"], rect: ["x", "y", "width", "height"],
  line: ["x1", "y1", "x2", "y2"], text: ["x", "y", "fontSize"]
};
const allowed = new Set(["coordinate-family", "polar-mapping", "computed-point-position", "scale-type", "geometry-policy", "visibility", "unsupported-family", "primitive-role", "guide-layout", "sampled-concrete", "primitive-kind"]);

// A fallback can still have exact item correspondence. Blend incompatible
// paints or text at one moving footprint instead of at two fixed positions.
// Only use an interrupted blend if every retained source agrees on geometry.
function footprint(sources) {
  let first;
  for (const { type, properties: p, offset } of sources) {
    if (!Object.hasOwn(fields, type)) return;
    const values = fields[type].map(key => p[key]);
    if (values.some(v => !Number.isFinite(v))) return;
    if (first && (type !== first.type || values.some((v, i) => v !== first.values[i]) ||
        offset.some((v, i) => v !== first.offset[i]))) return;
    first = { type, values, offset };
  }
  return first;
}

export function shareGeometry(a, b, t, reason) {
  if (!allowed.has(reason)) return;
  if (a[0]?.type === "path") return sharePath(a, b, t);
  const left = footprint(a), right = footprint(b);
  if (!left || !right) return;
  const mix = (x, y) => interpolateNumber(x, y, t);
  const offset = left.offset.map((v, i) => mix(v, right.offset[i]));
  const patch = (sources, props) => sources.map(s => ({ ...s, offset, properties: { ...s.properties, ...props } }));
  if (left.type === right.type) {
    const geometry = Object.fromEntries(fields[left.type].map((key, i) => [key, mix(left.values[i], right.values[i])]));
    return [...patch(a, geometry), ...patch(b, geometry)];
  }
  // Symbol shape changes share their centre even when a rectangle's
  // top-left origin differs from the circle's native centre.
  if (![left, right].every(v => ["circle", "rect"].includes(v.type))) return;
  const center = (item, i) => item.values[i] + (item.type === "rect" ? item.values[i + 2] / 2 : 0);
  const origin = (item, i) => mix(center(left, i), center(right, i)) - (item.type === "rect" ? item.values[i + 2] / 2 : 0);
  const position = item => ({ x: origin(item, 0), y: origin(item, 1) });
  return [...patch(a, position(left)), ...patch(b, position(right))];
}
