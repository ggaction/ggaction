// The guide kinds a request takes away as the author's decision. A collection
// remover (removeGuides) is the same decision as each remover it stands for,
// so whatever keeps a removed grid or legend away keeps it away after either.
const SINGLE = Object.freeze({ removeGrid: "grid", removeLegend: "legend", removeAxes: "axes" });
export const GUIDE_KINDS = Object.freeze(["axes", "grid", "legend"]);

export function guideKindsRemovedBy(operation, args = {}) {
  if (SINGLE[operation] !== undefined) return new Set([SINGLE[operation]]);
  if (operation !== "removeGuides") return new Set();
  // No option removes every kind; a kind named `true` selects only the kinds named so.
  const named = Object.values(args ?? {}).some(value => value === true);
  return new Set(GUIDE_KINDS.filter(kind => named ? args[kind] === true : args?.[kind] !== false));
}
