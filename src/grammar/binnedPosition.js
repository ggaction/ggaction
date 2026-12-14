import { CARTESIAN_POSITION_CHANNELS } from "../core/vocabulary.js";

// A binned mark is binned along one Cartesian position: that channel carries
// `bin`, and the other position measures each bin (a count, a weighted mass or
// another aggregate). Either of x and y can be the binned one. Every reader of
// a binned position asks here which it is rather than assuming x, so a mark
// binned along y is the transpose of the same mark binned along x.

/** The Cartesian position a layer is binned along, "x" or "y", or undefined. */
export function binnedPositionChannel(layer) {
  return CARTESIAN_POSITION_CHANNELS.find(channel => layer?.encoding?.[channel]?.bin !== undefined);
}

/** The other Cartesian position of `channel`: for a binned channel, the one that measures its bins. */
export function crossPositionChannel(channel) {
  return channel === "x" ? "y" : channel === "y" ? "x" : undefined;
}

/** The encoding a layer is binned along, or undefined. */
export function binnedPositionEncoding(layer) {
  const channel = binnedPositionChannel(layer);
  return channel === undefined ? undefined : layer.encoding[channel];
}
