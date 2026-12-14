import { isPendingMeasuredRadiusConsumer } from "../policies/arc.js";
import { deriveMeasuredArcValues, deriveProportionalArcRadiusValues } from "../../../grammar/arcs.js";
import { deriveBarAggregates } from "../../../grammar/bars/aggregate.js";
import {
  BAR_GRAINS,
  resolveBarChannels,
  resolveBarGrain
} from "../../../grammar/bars/policy.js";
import {
  deriveLineSeries,
  resolveLineBins
} from "../../../grammar/lineSeries.js";
import { derivePathSeriesFieldValues } from "../../../grammar/pathSeries.js";
import { isAggregate } from "../../../grammar/aggregate.js";
import {
  resolveRectConsumerValues
} from "../../rect.js";
import { findScale } from "./common.js";

function lineDerivationOptions(program, consumer, dataset) {
  const x = consumer.layer.encoding?.x;
  if (x?.bin === undefined) return { scales: program.semanticSpec.scales };
  const bins = resolveLineBins(
    dataset.values,
    consumer.layer,
    findScale(program, x.scale)
  );
  return { xBinBoundaries: bins.boundaries, scales: program.semanticSpec.scales };
}

// The rows a categorical channel of an aggregated bar or line reads: those of
// the final groups the mark draws. A group whose statistic is undefined is
// drawn nowhere, so a series that is undefined throughout has no legend entry
// and no offset slot, exactly as its position has no place on the axis.
// Returns the dataset itself when every group is drawn.
export function drawnGroupDataset(program, consumer, dataset) {
  const { layer } = consumer;
  const encoding = layer.encoding ?? {};
  let indices;
  if (layer.mark?.type === "bar" && resolveBarGrain(layer) === BAR_GRAINS.aggregate) {
    indices = deriveBarAggregates(dataset.values, layer).values.flatMap(value => value.sourceIndices);
  } else if (layer.mark?.type === "line" && layer.conditionals === undefined && encoding.parallel === undefined &&
    encoding.x !== undefined && encoding.y !== undefined &&
    (isAggregate(encoding.y.aggregate) || isAggregate(encoding.x.aggregate))) {
    indices = deriveLineSeries(dataset.values, layer, { ...lineDerivationOptions(program, consumer, dataset), lineage: true })
      .series.flatMap(series => series.sourceIndices);
  } else return dataset;
  if (indices.length >= dataset.values.length) return dataset;
  const drawn = [...new Set(indices)].sort((left, right) => left - right);
  return { ...dataset, values: drawn.map(index => dataset.values[index]),
    ...(dataset.rowKeys === undefined ? {} : { rowKeys: drawn.map(index => dataset.rowKeys[index]) }) };
}

export function resolveMarkFamilyConsumerValues(program, consumer, dataset) {
  if (consumer.layer.mark?.type === "arc" && consumer.channel === "radius") {
    let derive;
    if (findScale(program, consumer.encoding.scale).radialMapping !== undefined) derive = deriveMeasuredArcValues;
    else if (consumer.layer.encoding?.theta?.fieldType === "quantitative" ||
      consumer.layer.encoding?.theta?.aggregate !== undefined || consumer.encoding.aggregate !== undefined) {
      derive = deriveProportionalArcRadiusValues;
    }
    if (derive !== undefined) return { matched: true, values: isPendingMeasuredRadiusConsumer(consumer)
      ? [] : derive(dataset.values, consumer.layer).map(item => item.radius) };
  }

  if (consumer.layer.mark?.type === "rect") {
    return {
      matched: true,
      values: resolveRectConsumerValues(
        consumer.layer,
        dataset,
        consumer.channel
      )
    };
  }
  const { layer, channel } = consumer;
  if (resolveBarGrain(layer) === BAR_GRAINS.centered &&
      channel === resolveBarChannels(layer).measure && layer.encoding[`${channel}2`] === undefined) {
    return { matched: true, values: [0, ...dataset.values.map(row => row[consumer.encoding.field])] };
  }
  const encoding = layer.encoding ?? {};
  const appearance = ["stroke", "strokeWidth", "opacity"].includes(channel);
  if (
    layer.mark?.type === "line" &&
    ((["x", "y"].includes(channel) && encoding.x !== undefined &&
      (isAggregate(encoding.y?.aggregate) || isAggregate(encoding.x?.aggregate)) &&
      !(channel === "x" &&
        encoding.x?.bin !== undefined)) ||
      appearance) &&
    encoding.parallel === undefined &&
    ((encoding.x !== undefined && encoding.y !== undefined) ||
      (encoding.theta !== undefined && encoding.radius !== undefined))
  ) {
    const derived = deriveLineSeries(
      dataset.values,
      layer,
      lineDerivationOptions(program, consumer, dataset)
    );
    return {
      matched: true,
      values: appearance
        ? derivePathSeriesFieldValues(
            dataset.values,
            derived.series,
            consumer.encoding.field,
            channel,
            consumer.encoding
          )
        : channel === "x" ? derived.xValues : derived.yValues
    };
  }
  if (resolveBarGrain(consumer.layer) === BAR_GRAINS.aggregate && ["x", "y", "color"].includes(consumer.channel)) {
    const derived = deriveBarAggregates(dataset.values, consumer.layer);
    if (consumer.channel === "color") {
      return {
        matched: true,
        values: derived.values.map(value => value.color)
      };
    }
    return {
      matched: true,
      values: consumer.channel === "x" ? derived.xValues : derived.yValues
    };
  }
  return { matched: false };
}
