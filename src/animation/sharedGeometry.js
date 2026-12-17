import { prepareAnimationAppearance, sampleAnimationAppearance } from "./appearance.js";
import { sharePath } from "./pathGeometry.js";
import { interpolateNumber } from "../grammar/animation/values.js";

const fields = {
  circle: ["x", "y", "radius"], rect: ["x", "y", "width", "height"],
  line: ["x1", "y1", "x2", "y2"], text: ["x", "y", "fontSize"]
};

// This runs only after matching. A failed semantic interpolation need not
// erase the correspondence of two concrete marks. Reject ambiguous identity,
// incompatible reference frames and unsafe geometry before comparing shapes.
function compatibleFrame(reason, type) {
  if (!reason || reason === "anonymous" || reason === "guide-ambiguity" || reason === "clip-topology" ||
      reason.startsWith("nonfinite") || reason.startsWith("projection-") || reason.startsWith("graph-") ||
      reason === "geo-binding" || reason === "geo-identity" || reason === "geo-feature-topology" ||
      reason === "edge-identity" || reason === "collapsed-route" || reason === "route-stretch") return false;
  // Geographic outlines and reversed winding cannot be aligned by vertex
  // index. Their point and text anchors can still move in screen space.
  return type !== "path" || !["geo-feature-geometry", "edited-geo-graphics", "handedness", "polar-direction"].includes(reason);
}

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

function movingSources(a, b, t, reason) {
  if (!compatibleFrame(reason, a[0]?.type)) return;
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

// A cell's label, background and embedded bar move inside its viewport.
// Never detach a moving primitive from a clip that belongs to the same item.
function sharedClip(sources, depth) {
  const { clip, clips } = sources[0];
  const stack = [clip, ...clips];
  if (stack.some(c => c.type === "path")) return;
  if (sources.length > 1 && sources.some(s => JSON.stringify([s.clip, ...s.clips]) !== JSON.stringify(stack))) return;
  // Rebased blends add enclosing viewports. Drop only wrappers that
  // provably contain the whole local clip before pairing clip stacks.
  if (sources.length > 1) {
    while (stack.length > depth) {
      const r = stack[1];
      if (r.x > clip.x || r.y > clip.y || r.x + r.width < clip.x + clip.width ||
          r.y + r.height < clip.y + clip.height) break;
      stack.splice(1, 1);
    }
  }
  return stack;
}
function sharedPaint(sources, t, split) {
  if (sources.some(s => s.type !== sources[0].type)) return sources;
  const a = sources[0].properties, b = sources[split].properties;
  const matches = (x, y) => x.fill === y.fill && x.stroke === y.stroke &&
    x.strokeWidth === y.strokeWidth && (x.opacity ?? 1) === (y.opacity ?? 1);
  if (sources.some((s, i) => !matches(s.properties, i < split ? a : b))) return sources;
  if (matches(a,b)) return sources;
  const paint = p => ({ fill: p.fill, stroke: p.stroke, ...(p.strokeWidth === undefined ? {} : {strokeWidth: p.strokeWidth}), opacity: p.opacity ?? 1 });
  if ([a, b].some(p => typeof p.fill === "object")) return sources;
  const plan = prepareAnimationAppearance(paint(a), paint(b));
  if (plan.kind === "crossfade") return sources;
  const patch = { opacity: a.opacity ?? 1, ...sampleAnimationAppearance(plan, t) };
  return sources.map(s => ({ ...s, properties: { ...s.properties, ...patch } }));
}

export function shareGeometry(a, b, t, reason) {
  const moving = movingSources(a, b, t, reason);
  if (!moving) return;
  const left = sharedClip(a, b[0].clips.length + 1), right = sharedClip(b, a[0].clips.length + 1);
  if (!left || !right || left.length !== right.length) return;
  const [clip, ...clips] = left.map((rect, i) => Object.fromEntries(
    ["x", "y", "width", "height"].map(key => [key, interpolateNumber(rect[key], right[i][key], t)])));
  const sources = moving.map(s => ({ ...s, clip, clips }));
  return sharedPaint(sources, t, a.length);
}
