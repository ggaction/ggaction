import { hasAction } from "../../core/programActions.js";
import { registerActionRecovery } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { findLayer } from "../../selectors/layers.js";
import { PLOT_KINDS, plotKindOfAction, splitOptions } from "../charts/plotKinds.js";
import { owningPlotRecord } from "../charts/plotRecord.js";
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
 * was split only by its color field keeps that split as a group. Other marks
 * the plot's colour series splits (placed side by side for it, or summarized
 * by it) are one series again: the plot
 * is made without it, as editPlot({ color: false }) makes it. A split the
 * plot's request states apart from its colour (groupBy) is not the colour's.
 */
export function releaseEncoding(program, target, channel) {
  const layer = findLayer(program, target);
  const series = layer.encoding?.[channel];
  const discrete = typeof series?.field === "string" && ["nominal", "ordinal"].includes(series.fieldType);
  // A path of each series, not marks laid side by side for it.
  const path = ["line", "area"].includes(layer.mark.type) &&
    !["xOffset", "yOffset"].some(offset => layer.encoding?.[offset]?.field === series?.field);
  if (channel === "color" && discrete && !path) {
    const { owner, record } = owningPlotRecord(program, target) ?? {};
    const said = key => record?.options[key] === series.field || record?.options[key]?.field === series.field;
    // Marks of one row each (points, a strip) are only coloured by it.
    const kind = record === undefined ? undefined : plotKindOfAction(record.action);
    const splits = ["group", "xOffset", "yOffset"].some(other => layer.encoding?.[other]?.field === series.field) ||
      PLOT_KINDS[kind]?.summarized !== undefined;
    if (splits && splitOptions(kind, series.field)?.color === series.field && hasAction(program, "editPlot") &&
        said("color") && !said("groupBy") && !said("split")) {
      return program.editPlot({ target: owner, color: false });
    }
  }
  const grouped = channel === "color" && path && layer.encoding?.group === undefined && discrete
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
