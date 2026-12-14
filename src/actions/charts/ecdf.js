import { nothingStated } from "../../core/diagnostics.js";
import { framePositionScaleId } from "../encodings/position/frameScale.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { positionScaleBindings } from "../encodings/position/scope.js";
import { assertFacadeBindingFrame } from "./frame.js";
import { previewMarkRemovalFrame } from "../marks/remove.js";
import { revisePlot, withoutCarriedState } from "./plots.js";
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
const EDIT_OPTIONS = Object.freeze([
  "target", "data", "coordinate", "field", "groupBy", "weight", "missing", "as", "color", "line", "labels", "guides"
]);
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
    const args = seriesFromColor(given);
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
      throw new Error(`${operation} color field must be included in groupBy.`);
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

export const editECDFPlot = /* @__PURE__ */ action(
  {
    op: "editECDFPlot",
    description: "Atomically revise an ECDF plot's source or statistical roles."
  },
  withGuideLayoutValidation(function (args = {}) {
    validateFacadeOptions(args, EDIT_OPTIONS, "editECDFPlot");
    const changes = Object.keys(args).filter(key => key !== "target");
    const owner = resolveConfiguredOwner(this, args.target, { config: "ecdfPlot", operation: "editECDFPlot", kind: "ECDF", article: "an" }, validateUserId);
    if (changes.length === 0) {
      throw nothingStated(new Error("editECDFPlot requires at least one ECDF option."));
    }
    const current = this.markConfigs[owner.id].ecdfPlot;
    const revised = { ...current.options };
    for (const key of changes) {
      if (key === "groupBy" && args[key] === false) {
        delete revised.groupBy;
        if (!Object.hasOwn(args, "color")) delete revised.color;
      }
      else if (key === "weight" && args[key] === false) delete revised.weight;
      else if (key === "color" && args[key] === false) delete revised.color;
      else revised[key] = args[key];
    }
    Object.assign(revised, seriesFromColor(revised));
    const scales = Object.fromEntries(["x", "y"].map(channel => [channel, owner.encoding[channel].scale]));
    // The whole request is admitted against the frame the replacement will
    // meet before anything is taken apart.
    assertFacadeBindingFrame(previewMarkRemovalFrame(withoutCarriedState(this, owner.id), owner.id), { id: owner.id, data: current.data,
      mark: { type: "line" }, coordinate: revised.coordinate, bindings: ecdfPositions(owner.id, revised.as, scales), guides: revised.guides });
    // One rebuild serves every plot. The request is restated in the plot's own
    // options, with an option taken away stated as absent.
    const stated = {};
    for (const key of new Set([...Object.keys(current.options), ...Object.keys(revised)])) {
      if (changes.includes(key) || key !== "guides" && revised[key] !== current.options[key]) stated[key] = revised[key];
    }
    return revisePlot(this, owner, stated, "editECDFPlot");
  })
);
