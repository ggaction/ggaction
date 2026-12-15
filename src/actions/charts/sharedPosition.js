import { findLayer } from "../../selectors/layers.js";
import { compositionChannel, sharedPositionReaders } from "../../selectors/plotComposition.js";

// One scale, one positional meaning. A plot layered over another reads its
// positions on the other's scales and must measure what that plot measures
// there (createLayerPlot refuses otherwise); plots built on a shared scale
// read it the same way. So a plot whose position on a shared scale comes to
// read another field, by whichever action says so (editPlot, encodeX/Y,
// encodeTheta/R), takes the plots that read the meaning it left with it: they
// are re-encoded to the new field on the same scale. The axis then shows one
// variable, and no door refuses what another draws.

const ENCODERS = Object.freeze({ x: "encodeX", y: "encodeY", theta: "encodeTheta", radius: "encodeR" });

const reads = (program, owner, channel, encoding) => {
  const position = findLayer(program, owner)?.encoding?.[channel];
  return position?.field === encoding.field && (encoding.fieldType === undefined || position.fieldType === encoding.fieldType);
};

/**
 * `program` with every plot in `readers` (owner ids) re-encoded on `channel`
 * to `encoding` (`{ field, fieldType }`): a plot made by a plot action through
 * editPlot, which rebuilds what it derived from its rows, and a mark of its
 * own through its encoder. A reader that already reads the field (it followed
 * an earlier reader) is left as it is.
 */
export function followSharedPosition(program, readers = [], channel, encoding, meaning) {
  if (readers.length === 0 || encoding?.field === undefined) return program;
  let next = program;
  for (const owner of readers) {
    const reader = findLayer(next, owner);
    if (reader === undefined) continue;
    // A reader says the meaning in its own words: one that names the source
    // field of what it draws (a line over a dot plot's summary reads
    // { field: "hp", aggregate: "mean" }) takes the new source field, with
    // its own aggregate; one that reads the same derived column takes it.
    const own = reader.encoding?.[channel];
    const ownMeaning = own === undefined ? undefined : compositionChannel(next, own, reader.data);
    const field = meaning?.field !== undefined && ownMeaning?.field !== undefined && ownMeaning.field === own.field
      ? meaning.field : encoding.field;
    const target = { ...encoding, field };
    if (reads(next, owner, channel, target)) continue;
    const position = { field, ...(encoding.fieldType === undefined ? {} : { fieldType: encoding.fieldType }),
      ...(field !== encoding.field && own?.aggregate !== undefined ? { aggregate: own.aggregate } : {}) };
    next = next.materializationConfigs.plots?.[owner] !== undefined && (channel === "x" || channel === "y")
      ? next.editPlot({ target: owner, [channel]: position })
      : next[ENCODERS[channel]]({ target: owner, ...position });
  }
  return next;
}

/**
 * The readers a plot revision leaves on its shared position scales: for each
 * position of the plot's own mark whose meaning the revision changed on the
 * same scale, the other plots that read the meaning it left.
 */
export function revisedPositionFollowers(before, after, owner) {
  const previous = findLayer(before, owner), revised = findLayer(after, owner);
  if (previous === undefined || revised === undefined) return [];
  return Object.keys(ENCODERS).flatMap(channel => {
    const encoding = revised.encoding?.[channel];
    if (encoding?.field === undefined || encoding.scale !== previous.encoding?.[channel]?.scale) return [];
    const readers = sharedPositionReaders(before, previous, channel, encoding, { after, data: revised.data });
    return readers.length === 0 ? [] : [{ channel, readers, encoding: { field: encoding.field, fieldType: encoding.fieldType },
      meaning: compositionChannel(after, encoding, revised.data) }];
  });
}
