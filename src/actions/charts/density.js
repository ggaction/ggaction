import { assertFacadeBindingFrame } from "./frame.js";
import { resolveDensityCreation } from "../encodings/density.js";
import { action } from "../../core/action.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { validateNonEmptyString, validateOptionObject } from "../../core/validation.js";
import { applyFacadeGuides, normalizeAppearance, normalizeCategoricalColor, normalizeCategoricalGuides, omitUndefinedOptions, resolveFacadeData, resolveFacadeId, validateFacadeOptions, seriesFromColor } from "./shared.js";

const OPERATION = "createDensityPlot";
const OPTIONS = ["id", "data", "coordinate", "field", "groupBy", "bandwidth", "extent", "steps",
  "kernel", "normalization", "weight", "as", "densityChannel", "valueScale", "densityScale", "xScale", "yScale", "color", "area", "guides"];
const AREA_OPTIONS = [
  "clip",   "fill", "opacity", "stroke", "strokeWidth", "curve",
  ...STROKE_STYLE_PROPERTIES
];

export const createDensityPlot = /* @__PURE__ */ action({
  op: OPERATION, description: "Create a baseline kernel-density area plot with optional explicit groups."
}, function (given = {}) {
  validateFacadeOptions(given, OPTIONS, OPERATION);
  const args = seriesFromColor(given);
  const id = resolveFacadeId(this, args.id, { defaultId: "densityPlot", operation: OPERATION });
  const data = resolveFacadeData(this, args.data, OPERATION);
  validateNonEmptyString(args.field, `${OPERATION} field`);
  const { id: requestedId, data: requestedData, color: requestedColor, area: requestedArea,
    guides: requestedGuides, ...density } = omitUndefinedOptions(args);
  const area = omitUndefinedOptions(normalizeAppearance(requestedArea, AREA_OPTIONS, `${OPERATION} area`));
  for (const [key, value] of Object.entries({ ...density, ...area })) {
    if (value === null) throw new TypeError(`${OPERATION} ${key} cannot be null.`);
  }
  for (const key of ["valueScale", "densityScale", "xScale", "yScale"]) {
    if (density[key] === undefined) continue;
    validateOptionObject(density[key], undefined, `${OPERATION} ${key}`);
    density[key] = omitUndefinedOptions(density[key]);
  }
  const color = requestedColor === undefined ? undefined
    : normalizeCategoricalColor(requestedColor, `${OPERATION} color`, ["field", "fieldType", "scale", "palette", "layout"]);
  if (color !== undefined && (color.field !== density.groupBy ||
    color.layout !== undefined && color.layout !== "overlay")) {
    throw new Error(`${OPERATION} color requires the same explicit groupBy field and overlay layout.`);
  }
  if (color !== undefined && area.fill !== undefined) {
    throw new Error(`${OPERATION} area.fill cannot be combined with color.`);
  }
  const guides = normalizeCategoricalGuides(requestedGuides, OPERATION, color);
  const plan = resolveDensityCreation(this, { id, data, mark: { type: "area" }, encoding: {} }, density);
  assertFacadeBindingFrame(this, { id, data: plan.derivedId, mark: { type: "area" }, coordinate: args.coordinate,
    bindings: plan.definition, guides, explicitGuides: requestedGuides ?? {} });
  let next = this.createAreaMark({ id, data, ...area }).encodeDensity({ ...density, target: id });
  if (color !== undefined) next = next.encodeColor({ ...color, target: id });
  return applyFacadeGuides(next, guides, id, requestedGuides ?? {});
});
