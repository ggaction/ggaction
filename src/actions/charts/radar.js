import { listedOrder } from "../../grammar/categoryOrder.js";
import { action } from "../../core/action.js";
import { plotKindEditor } from "./plots.js";
import { plotRecord } from "./plotRecord.js";
import { annotateError, exactlyOneOf } from "../../core/diagnostics.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateNonEmptyString, validateOptionObject } from
  "../../core/validation.js";
import { normalizeGroupFields } from "../../grammar/pathSeries.js";
import { readNominalField, readQuantitativeField } from
  "../../grammar/scales/fields.js";
import { findDataset } from "../../selectors/datasets.js";
import { resolveEligibleLayer } from "../../selectors/layers.js";
import {
  normalizeAppearance,
  normalizeEncoding,
  normalizeFieldEncoding,
  normalizeGuides,
  normalizeStrokeDashEncoding,
  omitUndefinedOptions,
  resolveFacadeData,
  resolveFacadeId,
  summarizeMeasure,
  undefinedGroupsOfSummary,
  validateFacadeOptions
} from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "category", "value", "wide", "groupBy",
  "order", "color", "strokeDash", "line", "guides"
]);
const CATEGORY_OPTIONS = Object.freeze(["field", "fieldType", "scale"]);
const VALUE_OPTIONS = Object.freeze(["field", "fieldType", "scale"]);
const CATEGORY_SCALE_OPTIONS = Object.freeze([
  "id", "type", "domain", "range", "reverse", "paddingInner", "paddingOuter",
  "padding", "align"
]);
const WIDE_OPTIONS = Object.freeze(["fields", "as", "summary", "normalize"]);
const WIDE_AS_OPTIONS = Object.freeze(["key", "value"]);
const LINE_OPTIONS = Object.freeze([
  "strokeWidth", "curve", "stroke", "opacity", "closed",
  ...STROKE_STYLE_PROPERTIES
]);

function normalizeCategory(value, operation) {
  const category = normalizeFieldEncoding(value, `${operation} category`);
  validateOptionObject(category, CATEGORY_OPTIONS, `${operation} category`);
  validateNonEmptyString(category.field, `${operation} category field`);
  const fieldType = category.fieldType ?? "nominal";
  if (!["nominal", "ordinal"].includes(fieldType)) {
    throw new TypeError(`${operation} category must be nominal or ordinal.`);
  }
  if (category.scale !== undefined) {
    validateOptionObject(
      category.scale,
      CATEGORY_SCALE_OPTIONS,
      `${operation} category.scale`
    );
    if (
      category.scale.type !== undefined &&
      !["band", "point"].includes(category.scale.type)
    ) {
      throw new TypeError(`${operation} category.scale.type must be band or point.`);
    }
  }
  return {
    ...omitUndefinedOptions(category),
    fieldType,
    ...(category.scale === undefined
      ? {}
      : { scale: omitUndefinedOptions(category.scale) })
  };
}

function normalizeValue(value, operation) {
  const result = normalizeFieldEncoding(value, `${operation} value`);
  validateOptionObject(result, VALUE_OPTIONS, `${operation} value`);
  validateNonEmptyString(result.field, `${operation} value field`);
  if (result.fieldType !== undefined && result.fieldType !== "quantitative") {
    throw new TypeError(`${operation} value must be quantitative.`);
  }
  return { ...omitUndefinedOptions(result), fieldType: "quantitative" };
}

// A radar profile needs two dimensions to have a shape. Creation and revision
// accept the same set, so a plot one of them produced can be made by the other.
const MINIMUM_DIMENSIONS = 2;
const RADAR_SUMMARIES = Object.freeze([false, "mean", "median"]);

function normalizeWide(value, id, operation, use = operation) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${operation} wide must be a plain object.`);
  }
  validateOptionObject(value, WIDE_OPTIONS, `${operation} wide`);
  if (!Array.isArray(value.fields) || value.fields.length < MINIMUM_DIMENSIONS) {
    throw new Error(`${operation} wide.fields must contain at least two fields.`);
  }
  const fields = [...value.fields];
  for (const field of fields) validateNonEmptyString(field, `${operation} wide field`);
  if (new Set(fields).size !== fields.length) {
    throw new Error(`${operation} wide.fields must be unique.`);
  }
  const aliases = value.as === undefined ? {} : value.as;
  if (!isPlainObject(aliases)) {
    throw new TypeError(`${operation} wide.as must be a plain object.`);
  }
  validateOptionObject(aliases, WIDE_AS_OPTIONS, `${operation} wide.as`);
  const key = aliases.key ?? `${id}Dimension`;
  const foldedValue = aliases.value ?? `${id}Value`;
  validateNonEmptyString(key, `${operation} wide.as.key`);
  validateNonEmptyString(foldedValue, `${operation} wide.as.value`);
  if (key === foldedValue || fields.includes(key) || fields.includes(foldedValue)) {
    throw new Error(`${operation} wide aliases must be distinct from selected fields.`);
  }
  const summary = value.summary ?? false;
  const normalize = value.normalize ?? false;
  if (!RADAR_SUMMARIES.includes(summary)) {
    throw annotateError(new TypeError(`${operation} wide.summary must be false, mean, or median. Name one in ${use}.`),
      { code: "invalid-value", reason: "statistic-unsupported", optionPath: "wide.summary", candidates: RADAR_SUMMARIES, use });
  }
  if (![false, "minmax"].includes(normalize)) {
    throw new TypeError(`${operation} wide.normalize must be false or minmax.`);
  }
  return { fields, as: { key, value: foldedValue }, summary, normalize };
}

function orderedCategories(rows, field, requested, operation) {
  const observed = [...new Set(readNominalField(rows, field))];
  requested = listedOrder(requested, observed);
  if (!Array.isArray(requested) && requested !== undefined) {
    throw new TypeError(`${operation} order must be a list of categories, "ascending" or "descending".`);
  }
  const order = requested === undefined ? observed : [...requested];
  if (order.length < MINIMUM_DIMENSIONS || new Set(order).size !== order.length) {
    throw new Error(`${operation} order must contain at least two distinct categories.`);
  }
  const observedSet = new Set(observed);
  if (
    order.length !== observed.length ||
    order.some(value => !observedSet.has(value))
  ) {
    throw new Error(`${operation} order must contain every category exactly once.`);
  }
  return order;
}

function seriesKey(row, fields) {
  return JSON.stringify(fields.map(field => row[field]));
}

function radarSeriesFields(groupBy, color, strokeDash, operation) {
  if (groupBy.length > 0) return groupBy;
  const colorField = color?.field;
  const dashField = strokeDash?.field;
  if (
    colorField !== undefined && dashField !== undefined &&
    colorField !== dashField
  ) {
    throw new Error(
      `${operation} color and strokeDash fields must match unless groupBy defines the series.`
    );
  }
  const field = colorField ?? dashField;
  return field === undefined ? [] : [field];
}

function validateRadarRows(rows, { category, value, groupBy, order }, operation) {
  readQuantitativeField(rows, value);
  for (const field of groupBy) readNominalField(rows, field);
  const expected = new Set(order);
  const series = new Map();
  for (const row of rows) {
    const key = seriesKey(row, groupBy);
    const categories = series.get(key) ?? new Set();
    const current = row[category];
    if (!expected.has(current)) {
      throw new Error(`${operation} found a category outside order.`);
    }
    if (categories.has(current)) {
      throw annotateError(new Error(`${operation} requires one row per series and category, and "${current}" has several. ` +
        `Name a summary that makes them one (aggregate), or a series that tells them apart (groupBy).`),
      { code: "invalid-value", reason: "summary-required", optionPath: "aggregate", candidates: ["mean", "median", "sum", "min", "max"] });
    }
    categories.add(current);
    series.set(key, categories);
  }
  if (series.size === 0) throw new Error(`${operation} requires radar rows.`);
  for (const categories of series.values()) {
    if (
      categories.size !== order.length ||
      order.some(value => !categories.has(value))
    ) {
      throw annotateError(new Error(`${operation} requires every category in every series.`),
        { code: "invalid-value", reason: "series-incomplete" });
    }
  }
}

function scaleWithOrder(category, order, operation) {
  const scale = category.scale ?? {};
  if (
    scale.domain !== undefined && scale.domain !== "auto" &&
    (!Array.isArray(scale.domain) ||
      scale.domain.length !== order.length ||
      scale.domain.some((value, index) => value !== order[index]))
  ) {
    throw new Error(`${operation} category.scale.domain conflicts with order.`);
  }
  return { ...category, scale: { ...scale, domain: order } };
}

// Keep summaries and normalization in the public data grammar. Original values
// remain available, and each derived dataset has ordinary trace/provenance.
function prepareWideData(program, { source, wide, groupBy, color, strokeDash, data, operation }) {
  let next = program, input = source;
  const ownedData = [];
  if (wide.summary) {
    input = `${data}Summary`;
    const groups = [...new Set([...groupBy, color?.field, strokeDash?.field].filter(Boolean))];
    next = next.createSummaryData({ id: input, source,
      ...(groups.length ? { groupBy: groups } : {}),
      aggregates: wide.fields.filter(field => !groups.includes(field)).map(field => ({ op: wide.summary, field, as: field })), missing: "error" });
    ownedData.push(input);
  }
  const folded = wide.normalize ? `${data}Fold` : data;
  next = next.createFoldData({ id: folded, source: input, fields: wide.fields, as: wide.as });
  ownedData.push(folded);
  const value = wide.normalize ? `${wide.as.value}Normalized` : wide.as.value;
  if (wide.normalize) {
    next = next.createNormalizedData({ id: data, source: folded, field: wide.as.value,
      as: value, groupBy: wide.as.key, method: "minmax", zeroDenominator: "zero" });
    ownedData.push(data);
  }
  validateRadarRows(findDataset(next, data).values, { category: wide.as.key,
    value, groupBy, order: wide.fields }, operation);
  return { next, data, value, ownedData };
}

export const createRadarPlot = /* @__PURE__ */ action(
  {
    op: "createRadarPlot",
    description: "Create a closed Radar plot from long rows or an explicit wide fold."
  },
  function (args = {}) {
    const operation = "createRadarPlot";
    validateFacadeOptions(args, OPTIONS, operation);
    const hasWide = args.wide !== undefined;
    const hasCategory = args.category !== undefined;
    const hasValue = args.value !== undefined;
    if (
      (hasWide && (hasCategory || hasValue)) ||
      (!hasWide && (!hasCategory || !hasValue))
    ) {
      throw exactlyOneOf(`${operation} requires category and value, or wide, but not both.`, hasWide ? ["wide"] : ["category", "value", "wide"]);
    }
    const longForm = !hasWide;
    const id = resolveFacadeId(this, args.id, {
      defaultId: "radarPlot",
      operation
    });
    const source = resolveFacadeData(this, args.data, operation);
    const sourceRows = findDataset(this, source).values;
    const groupBy = args.groupBy === undefined
      ? []
      : normalizeGroupFields(args.groupBy);
    const color = normalizeEncoding(args.color, `${operation} color`);
    const strokeDash = normalizeStrokeDashEncoding(
      args.strokeDash,
      `${operation} strokeDash`
    );
    const seriesFields = radarSeriesFields(
      groupBy,
      color,
      strokeDash,
      operation
    );
    const line = normalizeAppearance(args.line, LINE_OPTIONS, `${operation} line`);
    if (line.closed === false) {
      throw new Error(`${operation} requires a closed line.`);
    }
    const guides = normalizeGuides(args.guides, operation);

    let next = this;
    let data = source;
    let category;
    let radarValue;
    let order;
    let radarPlot;
    if (longForm) {
      category = normalizeCategory(args.category, operation);
      // A summarized value is drawn from its rows summarized per category and series.
      const summarized = summarizeMeasure(this, { id, data: source, operation,
        measure: isPlainObject(args.value) ? args.value : undefined, groupBy: [category.field, ...seriesFields] });
      if (summarized !== undefined) {
        try {
          return summarized.program.createRadarPlot({ ...args, id, data: summarized.data, value: summarized.measure });
        } catch (error) {
          // A series is short of a category because its statistic is undefined there.
          throw undefinedGroupsOfSummary(summarized.program, summarized.data, error) ?? error;
        }
      }
      radarValue = normalizeValue(args.value, operation);
      order = orderedCategories(sourceRows, category.field, args.order, operation);
      validateRadarRows(sourceRows, {
        category: category.field,
        value: radarValue.field,
        groupBy: seriesFields,
        order
      }, operation);
    } else {
      const wide = normalizeWide(args.wide, id, operation, this.actionStack.length > 1 ? "editPlot" : operation);
      if (sourceRows.length > 1 && groupBy.length === 0 && !wide.summary) {
        throw new Error(`${operation} wide rows require groupBy as series identity.`);
      }
      for (const field of wide.fields) readQuantitativeField(sourceRows, field);
      for (const field of groupBy) readNominalField(sourceRows, field);
      const listed = listedOrder(args.order, wide.fields);
      if (!Array.isArray(listed) && listed !== undefined) {
        throw new TypeError(`${operation} order must be a list of categories, "ascending" or "descending".`);
      }
      order = listed === undefined ? wide.fields : [...listed];
      if (
        order.length !== wide.fields.length ||
        new Set(order).size !== order.length ||
        order.some(field => !wide.fields.includes(field))
      ) {
        throw new Error(
          `${operation} order must contain every wide field exactly once.`
        );
      }
      data = `${id}FoldData`;
      const prepared = prepareWideData(next, { source, wide, groupBy: seriesFields,
        color, strokeDash, data, operation });
      next = prepared.next;
      category = { field: wide.as.key, fieldType: "nominal" };
      radarValue = { field: prepared.value, fieldType: "quantitative",
        ...(wide.normalize ? { scale: { domain: [0, 1], nice: false } } : {}) };
      radarPlot = { source, wide, ownedData: prepared.ownedData };

    }

    category = scaleWithOrder(category, order, operation);
    next = next.createPolarLinePlot({
      id,
      data,
      ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }),
      theta: category,
      radius: radarValue,
      ...(groupBy.length === 0 ? {} : { groupBy }),
      ...(color === undefined ? {} : { color }),
      ...(strokeDash === undefined ? {} : { strokeDash }),
      line: { ...line, closed: true },
      guides
    });
    return next._withMarkConfig(id, {
      ...next.markConfigs[id],
      compositionRole: "radar",
      ...(radarPlot ? { radarPlot } : {})
    });
  }
);

// editRadarPlot is editPlot under the radar's name: the plot is made again
// from its request with the stated options (`wide: { fields }` lists the
// dimensions; the summary and normalization stay as they were unless stated),
// and everything authored on it since comes through the same way whichever
// editor names the change.
export const editRadarPlot = /* @__PURE__ */ plotKindEditor({
  op: "editRadarPlot",
  description: "Revise a Radar plot's dimensions and order while preserving its series and appearance.",
  owner: (program, target) => resolveEligibleLayer(program, {
    target, label: "Radar plot", predicate: layer => program.markConfigs[layer.id]?.compositionRole === "radar"
  }),
  restate: (program, changes, layer) => {
    if (changes.wide !== undefined) {
      validateOptionObject(changes.wide, ["fields", "summary", "normalize"], "editRadarPlot wide");
      // The dimensions as they will be, refused in this editor's words.
      normalizeWide({ ...plotRecord(program, layer.id)?.options.wide, ...changes.wide }, layer.id, "editRadarPlot");
    }
    return changes;
  }
});
