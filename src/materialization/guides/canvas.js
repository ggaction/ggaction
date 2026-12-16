import { findCanvasGraphic } from "../graphicHierarchy.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";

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

// Where guide text may run before it wraps: the whole Canvas of a measured
// layout, and around an exact plot the Canvas its author's margins give, never
// margins an earlier guide grew. Undefined where text stays as written (fixed
// authored margins, a strict Canvas).
export function guideTextFrame(program) {
  const config = program.materializationConfigs.canvas, canvas = findCanvasGraphic(program)?.properties;
  if (config === undefined || canvas === undefined) return undefined;
  if (config.plot !== undefined && config.layout !== "strict") {
    const plot = resolveGraphicBounds(program), margin = config.requestedMargin ?? config.margin;
    return { left: plot.x - margin.left, top: plot.y - margin.top,
      width: plot.width + margin.left + margin.right, height: plot.height + margin.top + margin.bottom };
  }
  return config.responsive === undefined ? undefined : { left: 0, top: 0, width: canvas.width, height: canvas.height };
}
