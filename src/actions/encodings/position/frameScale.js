import { positionBindings } from "../../../core/encodingBindings.js";
import { getPositionCoordinateDefaults } from "../../../grammar/coordinates.js";
import { isLiteralAnnotation, isSourceOwnedText } from "../../../grammar/text.js";
import { findSemanticScale } from "../../../selectors/scales.js";

// A Cartesian frame is one plot region: the marks drawn in it are read against
// the same axes. The scale a frame already uses for a position is therefore
// the scale a mark added to it reads when it names none, whatever the plot
// that came first called it. Positions fixed to the plot itself (anchors and
// snapshots) and annotations are not readings of the frame.
const FRAME_CHANNELS = Object.freeze(["x", "y"]);

// A scale reads a field of its own kind: categories on bands or points,
// dates on a time scale (or the bands they name), measures on the rest. A
// frame whose scale cannot read a plot's field is not shared by default: the
// plot keeps the scale it would have made, and the frame decides whether the
// two can stand together.
const DISCRETE = Object.freeze(["band", "point"]);
const TEMPORAL = Object.freeze(["time", "utc"]);
function reads(type, fieldType) {
  if (fieldType === undefined || type === undefined) return true;
  if (fieldType === "nominal" || fieldType === "ordinal") return DISCRETE.includes(type);
  if (fieldType === "temporal") return TEMPORAL.includes(type) || DISCRETE.includes(type);
  return !DISCRETE.includes(type) && !TEMPORAL.includes(type);
}

export function framePositionScale(program, coordinateId, channel, exceptLayerId, fieldType) {
  const id = frameScale(program, coordinateId, channel, exceptLayerId);
  return id !== undefined && reads(findSemanticScale(program, id)?.type, fieldType) ? id : undefined;
}

function frameScale(program, coordinateId, channel, exceptLayerId) {
  if (!FRAME_CHANNELS.includes(channel) || coordinateId === undefined) return undefined;
  const ids = [];
  for (const layer of program.semanticSpec.layers) {
    if (layer.id === exceptLayerId || layer.coordinate !== coordinateId) continue;
    if (isLiteralAnnotation(layer) || isSourceOwnedText(layer)) continue;
    for (const position of [channel, `${channel}2`]) {
      if (layer.derivedBindings?.plotSnapshot?.[position] !== undefined ||
          layer.derivedBindings?.plotAnchor?.[position] !== undefined) continue;
      for (const binding of positionBindings(layer, position)) {
        if (binding?.scale !== undefined && !ids.includes(binding.scale)) ids.push(binding.scale);
      }
    }
  }
  // Several scales on one position are an author's doing: the one named for
  // the position is the default among them, as it is in an empty frame.
  return ids.includes(channel) ? channel : ids.length === 1 ? ids[0] : undefined;
}

// The coordinate a new plot stands in when it names none: the only one of the
// kind, as position encodings resolve it.
function frameCoordinate(program, channel, requested) {
  if (requested !== undefined) return requested;
  const defaults = getPositionCoordinateDefaults(channel);
  const compatible = program.semanticSpec.coordinates.filter(coordinate => coordinate.type === defaults.type);
  return compatible.length === 1 ? compatible[0].id : undefined;
}

/** The scale id a new plot's position takes: said, else the frame's, else its own. */
export function framePositionScaleId(program, { coordinate, channel, said, own, fieldType }) {
  return said ?? framePositionScale(program, frameCoordinate(program, channel, coordinate), channel, undefined, fieldType) ?? own;
}
