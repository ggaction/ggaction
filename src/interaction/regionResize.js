import { cloneAndFreeze, freezeOwned } from "../core/immutable.js";
import { validateWorkLimit } from "../core/validation.js";
import { requireLayer } from "../selectors/layers.js";
import { resolveCoordinateBounds, resolveCoordinatePolarFrame } from "../materialization/coordinateBounds.js";
import { projectSelectionHandles } from "../grammar/selectionHandles.js";
import { invertPositionInterval } from "../grammar/scales/inversion.js";
import { normalizeSelectionRegion } from "../grammar/selectionRegion.js";
import { normalizeSelectionSelector } from "../grammar/selectionExpression.js";
import { normalizeHitQuery } from "../grammar/hitShapes.js";
import { pathFillContains } from "../grammar/pathGeometry.js";
import { polarThetaAtPoint } from "../grammar/polar.js";
import { interactionOptions as options } from "./input.js";
import { programHitOwnerPlacement, programHitOwnerCollection } from "./hitProgram.js";
import { regionCoordinates } from "./regionCoordinates.js";
import { normalizeRegionBinding, resolveRegionBinding, regionScales, prepareRegionEntries, regionGestureCommand } from "./regionSelection.js";

const brush = binding => ({ ...binding, type: "brush" });
const within = (point, bounds) => point.x >= bounds.x && point.x <= bounds.x + bounds.width && point.y >= bounds.y && point.y <= bounds.y + bounds.height;

export function normalizeResizeBinding(program, value, links) {
  const moving = value.type === "moveRegion";
  const request = options(value, ["type", "target", "selection", "axis"],
    moving ? ["channels"] : ["channels", "slop"], moving ? "Selection movement binding" : "Selection resize binding");
  if (moving && request.axis === "theta") throw new TypeError("Selection movement requires a Cartesian axis.");
  if (!["x", "y", "xy", "theta"].includes(request.axis)) throw new TypeError("Selection resize requires an explicit x, y, xy or theta axis.");
  if (!moving && request.type !== "resize") throw new TypeError("Selection resize binding requires resize type.");
  const { slop, ...region } = request;
  const normalized = normalizeRegionBinding(program, { ...region, type: "brush", mode: "replace" }, links);
  const query = normalizeHitQuery(slop === undefined ? {} : { slop });
  return cloneAndFreeze({ ...normalized, type: request.type, axis: request.axis, ...(slop === undefined ? {} : { slop: query.slop }) });
}

export function resolveResizeBinding(program, binding, allowMissing = false) {
  return resolveRegionBinding(program, brush(binding), allowMissing);
}

function containsClip(clip, point, spend) {
  if (Array.isArray(clip)) return within(point, { x: clip[0], y: clip[1], width: clip[2], height: clip[3] });
  spend(clip.commands.length);
  return pathFillContains(clip.commands, point, { fillRule: clip.fillRule ?? "nonzero" });
}

function handleWork(account = () => {}) {
  let work = 0;
  return count => { validateWorkLimit(work += count, "Selection handle work"); account(count); };
}

function publicHandles(context, projected, spend) {
  if (projected === null) return Object.freeze([]);
  const { binding, coordinates, placement, collection, bounds } = context;
  const result = projected.handles.filter(entry => {
    spend(1);
    const root = coordinates.toRoot(entry.point);
    return within(entry.point, bounds) && containsClip(placement.clip, root, spend) &&
      containsClip(collection.clip, root, spend) && collection.clips.every(clip => containsClip(clip, root, spend));
  }).map(entry => ({ target: binding.target, selection: binding.selection, axis: binding.axis,
    handle: entry.handle, point: coordinates.toScreen(entry.point) }));
  for (let i = 0; i < result.length; i++) for (let j = 0; j < i; j++) {
    if (result[i].point.x === result[j].point.x && result[i].point.y === result[j].point.y) {
      throw new Error("Selection resize handles have ambiguous coincident coordinates.");
    }
  }
  return cloneAndFreeze(result);
}

export function prepareResizeHandles(program, binding, base, scene, rootTransform, displayed = base, account, hitPreparation) {
  const spend = handleWork(account);
  const owner = resolveResizeBinding(program, binding, true);
  if (!owner || owner.resolved.selector.region === undefined) return null;
  const layer = requireLayer(owner.view, owner.target.id), bounds = resolveCoordinateBounds(owner.view, layer.coordinate);
  const scales = regionScales(owner, brush(binding)), placement = programHitOwnerPlacement(base, owner.target.childPath);
  const coordinates = regionCoordinates(scene, rootTransform, placement.offset);
  // Validate singular transforms even when all authored boundaries are hidden.
  coordinates.map({ x: 0, y: 0 });
  const polarFrame = binding.axis === "theta" ? resolveCoordinatePolarFrame(owner.view, layer.coordinate) : undefined;
  const input = { region: owner.resolved.selector.region, screenAngles: owner.resolved.selector.screenAngles,
    channels: binding.channels, scales, bounds, polarFrame };
  const projected = projectSelectionHandles(input, spend);
  if (projected === null) return null;
  const collection = programHitOwnerCollection(base, owner.target);
  prepareRegionEntries(program, owner, base, scene, rootTransform, displayed, true, spend, hitPreparation);
  const context = { binding, owner, bounds, scales, polarFrame, coordinates, placement, collection, input, projected };
  const handles = publicHandles(context, projected, spend);
  return freezeOwned({ ...context, handles });
}

export function prepareResizeGesture(program, binding, base, scene, rootTransform, point, displayed, pointerType = "mouse", hitPreparation) {
  const context = prepareResizeHandles(program, binding, base, scene, rootTransform, displayed, undefined, hitPreparation);
  if (context === null) return null;
  if (binding.type === "moveRegion") {
    const start = context.coordinates.map(point);
    const root = context.coordinates.toRoot(start), spend = handleWork();
    const clips = [context.placement.clip, context.collection.clip, ...context.collection.clips];
    if (!within(start, context.bounds) || !clips.every(clip => containsClip(clip, root, spend))) return null;
    const origins = {};
    let movable = false;
    for (const [axis, extent] of Object.entries(context.projected.extents)) {
      if (start[axis] < Math.min(...extent) || start[axis] > Math.max(...extent)) return null;
      const scale = context.scales[axis], region = context.projected.region[binding.channels[axis]];
      if (region.values) {
        spend(scale.domain.length + region.values.length);
        const selected = new Set(region.values);
        origins[axis] = scale.domain.findIndex(value => selected.has(value));
        if (region.values.length < scale.domain.length) movable = true;
      } else if (Math.abs(extent[1] - extent[0]) < Math.abs(scale.range[1] - scale.range[0])) movable = true;
    }
    return movable ? freezeOwned({ ...context, start, origins }) : null;
  }
  const query = normalizeHitQuery({ pointerType, ...(binding.slop === undefined ? {} : { slop: binding.slop }) });
  let selected, distance = Infinity, ambiguous = false;
  for (const handle of context.handles) {
    const next = Math.hypot(point.x - handle.point.x, point.y - handle.point.y);
    if (next > query.slop) continue;
    if (next === distance) ambiguous = true;
    if (next < distance) { distance = next; selected = handle.handle; ambiguous = false; }
  }
  if (ambiguous) throw new Error("Selection resize hit has ambiguous equidistant handles.");
  return selected === undefined ? null : freezeOwned({ ...context, selected });
}

// Translate from the pointer-down region on every sample so rounding and
// clipping never accumulate across successive previews.
function movedRegion(context, current) {
  const { binding, projected, scales, start } = context;
  const region = {};
  for (const [axis, channel] of Object.entries(binding.channels)) {
    const original = projected.region[channel], scale = scales[axis];
    const delta = current[axis] - start[axis];
    if (original.values) {
      const n = original.values.length, domain = scale.domain;
      const first = context.origins[axis];
      const index = Math.max(0, Math.min(domain.length - n, first + Math.round(delta / scale.step)));
      region[channel] = index === first ? original : { values: domain.slice(index, index + n) };
    } else {
      const extent = projected.extents[axis];
      const shift = Math.max(Math.min(...scale.range) - Math.min(...extent),
        Math.min(Math.max(...scale.range) - Math.max(...extent), delta));
      if (!shift) { region[channel] = original; continue; }
      const { bounds } = invertPositionInterval(scale, extent.map(position => position + shift));
      region[channel] = { ranges: [{ ...original.ranges[0], min: bounds[0], max: bounds[1] }] };
    }
  }
  const select = { region: normalizeSelectionRegion(region), grain: context.owner.resolved.definition.grain };
  return { command: { type: "select", target: binding.target, payload: { id: binding.selection, select, mode: "replace" }, origin: "user" } };
}

export function resizeGestureCommand(context, points) {
  const { binding, projected, coordinates, polarFrame } = context, spend = handleWork();
  const current = coordinates.map(points.at(-1));
  if (binding.type === "moveRegion") return finishRegionEdit(context, movedRegion(context, current), spend);
  let start, end = current;
  if (polarFrame !== undefined) {
    const theta = polarThetaAtPoint(current, polarFrame);
    if (theta === null) throw new Error("Angular resize endpoint cannot be the Polar center.");
    const fixed = context.selected === "theta-start" ? projected.handles[1] : projected.handles[0];
    start = context.selected === "theta-start" ? current : fixed.point;
    end = context.selected === "theta-start" ? fixed.point : current;
  } else {
    start = { x: context.bounds.x, y: context.bounds.y };
    end = { x: context.bounds.x + context.bounds.width, y: context.bounds.y + context.bounds.height };
    for (const axis of Object.keys(binding.channels)) {
      const endpoints = projected.extents[axis];
      if (context.selected.includes(`${axis}-min`)) { start[axis] = projected.anchors[axis][1]; end[axis] = current[axis]; }
      else if (context.selected.includes(`${axis}-max`)) { start[axis] = projected.anchors[axis][0]; end[axis] = current[axis]; }
      else { start[axis] = endpoints[0]; end[axis] = endpoints[1]; }
    }
  }
  const result = regionGestureCommand({ ...context, ...coordinates, binding: brush(binding), start }, [coordinates.toScreen(end)]);
  const next = result.command.payload.select;
  if (polarFrame === undefined) {
    const region = { ...next.region };
    for (const [axis, channel] of Object.entries(binding.channels)) {
      if (!context.selected.includes(`${axis}-`)) { region[channel] = projected.region[channel]; continue; }
      // A fixed category is anchored at its native center, not a touching
      // band edge that the inclusive brush inverse would share with a neighbor.
      // Returning to the authored boundary restores the exact original intent.
      if (projected.region[channel].values !== undefined && current[axis] === projected.extents[axis][context.selected.includes(`${axis}-min`) ? 0 : 1]) {
        region[channel] = projected.region[channel]; continue;
      }
      const original = projected.region[channel].ranges?.[0], range = region[channel].ranges?.[0];
      if (!original || !range) continue;
      const movedMin = context.selected.includes(`${axis}-min`), fixedValue = movedMin ? original.max : original.min;
      const inclusive = movedMin ? original.maxInclusive : original.minInclusive;
      region[channel] = { ranges: [{ ...range, ...(range.min === fixedValue ? { minInclusive: inclusive } : {}),
        ...(range.max === fixedValue ? { maxInclusive: inclusive } : {}) }] };
    }
    next.region = normalizeSelectionRegion(region);
  }
  return finishRegionEdit(context, result, spend);
}

function finishRegionEdit(context, result, spend) {
  const { coordinates, polarFrame } = context, next = result.command.payload.select;
  const nextProjection = projectSelectionHandles({ ...context.input, region: next.region, screenAngles: next.screenAngles }, spend);
  if (polarFrame === undefined && nextProjection !== null) {
    const x = nextProjection.extents.x ?? [context.bounds.x, context.bounds.x + context.bounds.width];
    const y = nextProjection.extents.y ?? [context.bounds.y, context.bounds.y + context.bounds.height];
    result.overlay = [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]].map(([x, y]) => coordinates.toRoot({ x, y }));
  }
  return { ...result, handles: publicHandles(context, nextProjection, spend),
    unchanged: JSON.stringify(normalizeSelectionSelector(next)) === JSON.stringify(normalizeSelectionSelector(context.owner.resolved.selector)) };
}
