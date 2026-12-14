import { aggregateRows } from "./aggregate.js";
import { BAR_GRAINS, resolveBarChannels, resolveBarGrain } from "./bars/policy.js";
import { stableFiniteSum } from "./numeric.js";
import {
  readStatisticalWeights,
  statisticalWeightTotal,
  summarizeStatisticalWeights
} from "./weightedStatistics.js";

const CONTENTS = new Set(["category", "value", "share"]);
const NORMALIZATIONS = new Set(["source", "category"]);

export function validateMarkLabelContent(content) {
  if (!CONTENTS.has(content)) throw new Error(`Unsupported text content "${content}".`);
  return content;
}

export function validateMarkLabelNormalization(normalizeBy) {
  if (!NORMALIZATIONS.has(normalizeBy)) throw new Error(`Unsupported text normalizeBy "${normalizeBy}".`);
  return normalizeBy;
}

// What a label shows when its author names no content: a bar or sector its
// value, a path (line, area, trail) the series it draws, any other mark the
// quantity it is placed by (y when both positions are quantities), and a cell
// placed by two categories the quantity it is shaded by. A path with no series
// shows the quantity at its end, summarized or not. A summarized position of
// any other mark has no single row to read, so it keeps the explicit-field
// requirement.
const PATH_MARKS = Object.freeze(["line", "trail", "area"]);
const SERIES_CHANNELS = Object.freeze(["color", "stroke", "fill", "group", "detail"]);

export function defaultMarkLabelContent(source) {
  const type = source?.mark?.type;
  if (type === "bar" || type === "arc") return { content: "value" };
  const fieldOf = channel => {
    const encoding = source?.encoding?.[channel];
    return typeof encoding?.field === "string" ? encoding : undefined;
  };
  if (PATH_MARKS.includes(type)) {
    // One label per series: a position along the path is not what it stands for.
    const series = SERIES_CHANNELS.map(fieldOf).find(encoding => encoding !== undefined);
    if (series !== undefined) return { field: series.field };
  }
  // A path reads a summarized position where it ends; a row mark has no row to read it from.
  const quantity = encoding => encoding?.fieldType === "quantitative" &&
    (encoding.aggregate === undefined || PATH_MARKS.includes(type));
  const measures = ["y", "x"].map(fieldOf).filter(quantity);
  if (measures.length > 0) return { field: measures[0].field };
  const shade = ["color", "fill", "size"].map(fieldOf).find(quantity);
  return shade === undefined ? { content: "value" } : { field: shade.field };
}

// The axis an area's band is thick along: the one it has both ends of, else
// the category it is centred on (a violin), else y (a density curve).
export function areaBandAxis(source) {
  const encoding = source?.encoding ?? {};
  if (encoding.x2 !== undefined) return "x";
  if (encoding.y2 !== undefined) return "y";
  return ["nominal", "ordinal"].includes(encoding.x?.fieldType) && encoding.y?.fieldType === "quantitative" ? "x" : "y";
}

// Where an inferred label sits so that it does not cover its mark: above a
// point, after the end of a path. Bars and sectors keep the centered default.
export function defaultMarkLabelOffset(source) {
  const type = source?.mark?.type;
  if (type === "line" || type === "trail") return { align: "left", dx: 6 };
  // An area ends where its independent axis does: to the right of a band
  // drawn along x, above one drawn along y.
  if (type === "area") {
    return areaBandAxis(source) === "y" ? { align: "left", dx: 6 } : { align: "center", baseline: "bottom", dy: -6 };
  }
  if (type === "point") return { baseline: "bottom", dy: -6 };
  // A rule is a thin line at its quantity; its label is anchored at the end
  // of the line and continues it: after a level line, under an upright one.
  if (type === "rule") {
    return source.encoding?.y?.fieldType === "quantitative"
      ? { align: "left", baseline: "middle", dx: 4 }
      : { align: "center", baseline: "top", dy: 3 };
  }
  return {};
}

export function normalizeMarkLabelContent(source, { content, normalizeBy }) {
  validateMarkLabelContent(content);
  if (!["bar", "arc"].includes(source?.mark?.type)) {
    throw new Error("Semantic text content requires a Bar or Arc source; use field or value for other marks." +
      (source?.mark?.type === undefined ? "" : ` This ${source.mark.type} mark has no single quantity to show.`));
  }
  if (content !== "share" && normalizeBy !== undefined) {
    throw new Error("Text normalizeBy is only supported with share content.");
  }
  const normalization = content === "share" ? normalizeBy ?? "source" : undefined;
  if (normalization !== undefined) validateMarkLabelNormalization(normalization);
  if (normalization === "category" && source.mark.type !== "bar") {
    throw new Error("Category share normalization requires a Bar source.");
  }
  if (source.mark.type === "bar") {
    const grain = resolveBarGrain(source);
    if (grain === BAR_GRAINS.ranged || grain === BAR_GRAINS.centered &&
        source.encoding[`${resolveBarChannels(source).measure}2`] !== undefined) {
      throw new Error("Ranged Bar text requires an explicit field or value.");
    }
  } else if (content === "category" && source.encoding?.theta?.fieldType === "quantitative") {
    throw new Error("Category text requires categorical Arc theta.");
  }
  return { content, ...(normalization === undefined ? {} : { normalizeBy: normalization }) };
}

function itemValue(source, item) {
  if (source.mark.type === "bar") {
    if (resolveBarGrain(source) === BAR_GRAINS.histogram) {
      const { category: binned, measure: measured } = resolveBarChannels(source);
      const measure = source.encoding[measured];
      if (measure.aggregate !== "count") return aggregateRows(item.members, measure.field, measure.aggregate);
      const weight = source.encoding[binned].weight;
      if (weight === undefined || item.members.length === 0) return item.members.length;
      const weighted = readStatisticalWeights(item.members, weight, "Histogram label");
      return statisticalWeightTotal(
        summarizeStatisticalWeights(
          weighted.entries,
          weighted.definition.kind,
          "Histogram label"
        ),
        "Histogram label value"
      );
    }
    const measure = source.encoding[resolveBarChannels(source).measure];
    if (resolveBarGrain(source) === BAR_GRAINS.centered) return item.channels[`${resolveBarChannels(source).measure}2`];
    return measure.aggregate === "count" ? item.members.length
      : aggregateRows(item.members, measure.field, measure.aggregate);
  }
  if (source.encoding?.radius !== undefined && source.encoding.theta.fieldType !== "quantitative" &&
      source.encoding.theta.aggregate === undefined) return item.channels.radius;
  const theta = source.encoding.theta;
  if (theta.fieldType === "quantitative") return item.channels.theta;
  return theta.aggregate === "count" ? item.members.length
    : aggregateRows(item.members, theta.weight, "sum");
}

function categoryValue(source, item) {
  if (source.mark.type === "bar" && resolveBarGrain(source) === BAR_GRAINS.histogram) {
    // Describe the semantic bin, independently of stacking/reversal and its
    // concrete pixel width. Suppress binary floating-point boundary artifacts.
    const boundary = value => String(Number(value.toPrecision(12)));
    const binned = resolveBarChannels(source).category;
    return `${boundary(item.channels[binned])}–${boundary(item.channels[`${binned}2`])}`;
  }
  return item.channels[source.mark.type === "arc" ? "theta" : resolveBarChannels(source).category];
}

function categoryKey(source, item) {
  const binned = resolveBarChannels(source)?.category;
  return JSON.stringify(resolveBarGrain(source) === BAR_GRAINS.histogram
    ? [item.channels[binned], item.channels[`${binned}2`]]
    : [categoryValue(source, item)]);
}

export function resolveMarkLabelValues(source, items, options, { sources } = {}) {
  if (sources !== undefined && sources.length !== items.length) throw new Error("Source label bindings must match final items.");
  const itemSource = index => sources?.[index] ?? source;
  if (sources !== undefined) sources.forEach(source => normalizeMarkLabelContent(source, options));
  const config = normalizeMarkLabelContent(source, options);
  if (config.content === "category") return items.map((item, index) => categoryValue(itemSource(index), item));
  const values = items.map((item, index) => itemValue(itemSource(index), item));
  if (config.content === "value" || items.length === 0) return values;
  if (values.some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error("Share labels require finite non-negative source values.");
  }
  const groups = new Map();
  items.forEach((item, index) => {
    const key = config.normalizeBy === "source" ? "source" : categoryKey(itemSource(index), item);
    const group = groups.get(key) ?? [];
    group.push(index);
    groups.set(key, group);
  });
  const shares = [];
  for (const indices of groups.values()) {
    const maximum = indices.reduce((max, index) => Math.max(max, values[index]), 0);
    if (maximum === 0) throw new Error("Share label denominator must be positive.");
    // Ratios remain defined even when the unscaled sum would overflow.
    const total = stableFiniteSum(indices.map(index => values[index] / maximum), "Share label denominator");
    for (const index of indices) shares[index] = (values[index] / maximum) / total;
  }
  return shares;
}
