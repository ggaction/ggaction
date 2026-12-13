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
const GROWTH_FACTOR = 1.5, GROWTH_STEP = 64, GROWTH_ATTEMPTS = 8, GROWTH_PADDING = 4;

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
function grownSize(size, failure) {
  const required = getErrorDetails(failure)?.requiredCanvas;
  const larger = side => Math.ceil(Math.max(side * GROWTH_FACTOR, side + GROWTH_STEP));
  const step = { width: larger(size.width), height: larger(size.height) };
  if (required === undefined || ![required.left, required.right, required.top, required.bottom].every(Number.isFinite)) return step;
  // Only a side that falls short grows, with a little air for estimated text widths.
  const needed = (side, extent) => extent > side ? Math.ceil(extent) + GROWTH_PADDING : side;
  const measured = { width: needed(size.width, required.right - Math.min(0, required.left)),
    height: needed(size.height, required.bottom - Math.min(0, required.top)) };
  // A measurement that asks for nothing more is not a cure; step instead.
  return measured.width === size.width && measured.height === size.height ? step
    : { width: Math.min(measured.width, step.width * 4), height: Math.min(measured.height, step.height * 4) };
}

// `attempt(program)` runs one whole layout transaction and throws a guide-space
// error when the Canvas is too small. Runs from the authored size upward.
export function* growCanvasStages(program, failure, attempt) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const requested = requestedCanvasSize(program) ?? { width: canvas.width, height: canvas.height };
  let size = requested, last = failure;
  for (let index = 0; index < GROWTH_ATTEMPTS; index += 1) {
    size = grownSize(size, last);
    try {
      return yield* attempt(withCanvasSize(program, size, requested));
    } catch (error) {
      if (!isGuideSpaceError(error)) throw error;
      last = error;
    }
  }
  throw failure;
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
  return annotateError(new Error(message, { cause: shortfall }), {
    ...getErrorDetails(shortfall),
    reason: "guide-space",
    canvas: { width: canvas.width, height: canvas.height },
    minPlotSize: { ...minimum },
    // Only a layout that converged short of space knows what it needs.
    ...(layout?.reason !== "insufficient-space" || layout.requiredBounds === undefined ? {}
      : { requiredCanvas: layout.requiredBounds }),
    measuredLayout: layout === undefined ? measured.message : { status: layout.status, reason: layout.reason }
  });
}
