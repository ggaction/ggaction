// The bounds of a text item as the library measures and draws it
// (src/core/textMetrics.js), moved by `offset`. Oracles that place text take
// this as their `measure` input instead of keeping their own width table.
import { measureTextWidth, resolveTextBounds } from "../../src/core/textMetrics.js";

export function productionTextBounds(item, offset = { x: 0, y: 0 }) {
  return resolveTextBounds({ ...item, x: item.x + offset.x, y: item.y + offset.y });
}

export function productionTextWidth(text, fontSize) {
  return measureTextWidth(text, { fontSize });
}
