import { isPlotLegend } from "../../../layout/legend.js";

const upright = position => ["left", "right"].includes(position) || isPlotLegend({ position });

// A legend that moves keeps the settings that still mean something on its new
// side and returns the others to that side's defaults: alignment along an edge
// and a title beside the items exist only on the top and bottom edges, the
// legacy bottom layout only at the bottom, and a direction belongs to the side
// the legend was on. A setting written in the same edit is judged as written,
// so an explicit contradiction is still refused.
export function carriedLegendSettings(previous, args) {
  const position = args.position ?? previous.position;
  if (position === previous.position) return previous;
  const carried = { ...previous, direction: undefined };
  if (upright(position)) Object.assign(carried, { align: undefined, titlePosition: undefined });
  if (previous.layout === "legacy-bottom") carried.layout = undefined;
  return carried;
}
