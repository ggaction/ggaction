import { resolveGraphicBounds } from "../../layout/canvas.js";
import { SIDES, contentReach } from "./fitProbe.js";
import { sameMargin } from "./fitMargins.js";

// The margins an exact plot needs for what it draws: what its ink reaches past
// the plot plus `padding`, and never less than the margins its author gave.
function neededMargins(program, policy, floor) {
  const reach = contentReach(program);
  const required = Object.fromEntries(SIDES.map(side => [side, reach[side] + policy.padding]));
  const margin = Object.fromEntries(SIDES.map(side => [side, Math.max(floor[side], required[side])]));
  if (policy.align !== "center") return margin;
  // Centred: the room beyond what the ink needs is shared equally between
  // opposite edges.
  for (const [first, second] of [["left", "right"], ["top", "bottom"]]) {
    const slack = margin[first] + margin[second] - required[first] - required[second];
    margin[first] = required[first] + slack / 2;
    margin[second] = required[second] + slack / 2;
  }
  return margin;
}

/**
 * Fit around an exact plot: the plot keeps the size its author gave and only
 * the outer space is fitted. Authored margins (`requestedMargin`) are a
 * minimum; room a guide reserved automatically is given back. Returns
 * `{ program, plot, issues }`, `program` laid out at the fitted margins.
 */
export function fitExactPlot(program, policy) {
  const config = program.materializationConfigs.canvas;
  const plot = resolveGraphicBounds(program);
  const floor = config.requestedMargin ?? config.margin;
  const margin = neededMargins(program, policy, floor);
  let next = sameMargin(margin, config.margin) ? program : program.editCanvas({ plot: config.plot, margin });
  next = next._withCanvasConfig({ ...next.materializationConfigs.canvas, requestedMargin: floor });
  return { program: next, plot: { width: plot.width, height: plot.height }, issues: [] };
}
