import { annotateError } from "../core/diagnostics.js";
import { cloneAndFreeze } from "../core/immutable.js";
import { readLinePosition, validateLineMissingScope, orderLineGapValues,
  splitLineGapValues } from "./lineMissing.js";
import {
  readNominalField,
  readQuantitativeField,
  readTemporalField
} from "./scales/index.js";
import {
  aggregateRows,
  undefinedStatistic,
  isAggregate,
  validateAggregateFieldType,
  validateAggregateFieldValues
} from "./aggregate.js";
import { stableOrderPathValues } from "./pathOrder.js";
import { finiteMidpoint } from "./numeric.js";
import {
  findHistogramBinIndex,
  resolveHistogramBins
} from "./histogram.js";
import {
  validatePathSeriesAppearance,
  pathSeriesKey as groupKey
} from "./pathSeries.js";

// An aggregate line groups exact observed positions unless binning is explicit.
// Numeric positions keep their numeric order; they are not converted to bands.
export function isAggregateLinePosition(encoding) {
  return ["quantitative", "temporal", "nominal", "ordinal"].includes(encoding?.fieldType);
}

function requireLineEncoding(layer) {
  if (layer?.mark?.type !== "line") {
    throw new Error("Line series derivation requires a semantic line mark.");
  }

  const x = layer.encoding?.x;
  const y = layer.encoding?.y;

  if (x === undefined) {
    throw new Error(`Line mark "${layer.id}" requires an x encoding.`);
  }
  if (x.aggregate !== undefined) {
    throw new Error("A Line requires one independent position; both axes cannot aggregate.");
  }

  const binnedAggregate =
    x?.fieldType === "quantitative" &&
    x.bin !== undefined &&
    isAggregate(y?.aggregate);
  const aggregateMode = isAggregateLinePosition(x) && isAggregate(y?.aggregate);
  const directNumericY =
    ["quantitative", "nominal", "ordinal"].includes(x?.fieldType) &&
    x.bin === undefined &&
    y?.fieldType === "quantitative" &&
    y.aggregate === undefined;
  const directTemporal =
    y?.aggregate === undefined &&
    ((x?.fieldType === "temporal" && y?.fieldType === "quantitative") ||
      (x?.fieldType === "quantitative" && y?.fieldType === "temporal"));
  if (!aggregateMode && !directNumericY && !directTemporal) {
    if (x?.fieldType === "temporal") {
      throw new Error(
        `Line mark "${layer.id}" requires a supported aggregate y encoding.`
      );
    }
    throw new Error(
      `Line mark "${layer.id}" requires an aggregate value at compatible x positions or compatible direct x/y encodings.`
    );
  }
  if (aggregateMode) {
    validateAggregateFieldType(y.aggregate, y.fieldType);
  }
  return {
    x,
    y,
    isAggregate: aggregateMode,
    binnedAggregate,
    directRows: directTemporal || directNumericY,
    directTemporal
  };
}

function groupedSeries(groups, fields, dimensions) {
  const id = groupKey(dimensions);
  let series = groups.get(id);
  if (series === undefined) {
    series = {
      key: Object.fromEntries(
        fields.map((field, index) => [field, dimensions[index]])
      ),
      values: []
    };
    groups.set(id, series);
  }
  return series;
}

function seriesWithSources(key, values, enabled, vertexLineage) {
  return { key, values: values.map(({ sourceIndex, sourceIndices, ...value }) => value),
    ...(enabled ? { sourceIndices: values.flatMap(value => value.sourceIndices ?? [value.sourceIndex]) } : {}),
    ...(vertexLineage ? { vertexSourceIndices: values.map(value => value.sourceIndices ?? [value.sourceIndex]) } : {}) };
}

function freezeCartesianSeries(series, categoryOrder) {
  const observedX = series.flatMap(item => item.values.map(value => value.x));
  const observedSet = new Set(observedX);
  if (categoryOrder !== undefined) {
    const domain = new Set(categoryOrder);
    if (observedX.some(value => !domain.has(value))) {
      throw annotateError(new Error("Line categorical x domain must contain every observed vertex."), {
        code: "invalid-value", reason: "bad-value",
        candidates: [...new Set(observedX.filter(value => !domain.has(value)))].map(String)
      });
    }
  }
  return cloneAndFreeze({
    xValues: categoryOrder === undefined ? observedX : categoryOrder.filter(value => observedSet.has(value)),
    yValues: series.flatMap(item => item.values.map(value => value.y)),
    series
  });
}

export function resolveLineBins(rows, layer, scale = {}) {
  const x = layer?.encoding?.x;
  if (
    layer?.mark?.type !== "line" ||
    x?.fieldType !== "quantitative" ||
    x.bin === undefined
  ) {
    return undefined;
  }
  return resolveHistogramBins({
    values: readQuantitativeField(rows, x.field),
    bin: x.bin,
    domain: scale.domain ?? "auto",
    nice: scale.nice ?? true,
    zero: scale.zero ?? false
  });
}

function deriveCartesianLineSeries(rows, layer, options = {}) {
  const { x, y, isAggregate, binnedAggregate, directRows, directTemporal } =
    requireLineEncoding(layer);
  if (layer.mark.missing === "break") {
    const xValues = readLinePosition(rows, x), yValues = readLinePosition(rows, y);
    const fields = validatePathSeriesAppearance(rows, layer, options.scales);
    const pathOrder = layer.encoding?.pathOrder;
    const orderValues = pathOrder === undefined
      ? directTemporal && y.fieldType === "temporal" ? yValues : xValues
      : readQuantitativeField(rows, pathOrder.field);
    const groups = new Map();
    for (let index = 0; index < rows.length; index += 1) {
      const series = groupedSeries(groups, fields, fields.map(field => rows[index][field]));
      series.values.push({ x: xValues[index], y: yValues[index], sourceIndex: index });
      (series.orderValues ??= []).push(orderValues[index]);
    }
    const series = [...groups.values()].flatMap(item => {
      const ordered = orderLineGapValues(item.values, item.orderValues, pathOrder?.order);
      const segments = splitLineGapValues(ordered);
      return segments.map(values => ({ key: item.key,
        values: values.map(({ sourceIndex: _sourceIndex, ...value }) => value),
        sourceIndices: values.map(value => value.sourceIndex),
        ...(options.vertexLineage ? { vertexSourceIndices: values.map(value => [value.sourceIndex]) } : {}) }));
    });
    return cloneAndFreeze({ xValues: xValues.filter(value => value !== null),
      yValues: yValues.filter(value => value !== null), series });
  }
  if (isAggregate) {
    validateAggregateFieldValues(rows, y.field, y.fieldType);
  }
  const categorical = ["nominal", "ordinal"].includes(x.fieldType);
  const xValues = categorical ? readNominalField(rows, x.field)
    : x.fieldType === "temporal"
    ? readTemporalField(rows, x.field, x.temporalUnit)
    : readQuantitativeField(rows, x.field);
  const yValues = isAggregate
    ? undefined
    : y.fieldType === "temporal"
      ? readTemporalField(rows, y.field, y.temporalUnit)
      : readQuantitativeField(rows, y.field);
  const categoryOrder = categorical ? options.xDomain ?? [...new Set(xValues)] : undefined;
  const ranks = new Map(categoryOrder?.map((value, index) => [value, index]));
  const compareX = categorical
    ? (left, right) => ranks.get(left.x) - ranks.get(right.x)
    : (left, right) => left.x - right.x;
  const seriesFields = validatePathSeriesAppearance(rows, layer, options.scales);
  const binBoundaries = binnedAggregate
    ? options.xBinBoundaries ?? resolveLineBins(rows, layer).boundaries
    : undefined;

  const pathOrder = layer.encoding?.pathOrder;
  if (pathOrder !== undefined) {
    if (isAggregate) {
      throw new Error(
        `Line mark "${layer.id}" cannot combine aggregate y and path order.`
      );
    }
    const orderValues = readQuantitativeField(rows, pathOrder.field);
    const groups = new Map();
    for (let index = 0; index < rows.length; index += 1) {
      const dimensions = seriesFields.map(
        field => rows[index][field]
      );
      const series = groupedSeries(groups, seriesFields, dimensions);
      series.values.push({ x: xValues[index], y: yValues[index], sourceIndex: index });
      series.orderValues ??= [];
      series.orderValues.push(orderValues[index]);
    }
    const series = [...groups.values()].flatMap(item => {
      const values = stableOrderPathValues(
        item.values,
        item.orderValues,
        pathOrder.order
      );
      return [seriesWithSources(item.key, values, options.lineage, options.vertexLineage)];
    });
    if (series.length === 0) {
      throw new Error(
        `Line series on mark "${layer.id}" requires at least two ordered points.`
      );
    }
    return freezeCartesianSeries(series, categoryOrder);
  }

  if (directRows) {
    const groups = new Map();
    for (let index = 0; index < rows.length; index += 1) {
      const dimensions = seriesFields.map(
        field => rows[index][field]
      );
      const series = groupedSeries(groups, seriesFields, dimensions);
      series.values.push({ x: xValues[index], y: yValues[index], sourceIndex: index });
    }
    const orderBy = directTemporal && y.fieldType === "temporal" ? "y" : "x";
    const series = [...groups.values()].flatMap(item => {
      const values = item.values.sort(
        orderBy === "x" ? compareX : (left, right) => left.y - right.y
      );
      return [seriesWithSources(item.key, values, options.lineage, options.vertexLineage)];
    });
    if (series.length === 0) {
      throw new Error(
        `Line series on mark "${layer.id}" requires at least two direct points.`
      );
    }
    return freezeCartesianSeries(series, categoryOrder);
  }
  const aggregateGroups = new Map();

  for (let index = 0; index < rows.length; index += 1) {
    const dimensions = seriesFields.map(
      field => rows[index][field]
    );
    const binIndex = binnedAggregate
      ? findHistogramBinIndex(xValues[index], binBoundaries)
      : undefined;
    if (binIndex === -1) continue;
    const position = binnedAggregate
      ? finiteMidpoint(
          binBoundaries[binIndex],
          binBoundaries[binIndex + 1]
        )
      : xValues[index];
    const key = groupKey([binnedAggregate ? binIndex : position, ...dimensions]);
    const group = aggregateGroups.get(key) ?? {
      x: position,
      dimensions,
      rows: [], indices: []
    };

    group.rows.push(rows[index]);
    group.indices.push(index);
    aggregateGroups.set(key, group);
  }

  if (aggregateGroups.size === 0) {
    throw new Error(`Line mark "${layer.id}" has no values to aggregate.`);
  }

  const seriesGroups = new Map();

  for (const group of aggregateGroups.values()) {
    const value = aggregateRows(group.rows, y.field, y.aggregate);
    if (value === undefined) continue;
    const series = groupedSeries(
      seriesGroups,
      seriesFields,
      group.dimensions
    );

    series.values.push({
      x: group.x,
      y: value, sourceIndices: group.indices
    });
  }

  // A series of one point keeps its identity and draws no segment, however
  // the series were split (the line materializes it as a single M).
  const series = [...seriesGroups.values()].map(item =>
    seriesWithSources(item.key, item.values.sort(compareX), options.lineage, options.vertexLineage));
  if (series.length === 0) {
    throw undefinedStatistic({ subject: `Line series on mark "${layer.id}" requires at least two aggregate points.`,
      statistic: y.aggregate, field: y.field, groups: aggregateGroups.size });
  }
  return freezeCartesianSeries(series, categoryOrder);
}

function requirePolarLineEncoding(layer) {
  if (layer?.mark?.type !== "line") {
    throw new Error("Polar line series derivation requires a semantic line mark.");
  }
  const theta = layer.encoding?.theta;
  const radius = layer.encoding?.radius;
  if (theta === undefined || radius === undefined) {
    throw new Error(
      `Polar line mark "${layer.id}" requires theta and radius encodings.`
    );
  }
  if (!["quantitative", "temporal", "ordinal", "nominal"].includes(
    theta.fieldType
  )) {
    throw new Error(
      `Polar line mark "${layer.id}" has unsupported theta field type.`
    );
  }
  if (radius.fieldType !== "quantitative") {
    throw new Error(
      `Polar line mark "${layer.id}" requires a quantitative radius encoding.`
    );
  }
  return { theta, radius };
}

function readThetaValues(rows, encoding) {
  if (["nominal", "ordinal"].includes(encoding.fieldType)) {
    return readNominalField(rows, encoding.field);
  }
  return encoding.fieldType === "temporal"
    ? readTemporalField(rows, encoding.field, encoding.temporalUnit)
    : readQuantitativeField(rows, encoding.field);
}

function thetaOrder(values, fieldType, domain) {
  if (!["nominal", "ordinal"].includes(fieldType)) return values;
  const order = domain ?? [...new Set(values)];
  const indices = new Map(order.map((value, index) => [value, index]));
  for (const value of values) {
    if (!indices.has(value)) {
      throw new Error(`Polar line theta domain does not contain "${value}".`);
    }
  }
  return values.map(value => indices.get(value));
}

export function derivePolarLineSeries(rows, layer, { thetaDomain, lineage = false, vertexLineage = false } = {}) {
  if (layer.encoding?.pathOrder !== undefined) {
    throw new Error(
      `Polar line mark "${layer.id}" does not support path order.`
    );
  }
  const { theta, radius } = requirePolarLineEncoding(layer);
  const thetaValues = readThetaValues(rows, theta);
  const radiusValues = readQuantitativeField(rows, radius.field);
  const sortValues = thetaOrder(thetaValues, theta.fieldType, thetaDomain);
  const seriesFields = validatePathSeriesAppearance(rows, layer);
  const groups = new Map();

  for (let index = 0; index < rows.length; index += 1) {
    const dimensions = seriesFields.map(
      field => rows[index][field]
    );
    const series = groupedSeries(groups, seriesFields, dimensions);
    series.values.push({
      theta: thetaValues[index],
      radius: radiusValues[index],
      order: sortValues[index],
      sourceIndex: index
    });
  }

  const series = [...groups.values()].flatMap(item => {
    const values = item.values.sort(
      (left, right) => left.order - right.order ||
        left.sourceIndex - right.sourceIndex
    );
    return [{ key: item.key, values, ...(lineage ? { sourceIndices: values.map(value => value.sourceIndex) } : {}),
      ...(vertexLineage ? { vertexSourceIndices: values.map(value => [value.sourceIndex]) } : {}) }];
  });
  if (series.length === 0) throw new Error(`Polar line series on mark "${layer.id}" requires points.`);
  return cloneAndFreeze({
    thetaFieldType: theta.fieldType,
    thetaValues: series.flatMap(item => item.values.map(value => value.theta)),
    radiusValues: series.flatMap(item => item.values.map(value => value.radius)),
    series
  });
}

// A line runs along its categories. Categories on y make it horizontal,
// whether its measure on x is already said or still to come.
export function isHorizontalLine(layer) {
  const x = layer?.encoding?.x;
  return x?.aggregate !== undefined ||
    (x === undefined || x.fieldType === 'quantitative') &&
      ['nominal', 'ordinal'].includes(layer?.encoding?.y?.fieldType);
}

export function deriveLineSeries(rows, layer, options = {}) {
  validateLineMissingScope(layer);
  const polar = layer?.encoding?.theta !== undefined ||
    layer?.encoding?.radius !== undefined;
  if (polar) return derivePolarLineSeries(rows, layer, options);
  if (!isHorizontalLine(layer)) return deriveCartesianLineSeries(rows, layer, options);
  // One derivation owns category ordering, grouping, aggregation and topology
  // for both orientations. Return physical X/Y coordinates to every consumer.
  const swapped = { ...layer, encoding: { ...layer.encoding, x: layer.encoding.y, y: layer.encoding.x } };
  const result = deriveCartesianLineSeries(rows, swapped, { ...options,
    xDomain: options.yDomain, xBinBoundaries: options.yBinBoundaries });
  return cloneAndFreeze({ ...result, xValues: result.yValues, yValues: result.xValues,
    series: result.series.map(series => ({ ...series,
      values: series.values.map(value => ({ ...value, x: value.y, y: value.x })) })) });
}
