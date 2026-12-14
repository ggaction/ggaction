import { isSourceOwnedText } from "../../grammar/text.js";
import {
  BAR_ORIENTATIONS,
  resolveBarOrientation
} from "../../grammar/bars/policy.js";
import {
  APPEARANCE_MARK_TYPES,
  CARTESIAN_POSITION_CHANNELS,
  POLAR_POSITION_CHANNELS
} from "../../core/vocabulary.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { findDataset } from "../../selectors/datasets.js";
import { isOpacityLegendLayer } from "../../materialization/legends.js";
import { findUpstreamTransform } from
  "../../materialization/dataProvenance.js";

function isHorizonLayer(program, layer) {
  return findUpstreamTransform(
    program,
    findDataset(program, layer.data),
    "horizon"
  ) !== undefined;
}

function hasEncoding(program, layers, channel, { scaled = false, grid = false } = {}) {
  return layers.some(layer => {
    if (isHorizonLayer(program, layer) && channel !== "x") return false;
    const encoding = layer.encoding?.[channel];
    if (encoding?.datum !== undefined && encoding.field === undefined &&
        layer.encoding?.[`${channel}2`]?.field === undefined) return false;
    if (!scaled && !grid) return encoding !== undefined;
    if (encoding?.scale === undefined) return false;
    if (!grid || POLAR_POSITION_CHANNELS.includes(channel)) return true;
    const type = findSemanticScale(program, encoding.scale)?.type;
    return type !== undefined && !["ordinal", "band", "point"].includes(type);
  });
}

function positionalApplicability(program, layers, channels) {
  return Object.freeze(Object.fromEntries(
    channels.map(channel => [
      channel,
      Object.freeze({
        axis: hasEncoding(program, layers, channel),
        grid: hasEncoding(program, layers, channel, { grid: true })
      })
    ])
  ));
}

// The channels a legend explains on each kind of mark, by the recipe that draws
// its entries: categories and measures by colour, stroke, shape or dash. Size,
// stroke width and opacity have sampled recipes of their own (below).
const LEGEND_CHANNELS = Object.freeze({
  point: Object.freeze(["color", "stroke", "shape"]),
  line: Object.freeze(["color", "stroke", "strokeDash"]),
  ...Object.fromEntries(["bar", "area", "arc", "rect", "ohlc", "waterfall", "trail"]
    .map(type => [type, Object.freeze(["color", "stroke"])])),
  rule: Object.freeze(["stroke"]),
  tick: Object.freeze(["stroke"])
});

// A field encoding on a channel that has a legend recipe for its mark is
// explained by a legend whenever the chart shows guides. Whether colouring
// brings a legend therefore depends on the mark and the channel only, never on
// which create action drew the marks or what else they encode.
export function hasInferableLegend(program, layers = program.semanticSpec.layers) {
  return layers.some(layer =>
    !isHorizonLayer(program, layer) && (
      isOpacityLegendLayer(layer) ||
      (APPEARANCE_MARK_TYPES.encodeStrokeWidth.includes(layer.mark?.type) &&
        layer.encoding?.strokeWidth?.scale !== undefined) ||
      (layer.mark?.type === "point" && layer.encoding?.size?.scale !== undefined) ||
      (LEGEND_CHANNELS[layer.mark?.type] ?? []).some(
        channel => layer.encoding?.[channel]?.scale !== undefined
      )
    )
  );
}

export function resolveGuideApplicability(program, layers = program.semanticSpec.layers) {
  const cartesian = positionalApplicability(
    program,
    layers,
    CARTESIAN_POSITION_CHANNELS
  );
  const polar = positionalApplicability(program, layers, POLAR_POSITION_CHANNELS);
  const parallel = layers.some(layer =>
    layer.encoding?.parallel?.dimensions?.length >= 2
  );
  return Object.freeze({
    axes: Object.freeze({
      cartesian: CARTESIAN_POSITION_CHANNELS.some(
        channel => cartesian[channel].axis
      ),
      polar: POLAR_POSITION_CHANNELS.some(channel => polar[channel].axis),
      parallel,
      directions: Object.freeze({
        x: cartesian.x.axis,
        y: cartesian.y.axis,
        theta: polar.theta.axis,
        radius: polar.radius.axis
      })
    }),
    grid: Object.freeze({
      cartesian: CARTESIAN_POSITION_CHANNELS.some(
        channel => cartesian[channel].grid
      ),
      polar: POLAR_POSITION_CHANNELS.some(channel => polar[channel].grid),
      directions: Object.freeze({
        horizontal: cartesian.y.grid,
        vertical: cartesian.x.grid,
        theta: polar.theta.grid,
        radial: polar.radius.grid
      })
    }),
    legend: hasInferableLegend(program, layers)
  });
}

export function resolveAutomaticGridOptions(program, layers = program.semanticSpec.layers) {
  layers = layers.filter(layer => !isSourceOwnedText(layer));
  const applicability = resolveGuideApplicability(program, layers);
  const directions = applicability.grid.directions;
  if (applicability.grid.polar && !applicability.grid.cartesian) {
    return Object.freeze({
      ...(directions.theta ? { theta: {} } : {}),
      ...(directions.radial ? { radial: {} } : {})
    });
  }
  if (directions.vertical && !directions.horizontal) {
    return Object.freeze({ horizontal: false, vertical: {} });
  }

  const barOrientations = layers
    .map(resolveBarOrientation)
    .filter(Boolean);
  const positionedLayers = layers.filter(
    layer => layer.encoding?.x !== undefined && layer.encoding?.y !== undefined
  );
  const horizontalQuantitative = positionedLayers.length > 0 &&
    positionedLayers.every(layer =>
      layer.encoding.x.fieldType === "quantitative" &&
      ["nominal", "ordinal", "temporal"].includes(layer.encoding.y.fieldType)
    );
  if (
    horizontalQuantitative ||
    (barOrientations.length > 0 &&
      barOrientations.every(value => value === BAR_ORIENTATIONS.horizontal))
  ) {
    return Object.freeze({ horizontal: false, vertical: {} });
  }
  return Object.freeze({ horizontal: {}, vertical: false });
}
