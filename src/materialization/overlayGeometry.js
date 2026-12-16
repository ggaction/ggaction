import { resolveOverlaySeries } from "./overlayItems.js";
import { pointConditionalAppearance } from "./pointAnchors.js";
import { resolveMarkItems, resolveMarkSourceItems } from "./selection/policies/index.js";

// Geometry needs the chosen glyph shape to recover asymmetric point anchors.
// The lower item owner remains independent of conditional selection adapters.
export function resolveOverlayGeometry(program, binding, options = {}) {
  return resolveOverlaySeries(program, binding, { ...options, resolvers: { resolveMarkItems, resolveMarkSourceItems },
    pointAppearance: source => pointConditionalAppearance(program, source, { resolveMarkItems, resolveMarkSourceItems }) });
}
