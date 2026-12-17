import { cloneAndFreeze, isOwned } from '../core/immutable.js';
import { ownRecord } from '../core/ownData.js';
import { validateUnitInterval, validateNonNegativeFinite } from '../core/validation.js';
import { parsePaintColor } from '../grammar/color.js';
import { ANIMATION_COLOR_VERSION, interpolateRGBA, interpolateNumber } from '../grammar/animation/values.js';
import { sameConcreteValue } from './concrete.js';

export const ANIMATION_APPEARANCE_VERSION = ANIMATION_COLOR_VERSION;
const properties = new Set(['fill', 'stroke', 'opacity', 'strokeWidth']);
const guideProperties = new Set([...properties, 'fontWeight', 'strokeDash']);
const plans = new WeakSet();
const fallback = cloneAndFreeze({ kind: 'crossfade', reason: 'appearance' });
const emptyPatch = cloneAndFreeze({});
function rgba(value) {
  if (value === 'none') return [0, 0, 0, 0];
  const { r, g, b, a } = parsePaintColor(value);
  return [r, g, b, a];
}

// Each native track owner removes its geometry before calling this shared style
// policy. Complex paint/effects remain concrete; no renderer resolves colors here.
export function prepareAnimationAppearance(from, to, allowGradient = false, guideKind) {
  ownRecord(from, 'Animation source appearance');
  ownRecord(to, 'Animation target appearance');
  for (const style of [from, to]) for (const key of ['opacity', 'strokeWidth']) {
    if (!Object.hasOwn(style, key)) continue;
    if (key === 'opacity') validateUnitInterval(style[key], 'Animation opacity');
    else validateNonNegativeFinite(style[key], 'Animation stroke width');
  }
  // An absent outline contributes zero ink. When the opposite endpoint
  // defines both its color and width, grow that outline from zero width.
  // Never infer a color for an incomplete width-only edit.
  const startsOutline = (a, b) => a.stroke === undefined && a.strokeWidth === undefined &&
    typeof b.stroke === 'string' && b.strokeWidth !== undefined;
  if (startsOutline(from, to)) from = { ...from, stroke: 'none', strokeWidth: 0 };
  else if (startsOutline(to, from)) to = { ...to, stroke: 'none', strokeWidth: 0 };
  const structured = typeof from.fill === 'object' || typeof to.fill === 'object';
  if (structured && !allowGradient) return fallback;
  // Other structured properties already belong to an admitted native endpoint.
  // Do not traverse arbitrary host objects or execute nested getters as style data.
  for (const value of [...Object.values(from), ...Object.values(to)]) {
    if (value !== null && typeof value === 'object' && !isOwned(value)) return fallback;
  }
  const animated = guideKind ? guideProperties : properties;
  const staticValues = value => Object.fromEntries(Object.entries(value).filter(([key]) => !animated.has(key)));
  if (!sameConcreteValue(staticValues(from), staticValues(to))) return fallback;
  const entries = [];
  for (const key of animated) {
    if (key === 'fill' && structured) {
      const first = from.fill, last = to.fill;
      if (first?.type !== 'linear-gradient' || last?.type !== 'linear-gradient' ||
          !sameConcreteValue(first.from, last.from) || !sameConcreteValue(first.to, last.to) ||
          first.stops.length !== last.stops.length ||
          first.stops.some((stop, i) => stop.offset !== last.stops[i].offset)) return fallback;
      try {
        entries.push({ key, kind: 'gradient', source: first, target: last,
          stops: first.stops.map((stop, i) => ({ offset: stop.offset, from: rgba(stop.color), to: rgba(last.stops[i].color) })) });
      } catch { return fallback; }
      continue;
    }
    if (from[key] === to[key]) continue;
    if (key === 'fontWeight') {
      if (!['label-layout', 'title-layout'].includes(guideKind) || from[key] == null || to[key] == null) return fallback;
      // Font measurements exist only for the two authored weights.
      entries.push({ key, kind: 'weight', source: from[key], target: to[key] });
    } else if (key === 'strokeDash') {
      const first = from[key], last = to[key];
      if (!Array.isArray(first) || !Array.isArray(last)) return fallback;
      if (first.length && last.length && first.length !== last.length) return fallback;
      // A solid line has zero gaps. Preserve the dash period while opening them.
      const solid = pattern => pattern.map((v, i) => i % 2 ? 0 : v + pattern[i + 1]);
      const a = first.length ? first : solid(last), b = last.length ? last : solid(first);
      if (![...a, ...b].every(Number.isFinite)) return fallback;
      entries.push({ key, kind: 'dash', from: a, to: b, source: first, target: last });
    } else if (key === 'fill' || key === 'stroke') {
      if (typeof from[key] !== 'string' || typeof to[key] !== 'string') return fallback;
      let first, last;
      try { first = rgba(from[key]); last = rgba(to[key]); }
      catch { return fallback; }
      entries.push({ key, kind: 'color', from: first, to: last, source: from[key], target: to[key] });
    } else {
      const first = key === 'opacity' && !Object.hasOwn(from, key) ? 1 : from[key];
      const last = key === 'opacity' && !Object.hasOwn(to, key) ? 1 : to[key];
      if (first === undefined || last === undefined) return fallback;
      entries.push({ key, kind: 'number', from: first, to: last });
    }
  }
  const plan = cloneAndFreeze({ kind: 'appearance-interpolation', version: ANIMATION_APPEARANCE_VERSION, entries });
  plans.add(plan);
  return plan;
}

function sampleColor(entry, progress) {
  const [r, g, b, a] = interpolateRGBA(entry.from, entry.to, progress);
  return `rgba(${r * 255},${g * 255},${b * 255},${a})`;
}

export function sampleAnimationAppearance(plan, progress) {
  if (!plans.has(plan)) throw new TypeError('Appearance sampling requires an authentic compatible plan.');
  validateUnitInterval(progress, 'Appearance progress');
  if (plan.entries.length === 0) return emptyPatch;
  return cloneAndFreeze(Object.fromEntries(plan.entries.map(entry => {
    if (entry.kind === 'number') return [entry.key, interpolateNumber(entry.from, entry.to, progress)];
    if (progress === 0 || progress === 1) return [entry.key, progress === 0 ? entry.source : entry.target];
    if (entry.kind === 'weight') return [entry.key, progress < .5 ? entry.source : entry.target];
    if (entry.kind === 'dash') return [entry.key, entry.from.map((v, i) => interpolateNumber(v, entry.to[i], progress))];
    if (entry.kind === 'gradient') return [entry.key, { ...entry.source,
      stops: entry.stops.map(stop => ({ offset: stop.offset, color: sampleColor(stop, progress) })) }];
    return [entry.key, sampleColor(entry, progress)];
  })));
}
