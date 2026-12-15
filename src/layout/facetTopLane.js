import { annotateError } from "../core/diagnostics.js";
import { canvasOverflowError, guideCollisionError } from "./canvas.js";
import { DEFAULT_FACET_TOP_LANE, FACET_TOP_LANE_MODES } from "../core/vocabulary.js";
import { textBoundsFitCanvas, textBoundsIntersect } from "../core/textMetrics.js";

export function normalizeFacetTopLane(value, spacing) {
  const mode = value === undefined ? DEFAULT_FACET_TOP_LANE : value;
  if (!FACET_TOP_LANE_MODES.includes(mode)) {
    throw annotateError(new Error('Facet topLane must be "stacked" or "shared".'),
      { code: "invalid-value", reason: "bad-value", optionPath: "topLane", candidates: [...FACET_TOP_LANE_MODES] });
  }
  if (mode !== DEFAULT_FACET_TOP_LANE && spacing !== "plot") {
    throw annotateError(new Error('Shared facet topLane requires spacing "plot".'),
      { code: "invalid-option", reason: "bad-option", optionPath: "topLane", candidates: ["topLane", "spacing"] });
  }
  return mode === DEFAULT_FACET_TOP_LANE ? undefined : mode;
}

export function assertFacetTopLaneBounds({ canvas, titles, headers, retained, plots }) {
  const owned = [...titles, ...headers];
  // Room the lane lacks is a space failure of the layout, said as one.
  if (owned.some(bounds => !textBoundsFitCanvas(bounds, canvas))) {
    throw canvasOverflowError("Shared facet top lane text does not fit the final Canvas.", owned, canvas);
  }
  if (titles.some(title => headers.some(header => textBoundsIntersect(title, header)))) {
    throw guideCollisionError(new Error("Shared facet top lane title overlaps a facet header."));
  }
  if (owned.some(bounds => plots.some(plot => textBoundsIntersect(bounds, plot)))) {
    throw guideCollisionError(new Error("Shared facet top lane text overlaps a child plot."));
  }
  if (owned.some(bounds => retained.some(other => textBoundsIntersect(bounds, other)))) {
    throw guideCollisionError(new Error("Shared facet top lane text overlaps retained chart text."));
  }
}
