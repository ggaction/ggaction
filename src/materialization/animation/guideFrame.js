import { interpolateNumber } from "../../grammar/animation/values.js";

// If the far edge stays put while the near edge moves, independently
// interpolating the span and origin can perturb the fixed edge by one ulp.
// Preserve the shared edge when recomputing guide layout on each frame.
export function interpolateGuideFrame(a, b, progress) {
  const x = interpolateNumber(a.x, b.x, progress), y = interpolateNumber(a.y, b.y, progress);
  function span(start, end, size) {
    if (progress === 0 || progress === 1 || a[size] === b[size]) return interpolateNumber(a[size], b[size], progress);
    const edge = a[start] + a[size];
    if (Number.isFinite(edge) && edge === b[start] + b[size] && edge >= end) return edge - end;
    return interpolateNumber(a[size], b[size], progress);
  }
  return { x, y, width: span("x", x, "width"), height: span("y", y, "height") };
}
