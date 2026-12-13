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
    measuredLayout: layout === undefined ? measured.message : { status: layout.status, reason: layout.reason }
  });
}
