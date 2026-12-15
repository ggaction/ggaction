import { groupGivesWayToColor } from "./roleWords.js";
import { validateAreaMissing } from '../../grammar/areaEndpoints.js';
import { assertFacadeGuidesFrame } from "./frame.js";
import { findLayer } from "../../selectors/layers.js";
import { requireMaterializedDataset } from "../../selectors/datasets.js";
import { previewPositionSequence } from "../encodings/position/resolve.js";
import { resolveSeriesLayoutPlan, applySeriesLayoutMode } from "../encodings/seriesLayout.js";
import { action } from "../../core/action.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { normalizeGroupFields } from "../../grammar/pathSeries.js";
import { normalizeAreaBound, validateAreaEndpointPair } from "../../grammar/areaEndpoints.js";
import { applyFacadeGuides, normalizeAppearance, normalizeCategoricalColor, normalizeCategoricalGuides, normalizeFieldEncoding, omitUndefinedOptions, positionArgs, resolveFacadeData, resolveFacadeId, validateFacadeOptions, seriesFromColor, summarizeMeasure } from "./shared.js";

const OPERATION = "createAreaPlot";
const OPTIONS = ["id", "data", "coordinate", "x", "y", "valueChannel", "baseline", "groupBy", "layout", "missing", "color", "area", "guides"];

export const createAreaPlot = /* @__PURE__ */ action({ op: OPERATION, description: "Create a simple, ranged, or stacked Cartesian area plot." }, function (given = {}) {
  validateFacadeOptions(given, OPTIONS, OPERATION);
  for (const [key, value] of Object.entries(given)) if (value === null) throw new TypeError(`${OPERATION} ${key} cannot be null.`);
  const args = seriesFromColor(given);
  const id = resolveFacadeId(this, args.id, { defaultId: "areaPlot", operation: OPERATION });
  const data = resolveFacadeData(this, args.data, OPERATION);
  const valueChannel = args.valueChannel ?? "y";
  if (!["x", "y"].includes(valueChannel)) throw new Error("createAreaPlot valueChannel must be x or y.");
  const independentChannel = valueChannel === "y" ? "x" : "y";
  const independent = omitUndefinedOptions(normalizeFieldEncoding(args[independentChannel], `${OPERATION} ${independentChannel}`));
  validateFacadeOptions(independent, ["field", "fieldType", "temporalUnit", "scale"], `${OPERATION} independent position`);
  if (independent.fieldType !== undefined && !["quantitative", "temporal", "nominal", "ordinal"].includes(independent.fieldType)) {
    throw new Error("createAreaPlot independent position must be quantitative, temporal, or categorical.");
  }
  const measurement = omitUndefinedOptions(normalizeFieldEncoding(args[valueChannel], `${OPERATION} ${valueChannel}`));
  // A summarized value is drawn from its rows summarized per position and series.
  // Groups a colour would split give way to it (roleWords groupGivesWayToColor).
  const groupBy = args.groupBy === undefined ||
    groupGivesWayToColor(requireMaterializedDataset(this, data).values, args.groupBy, args.color) ? [] : normalizeGroupFields(args.groupBy);
  const summarized = summarizeMeasure(this, { id, data, measure: measurement, operation: OPERATION, breaks: args.missing === "break",
    groupBy: [independent.field, ...groupBy, typeof args.color === "string" ? args.color : args.color?.field] });
  if (summarized !== undefined) {
    return summarized.program.createAreaPlot({ ...given, id, data: summarized.data, [valueChannel]: summarized.measure });
  }
  const ranged = Object.hasOwn(measurement, "lower") || Object.hasOwn(measurement, "upper");
  validateFacadeOptions(measurement, ranged ? ["lower", "upper", "scale"] : ["field", "scale"], `${OPERATION} measurement`);
  if (ranged && args.baseline !== undefined) throw new Error("createAreaPlot baseline cannot be combined with a range.");
  const lower = ranged ? measurement.lower : measurement.field;
  const upper = ranged ? measurement.upper : { datum: args.baseline ?? 0 };
  validateAreaEndpointPair(normalizeAreaBound(lower), normalizeAreaBound(upper));
  const area = omitUndefinedOptions(normalizeAppearance(args.area, [
    "clip",     "fill", "opacity", "stroke", "strokeWidth", "curve",
    ...STROKE_STYLE_PROPERTIES
  ], `${OPERATION} area`));
  const color = args.color === undefined ? undefined : normalizeCategoricalColor(args.color, `${OPERATION} color`);
  if (color !== undefined && area.fill !== undefined) throw new Error("createAreaPlot area.fill cannot be combined with color.");
  const guides = normalizeCategoricalGuides(args.guides, OPERATION, color);
  const mode = args.layout ?? "overlay";
  const group = groupBy.length === 0 ? undefined : {
    ...(groupBy.length === 1 ? { field: groupBy[0] } : { fields: groupBy }), fieldType: "nominal"
  };
  const layer = { id, data, mark: { type: "area", missing: validateAreaMissing(args.missing ?? "error") },
    encoding: group === undefined ? {} : { group }, layout: { mode } };
  const dataset = requireMaterializedDataset(this, data);
  const candidate = previewPositionSequence(this, layer, dataset,
    [[independentChannel, independent], [valueChannel, { lower, upper,
      ...(measurement.scale === undefined ? {} : { scale: measurement.scale }) }]],
    { coordinate: args.coordinate });
  const frame = assertFacadeGuidesFrame(candidate, id, guides, args.guides ?? {});
  resolveSeriesLayoutPlan(frame, { id, layer: findLayer(frame, id), dataset }, mode);
  let next = this.createAreaMark({ id, data, ...area, missing: validateAreaMissing(args.missing ?? "error") });
  if (groupBy.length > 0) next = next.encodeGroup({ target: id, fields: groupBy });
  next = applySeriesLayoutMode(next, id, mode);
  next = next[independentChannel === "x" ? "encodeX" : "encodeY"](positionArgs(independent, { target: id, coordinate: args.coordinate }))
    [valueChannel === "y" ? "encodeYRange" : "encodeXRange"]({ target: id, lower, upper,
      ...(measurement.scale === undefined ? {} : { scale: measurement.scale }),
      ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }) })
    .layoutSeries({ target: id, mode });
  if (color !== undefined) next = next.encodeColor({ target: id, ...color });
  return applyFacadeGuides(next, guides, id, args.guides ?? {});
});
