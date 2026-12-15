import { getErrorDetails } from "../../core/diagnostics.js";
import { isLayoutRefusal } from "../../core/refusals.js";
import { textBoundsFitCanvas } from "../../core/textMetrics.js";
import { resolveConcreteGraphicBounds } from "../../grammar/schemas/graphicBounds.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { axisGraphicIds } from "../../materialization/guides/resources.js";
import { withExactGuideLayout } from "../../materialization/guides/adoptedLayout.js";
import { cartesianAxisOwners } from "../../selectors/axes.js";

export const SIDES = Object.freeze(["top", "right", "bottom", "left"]);

/** A length on the layout's quarter-pixel grid, rounded up. */
export const onGrid = value => Math.ceil(value * 4) / 4;

// Full binds its route continuation check: a probe never absorbs a prepared
// route continuation, its mismatch, or its quota, deadline or abort.
const continuationChecks = new WeakMap();
export function registerFitContinuationCheck(ProgramClass, check) {
  if (typeof ProgramClass !== "function" || typeof check !== "function" || continuationChecks.has(ProgramClass)) {
    throw new TypeError("Fit continuation check requires one exact constructor binding.");
  }
  continuationChecks.set(ProgramClass, check);
}

// The inferred y-axis title keeps a quarter of its font size of ink clearance
// from the Canvas edge it faces: `{ side, reserve }` for each turned title.
function titleReserves(program) {
  const reserves = [];
  for (const owner of cartesianAxisOwners(program).filter(owner => owner.channel === "y")) {
    const title = owner.config?.title;
    if (!title?.inferredOffset || Math.abs(Math.cos(title.rotation)) >= 1e-10) continue;
    const id = axisGraphicIds("y", owner.id)[3];
    const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
    if (bounds !== undefined) reserves.push({ side: title.position === "right" ? "right" : "left", reserve: title.fontSize / 4, bounds });
  }
  return reserves;
}

/** How far what is drawn reaches past the plot on each side, in pixels. */
export function contentReach(program) {
  const plot = resolveGraphicBounds(program), graphic = program.graphicSpec;
  const reach = { top: 0, right: 0, bottom: 0, left: 0 };
  const collect = id => {
    const object = graphic.objects[id];
    if (object.type === "canvas") {
      for (const child of object.children ?? []) collect(child);
      return;
    }
    const bounds = resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics);
    if (bounds === undefined || ![bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite)) return;
    reach.left = Math.max(reach.left, plot.x - bounds.left);
    reach.right = Math.max(reach.right, bounds.right - plot.x - plot.width);
    reach.top = Math.max(reach.top, plot.y - bounds.top);
    reach.bottom = Math.max(reach.bottom, bounds.bottom - plot.y - plot.height);
  };
  for (const id of graphic.order) collect(id);
  return reach;
}

// Ink this close to a Canvas edge stands against it; ink that moved less than
// this between two layouts stayed where it was.
const EDGE_CONTACT = 0.5;

// Every drawn graphic of a program with its bounds, a turned axis title
// widened by the clearance it keeps from the Canvas edge.
function inkBounds(program) {
  const graphic = program.graphicSpec, ink = new Map();
  const reserves = new Map(titleReserves(program).map(entry => [JSON.stringify(entry.bounds), entry]));
  const collect = id => {
    const object = graphic.objects[id];
    if (object.type === "canvas") {
      for (const child of object.children ?? []) collect(child);
      return;
    }
    let bounds = resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics);
    if (bounds === undefined || ![bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite)) return;
    const reserve = reserves.get(JSON.stringify(bounds));
    if (reserve !== undefined) bounds = { ...bounds, [reserve.side]: bounds[reserve.side] + (reserve.side === "right" ? reserve.reserve : -reserve.reserve) };
    ink.set(id, bounds);
  };
  for (const id of graphic.order) collect(id);
  return ink;
}

// How far `bounds` reaches past the plot, and in from the Canvas edge, on `side`.
function outside(bounds, plot, side) {
  return { top: plot.y - bounds.top, right: bounds.right - plot.x - plot.width,
    bottom: bounds.bottom - plot.y - plot.height, left: plot.x - bounds.left }[side];
}
function inward(bounds, canvas, side) {
  return { top: bounds.bottom, right: canvas.width - bounds.left, bottom: canvas.height - bounds.top, left: bounds.right }[side];
}
function room(bounds, canvas, side) {
  return { top: bounds.top, right: canvas.width - bounds.right, bottom: canvas.height - bounds.bottom, left: bounds.left }[side];
}

/**
 * The least margins on the quarter-pixel grid that `program`, as it is laid
 * out, measures it needs, never less than `floor`.
 *
 * Ink that moves with the plot needs as much margin as it reaches past the
 * plot; ink a layout draws at a place on the Canvas (a title a fixed distance
 * from its edge) needs the band from the edge to its inner side, and what
 * moves with the plot stands inside that band. Which ink is which is read from
 * `previous`, the same chart laid out at other margins: on a side whose margin
 * changed, ink that stayed where it was is drawn at a place on the Canvas.
 * Without `previous`, or on a side whose margin did not change, the margin is
 * the one it has less the room its ink leaves to the edge, and a side where
 * ink stands against the edge keeps its margin.
 */
export function measuredMargins(program, floor, previous) {
  const canvas = findCanvasGraphic(program).properties, plot = resolveGraphicBounds(program);
  const margin = program.materializationConfigs.canvas.margin, ink = inkBounds(program);
  const before = previous === undefined ? undefined : inkBounds(previous);
  const beforeMargin = previous?.materializationConfigs.canvas.margin;
  const needed = side => {
    if (before === undefined || Math.abs(beforeMargin[side] - margin[side]) < EDGE_CONTACT) {
      const least = Math.min(...[...ink.values()].map(bounds => room(bounds, canvas, side)));
      if (!Number.isFinite(least)) return floor;
      return least <= EDGE_CONTACT ? margin[side] : onGrid(margin[side] - least);
    }
    let reach = 0, band = 0;
    for (const [id, bounds] of ink) {
      const past = outside(bounds, plot, side);
      if (!(past > 0)) continue;
      const earlier = before.get(id);
      // Only ink within the margin can stand there; ink across the plot moves with it.
      const within = inward(bounds, canvas, side) <= margin[side] + EDGE_CONTACT;
      if (within && earlier !== undefined && Math.abs(room(earlier, canvas, side) - room(bounds, canvas, side)) < EDGE_CONTACT) {
        band = Math.max(band, inward(bounds, canvas, side));
      } else reach = Math.max(reach, past);
    }
    return onGrid(reach + band);
  };
  return Object.fromEntries(SIDES.map(side => [side, Math.max(floor, needed(side))]));
}

/**
 * Ask whether `margin` holds every guide of `program` exactly. The answer is
 * `{ ok: true, program }`, or `{ ok: false, message, reason?, overflow? }`
 * when the layout refused for room. Only a layout's typed refusal for room
 * is an answer: any other error says nothing about margins and is thrown.
 */
export function probe(program, margin) {
  let next;
  try {
    next = withExactGuideLayout(program, exact => exact.editCanvas({ margin }));
  } catch (error) {
    continuationChecks.get(program.constructor)?.(error);
    if (!isLayoutRefusal(error)) throw error;
    const { reason, canvasOverflow: overflow } = getErrorDetails(error);
    return { ok: false, message: error.message, reason, ...(overflow === undefined ? {} : { overflow }) };
  }
  const canvas = findCanvasGraphic(next).properties;
  for (const { side, reserve, bounds } of titleReserves(next)) {
    const kept = { ...bounds, [side]: bounds[side] + (side === "right" ? reserve : -reserve) };
    if (!textBoundsFitCanvas(kept, canvas)) {
      return { ok: false, message: "Fitting retains inferred axis-title ink clearance.", reason: "guide-space" };
    }
  }
  return { ok: true, program: next };
}
