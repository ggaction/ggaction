import { annotateError } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { framePositionScaleId } from "../encodings/position/frameScale.js";
import { positionScaleBindings } from "../encodings/position/scope.js";
import { assertFacadeBindingFrame } from "./frame.js";
import { plotKindEditor, registerPlotAdmission } from "./plots.js";
import { validateUserId } from "../../core/identifiers.js";
import { action } from "../../core/action.js";
import { resolveConfiguredOwner } from "../../selectors/layers.js";
import { validateNonEmptyString, validateOptionObject } from "../../core/validation.js";
import { normalizeGroupFields } from "../../grammar/pathSeries.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { applyFacadeGuides, normalizeAppearance, normalizeCategoricalColor, normalizeGuides, resolveFacadeData, resolveFacadeId, targetArgs, validateFacadeOptions, seriesFromColor } from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "field", "groupBy", "weight", "missing",
  "as", "color", "line", "labels", "guides"
]);
// The editor takes every option its create action takes: editPlot under the plot's own name.
const LINE_OPTIONS = Object.freeze([
  "clip",   "strokeWidth", "stroke", "opacity", ...STROKE_STYLE_PROPERTIES
]);
const LABEL_OPTIONS = Object.freeze([
  "outline", "shadow",
  "blend",   "field", "value", "content", "normalizeBy", "format", "layout", "fill",
  "opacity", "fontSize", "fontFamily", "fontWeight", "align", "baseline",
  "rotation", "dx", "dy"
]);

function normalizeGrouping(value) {
  return value === undefined ? [] : normalizeGroupFields(value);
}

function normalizeLabels(value, operation) {
  if (value === undefined || value === false) return false;
  validateOptionObject(value, LABEL_OPTIONS, `${operation} labels`);
  return { ...value };
}

function normalizeOutputs(value, id, operation) {
  if (value === undefined) {
    return {
      value: `__${id}ECDFData_value`,
      cumulative: `__${id}ECDFData_cumulative`,
      probability: `__${id}ECDFData_probability`
    };
  }
  validateOptionObject(value, ["value", "cumulative", "probability"], `${operation} as`);
  for (const field of ["value", "cumulative", "probability"]) {
    validateNonEmptyString(value[field], `${operation} as.${field}`);
  }
  return { ...value };
}



// A rebuild binds the scales it already owns by id: their definition, including
// a domain the author revised, is not a decision of the replacement.
// A frame that already has a scale for a position is read as it stands: the
// defaults below are those of a scale this plot makes for itself.
function ecdfPositions(id, as, scales = {}, frame = {}) {
  const definition = (channel, fallback, defaults) =>
    scales.retained?.includes(channel) ? { id: scales[channel] }
      : scales[channel] === undefined && frame[channel] !== undefined ? { id: frame[channel] }
        : { id: scales[channel] ?? fallback, ...defaults };
  return {
    x: { field: as.value, fieldType: "quantitative", scale: definition("x", `${id}Value`, { zero: false, nice: false }) },
    y: { field: as.probability, fieldType: "quantitative",
      scale: definition("y", `${id}Probability`, { domain: [0, 1], zero: true, nice: false }) }
  };
}

export const createECDFPlot = /* @__PURE__ */ action(
  {
    op: "createECDFPlot",
    description: "Create a right-continuous empirical cumulative distribution plot."
  },
  function (given = {}) {
    const operation = "createECDFPlot";
    validateFacadeOptions(given, OPTIONS, operation);
    // A weight is named as every weight option names it: a field string or `{ field }`.
    const args = seriesFromColor(isPlainObject(given.weight) && Object.keys(given.weight).every(key => ["field", "kind"].includes(key))
      ? { ...given, weight: given.weight.field } : given);
    const id = resolveFacadeId(this, args.id, { defaultId: "ecdfPlot", operation });
    const source = resolveFacadeData(this, args.data, operation);
    validateNonEmptyString(args.field, `${operation} field`);
    if (args.weight !== undefined) validateNonEmptyString(args.weight, `${operation} weight`);
    const groupBy = normalizeGrouping(args.groupBy);
    const as = normalizeOutputs(args.as, id, operation);
    const color = args.color === undefined
      ? undefined
      : normalizeCategoricalColor(args.color, `${operation} color`);
    if (color !== undefined && !groupBy.includes(color.field)) {
      throw annotateError(new Error(`${operation} color field must be included in groupBy: each curve is one group. ` +
        `Name it there too, such as groupBy: "${color.field}".`),
      { code: "invalid-option", reason: "role-missing", optionPath: "groupBy", field: color.field, candidates: [color.field] });
    }
    const line = normalizeAppearance(args.line, LINE_OPTIONS, `${operation} line`);
    const labels = normalizeLabels(args.labels, operation);
    const guides = normalizeGuides(args.guides, operation);
    const dataId = `${id}ECDFData`;

    const bindings = ecdfPositions(id, as, positionScaleBindings(args), Object.fromEntries(["x", "y"].map(channel =>
      [channel, framePositionScaleId(this, { coordinate: args.coordinate, channel, fieldType: "quantitative" })])));
    assertFacadeBindingFrame(this, { id, data: dataId, mark: { type: "line" }, coordinate: args.coordinate, bindings, guides });
    let next = this
      .createECDFData({
        id: dataId,
        source,
        field: args.field,
        ...(groupBy.length === 0 ? {} : { groupBy }),
        ...(args.weight === undefined ? {} : { weight: args.weight }),
        ...(args.missing === undefined ? {} : { missing: args.missing }),
        as
      })
      .createLineMark({ id, data: dataId, curve: "step-after", ...line })
      .encodeX({ target: id, ...bindings.x, ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }) })
      .encodeY({ target: id, ...bindings.y, ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }) });
    if (groupBy.length > 0) next = next.encodeGroup({ target: id, fields: groupBy });
    if (color !== undefined) next = next.encodeColor(targetArgs(color, id));
    if (labels !== false) {
      const hasContent = ["field", "value", "content"].some(key => Object.hasOwn(labels, key));
      next = next.createMarkLabels({
        id: `${id}Label`,
        source: id,
        ...labels,
        ...(hasContent ? {} : { field: as.probability })
      });
    }
    next = applyFacadeGuides(next, guides, id, guides);
    return next._withMarkConfig(id, {
      ...next.markConfigs[id],
      ecdfPlot: {
        source,
        data: dataId,
        options: {
          id,
          data: source,
          coordinate: args.coordinate,
          field: args.field,
          ...(groupBy.length === 0 ? {} : { groupBy }),
          ...(args.weight === undefined ? {} : { weight: args.weight }),
          missing: args.missing ?? "drop",
          as,
          ...(color === undefined ? {} : { color }),
          line,
          labels,
          guides
        }
      }
    });
  }
);

// A revision is admitted against the frame its rebuild will meet, as the
// create action admits its request (registered with revisePlot).
// The rebuilt plot binds the scales the plot reads now (a layered ECDF shares
// its probability scale) unless the request names others.
registerPlotAdmission("createECDFPlot", (frame, options, operation, owner) => {
  const scales = { ...Object.fromEntries(["x", "y"].map(channel => [channel, owner.encoding?.[channel]?.scale])),
    ...positionScaleBindings(options) };
  assertFacadeBindingFrame(frame, { id: options.id, data: `${options.id}ECDFData`, mark: { type: "line" },
    coordinate: options.coordinate, bindings: ecdfPositions(options.id, normalizeOutputs(options.as, options.id, operation), scales),
    guides: normalizeGuides(options.guides, operation) });
});

// editECDFPlot is editPlot under the ECDF's name. Its own spellings are read
// into the create action's options: `false` takes a weight, a grouping or a
// colour away (a grouping taken away takes its colour along unless the colour
// is restated), and a colour names the grouping it needs.
export const editECDFPlot = /* @__PURE__ */ plotKindEditor({
  op: "editECDFPlot",
  description: "Atomically revise an ECDF plot's source or statistical roles.",
  owner: (program, target) => resolveConfiguredOwner(program, target,
    { config: "ecdfPlot", operation: "editECDFPlot", kind: "ECDF", article: "an" }, validateUserId),
  restate: (program, args, layer) => {
    const current = program.markConfigs[layer.id].ecdfPlot;
    const revised = { ...current.options };
    for (const key of Object.keys(args)) {
      if (key === "groupBy" && args[key] === false) {
        delete revised.groupBy;
        if (!Object.hasOwn(args, "color")) delete revised.color;
      }
      else if ((key === "weight" || key === "color") && args[key] === false) delete revised[key];
      else revised[key] = args[key];
    }
    Object.assign(revised, seriesFromColor(revised));
    const stated = {};
    for (const key of new Set([...Object.keys(current.options), ...Object.keys(revised)])) {
      if (Object.hasOwn(args, key) || key !== "guides" && revised[key] !== current.options[key]) stated[key] = revised[key];
    }
    return stated;
  }
});
