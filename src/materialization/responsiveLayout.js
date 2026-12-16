import { finishCanvasStages } from "./canvasResourceRevision.js";
import { annotateError } from "../core/diagnostics.js";
import { createGraphicBounds } from "../layout/canvas.js";
import { evaluateResponsiveLayout, RESPONSIVE_ITERATIONS } from "../layout/responsivePolicy.js";
import { resolveConcreteGraphicBounds } from "../grammar/schemas/graphicBounds.js";
import { releasedMargin } from "../grammar/responsiveCanvas.js";
import { resolveGuideCollisionBlocks } from "./guides/resources.js";
import { planCanvasRematerialization } from "./layout.js";
import { applyMaterializationPlan } from "./planner.js";
import { isCanvasPinnedInk } from "./pinnedInk.js";

const toBounds = plot => ({ left: plot.x, right: plot.x + plot.width,
  top: plot.y, bottom: plot.y + plot.height });

// Ink more than one Canvas away from the Canvas is not guide space: a mark
// drawn through a scale whose explicit domain excludes its value lands there.
// No reservation can bring it in, so only its part inside the Canvas counts.
function layoutInk(bounds, canvas) {
  if (bounds === undefined) return undefined;
  const { width, height } = canvas.properties;
  if (bounds.left >= -width && bounds.right <= 2 * width && bounds.top >= -height && bounds.bottom <= 2 * height) return bounds;
  const clamped = { left: Math.max(bounds.left, 0), right: Math.min(bounds.right, width),
    top: Math.max(bounds.top, 0), bottom: Math.min(bounds.bottom, height) };
  return clamped.right >= clamped.left && clamped.bottom >= clamped.top ? clamped : undefined;
}

/**
 * How far what a chart draws reaches past its Canvas on each side, or
 * `undefined` when everything drawn is inside. Ink pinned to Canvas pixels is
 * placed by its own layout, and ink a Canvas away is no layout's to place.
 */
export function drawnInkOverflow(program) {
  const graphic = program.graphicSpec, canvas = graphic.objects.canvas;
  if (canvas?.type !== "canvas") return undefined;
  const { width, height } = canvas.properties;
  const overflow = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const id of graphic.order.flatMap(id => id === "canvas" ? canvas.children ?? [] : [id])) {
    if (isCanvasPinnedInk(graphic, id)) continue;
    const ink = layoutInk(resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics), canvas);
    if (ink === undefined) continue;
    overflow.top = Math.max(overflow.top, -ink.top);
    overflow.right = Math.max(overflow.right, ink.right - width);
    overflow.bottom = Math.max(overflow.bottom, ink.bottom - height);
    overflow.left = Math.max(overflow.left, -ink.left);
  }
  return Object.values(overflow).some(value => value > 0.5) ? overflow : undefined;
}

const union = (inks, fallback) => inks.length === 0 ? fallback : {
  left: Math.min(...inks.map(ink => ink.left)), right: Math.max(...inks.map(ink => ink.right)),
  top: Math.min(...inks.map(ink => ink.top)), bottom: Math.max(...inks.map(ink => ink.bottom)) };

// `following` is the ink that moves with the plot (ink pinned to Canvas pixels
// does not) and `pinnedBottom` the lane
// a guide pinned to the bottom of the Canvas holds below it: the plot gives
// room to both, one under the other.
function measuredPass(program, plot) {
  const graphic = program.graphicSpec, canvas = graphic.objects.canvas;
  const ids = graphic.order.flatMap(id => id === "canvas" ? canvas.children ?? [] : [id]);
  const ink = id => layoutInk(resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics), canvas);
  const present = list => list.map(ink).filter(bounds => bounds !== undefined);
  const blocks = resolveGuideCollisionBlocks(graphic, program.guideConfigs,
    program.titleConfig, program.materializationConfigs.textMetrics,
    program.materializationConfigs.canvas?.shared === undefined ? program.markConfigs : undefined);
  const pinned = blocks.flatMap(block => block.pinned ?? []);
  return { following: union(present(ids.filter(id => !pinned.includes(id) && !isCanvasPinnedInk(graphic, id))), plot),
    pinnedBottom: Math.max(0, ...present(pinned).map(bounds => canvas.properties.height - bounds.top)),
    snapshot: { plot, occupied: union(present(ids), plot), lanes: blocks.map(block => ({
      id: JSON.stringify([block.id, block.position]), bounds: block.bounds
    })) } };
}

const SIDES = Object.freeze(["left", "right", "top", "bottom"]);
const reserved = (plot, canvas) => ({ left: plot.left, right: canvas.width - plot.right,
  top: plot.top, bottom: canvas.height - plot.bottom });

// A guide centered on the plot follows the plot by half of every reservation,
// so its overflow shrinks geometrically. Two shrinking steps on one side name
// the limit; jump there instead of spending a pass per halving.
function accelerated(side, proposed, passes, canvas) {
  if (passes.length < 2) return proposed;
  const before = reserved(passes.at(-2).plot, canvas)[side], current = reserved(passes.at(-1).plot, canvas)[side];
  const previousStep = current - before, step = proposed - current;
  if (!(step > 0.25 && previousStep > step)) return proposed;
  return Math.ceil((current + step * previousStep / (previousStep - step)) * 4) / 4;
}

// The jump is an extrapolation. A guide that re-wraps as the plot narrows does
// not shrink geometrically, and its jump can land past the Canvas: then the
// measured step stands, so the jump is never what leaves no room.
function nextPlot(passes, { following: occupied, pinnedBottom }, canvas, minimum, padding, short) {
  const { plot } = passes.at(-1);
  const beyond = value => value > 0 ? value + padding : value;
  const required = { left: beyond(plot.left - occupied.left), right: beyond(occupied.right - plot.right),
    top: beyond(plot.top - occupied.top), bottom: beyond(occupied.bottom - plot.bottom) + pinnedBottom };
  const reserving = step => {
    const reservation = Object.fromEntries(SIDES.map(side => [side,
      Math.max(minimum[side], step(side, Math.ceil(required[side] * 4) / 4))]));
    return { left: reservation.left, right: canvas.width - reservation.right,
      top: reservation.top, bottom: canvas.height - reservation.bottom };
  };
  const jumped = reserving((side, measured) => accelerated(side, measured, passes, canvas));
  return short(jumped) ? reserving((side, measured) => measured) : jumped;
}

// Authored margins are the minimum reservation. Releasing them keeps a small
// edge padding and gives the rest back to the plot and its guides.

function failure(result, reason = result.reason) {
  return annotateError(new Error(`Responsive layout is unsatisfied (${reason}).`), {
    reason: "layout-unsatisfied", layout: { ...result, status: "unsatisfied", reason }
  });
}

// Every candidate replays the original domain action; no intermediate program
// or authored margin escapes. Scale ranges are prepared before its preflight.
export function withResponsiveLayout(program, apply, validateCandidate) {
  return finishCanvasStages(withResponsiveLayoutStages(program, function* (candidate) { return apply(candidate); }, validateCandidate));
}

// `measured`: the layout a chart drawing the same guides settled at on this
// Canvas (a facet's unit, for each of its cells). A chart that measures at its
// last plot exactly what it measured there settles there as it did, so its
// passes are not measured again; one that measures otherwise is laid out pass
// by pass.
export function* withResponsiveLayoutStages(program, apply, validateCandidate, { releaseMargins = false, padding = 0, measured } = {}) {
  const config = program.materializationConfigs.canvas;
  const canvas = program.graphicSpec.objects.canvas.properties;
  const options = { canvas: { width: canvas.width, height: canvas.height }, minPlotSize: config.responsive.minPlotSize };
  const minimum = releaseMargins ? releasedMargin(config.margin) : config.margin;
  let plot = toBounds(createGraphicBounds({ ...canvas, margin: minimum }));
  if (plot.right - plot.left <= 0 || plot.bottom - plot.top <= 0) {
    // The margins alone exceed the Canvas: there is no plot to measure.
    throw annotateError(new Error("Responsive layout is unsatisfied (insufficient-space)."), {
      reason: "layout-unsatisfied", layout: { status: "unsatisfied", reason: "insufficient-space" }
    });
  }
  if (plot.right - plot.left < options.minPlotSize.width || plot.bottom - plot.top < options.minPlotSize.height) {
    throw failure(evaluateResponsiveLayout([{ plot, occupied: plot, lanes: [] }], options), "insufficient-space");
  }
  const pass = function* (at) {
    let candidate = program._withContext({ responsivePlot: at, responsiveMeasuring: true,
      deferGuideLayoutValidation: true });
    validateCandidate?.(candidate);
    candidate = applyMaterializationPlan(candidate, planCanvasRematerialization(candidate)
      .filter(step => step.op === "rematerializeScale"));
    candidate = yield* apply(candidate);
    return { candidate, measured: measuredPass(candidate, at) };
  };
  const settled = (candidate, result) => {
    const context = { ...candidate.context };
    for (const key of ["responsivePlot", "responsiveMeasuring", "deferGuideLayoutValidation"]) {
      if (Object.hasOwn(program.context, key)) context[key] = program.context[key];
      else delete context[key];
    }
    return candidate._withCanvasConfig({ ...candidate.materializationConfigs.canvas,
      responsiveResult: result })._clone({ context });
  };
  if (measured?.status === "satisfied" && measured.snapshot !== undefined &&
      measured.requiredPlotSize?.width === options.minPlotSize.width && measured.requiredPlotSize?.height === options.minPlotSize.height) {
    const last = yield* pass(measured.snapshot.plot);
    // Measured as a layout records it (lanes in their recorded order), on this
    // Canvas: the same snapshot needing the same bounds.
    const { snapshot, requiredBounds } = evaluateResponsiveLayout([last.measured.snapshot], options);
    if (JSON.stringify([snapshot, requiredBounds]) === JSON.stringify([measured.snapshot, measured.requiredBounds])) {
      return settled(last.candidate, measured);
    }
  }
  const passes = [];
  for (let iteration = 0; iteration < RESPONSIVE_ITERATIONS; iteration += 1) {
    const { candidate, measured: current } = yield* pass(plot);
    passes.push(current.snapshot);
    const result = evaluateResponsiveLayout(passes, options);
    if (result.status === "satisfied") return settled(candidate, result);
    if (result.status === "unsatisfied") throw failure(result);
    // Reservations only make the plot smaller. A plot the guides already
    // squeezed under its minimum, and squeeze again, has no room on this Canvas.
    const short = bounds => !(bounds.right - bounds.left >= options.minPlotSize.width &&
      bounds.bottom - bounds.top >= options.minPlotSize.height);
    const proposed = nextPlot(passes, current, canvas, minimum, padding, short);
    if (![proposed.left, proposed.right, proposed.top, proposed.bottom].every(Number.isFinite) ||
        proposed.right <= proposed.left || proposed.bottom <= proposed.top) {
      throw failure(result, "insufficient-space");
    }
    if (short(plot) && short(proposed)) throw failure(result, "insufficient-space");
    plot = proposed;
  }
}
