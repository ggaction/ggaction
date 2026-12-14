import { resolveRowEncodingValues, resolveRowPositionValues } from "../rowEncoding.js";
import { hasPositionBinding } from "../../core/encodingBindings.js";
import { resolveBarCellOpacities } from "./resolve.js";
import {
  mapContinuousScaleValues,
  mapOrdinalValues,
  readScaleField
} from "../../grammar/scales/index.js";
import { mapScaleConsumerValues } from "../scales/map.js";
import { resolveBarWidth } from "../../grammar/bars/geometry.js";
import { BAR_GRAINS, resolveBarChannels, resolveBarGrain } from "../../grammar/bars/policy.js";
import {
  DEFAULT_BAR_FILL,
  DEFAULT_BAR_STROKE,
  resolveBarAppearance
} from "./resolve.js";

export function deriveRangedRectangles(required, program, width, resolvers) {
  const { layer, dataset } = required;
  if (width?.interval !== undefined) throw new Error("Bar interval width requires ungrouped aggregate temporal categories.");
  const centered = resolveBarGrain(layer) === BAR_GRAINS.centered;
  const vertical = centered ? resolveBarChannels(layer).orientation === "vertical" : layer.encoding?.y2 !== undefined;
  const categoryChannel = vertical ? "x" : "y";
  const measureChannel = vertical ? "y" : "x";
  const secondaryChannel = `${measureChannel}2`;
  const category = layer.encoding[categoryChannel];
  const primary = layer.encoding[measureChannel];
  const secondary = layer.encoding[secondaryChannel];
  const storedLayer = required.storedLayer ?? layer;
  const categoryValues = resolveRowEncodingValues(program, storedLayer, dataset, categoryChannel, resolvers, { includeScale: true });
  // A series laid out in groups stands each bar in its own slot of the
  // category band, as grouped aggregate bars do: the offset scale places the
  // slot and its bandwidth is the width the bar's band fraction is taken of.
  const offsetChannel = `${categoryChannel}Offset`;
  const offsets = !centered && hasPositionBinding(storedLayer, offsetChannel)
    ? resolveRowEncodingValues(program, storedLayer, dataset, offsetChannel, resolvers, { includeScale: true })
    : undefined;
  const centers = offsets === undefined ? categoryValues.map(value => value.value)
    : resolveRowPositionValues(program, storedLayer, dataset, categoryChannel, resolvers);
  const firstValues = resolveRowEncodingValues(program, storedLayer, dataset, measureChannel, resolvers, { includeScale: true });
  const first = firstValues.map(value => value.value);
  const second = secondary === undefined ? firstValues.map(value => mapContinuousScaleValues([0], value.scale)[0])
    : resolveRowEncodingValues(program, storedLayer, dataset, secondaryChannel, resolvers);
  if (centered && width?.band !== undefined) throw new Error("Numeric-center bars require pixel width.");
  const bands = categoryValues.map((value, index) => resolveBarWidth(centered ? width ?? { pixels: 5 } : width,
    offsets === undefined ? Math.abs(value.scale.bandwidth ?? value.scale.step) : Math.abs(offsets[index].scale.bandwidth)));
  const config = program.markConfigs[layer.id] ?? {};
  const appearance = config.barAppearance ?? {};
  const color = layer.encoding?.color;
  const fills = color === undefined
    ? dataset.values.map(() => appearance.fill ?? config.fill ?? DEFAULT_BAR_FILL)
    : mapOrdinalValues(dataset.values.map(row => row[color.field]), program.resolvedScales[color.scale].domain, program.resolvedScales[color.scale].range);
  const appearanceConfig = color === undefined
    ? config
    : { ...config, stroke: undefined };
  const stroke = layer.encoding?.stroke;
  const strokes = stroke === undefined ? undefined : mapScaleConsumerValues(
    readScaleField(dataset.values, stroke.field, stroke.fieldType, {
      temporalUnit: stroke.temporalUnit
    }),
    program.resolvedScales[stroke.scale],
    "stroke"
  );
  const opacities = resolveBarCellOpacities(program, layer, dataset.values.map(row => [row]));
  return dataset.values.map((_, index) => vertical ? {
    x: centers[index] - bands[index] / 2, y: Math.min(first[index], second[index]), width: bands[index],
    height: Math.abs(second[index] - first[index]), fill: fills[index],
    ...resolveBarAppearance(
      appearanceConfig,
      undefined,
      color === undefined ? DEFAULT_BAR_STROKE : fills[index],
      1
    ),
    ...(strokes === undefined ? {} : { stroke: strokes[index] }),
    ...(opacities === undefined ? {} : { opacity: opacities[index] })
  } : {
    x: Math.min(first[index], second[index]), y: centers[index] - bands[index] / 2,
    width: Math.abs(second[index] - first[index]), height: bands[index], fill: fills[index],
    ...resolveBarAppearance(
      appearanceConfig,
      undefined,
      color === undefined ? DEFAULT_BAR_STROKE : fills[index],
      1
    ),
    ...(strokes === undefined ? {} : { stroke: strokes[index] }),
    ...(opacities === undefined ? {} : { opacity: opacities[index] })
  });
}
