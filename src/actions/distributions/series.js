import { findLayer } from "../../selectors/layers.js";
import { findSemanticScale, hasSemanticScaleReferences } from "../../selectors/scales.js";

// A distribution plot (a box plot, a violin plot) coloured by a field other
// than its category is split by that field, as `fill` splits it in a grammar
// of graphics: one distribution for each category and series value, standing
// side by side in the category band. The statistic is taken per category and
// series, and the band is shared through the offset scale grouped bars use:
// every part of the plot reads the series on the offset channel of the
// category axis and the parts share one offset scale named by the plot, so
// the distributions divide the band and each part stands in its own slot.
// A colour on the category itself, or on a violin's split, separates nothing
// more: the plot stays one distribution per category and is only painted.

/** The series a distribution plot is split by: its colour field, when that is not a field it already places. */
export function distributionSeriesField(color, placed) {
  const field = color?.field;
  return typeof field === "string" && !placed.includes(field) ? field : undefined;
}

export function seriesFieldType(color) {
  return color?.fieldType === "ordinal" ? "ordinal" : "nominal";
}

export function seriesOffsetChannel(orientation) {
  return orientation === "vertical" ? "xOffset" : "yOffset";
}

/** The offset scale every part of one plot shares. */
export function seriesOffsetScaleId(ownerId) {
  return `${ownerId}Offset`;
}

export function seriesOffsetEncoding(ownerId, series, color) {
  return { field: series, fieldType: seriesFieldType(color), scale: { id: seriesOffsetScaleId(ownerId) } };
}

/** Lay one part of a split distribution plot in its series slot. */
export function placeSeriesPart(program, id, { ownerId, series, color, orientation }) {
  if (series === undefined || findLayer(program, id) === undefined) return program;
  const method = orientation === "vertical" ? "encodeXOffset" : "encodeYOffset";
  return program[method]({ target: id, ...seriesOffsetEncoding(ownerId, series, color) });
}

/** Take one part out of its series slot, before its series or its category axis changes. */
export function releaseSeriesPart(program, id) {
  let next = program;
  for (const channel of ["xOffset", "yOffset"]) {
    const layer = findLayer(next, id);
    if (layer?.encoding?.[channel] === undefined) continue;
    next = layer.mark?.type === "bar" && layer.layout?.mode === "group"
      ? next.layoutSeries({ target: id, mode: "overlay" })
      : next.removeEncoding({ target: id, channel });
  }
  return next;
}

/** Drop the plot's offset scale once nothing reads it. */
export function releaseSeriesScale(program, ownerId) {
  const id = seriesOffsetScaleId(ownerId);
  return findSemanticScale(program, id) === undefined || hasSemanticScaleReferences(program.semanticSpec, id)
    ? program : program.editSemantic({ property: `scale[${id}]`, remove: true });
}
