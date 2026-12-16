// A sampled guide that does not fit the frame, or whose prepared text
// metrics do not cover it, is drawn by crossfade. The refusals say which by
// their reason; their message is never read.
export const GUIDE_LAYOUT_FAILURES = Object.freeze([
  "canvas-overflow", "guide-space", "guide-collision", "label-overlap", "layout-unsatisfied", "metrics-unprepared"
]);
