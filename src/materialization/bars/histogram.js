import { canonicalJSON } from "../../core/contentDigest.js";
import { aggregateRows, undefinedStatistic } from "../../grammar/aggregate.js";
import { resolveBarCellOpacities } from "./resolve.js";
import { readSeriesIdentity } from "../../grammar/pathSeries.js";
import {
  findHistogramBinIndex,
  resolveHistogramBins
} from "../../grammar/histogram.js";
import {
  mapContinuousScaleValues,
  mapOrdinalValues,
  readNominalField,
  readQuantitativeField,
  readScaleField
} from "../../grammar/scales/index.js";
import { mapScaleConsumerValues } from "../scales/map.js";
import { resolveBarColorLayout } from "../../grammar/bars/policy.js";
import { layoutSeriesPartition } from "../../grammar/seriesLayout.js";
import {
  DEFAULT_BAR_FILL,
  resolveBarAppearance
} from "./resolve.js";
import {
  readStatisticalWeights,
  sumEntryWeights,
  summarizeStatisticalWeights,
  validateWeightedNumericFields
} from "../../grammar/weightedStatistics.js";
import { binnedPositionChannel, crossPositionChannel } from "../../grammar/binnedPosition.js";

/**
 * The two positions of a histogram bar: the channel it is binned along (x for
 * vertical bars, y for horizontal ones) and the channel that measures each bin.
 */
export function histogramChannels(layer) {
  const bin = binnedPositionChannel(layer);
  if (bin === undefined) throw new Error(`Histogram mark "${layer.id}" requires a binned x or y position.`);
  const measure = crossPositionChannel(bin);
  return { bin, measure, binEncoding: layer.encoding[bin], measureEncoding: layer.encoding[measure] };
}

export function resolveHistogramInput(dataset, binEncoding, measureEncoding) {
  const allValues = readQuantitativeField(dataset.values, binEncoding.field);
  if (binEncoding.weight === undefined) {
    return {
      rows: dataset.values,
      values: allValues,
      entries: dataset.values.map((row, index) => ({ row, index })),
      mass(entries) {
        if (measureEncoding?.aggregate !== undefined && measureEncoding.aggregate !== "count") {
          // Empty/insufficient samples have no visible segment, just like zero
          // count bins. Use the same native aggregate owner as category bars.
          return aggregateRows(entries.map(entry => entry.row), measureEncoding.field, measureEncoding.aggregate) ?? 0;
        }
        return entries.length;
      },
      // Whether a cell that has rows has no statistic: it draws no segment.
      undefinedFor(entries) {
        return entries.length > 0 && measureEncoding?.aggregate !== undefined && measureEncoding.aggregate !== "count" &&
          aggregateRows(entries.map(entry => entry.row), measureEncoding.field, measureEncoding.aggregate) === undefined;
      }
    };
  }
  const weights = readStatisticalWeights(
    dataset.values,
    binEncoding.weight,
    "Histogram"
  );
  validateWeightedNumericFields(weights.entries, [binEncoding.field], "Histogram");
  const summary = summarizeStatisticalWeights(
    weights.entries,
    weights.definition.kind,
    "Histogram data"
  );
  return {
    rows: summary.positive.map(entry => entry.row),
    values: summary.positive.map(entry => entry.row[binEncoding.field]),
    entries: summary.positive,
    mass(entries) {
      return sumEntryWeights(entries, summary, "Histogram bin mass");
    }
  };
}

/** The bins of a histogram layer's binned position, resolved against its semantic scale. */
export function resolveLayerHistogramBins(values, binEncoding, binScale) {
  return resolveHistogramBins({ values, bin: binEncoding.bin, domain: binScale.domain,
    nice: binScale.nice ?? true, zero: binScale.zero ?? false });
}

// `binScale`: the semantic scale of the binned position.
export function deriveHistogramCells({ dataset, layer, binScale, resolvedScales = {}, colorDomain }) {
  const { binEncoding, measureEncoding } = histogramChannels(layer);
  const input = resolveHistogramInput(dataset, binEncoding, measureEncoding);
  const { rows, values: binValues, entries } = input;
  const bins = resolveLayerHistogramBins(binValues, binEncoding, binScale);
  const colorEncoding = layer.encoding?.color;
  const identity = layer.encoding?.group === undefined ? undefined : readSeriesIdentity(rows, layer);
  const colors = colorEncoding === undefined ? undefined : readNominalField(rows, colorEncoding.field);
  const domain = identity?.domain ?? (colorEncoding === undefined ? [undefined]
    : colorDomain ?? resolvedScales[colorEncoding.scale]?.domain);
  if (domain === undefined) throw new Error(`Bar mark "${layer.id}" requires a resolved color scale.`);
  const keys = identity?.values ?? colors ?? rows.map(() => undefined);
  const categoryIndices = new Map(domain.map((value, index) => [value, index]));
  const partitions = bins.boundaries.slice(0, -1).map(() => domain.map(() => []));
  binValues.forEach((value, index) => {
    const bin = findHistogramBinIndex(value, bins.boundaries), category = categoryIndices.get(keys[index]);
    if (bin !== -1 && category !== undefined) partitions[bin][category].push(entries[index]);
  });
  // Bins whose statistic is undefined draw nothing; when that is every bin
  // that has rows, the mark has nothing to draw and says which statistic.
  const filled = partitions.flat().filter(cell => cell.length > 0);
  if (input.undefinedFor !== undefined && filled.length > 0 && filled.every(cell => input.undefinedFor(cell))) {
    throw undefinedStatistic({ subject: `Bar mark "${layer.id}" has no complete aggregate values.`,
      statistic: measureEncoding.aggregate, field: measureEncoding.field, groups: filled.length });
  }
  return partitions.flatMap((cells, bin) => cells.map((cell, category) => {
    const members = cell.map(entry => entry.row);
    let colorValue;
    if (colorEncoding !== undefined) {
      const values = readNominalField(members, colorEncoding.field);
      if (new Set(values).size > 1) throw new Error("Histogram color requires one value within each bin/series cell.");
      colorValue = identity === undefined ? domain[category] : values[0];
    }
    return { bin, start: bins.boundaries[bin], end: bins.boundaries[bin + 1], category, categoryCount: domain.length,
      mass: input.mass(cell), members, sourceIndices: cell.map(entry => entry.index),
      ...(identity === undefined ? {} : { series: domain[category] }),
      ...(colorEncoding === undefined ? {} : { colorValue }) };
  }));
}

export function deriveHistogramSegmentsFromCells(cells, layer, resolvedScales, { mapColor = true } = {}) {
  const layout = resolveBarColorLayout(layer), bins = new Map();
  for (const cell of cells) {
    if (!bins.has(cell.bin)) bins.set(cell.bin, []);
    bins.get(cell.bin).push(cell);
  }
  return [...bins.values()].flatMap(partition => layoutSeriesPartition(partition.map(cell => cell.mass), layout).map(segment => {
    const cell = partition[segment.index], colorEncoding = layer.encoding?.color;
    const scale = resolvedScales[colorEncoding?.scale];
    const color = colorEncoding === undefined || !mapColor ? undefined : mapOrdinalValues([cell.colorValue], scale.domain, scale.range)[0];
    const { mass: _mass, sourceIndices: _sourceIndices, ...result } = cell;
    return { ...result, stackStart: segment.start, stackEnd: segment.end, ...(color === undefined ? {} : { color }) };
  }));
}

export function deriveHistogramSegments(options) {
  return deriveHistogramSegmentsFromCells(deriveHistogramCells(options), options.layer, options.resolvedScales);
}

export function deriveHistogramRectangles(required, resolved) {
  const channels = histogramChannels(required.layer);
  const segments = required.conditional?.segments ?? deriveHistogramSegments({
    dataset: required.dataset,
    layer: required.layer,
    binScale: required[`${channels.bin}Scale`],
    resolvedScales: resolved.resolvedScales
  });
  const opacities = resolveBarCellOpacities(resolved, required.layer, segments.map(segment => segment.members));
  const existing = resolved.graphicSpec.objects[required.layer.id].items;
  const layout = resolveBarColorLayout(required.layer);
  const config = resolved.markConfigs[required.layer.id] ?? {};
  const appearance = config.barAppearance ?? {};
  const stroke = required.layer.encoding?.stroke;
  const strokeValues = stroke === undefined ? undefined : segments.map(segment => {
    const values = readScaleField(
      segment.members,
      stroke.field,
      stroke.fieldType,
      { temporalUnit: stroke.temporalUnit }
    );
    if (new Set(values).size !== 1) {
      throw new Error("Histogram stroke requires one value within each bin/series cell.");
    }
    return values[0];
  });
  const strokes = strokeValues === undefined ? undefined : mapScaleConsumerValues(
    strokeValues,
    resolved.resolvedScales[stroke.scale],
    "stroke"
  );

  return segments.map((segment, index) => {
    const selected = required.conditional?.bindings.get(canonicalJSON([segment.bin, segment.category]));
    const binScale = resolved.resolvedScales[selected?.[channels.bin].binding.scale ?? channels.binEncoding.scale];
    const measureScale = resolved.resolvedScales[selected?.[channels.measure].binding.scale ??
      channels.measureEncoding.scale];
    const [bin1, bin2] = mapContinuousScaleValues(
      [segment.start, segment.end],
      binScale
    );
    const [mass1, mass2] = mapContinuousScaleValues(
      [segment.stackStart, segment.stackEnd],
      measureScale
    );
    // A bin spans its extent along the binned position; a grouped series
    // takes its share of that extent. The mass spans the other position.
    const binStart = Math.min(bin1, bin2);
    const binExtent = Math.abs(bin2 - bin1);
    const groupedExtent = layout === "group"
      ? binExtent / segment.categoryCount
      : binExtent;
    const along = {
      start: layout === "group" ? binStart + groupedExtent * segment.category : binStart,
      extent: groupedExtent
    };
    const across = { start: Math.min(mass1, mass2), extent: Math.abs(mass2 - mass1) };
    const [horizontal, vertical] = channels.bin === "x" ? [along, across] : [across, along];
    return {
      x: horizontal.start,
      y: vertical.start,
      width: horizontal.extent,
      height: vertical.extent,
      fill:
        segment.color ??
        appearance.fill ??
        config.fill ??
        existing[index]?.properties.fill ??
        DEFAULT_BAR_FILL,
      ...resolveBarAppearance(config, existing[index]?.properties),
      ...(strokes === undefined ? {} : { stroke: strokes[index] }),
      ...(opacities === undefined ? {} : { opacity: opacities[index] })
    };
  });
}
