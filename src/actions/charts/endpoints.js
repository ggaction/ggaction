import { annotateError, nothingStated } from "../../core/diagnostics.js";
import { framePositionScaleId } from "../encodings/position/frameScale.js";
import { ENDPOINT_STATISTICS } from "./plotKinds.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { assertFacadeBindingFrame } from "./frame.js";
import { previewMarkRemovalFrame } from "../marks/remove.js";
import { plotKindEditor, registerPlotAdmission } from "./plots.js";
import { prepareFacadeMissingData } from './missing.js';
import { validateUserId } from "../../core/identifiers.js";
import { action } from "../../core/action.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { isPlainObject } from "../../core/immutable.js";
import { resolveConfiguredOwner } from "../../selectors/layers.js";
import { isNominalValue } from "../../grammar/scales/fields.js";
import {
  validateNonEmptyString,
  validateNonNegativeFinite,
  validateOptionObject
} from "../../core/validation.js";
import { findDataset } from "../../selectors/datasets.js";
import {
  OWN_SUMMARY,
  applyFacadeGuides,
  liftMeasure,
  normalizeAppearance,
  normalizeFieldEncoding,
  normalizeGuides,
  omitUndefinedOptions,
  resolveFacadeData,
  resolveFacadeId,
  validateFacadeOptions
} from "./shared.js";

const COMMON_OPTIONS = Object.freeze([
  "id", "data", "coordinate", "category", "orientation", "summary", "guides", "labels", "missing"
]);
const DOT_OPTIONS = Object.freeze([...COMMON_OPTIONS, "value", "color", "point"]);
const LOLLIPOP_OPTIONS = Object.freeze([...DOT_OPTIONS, "baseline", "stem"]);
const DUMBBELL_OPTIONS = Object.freeze([
  ...COMMON_OPTIONS, "start", "end", "startPoint", "endPoint", "connector"
]);
const CATEGORY_OPTIONS = Object.freeze(["field", "fieldType", "scale"]);
const VALUE_OPTIONS = Object.freeze(["field", "fieldType", "scale"]);
const POINT_OPTIONS = Object.freeze([
  "maxItems",
  "clip",   "shape", "fill", "opacity", "stroke", "strokeWidth", "radius",
  ...STROKE_STYLE_PROPERTIES
]);
const RULE_OPTIONS = Object.freeze([
  "shadow",
  "blend", "clip", "stroke", "strokeWidth", "strokeDash", "opacity", ...STROKE_STYLE_PROPERTIES
]);
const LABEL_OPTIONS = Object.freeze([
  "outline", "shadow",
  "blend",   "clip",   "endpoint", "field", "value", "content", "normalizeBy", "format", "layout",
  "fill", "opacity", "fontSize", "fontFamily", "fontWeight", "align", "baseline",
  "rotation", "dx", "dy"
]);
// One list with the dot and lollipop kinds: what a summary per category can be.
const SUMMARY_OPERATIONS = ENDPOINT_STATISTICS.operations;

function normalizeCategory(value, operation) {
  const category = normalizeFieldEncoding(value, `${operation} category`);
  validateOptionObject(category, CATEGORY_OPTIONS, `${operation} category`);
  validateNonEmptyString(category.field, `${operation} category field`);
  const fieldType = category.fieldType ?? "nominal";
  if (!['nominal', 'ordinal'].includes(fieldType)) {
    throw new TypeError(`${operation} category must be nominal or ordinal.`);
  }
  return { ...omitUndefinedOptions(category), fieldType };
}

function normalizeValue(value, operation, role) {
  const result = normalizeFieldEncoding(value, `${operation} ${role}`);
  validateOptionObject(result, VALUE_OPTIONS, `${operation} ${role}`);
  validateNonEmptyString(result.field, `${operation} ${role} field`);
  if (result.fieldType !== undefined && result.fieldType !== "quantitative") {
    throw new TypeError(`${operation} ${role} must be quantitative.`);
  }
  return { ...omitUndefinedOptions(result), fieldType: "quantitative" };
}

// The series: a second category that splits each category's point into one
// point per value, told apart by colour. A summary is then taken per series.
function normalizeColor(value, operation) {
  if (value === undefined || value === false) return undefined;
  const color = typeof value === "string" ? { field: value } : value;
  if (!isPlainObject(color) || typeof color.field !== "string" || color.field.length === 0) {
    throw new TypeError(`${operation} color must be a field name or an object with a field.`);
  }
  return { ...color };
}

// Unstated, the orientation is the one the chart's frame already gives the
// category: a point scale and a band scale over the same field are one axis,
// so a plot drawn over marks that place the category along x stands
// vertical. A frame that does not place it leaves the kind's own default.
function frameOrientation(program, category, coordinate) {
  const field = typeof category === "string" ? category : category?.field;
  if (program === undefined || typeof field !== "string") return undefined;
  for (const layer of program.semanticSpec.layers) {
    if (coordinate !== undefined && layer.coordinate !== coordinate) continue;
    if (layer.encoding?.x?.field === field && layer.encoding?.x?.fieldType !== "quantitative") return "vertical";
    if (layer.encoding?.y?.field === field && layer.encoding?.y?.fieldType !== "quantitative") return "horizontal";
  }
  return undefined;
}

function normalizeOrientation(value, operation, frame) {
  const orientation = value ?? frame ?? "horizontal";
  if (!['horizontal', 'vertical'].includes(orientation)) {
    throw new Error(`${operation} orientation must be horizontal or vertical.`);
  }
  return orientation;
}

export function supportsEndpointSummary(value) {
  return SUMMARY_OPERATIONS.includes(value);
}

function normalizeSummary(value, operation) {
  if (value === undefined || value === false) return false;
  if (!supportsEndpointSummary(value)) {
    throw annotateError(new Error(
      `${operation} summary must be false or ${SUMMARY_OPERATIONS.join(", ")}, not ${JSON.stringify(value)}.`
    ), { code: "invalid-value", reason: "statistic-unsupported", optionPath: "summary",
      candidates: [...SUMMARY_OPERATIONS, false], use: operation });
  }
  return value;
}

function sameOptionValue(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => sameOptionValue(value, right[index]));
  }
  if (!isPlainObject(left) || !isPlainObject(right)) return false;
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => key === rightKeys[index]
      && sameOptionValue(left[key], right[key]));
}

function validateRows(program, data, category, measures, operation) {
  const dataset = findDataset(program, data);
  if (dataset?.values === undefined || dataset.values.length === 0) {
    throw new Error(`${operation} requires at least one source row.`);
  }
  dataset.values.forEach((row, index) => {
    if (!isNominalValue(row?.[category])) {
      throw new TypeError(`${operation} category field "${category}" has an invalid value at row ${index}.`);
    }
    for (const field of measures) {
      if (!Number.isFinite(row?.[field])) {
        throw new TypeError(`${operation} ${field} must be finite at row ${index}.`);
      }
    }
  });
}

function outputField(id, role) {
  return `__${id}_${role}`;
}

function prepareData(program, { id, data, category, measures, summary, operation, missing, color }) {
  const series = color === undefined || color.field === category.field ? [] : [color.field];
  const prepared = prepareFacadeMissingData(program, { id, source: data,
    fields: [category.field, ...series, ...measures.map(item => item.field)], missing });
  program = prepared.program; data = prepared.data;
  validateRows(program, data, category.field, measures.map(item => item.field), operation);
  if (summary === false) return { program, data, measures, ownedData: prepared.ownedData };
  const derived = `${id}SummaryData`;
  const outputs = measures.map((item, index) => ({
    ...item,
    field: outputField(id, item.role ?? `value${index + 1}`)
  }));
  return {
    program: program.createSummaryData({
      id: derived,
      source: data,
      groupBy: series.length === 0 ? category.field : [category.field, ...series],
      aggregates: measures.map((item, index) => ({
        op: summary,
        field: item.field,
        as: outputs[index].field
      })),
      ...OWN_SUMMARY
    }),
    data: derived,
    ownedData: prepared.ownedData,
    measures: outputs
  };
}

function positionBindings(program, id, category, value, orientation, coordinate) {
  const [categoryChannel, valueChannel] = orientation === "horizontal" ? ["y", "x"] : ["x", "y"];
  const categoryScale = { ...(category.scale ?? {}), id: framePositionScaleId(program,
    { coordinate, channel: categoryChannel, said: category.scale?.id, own: `${id}Category`, fieldType: category.fieldType ?? "nominal" }) };
  const valueScale = { ...(value.scale ?? {}), id: framePositionScaleId(program,
    { coordinate, channel: valueChannel, said: value.scale?.id, own: `${id}Value`, fieldType: "quantitative" }) };
  const categoryBinding = {
    field: category.field,
    fieldType: category.fieldType,
    scale: categoryScale,
    ...(coordinate === undefined ? {} : { coordinate })
  };
  const valueBinding = {
    field: value.field,
    fieldType: "quantitative",
    scale: valueScale,
    ...(coordinate === undefined ? {} : { coordinate })
  };
  return orientation === "horizontal"
    ? { x: valueBinding, y: categoryBinding }
    : { x: categoryBinding, y: valueBinding };
}

function assertEndpointFrame(program, { id, source, category, value, summary, orientation, coordinate, guides, role = "value" }) {
  const data = summary === false ? source : `${id}SummaryData`;
  const finalValue = summary === false ? value : { ...value, field: outputField(id, role) };
  return assertFacadeBindingFrame(program, { id, data, mark: { type: "point" }, coordinate,
    bindings: positionBindings(program, id, category, finalValue, orientation, coordinate), guides });
}

// A revision of an endpoint plot is admitted against the frame its rebuild
// will meet, in the words its create action reads (registered with revisePlot).
function admitEndpoint(role, normalizeGuidesOf) {
  return (frame, options, operation) => {
    const value = normalizeValue(options[role], operation, role);
    if (role === "end") value.scale = normalizeValue(options.start, operation, "start").scale ?? value.scale;
    const orientation = normalizeOrientation(options.orientation, operation,
      frameOrientation(frame, normalizeCategory(options.category, operation), options.coordinate));
    assertEndpointFrame(frame, { id: options.id, source: options.data, category: normalizeCategory(options.category, operation),
      value, summary: normalizeSummary(options.summary, operation), orientation, coordinate: options.coordinate,
      guides: normalizeGuidesOf(options.guides, orientation, operation), role });
  };
}
registerPlotAdmission("createDotPlot", admitEndpoint("value", (guides, _orientation, operation) => normalizeGuides(guides, operation)));
registerPlotAdmission("createLollipopPlot", admitEndpoint("value", (guides, _orientation, operation) => normalizeGuides(guides, operation)));
registerPlotAdmission("createDumbbellPlot", admitEndpoint("end", normalizeDumbbellGuides));

function createPoint(program, { id, data, bindings, appearance }) {
  const { radius, ...style } = appearance;
  let next = program
    .createPointMark({ id, data, ...style })
    .encodeX({ target: id, ...bindings.x })
    .encodeY({ target: id, ...bindings.y });
  return radius === undefined
    ? next
    : next.encodePointRadius({ target: id, value: radius });
}

function normalizePoint(value, operation, role = "point") {
  const point = normalizeAppearance(value, POINT_OPTIONS, `${operation} ${role}`);
  if (point.radius !== undefined) {
    validateNonNegativeFinite(point.radius, `${operation} ${role} radius`);
  }
  return point;
}

function normalizeRule(value, operation, role) {
  return normalizeAppearance(value, RULE_OPTIONS, `${operation} ${role}`);
}

function createConnector(program, { id, data, bindings, end, appearance }) {
  let next = program
    .createRuleMark({ id, data, ...appearance })
    .encodeX({ target: id, ...bindings.x })
    .encodeY({ target: id, ...bindings.y });
  const valueChannel = bindings.x.fieldType === "quantitative" ? "x" : "y";
  return next[valueChannel === "x" ? "encodeX2" : "encodeY2"]({
    target: id,
    ...end,
    fieldType: "quantitative"
  });
}

function normalizeLabels(value, operation, allowEndpoint) {
  if (value === undefined || value === false) return false;
  if (!isPlainObject(value)) {
    throw new TypeError(`${operation} labels must be false or a plain object.`);
  }
  validateOptionObject(value, LABEL_OPTIONS, `${operation} labels`);
  if (!allowEndpoint && Object.hasOwn(value, "endpoint")) {
    throw new Error(`${operation} labels.endpoint is only available for Dumbbell endpoints.`);
  }
  return { ...value };
}

function normalizeDumbbellGuides(value, orientation, operation) {
  const guides = normalizeGuides(value, operation);
  if (guides === false || guides.axes === false) return guides;
  const channel = orientation === "horizontal" ? "x" : "y";
  const axes = guides.axes ?? {};
  const axis = axes[channel];
  if (axis === false || isPlainObject(axis) && Object.hasOwn(axis, "title")) {
    return guides;
  }
  return {
    ...guides,
    axes: {
      ...axes,
      [channel]: { ...(axis ?? {}), title: false }
    }
  };
}

function labelOptions(labels, defaultField) {
  const { endpoint: _endpoint, ...options } = labels;
  const hasContent = ["field", "value", "content"].some(key => Object.hasOwn(options, key));
  return { ...options, ...(hasContent ? {} : { field: defaultField }) };
}

function attachLabels(program, id, labels, defaultField) {
  if (labels === false) return program;
  return program.createMarkLabels({
    id: `${id}Label`,
    source: id,
    ...labelOptions(labels, defaultField)
  });
}

function finish(program, { id, source, data, kind, roles, summary, orientation, options, ownedData }) {
  return program._withMarkConfig(id, {
    ...program.markConfigs[id],
    endpointPlot: { kind, source, data, roles, summary, orientation, options, ownedData }
  });
}

export const createDotPlot = /* @__PURE__ */ action(
  { op: "createDotPlot", description: "Create raw or explicitly summarized categorical dots." },
  function (args = {}) {
    const operation = "createDotPlot";
    validateFacadeOptions(args, DOT_OPTIONS, operation);
    const id = resolveFacadeId(this, args.id, { defaultId: "dotPlot", operation });
    const source = resolveFacadeData(this, args.data, operation);
    const category = normalizeCategory(args.category, operation);
    const value = normalizeValue(args.value, operation, "value");
    const orientation = normalizeOrientation(args.orientation, operation, frameOrientation(this, args.category, args.coordinate));
    const summary = normalizeSummary(args.summary, operation);
    const color = normalizeColor(args.color, operation);
    const point = normalizePoint(args.point, operation);
    const guides = normalizeGuides(args.guides, operation);
    const labels = normalizeLabels(args.labels, operation, false);
    assertEndpointFrame(this, { id, source, category, value, summary, orientation, coordinate: args.coordinate, guides });
    const prepared = prepareData(this, {
      id, data: source, category, measures: [{ ...value, role: "value" }], summary, operation, missing: args.missing, color
    });
    const finalValue = prepared.measures[0];
    const bindings = positionBindings(this, id, category, finalValue, orientation, args.coordinate);
    let next = createPoint(prepared.program, { id, data: prepared.data, bindings, appearance: point });
    if (color !== undefined) next = next.encodeColor({ target: id, ...color });
    next = attachLabels(next, id, labels, finalValue.field);
    next = applyFacadeGuides(next, guides, id, guides);
    return finish(next, {
      id, source, data: prepared.data, kind: "dot", roles: { category, value }, summary, orientation,
      ownedData: prepared.ownedData,
      options: { id, data: source, missing: args.missing, coordinate: args.coordinate, category, value, orientation,
        summary, ...(color === undefined ? {} : { color }), point, guides, labels }
    });
  }
);

export const createLollipopPlot = /* @__PURE__ */ action(
  { op: "createLollipopPlot", description: "Create categorical value points with baseline stems." },
  function (args = {}) {
    const operation = "createLollipopPlot";
    validateFacadeOptions(args, LOLLIPOP_OPTIONS, operation);
    const id = resolveFacadeId(this, args.id, { defaultId: "lollipopPlot", operation });
    const source = resolveFacadeData(this, args.data, operation);
    const category = normalizeCategory(args.category, operation);
    const value = normalizeValue(args.value, operation, "value");
    const orientation = normalizeOrientation(args.orientation, operation, frameOrientation(this, args.category, args.coordinate));
    const summary = normalizeSummary(args.summary, operation);
    const color = normalizeColor(args.color, operation);
    const baseline = args.baseline ?? 0;
    if (!Number.isFinite(baseline)) throw new TypeError(`${operation} baseline must be finite.`);
    const point = normalizePoint(args.point, operation);
    const stem = normalizeRule(args.stem, operation, "stem");
    const guides = normalizeGuides(args.guides, operation);
    const labels = normalizeLabels(args.labels, operation, false);
    assertEndpointFrame(this, { id, source, category, value, summary, orientation, coordinate: args.coordinate, guides });
    const prepared = prepareData(this, {
      id, data: source, category, measures: [{ ...value, role: "value" }], summary, operation, missing: args.missing, color
    });
    const finalValue = prepared.measures[0];
    const bindings = positionBindings(this, id, category, finalValue, orientation, args.coordinate);
    const stemId = `${id}Stem`;
    let next = prepared.program;
    next = createConnector(next, {
      id: stemId,
      data: prepared.data,
      bindings,
      end: { datum: baseline },
      appearance: stem
    });
    next = createPoint(next, { id, data: prepared.data, bindings, appearance: point });
    if (color !== undefined) next = next.encodeColor({ target: id, ...color });
    next = attachLabels(next, id, labels, finalValue.field);
    next = applyFacadeGuides(next, guides, id, guides);
    return finish(next, {
      id, source, data: prepared.data, kind: "lollipop",
      roles: { category, value, baseline, stemId }, summary, orientation,
      ownedData: prepared.ownedData,
      options: { id, data: source, missing: args.missing, coordinate: args.coordinate, category, value, orientation,
        summary, baseline, ...(color === undefined ? {} : { color }), point, stem, guides, labels }
    });
  }
);

export const createDumbbellPlot = /* @__PURE__ */ action(
  { op: "createDumbbellPlot", description: "Create two categorical endpoints joined by a connector." },
  function (args = {}) {
    const operation = "createDumbbellPlot";
    validateFacadeOptions(args, DUMBBELL_OPTIONS, operation);
    const id = resolveFacadeId(this, args.id, { defaultId: "dumbbellPlot", operation });
    const source = resolveFacadeData(this, args.data, operation);
    const category = normalizeCategory(args.category, operation);
    const start = normalizeValue(args.start, operation, "start");
    const end = normalizeValue(args.end, operation, "end");
    if (start.field === end.field) throw new Error(`${operation} start and end fields must be distinct.`);
    if (start.scale !== undefined && end.scale !== undefined
      && !sameOptionValue(start.scale, end.scale)) {
      throw new Error(`${operation} start and end must use the same quantitative scale.`);
    }
    const orientation = normalizeOrientation(args.orientation, operation, frameOrientation(this, args.category, args.coordinate));
    const summary = normalizeSummary(args.summary, operation);
    const startPoint = normalizePoint(args.startPoint, operation, "startPoint");
    const endPoint = normalizePoint(args.endPoint, operation, "endPoint");
    const connector = normalizeRule(args.connector, operation, "connector");
    const guides = normalizeDumbbellGuides(args.guides, orientation, operation);
    const labels = normalizeLabels(args.labels, operation, true);
    const sharedScale = start.scale ?? end.scale;
    assertEndpointFrame(this, { id, source, category, value: { ...end, scale: sharedScale },
      summary, orientation, coordinate: args.coordinate, guides, role: "end" });
    const prepared = prepareData(this, {
      id, data: source, category,
      measures: [
        { ...start, scale: sharedScale, role: "start" },
        { ...end, scale: sharedScale, role: "end" }
      ],
      summary, operation, missing: args.missing
    });
    const [finalStart, finalEnd] = prepared.measures;
    const startBindings = positionBindings(this, id, category, finalStart, orientation, args.coordinate);
    const endBindings = positionBindings(this, id, category, finalEnd, orientation, args.coordinate);
    const connectorId = `${id}Connector`;
    const startId = `${id}Start`;
    let next = createConnector(prepared.program, {
      id: connectorId,
      data: prepared.data,
      bindings: startBindings,
      end: { field: finalEnd.field },
      appearance: connector
    });
    next = createPoint(next, {
      id: startId, data: prepared.data, bindings: startBindings, appearance: startPoint
    });
    next = createPoint(next, {
      id, data: prepared.data, bindings: endBindings, appearance: endPoint
    });
    if (labels !== false) {
      const endpoint = labels.endpoint ?? "end";
      if (!['start', 'end', 'both'].includes(endpoint)) {
        throw new Error(`${operation} labels.endpoint must be start, end, or both.`);
      }
      for (const [role, target] of [["start", startId], ["end", id]]) {
        if (endpoint !== "both" && endpoint !== role) continue;
        next = next.createMarkLabels({
          id: endpoint === "both" ? `${target}Label` : `${id}Label`,
          source: target,
          ...labelOptions(labels, role === "start" ? finalStart.field : finalEnd.field)
        });
      }
    }
    next = applyFacadeGuides(next, guides, id, guides);
    return finish(next, {
      id, source, data: prepared.data, kind: "dumbbell",
      roles: { category, start, end, startId, connectorId }, summary, orientation,
      ownedData: prepared.ownedData,
      options: { id, data: source, missing: args.missing, coordinate: args.coordinate, category, start, end, orientation,
        summary, startPoint, endPoint, connector, guides, labels }
    });
  }
);

// editEndpointPlot is editPlot under the endpoint plots' name: the plot is
// made again from its request with the stated options, in its create action's
// words (a measure's summary may be written inside it), and everything
// authored on it since comes through the same way whichever editor names the change.
export const editEndpointPlot = /* @__PURE__ */ plotKindEditor({
  op: "editEndpointPlot",
  description: "Atomically revise an endpoint plot's semantic roles.",
  owner: (program, target) => resolveConfiguredOwner(program, target,
    { config: "endpointPlot", operation: "editEndpointPlot", kind: "endpoint", article: "an" }, validateUserId),
  restate: (program, changes) => liftMeasure(changes, "editEndpointPlot", "summary", ["value", "start", "end"])
});
