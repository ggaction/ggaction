import { textBoundsFitCanvas, textBoundsIntersect, titleMeetsLabelRow } from "../core/textMetrics.js";

// One fit and overlap rule for axis labels and titles, read by the native
// actions and by prepared animation frames alike. Pure: each caller decides
// whether what it reports is a refusal, and in which words.

/** Whether labels fit the Canvas, overlap each other, and meet the title's row. */
export function axisLabelFit({ labelBounds, orderedBounds = labelBounds, rotatedOverlap = false, canvas,
  overlap = "allow", titleBounds } = {}) {
  const fits = canvas !== undefined && canvas !== null && labelBounds.every(item => textBoundsFitCanvas(item, canvas));
  const work = overlap === "error" ? rotatedOverlap ? orderedBounds.length ** 2 : orderedBounds.length : 0;
  const overlaps = overlap === "error" && orderedBounds.some((item, index) => rotatedOverlap
    ? orderedBounds.slice(0, index).some(previous => textBoundsIntersect(previous, item))
    : index > 0 && textBoundsIntersect(orderedBounds[index - 1], item));
  const meetsTitle = titleBounds !== undefined && titleBounds !== null && titleMeetsLabelRow(titleBounds, labelBounds);
  return { fits, overlaps, meetsTitle, work };
}

/** Whether an axis title fits the Canvas and meets its labels' row. */
export function axisTitleFit({ bounds, canvas, labelBounds = [], overlap = "error" }) {
  return { fits: textBoundsFitCanvas(bounds, canvas), meetsLabels: overlap !== "allow" && titleMeetsLabelRow(bounds, labelBounds) };
}
