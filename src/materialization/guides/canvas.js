import { findCanvasGraphic } from "../graphicHierarchy.js";

// Intrinsic guide measurement keeps the real dimensions for placement. Only
// containment waits for the bounded solve; this record is never persisted.
export function guideCanvasProperties(program) {
  const canvas = findCanvasGraphic(program)?.properties;
  return canvas === undefined ? undefined : program.context.responsiveMeasuring === true
    ? { ...canvas, deferCanvasFit: true } : canvas;
}

// A layout that measures its guides reserves what a legend block occupies, so
// a block wider than the plot reaches into the margins instead of being refused.
export function legendBlocksMayLeavePlot(program) {
  const canvas = program.materializationConfigs.canvas;
  return canvas?.plot !== undefined || canvas?.responsive !== undefined;
}
