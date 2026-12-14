import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { MINIMUM_PLOT_SIZE, normalizeResponsiveCanvas } from "../../grammar/responsiveCanvas.js";

// Failures that more guide space, a smaller plot or a label fallback can cure.
// Each source annotates its own reason; messages are never parsed here.
const GUIDE_SPACE_REASONS = Object.freeze([
  "canvas-overflow", "guide-space", "guide-collision", "label-overlap", "layout-unsatisfied"
]);

export function isGuideSpaceError(error) {
  const details = getErrorDetails(error);
  return GUIDE_SPACE_REASONS.includes(details?.reason) && details.requiresExplicitCanvas !== true;
}

// Only a single chart with a fixed outer size adopts: an exact inner plot grows
// its Canvas instead, and facet cells or composition children follow their owner.
export function canAdoptMeasuredLayout(program) {
  const canvas = program.materializationConfigs.canvas;
  return canvas?.margin !== undefined && canvas.plot === undefined && canvas.responsive === undefined &&
    canvas.layout !== "strict" && program.context.strictGuideLayout !== true &&
    program.compositionSpec === undefined &&
    program.context.facetMaterialization === undefined && program.context.compositionCollectedLegends === undefined &&
    program.graphicSpec.objects.canvas?.type === "canvas";
}

/** Whether a chart, or any chart a composition is built from, asked for exact layout. */
export function asksStrictLayout(program) {
  return program.compositionSpec === undefined ? program.materializationConfigs.canvas?.layout === "strict"
    : program.compositionSpec.children.some(id => asksStrictLayout(program.children[id]));
}

// The adopted plot keeps the usual minimum, or half of a Canvas too small for it.
export function adoptedResponsivePolicy({ width, height }) {
  return normalizeResponsiveCanvas({ minPlotSize: {
    width: Math.min(MINIMUM_PLOT_SIZE.width, width / 2),
    height: Math.min(MINIMUM_PLOT_SIZE.height, height / 2)
  } });
}

export function adoptMeasuredLayout(program) {
  return program._withCanvasConfig({
    ...program.materializationConfigs.canvas,
    responsive: adoptedResponsivePolicy(program.graphicSpec.objects.canvas.properties),
    adoptedLayout: true
  });
}

// Layout the engine adopted, as opposed to a responsive policy the author
// chose. Its authored offsets are minimums and its margins may be released.
export function hasAdoptedLayout(program) {
  return program.materializationConfigs.canvas?.adoptedLayout === true;
}

// A Canvas that cannot hold its guides and the minimum plot at the size its
// author gave grows by what is missing: nothing is dropped, clipped or refused.
// The authored size stays the intent (`requestedSize`), so every later edit
// starts from it again and the Canvas returns to it once its guides fit.
const GROWTH_FACTOR = 1.5, GROWTH_STEP = 64, GROWTH_ATTEMPTS = 8, MEASURED_ATTEMPTS = 3, STEP_HALVINGS = 2, GROWTH_PADDING = 4;
// Growth stops where renderers stop: common raster surfaces end at this side
// length. Content that needs more is refused with that boundary named.
export const MAXIMUM_GROWN_SIDE = 16384;

export function requestedCanvasSize(program) {
  return program.materializationConfigs.canvas?.requestedSize;
}

function withCanvasSize(program, size, requested) {
  const { requestedSize: _requested, responsiveResult: _result, ...config } = program.materializationConfigs.canvas;
  const canvas = program.graphicSpec.objects.canvas.properties;
  let next = program;
  if (canvas.width !== size.width) next = next.editGraphics({ target: "canvas", property: "width", value: size.width });
  if (canvas.height !== size.height) next = next.editGraphics({ target: "canvas", property: "height", value: size.height });
  // The minimum plot follows the size the author gave, not the size grown to.
  return next._withCanvasConfig({ ...config, responsive: adoptedResponsivePolicy(requested ?? size),
    ...(requested === undefined ? {} : { requestedSize: { width: requested.width, height: requested.height } }) });
}

// Back at the size the author gave, with no growth recorded.
export function atRequestedSize(program) {
  const requested = requestedCanvasSize(program);
  return requested === undefined ? program : withCanvasSize(program, requested);
}

// The next size to try after `failure` at `size`: what the failed layout
// measured it needs when it says, and a larger step when it cannot.
function grownSize(size, failure, stepping) {
  const { requiredCanvas: required, plotShortfall: shortfall } = getErrorDetails(failure) ?? {};
  const larger = side => Math.ceil(Math.max(side * GROWTH_FACTOR, side + GROWTH_STEP));
  const step = { width: larger(size.width), height: larger(size.height) };
  const bounded = required !== undefined && [required.left, required.right, required.top, required.bottom].every(Number.isFinite);
  const finite = value => Number.isFinite(value) ? value : 0;
  // Only a side that falls short grows, with a little air for estimated text widths.
  const needed = (side, extent) => extent > side ? Math.ceil(extent) + GROWTH_PADDING : side;
  const measured = {
    width: needed(size.width, Math.max(bounded ? required.right - Math.min(0, required.left) : 0, size.width + finite(shortfall?.width))),
    height: needed(size.height, Math.max(bounded ? required.bottom - Math.min(0, required.top) : 0, size.height + finite(shortfall?.height)))
  };
  // A measurement that asks for nothing more is not a cure, and measurements
  // that keep falling short are estimates; step instead.
  const stepped = stepping || measured.width === size.width && measured.height === size.height;
  const next = stepped ? step : { width: Math.min(measured.width, step.width * 4), height: Math.min(measured.height, step.height * 4) };
  // A side the author already gave beyond the ceiling is kept as given.
  const capped = (side, given) => Math.max(given, Math.min(side, MAXIMUM_GROWN_SIDE));
  return { width: capped(next.width, size.width), height: capped(next.height, size.height), stepped };
}

// Growth on one side alone can leave a Canvas far from the shape its author
// gave. Once the grown sides differ by more than LOPSIDED_GROWTH in how much
// they grew, the requested shape is tried, first at the same area and then a
// step larger at a time while its longer side stays shorter than the longer
// side of the one-sided size: content that re-wraps when it gets the other
// direction (a legend into columns, a title onto lines) fits a Canvas of the
// shape its author gave, and content that does not (table rows) keeps the
// one-sided size.
const LOPSIDED_GROWTH = 2, SHAPE_HALVINGS = 3, SHAPE_STEP = 1.25;
function* requestedShapeStages(requested, grown, tried) {
  const wider = grown.width / requested.width, taller = grown.height / requested.height;
  if (Math.max(wider, taller) <= LOPSIDED_GROWTH * Math.min(wider, taller)) return undefined;
  const side = (given, scale) => Math.max(given, Math.min(Math.ceil(given * scale), MAXIMUM_GROWN_SIDE));
  const scaled = scale => ({ width: side(requested.width, scale), height: side(requested.height, scale) });
  const longest = Math.max(grown.width, grown.height);
  let low = 1, high = Math.sqrt(wider * taller);
  let { result } = yield* tried(scaled(high));
  while (result === undefined) {
    const next = high * SHAPE_STEP, size = scaled(next);
    if (Math.max(size.width, size.height) >= longest || size.width >= MAXIMUM_GROWN_SIDE || size.height >= MAXIMUM_GROWN_SIDE) return undefined;
    low = high;
    high = next;
    ({ result } = yield* tried(size));
  }
  for (let halving = 0; result !== undefined && halving < SHAPE_HALVINGS; halving += 1) {
    const middle = (low + high) / 2, smaller = yield* tried(scaled(middle));
    if (smaller.result === undefined) low = middle;
    else { high = middle; result = smaller.result; }
  }
  return result;
}

// A refusal that leaves a layout transaction is that transaction's answer: the
// margins, measured layout and growth its Canvas allows were tried. A request
// refused for space outside any transaction has had none of them.
const settled = new WeakSet();
export function settleLayoutRefusal(error) {
  if (isGuideSpaceError(error)) settled.add(error);
  return error;
}
export function isUnsettledGuideSpaceError(error) {
  return isGuideSpaceError(error) && !settled.has(error);
}

// `attempt(program)` runs one whole layout transaction and throws a guide-space
// error when the Canvas is too small. Runs from the authored size upward.
export function* growCanvasStages(program, failure, attempt) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const requested = requestedCanvasSize(program) ?? { width: canvas.width, height: canvas.height };
  const tried = function* (size) {
    try {
      return { result: yield* attempt(withCanvasSize(program, { width: size.width, height: size.height }, requested)) };
    } catch (error) {
      if (!isGuideSpaceError(error)) throw error;
      return { error };
    }
  };
  let size = requested, last = failure;
  for (let index = 0; index < GROWTH_ATTEMPTS; index += 1) {
    const before = size;
    size = grownSize(size, last, index >= MEASURED_ATTEMPTS);
    if (size.width === before.width && size.height === before.height) break;
    let { result, error } = yield* tried(size);
    if (result === undefined) { last = error; continue; }
    // A step is a guess, so it overshoots: halve back toward the size that
    // failed. A measurement can overshoot too, when what it measured re-wraps
    // on the larger Canvas (a side legend into fewer, taller columns), so a
    // growth by more than one step is halved back the same way.
    let low = before, high = size;
    const overshoots = size.stepped || size.width - before.width > GROWTH_STEP || size.height - before.height > GROWTH_STEP;
    for (let halving = 0; overshoots && halving < STEP_HALVINGS; halving += 1) {
      const middle = { width: Math.ceil((low.width + high.width) / 2), height: Math.ceil((low.height + high.height) / 2) };
      const smaller = yield* tried(middle);
      if (smaller.result === undefined) low = middle;
      else { high = middle; result = smaller.result; }
    }
    return (yield* requestedShapeStages(requested, high, tried)) ?? result;
  }
  const final = annotateError(new Error(`${failure.message} Growing the Canvas to ${size.width}×${size.height} ` +
    `(at most ${MAXIMUM_GROWN_SIDE} pixels a side) did not make the room.`, { cause: failure }), getErrorDetails(failure));
  throw final;
}

// The edit failed in the authored margins and in measured layout. Report the
// first failure when it names a guide, then what would cure it.
export function explainGuideSpace(shortfall, measured, program) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const minimum = adoptedResponsivePolicy(canvas).minPlotSize;
  const layout = getErrorDetails(measured)?.layout;
  const named = getErrorDetails(shortfall)?.reason === "layout-unsatisfied"
    ? "The guides of this chart need more space." : shortfall.message;
  const message = `${named} The ${canvas.width}×${canvas.height} Canvas cannot hold its guides ` +
    `and a plot of at least ${minimum.width}×${minimum.height}. Enlarge it with editCanvas({ width, height }), ` +
    `shorten or shrink the text, or use editCanvas({ plot: { width, height } }) so the Canvas grows around a fixed plot.`;
  // What the plot lacks is what the released layout measured, not the first attempt.
  const { plotShortfall: _first, ...first } = getErrorDetails(shortfall);
  const plotShortfall = getErrorDetails(measured)?.plotShortfall;
  return annotateError(new Error(message, { cause: shortfall }), {
    ...first,
    reason: "guide-space",
    canvas: { width: canvas.width, height: canvas.height },
    minPlotSize: { ...minimum },
    ...(plotShortfall === undefined ? {} : { plotShortfall }),
    // The last pass of the measured solve names the room its guides and minimum plot take.
    ...(layout?.status !== "unsatisfied" || layout.requiredBounds === undefined ? {} : { requiredCanvas: layout.requiredBounds }),
    measuredLayout: layout === undefined ? measured.message : { status: layout.status, reason: layout.reason }
  });
}
