import { currentDataId } from "../../selectors/datasets.js";
import { hasAction } from "../../core/programActions.js";
import { NAMED_DASH_PATTERNS } from "../../grammar/scales/appearance.js";
import { annotateError, getErrorDetails, unavailableField, unresolvedResource } from "../../core/diagnostics.js";
import { resolveOptionalUserId, validateUserId } from "../../core/identifiers.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateNonEmptyString, validateOptionObject } from "../../core/validation.js";
import { findDataset, requireMaterializedDataset } from "../../selectors/datasets.js";
import { isNominalValue } from "../../grammar/scales/fields.js";
import { SCALAR_AGGREGATE_OPERATIONS, SINGLE_VALUE_STATISTICS, undefinedStatistic } from "../../grammar/aggregate.js";
import { deriveSummaryRows } from "../../grammar/summary.js";
import { hasLayer } from "../../selectors/layers.js";
import { authoredDataset, defaultIdHolder } from "../../selectors/markOwners.js";
import { fulfillFacadeGuides } from "../guides/facade.js";

export function validateFacadeOptions(args, supported, operation) {
  return validateOptionObject(args, supported, operation);
}

export function resolveFacadeData(program, requested, operation) {
  if (requested !== undefined) {
    const id = validateUserId(requested, `${operation} dataset id`);
    return requireMaterializedDataset(program, id).id;
  }

  // Data a chart action made for its own marks is not what the author stated
  // last: a request reads the author's dataset it was made from.
  const stated = currentDataId(program);
  const current = program.actionStack.length <= 1 && stated !== undefined ? authoredDataset(program, stated) ?? stated : stated;
  if (current !== undefined && findDataset(program, current) !== undefined) {
    return requireMaterializedDataset(program, current).id;
  }
  const datasets = program.semanticSpec.datasets;
  if (datasets.length === 1) {
    return requireMaterializedDataset(program, datasets[0].id).id;
  }
  throw unresolvedResource(datasets.length > 1 ? `${operation} requires data when multiple datasets are available.`
    : `${operation} requires data or one inferable dataset.`, datasets.map(dataset => dataset.id), { optionPath: "data", make: "createData" });
}

export function resolveFacadeId(program, requested, {
  defaultId,
  operation
}) {
  return resolveOptionalUserId(requested, {
    defaultId,
    label: `${operation} id`,
    operation,
    ambiguous: hasLayer(program, defaultId) ||
      program.graphicSpec.objects[defaultId] !== undefined,
    ...defaultIdHolder(program, defaultId)
  });
}

export function normalizeFieldEncoding(value, label) {
  if (typeof value === "string") return { field: value };
  if (!isPlainObject(value)) {
    throw annotateError(new TypeError(`${label} must be a field string or a plain object.`), { expected: "field name or object" });
  }
  if (Object.hasOwn(value, "target") || Object.hasOwn(value, "coordinate")) {
    throw new Error(
      `${label} target and coordinate are owned by the chart facade.`
    );
  }
  return { ...value };
}

export function normalizeEncoding(value, label) {
  if (value === undefined) return undefined;
  return normalizeFieldEncoding(value, label);
}

export function inferFacadeFieldType(program, data, encoding, label) {
  if (encoding.fieldType !== undefined) return encoding.fieldType;
  if (typeof encoding.field !== "string" || encoding.field.length === 0) {
    throw new TypeError(`${label} field must be a non-empty string.`);
  }
  const dataset = findDataset(program, data);
  const values = dataset.values
    .map(row => row?.[encoding.field])
    .filter(value => value !== undefined && value !== null && value !== "");
  if (values.length === 0) {
    throw unavailableField(`${label} field "${encoding.field}" has no values.`, dataset.values, encoding.field);
  }
  if (values.every(Number.isFinite)) return "quantitative";
  if (values.every(isNominalValue)) return "nominal";
  throw new Error(
    `${label} field "${encoding.field}" requires an explicit fieldType.`
  );
}

export function normalizeStrokeDashEncoding(
  value,
  label = "createLinePlot strokeDash"
) {
  if (value === undefined) return undefined;
  // A string is a dash style when it names one, and a field otherwise, as a
  // facade's colour string is a field.
  if (typeof value === "string" && value.length > 0) {
    return Object.hasOwn(NAMED_DASH_PATTERNS, value) ? { value } : { field: value };
  }
  if (!isPlainObject(value)) {
    throw new TypeError(
      `${label} must be a field string, a dash style or an encodeStrokeDash option object.`
    );
  }
  if (Object.hasOwn(value, "target")) {
    throw new Error(`${label} target is owned by the chart facade.`);
  }
  return { ...value };
}

export function normalizeAppearance(value, supported, label) {
  if (value === undefined) return {};
  validateOptionObject(value, supported, label);
  return { ...value };
}

export function omitUndefinedOptions(value) {
  return Object.fromEntries(Object.entries(value).filter(([, option]) => option !== undefined));
}

export function normalizeCategoricalColor(value, label, supported = ["field", "fieldType", "scale", "palette"]) {
  const color = normalizeFieldEncoding(value, label);
  validateOptionObject(color, supported, label);
  validateNonEmptyString(color.field, `${label} field`);
  if (color.fieldType !== undefined && !["nominal", "ordinal"].includes(color.fieldType)) {
    throw new TypeError(`${label} must be nominal or ordinal.`);
  }
  if (color.scale !== undefined) validateOptionObject(color.scale, undefined, `${label}.scale`);
  return { ...omitUndefinedOptions(color),
    ...(color.scale === undefined ? {} : { scale: omitUndefinedOptions(color.scale) }) };
}

export function normalizeCategoricalGuides(value, operation, color) {
  const guides = normalizeGuides(value, operation);
  if (guides === false) return false;
  validateOptionObject(guides, ["axes", "grid", "legend"], `${operation} guides`);
  const legend = guides.legend;
  if (legend !== undefined && legend !== false) {
    validateOptionObject(legend, undefined, `${operation} guides.legend`);
    if (color === undefined) throw new Error(`${operation} legend requires color.`);
    if (Object.hasOwn(legend, "gradient") || Object.hasOwn(legend, "count") ||
      legend.channels !== undefined && (!Array.isArray(legend.channels) ||
        legend.channels.length !== 1 || legend.channels[0] !== "color")) {
      throw new Error(`${operation} only supports a categorical color legend.`);
    }
  }
  return guides;
}

export function normalizeTargetOptions(value, label) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
  if (Object.hasOwn(value, "target")) {
    throw new Error(`${label} target is owned by the chart facade.`);
  }
  return { ...value };
}

// Every create action draws the guides that apply to its marks unless told
// `guides: false`: omission and `{}` mean the same, whatever the kind.
export function normalizeGuides(value, operation) {
  if (value === false) return false;
  if (value === undefined) return {};
  if (!isPlainObject(value)) {
    throw new TypeError(`${operation} guides must be false or a plain object.`);
  }
  return { ...value };
}

export function positionArgs(encoding, { target, coordinate }) {
  return {
    ...encoding,
    target,
    ...(coordinate === undefined ? {} : { coordinate })
  };
}

export function targetArgs(encoding, target) {
  return { ...encoding, target };
}

export function applyFacadeGuides(program, guides, target, explicitGuides = guides) {
  return fulfillFacadeGuides(program, guides, target, explicitGuides);
}

// Rebuilding a facade must not resurrect an axis removed after construction.
// This also lets callers fit a changed variable by removing its old axis and
// recreating it against the new domain through ordinary public guide actions.
export function retainFacadeAxisPresence(program, owner, guides) {
  if (guides === false) return false;
  const axes = { ...guides?.axes };
  for (const channel of ['x', 'y']) {
    if (!owner.encoding[channel]?.scale) continue;
    const present = Object.entries(program.semanticSpec.guides.axis ?? {}).some(([id, axis]) =>
      (axis.channel ?? id) === channel && axis.scale === owner.encoding[channel].scale &&
      (axis.coordinate ?? owner.coordinate) === owner.coordinate);
    if (!present) axes[channel] = false;
    else axes[channel] ??= {};
  }
  return { ...guides, axes };
}

export function normalizeArcCategory(value, operation) {
  const label = `${operation} category`;
  const category = normalizeFieldEncoding(value, label);
  validateOptionObject(category, ["field", "fieldType", "scale"], label);
  validateNonEmptyString(category.field, `${label} field`);
  const fieldType = category.fieldType === undefined ? "nominal" : category.fieldType;
  if (!["nominal", "ordinal"].includes(fieldType)) throw new TypeError(`${label} must be nominal or ordinal.`);
  if (category.scale !== undefined) {
    validateOptionObject(category.scale, ["id", "type", "domain", "range", "reverse"], `${label}.scale`);
    if (category.scale.type !== undefined && category.scale.type !== "band") {
      throw new TypeError(`${label}.scale.type must be band.`);
    }
  }
  return { ...omitUndefinedOptions(category), fieldType,
    ...(category.scale === undefined ? {} : { scale: omitUndefinedOptions(category.scale) }) };
}

// A colour field separates a path plot into one path per value, the way it
// separates a line. A create action that also takes `groupBy` reads the series
// from the colour when its author names no grouping.
export function seriesFromColor(args) {
  if (args.groupBy !== undefined || args.color === undefined || args.color === false || args.color === null) return args;
  const field = typeof args.color === "string" ? args.color : args.color.field;
  return typeof field === "string" && field.length > 0 ? { ...args, groupBy: field } : args;
}

// A measure reads the same in every chart action: `{ field, aggregate }`, the
// way a position channel states it. An action that names the summary beside
// the value (`summary`, `aggregate`) takes that request in its own spelling.
export function liftMeasure(args, operation, key, roles = ["value"]) {
  let lifted = args;
  for (const role of roles) {
    const value = lifted?.[role];
    if (value === null || typeof value !== "object" || Array.isArray(value)) continue;
    const { aggregate, ...rest } = value;
    if (aggregate !== undefined && lifted[key] !== undefined && lifted[key] !== false && lifted[key] !== aggregate) {
      const said = value => typeof value === "string" ? `"${value}"` : JSON.stringify(value);
      throw annotateError(new Error(
        `${operation} states the summary twice: ${role}.aggregate ${said(aggregate)} and ${key} ${said(lifted[key])}.`
      ), { code: "invalid-option", reason: "statistic-stated-twice", optionPath: `${role}.aggregate`, use: operation });
    }
    const keys = Object.keys(rest);
    // `{ aggregate: "count" }` names no field: the role is counted rows.
    lifted = { ...lifted, [role]: keys.length === 0 ? undefined : keys.length === 1 && keys[0] === "field" ? rest.field : rest,
      ...(aggregate === undefined ? {} : { [key]: aggregate }) };
  }
  return lifted;
}

// What a plot's own summary does with a group its statistic is undefined for
// (a deviation or a confidence bound of one value, any statistic of no finite
// value): the group has no row, so no mark, scale or guide sees it. This is
// the answer an aggregated bar or line gives for its final groups; a summary
// with groups and none defined is refused as `statistic-undefined`.
export const OWN_SUMMARY = Object.freeze({ empty: "omit" });

// A measure stated with its summary, on a kind whose marks each draw one row,
// is drawn from the rows summarized first: one row per group of the fields
// that place and separate the marks, the measure under its own name. The
// summary is the plot's own dataset, `<id>SummaryData`, so removing the plot
// removes it. Returns the program with that dataset and its id, or
// `undefined` when the measure states no summary.
// `breaks`: the marks are one path that breaks at a missing value (an area
// with `missing: "break"`), so a group the statistic is undefined for keeps
// its row and the path breaks there. Otherwise that group has no row
// (`OWN_SUMMARY`), like the final group of an aggregated bar or line.
export function summarizeMeasure(program, { id, data, measure, groupBy, operation, typed = false, breaks = false }) {
  if (!isPlainObject(measure) || measure.aggregate === undefined) return undefined;
  const { aggregate, ...rest } = measure;
  if (typeof rest.field !== "string" || rest.field.length === 0) {
    throw annotateError(new Error(`${operation} summarizes a named field: give the value a field beside aggregate "${aggregate}".`),
      { code: "invalid-option", optionPath: "value.field" });
  }
  if (!hasAction(program, "createSummaryData")) {
    // The Basic program has no summary datasets: its marks draw the rows given.
    throw annotateError(new Error(
      `Unknown ${operation} option "aggregate". ${operation} has no summary role in this program: it draws one mark per row. ` +
      "Summarize the rows before creating the plot, or use the Full program."
    ), { code: "incompatible-resource", reason: "no-such-role", optionPath: "aggregate" });
  }
  // The statistics every summary draws; `count` counts the rows of a value.
  // A plot revised through editPlot names the statistic again there.
  if (typeof aggregate === "string" && !SCALAR_AGGREGATE_OPERATIONS.includes(aggregate)) {
    throw annotateError(new Error(`${operation} cannot draw "${aggregate}" as its statistic: name one of candidates.`),
      { code: "invalid-value", reason: "statistic-unsupported", optionPath: "value.aggregate",
        candidates: SCALAR_AGGREGATE_OPERATIONS, use: program.actionStack.length > 1 ? "editPlot" : operation });
  }
  const summaryId = `${id}SummaryData`;
  const keys = [...new Set(groupBy.filter(field => typeof field === "string" && field.length > 0 && field !== rest.field))];
  const summarized = program.createSummaryData({ id: summaryId, source: data, ...(keys.length === 0 ? {} : { groupBy: keys }),
    aggregates: [{ op: aggregate, ...(aggregate === "count" ? {} : { field: rest.field }), as: rest.field }],
    ...(breaks ? {} : OWN_SUMMARY) });
  // A path that breaks at every group draws nothing either.
  const groups = findDataset(summarized, summaryId).values;
  if (breaks && groups.length > 0 && groups.every(row => row[rest.field] === undefined || row[rest.field] === null)) {
    throw undefinedStatistic({ statistic: aggregate, field: rest.field, groups: groups.length });
  }
  return {
    program: summarized,
    data: summaryId,
    // A summary of rows is a quantity; a channel that types its field says so.
    measure: typed && rest.fieldType === undefined ? { ...rest, fieldType: "quantitative" }
      : Object.keys(rest).length === 1 ? rest.field : rest
  };
}

// A plot whose marks need every group (a radar's series each have every
// category) cannot draw around a group its own summary left out. Its refusal
// then says so in terms of the statistic: which one, and for which groups.
export function undefinedGroupsOfSummary(program, summaryId, error) {
  if (getErrorDetails(error)?.reason !== "series-incomplete") return undefined;
  const summary = findDataset(program, summaryId);
  const transform = summary?.transform?.[0];
  if (transform?.type !== "summary" || transform.empty !== "omit") return undefined;
  const { empty: _empty, ...kept } = transform;
  const all = deriveSummaryRows(findDataset(program, summary.source).values, kept);
  const aggregate = transform.aggregates.find(item => all.some(row => row[item.as] === undefined || row[item.as] === null));
  if (aggregate === undefined) return undefined;
  const left = all.filter(row => row[aggregate.as] === undefined || row[aggregate.as] === null);
  const named = left.slice(0, 3).map(row => transform.groupBy.map(field => `${field} "${row[field]}"`).join(", ")).join("; ");
  const statistic = typeof aggregate.op === "string" ? aggregate.op : aggregate.op.op;
  return annotateError(new error.constructor(
    `${error.message} The statistic ${statistic}(${aggregate.field}) is undefined for ${left.length} of the ${all.length} groups ` +
    `(${named}${left.length > 3 ? "; ..." : ""}), which leaves a series without that category.`, { cause: error }
  ), { code: "invalid-value", reason: "statistic-undefined", statistic: aggregate.op, field: aggregate.field,
    candidates: SINGLE_VALUE_STATISTICS });
}

export function normalizeCategoryAggregate(args, operation) {
  const aggregate = args.aggregate === undefined ? args.value === undefined ? "count" : "sum" : args.aggregate;
  if (!["count", "sum"].includes(aggregate) || (aggregate === "sum") !== (args.value !== undefined)) {
    throw annotateError(new Error(`${operation} requires count without value or sum with value.` +
      (["count", "sum"].includes(aggregate) ? "" :
        ` Its sectors are parts of a whole, which a ${aggregate} per category is not: a bar or dot plot draws that.`)
    ), { code: "invalid-value", reason: "not-a-part-of-whole", optionPath: "aggregate", candidates: ["count", "sum"] });
  }
  if (args.value !== undefined) validateNonEmptyString(args.value, `${operation} value`);
  return aggregate;
}
