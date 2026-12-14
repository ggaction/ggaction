import { registerActionRecovery } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { findLayer } from "../../selectors/layers.js";
import { removeEncoding } from "./remove.js";

// A mark property is said one way at a time: by a field encoding or by a
// constant. The later statement decides. A constant said for a property that
// an encoding holds releases the encoding, with the scale and the legend
// nobody needs any more, and the request is then said again to a mark that
// has no such encoding. Every editor that sets constants refuses the encoded
// case the same way, and one recovery answers all of them.

const ENCODERS = Object.freeze({
  color: "encodeColor",
  stroke: "encodeStroke",
  strokeWidth: "encodeStrokeWidth",
  strokeDash: "encodeStrokeDash",
  opacity: "encodeOpacity",
  shape: "encodeShape",
  size: "encodeSize"
});

// A constant colour is the mark's own colour property: a line's stroke, any
// other mark's fill. `value` is what the mark states there now.
const COLOR_EDITORS = Object.freeze({ point: "editPointMark", line: "editLineMark", bar: "editBarMark", area: "editAreaMark",
  arc: "editArcMark", rect: "editRectMark", text: "editTextMark",
  "geo:shape": "editGeoShapeMark", "geo:point": "editGeoPointMark", "geo:line": "editGeoLineMark" });
export function colorProperty(program, layer) {
  const type = layer.mark?.type === "geo" ? `geo:${layer.geoBinding?.mode}` : layer.mark?.type;
  const property = type?.endsWith("line") ? "stroke" : "fill";
  const config = program?.markConfigs[layer.id] ?? {};
  const value = type === "bar" ? config.barAppearance?.fill : config[property];
  return { method: COLOR_EDITORS[type], property, value: value === "auto" ? undefined : value };
}

// The mark and channels each refusal is about. Kept beside the error, not in its details.
const encodedBy = new WeakMap();

function isEncoded(layer, channel) {
  return layer.encoding?.[channel] !== undefined || layer.conditionals?.[channel] !== undefined;
}

/** The refusal for a constant said for a property that `channels` of the mark encode. */
export function encodedProperty(message, layer, channels) {
  const error = annotateError(new Error(message), { reason: "encoded-property", use: ENCODERS[channels[0]] });
  encodedBy.set(error, { target: layer.id, channels });
  return error;
}

/**
 * Refuses the first requested constant whose property the mark encodes.
 * `properties` maps each option to the channels that can hold it.
 */
export function assertConstantsUnencoded(operation, layer, args, properties) {
  for (const [property, channels] of Object.entries(properties)) {
    if (!Object.hasOwn(args, property)) continue;
    const encoded = channels.filter(channel => isEncoded(layer, channel));
    if (encoded.length === 0) continue;
    throw encodedProperty(
      `${operation} ${property} cannot be combined with a ${encoded[0]} encoding; ` +
      `use ${ENCODERS[encoded[0]]} with value to replace it.`,
      layer, encoded
    );
  }
}

/**
 * Takes one encoding off a mark so a constant can be said for its property.
 * One colour for every series is still several series: a line or area that
 * was split only by its color field keeps that split as a group.
 */
export function releaseEncoding(program, target, channel) {
  const layer = findLayer(program, target);
  const series = layer.encoding?.[channel];
  const grouped = channel === "color" && ["line", "area"].includes(layer.mark.type) &&
    layer.encoding?.group === undefined && typeof series?.field === "string" &&
    ["nominal", "ordinal"].includes(series.fieldType)
    ? program.encodeGroup({ target, field: series.field })
    : program;
  // Called as a function: a program class need not register the removal.
  return removeEncoding.call(grouped, { target, channel });
}

function constantReplacesEncoding(program, args, error, operation) {
  if (getErrorDetails(error)?.reason !== "encoded-property") return undefined;
  const encoded = encodedBy.get(error);
  if (encoded === undefined) return undefined;
  let next = program;
  for (const channel of encoded.channels) next = releaseEncoding(next, encoded.target, channel);
  return next[operation]({ ...args, target: encoded.target });
}

registerActionRecovery(constantReplacesEncoding);
