import { binnedPositionChannel } from "../../grammar/binnedPosition.js";

// A histogram bar is binned along x or y; its bins are read and frozen on that
// position, whichever it is.
function binnedBarChannel(layer) {
  return layer.mark?.type === "bar" ? binnedPositionChannel(layer) : undefined;
}

/** The bin definition of a histogram bar, to restore once a filter that froze its bins is removed. */
export function histogramBin(layer) {
  const channel = binnedBarChannel(layer);
  return channel === undefined ? undefined : layer.encoding[channel].bin;
}

export function retainedHistogramBoundaries(layer, items) {
  const channel = binnedBarChannel(layer);
  if (channel === undefined) {
    return undefined;
  }
  const boundaries = [...new Set(items.flatMap(item => [
    item.channels[channel],
    item.channels[`${channel}2`]
  ]).filter(Number.isFinite))].sort((left, right) => left - right);
  return boundaries.length < 2 ? undefined : boundaries;
}

export function restoreHistogramBin(program, layer, originalBin) {
  const channel = binnedBarChannel(layer);
  if (channel === undefined) return program;
  let next = program;
  const current = layer.encoding[channel].bin ?? {};
  for (const property of ["maxBins", "step", "boundaries"]) {
    if (Object.hasOwn(originalBin, property)) {
      next = next.editSemantic({
        property: `layer[${layer.id}].encoding.${channel}.bin.${property}`,
        value: originalBin[property]
      });
    } else if (Object.hasOwn(current, property)) {
      next = next.editSemantic({
        property: `layer[${layer.id}].encoding.${channel}.bin.${property}`,
        remove: true
      });
    }
  }
  return next;
}

/** Bind a binned layer's bins to explicit boundaries, so later rows are never rebinned. */
export function preserveHistogramBin(program, layer, boundaries) {
  const channel = binnedPositionChannel(layer);
  if (boundaries === undefined || channel === undefined) return program;
  let next = program;
  for (const property of ["maxBins", "step"]) {
    if (Object.hasOwn(layer.encoding[channel].bin, property)) next = next.editSemantic({
      property: `layer[${layer.id}].encoding.${channel}.bin.${property}`, remove: true
    });
  }
  return next.editSemantic({ property: `layer[${layer.id}].encoding.${channel}.bin.boundaries`, value: boundaries });
}
