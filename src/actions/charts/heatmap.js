import { annotateError } from "../../core/diagnostics.js";
import { plotMissing } from './missing.js';
import { normalizeBin2DTransform } from "../../grammar/bin2d.js";
import { assertFacadePositionFrame, assertFacadeBindingFrame } from "./frame.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { action } from "../../core/action.js";
import { isPlainObject } from "../../core/immutable.js";
import {
  validateNonEmptyString,
  validateOptionObject
} from "../../core/validation.js";
import { requireDataset } from "../../selectors/datasets.js";
import { RECT_STYLE_PROPERTIES } from "../../grammar/roundedRect.js";
import {
  applyFacadeGuides,
  normalizeAppearance,
  normalizeFieldEncoding,
  normalizeGuides,
  positionArgs,
  resolveFacadeData,
  resolveFacadeId,
  summarizeMeasure,
  targetArgs,
  validateFacadeOptions
} from "./shared.js";

const OPERATION = "createHeatmap";
const OPTIONS = [
  "id", "data", "coordinate", "x", "y", "bin", "color", "rect", "guides", "missing"
];
const RECT_OPTIONS = [
  "clip",   "opacity", "stroke", "strokeWidth", ...RECT_STYLE_PROPERTIES
];
const BIN_OPTIONS = [
  "bins", "extent", "assignment", "includeEmpty"
];
const BINNED_POSITION_OPTIONS = [
  "field", "fieldType", "scale"
];
const BINNED_COLOR_OPTIONS = [
  "scale", "palette"
];

function normalizeBin(value) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${OPERATION} bin must be a plain object.`);
  }
  // The bin words every binning action reads: a count of bins per axis is
  // `bins` here and `maxBins` on a histogram; a heatmap's cells are counted,
  // so a step or boundaries is refused with the count to write instead.
  const { maxBins, step, boundaries, ...rest } = value;
  for (const [word, given] of [["step", step], ["boundaries", boundaries]]) {
    if (given !== undefined) {
      throw annotateError(new TypeError(`${OPERATION} bins its cells by count: write bin: { bins } (or maxBins), not ${word}.`),
        { code: "invalid-option", reason: "bad-option", optionPath: `bin.${word}`, candidates: ["bins", "maxBins"], use: OPERATION });
    }
  }
  if (maxBins !== undefined && rest.bins !== undefined && JSON.stringify(maxBins) !== JSON.stringify(rest.bins)) {
    throw annotateError(new TypeError(`${OPERATION} bin.maxBins and bin.bins are one word: write one.`),
      { code: "invalid-option", reason: "bad-option", optionPath: "bin.maxBins", candidates: ["bins"] });
  }
  validateOptionObject(rest, BIN_OPTIONS, `${OPERATION} bin`);
  return {
    ...rest,
    ...(maxBins === undefined ? {} : { bins: maxBins }),
    includeEmpty: rest.includeEmpty ?? true
  };
}

function normalizePosition(value, channel, categorical = false) {
  const label = `${OPERATION} ${channel}`;
  const encoding = normalizeFieldEncoding(value, label);
  validateOptionObject(encoding, BINNED_POSITION_OPTIONS, label);
  const field = validateNonEmptyString(encoding.field, `${label} field`);
  const types = categorical ? ["nominal", "ordinal"] : ["quantitative"];
  const fieldType = encoding.fieldType ?? types[0];
  if (!types.includes(fieldType)) {
    throw new Error(`${label} requires a ${categorical ? "categorical" : "quantitative"} field.`);
  }
  if (encoding.scale !== undefined && !isPlainObject(encoding.scale)) {
    throw new TypeError(`${label} scale must be a plain object.`);
  }
  return { ...encoding, field, fieldType };
}

function normalizeBinnedColor(value) {
  if (value === undefined) return {};
  if (!isPlainObject(value)) {
    throw new TypeError(`${OPERATION} binned color must be a plain object.`);
  }
  validateOptionObject(value, BINNED_COLOR_OPTIONS, `${OPERATION} binned color`);
  return { ...value };
}

function resolvedPosition(encoding, field, extent, program) {
  if (encoding.scale?.id && findSemanticScale(program, encoding.scale.id)) return {field,fieldType:"quantitative",scale:encoding.scale};
  const scale = encoding.scale ?? {};
  return {
    field,
    fieldType: "quantitative",
    scale: {
      type: "linear",
      nice: false,
      ...(scale.type !== "log" && { zero: false }),
      ...scale,
      domain: scale.domain === undefined || scale.domain === "auto"
        ? extent
        : scale.domain
    }
  };
}

function axisWithTitle(value, text) {
  if (Array.isArray(value)) return value.map(axis => axisWithTitle(axis, text));
  if (value === false) return false;
  if (value !== undefined && !isPlainObject(value)) {
    throw new TypeError(`${OPERATION} binned axis must be false or a plain object.`);
  }
  if (value?.title !== undefined && value.title !== false && !isPlainObject(value.title)) {
    throw new TypeError(`${OPERATION} binned axis title must be false or a plain object.`);
  }
  return {
    ...value,
    title: value?.title === false ? false : {
      text,
      ...value?.title
    }
  };
}

function binnedGuides(guides, xTitle, yTitle) {
  if (guides === false) return false;
  for (const key of ["axes", "legend"]) {
    if (
      guides[key] !== undefined &&
      guides[key] !== false &&
      !isPlainObject(guides[key])
    ) {
      throw new TypeError(
        `${OPERATION} guides ${key} must be false or a plain object.`
      );
    }
  }
  const axes = guides.axes === false
    ? false
    : {
        ...guides.axes,
        x: axisWithTitle(guides.axes?.x, xTitle),
        y: axisWithTitle(guides.axes?.y, yTitle)
      };
  const legend = guides.legend === false
    ? false
    : { title: "Count", ...guides.legend };
  return {
    ...guides,
    axes,
    grid: guides.grid ?? false,
    legend
  };
}

export const createHeatmap = /* @__PURE__ */ action(
  {
    op: OPERATION,
    description: "Create a pre-gridded or rectangularly binned heatmap."
  },
  function (args = {}) {
    validateFacadeOptions(args, OPTIONS, OPERATION);
    const id = resolveFacadeId(this, args.id, {
      defaultId: "heatmap",
      operation: OPERATION
    });
    const data = resolveFacadeData(this, args.data, OPERATION);
    const rect = normalizeAppearance(args.rect, RECT_OPTIONS, `${OPERATION} rect`);
    const guides = normalizeGuides(args.guides, OPERATION);
    if (args.bin === undefined) {
      const x = normalizePosition(args.x, "x", true);
      const y = normalizePosition(args.y, "y", true);
      const color = args.color === undefined ? undefined : normalizeFieldEncoding(args.color, `${OPERATION} color`);
      // A summarized colour is drawn from the rows summarized per cell.
      const summarized = summarizeMeasure(this, { id, data, measure: color, operation: OPERATION, groupBy: [x.field, y.field], typed: true });
      if (summarized !== undefined) {
        return summarized.program.createHeatmap({ ...args, id, data: summarized.data, color: summarized.measure });
      }
      const missing = plotMissing(this, data, args, ["x", "y", "color"]);
      const stated = missing === undefined ? {} : { missing };
      assertFacadePositionFrame(this, { id, data, mark: { type: "rect", ...rect, ...stated }, coordinate: args.coordinate,
        positions: [["x", x], ["y", y]], guides });
      let next = this
        .createRectMark({ id, data, ...rect, ...stated })
        .encodeX(positionArgs(x, { target: id, coordinate: args.coordinate }))
        .encodeY(positionArgs(y, { target: id, coordinate: args.coordinate }));
      if (color !== undefined) next = next.encodeColor(targetArgs(color, id));
      return applyFacadeGuides(next, guides, id);
    }

    const x = normalizePosition(args.x, "x");
    const y = normalizePosition(args.y, "y");
    const bin = normalizeBin(args.bin);
    const color = normalizeBinnedColor(args.color);
    const resolvedGuides = binnedGuides(guides, x.field, y.field);
    const generatedData = `${id}Bin2DData`;
    const planned = normalizeBin2DTransform({ id: generatedData, x: x.field, y: y.field, ...bin });
    assertFacadeBindingFrame(this, { id, data: generatedData, mark: { type: "rect" }, coordinate: args.coordinate,
      bindings: { x: { ...x, field: planned.as.x0 }, y: { ...y, field: planned.as.y0 } }, guides: resolvedGuides, explicitGuides: guides });
    const binned = this.createBin2DData({
      id: generatedData,
      source: data,
      x: x.field,
      y: y.field,
      ...bin
    });
    const transform = requireDataset(binned, generatedData).transform[0];
    const resolved = transform.resolved;
    const xEncoding = resolvedPosition(x, transform.as.x0, resolved.extent.x, this);
    const yEncoding = resolvedPosition(y, transform.as.y0, resolved.extent.y, this);
    const next = binned
      .createRectMark({ id, data: generatedData, ...rect })
      .encodeX(positionArgs(xEncoding, { target: id, coordinate: args.coordinate }))
      .encodeX2({ target: id, field: transform.as.x1, fieldType: "quantitative" })
      .encodeY(positionArgs(yEncoding, { target: id, coordinate: args.coordinate }))
      .encodeY2({ target: id, field: transform.as.y1, fieldType: "quantitative" })
      .encodeColor({
        target: id,
        field: transform.as.count,
        fieldType: "quantitative",
        ...color
      });
    return applyFacadeGuides(next, resolvedGuides, id, guides);
  }
);
